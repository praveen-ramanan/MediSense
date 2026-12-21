// Demo-only stand-in for the FastAPI backend, for UI work and as a demo fallback.
// The interaction data below is FAKE sample data. Do not use it for real decisions.
// Run: npm run mock-api  (listens on http://localhost:8000)
import http from "node:http";

const PORT = Number(process.env.PORT ?? 8000);
const now = () => new Date().toISOString();

const BRANDS = { coumadin: "warfarin", tylenol: "paracetamol", advil: "ibuprofen", zocor: "simvastatin" };
const KNOWN = new Set(["warfarin", "aspirin", "paracetamol", "ibuprofen", "simvastatin", "clarithromycin", "metformin"]);
const RULES = {
  "aspirin|warfarin": {
    severity: "major",
    mechanism: "Both reduce blood clotting through different pathways, so the effects add up.",
    recommendation: "Avoid taking together unless a doctor prescribed both and is monitoring INR.",
    explanation: "Much higher chance of serious bleeding, including stomach bleeding.",
  },
  "paracetamol|warfarin": {
    severity: "minor",
    mechanism: "Regular paracetamol use can raise INR slightly.",
    recommendation: "Occasional doses are fine. Check INR if taken daily for more than a few days.",
    explanation: null,
  },
  "ibuprofen|warfarin": {
    severity: "major",
    mechanism: "NSAIDs irritate the stomach lining and affect platelets while warfarin thins the blood.",
    recommendation: "Prefer paracetamol for pain. Avoid ibuprofen unless a doctor approves.",
    explanation: "Raises the risk of stomach bleeding.",
  },
  "clarithromycin|simvastatin": {
    severity: "moderate",
    mechanism: "Clarithromycin blocks CYP3A4, the enzyme that clears simvastatin.",
    recommendation: "Pause simvastatin during the antibiotic course, or ask about an alternative antibiotic.",
    explanation: "Statin levels build up, raising the risk of muscle damage.",
  },
};

let patients = [
  { id: 1, name: "Asha Kumar", age: 67, notes: "On anticoagulants, mild CKD", created_at: now() },
  { id: 2, name: "Rahul Menon", age: 45, notes: null, created_at: now() },
  { id: 3, name: "Meera Iyer", age: 32, notes: "Allergic to penicillin", created_at: now() },
];
let prescriptions = [];
const reports = new Map();

function normalize(name) {
  const key = name.trim().toLowerCase();
  if (BRANDS[key]) return { input_name: name, generic_name: BRANDS[key], matched_brand: name, match_score: 100, confidence: "exact" };
  if (KNOWN.has(key)) return { input_name: name, generic_name: key, matched_brand: null, match_score: 100, confidence: "exact" };
  const fuzzy = [...KNOWN].find((k) => k.slice(0, 4) === key.slice(0, 4));
  if (fuzzy) return { input_name: name, generic_name: fuzzy, matched_brand: null, match_score: 84, confidence: "fuzzy" };
  return { input_name: name, generic_name: name, matched_brand: null, match_score: 0, confidence: "unknown" };
}

function buildReport(prescription, names) {
  const medicines = names.map(normalize);
  const interactions = [];
  const unknown_pairs = [];
  for (let i = 0; i < medicines.length; i++) {
    for (let j = i + 1; j < medicines.length; j++) {
      const a = medicines[i], b = medicines[j];
      if (a.confidence === "unknown" || b.confidence === "unknown") {
        unknown_pairs.push({ drug_a: a.generic_name, drug_b: b.generic_name, reason: "One of these medicines was not recognized." });
        continue;
      }
      const rule = RULES[[a.generic_name, b.generic_name].sort().join("|")];
      if (rule) interactions.push({ drug_a: a.generic_name, drug_b: b.generic_name, ...rule });
    }
  }
  const sev = interactions.map((i) => i.severity);
  const overall_risk_level = sev.includes("major") ? "high" : sev.includes("moderate") ? "moderate" : sev.includes("minor") ? "low" : "none";
  const report = { prescription_id: prescription.id, patient_id: prescription.patient_id, medicines, interactions, unknown_pairs, overall_risk_level };
  reports.set(prescription.id, report);
  return report;
}

function addPrescription(patient_id, source, names) {
  const p = { id: prescriptions.length + 1, patient_id, source, raw_text: names.join("\n"), created_at: now() };
  prescriptions.push(p);
  return buildReport(p, names);
}

addPrescription(1, "manual", ["Coumadin", "Aspirin", "Tylenol"]);
addPrescription(1, "ocr", ["Warfarin", "Advil"]);

function send(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => resolve(data));
  });
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const path = url.pathname;
    if (req.method === "OPTIONS") return send(res, 204, {});
    let m;
    if (req.method === "GET" && path === "/patients") return send(res, 200, patients);
    if (req.method === "POST" && path === "/patients") {
      const body = JSON.parse((await readBody(req)) || "{}");
      if (!body.name) return send(res, 422, { detail: [{ loc: ["body", "name"], msg: "Field required", type: "missing" }] });
      const p = { id: patients.length + 1, name: body.name, age: body.age ?? null, notes: body.notes ?? null, created_at: now() };
      patients.push(p);
      return send(res, 201, p);
    }
    if (req.method === "GET" && (m = path.match(/^\/patients\/(\d+)$/))) {
      const p = patients.find((x) => x.id === Number(m[1]));
      return p ? send(res, 200, p) : send(res, 404, { detail: "Patient not found" });
    }
    if (req.method === "GET" && (m = path.match(/^\/prescriptions\/patient\/(\d+)$/)))
      return send(res, 200, prescriptions.filter((p) => p.patient_id === Number(m[1])));
    if (req.method === "POST" && path === "/prescriptions/manual") {
      const body = JSON.parse((await readBody(req)) || "{}");
      if (!Array.isArray(body.medicine_names) || body.medicine_names.length === 0)
        return send(res, 422, { detail: [{ loc: ["body", "medicine_names"], msg: "List should have at least 1 item", type: "too_short" }] });
      return send(res, 200, addPrescription(body.patient_id, "manual", body.medicine_names));
    }
    if (req.method === "POST" && (m = path.match(/^\/prescriptions\/ocr\/(\d+)$/))) {
      await readBody(req);
      return send(res, 200, addPrescription(Number(m[1]), "ocr", ["Zocor", "Clarithromycin"]));
    }
    if (req.method === "GET" && (m = path.match(/^\/prescriptions\/(\d+)\/report$/))) {
      const r = reports.get(Number(m[1]));
      return r ? send(res, 200, r) : send(res, 404, { detail: "Report not found" });
    }
    send(res, 404, { detail: "Not found" });
  })
  .listen(PORT, () => console.log(`Mock MediSense API (FAKE DATA) on http://localhost:${PORT}`));
