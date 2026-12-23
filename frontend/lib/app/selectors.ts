import { dailySlots, dayKey, missedDoses, type DoseEntry, type DoseSlot } from "@/lib/schedule";
import type { AppState, Duplicate, Medication } from "./types";

export function profileMeds(state: AppState, profileId: string, status: Medication["status"] = "current") {
  return state.medications.filter((m) => m.profileId === profileId && m.status === status);
}

/** Medicines that block a check because nobody confirmed our guess. */
export function unconfirmed(meds: Medication[]) {
  return meds.filter((m) => m.confidence === "fuzzy" && !m.userConfirmed);
}

/** The same ingredient in two current medicines: a possible double dose. The report on the server checks this too. */
export function sharedIngredients(meds: Medication[]): Duplicate[] {
  const where = new Map<string, string[]>();
  for (const m of meds) {
    if (m.confidence === "unknown" || (m.confidence === "fuzzy" && !m.userConfirmed)) continue;
    for (const i of new Set(m.generic.split(" + "))) where.set(i, [...(where.get(i) ?? []), m.rawName]);
  }
  return [...where].filter(([, names]) => names.length > 1).map(([ingredient, medicines]) => ({ ingredient, medicines }));
}

export function doseEntries(state: AppState, profileId: string): DoseEntry[] {
  return profileMeds(state, profileId)
    .filter((m) => m.times.length > 0)
    .map((m) => ({ id: m.id, name: `${m.rawName}${m.strength ? ` ${m.strength}` : ""}`, times: m.times, withFood: m.withFood }));
}

export function profileReports(state: AppState, profileId: string) {
  return state.reports
    .filter((r) => r.profileId === profileId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function takenSet(state: AppState, profileId: string, day: string) {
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

const minutesOf = (now: Date) => now.getHours() * 60 + now.getMinutes();

/** Share of today's doses that are due so far and ticked. null when nothing is due yet. */
export function adherenceToday(state: AppState, profileId: string, now: Date): number | null {
  const due = dailySlots(doseEntries(state, profileId)).filter((s) => s.minutes <= minutesOf(now));
  if (due.length === 0) return null;
  const taken = takenSet(state, profileId, dayKey(now));
  return Math.round((due.filter((s) => taken.has(s.key)).length / due.length) * 100);
}

/** Doses that are more than an hour late: what a caregiver is alerted about. */
export function lateDoses(state: AppState, profileId: string, now: Date): DoseSlot[] {
  return missedDoses(doseEntries(state, profileId), now, takenSet(state, profileId, dayKey(now))).filter(
    (s) => minutesOf(now) - s.minutes >= 60
  );
}

/** How long we keep reminding about one dose. After that it counts as missed. */
export const REMIND_WINDOW_MIN = 60;

/**
 * Doses to remind about right now: due within the last hour, not ticked, and
 * not already shown in the last `repeatMin` minutes.
 */
export function dueReminders(
  entries: DoseEntry[],
  now: Date,
  taken: Set<string>,
  lastShown: ReadonlyMap<string, number>,
  repeatMin: number
): DoseSlot[] {
  return dailySlots(entries).filter((s) => {
    const late = minutesOf(now) - s.minutes;
    if (late < 0 || late >= REMIND_WINDOW_MIN || taken.has(s.key)) return false;
    const shown = lastShown.get(`${dayKey(now)}:${s.key}`);
    return shown === undefined || now.getTime() - shown >= repeatMin * 60_000;
  });
}
