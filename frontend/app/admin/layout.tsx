import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Logo } from "@/components/Logo";
import { DemoBanner } from "@/components/DemoBanner";

export const metadata = { title: "Admin console · MediSense" };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <DemoBanner />
      <header className="sticky top-0 z-30 border-b border-white/70 bg-white/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <Logo href="/admin" subtitle={false} />
          <span className="rounded-full bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">Admin console</span>
          <span className="ml-auto hidden items-center gap-1.5 text-xs font-semibold text-slate-600 sm:flex">
            <ShieldAlert className="h-4 w-4 text-amber-500" /> In production: separate login, MFA required, IP allow-list
          </span>
          <Link href="/app" className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-indigo-600 hover:bg-indigo-50">Back to app</Link>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
