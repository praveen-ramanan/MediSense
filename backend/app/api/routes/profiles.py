from fastapi import APIRouter

from app.api.deps import CurrentUser, Db, audit, get_access, get_owned, has_consent
from app.core.errors import AppError
from app.core.plans import PLANS
from app.db.models import DoseLog, Medication, Profile
from app.schemas.schemas import ConfirmIn, DoseIn, MedicationIn, MedicationPatch, ProfileIn, ProfilePatch
from app.services.interaction_engine import Medicine, find_duplicates
from app.services.normalization_service import may_have_more_ingredients, name_key, normalize_medicine_name
from app.services.report_service import create_report

router = APIRouter(prefix="/api", tags=["profiles"])

MAX_MEDICINES = 60


@router.post("/profiles", status_code=201)
def add_profile(payload: ProfileIn, user: CurrentUser, db: Db) -> dict:
    limit = PLANS[user.plan].profiles
    if db.query(Profile).filter(Profile.owner_id == user.id).count() >= limit:
        raise AppError(
            403, f"Your {user.plan} plan allows {limit} profile(s). Change your plan to add more.", "plan_limit"
        )
    if not has_consent(db, user.id, "healthData"):
        raise AppError(403, "Turn on “Store my health data” in the privacy centre first.", "consent_needed")
    profile = Profile(
        owner_id=user.id, name=payload.name, dob=payload.dob, relation=payload.relation, is_managed=True
    )
    db.add(profile)
    db.flush()
    audit(db, user, "created profile", profile.name)
    db.commit()
    return {"id": profile.id}


@router.patch("/profiles/{profile_id}", status_code=204)
def update_profile(profile_id: str, payload: ProfilePatch, user: CurrentUser, db: Db) -> None:
    profile = get_owned(db, user, profile_id)
    get_access(db, user, profile_id, "edit_medicines")  # checks the health-data consent
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(profile, field, value)
    audit(db, user, "updated profile", profile.name)
    db.commit()


@router.delete("/profiles/{profile_id}", status_code=204)
def delete_profile(profile_id: str, user: CurrentUser, db: Db) -> None:
    profile = get_owned(db, user, profile_id)
    if not profile.is_managed:
        raise AppError(409, "Your own profile is deleted with your account.")
    audit(db, user, "deleted profile", profile.name)
    db.delete(profile)
    db.commit()


# ---------- medicines ----------


def _medicine_or_404(db: Db, user: CurrentUser, medication_id: str, scope: str):
    med = db.get(Medication, medication_id)
    if med is None:
        raise AppError(404, "Medicine not found.")
    try:
        return med, get_access(db, user, med.profile_id, scope)
    except AppError as exc:
        raise AppError(404, "Medicine not found.") if exc.status == 404 else exc


def same_product(db: Db, profile_id: str, name: str, generic: str, except_id: str = "") -> Medication | None:
    """The same name twice is a mistake. A different name with the same ingredient is allowed in and warned about,
    because taking two such products is exactly the danger we must show."""
    rows = (
        db.query(Medication)
        .filter(
            Medication.profile_id == profile_id,
            Medication.status == "current",
            Medication.generic == generic,
            Medication.id != except_id,
        )
        .all()
    )
    return next((m for m in rows if name_key(m.raw_name) == name_key(name)), None)


def shared_ingredients(db: Db, med: Medication) -> list[dict]:
    """Ingredients of this medicine that other current medicines also contain."""
    current = db.query(Medication).filter(Medication.profile_id == med.profile_id, Medication.status == "current").all()
    found = find_duplicates(to_engine(m)[0] for m in current)
    mine = set(to_engine(med)[0].ingredients)
    return [d.model_dump(by_alias=True) for d in found if d.ingredient in mine]


@router.post("/profiles/{profile_id}/medications", status_code=201)
def add_medication(profile_id: str, payload: MedicationIn, user: CurrentUser, db: Db) -> dict:
    access = get_access(db, user, profile_id, "edit_medicines")
    match = normalize_medicine_name(payload.raw_name)
    if same_product(db, profile_id, payload.raw_name, match.generic_name):
        raise AppError(409, f"{payload.raw_name} is already in the current list.")
    if db.query(Medication).filter(Medication.profile_id == profile_id).count() >= MAX_MEDICINES:
        raise AppError(409, f"A profile can hold up to {MAX_MEDICINES} medicines. Remove old ones first.")
    med = Medication(
        profile_id=profile_id,
        raw_name=payload.raw_name,
        generic=match.generic_name,
        brand=match.matched_brand,
        strength=payload.strength,
        form=payload.form,
        confidence=match.confidence,
        match_score=match.match_score,
        # An exact match needs no question. A guess waits for the user.
        user_confirmed=match.confidence == "exact",
        times=payload.times,
        with_food=payload.with_food,
    )
    db.add(med)
    db.flush()
    audit(db, user, "added medicine", f"{med.raw_name} for {access.profile.name}", access.owner.id)
    db.commit()
    return {
        "id": med.id,
        "confidence": med.confidence,
        "generic": med.generic,
        "duplicates": shared_ingredients(db, med) if med.confidence != "unknown" else [],
    }


@router.post("/medications/{medication_id}/confirm", status_code=204)
def confirm_medication(medication_id: str, payload: ConfirmIn, user: CurrentUser, db: Db) -> None:
    med, access = _medicine_or_404(db, user, medication_id, "edit_medicines")
    if med.confidence == "unknown":
        raise AppError(409, "This medicine was not recognised, so there is no match to confirm.")
    if payload.generic != med.generic:
        raise AppError(409, "The match changed. Reload the page and check it again.")
    med.user_confirmed = True
    audit(db, user, "confirmed medicine", f"{med.raw_name} is {med.generic}", access.owner.id)
    db.commit()


@router.patch("/medications/{medication_id}", status_code=204)
def update_medication(medication_id: str, payload: MedicationPatch, user: CurrentUser, db: Db) -> None:
    med, access = _medicine_or_404(db, user, medication_id, "edit_medicines")
    if payload.status == "current" and same_product(db, med.profile_id, med.raw_name, med.generic, med.id):
        raise AppError(409, f"{med.raw_name} is already in the current list.")
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(med, field, value)
    action = f"moved medicine to {payload.status}" if payload.status else "updated schedule"
    audit(db, user, action, f"{med.raw_name} for {access.profile.name}", access.owner.id)
    db.commit()


@router.delete("/medications/{medication_id}", status_code=204)
def delete_medication(medication_id: str, user: CurrentUser, db: Db) -> None:
    med, access = _medicine_or_404(db, user, medication_id, "edit_medicines")
    audit(db, user, "removed medicine", f"{med.raw_name} for {access.profile.name}", access.owner.id)
    db.delete(med)
    db.commit()


@router.put("/profiles/{profile_id}/doses", status_code=204)
def set_dose(profile_id: str, payload: DoseIn, user: CurrentUser, db: Db) -> None:
    """Says "taken: true/false" instead of toggling, so a double tap can't undo itself."""
    get_access(db, user, profile_id, "reminders")
    med = db.get(Medication, payload.medication_id)
    if med is None or med.profile_id != profile_id or payload.time not in med.times:
        raise AppError(404, "That dose is not on the schedule.")
    row = (
        db.query(DoseLog)
        .filter(
            DoseLog.medication_id == med.id, DoseLog.day == payload.day, DoseLog.time == payload.time
        )
        .first()
    )
    if payload.taken and row is None:
        db.add(DoseLog(profile_id=profile_id, medication_id=med.id, day=payload.day, time=payload.time))
    elif not payload.taken and row is not None:
        db.delete(row)
    db.commit()


# ---------- interaction check ----------


def to_engine(med: Medication) -> tuple[Medicine, str]:
    if med.confidence == "unknown":
        reason = normalize_medicine_name(med.raw_name).reason or ""
        return Medicine(med.raw_name, med.generic, False, reason), "unknown"
    more = may_have_more_ingredients(med.brand)
    return Medicine(med.raw_name, med.generic, maybe_more=more), med.confidence


@router.post("/profiles/{profile_id}/checks", status_code=201)
def run_check(profile_id: str, user: CurrentUser, db: Db) -> dict:
    """Checks the saved current list. The server decides what goes in, not the browser."""
    access = get_access(db, user, profile_id, "edit_medicines")
    meds = (
        db.query(Medication)
        .filter(Medication.profile_id == profile_id, Medication.status == "current")
        .order_by(Medication.added_at)
        .all()
    )
    if len(meds) < 2:
        raise AppError(409, "Add at least two medicines to check interactions.")
    waiting = [m.raw_name for m in meds if m.confidence == "fuzzy" and not m.user_confirmed]
    if waiting:
        raise AppError(409, f"Confirm these medicines first: {', '.join(waiting)}.", "confirm_first")
    use_ai = has_consent(db, access.owner.id, "aiExplanation")
    report = create_report(db, access.profile, [to_engine(m) for m in meds], "manual", use_ai)
    audit(db, user, "checked interactions", access.profile.name, access.owner.id)
    db.commit()
    return {"id": report.id}
