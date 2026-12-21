import { describe, expect, it } from "vitest";
import { emptyStateMessage, reportToText, sortInteractions } from "@/lib/report";
import { makeReport, med } from "./fixtures";

describe("emptyStateMessage", () => {
  it("returns null when there are interactions", () => {
    const r = makeReport({
      interactions: [{ drug_a: "a", drug_b: "b", severity: "minor", mechanism: "m", recommendation: "r", explanation: null }],
    });
    expect(emptyStateMessage(r)).toBeNull();
  });

  it("only says 'one medicine' when exactly one was given", () => {
    expect(emptyStateMessage(makeReport({ medicines: [med("Aspirin")] }))?.text).toMatch(/Only one medicine/);
  });

  it("does not say 'only one medicine' when several were given and none interact", () => {
    const msg = emptyStateMessage(makeReport({ medicines: [med("A"), med("B"), med("C")] }));
    expect(msg?.text).not.toMatch(/only one/i);
    expect(msg?.text).toMatch(/No known interactions were found among these 3 medicines/);
    expect(msg?.text).toMatch(/not a guarantee of safety/);
  });

  it("warns when fewer than two medicines were recognized", () => {
    const msg = emptyStateMessage(makeReport({ medicines: [med("Aspirin"), med("Xyzzy", "unknown")] }));
    expect(msg?.tone).toBe("warn");
    expect(msg?.text).toMatch(/fewer than two were recognized/);
  });

  it("handles zero medicines", () => {
    expect(emptyStateMessage(makeReport({ medicines: [] }))?.text).toMatch(/No medicines were identified/);
  });
});

describe("sortInteractions", () => {
  it("orders major, then moderate, then minor", () => {
    const base = { mechanism: "", recommendation: "", explanation: null };
    const sorted = sortInteractions([
      { ...base, drug_a: "a", drug_b: "b", severity: "minor" },
      { ...base, drug_a: "c", drug_b: "d", severity: "major" },
      { ...base, drug_a: "e", drug_b: "f", severity: "moderate" },
    ]);
    expect(sorted.map((i) => i.severity)).toEqual(["major", "moderate", "minor"]);
  });
});

describe("reportToText", () => {
  it("includes mechanism, recommendation and flags unrecognized medicines", () => {
    const text = reportToText(
      makeReport({
        overall_risk_level: "high",
        medicines: [med("Warfarin"), med("Aspirin"), med("Xyzzy", "unknown")],
        interactions: [
          {
            drug_a: "warfarin",
            drug_b: "aspirin",
            severity: "major",
            mechanism: "Additive bleeding risk",
            recommendation: "Avoid combination",
            explanation: null,
          },
        ],
      })
    );
    expect(text).toContain("Overall risk: HIGH");
    expect(text).toContain("Mechanism: Additive bleeding risk");
    expect(text).toContain("What to do: Avoid combination");
    expect(text).toContain("NOT RECOGNIZED");
  });
});
