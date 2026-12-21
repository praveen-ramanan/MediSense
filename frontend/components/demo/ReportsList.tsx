"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Lock, Search } from "lucide-react";
import { useDemo } from "@/lib/demo/store";
import { PLAN_LIMITS, activeProfile } from "@/lib/demo/actions";
import { profileReports } from "@/lib/demo/selectors";
import type { Report } from "@/lib/demo/types";
import { Card } from "@/components/ui/Card";
import { inputClass } from "@/components/ui/Field";
import { PageHeader } from "@/components/demo/PageHeader";
import { Empty } from "@/components/demo/Dashboard";
import { cn } from "@/lib/utils";
import { reportHref } from "@/lib/demo/routes";

const LEVEL: Record<Report["overall"], { label: string; cls: string; h: number }> = {
  high: { label: "High", cls: "from-rose-500 to-pink-600", h: 100 },
  moderate: { label: "Moderate", cls: "from-amber-400 to-orange-500", h: 70 },
  low: { label: "Low", cls: "from-yellow-300 to-lime-400", h: 45 },
  none: { label: "None", cls: "from-emerald-300 to-teal-400", h: 22 },
};

/** Free plan shows 30 days of history (spec). Uses the newest report as "now" so the demo is stable. */
export function visibleReports(reports: Report[], historyDays: number | null) {
  if (historyDays === null || reports.length === 0) return { visible: reports, hidden: 0 };
  const newest = Math.max(...reports.map((r) => new Date(r.createdAt).getTime()));
  const cutoff = newest - historyDays * 86_400_000;
  const visible = reports.filter((r) => new Date(r.createdAt).getTime() >= cutoff);
  return { visible, hidden: reports.length - visible.length };
}

export function ReportsList() {
  const [state] = useDemo();
  const profile = activeProfile(state);
  const [q, setQ] = useState("");
  const [level, setLevel] = useState<"all" | Report["overall"]>("all");
  const all = profileReports(state, profile.id);
  const { visible, hidden } = visibleReports(all, PLAN_LIMITS[state.plan].historyDays);
  const filtered = useMemo(() => {
    const query = q.toLowerCase().trim();
    return visible.filter(
      (r) => (level === "all" || r.overall === level) && (!query || r.medicines.some((m) => m.name.toLowerCase().includes(query) || m.generic.includes(query)))
    );
  }, [visible, q, level]);
  const trend = [...visible].reverse();

  return (
    <div className="space-y-6">
      <PageHeader kicker={profile.name} title="Reports">Every check is saved as a snapshot with the dataset version it used.</PageHeader>

      {trend.length > 0 && (
        <Card className="p-5">
          <p className="mb-3 text-sm font-bold text-slate-700">Risk over time</p>
          <div className="flex h-28 items-end gap-2">
            {trend.map((r) => (
              <Link key={r.id} href={reportHref(r.id)} title={`${new Date(r.createdAt).toLocaleDateString()}: ${LEVEL[r.overall].label}`} className="flex h-full max-w-16 flex-1 flex-col justify-end">
                <span className={cn("block rounded-t-lg bg-gradient-to-t", LEVEL[r.overall].cls)} style={{ height: `${LEVEL[r.overall].h}%` }} />
              </Link>
            ))}
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input aria-label="Search reports by medicine" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by medicine" className={cn(inputClass, "min-h-11 pl-9")} />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by risk">
          {(["all", "high", "moderate", "low", "none"] as const).map((l) => (
            <button key={l} aria-pressed={level === l} onClick={() => setLevel(l)} className={cn("min-h-10 rounded-full px-3 text-xs font-bold capitalize", level === l ? "bg-indigo-600 text-white" : "bg-white/70 text-slate-600")}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Empty>{all.length === 0 ? "No reports yet. Run a check from the Medicines page." : "No report matches."}</Empty>
      ) : (
        <ul className="space-y-2">
          {filtered.map((r) => (
            <li key={r.id}>
              <Link href={reportHref(r.id)} className="lift flex items-center gap-4 rounded-2xl border border-white/70 bg-white/60 p-4 backdrop-blur-xl">
                <span className={cn("h-12 w-2 rounded-full bg-gradient-to-b", LEVEL[r.overall].cls)} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{LEVEL[r.overall].label} risk · {r.findings.length} finding(s)</p>
                  <p className="truncate text-sm text-slate-500">{r.medicines.map((m) => m.name).join(", ")}</p>
                  <p className="text-xs text-slate-400">{new Date(r.createdAt).toLocaleString()} · {r.source === "scan" ? "scan" : "typed"} · ruleset {r.rulesetVersion}</p>
                </div>
                <ChevronRight className="h-5 w-5 text-slate-300" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {hidden > 0 && (
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <Lock className="h-5 w-5 text-indigo-500" />
          <p className="flex-1 text-sm text-slate-600">{hidden} older report(s) are hidden on the Free plan (30 days of history).</p>
          <Link href="/app/billing" className="inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white">Upgrade</Link>
        </Card>
      )}
    </div>
  );
}
