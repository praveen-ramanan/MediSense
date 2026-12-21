import type { NormalizedMedicine, RiskReport } from "@/lib/api";

export function med(name: string, confidence: NormalizedMedicine["confidence"] = "exact"): NormalizedMedicine {
  return {
    input_name: name,
    generic_name: confidence === "unknown" ? name : name.toLowerCase(),
    matched_brand: null,
    match_score: confidence === "unknown" ? 0 : confidence === "exact" ? 100 : 82,
    confidence,
  };
}

export function makeReport(overrides: Partial<RiskReport> = {}): RiskReport {
  return {
    prescription_id: 1,
    patient_id: 1,
    medicines: [med("Warfarin"), med("Aspirin")],
    interactions: [],
    unknown_pairs: [],
    overall_risk_level: "none",
    ...overrides,
  };
}
