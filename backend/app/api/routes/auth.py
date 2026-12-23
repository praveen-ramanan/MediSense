import datetime

from fastapi import APIRouter, Response

from app.api.deps import SESSION_COOKIE, Account, Db, audit, set_consent
from app.core.config import get_settings
from app.core.errors import AppError
from app.core.security import (
    DUMMY_HASH,
    hash_password,
    hash_token,
    login_limiter,
    new_token,
    verify_password,
)
from app.db.models import LoginSession, PasswordReset, Profile, User, utcnow
from app.schemas.schemas import ChangePasswordIn, ForgotIn, LoginIn, RegisterIn, ResetIn, UserOut
from app.services import mailer

router = APIRouter(prefix="/api/auth", tags=["auth"])
settings = get_settings()

RESET_MINUTES = 30


def start_session(db: Db, response: Response, user: User) -> None:
    db.query(LoginSession).filter(LoginSession.expires_at <= utcnow()).delete()
    token = new_token()
    lifetime = datetime.timedelta(days=settings.session_days)
    db.add(LoginSession(token_hash=hash_token(token), user_id=user.id, expires_at=utcnow() + lifetime))
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=int(lifetime.total_seconds()),
        httponly=True,  # JavaScript can't read it, so a script injection can't steal the session
        samesite="lax",  # not sent on cross-site POSTs
        secure=settings.is_production,
        path="/",
    )


def end_sessions(db: Db, user_id: str) -> None:
    db.query(LoginSession).filter(LoginSession.user_id == user_id).delete()


@router.post("/register", response_model=UserOut, status_code=201)
def register(payload: RegisterIn, response: Response, db: Db):
    if db.query(User).filter(User.email == payload.email).first():
        raise AppError(409, "An account with this email already exists. Log in instead.")
    user = User(name=payload.name, email=payload.email, password_hash=hash_password(payload.password))
    db.add(user)
    db.flush()
    db.add(Profile(owner_id=user.id, name=payload.name, dob=payload.dob, allergies=payload.allergies))
    set_consent(db, user.id, "account", True)
    set_consent(db, user.id, "healthData", True)
    set_consent(db, user.id, "aiExplanation", payload.ai_consent)
    set_consent(db, user.id, "caregiverAccess", False)  # given when they invite someone
    set_consent(db, user.id, "communications", payload.communications_consent)
    audit(db, user, "created account")
    start_session(db, response, user)
    db.commit()
    return user


@router.post("/login", response_model=UserOut)
def login(payload: LoginIn, response: Response, db: Db):
    email = payload.email.lower()
    window = settings.login_window_minutes * 60
    if login_limiter.blocked(email, settings.login_max_failures, window):
        raise AppError(
            429, f"Too many wrong attempts. Wait {settings.login_window_minutes} minutes and try again."
        )
    user = db.query(User).filter(User.email == email).first()
    password_ok = verify_password(payload.password, user.password_hash if user else DUMMY_HASH)
    if user is None or not password_ok:
        login_limiter.fail(email)
        raise AppError(401, "Wrong email or password.", "wrong_credentials")
    login_limiter.clear(email)
    if user.status != "active":
        raise AppError(403, "This account is suspended. Contact support.", "suspended")
    if payload.portal == "admin" and user.role != "admin":
        raise AppError(403, "This account has no staff access. Use the patient or caregiver login.")
    if payload.portal != "admin" and user.role == "admin":
        raise AppError(403, "This is a staff account. Use the staff login.")
    start_session(db, response, user)
    audit(db, user, "logged in")
    db.commit()
    return user


@router.post("/logout", status_code=204)
def logout(account: Account, response: Response, db: Db) -> None:
    end_sessions(db, account.id)
    db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/")


@router.get("/me", response_model=UserOut)
def me(account: Account):
    return account


@router.post("/password", status_code=204)
def change_password(payload: ChangePasswordIn, account: Account, response: Response, db: Db) -> None:
    if not verify_password(payload.current_password, account.password_hash):
        raise AppError(403, "Your current password is not correct.")
    account.password_hash = hash_password(payload.new_password)
    end_sessions(db, account.id)  # log out every other device
    start_session(db, response, account)
    audit(db, account, "changed password")
    db.commit()


@router.post("/forgot", status_code=202)
def forgot(payload: ForgotIn, db: Db) -> dict[str, str]:
    user = db.query(User).filter(User.email == payload.email, User.status == "active").first()
    if user:
        db.query(PasswordReset).filter(PasswordReset.user_id == user.id).delete()
        token = new_token()
        expires = utcnow() + datetime.timedelta(minutes=RESET_MINUTES)
        db.add(PasswordReset(token_hash=hash_token(token), user_id=user.id, expires_at=expires))
        db.commit()
        mailer.send(
            user.email,
            "Reset your MediSense password",
            f"Open this link within {RESET_MINUTES} minutes:\n{settings.frontend_url}/reset?token={token}",
        )
    # The same answer either way, so this form does not reveal who has an account.
    return {"message": "If an account exists for that email, a reset link was created."}


@router.post("/reset", status_code=204)
def reset(payload: ResetIn, db: Db) -> None:
    row = db.get(PasswordReset, hash_token(payload.token))
    if row is None or row.expires_at <= utcnow():
        raise AppError(400, "This reset link is not valid any more. Ask for a new one.")
    user = db.get(User, row.user_id)
    user.password_hash = hash_password(payload.password)
    db.delete(row)
    end_sessions(db, user.id)
    login_limiter.clear(user.email)
    audit(db, user, "reset password")
    db.commit()
