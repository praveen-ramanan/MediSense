import Link from "next/link";
import { TrendingUp } from "lucide-react";
import type { RiskReport } from "@/lib/api";
import { Card, SectionTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

export type TrendPoint = { prescriptionId: number; createdAt: string; level: RiskReport["overall_risk_level"]; interactions: number };

const LEVEL: Record<RiskReport["overall_risk_level"], { h: number; color: string; label: string }> = {
  none: { h: 22, color: "from-emerald-300 to-teal-400", label: "None" },
  low: { h: 45, color: "from-yellow-300 to-lime-400", label: "Low" },
  moderate: { h: 70, color: "from-amber-400 to-orange-500", label: "Moderate" },
  high: { h: 100, color: "from-rose-500 to-pink-600", label: "High" },
};

export function RiskTrend({ points }: { points: TrendPoint[] }) {
  if (points.length === 0) return null;
  const highCount = points.filter((p) => p.level === "high").length;
  return (
    <Card className="p-5">
      <SectionTitle icon={<TrendingUp className="h-5 w-5 text-pink-500" />}>Risk trend</SectionTitle>
      <div className="flex h-32 items-end gap-2" role="list" aria-label="Overall risk of each check, oldest first">
        {points.map((p) => (
          <Link
            key={p.prescriptionId}
            href={`/live/reports/${p.prescriptionId}`}
            role="listitem"
            title={`${new Date(p.createdAt).toLocaleString()}: ${LEVEL[p.level].label} risk, ${p.interactions} interaction(s)`}
            className="group flex h-full flex-1 flex-col justify-end"
          >
            <span
              className={cn("block w-full rounded-t-lg bg-gradient-to-t transition group-hover:brightness-110", LEVEL[p.level].color)}
              style={{ height: `${LEVEL[p.level].h}%` }}
            />
          </Link>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] font-semibold text-slate-500">
        {(Object.keys(LEVEL) as (keyof typeof LEVEL)[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-1">
            <span className={cn("h-2.5 w-2.5 rounded-sm bg-gradient-to-t", LEVEL[k].color)} /> {LEVEL[k].label}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {points.length} {points.length === 1 ? "check" : "checks"}, {highCount} high risk. Click a bar to open its report.
      </p>
    </Card>
  );
}
