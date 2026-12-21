import type { InteractionResult, RiskReport } from "@/lib/api";

export const SEVERITY_ORDER: Record<InteractionResult["severity"], number> = {
  major: 0,
  moderate: 1,
  minor: 2,
};

export function sortInteractions(interactions: InteractionResult[]) {
  return [...interactions].sort(
    (a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9)
  );
}

export function countBySeverity(interactions: InteractionResult[]) {
  const counts = { major: 0, moderate: 0, minor: 0 };
  for (const i of interactions) {
    if (i.severity in counts) counts[i.severity] += 1;
  }
  return counts;
}

export type EmptyState = { tone: "ok" | "info" | "warn"; text: string };

/**
 * What to say when the report has no interactions and no unverified pairs.
 * Returns null when there is something to show.
 * Never claims the combination is "safe": absence of a match in the
 * database is not evidence of safety.
 */
export function emptyStateMessage(report: RiskReport): EmptyState | null {
  if (report.interactions.length > 0 || report.unknown_pairs.length > 0) return null;

  const total = report.medicines.length;
  const recognized = report.medicines.filter((m) => m.confidence !== "unknown").length;

  if (total === 0) {
    return { tone: "warn", text: "No medicines were identified, so nothing was checked." };
  }
  if (total === 1) {
    return {
      tone: "info",
      text: "Only one medicine was provided, so there was no pair to check for interactions.",
    };
  }
  if (recognized < 2) {
    return {
      tone: "warn",
      text: `${total} medicines were entered but fewer than two were recognized, so no pair could be checked. Check the spelling of the unrecognized names.`,
    };
  }
  return {
    tone: "ok",
    text: `No known interactions were found among these ${recognized} medicines. This only covers interactions in the MediSense database and is not a guarantee of safety.`,
  };
}

export function unrecognizedMedicines(report: RiskReport) {
  return report.medicines.filter((m) => m.confidence === "unknown");
}

/** Plain-text summary for the "Copy summary" button. */
export function reportToText(report: RiskReport): string {
  const lines: string[] = [
    `MediSense risk report #${report.prescription_id}`,
    `Overall risk: ${report.overall_risk_level.toUpperCase()}`,
    "",
    "Medicines:",
    ...report.medicines.map(
      (m) =>
        `- ${m.generic_name} (entered as "${m.input_name}"${
          m.confidence === "unknown" ? ", NOT RECOGNIZED" : ""
        })`
    ),
  ];
  if (report.interactions.length) {
    lines.push("", "Interactions:");
    for (const i of sortInteractions(report.interactions)) {
      lines.push(`- ${i.drug_a} + ${i.drug_b} [${i.severity.toUpperCase()}]`);
      if (i.mechanism) lines.push(`  Mechanism: ${i.mechanism}`);
      if (i.recommendation) lines.push(`  What to do: ${i.recommendation}`);
    }
  }
  if (report.unknown_pairs.length) {
    lines.push("", "Could not verify:");
    for (const p of report.unknown_pairs) lines.push(`- ${p.drug_a} + ${p.drug_b}: ${p.reason}`);
  }
  const empty = emptyStateMessage(report);
  if (empty) lines.push("", empty.text);
  lines.push("", "Educational tool only. Consult a healthcare professional.");
  return lines.join("\n");
}
