import Link from "next/link";
import { Camera, ChevronRight, History, Keyboard } from "lucide-react";
import type { Prescription } from "@/lib/api";
import { Card, SectionTitle } from "@/components/ui/Card";

export function HistoryTimeline({ prescriptions }: { prescriptions: Prescription[] }) {
  const sorted = [...prescriptions].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  return (
    <Card className="p-5">
      <SectionTitle icon={<History className="h-5 w-5 text-violet-500" />}>Check history</SectionTitle>
      {sorted.length === 0 ? (
        <p className="text-sm text-slate-500">No checks yet. Your first report will appear here.</p>
      ) : (
        <ol className="relative space-y-3 border-l-2 border-violet-100 pl-5">
          {sorted.map((p) => (
            <li key={p.id} className="relative">
              <span
                className={`absolute -left-[31px] top-2 flex h-5 w-5 items-center justify-center rounded-full text-white ring-4 ring-white ${
                  p.source === "ocr" ? "bg-pink-500" : "bg-teal-500"
                }`}
              >
                {p.source === "ocr" ? <Camera className="h-3 w-3" /> : <Keyboard className="h-3 w-3" />}
              </span>
              <Link
                href={`/live/reports/${p.id}`}
                className="group flex items-center justify-between rounded-xl p-2 transition hover:bg-violet-50"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    {p.source === "ocr" ? "Scanned prescription" : "Typed medicines"}
                  </p>
                  <p className="text-xs text-slate-500">{new Date(p.created_at).toLocaleString()}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-violet-500" />
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
