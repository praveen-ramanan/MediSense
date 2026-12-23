"use client";

import { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  CircleHelp,
  Copy,
  CopyPlus,
  Download,
  FlaskConical,
  Info,
  Lightbulb,
  Siren,
  Stethoscope,
} from "lucide-react";
import { drugName } from "@/lib/app/drugName";
import type { Profile, Report, Severity } from "@/lib/app/types";
import { SeverityBadge } from "@/components/SeverityBadge";
import { SafetyStatement } from "@/components/SafetyStatement";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { KNOWN_LIMITS, NO_KNOWN_INTERACTION, SAFETY_STATEMENT } from "@/lib/safety";
import { cn } from "@/lib/utils";

const BANNER: Record<Report["overall"], { cls: string; title: string; text: string; icon: React.ReactNode }> = {
  high: { cls: "from-rose-500 via-red-500 to-orange-500 text-white", title: "High risk", text: "A major or contraindicated interaction was found. Talk to a doctor or pharmacist before taking these together.", icon: <AlertOctagon className="h-8 w-8" /> },
  moderate: { cls: "from-amber-400 via-orange-400 to-pink-500 text-white", title: "Moderate risk", text: "Some combinations need care, monitoring or a dose review by your doctor.", icon: <AlertTriangle className="h-8 w-8" /> },
  low: { cls: "from-yellow-300 via-lime-300 to-emerald-300 text-slate-900", title: "Low risk", text: "Only minor interactions were found. Read the details below.", icon: <Info className="h-8 w-8" /> },
  none: { cls: "from-emerald-400 via-teal-400 to-cyan-500 text-white", title: "No known interactions", text: NO_KNOWN_INTERACTION, icon: <CheckCircle2 className="h-8 w-8" /> },
};

const ACCENT: Record<Severity, string> = {
  contraindicated: "border-l-fuchsia-600",
  major: "border-l-rose-500",
  moderate: "border-l-amber-400",
  minor: "border-l-yellow-400",
};

/** Never show a green "all clear" when little or nothing could be compared. */
export function bannerFor(report: Report) {
  const unassessed = new Set(report.notAssessed.map((n) => n.name)).size;
  if (report.overall === "none" && unassessed > 0)
    return { cls: "from-amber-500 to-orange-600 text-white", title: "Incomplete check", text: `${unassessed} medicine(s) could not be fully assessed. ${NO_KNOWN_INTERACTION}`, icon: <CircleHelp className="h-8 w-8" /> };
  if (report.overall === "none" && report.noKnownPairs.length === 0)
    return { cls: "from-slate-500 to-slate-700 text-white", title: "Nothing to compare", text: "We recognised fewer than two different medicines, so no pair could be checked.", icon: <CircleHelp className="h-8 w-8" /> };
  return BANNER[report.overall];
}

export function reportText(report: Report, profile?: Profile) {
  const lines = [
    `MediSense interaction report${profile ? ` for ${profile.name}` : ""}`,
    `Generated ${new Date(report.createdAt).toLocaleString()} · ruleset ${report.rulesetVersion}`,
    `Result: ${bannerFor(report).title}`,
    "",
    "Medicines checked: " + report.medicines.map((m) => `${m.name} (${m.confidence === "unknown" ? "not assessed" : drugName(m.generic)})`).join(", "),
  ];
  if (report.duplicates?.length) {
    lines.push("", "Same ingredient more than once:");
    for (const d of report.duplicates) lines.push(`- ${drugName(d.ingredient)}: ${d.medicines.join(", ")}`);
  }
  if (report.findings.length) {
    lines.push("", "Known interactions:");
    for (const f of report.findings) lines.push(`- ${f.drugA} + ${f.drugB} [${f.severity.toUpperCase()}]: ${f.mechanism} Guidance: ${f.recommendation} Source: ${f.source}`);
  }
  if (report.noKnownPairs.length) lines.push("", `No known interaction found (${report.noKnownPairs.length} pairs): ${NO_KNOWN_INTERACTION}`);
  if (report.notAssessed.length) lines.push("", "Not assessed: " + report.notAssessed.map((n) => n.name).join(", "));
  lines.push("", SAFETY_STATEMENT);
  return lines.join("\n");
}

export function SpecReportView({ report, profile }: { report: Report; profile?: Profile }) {
  const [copied, setCopied] = useState(false);
  const banner = bannerFor(report);

  return (
    <div className="space-y-6" data-testid="spec-report">
      <div className={cn("relative overflow-hidden rounded-3xl bg-gradient-to-r p-6 shadow-lg", banner.cls)}>
        <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/20" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/25 ring-1 ring-white/40">{banner.icon}</span>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest opacity-80">Overall risk{profile ? ` · ${profile.name}` : ""}</p>
              <p className="text-2xl font-extrabold" data-testid="overall">{banner.title}</p>
              <p className="max-w-xl text-sm opacity-90">{banner.text}</p>
            </div>
          </div>
          <div className="no-print flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="min-h-11 border-white/40 bg-white/90"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(reportText(report, profile));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {
                  /* clipboard blocked */
                }
              }}
            >
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy"}
            </Button>
            <Button variant="outline" className="min-h-11 border-white/40 bg-white/90" onClick={() => window.print()}>
              <Download className="h-4 w-4" /> Print or save PDF
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs font-semibold">
        <Meta>Ruleset {report.rulesetVersion}</Meta>
        <Meta>{new Date(report.createdAt).toLocaleString()}</Meta>
        <Meta>{report.source === "scan" ? "From prescription scan" : "From the medicine list"}</Meta>
        <Meta>{report.medicines.length} medicines · {report.findings.length} findings</Meta>
      </div>

      {(report.overall === "high" || report.overall === "moderate") && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
          <Stethoscope className="mt-0.5 h-5 w-5 shrink-0" />
          <p className="text-sm"><strong>Talk to your doctor or pharmacist</strong> about this report before your next dose. Do not stop or change a medicine on your own.</p>
        </div>
      )}

      <section>
        <SectionTitle icon={<FlaskConical className="h-5 w-5 text-teal-500" />}>What was checked</SectionTitle>
        <ul className="flex flex-wrap gap-1.5" data-testid="checked">
          {report.medicines.map((m, i) => (
            <li key={`${m.name}-${i}`} className="rounded-full bg-white/80 px-3 py-1 text-xs text-slate-700 ring-1 ring-slate-200">
              <strong>{m.name}</strong>: {m.confidence === "unknown" ? "not recognised" : drugName(m.generic)}
            </li>
          ))}
        </ul>
      </section>

      {!!report.duplicates?.length && (
        <section>
          <SectionTitle icon={<CopyPlus className="h-5 w-5 text-rose-500" />}>Same ingredient more than once</SectionTitle>
          <ul className="space-y-2" data-testid="duplicates">
            {report.duplicates.map((d) => (
              <li key={d.ingredient}>
                <Card className="border-l-4 border-l-rose-500 p-4 text-sm text-slate-700">
                  <p><strong>{d.medicines.join(" and ")}</strong> contain the same ingredient: <strong>{drugName(d.ingredient)}</strong>.</p>
                  <p className="mt-1">Taking them together can mean a double dose. Ask your doctor or pharmacist whether you should take both.</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      {report.findings.length > 0 && (
        <section>
          <SectionTitle icon={<FlaskConical className="h-5 w-5 text-pink-500" />}>Known interactions</SectionTitle>
          <ul className="space-y-4">
            {report.findings.map((f) => (
              <li key={`${f.drugA}-${f.drugB}`}>
                <Card className={cn("border-l-4 p-5", ACCENT[f.severity])}>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-lg font-bold capitalize">{drugName(f.drugA)} <span className="text-pink-500">+</span> {drugName(f.drugB)}</p>
                    <SeverityBadge severity={f.severity} />
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Why it happens</p>
                      <p className="text-sm text-slate-700" data-testid="mechanism">{f.mechanism}</p>
                    </div>
                    <div className="rounded-xl bg-indigo-50 p-3">
                      <p className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-indigo-600"><Lightbulb className="h-3.5 w-3.5" /> Guidance from the dataset</p>
                      <p className="text-sm text-slate-800" data-testid="guidance">{f.recommendation}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold text-slate-500">
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1"><BookOpen className="h-3 w-3" /> Source: {f.sourceUrl?.startsWith("https://") ? <a href={f.sourceUrl} target="_blank" rel="noreferrer" className="underline">{f.source}</a> : f.source}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1">Evidence: {f.evidenceLevel}</span>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      {report.noKnownPairs.length > 0 && (
        <section>
          <SectionTitle icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}>No known interaction found</SectionTitle>
          <Card className="p-4">
            <p className="text-sm font-semibold text-slate-700" data-testid="no-known">{NO_KNOWN_INTERACTION}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {report.noKnownPairs.map(([a, b]) => (
                <span key={`${a}-${b}`} className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold capitalize text-emerald-800 ring-1 ring-emerald-200">{drugName(a)} + {drugName(b)}</span>
              ))}
            </div>
          </Card>
        </section>
      )}

      {report.notAssessed.length > 0 && (
        <section>
          <SectionTitle icon={<CircleHelp className="h-5 w-5 text-amber-500" />}>Not assessed</SectionTitle>
          <ul className="space-y-2" data-testid="not-assessed">
            {report.notAssessed.map((n, i) => (
              <li key={`${n.name}-${i}`} className="rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <strong>“{n.name}”</strong>: {n.reason}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Card className="p-5">
        <SectionTitle icon={<BookOpen className="h-5 w-5 text-violet-500" />}>In plain words</SectionTitle>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {report.explanation.map((l, i) => <li key={i}>{l}</li>)}
        </ul>
        <p className="mt-2 text-[11px] text-slate-400">{report.explanationSource === "ai" ? "Reworded by AI from the verified findings above. The AI did not decide any of them." : "Written from a fixed template, using only the verified findings above."}</p>
      </Card>

      <div className="rounded-2xl border-2 border-rose-300 bg-white p-5" data-testid="seek-help">
        <p className="flex items-center gap-2 font-bold text-rose-700"><Siren className="h-5 w-5" /> When to seek professional help</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
          <li>Unusual bleeding or bruising, black stools, or vomiting blood.</li>
          <li>Swelling of the face or throat, rash with breathing difficulty, or fainting.</li>
          <li>Chest pain, a very fast or irregular heartbeat, confusion, or severe muscle pain.</li>
        </ul>
        <p className="mt-2 text-sm font-semibold text-rose-700">Call your local emergency number or go to the nearest hospital immediately.</p>
        <p className="mt-1 text-[11px] text-slate-400">General list, not specific to these medicines. Not clinically reviewed.</p>
      </div>

      <p className="text-xs text-slate-500">Known limits: {KNOWN_LIMITS}</p>
      <SafetyStatement />
    </div>
  );
}

function Meta({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-white/70 px-3 py-1 text-slate-600 ring-1 ring-white">{children}</span>;
}
