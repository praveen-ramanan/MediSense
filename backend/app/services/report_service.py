import json

from sqlalchemy.orm import Session

from app.db.models import Prescription
from app.schemas.schemas import RiskReport
from app.services.explanation_service import explain_interactions
from app.services.interaction_engine import compute_overall_risk, find_interactions
from app.services.normalization_service import normalize_medicine_list


def build_report_for_names(
    db: Session,
    patient_id: int,
    medicine_names: list[str],
    source: str,
    raw_text: str | None = None,
) -> RiskReport:
    """Run the full pipeline (normalize -> detect -> explain) for a list of
    free-text medicine names, persist the prescription, and return the report.
    """
    normalized = normalize_medicine_list(medicine_names)
    interactions, unknown_pairs = find_interactions(normalized)
    interactions = explain_interactions(interactions)
    overall_risk = compute_overall_risk(interactions)

    prescription = Prescription(
        patient_id=patient_id,
        source=source,
        raw_text=raw_text,
        medicines_json=json.dumps([m.model_dump() for m in normalized]),
    )
    db.add(prescription)
    db.commit()
    db.refresh(prescription)

    return RiskReport(
        prescription_id=prescription.id,
        patient_id=patient_id,
        medicines=normalized,
        interactions=interactions,
        unknown_pairs=unknown_pairs,
        overall_risk_level=overall_risk,
    )


def rebuild_report_from_prescription(prescription: Prescription) -> RiskReport:
    """Recompute a report from a stored prescription's normalized medicine
    list, so a report can be re-fetched without re-running OCR/normalization.
    """
    from app.schemas.schemas import NormalizedMedicine

    medicines = [NormalizedMedicine(**m) for m in json.loads(prescription.medicines_json)]
    interactions, unknown_pairs = find_interactions(medicines)
    interactions = explain_interactions(interactions)
    overall_risk = compute_overall_risk(interactions)

    return RiskReport(
        prescription_id=prescription.id,
        patient_id=prescription.patient_id,
        medicines=medicines,
        interactions=interactions,
        unknown_pairs=unknown_pairs,
        overall_risk_level=overall_risk,
    )
