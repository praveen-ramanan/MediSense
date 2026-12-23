import { describe, expect, it } from "vitest";
import { adherenceToday, ageFromDob, dueReminders, lateDoses } from "@/lib/app/selectors";
import type { AppState, Medication } from "@/lib/app/types";

const med = { id: "m1", profileId: "p1", rawName: "Warfarin", strength: "5 mg", status: "current", times: ["08:00", "20:00"], withFood: false } as unknown as Medication;
const state = (taken: AppState["taken"] = {}) => ({ medications: [med], taken }) as unknown as AppState;
const at = (h: number, m = 0) => new Date(2026, 11, 22, h, m);
const entries = [{ id: "m1", name: "Warfarin", times: ["08:00", "20:00"], withFood: false }];

describe("dose selectors", () => {
  it("counts adherence only over doses that are due", () => {
    expect(adherenceToday(state(), "p1", at(7))).toBeNull();
    expect(adherenceToday(state(), "p1", at(9))).toBe(0);
    expect(adherenceToday(state({ "p1:2026-12-22": ["m1@08:00"] }), "p1", at(9))).toBe(100);
    expect(adherenceToday(state({ "p1:2026-12-22": ["m1@08:00"] }), "p1", at(21))).toBe(50);
  });

  it("calls a dose late after an hour, and not when it was taken", () => {
    expect(lateDoses(state(), "p1", at(8, 59))).toHaveLength(0);
    expect(lateDoses(state(), "p1", at(9))).toHaveLength(1);
    expect(lateDoses(state({ "p1:2026-12-22": ["m1@08:00"] }), "p1", at(9))).toHaveLength(0);
  });

  it("reminds when due, repeats after the snooze and stops after an hour or a tick", () => {
    const shown = new Map([["2026-12-22:m1@08:00", at(8).getTime()]]);
    expect(dueReminders(entries, at(7, 59), new Set(), new Map(), 10)).toHaveLength(0);
    expect(dueReminders(entries, at(8), new Set(), new Map(), 10)).toHaveLength(1);
    expect(dueReminders(entries, at(8, 9), new Set(), shown, 10)).toHaveLength(0);
    expect(dueReminders(entries, at(8, 10), new Set(), shown, 10)).toHaveLength(1);
    expect(dueReminders(entries, at(8, 10), new Set(["m1@08:00"]), shown, 10)).toHaveLength(0);
    expect(dueReminders(entries, at(9), new Set(), new Map(), 10)).toHaveLength(0);
  });

  it("works out an age around the birthday", () => {
    expect(ageFromDob("1960-12-23", at(9))).toBe(65);
    expect(ageFromDob("1960-12-22", at(9))).toBe(66);
    expect(ageFromDob("", at(9))).toBeNull();
  });
});
