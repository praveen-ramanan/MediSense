"""Request and response shapes. JSON uses camelCase, Python uses snake_case."""

import datetime
import re
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel

Severity = Literal["contraindicated", "major", "moderate", "minor"]
Confidence = Literal["exact", "fuzzy", "unknown"]
OverallRisk = Literal["high", "moderate", "low", "none"]
Plan = Literal["free", "premium", "family"]
Cycle = Literal["monthly", "yearly"]
Sex = Literal["female", "male", "other", "unspecified"]
Scope = Literal["view", "edit_medicines", "upload", "reminders"]
ConsentKey = Literal["account", "healthData", "aiExplanation", "aiChat", "caregiverAccess", "communications"]

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def _strip(v):
    return v.strip() if isinstance(v, str) else v


def _email(v: str) -> str:
    v = v.lower()
    if not EMAIL_RE.match(v):
        raise ValueError("Enter a valid email address.")
    return v


def _password(v: str) -> str:
    if len(v) < 10:
        raise ValueError("Use at least 10 characters.")
    if not re.search(r"[A-Za-z]", v) or not re.search(r"\d", v):
        raise ValueError("Use letters and at least one number.")
    return v


def _date(v: str) -> str:
    try:
        return datetime.date.fromisoformat(v).isoformat()
    except ValueError:
        raise ValueError("Use a date like 2026-12-31.") from None


def _dob(v: str) -> str:
    if not v:
        return ""
    v = _date(v)
    if not "1900-01-01" <= v <= datetime.date.today().isoformat():
        raise ValueError("Enter a real date of birth.")
    return v


def _times(v: list[str]) -> list[str]:
    if any(not TIME_RE.match(t) for t in v):
        raise ValueError("Use 24-hour times like 08:00, 20:30.")
    return sorted(set(v))


def _tags(v: list[str]) -> list[str]:
    seen: dict[str, str] = {}
    for tag in (t.strip() for t in v):
        if tag:
            seen.setdefault(tag.lower(), tag)
    return list(seen.values())


Name = Annotated[str, BeforeValidator(_strip), Field(min_length=1, max_length=120)]
Email = Annotated[str, BeforeValidator(_strip), Field(max_length=254), AfterValidator(_email)]
NewPassword = Annotated[str, Field(max_length=200), AfterValidator(_password)]
Day = Annotated[str, AfterValidator(_date)]
Dob = Annotated[str, AfterValidator(_dob)]
Times = Annotated[list[str], Field(max_length=12), AfterValidator(_times)]
Tag = Annotated[str, Field(max_length=80)]
Tags = Annotated[list[Tag], Field(max_length=50), AfterValidator(_tags)]


class Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


# ---------- accounts ----------


class RegisterIn(Model):
    name: Name
    email: Email
    password: NewPassword
    accept_terms: bool
    health_consent: bool
    ai_consent: bool = False
    communications_consent: bool = False
    dob: Dob = ""
    allergies: Tags = []

    @model_validator(mode="after")
    def required_consents(self):
        if not self.accept_terms:
            raise ValueError("You need to accept the terms and privacy notice.")
        if not self.health_consent:
            raise ValueError("Health-data consent is needed to store medicines.")
        return self


class LoginIn(Model):
    email: Annotated[str, BeforeValidator(_strip), Field(max_length=254)]
    password: str = Field(max_length=200)
    portal: Literal["patient", "caregiver", "admin"] = "patient"


class ForgotIn(Model):
    email: Email


class ResetIn(Model):
    token: str = Field(max_length=200)
    password: NewPassword


class ChangePasswordIn(Model):
    current_password: str = Field(max_length=200)
    new_password: NewPassword


class PasswordIn(Model):
    password: str = Field(max_length=200)


class UserOut(Model):
    id: str
    name: str
    email: str
    role: str
    plan: str


# ---------- profiles and medicines ----------


class ProfileIn(Model):
    name: Name
    dob: Dob = ""
    relation: str = Field(default="Other", max_length=30)


class ProfilePatch(Model):
    name: Name | None = None
    dob: Dob | None = None
    sex: Sex | None = None
    conditions: Tags | None = None
    allergies: Tags | None = None


class MedicationIn(Model):
    raw_name: Name
    strength: Annotated[str, BeforeValidator(_strip), Field(max_length=40)] = ""
    form: str = Field(default="tablet", max_length=20)
    times: Times = []
    with_food: bool = False


class MedicationPatch(Model):
    status: Literal["current", "past"] | None = None
    times: Times | None = None
    with_food: bool | None = None


class ConfirmIn(Model):
    """The generic the user saw when they confirmed, so a different match can't slip in."""

    generic: str


class DoseIn(Model):
    medication_id: str
    day: Day
    time: str = Field(pattern=TIME_RE.pattern)
    taken: bool


class NormalizedMedicine(Model):
    input_name: str
    generic_name: str
    matched_brand: str | None
    match_score: float
    confidence: Confidence
    suggestion: str | None = None  # the known name behind a fuzzy match
    reason: str | None = None  # why it was not recognised
    note: str | None = None  # something the user should compare with the pack


# ---------- scans ----------


class ScanTextIn(Model):
    text: str = Field(min_length=1, max_length=4000)


class ScanItemIn(Model):
    name: Name
    strength: Annotated[str, BeforeValidator(_strip), Field(max_length=40)] = ""
    # What the user saw and ticked. Empty for a medicine we could not recognise.
    confirmed_generic: str = ""


class ScanConfirmIn(Model):
    items: list[ScanItemIn] = Field(min_length=1, max_length=40)
    save_to_list: bool = True


# ---------- chatbot ----------

Intent = Literal["check_medicines", "check_my_list", "show_my_list", "other"]
Topic = Literal[
    "emergency", "self_harm", "dosage", "stop_or_change", "pregnancy_or_child", "allergy_or_condition",
    "food_or_alcohol", "symptoms", "off_topic",
]
Question = Annotated[str, BeforeValidator(_strip), Field(min_length=1, max_length=500)]


class Understood(Model):
    """What we read in a question. It holds no judgement about safety."""

    intent: Intent
    medicines: list[Name] = Field(default=[], max_length=10)
    topics: list[Topic] = Field(default=[], max_length=9)
    # Names the user should confirm: the AI wrote them differently, or they are also everyday words.
    doubtful: list[Name] = Field(default=[], max_length=10)
    read_by: Literal["ai", "basic"] = "basic"


class ConfirmedName(Model):
    name: Name
    generic: str = Field(max_length=300)  # the match the user saw


class ChatIn(Model):
    message: Question
    earlier: list[Question] = Field(default=[], max_length=4)  # the user's own last questions
    # Sent back after "Did you mean ...?", so the question is not read twice.
    understood: Understood | None = None
    confirmed: list[ConfirmedName] = Field(default=[], max_length=10)
    rejected: list[Name] = Field(default=[], max_length=10)


# ---------- caregivers ----------


class InviteIn(Model):
    name: Name
    email: Email
    scopes: list[Scope] = Field(min_length=1)
    expires_at: Day


class AcceptIn(Model):
    code: str = Field(min_length=1, max_length=20)


# ---------- account settings ----------


class ConsentIn(Model):
    granted: bool


class ReminderSettings(Model):
    browser: bool = False
    snooze_minutes: Literal[5, 10, 15, 30] = 10
    caregiver_missed_dose_alert: bool = True


class ReminderSettingsPatch(Model):
    browser: bool | None = None
    snooze_minutes: Literal[5, 10, 15, 30] | None = None
    caregiver_missed_dose_alert: bool | None = None


class PlanIn(Model):
    plan: Plan
    cycle: Cycle = "monthly"


class TicketIn(Model):
    subject: Annotated[str, BeforeValidator(_strip), Field(min_length=3, max_length=150)]
    message: Annotated[str, BeforeValidator(_strip), Field(min_length=5, max_length=2000)]


# ---------- staff ----------


class StatusIn(Model):
    status: Literal["active", "suspended"]


class RuleIn(Model):
    drug_a: Name
    drug_b: Name
    severity: Severity
    mechanism: Annotated[str, BeforeValidator(_strip), Field(min_length=10, max_length=1000)]
    recommendation: Annotated[str, BeforeValidator(_strip), Field(min_length=10, max_length=1000)]
    source: Annotated[str, BeforeValidator(_strip), Field(min_length=3, max_length=300)]


class ResolveIn(Model):
    reply: Annotated[str, BeforeValidator(_strip), Field(min_length=2, max_length=2000)]
