import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { SpecReportView } from "@/components/app/SpecReportView";
import { NO_KNOWN_INTERACTION, SAFETY_STATEMENT } from "@/lib/safety";
import type { Report } from "@/lib/app/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const warfarin = { name: "Coumadin", generic: "warfarin", confidence: "exact" as const };

function report(patch: Partial<Report> = {}): Report {
  return {
    id: "t1", profileId: "p1", createdAt: "2026-12-20T10:00:00Z", source: "manual", rulesetVersion: "2026.12.1+3",
    medicines: [warfarin, { name: "Aspirin", generic: "aspirin", confidence: "exact" }],
    findings: [{ drugA: "warfarin", drugB: "aspirin", severity: "major", mechanism: "More bleeding.", recommendation: "Check INR.", evidenceLevel: "established", source: "Label" }],
    noKnownPairs: [], notAssessed: [], overall: "high", explanation: ["x"], explanationSource: "template",
    ...patch,
  };
}

describe("SpecReportView", () => {
  it("shows the finding, its guidance, the ruleset and the verbatim safety statement", () => {
    render(<SpecReportView report={report()} />);
    expect(screen.getByTestId("overall")).toHaveTextContent(/high/i);
    expect(screen.getAllByTestId("mechanism")[0]).toHaveTextContent("More bleeding.");
    expect(screen.getAllByTestId("guidance")[0]).toHaveTextContent("Check INR.");
    expect(screen.getByTestId("seek-help")).toBeInTheDocument();
    expect(screen.getByTestId("safety-statement")).toHaveTextContent(SAFETY_STATEMENT);
    expect(screen.getByTestId("spec-report")).toHaveTextContent("2026.12.1+3");
  });

  it("uses the exact no-known wording and never says safe", () => {
    const { container } = render(<SpecReportView report={report({ findings: [], noKnownPairs: [["warfarin", "amlodipine"]], overall: "none" })} />);
    expect(screen.getByTestId("no-known")).toHaveTextContent(NO_KNOWN_INTERACTION);
    const rest = container.textContent!.replace(SAFETY_STATEMENT, "").replaceAll(NO_KNOWN_INTERACTION, "");
    expect(rest).not.toMatch(/\bis safe\b|\bsafe to take\b/i);
  });

  it("shows a double dose with the Indian name, and links the source", () => {
    const finding = { ...report().findings[0], sourceUrl: "https://example.org/list" };
    render(<SpecReportView report={report({ findings: [finding], duplicates: [{ ingredient: "acetaminophen", medicines: ["Combiflam", "Dolo 650"] }] })} />);
    expect(screen.getByTestId("duplicates")).toHaveTextContent("Combiflam and Dolo 650 contain the same ingredient: paracetamol (acetaminophen)");
    expect(screen.getByRole("link", { name: "Label" })).toHaveAttribute("href", "https://example.org/list");
  });

  it("still opens a report saved before the double-dose check existed", () => {
    render(<SpecReportView report={report()} />);
    expect(screen.queryByTestId("duplicates")).not.toBeInTheDocument();
  });

  it("does not look like an all-clear when a medicine could not be checked", () => {
    render(<SpecReportView report={report({ findings: [], overall: "none", notAssessed: [{ name: "Xyzrol", reason: "Not recognised" }] })} />);
    expect(within(screen.getByTestId("not-assessed")).getByText(/Xyzrol/)).toBeInTheDocument();
    expect(screen.getByTestId("overall")).toHaveTextContent(/incomplete|nothing to compare/i);
  });
});
