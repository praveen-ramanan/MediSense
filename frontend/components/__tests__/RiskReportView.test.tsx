import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RiskReportView } from "@/components/RiskReportView";
import type { InteractionResult } from "@/lib/api";
import { makeReport, med } from "@/lib/__tests__/fixtures";

const major: InteractionResult = {
  drug_a: "warfarin",
  drug_b: "aspirin",
  severity: "major",
  mechanism: "Both reduce clotting, adding up bleeding risk.",
  recommendation: "Avoid together unless a doctor supervises.",
  explanation: "Higher chance of serious bleeding.",
};
const minor: InteractionResult = {
  drug_a: "warfarin",
  drug_b: "paracetamol",
  severity: "minor",
  mechanism: "May slightly raise INR.",
  recommendation: "Monitor INR if used regularly.",
  explanation: null,
};

describe("RiskReportView", () => {
  it("shows mechanism and recommendation for each interaction", () => {
    render(<RiskReportView report={makeReport({ overall_risk_level: "high", interactions: [major] })} />);
    expect(screen.getByTestId("recommendation")).toHaveTextContent("Avoid together unless a doctor supervises.");
    expect(screen.getByTestId("mechanism")).toHaveTextContent("Both reduce clotting");
    expect(screen.getByText("Higher chance of serious bleeding.")).toBeInTheDocument();
    expect(screen.getByTestId("overall-risk")).toHaveTextContent("High risk");
  });

  it("does not crash or render 'null' when explanation is missing", () => {
    render(<RiskReportView report={makeReport({ overall_risk_level: "low", interactions: [minor] })} />);
    expect(screen.queryByText("In plain words")).not.toBeInTheDocument();
    expect(screen.getByTestId("risk-report")).not.toHaveTextContent("null");
  });

  it("lists major interactions before minor ones", () => {
    render(<RiskReportView report={makeReport({ overall_risk_level: "high", interactions: [minor, major] })} />);
    const recs = screen.getAllByTestId("recommendation").map((el) => el.textContent);
    expect(recs).toEqual([major.recommendation, minor.recommendation]);
  });

  it("filters interactions by severity", async () => {
    const user = userEvent.setup();
    render(<RiskReportView report={makeReport({ overall_risk_level: "high", interactions: [major, minor] })} />);
    await user.click(screen.getByRole("button", { name: /minor \(1\)/i }));
    const recs = screen.getAllByTestId("recommendation");
    expect(recs).toHaveLength(1);
    expect(recs[0]).toHaveTextContent(minor.recommendation);
  });

  it("does not say 'only one medicine' when several medicines had no interactions", () => {
    render(<RiskReportView report={makeReport({ medicines: [med("A"), med("B"), med("C")] })} />);
    const empty = screen.getByTestId("empty-state");
    expect(empty).not.toHaveTextContent(/only one/i);
    expect(empty).toHaveTextContent(/not a guarantee of safety/);
  });

  it("says 'only one medicine' when exactly one was given", () => {
    render(<RiskReportView report={makeReport({ medicines: [med("Aspirin")] })} />);
    expect(screen.getByTestId("empty-state")).toHaveTextContent(/Only one medicine/);
  });

  it("warns about unrecognized medicines", () => {
    render(
      <RiskReportView
        report={makeReport({
          medicines: [med("Warfarin"), med("Asprin", "unknown")],
          unknown_pairs: [{ drug_a: "warfarin", drug_b: "Asprin", reason: "Medicine not recognized" }],
        })}
      />
    );
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(/1 medicine was/)).toBeInTheDocument();
    expect(alert).toHaveTextContent("“Asprin”");
    expect(screen.queryByTestId("empty-state")).not.toBeInTheDocument();
  });

  it("copies a text summary to the clipboard", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    render(<RiskReportView report={makeReport({ overall_risk_level: "high", interactions: [major] })} />);
    await user.click(screen.getByRole("button", { name: /copy summary/i }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("What to do: Avoid together"));
    expect(await screen.findByText("Copied")).toBeInTheDocument();
  });
});
