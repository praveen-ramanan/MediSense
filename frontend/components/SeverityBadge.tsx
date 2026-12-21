import { cn } from "@/lib/utils";

const SEVERITY_STYLES: Record<string, string> = {
  contraindicated: "bg-fuchsia-100 text-fuchsia-800 ring-fuchsia-400",
  high: "bg-rose-100 text-rose-700 ring-rose-300",
  major: "bg-rose-100 text-rose-700 ring-rose-300",
  moderate: "bg-amber-100 text-amber-800 ring-amber-300",
  low: "bg-yellow-100 text-yellow-800 ring-yellow-300",
  minor: "bg-yellow-100 text-yellow-800 ring-yellow-300",
  none: "bg-emerald-100 text-emerald-700 ring-emerald-300",
};

const SEVERITY_DOT: Record<string, string> = {
  contraindicated: "bg-fuchsia-600",
  high: "bg-rose-500",
  major: "bg-rose-500",
  moderate: "bg-amber-500",
  low: "bg-yellow-500",
  minor: "bg-yellow-500",
  none: "bg-emerald-500",
};

export function SeverityBadge({ severity, className }: { severity: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide ring-1",
        SEVERITY_STYLES[severity] ?? "bg-slate-100 text-slate-700 ring-slate-300",
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", SEVERITY_DOT[severity] ?? "bg-slate-500")} />
      {severity}
    </span>
  );
}
