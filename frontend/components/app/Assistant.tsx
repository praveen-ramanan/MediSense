"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, SendHorizontal, Siren, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { errorText, useApp } from "@/lib/app/store";
import { drugName } from "@/lib/app/drugName";
import type { ChatReply, ChatStatus } from "@/lib/app/types";
import { ChatAnswer } from "@/components/app/ChatAnswer";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorText, inputClass } from "@/components/ui/Field";
import { cn } from "@/lib/utils";

const MAX_LENGTH = 500;
const REMEMBERED_QUESTIONS = 4;
const EXAMPLES = ["Can I take ibuprofen with my current medicines?", "Do my medicines go together?", "Is Dolo 650 OK with Combiflam?"];

type Turn = { id: number; question: string; earlier: string[]; reply?: ChatReply; error?: string };

export function AssistantPage() {
  const { profile } = useApp();
  // The key starts a new chat when the profile changes: an answer about one person must not stay under another.
  return <Chat key={profile.id} />;
}

function Chat() {
  const { profile, state, run } = useApp();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ChatStatus | null>(null);
  const last = useRef<HTMLLIElement>(null);
  const consented = state.consents.aiChat?.granted ?? false;

  useEffect(() => {
    api.chatStatus().then(setStatus, () => setStatus(null)); // the chat works without it
  }, []);
  useEffect(() => {
    // To the question, not the end: the result comes first in an answer and must not scroll out of sight.
    if (turns.length) last.current?.scrollIntoView({ block: "start" });
  }, [turns]);

  const update = (id: number, patch: Partial<Turn>) => setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  async function send(turn: Turn, extra: Partial<Parameters<typeof api.chat>[1]> = {}) {
    setBusy(true);
    try {
      const reply = await api.chat(profile.id, { message: turn.question, earlier: turn.earlier, ...extra });
      update(turn.id, { reply, error: undefined });
    } catch (e) {
      update(turn.id, { error: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  function ask(question: string) {
    const message = question.trim();
    if (!message || busy) return;
    const turn = { id: turns.length, question: message, earlier: turns.slice(-REMEMBERED_QUESTIONS).map((t) => t.question) };
    setTurns([...turns, turn]);
    setText("");
    void send(turn);
  }

  return (
    <div className="space-y-5">
      <PageHeader kicker="Assistant" title="Ask MediSense">
        Ask whether medicines are known to interact. Every answer comes from the MediSense checker, never from the AI, and is compared with <strong>{profile.name}</strong>’s current list.
      </PageHeader>

      <p className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
        <Siren className="mt-0.5 h-4 w-4 shrink-0" />
        <span>Not for emergencies. If someone is in danger, call <a href="tel:112" className="font-bold underline">112</a> (India) or your local emergency number.</span>
      </p>

      <Card className="p-4 sm:p-5">
        {turns.length === 0 && (
          <div className="mb-4">
            <p className="mb-2 text-sm font-semibold text-slate-600">Try one of these</p>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((q) => (
                <button key={q} onClick={() => ask(q)} className="min-h-11 rounded-2xl bg-white/80 px-4 text-left text-sm font-semibold text-indigo-700 ring-1 ring-indigo-100 hover:bg-indigo-50">{q}</button>
              ))}
            </div>
          </div>
        )}

        <ol className="space-y-5" aria-live="polite" aria-label="Conversation">
          {turns.map((turn, i) => (
            <li key={turn.id} ref={i === turns.length - 1 ? last : undefined} className="scroll-mt-20 space-y-2">
              <p className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-indigo-600 px-4 py-2.5 text-sm text-white">{turn.question}</p>
              {turn.error && (
                <div className="space-y-2">
                  <ErrorText>{turn.error}</ErrorText>
                  <Button variant="secondary" className="min-h-11" disabled={busy} onClick={() => send(turn)}>Try again</Button>
                </div>
              )}
              {turn.reply && (
                <div className="max-w-3xl rounded-2xl rounded-bl-md bg-white/80 p-4 ring-1 ring-white" data-testid="chat-reply">
                  <ChatAnswer reply={turn.reply} />
                  {turn.reply.kind === "confirm" && (
                    <Confirm
                      reply={turn.reply}
                      disabled={busy}
                      onDone={(confirmed, rejected) => send(turn, { understood: turn.reply!.understood, confirmed, rejected })}
                    />
                  )}
                  <ReadBy reply={turn.reply} />
                </div>
              )}
            </li>
          ))}
        </ol>
        {busy && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Checking…</p>}

        <form
          className="mt-4 flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ask(text);
          }}
        >
          <textarea
            aria-label="Your question"
            rows={2}
            maxLength={MAX_LENGTH}
            placeholder="Name the medicines as on the pack"
            className={cn(inputClass, "resize-none")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                ask(text);
              }
            }}
          />
          <Button type="submit" className="min-h-11" disabled={busy || !text.trim()}><SendHorizontal className="h-4 w-4" /> Ask</Button>
        </form>
      </Card>

      {status?.provider && !consented && (
        <Card className="p-4 text-sm text-slate-700">
          <p className="flex items-center gap-2 font-bold text-slate-900"><Sparkles className="h-4 w-4 text-violet-500" /> Let AI read your questions?</p>
          <p className="mt-1">
            It understands spelling mistakes, other languages and follow-up questions. Your typed questions are then sent to <strong>{status.provider}</strong>. Your medicine list and account details are not sent, and we remove the names on your profiles, emails and phone numbers from the text. The checker still gives every answer.
          </p>
          <Button className="mt-3 min-h-11" onClick={() => run(() => api.setConsent("aiChat", true))}>Allow</Button>
        </Card>
      )}
      <p className="text-xs text-slate-500">
        This chat is not saved and disappears when you leave the page.{" "}
        {status?.provider && consented ? <>Your questions are read by {status.provider}. <Link href="/app/profile#privacy" className="font-semibold text-indigo-600">Turn this off</Link></> : "Your questions are read by MediSense itself, without AI."}
      </p>
    </div>
  );
}

function ReadBy({ reply }: { reply: ChatReply }) {
  if (reply.kind === "emergency" || reply.kind === "crisis") return null;
  const problem = { limit: "The AI limit for this minute is used up. ", unavailable: "The AI did not answer. " };
  return (
    <p className="mt-3 text-[11px] text-slate-500">
      {reply.aiProblem && problem[reply.aiProblem]}
      {reply.readBy === "ai" ? "AI read the question. It did not decide the answer." : "Read by simple word matching, without AI. Check that it found every medicine you named."}
    </p>
  );
}

/** Nothing is checked until the user has answered for every uncertain name. */
function Confirm({ reply, disabled, onDone }: {
  reply: ChatReply;
  disabled: boolean;
  onDone: (confirmed: { name: string; generic: string }[], rejected: string[]) => void;
}) {
  const questions = reply.confirm ?? [];
  const [answers, setAnswers] = useState<Record<string, boolean>>({});

  function choose(name: string, yes: boolean) {
    const next = { ...answers, [name]: yes };
    setAnswers(next);
    if (questions.every((q) => q.name in next)) {
      onDone(
        questions.filter((q) => next[q.name]).map(({ name, generic }) => ({ name, generic })),
        questions.filter((q) => !next[q.name]).map((q) => q.name)
      );
    }
  }

  return (
    <ul className="mt-3 space-y-2">
      {questions.map((q) => (
        <li key={q.name} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <span>“{q.name}” is <strong>{q.suggestion}</strong>{q.suggestion !== q.generic && <> ({drugName(q.generic)})</>}?</span>
          <span className="flex gap-2">
            <Button className="min-h-11" aria-pressed={answers[q.name] === true} disabled={disabled} onClick={() => choose(q.name, true)}>{answers[q.name] === true ? "✓ Yes" : "Yes"}</Button>
            <Button variant="outline" className="min-h-11" aria-pressed={answers[q.name] === false} disabled={disabled} onClick={() => choose(q.name, false)}>{answers[q.name] === false ? "✓ No" : "No"}</Button>
          </span>
        </li>
      ))}
    </ul>
  );
}
