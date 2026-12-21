import { RULESET_VERSION, check, normalize, templateExplanation } from "./engine";
import type { DemoState, Medication, Report } from "./types";

// Fixed timestamps keep the server render and the first client render identical.
const T = (d: string) => `2026-12-${d}T09:00:00.000Z`;

function med(id: string, profileId: string, rawName: string, strength: string, times: string[], withFood = false, status: Medication["status"] = "current"): Medication {
  const n = normalize(rawName);
  return {
    id, profileId, rawName, generic: n.generic, brand: n.brand, strength, form: "tablet", status,
    confidence: n.confidence, matchScore: n.score, userConfirmed: true, times, withFood, addedAt: T("01"),
  };
}

function report(id: string, profileId: string, names: string[], createdAt: string, source: Report["source"]): Report {
  const meds = names.map((name) => {
    const n = normalize(name);
    return { name, generic: n.generic, confidence: n.confidence };
  });
  const result = check(meds);
  return {
    id, profileId, createdAt, source, rulesetVersion: RULESET_VERSION, medicines: meds,
    findings: result.findings, noKnownPairs: result.noKnownPairs, notAssessed: result.notAssessed,
    overall: result.overall, explanation: templateExplanation(result), explanationSource: "template",
  };
}

export const SEED: DemoState = {
  version: 1,
  user: { name: "Asha Kumar", email: "asha@example.com" },
  activeProfileId: "p-self",
  profiles: [
    { id: "p-self", name: "Asha Kumar", dob: "1988-04-12", sex: "female", conditions: ["Hypothyroidism"], allergies: ["Penicillin"], isManaged: false, relation: null },
    { id: "p-mother", name: "Lakshmi Kumar", dob: "1956-09-03", sex: "female", conditions: ["Type 2 diabetes", "Hypertension", "Atrial fibrillation"], allergies: [], isManaged: true, relation: "Mother" },
    { id: "p-father", name: "Ravi Kumar", dob: "1952-01-20", sex: "male", conditions: ["High cholesterol"], allergies: ["Sulfa drugs"], isManaged: true, relation: "Father" },
  ],
  medications: [
    med("m1", "p-self", "Synthroid", "50 mcg", ["07:00"]),
    med("m2", "p-self", "Prilosec", "20 mg", ["08:00"]),
    med("m3", "p-mother", "Coumadin", "5 mg", ["20:00"]),
    med("m4", "p-mother", "Aspirin", "75 mg", ["09:00"], true),
    med("m5", "p-mother", "Glucophage", "500 mg", ["08:00", "20:00"], true),
    med("m6", "p-mother", "Zestril", "10 mg", ["08:00"]),
    med("m7", "p-father", "Zocor", "20 mg", ["21:00"]),
    med("m8", "p-father", "Norvasc", "5 mg", ["08:00"]),
    med("m9", "p-father", "Biaxin", "500 mg", ["08:00", "20:00"], false, "past"),
  ],
  reports: [
    report("r1", "p-self", ["Synthroid", "Prilosec"], T("10"), "manual"),
    report("r2", "p-mother", ["Coumadin", "Aspirin", "Glucophage", "Zestril"], T("14"), "scan"),
    report("r3", "p-father", ["Zocor", "Norvasc", "Biaxin"], T("08"), "manual"),
    report("r4", "p-father", ["Zocor", "Norvasc"], T("18"), "manual"),
  ],
  taken: {},
  grants: [
    { id: "g1", caregiverName: "Asha Kumar", caregiverEmail: "asha@example.com", profileId: "p-mother", scopes: ["view", "edit_medicines", "upload", "reminders"], status: "active", expiresAt: "2027-06-30" },
    { id: "g2", caregiverName: "Asha Kumar", caregiverEmail: "asha@example.com", profileId: "p-father", scopes: ["view", "reminders"], status: "active", expiresAt: "2027-01-05" },
    { id: "g3", caregiverName: "Karthik Kumar", caregiverEmail: "karthik@example.com", profileId: "p-mother", scopes: ["view"], status: "pending", expiresAt: "2027-03-31" },
  ],
  notifications: [
    { id: "n1", profileId: "p-mother", tone: "danger", title: "High-risk combination for Lakshmi", body: "Warfarin + aspirin is a major interaction. Talk to her doctor.", createdAt: T("14"), read: false },
    { id: "n2", profileId: "p-father", tone: "warning", title: "Ravi's access grant expires soon", body: "Your caregiver access to Ravi Kumar ends on 5 Jan 2027.", createdAt: T("19"), read: false },
    { id: "n3", profileId: "p-self", tone: "info", title: "Refill due in 5 days", body: "Synthroid 50 mcg is running low.", createdAt: T("19"), read: true },
  ],
  plan: "family",
  billingCycle: "yearly",
  invoices: [
    { id: "INV-2026-0012", date: "2026-12-01", amountPaise: 199900, plan: "family", status: "paid" },
    { id: "INV-2026-0007", date: "2026-06-01", amountPaise: 14900, plan: "premium", status: "paid" },
  ],
  consents: {
    account: { granted: true, at: T("01") },
    healthData: { granted: true, at: T("01") },
    aiExplanation: { granted: false, at: T("01") },
    caregiverAccess: { granted: true, at: T("02") },
    communications: { granted: false, at: T("01") },
  },
  reminderSettings: { push: true, email: true, snoozeMinutes: 10, caregiverMissedDoseAlert: true },
  audit: [
    { id: "a3", ts: T("19"), actor: "Asha Kumar", role: "caregiver", action: "viewed report", entity: "report r4 (Ravi Kumar)" },
    { id: "a2", ts: T("14"), actor: "Asha Kumar", role: "caregiver", action: "generated report", entity: "report r2 (Lakshmi Kumar)" },
    { id: "a1", ts: T("02"), actor: "Lakshmi Kumar", role: "patient", action: "approved caregiver grant", entity: "grant g1" },
  ],
  ruleDrafts: [
    { id: "d1", drugA: "clopidogrel", drugB: "esomeprazole", severity: "moderate", source: "Pharmacist review #42 (demo)", maker: "Dr. Meera (clinical admin)", checker: null, status: "draft" },
    { id: "d2", drugA: "sildenafil", drugB: "tadalafil", severity: "major", source: "Pharmacist review #39 (demo)", maker: "Dr. Meera (clinical admin)", checker: "Rahul (super admin)", status: "approved" },
  ],
};
