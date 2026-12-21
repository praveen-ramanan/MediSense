import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { SpecReportView } from "@/components/demo/SpecReportView";
import { SEED } from "@/lib/demo/seed";
import { check, RULESET_VERSION } from "@/lib/demo/engine";
import { NO_KNOWN_INTERACTION, SAFETY_STATEMENT } from "@/lib/safety";
import type { Report } from "@/lib/demo/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

function makeReport(meds: { name: string; generic: string; confidence: "exact" | "fuzzy" | "unknown" }[]): Report {
  const r = check(meds);
  return { id: "t1", profileId: "p-self", createdAt: "2026-12-20T10:00:00.000Z", source: "manual", rulesetVersion: RULESET_VERSION, medicines: meds, ...r, explanation: ["x"], explanationSource: "template" };
}

describe("SpecReportView", () => {
  it("shows the verbatim safety statement on every report", () => {
    render(<SpecReportView report={SEED.reports[0]} />);
    expect(screen.getByTestId("safety-statement")).toHaveTextContent(SAFETY_STATEMENT);
  });

  it("shows mechanism and guidance for a known interaction", () => {
    const report = makeReport([
      { name: "Coumadin", generic: "warfarin", confidence: "exact" },
      { name: "Aspirin", generic: "aspirin", confidence: "exact" },
    ]);
    render(<SpecReportView report={report} />);
    expect(screen.getByTestId("overall")).toHaveTextContent(/high/i);
    expect(screen.getAllByTestId("mechanism")[0]).toHaveTextContent(/bleeding/i);
    expect(screen.getAllByTestId("guidance")[0]).toHaveTextContent(/INR/);
    expect(screen.getByTestId("seek-help")).toBeInTheDocument();
  });

  it("uses the exact no-known wording and never says safe", () => {
    const report = makeReport([
      { name: "Synthroid", generic: "levothyroxine", confidence: "exact" },
      { name: "Norvasc", generic: "amlodipine", confidence: "exact" },
    ]);
    const { container } = render(<SpecReportView report={report} />);
    expect(report.findings).toHaveLength(0);
    expect(screen.getByTestId("no-known")).toHaveTextContent(NO_KNOWN_INTERACTION);
    const textWithoutStatement = container.textContent!.replace(SAFETY_STATEMENT, "").replace(NO_KNOWN_INTERACTION, "");
    expect(textWithoutStatement).not.toMatch(/\bis safe\b|\bsafe to take\b/i);
  });

  it("lists unrecognised medicines as not assessed instead of dropping them", () => {
    const report = makeReport([
      { name: "Coumadin", generic: "warfarin", confidence: "exact" },
      { name: "Xyzrol", generic: "xyzrol", confidence: "unknown" },
    ]);
    render(<SpecReportView report={report} />);
    expect(within(screen.getByTestId("not-assessed")).getByText(/Xyzrol/)).toBeInTheDocument();
  });

  it("shows the ruleset version", () => {
    render(<SpecReportView report={SEED.reports[0]} />);
    expect(screen.getByTestId("spec-report")).toHaveTextContent(RULESET_VERSION);
  });
});
