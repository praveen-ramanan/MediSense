from typing import Annotated

from fastapi import APIRouter, Path, Response

from app.api.deps import SESSION_COOKIE, CurrentUser, Db, audit, iso, set_consent
from app.api.routes.state import build_state
from app.core.errors import AppError
from app.core.plans import PLANS, PRICES_PAISE
from app.core.security import verify_password
from app.db.models import AuditEvent, Invoice, Notification, Profile, SupportTicket, utcnow
from app.schemas.schemas import (
    ConsentIn,
    ConsentKey,
    PasswordIn,
    PlanIn,
    ReminderSettings,
    ReminderSettingsPatch,
    TicketIn,
)

router = APIRouter(prefix="/api", tags=["account"])


@router.put("/consents/{key}", status_code=204)
def put_consent(key: Annotated[ConsentKey, Path()], payload: ConsentIn, user: CurrentUser, db: Db) -> None:
    if key == "account" and not payload.granted:
        raise AppError(409, "The account needs this one. To withdraw it, delete your account.")
    set_consent(db, user.id, key, payload.granted)
    audit(db, user, "gave consent" if payload.granted else "withdrew consent", key)
    db.commit()


@router.patch("/reminder-settings", status_code=204)
def patch_reminders(payload: ReminderSettingsPatch, user: CurrentUser, db: Db) -> None:
    current = ReminderSettings(**(user.reminder_settings or {})).model_dump()
    # A new dict, because SQLAlchemy does not notice changes inside a JSON column.
    user.reminder_settings = {**current, **payload.model_dump(exclude_none=True)}
    db.commit()


@router.post("/notifications/read", status_code=204)
def mark_all_read(user: CurrentUser, db: Db) -> None:
    db.query(Notification).filter(Notification.user_id == user.id).update({"read": True})
    db.commit()


@router.put("/plan", status_code=204)
def change_plan(payload: PlanIn, user: CurrentUser, db: Db) -> None:
    """Demo billing: the plan and its limits change, no payment is taken."""
    count = db.query(Profile).filter(Profile.owner_id == user.id).count()
    limit = PLANS[payload.plan].profiles
    if count > limit:
        raise AppError(
            409, f"The {payload.plan} plan allows {limit} profile(s) and you have {count}. Remove some first."
        )
    user.plan, user.billing_cycle = payload.plan, payload.cycle
    amount = PRICES_PAISE[payload.plan][payload.cycle]
    if amount:
        db.add(Invoice(user_id=user.id, plan=payload.plan, amount_paise=amount))
    audit(db, user, "changed plan", f"{payload.plan} ({payload.cycle})")
    db.commit()


@router.post("/tickets", status_code=201)
def create_ticket(payload: TicketIn, user: CurrentUser, db: Db) -> dict:
    ticket = SupportTicket(user_id=user.id, subject=payload.subject, message=payload.message)
    db.add(ticket)
    db.commit()
    return {"id": ticket.id}


@router.get("/account/export")
def export_account(user: CurrentUser, db: Db) -> dict:
    """The user's own data. Profiles shared with them belong to someone else, so they are left out."""
    state = build_state(db, user)
    own = {p["id"] for p in state["profiles"] if p["access"]["isOwner"]}
    for key in ("medications", "reports"):
        state[key] = [row for row in state[key] if row["profileId"] in own]
    state["profiles"] = [p for p in state["profiles"] if p["id"] in own]
    state["taken"] = {k: v for k, v in state["taken"].items() if k.split(":")[0] in own}
    state["audit"] = [
        {"ts": iso(e.ts), "actor": e.actor_name, "role": e.role, "action": e.action, "entity": e.detail}
        for e in db.query(AuditEvent).filter(AuditEvent.account_id == user.id).order_by(AuditEvent.ts)
    ]
    audit(db, user, "exported data")
    db.commit()
    return {"exportedAt": iso(utcnow()), **state}


@router.post("/account/delete", status_code=204)
def delete_account(payload: PasswordIn, user: CurrentUser, response: Response, db: Db) -> None:
    """Permanent. Foreign keys remove every profile, medicine, report and grant with the user."""
    if not verify_password(payload.password, user.password_hash):
        raise AppError(403, "That password is not correct.")
    db.delete(user)
    db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/")
