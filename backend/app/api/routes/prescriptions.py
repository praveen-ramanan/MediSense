from fastapi import APIRouter, Depends, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import Patient, Prescription
from app.schemas.schemas import ManualPrescriptionCreate, PrescriptionOut, RiskReport
from app.services.ocr_service import (
    OCRUnavailableError,
    extract_candidate_medicine_lines,
    extract_text_from_image,
)
from app.services.report_service import build_report_for_names, rebuild_report_from_prescription

router = APIRouter(prefix="/prescriptions", tags=["prescriptions"])


def _get_patient_or_404(db: Session, patient_id: int) -> Patient:
    patient = db.get(Patient, patient_id)
    if patient is None:
        raise HTTPException(status_code=404, detail="Patient not found")
    return patient


@router.post("/manual", response_model=RiskReport, status_code=201)
def create_manual_prescription(
    payload: ManualPrescriptionCreate, db: Session = Depends(get_db)
) -> RiskReport:
    _get_patient_or_404(db, payload.patient_id)
    return build_report_for_names(
        db, payload.patient_id, payload.medicine_names, source="manual"
    )


@router.post("/ocr/{patient_id}", response_model=RiskReport, status_code=201)
async def create_prescription_from_image(
    patient_id: int, file: UploadFile, db: Session = Depends(get_db)
) -> RiskReport:
    _get_patient_or_404(db, patient_id)

    image_bytes = await file.read()
    try:
        raw_text = extract_text_from_image(image_bytes)
    except OCRUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    candidates = extract_candidate_medicine_lines(raw_text)
    if not candidates:
        raise HTTPException(
            status_code=422,
            detail="No readable medicine names were found in the uploaded image.",
        )

    return build_report_for_names(
        db, patient_id, candidates, source="ocr", raw_text=raw_text
    )


@router.get("/patient/{patient_id}", response_model=list[PrescriptionOut])
def list_prescriptions_for_patient(
    patient_id: int, db: Session = Depends(get_db)
) -> list[Prescription]:
    _get_patient_or_404(db, patient_id)
    return (
        db.query(Prescription)
        .filter(Prescription.patient_id == patient_id)
        .order_by(Prescription.created_at.desc())
        .all()
    )


@router.get("/{prescription_id}/report", response_model=RiskReport)
def get_prescription_report(prescription_id: int, db: Session = Depends(get_db)) -> RiskReport:
    prescription = db.get(Prescription, prescription_id)
    if prescription is None:
        raise HTTPException(status_code=404, detail="Prescription not found")
    return rebuild_report_from_prescription(prescription)
