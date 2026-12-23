"""Who is calling, and what they may touch. Every route goes through here."""

import datetime
from dataclasses import dataclass
from typing import Annotated

from fastapi import Cookie, Depends
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import hash_token
from app.db.database import get_db
from app.db.models import AuditEvent, Consent, Grant, LoginSession, Profile, User, utcnow

SESSION_COOKIE = "medisense_session"
ALL_SCOPES = ("view", "edit_medicines", "upload", "reminders")
SCOPE_TEXT = {
    "edit_medicines": "change medicines",
    "upload": "add prescriptions",
    "reminders": "tick doses",
}

Db = Annotated[Session, Depends(get_db)]


def today() -> str:
    return utcnow().date().isoformat()


def get_account(db: Db, medisense_session: Annotated[str | None, Cookie()] = None) -> User:
    if medisense_session:
        session = db.get(LoginSession, hash_token(medisense_session))
        if session is not None and session.expires_at > utcnow():
            user = db.get(User, session.user_id)
            if user is not None and user.status == "active":
                return user
    raise AppError(401, "Please log in.")


Account = Annotated[User, Depends(get_account)]


def get_patient_user(account: Account) -> User:
    if account.role != "user":
        raise AppError(403, "Staff accounts cannot open patient data.")
    return account


def get_admin(account: Account) -> User:
    if account.role != "admin":
        raise AppError(403, "This area is for MediSense staff.")
    return account


CurrentUser = Annotated[User, Depends(get_patient_user)]
Admin = Annotated[User, Depends(get_admin)]


def has_consent(db: Session, user_id: str, key: str) -> bool:
    consent = db.get(Consent, (user_id, key))
    return consent is not None and consent.granted


def set_consent(db: Session, user_id: str, key: str, granted: bool) -> None:
    db.merge(Consent(user_id=user_id, key=key, granted=granted, at=utcnow()))


@dataclass
class Access:
    user: User
    profile: Profile
    owner: User
    is_owner: bool
    scopes: tuple[str, ...]
    expires_at: str | None = None


def grant_is_live(db: Session, grant: Grant, owner: User) -> bool:
    return (
        grant.status == "active"
        and grant.expires_at >= today()
        and owner.status == "active"
        and has_consent(db, owner.id, "caregiverAccess")
    )


def accessible_profiles(db: Session, user: User) -> list[Access]:
    """The user's own profiles first, then the ones shared with them."""
    own = db.query(Profile).filter(Profile.owner_id == user.id).order_by(Profile.created_at, Profile.id)
    result = [Access(user, p, user, True, ALL_SCOPES) for p in own]
    grants = db.query(Grant).filter(Grant.caregiver_id == user.id, Grant.status == "active")
    for grant in grants.order_by(Grant.created_at):
        profile = db.get(Profile, grant.profile_id)
        owner = db.get(User, profile.owner_id)
        if grant_is_live(db, grant, owner):
            result.append(Access(user, profile, owner, False, tuple(grant.scopes), grant.expires_at))
    return result


def get_access(db: Session, user: User, profile_id: str, scope: str = "view") -> Access:
    """404 when there is no access at all, so ids can't be probed. 403 when the scope is missing."""
    access = next((a for a in accessible_profiles(db, user) if a.profile.id == profile_id), None)
    if access is None:
        raise AppError(404, "Profile not found.")
    if scope != "view" and scope not in access.scopes:
        raise AppError(403, f"You do not have permission to {SCOPE_TEXT[scope]} for {access.profile.name}.")
    if scope != "view" and not has_consent(db, access.owner.id, "healthData"):
        raise AppError(
            403,
            "Storing health data is switched off for this account. Turn it on in the privacy centre first.",
            "consent_needed",
        )
    return access


def get_owned(db: Session, user: User, profile_id: str) -> Profile:
    profile = db.get(Profile, profile_id)
    if profile is None or profile.owner_id != user.id:
        raise AppError(404, "Profile not found.")
    return profile


def audit(db: Session, actor: User, action: str, detail: str = "", account_id: str | None = None) -> None:
    """Does not commit. `account_id` is whose data was touched (default: the actor's own)."""
    if actor.role == "admin":
        role = "admin"
    else:
        account_id = account_id or actor.id
        role = "patient" if account_id == actor.id else "caregiver"
    db.add(
        AuditEvent(
            account_id=account_id,
            actor_id=actor.id,
            actor_name=actor.name,
            role=role,
            action=action,
            detail=detail[:300],
        )
    )


def iso(value: datetime.datetime) -> str:
    return value.isoformat(timespec="milliseconds") + "Z"
