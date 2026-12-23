"""Database tables.

user -> profile -> medicines / scans / reports / dose log
              \\-> grant -> caregiver (another user)

Everything under a user or a profile is deleted with it (ON DELETE CASCADE).
"""

import datetime
import uuid

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


def new_id() -> str:
    return uuid.uuid4().hex


def utcnow() -> datetime.datetime:
    """Naive UTC, which is what SQLite stores."""
    return datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)


def _id() -> Mapped[str]:
    return mapped_column(String(32), primary_key=True, default=new_id)


def _user_fk() -> Mapped[str]:
    return mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)


def _profile_fk() -> Mapped[str]:
    return mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = _id()
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)  # always lower case
    password_hash: Mapped[str] = mapped_column(String(200))
    role: Mapped[str] = mapped_column(String(10), default="user")  # "user" | "admin"
    status: Mapped[str] = mapped_column(String(10), default="active")  # "active" | "suspended"
    plan: Mapped[str] = mapped_column(String(10), default="free")
    billing_cycle: Mapped[str] = mapped_column(String(10), default="monthly")
    reminder_settings: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow)


class LoginSession(Base):
    __tablename__ = "login_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = _user_fk()
    expires_at: Mapped[datetime.datetime] = mapped_column(DateTime)


class PasswordReset(Base):
    __tablename__ = "password_resets"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = _user_fk()
    expires_at: Mapped[datetime.datetime] = mapped_column(DateTime)


class Consent(Base):
    __tablename__ = "consents"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    key: Mapped[str] = mapped_column(String(30), primary_key=True)
    granted: Mapped[bool] = mapped_column(Boolean)
    at: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow)


class Profile(Base):
    __tablename__ = "profiles"

    id: Mapped[str] = _id()
    owner_id: Mapped[str] = _user_fk()
    name: Mapped[str] = mapped_column(String(120))
    dob: Mapped[str] = mapped_column(String(10), default="")  # YYYY-MM-DD or ""
    sex: Mapped[str] = mapped_column(String(12), default="unspecified")
    conditions: Mapped[list] = mapped_column(JSON, default=list)
    allergies: Mapped[list] = mapped_column(JSON, default=list)
    is_managed: Mapped[bool] = mapped_column(Boolean, default=False)
    relation: Mapped[str | None] = mapped_column(String(30), nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow)


class Medication(Base):
    __tablename__ = "medications"

    id: Mapped[str] = _id()
    profile_id: Mapped[str] = _profile_fk()
    raw_name: Mapped[str] = mapped_column(String(120))
    generic: Mapped[str] = mapped_column(String(120))
    brand: Mapped[str | None] = mapped_column(String(120), nullable=True)
    strength: Mapped[str] = mapped_column(String(40), default="")
    form: Mapped[str] = mapped_column(String(20), default="tablet")
    status: Mapped[str] = mapped_column(String(10), default="current")
    confidence: Mapped[str] = mapped_column(String(10))
    match_score: Mapped[float] = mapped_column(Float)
    user_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    times: Mapped[list] = mapped_column(JSON, default=list)
    with_food: Mapped[bool] = mapped_column(Boolean, default=False)
    added_at: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow)


class Scan(Base):
    """A prescription that was read but not yet confirmed. The image is never stored."""

    __tablename__ = "scans"

    id: Mapped[str] = _id()
    profile_id: Mapped[str] = _profile_fk()
    status: Mapped[str] = mapped_column(String(15), default="needs_review")  # -> "confirmed"
    method: Mapped[str] = mapped_column(String(10))  # "image" | "text"
    items: Mapped[list] = mapped_column(JSON, default=list)
    skipped_lines: Mapped[list] = mapped_column(JSON, default=list)
    report_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow)


class Report(Base):
    """A snapshot. It is never recomputed, so it always shows what the user saw."""

    __tablename__ = "reports"

    id: Mapped[str] = _id()
    profile_id: Mapped[str] = _profile_fk()
    source: Mapped[str] = mapped_column(String(10))  # "manual" | "scan"
    ruleset_version: Mapped[str] = mapped_column(String(40))
    overall: Mapped[str] = mapped_column(String(10))
    snapshot: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow)


class DoseLog(Base):
    """One row per ticked dose."""

    __tablename__ = "dose_log"
    __table_args__ = (UniqueConstraint("medication_id", "day", "time"),)

    id: Mapped[str] = _id()
    profile_id: Mapped[str] = _profile_fk()
    medication_id: Mapped[str] = mapped_column(ForeignKey("medications.id", ondelete="CASCADE"))
    day: Mapped[str] = mapped_column(String(10), index=True)
    time: Mapped[str] = mapped_column(String(5))
    taken_at: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow)


class Grant(Base):
    """Caregiver access to one profile, limited by scope and expiry date."""

    __tablename__ = "grants"

    id: Mapped[str] = _id()
    profile_id: Mapped[str] = _profile_fk()
    caregiver_name: Mapped[str] = mapped_column(String(120))
    caregiver_email: Mapped[str] = mapped_column(String(254), index=True)
    caregiver_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    scopes: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(10), default="pending")  # pending|active|revoked|declined
    code_hash: Mapped[str] = mapped_column(String(64))
    failed_attempts: Mapped[int] = mapped_column(Integer, default=0)
    expires_at: Mapped[str] = mapped_column(String(10))  # last valid day, YYYY-MM-DD
    created_at: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow)


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = _id()
    user_id: Mapped[str] = _user_fk()
    profile_id: Mapped[str | None] = mapped_column(
        ForeignKey("profiles.id", ondelete="CASCADE"), nullable=True
    )
    tone: Mapped[str] = mapped_column(String(10))
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(String(500), default="")
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow)


class AuditEvent(Base):
    """Who did what. `detail` can name a medicine, so only the account owner sees it, never staff."""

    __tablename__ = "audit_events"

    id: Mapped[str] = _id()
    # The account whose data was touched. Null for staff actions.
    account_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    actor_id: Mapped[str] = mapped_column(String(32))
    actor_name: Mapped[str] = mapped_column(String(120))
    role: Mapped[str] = mapped_column(String(12))  # patient | caregiver | admin
    action: Mapped[str] = mapped_column(String(80))
    detail: Mapped[str] = mapped_column(String(300), default="")
    ts: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow, index=True)


class RuleDraft(Base):
    """A staff-proposed interaction rule. Published rules join the curated dataset."""

    __tablename__ = "rule_drafts"

    id: Mapped[str] = _id()
    drug_a: Mapped[str] = mapped_column(String(120))
    drug_b: Mapped[str] = mapped_column(String(120))
    severity: Mapped[str] = mapped_column(String(20))
    mechanism: Mapped[str] = mapped_column(String(1000))
    recommendation: Mapped[str] = mapped_column(String(1000))
    source: Mapped[str] = mapped_column(String(300))
    maker_id: Mapped[str] = mapped_column(String(32))
    maker_name: Mapped[str] = mapped_column(String(120))
    checker_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    status: Mapped[str] = mapped_column(String(10), default="draft")  # draft|approved|published
    created_at: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow)
    published_at: Mapped[datetime.datetime | None] = mapped_column(DateTime, nullable=True)


class Invoice(Base):
    """Demo billing only. No payment is ever taken."""

    __tablename__ = "invoices"

    id: Mapped[str] = _id()
    user_id: Mapped[str] = _user_fk()
    plan: Mapped[str] = mapped_column(String(10))
    amount_paise: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow)


class SupportTicket(Base):
    __tablename__ = "support_tickets"

    id: Mapped[str] = _id()
    user_id: Mapped[str] = _user_fk()
    subject: Mapped[str] = mapped_column(String(150))
    message: Mapped[str] = mapped_column(String(2000))
    status: Mapped[str] = mapped_column(String(10), default="open")  # open|resolved
    reply: Mapped[str] = mapped_column(String(2000), default="")
    created_at: Mapped[datetime.datetime] = mapped_column(DateTime, default=utcnow)
