"""Staff console. No route here returns a medicine list, a report or a full email address."""

import datetime
import time

from fastapi import APIRouter
from sqlalchemy import func, text

from app.api.deps import Admin, Db, audit, iso
from app.api.routes.auth import end_sessions
from app.core.errors import AppError
from app.db.models import (
    AuditEvent,
    Invoice,
    LoginSession,
    Notification,
    Profile,
    Report,
    RuleDraft,
    SupportTicket,
    User,
    utcnow,
)
from app.schemas.schemas import ResolveIn, RuleIn, StatusIn
from app.services.explanation_service import ai_configured
from app.services.interaction_engine import Finding, pair_key, run_golden_set
from app.services.normalization_service import ingredient_names, normalize_medicine_name
from app.services.ocr_service import ocr_available
from app.services.rule_service import EVIDENCE, active_rules

router = APIRouter(prefix="/api/admin", tags=["admin"])

STARTED = time.monotonic()


def mask_email(email: str) -> str:
    """asha@example.com -> a***@e******.com"""
    user, _, domain = email.partition("@")
    host, dot, tld = domain.rpartition(".")
    return f"{user[:1]}***@{host[:1]}{'*' * max(len(host) - 1, 1)}{dot}{tld}"


@router.get("/overview")
def overview(_: Admin, db: Db) -> dict:
    week = utcnow() - datetime.timedelta(days=7)
    patients = db.query(User).filter(User.role == "user")
    recent = db.query(Report).filter(Report.created_at >= week)
    active = (
        db.query(func.count(func.distinct(AuditEvent.actor_id)))
        .filter(AuditEvent.ts >= week, AuditEvent.role != "admin")
        .scalar()
    )
    by_plan = dict(patients.with_entities(User.plan, func.count()).group_by(User.plan).all())
    return {
        "users": patients.count(),
        "activeUsers7d": active,
        "checks7d": recent.count(),
        "highRisk7d": recent.filter(Report.overall == "high").count(),
        "openTickets": db.query(SupportTicket).filter(SupportTicket.status == "open").count(),
        "byPlan": {plan: by_plan.get(plan, 0) for plan in ("free", "premium", "family")},
        "demoInvoices": db.query(Invoice).count(),
        "demoInvoicePaise": db.query(func.coalesce(func.sum(Invoice.amount_paise), 0)).scalar(),
    }


@router.get("/users")
def users(_: Admin, db: Db) -> list[dict]:
    counts = dict(db.query(Profile.owner_id, func.count()).group_by(Profile.owner_id).all())
    return [
        {
            "id": u.id,
            "email": mask_email(u.email),
            "role": u.role,
            "plan": u.plan,
            "profiles": counts.get(u.id, 0),
            "status": u.status,
            "joined": u.created_at.date().isoformat(),
        }
        for u in db.query(User).order_by(User.created_at.desc()).limit(500)
    ]


@router.put("/users/{user_id}/status", status_code=204)
def set_status(user_id: str, payload: StatusIn, admin: Admin, db: Db) -> None:
    user = db.get(User, user_id)
    if user is None:
        raise AppError(404, "User not found.")
    if user.role == "admin":
        raise AppError(409, "Staff accounts can't be suspended from here.")
    user.status = payload.status
    if payload.status == "suspended":
        end_sessions(db, user.id)
    audit(db, admin, "suspended user" if payload.status == "suspended" else "reactivated user", mask_email(user.email))
    db.commit()


# ---------- interaction rules (two people for every change) ----------


def _rule_out(r: RuleDraft, admin: User) -> dict:
    return {
        "id": r.id,
        "drugA": r.drug_a,
        "drugB": r.drug_b,
        "severity": r.severity,
        "mechanism": r.mechanism,
        "recommendation": r.recommendation,
        "source": r.source,
        "maker": r.maker_name,
        "checker": r.checker_name,
        "status": r.status,
        "isMine": r.maker_id == admin.id,
    }


@router.get("/rules")
def rules(admin: Admin, db: Db) -> dict:
    live, version = active_rules(db)
    return {
        "version": version,
        "total": len(live),
        "golden": run_golden_set(live),
        "medicines": sorted(ingredient_names()),
        "drafts": [
            _rule_out(r, admin) for r in db.query(RuleDraft).order_by(RuleDraft.created_at.desc())
        ],
    }


@router.post("/rules", status_code=201)
def draft_rule(payload: RuleIn, admin: Admin, db: Db) -> dict:
    drugs = []
    for name in (payload.drug_a, payload.drug_b):
        match = normalize_medicine_name(name)
        if match.confidence != "exact":
            raise AppError(422, f"“{name}” is not in the medicine list, so users could never match it.")
        if match.generic_name not in ingredient_names():
            raise AppError(422, f"“{name}” contains several ingredients. Write the rule for one ingredient.")
        drugs.append(match.generic_name)
    if drugs[0] == drugs[1]:
        raise AppError(422, "A rule needs two different medicines.")
    drugs.sort()
    open_draft = db.query(RuleDraft).filter(
        RuleDraft.drug_a == drugs[0], RuleDraft.drug_b == drugs[1], RuleDraft.status != "published"
    )
    if open_draft.first():
        raise AppError(409, "There is already an open draft for this pair.")
    rule = RuleDraft(
        drug_a=drugs[0],
        drug_b=drugs[1],
        maker_id=admin.id,
        maker_name=admin.name,
        **payload.model_dump(exclude={"drug_a", "drug_b"}),
    )
    db.add(rule)
    audit(db, admin, "drafted rule", " + ".join(drugs))
    db.commit()
    return {"id": rule.id}


def _rule_or_404(db: Db, rule_id: str) -> RuleDraft:
    rule = db.get(RuleDraft, rule_id)
    if rule is None:
        raise AppError(404, "Rule not found.")
    return rule


@router.post("/rules/{rule_id}/approve", status_code=204)
def approve_rule(rule_id: str, admin: Admin, db: Db) -> None:
    rule = _rule_or_404(db, rule_id)
    if rule.status != "draft":
        raise AppError(409, "Only drafts can be approved.")
    if rule.maker_id == admin.id:
        raise AppError(403, "A second reviewer must approve this rule. You can't approve your own change.")
    rule.status, rule.checker_name = "approved", admin.name
    audit(db, admin, "approved rule", f"{rule.drug_a} + {rule.drug_b}")
    db.commit()


@router.post("/rules/{rule_id}/publish", status_code=204)
def publish_rule(rule_id: str, admin: Admin, db: Db) -> None:
    rule = _rule_or_404(db, rule_id)
    if rule.status != "approved":
        raise AppError(409, "Only approved rules can be published.")
    # Regression gate: try the rule first and refuse it if a reviewed pair changes.
    candidate, _ = active_rules(db)
    candidate[pair_key(rule.drug_a, rule.drug_b)] = Finding(
        **{k: getattr(rule, k) for k in ("drug_a", "drug_b", "severity", "mechanism", "recommendation", "source")},
        evidence_level=EVIDENCE,
    )
    broken = [g["pair"] for g in run_golden_set(candidate) if not g["pass"]]
    if broken:
        raise AppError(409, f"Not published: it would change the reviewed result for {', '.join(broken)}.")
    rule.status, rule.published_at = "published", utcnow()
    audit(db, admin, "published rule", f"{rule.drug_a} + {rule.drug_b}")
    db.commit()


# ---------- audit, support, health ----------


@router.get("/audit")
def audit_log(_: Admin, db: Db) -> list[dict]:
    """Patient entries show the action only. The detail can name a medicine, so staff don't see it."""
    return [
        {
            "id": e.id,
            "ts": iso(e.ts),
            "actor": e.actor_name if e.role == "admin" else f"user {e.actor_id[:6]}",
            "role": e.role,
            "action": e.action,
            "entity": e.detail if e.role == "admin" else "",
        }
        for e in db.query(AuditEvent).order_by(AuditEvent.ts.desc()).limit(200)
    ]


@router.get("/tickets")
def tickets(_: Admin, db: Db) -> list[dict]:
    rows = db.query(SupportTicket, User).join(User, User.id == SupportTicket.user_id)
    rows = rows.order_by(SupportTicket.status, SupportTicket.created_at.desc()).limit(200)
    return [
        {
            "id": t.id,
            "from": mask_email(u.email),
            "subject": t.subject,
            "message": t.message,
            "status": t.status,
            "reply": t.reply,
            "createdAt": iso(t.created_at),
        }
        for t, u in rows
    ]


@router.post("/tickets/{ticket_id}/resolve", status_code=204)
def resolve_ticket(ticket_id: str, payload: ResolveIn, admin: Admin, db: Db) -> None:
    ticket = db.get(SupportTicket, ticket_id)
    if ticket is None:
        raise AppError(404, "Ticket not found.")
    if ticket.status == "resolved":
        raise AppError(409, "This ticket is already resolved.")
    ticket.status, ticket.reply = "resolved", payload.reply
    db.add(
        Notification(
            user_id=ticket.user_id,
            tone="info",
            title="Support answered your question",
            body=f"“{ticket.subject}”. Read the answer on the Help page.",
        )
    )
    audit(db, admin, "resolved ticket", ticket.id[:8])
    db.commit()


@router.get("/health")
def health(_: Admin, db: Db) -> list[dict]:
    started = time.perf_counter()
    db.execute(text("SELECT 1"))
    db_ms = (time.perf_counter() - started) * 1000
    live, version = active_rules(db)
    golden = run_golden_set(live)
    passed = sum(g["pass"] for g in golden)
    ocr = ocr_available()
    sessions = db.query(LoginSession).filter(LoginSession.expires_at > utcnow()).count()
    minutes = int((time.monotonic() - STARTED) // 60)
    return [
        {"name": "Database", "value": f"answers in {db_ms:.1f} ms", "ok": db_ms < 250},
        {"name": "Interaction engine", "value": f"{version}, {len(live)} rules", "ok": True},
        {"name": "Golden set", "value": f"{passed}/{len(golden)} pass", "ok": passed == len(golden)},
        {"name": "Photo reading (Tesseract)", "value": "ready" if ocr else "not installed, typing works", "ok": ocr},
        {
            "name": "AI explanations",
            "value": "key set" if ai_configured() else "no key, template used",
            "ok": True,
        },
        {"name": "Email", "value": "not connected, printed in the server window", "ok": False},
        {"name": "Open sessions", "value": str(sessions), "ok": True},
        {"name": "Server uptime", "value": f"{minutes} min", "ok": True},
    ]
