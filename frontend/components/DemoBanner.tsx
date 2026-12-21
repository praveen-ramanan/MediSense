import { FlaskConical } from "lucide-react";

export function DemoBanner({ children }: { children?: React.ReactNode }) {
  return (
    <div role="note" className="no-print flex items-center justify-center gap-2 bg-amber-300 px-4 py-1.5 text-center text-xs font-bold text-amber-950">
      <FlaskConical className="h-3.5 w-3.5 shrink-0" />
      {children ?? "Demo mockup · sample data stored only in this browser · not connected to a server · not for real medical decisions"}
    </div>
  );
}
