"use client";

import { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  HelpCircle,
  Info,
  Lightbulb,
  Pill,
  Printer,
  ShieldAlert,
} from "lucide-react";
import type { InteractionResult, RiskReport } from "@/lib/api";
import {
  countBySeverity,
  emptyStateMessage,
  reportToText,
  sortInteractions,
  unrecognizedMedicines,
} from "@/lib/report";
import { SeverityBadge } from "@/components/SeverityBadge";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

const RISK_BANNER: Record<
  RiskReport["overall_risk_level"],
  { gradient: string; title: string; subtitle: string; icon: React.ReactNode }
> = {
  high: {
    gradient: "from-rose-500 via-red-500 to-orange-500 text-white",
    title: "High risk",
    subtitle: "At least one serious interaction was found. Talk to a doctor or pharmacist before taking these together.",
    icon: <AlertOctagon className="h-8 w-8" />,
  },
  moderate: {
    gradient: "from-amber-400 via-orange-400 to-pink-500 text-white",
    title: "Moderate risk",
    subtitle: "Some combinations need care, monitoring or a dose change.",
    icon: <AlertTriangle className="h-8 w-8" />,
  },
  low: {
    gradient: "from-yellow-300 via-lime-300 to-emerald-300 text-slate-900",
    title: "Low risk",
    subtitle: "Only minor interactions were found. Read the advice below.",
    icon: <Info className="h-8 w-8" />,
  },
  none: {
    gradient: "from-emerald-400 via-teal-400 to-cyan-500 text-white",
    title: "No known interactions",
    subtitle: "Nothing was flagged in the MediSense database. This is not a guarantee of safety.",
    icon: <CheckCircle2 className="h-8 w-8" />,
  },
};

type Filter = "all" | InteractionResult["severity"];

export function RiskReportView({ report }: { report: RiskReport }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [copied, setCopied] = useState(false);

  const banner = RISK_BANNER[report.overall_risk_level] ?? RISK_BANNER.none;
  const counts = countBySeverity(report.interactions);
  const sorted = sortInteractions(report.interactions);
  const visible = filter === "all" ? sorted : sorted.filter((i) => i.severity === filter);
  const unknownMeds = unrecognizedMedicines(report);
  const empty = emptyStateMessage(report);

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(reportToText(report));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-6" data-testid="risk-report">
      {/* Overall risk banner */}
      <div
        className={cn(
          "relative overflow-hidden rounded-2xl bg-gradient-to-r p-6 shadow-lg",
          banner.gradient
        )}
      >
        <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/20" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/25 ring-1 ring-white/40">
              {banner.icon}
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest opacity-80">Overall risk</p>
              <p className="text-2xl font-bold" data-testid="overall-risk">
                {banner.title}
              </p>
              <p className="max-w-xl text-sm opacity-90">{banner.subtitle}</p>
            </div>
          </div>
          <div className="no-print flex gap-2">
            <Button variant="outline" onClick={copySummary} className="border-white/40 bg-white/90">
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy summary"}
            </Button>
            <Button variant="outline" onClick={() => window.print()} className="border-white/40 bg-white/90">
              <Printer className="h-4 w-4" />
              Print / PDF
            </Button>
          </div>
        </div>
      </div>

      {/* Summary tiles */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat label="Medicines" value={report.medicines.length} className="from-sky-500 to-indigo-500" />
        <MiniStat label="Major" value={counts.major} className="from-rose-500 to-red-500" />
        <MiniStat label="Moderate" value={counts.moderate} className="from-amber-400 to-orange-500" />
        <MiniStat label="Unverified pairs" value={report.unknown_pairs.length} className="from-slate-400 to-slate-500" />
      </div>

      {unknownMeds.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <p>
            <strong>
              {unknownMeds.length === 1 ? "1 medicine was" : `${unknownMeds.length} medicines were`} not recognized:
            </strong>{" "}
            {unknownMeds.map((m) => `“${m.input_name}”`).join(", ")}. Interactions involving{" "}
            {unknownMeds.length === 1 ? "it" : "them"} could not be checked, so this report may be incomplete.
          </p>
        </div>
      )}

      {/* Medicines */}
      <section>
        <SectionTitle icon={<Pill className="h-5 w-5 text-teal-500" />}>Medicines identified</SectionTitle>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {report.medicines.map((med, idx) => (
            <MedicineCard key={`${med.input_name}-${idx}`} med={med} />
          ))}
        </ul>
      </section>

      {/* Interactions */}
      {report.interactions.length > 0 && (
        <section>
          <SectionTitle
            icon={<FlaskConical className="h-5 w-5 text-pink-500" />}
            action={
              <div className="no-print flex flex-wrap gap-1.5" role="group" aria-label="Filter by severity">
                {(["all", "major", "moderate", "minor"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    aria-pressed={filter === f}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-semibold capitalize transition",
                      filter === f ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    )}
                  >
                    {f === "all" ? `All (${report.interactions.length})` : `${f} (${counts[f]})`}
                  </button>
                ))}
              </div>
            }
          >
            Detected interactions
          </SectionTitle>
          {visible.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No {filter} interactions.</p>
          ) : (
            <ul className="space-y-4">
              {visible.map((interaction, idx) => (
                <InteractionCard key={`${interaction.drug_a}-${interaction.drug_b}-${idx}`} interaction={interaction} />
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Unknown pairs */}
      {report.unknown_pairs.length > 0 && (
        <section>
          <SectionTitle icon={<HelpCircle className="h-5 w-5 text-slate-400" />}>Could not verify</SectionTitle>
          <ul className="space-y-2">
            {report.unknown_pairs.map((pair, idx) => (
              <li key={idx} className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-sm text-slate-600">
                <span className="font-semibold capitalize text-slate-800">
                  {pair.drug_a} + {pair.drug_b}
                </span>
                : {pair.reason}
              </li>
            ))}
          </ul>
        </section>
      )}

      {empty && (
        <p
          data-testid="empty-state"
          className={cn(
            "rounded-xl p-4 text-sm",
            empty.tone === "ok" && "border border-emerald-200 bg-emerald-50 text-emerald-800",
            empty.tone === "info" && "border border-sky-200 bg-sky-50 text-sky-800",
            empty.tone === "warn" && "border border-amber-200 bg-amber-50 text-amber-900"
          )}
        >
          {empty.text}
        </p>
      )}
    </div>
  );
}

function MiniStat({ label, value, className }: { label: string; value: number; className: string }) {
  return (
    <Card className="p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={cn("bg-gradient-to-r bg-clip-text text-2xl font-bold text-transparent", className)}>{value}</p>
    </Card>
  );
}

function MedicineCard({ med }: { med: RiskReport["medicines"][number] }) {
  const unknown = med.confidence === "unknown";
  const score = Math.max(0, Math.min(100, med.match_score));
  return (
    <li>
      <Card className={cn("h-full p-4", unknown && "border-amber-200 bg-amber-50/70")}>
        <div className="flex items-start justify-between gap-2">
          <p className="font-semibold capitalize text-slate-800">{unknown ? med.input_name : med.generic_name}</p>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-bold uppercase",
              med.confidence === "exact" && "bg-emerald-100 text-emerald-700",
              med.confidence === "fuzzy" && "bg-sky-100 text-sky-700",
              unknown && "bg-amber-200 text-amber-800"
            )}
          >
            {unknown ? "not recognized" : `${med.confidence} match`}
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          You entered “{med.input_name}”
          {med.matched_brand ? ` · brand ${med.matched_brand}` : ""}
        </p>
        {!unknown && (
          <div className="mt-3" aria-label={`Match score ${score.toFixed(0)}%`}>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-teal-400 to-indigo-500"
                style={{ width: `${score}%` }}
              />
            </div>
            <p className="mt-1 text-right text-[11px] font-semibold text-slate-400">{score.toFixed(0)}% match</p>
          </div>
        )}
      </Card>
    </li>
  );
}

const SEVERITY_ACCENT: Record<InteractionResult["severity"], string> = {
  major: "border-l-rose-500",
  moderate: "border-l-amber-400",
  minor: "border-l-yellow-400",
};

function InteractionCard({ interaction }: { interaction: InteractionResult }) {
  return (
    <li>
      <Card className={cn("border-l-4 p-5", SEVERITY_ACCENT[interaction.severity] ?? "border-l-slate-300")}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-lg font-bold capitalize text-slate-900">
            {interaction.drug_a} <span className="text-pink-500">+</span> {interaction.drug_b}
          </p>
          <SeverityBadge severity={interaction.severity} />
        </div>

        {interaction.recommendation && (
          <div className="mb-3 flex items-start gap-2.5 rounded-xl bg-indigo-50 p-3">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">What to do</p>
              <p className="text-sm text-slate-800" data-testid="recommendation">
                {interaction.recommendation}
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {interaction.mechanism && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Why it happens</p>
              <p className="text-sm text-slate-700" data-testid="mechanism">
                {interaction.mechanism}
              </p>
            </div>
          )}
          {interaction.explanation && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">In plain words</p>
              <p className="text-sm text-slate-700">{interaction.explanation}</p>
            </div>
          )}
        </div>
      </Card>
    </li>
  );
}
