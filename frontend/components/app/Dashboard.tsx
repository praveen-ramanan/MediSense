"use client";

import Link from "next/link";
import { AlarmClock, AlertTriangle, Check, ChevronRight, FileText, MessageCircleQuestion, Pill, Plus, ScanLine, Stethoscope } from "lucide-react";
import { useApp } from "@/lib/app/store";
import { api } from "@/lib/api";
import { doseEntries, profileMeds, profileReports, takenSet } from "@/lib/app/selectors";
import { dailySlots, dayKey, formatCountdown, missedDoses, nextDose } from "@/lib/schedule";
import { useMinuteClock } from "@/lib/useLocalStorage";
import { Card, SectionTitle } from "@/components/ui/Card";
import { SeverityBadge } from "@/components/SeverityBadge";
import { cn } from "@/lib/utils";

const RISK_LABEL = { high: "High risk", moderate: "Moderate risk", low: "Low risk", none: "No known interactions" } as const;

export function Dashboard() {
  const { state, profile, can, run } = useApp();
  const clock = useMinuteClock();
  const now = clock ? new Date(clock) : null;
  const meds = profileMeds(state, profile.id);
  const entries = doseEntries(state, profile.id);
  const day = now ? dayKey(now) : "";
  const taken = takenSet(state, profile.id, day);
  const slots = dailySlots(entries);
  const next = now ? nextDose(entries, now, taken) : null;
  const missed = now ? missedDoses(entries, now, taken) : [];
  const latest = profileReports(state, profile.id)[0];
  const unknownMeds = meds.filter((m) => m.confidence === "unknown");
  const alerts = state.notifications.filter((n) => n.profileId === profile.id && !n.read);
  const greeting = now ? (now.getHours() < 12 ? "Good morning" : now.getHours() < 17 ? "Good afternoon" : "Good evening") : "Hello";

  return (
    <div className="space-y-6">
      <section className="hero-mesh relative overflow-hidden rounded-[2rem] p-6 text-white shadow-2xl shadow-indigo-500/30 sm:p-8">
        <div className="blob right-[-3rem] top-[-3rem] h-48 w-48 bg-pink-400" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm font-semibold text-white/80">{greeting}, {state.user.name.split(" ")[0]}</p>
            <h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">
              {profile.isManaged || !profile.access.isOwner ? `${profile.name}’s medicines` : "Your medicines today"}
            </h1>
            <p className="mt-1 text-white/80">{meds.length} current medicines · {slots.length} doses scheduled today</p>
          </div>
          <div className="glass-dark rounded-2xl px-5 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/70">Next dose</p>
            {next ? (
              <>
                <p className="text-2xl font-extrabold">{formatCountdown(next.inMinutes)}</p>
                <p className="text-sm text-white/85">{next.slot.entry.name} at {next.slot.time}{next.tomorrow ? " tomorrow" : ""}</p>
              </>
            ) : (
              <p className="text-sm">{now ? "No doses scheduled" : "…"}</p>
            )}
          </div>
        </div>
      </section>

      {/* Quick actions */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <QuickAction href="/app/medications#add" icon={<Plus className="h-5 w-5" />} color="from-teal-400 to-emerald-500" label="Add medicine" />
        <QuickAction href="/app/prescriptions/new" icon={<ScanLine className="h-5 w-5" />} color="from-pink-500 to-violet-600" label="Scan prescription" />
        <QuickAction href="/app/medications#check" icon={<Stethoscope className="h-5 w-5" />} color="from-sky-500 to-indigo-500" label="Check interactions" />
        <QuickAction href="/app/reminders" icon={<AlarmClock className="h-5 w-5" />} color="from-amber-400 to-orange-500" label="Set a reminder" />
        <div className="col-span-2 md:col-span-1">
          <QuickAction href="/app/assistant" icon={<MessageCircleQuestion className="h-5 w-5" />} color="from-fuchsia-500 to-pink-500" label="Ask a question" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <SectionTitle icon={<Pill className="h-5 w-5 text-teal-500" />} action={<Link href="/app/reminders" className="text-sm font-semibold text-indigo-600">Reminders</Link>}>
            Today’s medicines
          </SectionTitle>
          {slots.length === 0 ? (
            <Empty>No dose times set yet. <Link href="/app/medications" className="font-semibold text-indigo-600">Add times to a medicine</Link>.</Empty>
          ) : (
            <ul className="space-y-2">
              {slots.map((s) => {
                const done = taken.has(s.key);
                const isMissed = missed.some((m) => m.key === s.key);
                return (
                  <li key={s.key} className={cn("flex items-center gap-3 rounded-2xl p-2.5 ring-1", done ? "bg-emerald-50/70 ring-emerald-100" : isMissed ? "bg-rose-50/70 ring-rose-100" : "bg-white/60 ring-white")}>
                    <button
                      type="button"
                      aria-label={`${done ? "Untick" : "Mark taken"}: ${s.entry.name} at ${s.time}`}
                      aria-pressed={done}
                      onClick={() => run(() => api.setDose(profile.id, { medicationId: s.entry.id, day, time: s.time, taken: !done }))}
                      disabled={!now || !can("reminders")}
                      className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1", done ? "bg-emerald-500 text-white ring-emerald-500" : "bg-white text-slate-300 ring-slate-300")}
                    >
                      <Check className="h-5 w-5" />
                    </button>
                    <span className="w-14 font-mono text-sm font-bold">{s.time}</span>
                    <span className={cn("flex-1 text-sm font-semibold", done && "text-slate-400 line-through")}>{s.entry.name}</span>
                    {s.entry.withFood && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">with food</span>}
                    {isMissed && !done && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">missed</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <SectionTitle icon={<FileText className="h-5 w-5 text-pink-500" />} action={<Link href="/app/reports" className="text-sm font-semibold text-indigo-600">All reports</Link>}>
              Latest report
            </SectionTitle>
            {latest ? (
              <Link href={`/app/reports/${latest.id}`} className="lift block rounded-2xl bg-white/70 p-4 ring-1 ring-white">
                <div className="flex items-center justify-between">
                  <p className="font-bold">{RISK_LABEL[latest.overall]}</p>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </div>
                <p className="text-xs text-slate-500">{new Date(latest.createdAt).toLocaleDateString()} · {latest.medicines.length} medicines</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {latest.findings.slice(0, 3).map((f) => (
                    <span key={f.drugA + f.drugB} className="inline-flex items-center gap-1 text-xs capitalize">
                      <SeverityBadge severity={f.severity} /> {f.drugA} + {f.drugB}
                    </span>
                  ))}
                </div>
              </Link>
            ) : (
              <Empty>No report yet. Add two or more medicines and run a check.</Empty>
            )}
          </Card>

          <Card className="p-5">
            <SectionTitle icon={<AlertTriangle className="h-5 w-5 text-amber-500" />}>Needs attention</SectionTitle>
            {alerts.length + missed.length + unknownMeds.length === 0 ? (
              <Empty>All clear for now.</Empty>
            ) : (
              <ul className="space-y-2 text-sm">
                {alerts.map((n) => (
                  <li key={n.id} className={cn("rounded-xl p-3", n.tone === "danger" ? "bg-rose-50 text-rose-900" : "bg-amber-50 text-amber-900")}>
                    <p className="font-semibold">{n.title}</p>
                    <p className="text-xs opacity-80">{n.body}</p>
                  </li>
                ))}
                {missed.length > 0 && (
                  <li className="rounded-xl bg-rose-50 p-3 text-rose-900">
                    <p className="font-semibold">{missed.length} dose(s) not ticked today</p>
                    <p className="text-xs opacity-80">{missed.map((m) => `${m.entry.name} ${m.time}`).join(", ")}</p>
                  </li>
                )}
                {unknownMeds.map((m) => (
                  <li key={m.id} className="rounded-xl bg-amber-50 p-3 text-amber-900">
                    <p className="font-semibold">“{m.rawName}” was not recognised</p>
                    <p className="text-xs opacity-80">It is left out of interaction checks. Fix the name on the Medicines page.</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function QuickAction({ href, icon, color, label }: { href: string; icon: React.ReactNode; color: string; label: string }) {
  return (
    <Link href={href} className="lift flex min-h-16 items-center gap-3 rounded-2xl border border-white/70 bg-white/60 p-3 backdrop-blur-xl">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow ${color}`}>{icon}</span>
      <span className="text-sm font-bold text-slate-800">{label}</span>
    </Link>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border-2 border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">{children}</p>;
}
