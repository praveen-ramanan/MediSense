/**
 * Demo interaction engine. Runs in the browser on the SAME curated files as
 * the FastAPI backend (copied into ./data). Deterministic: no LLM decides
 * anything. Mirrors the spec's rules: symmetric pairs, unknown medicines are
 * "not assessed", absence of a record is never called "safe".
 */
import interactionsRaw from "./data/drug_interactions.json";
import brandMapRaw from "./data/brand_to_generic.json";
import type { Confidence, Finding, NotAssessed, OverallRisk, Severity } from "./types";

export const RULESET_VERSION = "demo-2026.12.1";
export const DATASET_SOURCE = "MediSense curated demo dataset (backend/app/data/drug_interactions.json)";
export const FUZZY_THRESHOLD = 0.8;

type RawRule = { drug_a: string; drug_b: string; severity: string; mechanism: string; recommendation: string };

const BRAND_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(brandMapRaw as Record<string, string>).map(([b, g]) => [b.toLowerCase().trim(), g.toLowerCase().trim()])
);

const RULES = new Map<string, RawRule>();
for (const r of interactionsRaw as RawRule[]) RULES.set(pairKey(r.drug_a, r.drug_b), r);

/** Every name we can recognise: brands, generics in the brand map, and drugs named in rules. */
const KNOWN_GENERICS = new Set<string>([
  ...Object.values(BRAND_MAP),
  ...(interactionsRaw as RawRule[]).flatMap((r) => [r.drug_a.toLowerCase().trim(), r.drug_b.toLowerCase().trim()]),
]);

export function pairKey(a: string, b: string) {
  return [a.toLowerCase().trim(), b.toLowerCase().trim()].sort().join("|");
}

/** Similarity 0..1 from Levenshtein distance. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}

export type Normalized = {
  input: string;
  generic: string;
  brand: string | null;
  confidence: Confidence;
  score: number; // 0..100
  suggestion: string | null; // for "Did you mean…?"
};

export function normalize(input: string): Normalized {
  const cleaned = input.toLowerCase().trim().replace(/\s+/g, " ");
  if (BRAND_MAP[cleaned]) {
    const generic = BRAND_MAP[cleaned];
    return { input, generic, brand: generic === cleaned ? null : cleaned, confidence: "exact", score: 100, suggestion: null };
  }
  if (KNOWN_GENERICS.has(cleaned)) {
    return { input, generic: cleaned, brand: null, confidence: "exact", score: 100, suggestion: null };
  }
  let best: { name: string; score: number } | null = null;
  for (const name of [...Object.keys(BRAND_MAP), ...KNOWN_GENERICS]) {
    const s = similarity(cleaned, name);
    if (!best || s > best.score || (s === best.score && name < best.name)) best = { name, score: s };
  }
  if (best && best.score >= FUZZY_THRESHOLD) {
    const generic = BRAND_MAP[best.name] ?? best.name;
    return {
      input,
      generic,
      brand: BRAND_MAP[best.name] && BRAND_MAP[best.name] !== best.name ? best.name : null,
      confidence: "fuzzy",
      score: Math.round(best.score * 100),
      suggestion: best.name,
    };
  }
  return { input, generic: cleaned, brand: null, confidence: "unknown", score: best ? Math.round(best.score * 100) : 0, suggestion: null };
}

/** Names for the autocomplete list: brands and generics, sorted. */
export function autocomplete(query: string, limit = 8): { label: string; generic: string }[] {
  const q = query.toLowerCase().trim();
  if (q.length < 2) return [];
  const all = [
    ...Object.entries(BRAND_MAP).map(([b, g]) => ({ label: b, generic: g })),
    ...[...KNOWN_GENERICS].filter((g) => !BRAND_MAP[g]).map((g) => ({ label: g, generic: g })),
  ];
  return all
    .filter((x) => x.label.includes(q))
    .sort((a, b) => Number(!a.label.startsWith(q)) - Number(!b.label.startsWith(q)) || a.label.localeCompare(b.label))
    .slice(0, limit);
}

export const SEVERITY_RANK: Record<Severity, number> = { contraindicated: 4, major: 3, moderate: 2, minor: 1 };

export type CheckResult = {
  findings: Finding[];
  noKnownPairs: [string, string][];
  notAssessed: NotAssessed[];
  overall: OverallRisk;
};

/**
 * Pairwise lookup over CONFIRMED medicines. Unknown medicines are never
 * dropped: they are returned as notAssessed. Output order is stable, so the
 * same input gives the same output regardless of input order.
 */
export function check(medicines: { name: string; generic: string; confidence: Confidence }[]): CheckResult {
  const notAssessed: NotAssessed[] = medicines
    .filter((m) => m.confidence === "unknown")
    .map((m) => ({ name: m.name, reason: "Not recognised in the MediSense dataset. Check the spelling or ask your pharmacist." }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const generics = [...new Set(medicines.filter((m) => m.confidence !== "unknown").map((m) => m.generic))].sort();
  const findings: Finding[] = [];
  const noKnownPairs: [string, string][] = [];
  for (let i = 0; i < generics.length; i++) {
    for (let j = i + 1; j < generics.length; j++) {
      const rule = RULES.get(pairKey(generics[i], generics[j]));
      if (rule) {
        findings.push({
          drugA: generics[i],
          drugB: generics[j],
          severity: rule.severity as Severity,
          mechanism: rule.mechanism,
          recommendation: rule.recommendation,
          evidenceLevel: "Curated reference (demo, not clinically reviewed)",
          source: DATASET_SOURCE,
        });
      } else {
        noKnownPairs.push([generics[i], generics[j]]);
      }
    }
  }
  findings.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || pairKey(a.drugA, a.drugB).localeCompare(pairKey(b.drugA, b.drugB)));
  return { findings, noKnownPairs, notAssessed, overall: overallRisk(findings) };
}

export function overallRisk(findings: Finding[]): OverallRisk {
  if (findings.some((f) => f.severity === "contraindicated" || f.severity === "major")) return "high";
  if (findings.some((f) => f.severity === "moderate")) return "moderate";
  if (findings.length) return "low";
  return "none";
}

/** Template explanation (the spec's fallback when the AI explanation is off or fails validation). */
export function templateExplanation(result: CheckResult): string[] {
  const lines = result.findings.map(
    (f) => `${cap(f.drugA)} and ${f.drugB} have a ${f.severity} interaction. ${f.mechanism}`
  );
  if (result.findings.length === 0 && result.noKnownPairs.length > 0) {
    lines.push("No interaction found in our dataset; this does not guarantee safety.");
  }
  if (result.notAssessed.length) {
    lines.push(`${result.notAssessed.length} medicine(s) could not be assessed, so this report may be incomplete.`);
  }
  lines.push("Discuss this report with your doctor or pharmacist. For severe symptoms, seek emergency care.");
  return lines;
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export type GoldenResult = { pair: string; expected: Severity; got: Severity | null; pass: boolean };

/**
 * Golden set used by the admin "Rules & datasets" page and by the tests:
 * every curated pair, checked in both orders, must return its own severity.
 */
export function runGoldenSet(): GoldenResult[] {
  return (interactionsRaw as RawRule[]).map((r) => {
    const a = { name: r.drug_a, generic: r.drug_a.toLowerCase().trim(), confidence: "exact" as Confidence };
    const b = { name: r.drug_b, generic: r.drug_b.toLowerCase().trim(), confidence: "exact" as Confidence };
    const forward = check([a, b]).findings[0]?.severity ?? null;
    const reverse = check([b, a]).findings[0]?.severity ?? null;
    const expected = r.severity as Severity;
    return { pair: `${r.drug_a} + ${r.drug_b}`, expected, got: forward, pass: forward === expected && reverse === expected };
  });
}
