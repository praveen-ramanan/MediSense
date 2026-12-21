import datetime

from pydantic import BaseModel, ConfigDict, Field


class PatientCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    age: int | None = Field(default=None, ge=0, le=130)
    notes: str | None = Field(default=None, max_length=500)


class PatientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    age: int | None
    notes: str | None
    created_at: datetime.datetime


class ManualPrescriptionCreate(BaseModel):
    patient_id: int
    medicine_names: list[str] = Field(min_length=1)


class NormalizedMedicine(BaseModel):
    input_name: str
    generic_name: str
    matched_brand: str | None
    match_score: float
    confidence: str  # "exact", "fuzzy", "unknown"


class InteractionResult(BaseModel):
    drug_a: str
    drug_b: str
    severity: str
    mechanism: str
    recommendation: str
    explanation: str | None = None


class UnknownPair(BaseModel):
    drug_a: str
    drug_b: str
    reason: str


class RiskReport(BaseModel):
    prescription_id: int
    patient_id: int
    medicines: list[NormalizedMedicine]
    interactions: list[InteractionResult]
    unknown_pairs: list[UnknownPair]
    overall_risk_level: str


class PrescriptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    source: str
    raw_text: str | None
    created_at: datetime.datetime
