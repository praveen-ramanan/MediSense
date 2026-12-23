"""Read a prescription -> the user reviews it -> only then does the check run."""

from fastapi import APIRouter, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import Access, CurrentUser, Db, audit, get_access, has_consent
from app.api.routes.profiles import MAX_MEDICINES, same_product, to_engine
from app.core.errors import AppError
from app.core.plans import PLANS
from app.db.models import Medication, Scan
from app.schemas.schemas import ScanConfirmIn, ScanTextIn
from app.services.interaction_engine import Medicine
from app.services.normalization_service import may_have_more_ingredients, name_key, normalize_medicine_name
from app.services.ocr_service import OcrLine, OCRUnavailableError, UnreadableImageError, read_image
from app.services.prescription_parser import parse_lines
from app.services.report_service import create_report

router = APIRouter(prefix="/api", tags=["scans"])

MAX_IMAGE_BYTES = 10 * 1024 * 1024


def _allowed(db: Session, user, profile_id: str) -> Access:
    access = get_access(db, user, profile_id, "upload")
    if not PLANS[access.owner.plan].scan:
        raise AppError(403, "Prescription scanning is part of the Premium plan.", "plan_limit")
    return access


def _start(db: Session, access: Access, user, lines: list[OcrLine], method: str) -> dict:
    items, skipped = parse_lines(lines)
    scan = Scan(profile_id=access.profile.id, method=method, items=items, skipped_lines=skipped)
    db.add(scan)
    audit(db, user, "read a prescription", access.profile.name, access.owner.id)
    db.commit()
    return {"id": scan.id, "items": items, "skippedLines": skipped}


@router.post("/profiles/{profile_id}/scans/image", status_code=201)
def scan_image(profile_id: str, file: UploadFile, user: CurrentUser, db: Db) -> dict:
    """The photo is read in memory and never saved."""
    access = _allowed(db, user, profile_id)
    data = file.file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise AppError(413, "That image is larger than 10 MB. Try a smaller photo.")
    try:
        lines = read_image(data)
    except OCRUnavailableError as exc:
        raise AppError(503, str(exc), "ocr_unavailable") from exc
    except UnreadableImageError as exc:
        raise AppError(422, str(exc), "unreadable_image") from exc
    if not lines:
        raise AppError(422, "We could not read any text in that photo. Try a sharper one.", "unreadable_image")
    return _start(db, access, user, lines, "image")


@router.post("/profiles/{profile_id}/scans/text", status_code=201)
def scan_text(profile_id: str, payload: ScanTextIn, user: CurrentUser, db: Db) -> dict:
    """Typed prescription lines go through the same review as a photo."""
    access = _allowed(db, user, profile_id)
    lines = [OcrLine(line, 100) for line in payload.text.splitlines() if line.strip()]
    if not lines:
        raise AppError(422, "Type at least one line of the prescription.")
    return _start(db, access, user, lines, "text")


@router.post("/scans/{scan_id}/confirm", status_code=201)
def confirm_scan(scan_id: str, payload: ScanConfirmIn, user: CurrentUser, db: Db) -> dict:
    """Runs the check on what the user confirmed plus the medicines already on the current list.

    A new prescription matters most next to what the person already takes.
    """
    scan = db.get(Scan, scan_id)
    if scan is None:
        raise AppError(404, "Scan not found.")
    access = _allowed(db, user, scan.profile_id)
    if scan.status != "needs_review":
        raise AppError(409, "This prescription was already confirmed.", "already_confirmed")
    if payload.save_to_list:
        get_access(db, user, scan.profile_id, "edit_medicines")

    matches = [(item, normalize_medicine_name(item.name)) for item in payload.items]
    for item, match in matches:
        # The browser sends the generic the user agreed to. If it is missing or
        # differs from our match, nobody confirmed this medicine.
        if match.confidence != "unknown" and item.confirmed_generic != match.generic_name:
            raise AppError(
                409, f"Please confirm “{item.name}” ({match.generic_name}) first.", "confirm_first"
            )

    existing = (
        db.query(Medication)
        .filter(Medication.profile_id == scan.profile_id, Medication.status == "current")
        .order_by(Medication.added_at)
        .all()
    )
    to_check: list[tuple[Medicine, str]] = []
    seen: set[tuple[str, str]] = set()  # same name and ingredients; another name is a possible double dose
    for item, match in matches:
        product = (name_key(item.name), match.generic_name)
        if product in seen:
            continue
        seen.add(product)
        known = match.confidence != "unknown"
        more = may_have_more_ingredients(match.matched_brand)
        medicine = Medicine(item.name, match.generic_name, known, match.reason or "", more)
        to_check.append((medicine, match.confidence))
    for med in existing:
        product = (name_key(med.raw_name), med.generic)
        if product in seen:
            continue
        seen.add(product)
        if med.confidence == "fuzzy" and not med.user_confirmed:
            reason = "On the medicine list but not confirmed yet, so it was left out of this check."
            to_check.append((Medicine(med.raw_name, med.generic, False, reason), "unknown"))
        else:
            to_check.append(to_engine(med))

    if payload.save_to_list:
        forms = {i["name"].lower(): i.get("form", "tablet") for i in scan.items}
        room = MAX_MEDICINES - db.query(Medication).filter(Medication.profile_id == scan.profile_id).count()
        for item, match in matches:
            if same_product(db, scan.profile_id, item.name, match.generic_name):
                continue
            if room <= 0:
                raise AppError(409, f"A profile can hold up to {MAX_MEDICINES} medicines.")
            room -= 1
            db.add(
                Medication(
                    profile_id=scan.profile_id,
                    raw_name=item.name,
                    generic=match.generic_name,
                    brand=match.matched_brand,
                    strength=item.strength,
                    form=forms.get(item.name.lower(), "tablet"),
                    confidence=match.confidence,
                    match_score=match.match_score,
                    user_confirmed=match.confidence != "unknown",
                )
            )
            db.flush()

    use_ai = has_consent(db, access.owner.id, "aiExplanation")
    report = create_report(db, access.profile, to_check, "scan", use_ai)
    scan.status = "confirmed"
    scan.report_id = report.id
    audit(db, user, "confirmed prescription", access.profile.name, access.owner.id)
    db.commit()
    return {"id": report.id}
