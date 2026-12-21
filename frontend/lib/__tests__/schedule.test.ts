import { describe, expect, it } from "vitest";
import { type DoseEntry, dailySlots, formatCountdown, missedDoses, nextDose, toMinutes } from "@/lib/schedule";

const warfarin: DoseEntry = { id: "w", name: "Warfarin", times: ["20:00"], withFood: false };
const metformin: DoseEntry = { id: "m", name: "Metformin", times: ["08:00", "20:00", "bad"], withFood: true };
const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);

describe("schedule", () => {
  it("parses times and rejects invalid ones", () => {
    expect(toMinutes("08:30")).toBe(510);
    expect(() => toMinutes("24:00")).toThrow();
  });

  it("lists daily slots in time order and skips invalid times", () => {
    const slots = dailySlots([warfarin, metformin]);
    expect(slots.map((s) => `${s.time} ${s.entry.name}`)).toEqual(["08:00 Metformin", "20:00 Metformin", "20:00 Warfarin"]);
  });

  it("finds the next dose later today", () => {
    const n = nextDose([warfarin, metformin], at(9, 15), new Set());
    expect(n?.slot.time).toBe("20:00");
    expect(n?.inMinutes).toBe(645);
    expect(n?.tomorrow).toBe(false);
  });

  it("skips doses already taken and rolls over to tomorrow", () => {
    const taken = new Set(["m@20:00", "w@20:00"]);
    const n = nextDose([warfarin, metformin], at(19, 0), taken);
    expect(n?.tomorrow).toBe(true);
    expect(n?.slot.time).toBe("08:00");
    expect(n?.inMinutes).toBe(13 * 60);
  });

  it("treats a dose due this minute as due now", () => {
    expect(nextDose([warfarin], at(20, 0), new Set())?.inMinutes).toBe(0);
    expect(formatCountdown(0)).toBe("now");
  });

  it("reports missed doses", () => {
    expect(missedDoses([metformin], at(12), new Set()).map((s) => s.key)).toEqual(["m@08:00"]);
    expect(missedDoses([metformin], at(12), new Set(["m@08:00"]))).toEqual([]);
  });

  it("returns null with nothing scheduled", () => {
    expect(nextDose([], at(10), new Set())).toBeNull();
  });

  it("formats countdowns", () => {
    expect(formatCountdown(45)).toBe("45 min");
    expect(formatCountdown(120)).toBe("2 h");
    expect(formatCountdown(134)).toBe("2 h 14 min");
  });
});
