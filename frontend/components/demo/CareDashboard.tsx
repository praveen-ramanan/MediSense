"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, ChevronRight, HeartHandshake, Pill } from "lucide-react";
import { useDemo } from "@/lib/demo/store";
import { setActiveProfile } from "@/lib/demo/actions";
import { adherenceToday, ageFromDob, profileMeds, profileReports } from "@/lib/demo/selectors";
import { useMinuteClock } from "@/lib/useLocalStorage";
import { Avatar } from "@/components/Avatar";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/demo/PageHeader";
import { cn } from "@/lib/utils";
import { SCOPE_LABELS } from "@/components/demo/ProfilePage";

const RISK = {
  high: "bg-rose-100 text-rose-700",
  moderate: "bg-amber-100 text-amber-800",
  low: "bg-yellow-100 text-yellow-800",
  none: "bg-emerald-100 text-emerald-700",
} as const;

export function daysUntil(date: string, now: Date) {
  return Math.ceil((new Date(date).getTime() - now.getTime()) / 86_400_000);
}

export function CareDashboard() {
  const router = useRouter();
  const [state, update] = useDemo();
  const clock = useMinuteClock();
  const now = clock ? new Date(clock) : null;
  const managed = state.profiles.filter((p) => p.isManaged);
  const pendingInvites = state.grants.filter((g) => g.status === "pending");

  return (
    <div className="space-y-6">
      <PageHeader kicker="Family plan" title="Caregiver dashboard">Everyone you look after, at a glance. You only see profiles that granted you access.</PageHeader>

      <div className="grid gap-5 md:grid-cols-2">
        {managed.map((p) => {
          const grant = state.grants.find((g) => g.profileId === p.id && g.caregiverEmail === state.user.email && g.status === "active");
          const meds = profileMeds(state, p.id);
          const latest = profileReports(state, p.id)[0];
          const alerts = state.notifications.filter((n) => n.profileId === p.id && !n.read).length;
          const adherence = now ? adherenceToday(state, p.id, now) : null;
          const expiresIn = grant && now ? daysUntil(grant.expiresAt, now) : null;
          return (
            <Card key={p.id} className="lift p-5">
              <div className="flex items-start gap-4">
                <Avatar id={p.id} name={p.name} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-extrabold">{p.name}</p>
                  <p className="text-sm text-slate-500">{p.relation} · {ageFromDob(p.dob, now ?? new Date("2026-12-21"))} yrs · {p.conditions.join(", ") || "no conditions recorded"}</p>
                </div>
                <AdherenceRing value={adherence} />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs font-bold">
                <span className="rounded-xl bg-white/70 p-2 ring-1 ring-white"><Pill className="mx-auto mb-0.5 h-4 w-4 text-teal-500" />{meds.length} medicines</span>
                <span className={cn("rounded-xl p-2", alerts ? "bg-rose-50 text-rose-700" : "bg-white/70 ring-1 ring-white")}><AlertTriangle className="mx-auto mb-0.5 h-4 w-4" />{alerts} open alerts</span>
                <span className={cn("rounded-xl p-2", latest ? RISK[latest.overall] : "bg-white/70")}>{latest ? `${latest.overall} risk` : "no report"}<span className="block font-normal">latest report</span></span>
              </div>
              {grant ? (
                <p className={cn("mt-3 flex items-center gap-1.5 text-xs font-semibold", expiresIn !== null && expiresIn <= 30 ? "text-amber-700" : "text-slate-500")}>
                  <CalendarClock className="h-3.5 w-3.5" /> Access: {grant.scopes.map((x) => SCOPE_LABELS[x].toLowerCase()).join(", ")} · {expiresIn !== null && expiresIn <= 30 ? `expires in ${expiresIn} days, ask ${p.name.split(" ")[0]} to renew` : `until ${grant.expiresAt}`}
                </p>
              ) : (
                <p className="mt-3 text-xs font-semibold text-rose-600">No active grant. You cannot open this profile.</p>
              )}
              <button
                disabled={!grant}
                onClick={() => { update((s) => setActiveProfile(s, p.id)); router.push("/app"); }}
                className="mt-4 flex min-h-11 w-full items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-sm font-bold text-white disabled:opacity-40"
              >
                Open {p.name.split(" ")[0]}’s medicines <ChevronRight className="h-4 w-4" />
              </button>
            </Card>
          );
        })}
      </div>

      <Card className="p-5">
        <p className="flex items-center gap-2 font-bold"><HeartHandshake className="h-5 w-5 text-pink-500" /> Other caregivers and invites</p>
        {pendingInvites.length === 0 ? <p className="mt-2 text-sm text-slate-500">No pending invites.</p> : (
          <ul className="mt-2 space-y-1 text-sm">
            {pendingInvites.map((g) => (
              <li key={g.id} className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900">
                {g.caregiverName} ({g.caregiverEmail}) is waiting for approval ({g.scopes.map((x) => SCOPE_LABELS[x].toLowerCase()).join(", ")}) on {state.profiles.find((p) => p.id === g.profileId)?.name}’s profile.
              </li>
            ))}
          </ul>
        )}
        <Link href="/app/profile" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-indigo-600">Manage access</Link>
      </Card>
    </div>
  );
}

function AdherenceRing({ value }: { value: number | null }) {
  const pct = value ?? 0;
  const color = value === null ? "#cbd5e1" : pct >= 80 ? "#10b981" : pct >= 50 ? "#f59e0b" : "#f43f5e";
  return (
    <div className="relative h-16 w-16 shrink-0" aria-label={value === null ? "No doses due yet today" : `${pct}% of today's doses taken`}>
      <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90">
        <circle cx="18" cy="18" r="15.5" fill="none" stroke="#e2e8f0" strokeWidth="4" />
        <circle cx="18" cy="18" r="15.5" fill="none" stroke={color} strokeWidth="4" strokeDasharray={`${(pct / 100) * 97.4} 97.4`} strokeLinecap="round" />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center text-xs font-extrabold">
        {value === null ? "–" : `${pct}%`}
        <span className="text-[9px] font-semibold text-slate-400">today</span>
      </span>
    </div>
  );
}
