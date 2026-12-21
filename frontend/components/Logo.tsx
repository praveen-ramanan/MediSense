import Link from "next/link";
import { HeartPulse } from "lucide-react";

export function Logo({ href = "/", subtitle = true }: { href?: string; subtitle?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-2.5">
      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 via-indigo-500 to-pink-500 text-white shadow-lg shadow-indigo-500/30">
        <HeartPulse className="h-5 w-5" />
      </span>
      <span className="leading-tight">
        <span className="block text-lg font-extrabold tracking-tight">
          Medi<span className="bg-gradient-to-r from-indigo-500 to-pink-500 bg-clip-text text-transparent">Sense</span>
        </span>
        {subtitle && (
          <span className="hidden text-[11px] font-medium text-slate-500 sm:block">Know your medicines. Reduce your risks.</span>
        )}
      </span>
    </Link>
  );
}
