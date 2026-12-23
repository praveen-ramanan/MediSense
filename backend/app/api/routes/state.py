"""Everything the signed-in user may see, in one call. The app reloads this after each change."""

import datetime

from fastapi import APIRouter
from sqlalchemy.orm import Session

from app.api.deps import Access, CurrentUser, Db, accessible_profiles, get_access, audit, iso
from app.core.errors import AppError
from app.core.plans import PLANS
from app.db.models import (
    AuditEvent,
    Consent,
    DoseLog,
    Grant,
    Invoice,
    Medication,
    Notification,
    Profile,
    Report,
    SupportTicket,
    User,
    utcnow,
)
from app.schemas.schemas import ReminderSettings

router = APIRouter(prefix="/api", tags=["app"])


def medication_out(m: Medication) -> dict:
    return {
        "id": m.id,
        "profileId": m.profile_id,
        "rawName": m.raw_name,
        "generic": m.generic,
        "brand": m.brand,
        "strength": m.strength,
        "form": m.form,
        "status": m.status,
        "confidence": m.confidence,
        "matchScore": round(m.match_score),
        "userConfirmed": m.user_confirmed,
        "times": m.times,
        "withFood": m.with_food,
        "addedAt": iso(m.added_at),
    }


def report_out(r: Report) -> dict:
    return {
        **r.snapshot,
        "id": r.id,
        "profileId": r.profile_id,
        "createdAt": iso(r.created_at),
        "source": r.source,
        "rulesetVersion": r.ruleset_version,
        "overall": r.overall,
    }


def grant_out(db: Session, g: Grant) -> dict:
    profile = db.get(Profile, g.profile_id)
    expired = g.status in ("active", "pending") and g.expires_at < utcnow().date().isoformat()
    return {
        "id": g.id,
        "profileId": g.profile_id,
        "profileName": profile.name,
        "ownerName": db.get(User, profile.owner_id).name,
        "caregiverName": g.caregiver_name,
        "caregiverEmail": g.caregiver_email,
        "scopes": g.scopes,
        "status": "expired" if expired else g.status,
        "expiresAt": g.expires_at,
    }


def _history_cutoff(plan: str) -> datetime.datetime:
    days = PLANS[plan].history_days
    return utcnow() - datetime.timedelta(days=days) if days else datetime.datetime.min


def _profile_out(db: Session, a: Access) -> dict:
    p = a.profile
    hidden = (
        db.query(Report)
        .filter(Report.profile_id == p.id, Report.created_at < _history_cutoff(a.owner.plan))
        .count()
    )
    settings = ReminderSettings(**(a.owner.reminder_settings or {}))
    return {
        "id": p.id,
        "name": p.name,
        "dob": p.dob,
        "sex": p.sex,
        "conditions": p.conditions,
        "allergies": p.allergies,
        "isManaged": p.is_managed,
        "relation": p.relation,
        "hiddenReports": hidden,
        "canScan": PLANS[a.owner.plan].scan,
        "missedDoseAlerts": settings.caregiver_missed_dose_alert,
        "access": {
            "isOwner": a.is_owner,
            "ownerName": a.owner.name,
            "scopes": list(a.scopes),
            "expiresAt": a.expires_at,
        },
    }


def build_state(db: Session, user: User) -> dict:
    accesses = accessible_profiles(db, user)
    ids = [a.profile.id for a in accesses]
    since = (utcnow() - datetime.timedelta(days=8)).date().isoformat()

    reports: list[Report] = []
    for a in accesses:
        query = db.query(Report).filter(
            Report.profile_id == a.profile.id, Report.created_at >= _history_cutoff(a.owner.plan)
        )
        reports += query.all()
    reports.sort(key=lambda r: r.created_at, reverse=True)

    taken: dict[str, list[str]] = {}
    for d in db.query(DoseLog).filter(DoseLog.profile_id.in_(ids), DoseLog.day >= since):
        taken.setdefault(f"{d.profile_id}:{d.day}", []).append(f"{d.medication_id}@{d.time}")

    own_ids = [a.profile.id for a in accesses if a.is_owner]
    given = db.query(Grant).filter(Grant.profile_id.in_(own_ids)).order_by(Grant.created_at.desc())
    invites = db.query(Grant).filter(Grant.caregiver_email == user.email, Grant.status == "pending")
    # A caregiver only sees alerts for profiles they can still open.
    notifications = [
        n
        for n in db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        if n.profile_id is None or n.profile_id in ids
    ]

    return {
        "user": {"id": user.id, "name": user.name, "email": user.email},
        "plan": user.plan,
        "billingCycle": user.billing_cycle,
        "profiles": [_profile_out(db, a) for a in accesses],
        "medications": [
            medication_out(m)
            for m in db.query(Medication)
            .filter(Medication.profile_id.in_(ids))
            .order_by(Medication.added_at, Medication.raw_name)
        ],
        "reports": [report_out(r) for r in reports],
        "taken": taken,
        "grants": [grant_out(db, g) for g in given],
        "invites": [g for g in (grant_out(db, g) for g in invites) if g["status"] == "pending"],
        "notifications": [
            {
                "id": n.id,
                "profileId": n.profile_id,
                "tone": n.tone,
                "title": n.title,
                "body": n.body,
                "createdAt": iso(n.created_at),
                "read": n.read,
            }
            for n in notifications
        ],
        "invoices": [
            {
                "id": f"DEMO-{i.id[:8].upper()}",
                "date": i.created_at.date().isoformat(),
                "amountPaise": i.amount_paise,
                "plan": i.plan,
            }
            for i in db.query(Invoice).filter(Invoice.user_id == user.id).order_by(Invoice.created_at.desc())
        ],
        "consents": {
            c.key: {"granted": c.granted, "at": iso(c.at)}
            for c in db.query(Consent).filter(Consent.user_id == user.id)
        },
        "reminderSettings": ReminderSettings(**(user.reminder_settings or {})).model_dump(by_alias=True),
        "audit": [
            {
                "id": e.id,
                "ts": iso(e.ts),
                "actor": e.actor_name,
                "role": e.role,
                "action": e.action,
                "entity": e.detail,
            }
            for e in db.query(AuditEvent)
            .filter(AuditEvent.account_id == user.id)
            .order_by(AuditEvent.ts.desc())
            .limit(50)
        ],
        "tickets": [
            {
                "id": t.id,
                "subject": t.subject,
                "message": t.message,
                "status": t.status,
                "reply": t.reply,
                "createdAt": iso(t.created_at),
            }
            for t in db.query(SupportTicket)
            .filter(SupportTicket.user_id == user.id)
            .order_by(SupportTicket.created_at.desc())
        ],
    }


@router.get("/state")
def get_state(user: CurrentUser, db: Db) -> dict:
    return build_state(db, user)


@router.get("/reports/{report_id}")
def get_report(report_id: str, user: CurrentUser, db: Db) -> dict:
    """Opening a shared report is written to the owner's access log."""
    report = db.get(Report, report_id)
    if report is None:
        raise AppError(404, "Report not found.")
    try:
        access = get_access(db, user, report.profile_id)
    except AppError:
        raise AppError(404, "Report not found.") from None
    if report.created_at < _history_cutoff(access.owner.plan):
        raise AppError(403, "Reports older than 30 days need a paid plan.")
    if not access.is_owner:
        audit(db, user, "viewed report", access.profile.name, access.owner.id)
        db.commit()
    return report_out(report)
