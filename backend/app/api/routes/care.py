"""Caregiver access: the owner invites, the caregiver accepts with a code, the owner can revoke."""

import hmac

from fastapi import APIRouter

from app.api.deps import CurrentUser, Db, audit, get_owned, set_consent, today
from app.core.errors import AppError
from app.core.security import hash_token, new_invite_code, normalize_invite_code
from app.db.models import Grant, Notification, Profile
from app.schemas.schemas import AcceptIn, InviteIn

router = APIRouter(prefix="/api", tags=["caregivers"])

MAX_CODE_ATTEMPTS = 5


@router.post("/profiles/{profile_id}/grants", status_code=201)
def invite(profile_id: str, payload: InviteIn, user: CurrentUser, db: Db) -> dict:
    """Returns a code once. The owner passes it on themselves, because a typed email
    address is not proof that the account behind it belongs to the right person."""
    profile = get_owned(db, user, profile_id)
    if payload.email == user.email:
        raise AppError(409, "You already have full access to this profile.")
    if payload.expires_at < today():
        raise AppError(422, "The access end date is in the past.")
    live = db.query(Grant).filter(
        Grant.profile_id == profile_id,
        Grant.caregiver_email == payload.email,
        Grant.status.in_(("pending", "active")),
        Grant.expires_at >= today(),
    )
    if live.first():
        raise AppError(409, "This person already has access or an open invite. Revoke it first.")
    code = new_invite_code()
    grant = Grant(
        profile_id=profile_id,
        caregiver_name=payload.name,
        caregiver_email=payload.email,
        # "view" is always included: no other permission makes sense without it.
        scopes=list(dict.fromkeys(["view", *payload.scopes])),
        code_hash=hash_token(normalize_invite_code(code)),
        expires_at=payload.expires_at,
    )
    db.add(grant)
    set_consent(db, user.id, "caregiverAccess", True)
    audit(db, user, "invited caregiver", f"{payload.name} for {profile.name}")
    db.commit()
    return {"id": grant.id, "code": code}


@router.post("/grants/{grant_id}/revoke", status_code=204)
def revoke(grant_id: str, user: CurrentUser, db: Db) -> None:
    grant = db.get(Grant, grant_id)
    if grant is None:
        raise AppError(404, "Access not found.")
    profile = db.get(Profile, grant.profile_id)
    # Either side can end it: the owner, or the caregiver who no longer wants access.
    if user.id not in (profile.owner_id, grant.caregiver_id):
        raise AppError(404, "Access not found.")
    grant.status = "revoked"
    audit(db, user, "revoked caregiver access", f"{grant.caregiver_name} for {profile.name}", profile.owner_id)
    db.commit()


def _my_invite(db: Db, user: CurrentUser, grant_id: str) -> Grant:
    grant = db.get(Grant, grant_id)
    if (
        grant is None
        or grant.caregiver_email != user.email
        or grant.status != "pending"
        or grant.expires_at < today()
    ):
        raise AppError(404, "This invite is no longer open.")
    return grant


@router.post("/invites/{grant_id}/accept", status_code=204)
def accept(grant_id: str, payload: AcceptIn, user: CurrentUser, db: Db) -> None:
    grant = _my_invite(db, user, grant_id)
    if not hmac.compare_digest(hash_token(normalize_invite_code(payload.code)), grant.code_hash):
        grant.failed_attempts += 1
        if grant.failed_attempts >= MAX_CODE_ATTEMPTS:
            grant.status = "revoked"
        db.commit()
        if grant.status == "revoked":
            raise AppError(403, "Too many wrong codes. Ask for a new invite.")
        left = MAX_CODE_ATTEMPTS - grant.failed_attempts
        raise AppError(403, f"That code is not correct. {left} attempt(s) left.")
    profile = db.get(Profile, grant.profile_id)
    grant.status = "active"
    grant.caregiver_id = user.id
    db.add(
        Notification(
            user_id=profile.owner_id,
            profile_id=profile.id,
            tone="info",
            title=f"{user.name} accepted your invite",
            body=f"They can now see {profile.name}’s profile until {grant.expires_at}.",
        )
    )
    audit(db, user, "accepted caregiver invite", profile.name, profile.owner_id)
    db.commit()


@router.post("/invites/{grant_id}/decline", status_code=204)
def decline(grant_id: str, user: CurrentUser, db: Db) -> None:
    grant = _my_invite(db, user, grant_id)
    grant.status = "declined"
    db.commit()
