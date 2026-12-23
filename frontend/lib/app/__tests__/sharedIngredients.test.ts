import { describe, expect, it } from "vitest";
import { sharedIngredients } from "@/lib/app/selectors";
import type { Medication } from "@/lib/app/types";

const med = (rawName: string, generic: string, extra: Partial<Medication> = {}) =>
  ({ rawName, generic, confidence: "exact", userConfirmed: true, ...extra }) as Medication;

describe("sharedIngredients", () => {
  it("finds an ingredient hidden in a combination tablet", () => {
    expect(sharedIngredients([med("Dolo 650", "acetaminophen"), med("Combiflam", "acetaminophen + ibuprofen")])).toEqual([
      { ingredient: "acetaminophen", medicines: ["Dolo 650", "Combiflam"] },
    ]);
  });

  it("ignores guesses nobody confirmed and unknown names", () => {
    const guess = med("Doloo", "acetaminophen", { confidence: "fuzzy", userConfirmed: false });
    const unknown = med("Dolo?", "acetaminophen", { confidence: "unknown" });
    expect(sharedIngredients([med("Dolo 650", "acetaminophen"), guess, unknown])).toEqual([]);
  });
});
