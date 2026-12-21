import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SafetyStatement } from "@/components/SafetyStatement";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-white/50 bg-white/40 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Logo />
          <nav className="flex items-center gap-1 text-sm font-semibold text-slate-600">
            <Link href="/#how" className="hidden rounded-xl px-3 py-2 hover:bg-white/70 md:inline-flex">How it works</Link>
            <Link href="/#pricing" className="hidden rounded-xl px-3 py-2 hover:bg-white/70 md:inline-flex">Pricing</Link>
            <Link href="/#safety" className="hidden rounded-xl px-3 py-2 hover:bg-white/70 md:inline-flex">Safety</Link>
            <Link href="/login" className="inline-flex min-h-11 items-center rounded-xl px-3 hover:bg-white/70">Log in</Link>
            <Link href="/register" className="inline-flex min-h-11 items-center rounded-xl bg-gradient-to-r from-teal-500 to-indigo-600 px-4 text-white shadow-md">
              Get started
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <footer className="border-t border-white/50 bg-white/40 backdrop-blur-xl">
        <div className="mx-auto grid max-w-6xl gap-4 px-4 py-6 md:grid-cols-[2fr_1fr]">
          <SafetyStatement variant="footer" />
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-500 md:justify-end">
            <Link href="/#safety">Safety and disclaimer</Link>
            <Link href="/app/profile#privacy">Privacy</Link>
            <Link href="/admin">Admin (demo)</Link>
            {/* The live version needs the FastAPI backend, so the static GitHub Pages build leaves it out. */}
            {process.env.NEXT_PUBLIC_STATIC_EXPORT !== "1" && <Link href="/live">Live API version</Link>}
          </div>
        </div>
      </footer>
    </>
  );
}
