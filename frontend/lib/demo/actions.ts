import { RULESET_VERSION, check, normalize, templateExplanation } from "./engine";
import type { AuditEvent, Confidence, DemoState, Grant, Medication, Plan, Profile, Report, RuleDraft } from "./types";

let counter = 0;
export function newId(prefix: string) {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}${counter}`;
}

function audit(state: DemoState, action: string, entity: string, now: string, role = "patient"): AuditEvent[] {
  return [{ id: newId("a"), ts: now, actor: state.user.name, role, action, entity }, ...state.audit].slice(0, 200);
}

export const PLAN_PRICES: Record<Plan, { monthly: number; yearly: number }> = {
  free: { monthly: 0, yearly: 0 },
  premium: { monthly: 14900, yearly: 119900 },
  family: { monthly: 24900, yearly: 199900 },
};

export const PLAN_LIMITS: Record<Plan, { profiles: number; scan: boolean; historyDays: number | null; pdf: boolean }> = {
  free: { profiles: 1, scan: false, historyDays: 30, pdf: false },
  premium: { profiles: 3, scan: true, historyDays: null, pdf: true },
  family: { profiles: 6, scan: true, historyDays: null, pdf: true },
};

export function activeProfile(state: DemoState): Profile {
  return state.profiles.find((p) => p.id === state.activeProfileId) ?? state.profiles[0];
}

export function setActiveProfile(state: DemoState, id: string): DemoState {
  return state.profiles.some((p) => p.id === id) ? { ...state, activeProfileId: id } : state;
}

export function addProfile(state: DemoState, data: Omit<Profile, "id">, now: string): DemoState | { error: string } {
  if (!data.name.trim()) return { error: "Name is required." };
  if (state.profiles.length >= PLAN_LIMITS[state.plan].profiles)
    return { error: `Your ${state.plan} plan allows ${PLAN_LIMITS[state.plan].profiles} profile(s). Upgrade to add more.` };
  const profile: Profile = { ...data, name: data.name.trim(), id: newId("p") };
  return { ...state, profiles: [...state.profiles, profile], activeProfileId: profile.id, audit: audit(state, "created profile", profile.name, now) };
}

export function updateProfile(state: DemoState, id: string, patch: Partial<Omit<Profile, "id">>, now: string): DemoState {
  return {
    ...state,
    profiles: state.profiles.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    audit: audit(state, "updated profile", id, now),
  };
}

/** Deleting a profile cascades to its medicines, reports, grants and dose log (spec page 7). */
export function deleteProfile(state: DemoState, id: string, now: string): DemoState {
  if (state.profiles.length <= 1) return state;
  const profiles = state.profiles.filter((p) => p.id !== id);
  const taken = Object.fromEntries(Object.entries(state.taken).filter(([k]) => !k.startsWith(`${id}:`)));
  return {
    ...state,
    profiles,
    activeProfileId: state.activeProfileId === id ? profiles[0].id : state.activeProfileId,
    medications: state.medications.filter((m) => m.profileId !== id),
    reports: state.reports.filter((r) => r.profileId !== id),
    grants: state.grants.filter((g) => g.profileId !== id),
    notifications: state.notifications.filter((n) => n.profileId !== id),
    taken,
    audit: audit(state, "deleted profile", id, now),
  };
}

export function addMedication(
  state: DemoState,
  profileId: string,
  data: { rawName: string; strength: string; form: string; times: string[]; withFood: boolean },
  now: string
): DemoState | { error: string } {
  const raw = data.rawName.trim();
  if (!raw) return { error: "Enter a medicine name." };
  const n = normalize(raw);
  if (state.medications.some((m) => m.profileId === profileId && m.status === "current" && m.generic === n.generic && n.confidence !== "unknown"))
    return { error: `${raw} (${n.generic}) is already in the current list.` };
  const med: Medication = {
    id: newId("m"), profileId, rawName: raw, generic: n.generic, brand: n.brand, strength: data.strength.trim(),
    form: data.form, status: "current", confidence: n.confidence, matchScore: n.score, userConfirmed: n.confidence === "exact", times: data.times, withFood: data.withFood, addedAt: now,
  };
  return { ...state, medications: [...state.medications, med], audit: audit(state, "added medicine", `${raw} → ${n.generic}`, now) };
}

export function setMedicationStatus(state: DemoState, id: string, status: Medication["status"], now: string): DemoState {
  return { ...state, medications: state.medications.map((m) => (m.id === id ? { ...m, status } : m)), audit: audit(state, `marked medicine ${status}`, id, now) };
}

export function runCheck(
  state: DemoState,
  profileId: string,
  meds: { name: string; generic: string; confidence: Confidence }[],
  source: Report["source"],
  now: string
): { state: DemoState; report: Report } {
  const result = check(meds);
  const report: Report = {
    id: newId("r"), profileId, createdAt: now, source, rulesetVersion: RULESET_VERSION, medicines: meds,
    findings: result.findings, noKnownPairs: result.noKnownPairs, notAssessed: result.notAssessed,
    overall: result.overall, explanation: templateExplanation(result), explanationSource: "template",
  };
  const profile = state.profiles.find((p) => p.id === profileId);
  const notifications = result.overall === "high"
    ? [{ id: newId("n"), profileId, tone: "danger" as const, title: `High-risk combination for ${profile?.name ?? "profile"}`, body: `${result.findings[0].drugA} + ${result.findings[0].drugB} is a ${result.findings[0].severity} interaction.`, createdAt: now, read: false }, ...state.notifications]
    : state.notifications;
  return {
    state: { ...state, reports: [report, ...state.reports], notifications, audit: audit(state, "generated report", `${report.id} (${profile?.name ?? profileId})`, now) },
    report,
  };
}

export function toggleTaken(state: DemoState, profileId: string, day: string, slotKey: string): DemoState {
  const key = `${profileId}:${day}`;
  const list = state.taken[key] ?? [];
  const next = list.includes(slotKey) ? list.filter((k) => k !== slotKey) : [...list, slotKey];
  return { ...state, taken: { ...state.taken, [key]: next } };
}

export function markAllRead(state: DemoState): DemoState {
  return { ...state, notifications: state.notifications.map((n) => ({ ...n, read: true })) };
}

export function changePlan(state: DemoState, plan: Plan, cycle: DemoState["billingCycle"], now: string): DemoState {
  const amount = PLAN_PRICES[plan][cycle];
  const invoices = amount > 0
    ? [{ id: `INV-DEMO-${String(state.invoices.length + 1).padStart(4, "0")}`, date: now.slice(0, 10), amountPaise: amount, plan, status: "paid" as const }, ...state.invoices]
    : state.invoices;
  return { ...state, plan, billingCycle: cycle, invoices, audit: audit(state, `changed plan to ${plan} (${cycle})`, "subscription", now) };
}

export function setConsent(state: DemoState, key: keyof DemoState["consents"], granted: boolean, now: string): DemoState {
  return { ...state, consents: { ...state.consents, [key]: { granted, at: now } }, audit: audit(state, `${granted ? "gave" : "withdrew"} consent`, key, now) };
}

export function inviteCaregiver(state: DemoState, data: { name: string; email: string; profileId: string; scopes: Grant["scopes"]; expiresAt: string }, now: string): DemoState | { error: string } {
  if (!data.name.trim() || !/^\S+@\S+\.\S+$/.test(data.email)) return { error: "Enter a name and a valid email." };
  if (data.scopes.length === 0) return { error: "Choose at least one permission." };
  const grant: Grant = { id: newId("g"), caregiverName: data.name.trim(), caregiverEmail: data.email.trim(), profileId: data.profileId, scopes: data.scopes, status: "pending", expiresAt: data.expiresAt };
  return { ...state, grants: [...state.grants, grant], audit: audit(state, "invited caregiver", `${grant.caregiverEmail} → ${data.profileId}`, now) };
}

export function setGrantStatus(state: DemoState, id: string, status: Grant["status"], now: string): DemoState {
  return { ...state, grants: state.grants.map((g) => (g.id === id ? { ...g, status } : g)), audit: audit(state, `${status} caregiver grant`, id, now) };
}

/** Maker-checker: the person who drafted a rule cannot approve it. */
export function approveRule(state: DemoState, id: string, checker: string, now: string): DemoState | { error: string } {
  const draft = state.ruleDrafts.find((d) => d.id === id);
  if (!draft) return { error: "Rule not found." };
  if (draft.maker === checker) return { error: "A second reviewer must approve this rule. The author cannot approve their own change." };
  if (draft.status !== "draft") return { error: "Only drafts can be approved." };
  return {
    ...state,
    ruleDrafts: state.ruleDrafts.map((d): RuleDraft => (d.id === id ? { ...d, checker, status: "approved" } : d)),
    audit: audit(state, "approved rule", `${draft.drugA} + ${draft.drugB}`, now, "super_admin"),
  };
}

export function publishRule(state: DemoState, id: string, now: string): DemoState | { error: string } {
  const draft = state.ruleDrafts.find((d) => d.id === id);
  if (!draft || draft.status !== "approved") return { error: "Only approved rules can be published." };
  return {
    ...state,
    ruleDrafts: state.ruleDrafts.map((d): RuleDraft => (d.id === id ? { ...d, status: "published" } : d)),
    audit: audit(state, "published rule (demo: new ruleset version)", `${draft.drugA} + ${draft.drugB}`, now, "super_admin"),
  };
}

export function isError<T>(r: T | { error: string }): r is { error: string } {
  return typeof r === "object" && r !== null && "error" in r;
}

export function confirmMedication(state: DemoState, id: string, now: string): DemoState {
  return { ...state, medications: state.medications.map((m) => (m.id === id ? { ...m, userConfirmed: true } : m)), audit: audit(state, "confirmed medicine match", id, now) };
}

export function removeMedication(state: DemoState, id: string, now: string): DemoState {
  return { ...state, medications: state.medications.filter((m) => m.id !== id), audit: audit(state, "removed medicine", id, now) };
}

export function updateMedicationTimes(state: DemoState, id: string, times: string[], withFood: boolean, now: string): DemoState {
  return { ...state, medications: state.medications.map((m) => (m.id === id ? { ...m, times: [...new Set(times)].sort(), withFood } : m)), audit: audit(state, "updated schedule", id, now) };
}

/** Medicines that block a check because the user has not confirmed a fuzzy match. */
export function unconfirmed(meds: Medication[]) {
  return meds.filter((m) => m.confidence === "fuzzy" && !m.userConfirmed);
}

export function updateReminderSettings(state: DemoState, patch: Partial<DemoState["reminderSettings"]>, now: string): DemoState {
  return { ...state, reminderSettings: { ...state.reminderSettings, ...patch }, audit: audit(state, "updated reminder settings", Object.keys(patch).join(", "), now) };
}
