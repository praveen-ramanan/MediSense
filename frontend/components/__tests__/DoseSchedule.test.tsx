import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DoseSchedule } from "@/components/DoseSchedule";

describe("DoseSchedule", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 21, 9, 0));
  });
  afterEach(() => vi.useRealTimers());

  it("adds a dose, shows the countdown, flags interactions and persists", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <DoseSchedule patientId={7} suggestions={["warfarin"]} flagged={{ warfarin: "major" }} />
    );
    expect(screen.getByText(/No doses scheduled yet/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "+ warfarin" }));
    expect(screen.getByLabelText("Medicine")).toHaveValue("warfarin");
    await user.click(screen.getByRole("button", { name: "Save" }));

    // Twice a day is the default: 08:00 has passed, so next is 20:00, 11 h away.
    expect(screen.getByTestId("countdown")).toHaveTextContent("11 h");
    expect(screen.getAllByTitle("major interaction in the latest report")).toHaveLength(2);
    expect(screen.getByText(/Not ticked yet today: warfarin \(08:00\)/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Tick warfarin at 08:00" }));
    expect(screen.queryByText(/Not ticked yet today/)).not.toBeInTheDocument();

    unmount();
    render(<DoseSchedule patientId={7} suggestions={[]} flagged={{}} />);
    expect(screen.getByTestId("countdown")).toHaveTextContent("11 h");
  });

  it("rejects an empty name", async () => {
    const user = userEvent.setup();
    render(<DoseSchedule patientId={8} suggestions={[]} flagged={{}} />);
    await user.click(screen.getByRole("button", { name: /add dose/i }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter the medicine name.");
  });
});
