"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, CalendarClock, ChevronRight, HeartHandshake, Pill } from "lucide-react";
import { errorText, useApp } from "@/lib/app/store";
import { api } from "@/lib/api";
import { adherenceToday, ageFromDob, lateDoses, profileMeds, profileReports } from "@/lib/app/selectors";
import type { Grant } from "@/lib/app/types";
import { Button } from "@/components/ui/Button";
import { ErrorText, inputClass } from "@/components/ui/Field";
import { useToast } from "@/components/Toaster";
import { useMinuteClock } from "@/lib/useLocalStorage";
import { Avatar } from "@/components/Avatar";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/app/PageHeader";
import { cn } from "@/lib/utils";
import { SCOPE_LABELS } from "@/components/app/labels";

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
  const { state, setActiveProfile, run } = useApp();
  const clock = useMinuteClock();
  const now = clock ? new Date(clock) : null;
  const managed = state.profiles.filter((p) => p.isManaged || !p.access.isOwner);

  return (
    <div className="space-y-6">
      <PageHeader kicker="Caregiver portal" title="Caregiver dashboard">Everyone you look after, at a glance. You see the profiles you manage and the ones shared with you.</PageHeader>

      {state.invites.map((g) => <InviteCard key={g.id} invite={g} />)}

      {managed.length === 0 && (
        <Card className="p-8 text-center">
          <HeartHandshake className="mx-auto h-10 w-10 text-pink-500" />
          <p className="mt-3 font-bold">Nobody here yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
            To see someone’s medicines, ask them to invite {state.user.email} from their Profile page and to give you the code. Or{" "}
            <Link href="/app/profile#new-profile" className="font-semibold text-indigo-600">add a profile you manage yourself</Link>.
          </p>
        </Card>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {managed.map((p) => {
          const { isOwner, scopes, expiresAt } = p.access;
          const meds = profileMeds(state, p.id);
          const latest = profileReports(state, p.id)[0];
          const alerts = isOwner ? state.notifications.filter((n) => n.profileId === p.id && !n.read).length : 0;
          const late = now && (isOwner || p.missedDoseAlerts) ? lateDoses(state, p.id, now) : [];
          const adherence = now ? adherenceToday(state, p.id, now) : null;
          const expiresIn = expiresAt && now ? daysUntil(expiresAt, now) : null;
          return (
            <Card key={p.id} className="lift p-5">
              <div className="flex items-start gap-4">
                <Avatar id={p.id} name={p.name} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-extrabold">{p.name}</p>
                  <p className="text-sm text-slate-500">{[isOwner ? (p.relation ?? "Family") : `Shared by ${p.access.ownerName}`, now && p.dob ? `${ageFromDob(p.dob, now)} yrs` : null, p.conditions.join(", ") || "no conditions recorded"].filter(Boolean).join(" · ")}</p>
                </div>
                <AdherenceRing value={adherence} />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs font-bold">
                <span className="rounded-xl bg-white/70 p-2 ring-1 ring-white"><Pill className="mx-auto mb-0.5 h-4 w-4 text-teal-500" />{meds.length} medicines</span>
                <span className={cn("rounded-xl p-2", alerts + late.length ? "bg-rose-50 text-rose-700" : "bg-white/70 ring-1 ring-white")}><AlertTriangle className="mx-auto mb-0.5 h-4 w-4" />{alerts + late.length} open alerts</span>
                <span className={cn("rounded-xl p-2", latest ? RISK[latest.overall] : "bg-white/70")}>{latest ? `${latest.overall} risk` : "no report"}<span className="block font-normal">latest report</span></span>
              </div>
              {late.length > 0 && (
                <p className="mt-3 rounded-xl bg-rose-50 p-2.5 text-xs font-semibold text-rose-800">
                  Over 1 hour late today: {late.map((d) => `${d.entry.name} (${d.time})`).join(", ")}
                </p>
              )}
              <p className={cn("mt-3 flex items-center gap-1.5 text-xs font-semibold", expiresIn !== null && expiresIn <= 30 ? "text-amber-800" : "text-slate-600")}>
                <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                {isOwner
                  ? "You manage this profile"
                  : `You can: ${scopes.map((x) => SCOPE_LABELS[x].toLowerCase()).join(", ")} · ${expiresIn !== null && expiresIn <= 30 ? `ends in ${expiresIn} day(s), ask ${p.access.ownerName} for a new invite` : `until ${expiresAt}`}`}
              </p>
              <button
                onClick={() => { setActiveProfile(p.id); router.push("/app"); }}
                className="mt-4 flex min-h-11 w-full items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-sm font-bold text-white disabled:opacity-40"
              >
                Open {p.name.split(" ")[0]}’s medicines <ChevronRight className="h-4 w-4" />
              </button>
            </Card>
          );
        })}
      </div>

      {state.grants.some((g) => g.status === "active" || g.status === "pending") && (
        <Card className="p-5">
          <p className="flex items-center gap-2 font-bold"><HeartHandshake className="h-5 w-5 text-pink-500" /> People who can see your profiles</p>
          <ul className="mt-2 space-y-1 text-sm">
            {state.grants.filter((g) => g.status === "active" || g.status === "pending").map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white/70 px-3 py-2 ring-1 ring-white">
                <span className="flex-1"><strong>{g.caregiverName}</strong> · {g.profileName} · {g.status === "pending" ? "waiting for the code" : `until ${g.expiresAt}`}</span>
                <button onClick={() => run(() => api.revokeGrant(g.id))} className="min-h-10 rounded-xl px-3 text-xs font-bold text-rose-600 hover:bg-rose-50">Revoke</button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function InviteCard({ invite }: { invite: Grant }) {
  const toast = useToast();
  const { mutate, run } = useApp();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function accept(e: React.FormEvent) {
    e.preventDefault();
    try {
      await mutate(() => api.acceptInvite(invite.id, code));
      toast({ tone: "success", title: `You can now see ${invite.profileName}` });
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <Card className="border-2 border-pink-300 p-5">
      <p className="font-bold">{invite.ownerName} invites you to look after {invite.profileName}</p>
      <p className="text-sm text-slate-600">You will be able to: {invite.scopes.map((x) => SCOPE_LABELS[x].toLowerCase()).join(", ")}, until {invite.expiresAt}. Ask {invite.ownerName} for the code.</p>
      <form onSubmit={accept} className="mt-3 flex flex-wrap items-center gap-2">
        <input aria-label="Invite code" placeholder="ABCD-2345" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className={cn(inputClass, "min-h-11 w-40 font-mono text-base tracking-widest")} />
        <Button type="submit" className="min-h-11" disabled={!code.trim()}>Accept</Button>
        <Button type="button" variant="ghost" className="min-h-11" onClick={() => run(() => api.declineInvite(invite.id))}>Decline</Button>
      </form>
      {error && <div className="mt-2"><ErrorText>{error}</ErrorText></div>}
    </Card>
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
