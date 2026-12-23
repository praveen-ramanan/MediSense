import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AssistantPage } from "@/components/app/Assistant";
import { ChatAnswer } from "@/components/app/ChatAnswer";
import { NO_KNOWN_INTERACTION } from "@/lib/safety";
import { AppContext } from "@/lib/app/store";
import { api, ApiError } from "@/lib/api";
import type { ChatCheck, ChatReply } from "@/lib/app/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => "/app/assistant" }));

const check = (patch: Partial<ChatCheck> = {}): ChatCheck => ({
  status: "none_found", title: "None found in our data", overall: "none", findings: [], duplicates: [], notAssessed: [],
  noKnownPairs: [["metformin", "levothyroxine"]], asked: [{ name: "metformin", generic: "metformin", recognised: true }],
  comparedWith: ["Synthroid"], notes: [], limits: "Pairs only.", rulesetVersion: "1", ...patch,
});
const reply = (patch: Partial<ChatReply> = {}): ChatReply => ({
  kind: "check", text: NO_KNOWN_INTERACTION, notices: [], check: check(), readBy: "basic", aiProblem: null, ...patch,
});

type Ctx = NonNullable<React.ContextType<typeof AppContext>>;
function page(profileId = "p1", consents = {}) {
  const value = { state: { consents }, profile: { id: profileId, name: "Asha" }, run: vi.fn() } as unknown as Ctx;
  return <AppContext.Provider value={value}><AssistantPage /></AppContext.Provider>;
}

beforeEach(() => {
  vi.restoreAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(api, "chatStatus").mockResolvedValue({ provider: "Groq", consented: false });
});

async function ask(question: string) {
  await userEvent.type(screen.getByLabelText("Your question"), question + "{Enter}");
}

describe("ChatAnswer", () => {
  it("never shows green or a promise when nothing was found", () => {
    const { container } = render(<ChatAnswer reply={reply()} />);
    expect(screen.getByTestId("chat-result").className).not.toMatch(/emerald|green/);
    expect(container.textContent!.replace(NO_KNOWN_INTERACTION, "").replace("does not mean they are safe", "")).not.toMatch(/\bsafe\b/i);
  });

  it("lists what was not checked, with the reason", () => {
    render(<ChatAnswer reply={reply({ check: check({ status: "not_assessed", notAssessed: [{ name: "Xyz", reason: "Not recognised" }] }) })} />);
    expect(screen.getByTestId("chat-not-assessed")).toHaveTextContent("Xyz: Not recognised");
  });

  it("puts a call button in an emergency", () => {
    render(<ChatAnswer reply={{ kind: "emergency", text: "Call 112", notices: [], readBy: "basic", aiProblem: null }} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Call 112" })).toHaveAttribute("href", "tel:112");
  });
});

describe("AssistantPage", () => {
  it("sends earlier questions, and starts again when the profile changes", async () => {
    const chat = vi.spyOn(api, "chat").mockResolvedValue(reply());
    const { rerender } = render(page());
    await ask("first");
    await screen.findByTestId("chat-reply");
    await ask("second");
    expect(chat).toHaveBeenLastCalledWith("p1", { message: "second", earlier: ["first"] });
    rerender(page("p2"));
    expect(screen.queryByTestId("chat-reply")).toBeNull();
  });

  it("asks about every uncertain name before it checks", async () => {
    const understood = { intent: "check_medicines", medicines: ["warfrin", "asprn"], topics: [], doubtful: [], readBy: "basic" as const };
    const chat = vi.spyOn(api, "chat").mockResolvedValueOnce(
      reply({
        kind: "confirm", check: undefined, understood,
        confirm: [{ name: "warfrin", suggestion: "warfarin", generic: "warfarin" }, { name: "asprn", suggestion: "aspirin", generic: "aspirin" }],
      })
    );
    render(page());
    await ask("warfrin with asprn");
    await userEvent.click((await screen.findAllByRole("button", { name: "Yes" }))[0]);
    expect(chat).toHaveBeenCalledTimes(1);
    chat.mockResolvedValueOnce(reply());
    await userEvent.click(screen.getAllByRole("button", { name: "No" })[1]);
    expect(chat).toHaveBeenLastCalledWith("p1", expect.objectContaining({ understood, confirmed: [{ name: "warfrin", generic: "warfarin" }], rejected: ["asprn"] }));
    expect(await screen.findByTestId("chat-result")).toBeInTheDocument();
  });

  it("shows an error and lets the user try again", async () => {
    const chat = vi.spyOn(api, "chat").mockRejectedValueOnce(new ApiError("Can’t reach the server", 0, "offline"));
    render(page());
    await ask("hello");
    expect(await screen.findByRole("alert")).toHaveTextContent("Can’t reach");
    chat.mockResolvedValueOnce(reply());
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("chat-reply")).toBeInTheDocument();
  });

  it("names the AI provider before asking for permission, and not after", async () => {
    const { rerender } = render(page());
    expect(await screen.findByText(/sent to/)).toHaveTextContent("Groq");
    rerender(page("p1", { aiChat: { granted: true, at: "" } }));
    expect(screen.queryByRole("button", { name: "Allow" })).toBeNull();
  });
});
