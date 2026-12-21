const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export type Patient = {
  id: number;
  name: string;
  age: number | null;
  notes: string | null;
  created_at: string;
};

export type Prescription = {
  id: number;
  patient_id: number;
  source: "manual" | "ocr";
  raw_text: string | null;
  created_at: string;
};

export type NormalizedMedicine = {
  input_name: string;
  generic_name: string;
  matched_brand: string | null;
  match_score: number;
  confidence: "exact" | "fuzzy" | "unknown";
};

export type InteractionResult = {
  drug_a: string;
  drug_b: string;
  severity: "major" | "moderate" | "minor";
  mechanism: string;
  recommendation: string;
  explanation: string | null;
};

export type UnknownPair = {
  drug_a: string;
  drug_b: string;
  reason: string;
};

export type RiskReport = {
  prescription_id: number;
  patient_id: number;
  medicines: NormalizedMedicine[];
  interactions: InteractionResult[];
  unknown_pairs: UnknownPair[];
  overall_risk_level: "high" | "moderate" | "low" | "none";
};

class ApiError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  age: "Age",
  notes: "Notes",
  medicine_names: "Medicines",
  patient_id: "Patient",
  file: "Image",
};

/**
 * Turn a FastAPI error body into one readable sentence.
 * FastAPI sends `detail` as a string for HTTPException, but as an array of
 * `{loc, msg, type}` objects for 422 validation errors.
 */
export function formatApiErrorDetail(body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (!item || typeof item !== "object") return null;
        const { loc, msg } = item as { loc?: unknown; msg?: unknown };
        if (typeof msg !== "string") return null;
        const field = Array.isArray(loc)
          ? loc.filter((p) => p !== "body" && p !== "query" && p !== "path").at(-1)
          : undefined;
        if (field === undefined || typeof field === "number") return msg;
        const label = FIELD_LABELS[String(field)] ?? String(field);
        return `${label}: ${msg}`;
      })
      .filter((m): m is string => Boolean(m));
    if (messages.length > 0) return messages.join(" · ");
  }
  return fallback || "Request failed.";
}

async function throwIfNotOk(response: Response) {
  if (response.ok) return;
  const body = await response.json().catch(() => null);
  throw new ApiError(formatApiErrorDetail(body, response.statusText), response.status);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  await throwIfNotOk(response);
  return response.json() as Promise<T>;
}

export const api = {
  listPatients: () => request<Patient[]>("/patients"),
  getPatient: (id: number) => request<Patient>(`/patients/${id}`),
  createPatient: (data: { name: string; age?: number | null; notes?: string | null }) =>
    request<Patient>("/patients", { method: "POST", body: JSON.stringify(data) }),

  listPrescriptions: (patientId: number) =>
    request<Prescription[]>(`/prescriptions/patient/${patientId}`),
  createManualPrescription: (patientId: number, medicineNames: string[]) =>
    request<RiskReport>("/prescriptions/manual", {
      method: "POST",
      body: JSON.stringify({ patient_id: patientId, medicine_names: medicineNames }),
    }),
  createOcrPrescription: async (patientId: number, file: File): Promise<RiskReport> => {
    const formData = new FormData();
    formData.append("file", file);
    const response = await fetch(`${API_BASE_URL}/prescriptions/ocr/${patientId}`, {
      method: "POST",
      body: formData,
    });
    await throwIfNotOk(response);
    return response.json();
  },
  getReport: (prescriptionId: number) =>
    request<RiskReport>(`/prescriptions/${prescriptionId}/report`),
};

export { ApiError };
