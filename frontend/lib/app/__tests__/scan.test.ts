import { describe, expect, it } from "vitest";
import { canConfirm, emptyItem, fromScan, renamed, toConfirmBody, withMatch } from "@/lib/app/scan";
import type { MedicineMatch, ScanItem } from "@/lib/app/types";

const amber: ScanItem = { line: "Tab. Coumadn 5 mg", ocrConfidence: 91, name: "Coumadn", strength: "5 mg", form: "tablet", generic: "warfarin", suggestion: "Coumadin", confidence: "fuzzy", status: "amber" };
const match = (patch: Partial<MedicineMatch>): MedicineMatch => ({ inputName: "", genericName: "", matchedBrand: null, matchScore: 100, confidence: "exact", suggestion: null, reason: null, note: null, ...patch });

describe("prescription review", () => {
  it("blocks the check until a guessed medicine is verified", () => {
    const item = fromScan(amber, 0);
    expect(canConfirm([item])).toBe(false);
    expect(toConfirmBody([item])[0].confirmedGeneric).toBe("");
    expect(canConfirm([{ ...item, verified: true }])).toBe(true);
    expect(toConfirmBody([{ ...item, verified: true }])[0].confirmedGeneric).toBe("warfarin");
  });

  it("forgets the old match when the name changes", () => {
    const edited = renamed({ ...fromScan(amber, 0), verified: true }, "Zocor");
    expect(edited).toMatchObject({ generic: "", verified: false, status: "checking" });
    expect(canConfirm([edited])).toBe(false);
  });

  it("ignores an answer for a name that is no longer in the box", () => {
    const item = emptyItem("a", "Zocor");
    expect(withMatch(item, match({ inputName: "Zoc", genericName: "zoclopram" }))).toBe(item);
    expect(withMatch(item, match({ inputName: "Zocor", genericName: "simvastatin" }))).toMatchObject({ status: "green", verified: true, generic: "simvastatin" });
  });

  it("lets an unknown medicine through but claims no match for it", () => {
    const item = withMatch(emptyItem("a", "Xyzrol"), match({ inputName: "Xyzrol", genericName: "xyzrol", confidence: "unknown" }));
    expect(item.status).toBe("red");
    expect(canConfirm([item])).toBe(true);
    expect(toConfirmBody([item])[0].confirmedGeneric).toBe("");
  });

  it("refuses an empty list or an empty name", () => {
    expect(canConfirm([])).toBe(false);
    expect(canConfirm([emptyItem("a")])).toBe(false);
  });
});
