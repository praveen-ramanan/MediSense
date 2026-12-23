import { AlertOctagon, BookOpen, CircleHelp, CopyPlus, HeartHandshake, Info, SearchX, Siren } from "lucide-react";
import { drugName } from "@/lib/app/drugName";
import type { ChatCheck, ChatReply } from "@/lib/app/types";
import { SeverityBadge } from "@/components/SeverityBadge";
import { cn } from "@/lib/utils";

/** No status is green: "none found" only means that our data has nothing about the pair. */
const LOOK: Record<ChatCheck["status"], { cls: string; icon: React.ReactNode }> = {
  known: { cls: "border-rose-300 bg-rose-50 text-rose-900", icon: <AlertOctagon className="h-5 w-5" /> },
  duplicate: { cls: "border-rose-300 bg-rose-50 text-rose-900", icon: <CopyPlus className="h-5 w-5" /> },
  incomplete: { cls: "border-amber-300 bg-amber-50 text-amber-900", icon: <CircleHelp className="h-5 w-5" /> },
  not_assessed: { cls: "border-amber-300 bg-amber-50 text-amber-900", icon: <CircleHelp className="h-5 w-5" /> },
  none_found: { cls: "border-slate-300 bg-slate-50 text-slate-800", icon: <SearchX className="h-5 w-5" /> },
  nothing_to_compare: { cls: "border-slate-300 bg-slate-50 text-slate-800", icon: <Info className="h-5 w-5" /> },
};
const MILD = "border-amber-300 bg-amber-50 text-amber-900";

export function ChatAnswer({ reply }: { reply: ChatReply }) {
  if (reply.kind === "emergency" || reply.kind === "crisis") {
    const crisis = reply.kind === "crisis";
    return (
      <div role="alert" className={cn("rounded-2xl p-4 text-white", crisis ? "bg-indigo-700" : "bg-rose-600")}>
        <p className="flex items-start gap-2 font-semibold">
          {crisis ? <HeartHandshake className="mt-0.5 h-5 w-5 shrink-0" /> : <Siren className="mt-0.5 h-5 w-5 shrink-0" />}
          <span>{reply.text}</span>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {crisis && <CallLink number="14416" label="Call Tele-MANAS 14416" />}
          <CallLink number="112" label="Call 112" />
        </div>
        {reply.notices.map((n) => <p key={n} className="mt-2 text-sm text-white/90">{n}</p>)}
      </div>
    );
  }
  return (
    <div className="space-y-3 text-sm text-slate-700">
      {reply.notices.length > 0 && (
        <ul className="space-y-1.5" data-testid="chat-notices">
          {reply.notices.map((n) => (
            <li key={n} className="flex items-start gap-2 rounded-xl bg-sky-50 p-2.5 text-sky-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0" /> <span>{n}</span>
            </li>
          ))}
        </ul>
      )}
      {reply.check ? <Check check={reply.check} text={reply.text} /> : <p>{reply.text}</p>}
    </div>
  );
}

function CallLink({ number, label }: { number: string; label: string }) {
  return (
    <a href={`tel:${number}`} className="inline-flex min-h-11 items-center rounded-xl bg-white px-4 text-sm font-bold text-slate-900">{label}</a>
  );
}

function Check({ check, text }: { check: ChatCheck; text: string }) {
  const mild = check.status === "known" && check.overall !== "high";
  const look = LOOK[check.status];
  return (
    <>
      <div className={cn("rounded-2xl border p-3.5", mild ? MILD : look.cls)} data-testid="chat-result" data-status={check.status}>
        <p className="flex items-center gap-2 text-base font-bold">{look.icon} {check.title}</p>
        <p className="mt-1">{text}</p>
      </div>

      <p className="text-xs text-slate-600" data-testid="chat-read">
        {check.asked.length > 0 && (
          <>
            <strong>Medicines I read:</strong>{" "}
            {check.asked.map((m) => `${m.name} (${m.recognised ? drugName(m.generic) : "not recognised"})`).join(", ")}. If one is missing, it was not checked: type its name again.{" "}
          </>
        )}
        <strong>Current list:</strong> {check.comparedWith.length ? check.comparedWith.join(", ") : "empty"}.
      </p>

      {check.duplicates.map((d) => (
        <p key={d.ingredient} className="rounded-xl border-l-4 border-l-rose-500 bg-white p-3">
          <strong>{d.medicines.join(" and ")}</strong> contain the same ingredient, <strong>{drugName(d.ingredient)}</strong>. Ask your doctor or pharmacist whether you should take both.
        </p>
      ))}

      {check.findings.length > 0 && (
        <ul className="space-y-2">
          {check.findings.map((f) => (
            <li key={`${f.drugA}-${f.drugB}`} className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <p className="flex flex-wrap items-center justify-between gap-2">
                <strong className="capitalize">{drugName(f.drugA)} + {drugName(f.drugB)}</strong>
                <SeverityBadge severity={f.severity} />
              </p>
              <p className="mt-1">{f.mechanism}</p>
              <p className="mt-1 font-semibold">{f.recommendation}</p>
              <p className="mt-1.5 flex items-start gap-1 text-xs text-slate-500">
                <BookOpen className="mt-0.5 h-3 w-3 shrink-0" />
                <span>
                  Source: {f.sourceUrl?.startsWith("https://") ? <a href={f.sourceUrl} target="_blank" rel="noreferrer" className="underline">{f.source}</a> : f.source}. {f.evidenceLevel}.
                </span>
              </p>
            </li>
          ))}
        </ul>
      )}

      {check.notAssessed.length > 0 && (
        <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 p-3 text-amber-900" data-testid="chat-not-assessed">
          <p className="font-bold">Not fully checked</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {check.notAssessed.map((n) => <li key={n.name + n.reason}><strong>{n.name}</strong>: {n.reason}</li>)}
          </ul>
        </div>
      )}

      {check.noKnownPairs.length > 0 && (
        <details className="text-xs text-slate-600">
          <summary className="cursor-pointer font-semibold">{check.noKnownPairs.length} pair(s) with nothing in our data. This does not mean they are safe.</summary>
          <p className="mt-1 capitalize">{check.noKnownPairs.map(([a, b]) => `${drugName(a)} + ${drugName(b)}`).join(" · ")}</p>
        </details>
      )}

      {check.notes.map((n) => <p key={n}>{n}</p>)}
      <p className="text-xs text-slate-500">{check.limits} Ruleset {check.rulesetVersion}.</p>
    </>
  );
}
