import type { DoseEntry } from "@/lib/schedule";
import type { DemoState, Medication } from "./types";

export function profileMeds(state: DemoState, profileId: string, status: Medication["status"] = "current") {
  return state.medications.filter((m) => m.profileId === profileId && m.status === status);
}

export function doseEntries(state: DemoState, profileId: string): DoseEntry[] {
  return profileMeds(state, profileId)
    .filter((m) => m.times.length > 0)
    .map((m) => ({ id: m.id, name: `${m.rawName}${m.strength ? ` ${m.strength}` : ""}`, times: m.times, withFood: m.withFood }));
}

export function profileReports(state: DemoState, profileId: string) {
  return state.reports
    .filter((r) => r.profileId === profileId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function takenSet(state: DemoState, profileId: string, day: string) {
  return new Set(state.taken[`${profileId}:${day}`] ?? []);
}

export function ageFromDob(dob: string, now: Date) {
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

/** Share of today's doses that are due so far and ticked. null when nothing is due yet. */
export function adherenceToday(state: DemoState, profileId: string, now: Date): number | null {
  const entries = doseEntries(state, profileId);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const due = entries.flatMap((e) => e.times.filter((t) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m <= nowMin;
  }).map((t) => `${e.id}@${t}`));
  if (due.length === 0) return null;
  const day = `${profileId}:${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const taken = new Set(state.taken[day] ?? []);
  return Math.round((due.filter((k) => taken.has(k)).length / due.length) * 100);
}
