import { ShieldAlert } from "lucide-react";
import { SAFETY_STATEMENT } from "@/lib/safety";
import { cn } from "@/lib/utils";

export function SafetyStatement({ variant = "card", className }: { variant?: "card" | "footer"; className?: string }) {
  if (variant === "footer") {
    return <p className={cn("text-xs text-slate-500", className)} data-testid="safety-statement">{SAFETY_STATEMENT}</p>;
  }
  return (
    <div className={cn("flex items-start gap-3 rounded-2xl border border-slate-200 bg-white/80 p-4 text-sm text-slate-700", className)}>
      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-indigo-500" />
      <p data-testid="safety-statement">{SAFETY_STATEMENT}</p>
    </div>
  );
}
