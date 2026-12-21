import { describe, expect, it } from "vitest";
import { autocomplete, check, normalize, similarity, templateExplanation } from "@/lib/demo/engine";
import rules from "@/lib/demo/data/drug_interactions.json";

const m = (name: string) => {
  const n = normalize(name);
  return { name, generic: n.generic, confidence: n.confidence };
};

describe("normalize", () => {
  it("maps brands to generics exactly", () => {
    expect(normalize("Coumadin")).toMatchObject({ generic: "warfarin", brand: "coumadin", confidence: "exact" });
  });
  it("recognises generic names that only appear in the rules (backend gap)", () => {
    expect(normalize("Clarithromycin")).toMatchObject({ generic: "clarithromycin", confidence: "exact" });
  });
  it("fuzzy-matches small typos and offers a suggestion", () => {
    const n = normalize("Coumadn");
    expect(n.confidence).toBe("fuzzy");
    expect(n.generic).toBe("warfarin");
    expect(n.suggestion).toBe("coumadin");
  });
  it("leaves unrelated names unknown instead of guessing", () => {
    expect(normalize("Xyzzy").confidence).toBe("unknown");
  });
  it("similarity is 1 for equal strings and 0 against empty", () => {
    expect(similarity("abc", "abc")).toBe(1);
    expect(similarity("abc", "")).toBe(0);
  });
});

describe("check (spec acceptance criteria)", () => {
  it("returns 100% of the curated pairs with their severity (golden set)", () => {
    for (const r of rules as { drug_a: string; drug_b: string; severity: string }[]) {
      const res = check([
        { name: r.drug_a, generic: r.drug_a, confidence: "exact" },
        { name: r.drug_b, generic: r.drug_b, confidence: "exact" },
      ]);
      expect(res.findings, `${r.drug_a}+${r.drug_b}`).toHaveLength(1);
      expect(res.findings[0].severity).toBe(r.severity);
      expect(res.findings[0].source).toMatch(/dataset/);
    }
  });

  it("is order-independent and deterministic", () => {
    const a = check([m("Coumadin"), m("Aspirin"), m("Advil")]);
    const b = check([m("Advil"), m("Aspirin"), m("Coumadin")]);
    expect(b).toEqual(a);
    expect(check([m("Coumadin"), m("Aspirin"), m("Advil")])).toEqual(a);
  });

  it("lists unknown medicines as not assessed and never drops them", () => {
    const res = check([m("Coumadin"), m("Xyzzy")]);
    expect(res.notAssessed.map((x) => x.name)).toEqual(["Xyzzy"]);
  });

  it("never calls an unknown pair safe", () => {
    const res = check([m("Synthroid"), m("Lipitor")]);
    expect(res.findings).toHaveLength(0);
    expect(res.noKnownPairs).toEqual([["atorvastatin", "levothyroxine"]]);
    const text = templateExplanation(res).join(" ");
    expect(text).toContain("No interaction found in our dataset; this does not guarantee safety.");
    expect(text.toLowerCase()).not.toMatch(/\bis safe\b|\bare safe\b/);
  });

  it("ranks the overall risk from the worst finding", () => {
    expect(check([m("Coumadin"), m("Aspirin")]).overall).toBe("high");
    expect(check([m("Lasix"), m("Glucophage")]).overall).toBe("moderate");
    expect(check([m("Claritin"), m("Zyrtec")]).overall).toBe("low");
    expect(check([m("Claritin")]).overall).toBe("none");
  });
});

describe("autocomplete", () => {
  it("prefers prefix matches", () => {
    expect(autocomplete("war")[0].label).toBe("warfarin");
    expect(autocomplete("a")).toEqual([]);
  });
});
