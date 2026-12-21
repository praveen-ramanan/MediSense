export type DoseEntry = {
  id: string;
  name: string;
  /** "HH:MM", 24-hour */
  times: string[];
  withFood: boolean;
};

export type DoseSlot = { entry: DoseEntry; time: string; minutes: number; key: string };

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTime(t: string) {
  return TIME_RE.test(t);
}

export function toMinutes(t: string): number {
  const m = TIME_RE.exec(t);
  if (!m) throw new Error(`Invalid time "${t}"`);
  return Number(m[1]) * 60 + Number(m[2]);
}

export function dayKey(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Every dose slot for one day, earliest first. Skips invalid times. */
export function dailySlots(entries: DoseEntry[]): DoseSlot[] {
  const slots: DoseSlot[] = [];
  for (const entry of entries) {
    for (const time of new Set(entry.times)) {
      if (!isValidTime(time)) continue;
      slots.push({ entry, time, minutes: toMinutes(time), key: `${entry.id}@${time}` });
    }
  }
  return slots.sort((a, b) => a.minutes - b.minutes || a.entry.name.localeCompare(b.entry.name));
}

/**
 * The next dose that is not yet taken today, or the first dose tomorrow.
 * Returns how many minutes from `now` it is due.
 */
export function nextDose(
  entries: DoseEntry[],
  now: Date,
  takenToday: Set<string>
): { slot: DoseSlot; inMinutes: number; tomorrow: boolean } | null {
  const slots = dailySlots(entries);
  if (slots.length === 0) return null;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const today = slots.find((s) => s.minutes >= nowMin && !takenToday.has(s.key));
  if (today) return { slot: today, inMinutes: today.minutes - nowMin, tomorrow: false };
  const first = slots[0];
  return { slot: first, inMinutes: 24 * 60 - nowMin + first.minutes, tomorrow: true };
}

/** Doses whose time has passed today and that are not ticked off. */
export function missedDoses(entries: DoseEntry[], now: Date, takenToday: Set<string>): DoseSlot[] {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return dailySlots(entries).filter((s) => s.minutes < nowMin && !takenToday.has(s.key));
}

export function formatCountdown(min: number): string {
  if (min <= 0) return "now";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Preset time sets for the "how often" picker. */
export const FREQUENCIES: { label: string; times: string[] }[] = [
  { label: "Once a day", times: ["08:00"] },
  { label: "Twice a day", times: ["08:00", "20:00"] },
  { label: "Three times a day", times: ["08:00", "14:00", "20:00"] },
  { label: "At bedtime", times: ["22:00"] },
];
