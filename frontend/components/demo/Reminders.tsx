"use client";

import { useState } from "react";
import { BellRing, Clock, HeartHandshake, Mail, Smartphone, Utensils } from "lucide-react";
import { useDemo } from "@/lib/demo/store";
import { activeProfile, updateMedicationTimes, updateReminderSettings } from "@/lib/demo/actions";
import { doseEntries, profileMeds, takenSet } from "@/lib/demo/selectors";
import { dailySlots, dayKey, formatCountdown, isValidTime, missedDoses, nextDose } from "@/lib/schedule";
import { useMinuteClock } from "@/lib/useLocalStorage";
import { Card, SectionTitle } from "@/components/ui/Card";
import { inputClass } from "@/components/ui/Field";
import { PageHeader } from "@/components/demo/PageHeader";
import { Empty } from "@/components/demo/Dashboard";
import { useToast } from "@/components/Toaster";
import { cn } from "@/lib/utils";

export function Reminders() {
  const toast = useToast();
  const [state, update] = useDemo();
  const clock = useMinuteClock();
  const now = clock ? new Date(clock) : null;
  const profile = activeProfile(state);
  const meds = profileMeds(state, profile.id);
  const entries = doseEntries(state, profile.id);
  const taken = now ? takenSet(state, profile.id, dayKey(now)) : new Set<string>();
  const slots = dailySlots(entries);
  const next = now ? nextDose(entries, now, taken) : null;
  const missed = now ? missedDoses(entries, now, taken) : [];
  const nowPct = now ? ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100 : null;
  const settings = state.reminderSettings;
  const [editing, setEditing] = useState<Record<string, string>>({});

  function saveTimes(id: string, withFood: boolean) {
    const times = (editing[id] ?? "").split(",").map((t) => t.trim()).filter(Boolean);
    if (!times.every(isValidTime)) {
      toast({ tone: "error", title: "Use 24-hour times like 08:00, 20:30" });
      return;
    }
    update((s) => updateMedicationTimes(s, id, times, withFood, new Date().toISOString()));
    setEditing((all) => {
      const rest = { ...all };
      delete rest[id];
      return rest;
    });
    toast({ tone: "success", title: "Schedule saved" });
  }

  return (
    <div className="space-y-6">
      <PageHeader kicker={profile.name} title="Reminders">Dose times, how you are reminded, and what happens when a dose is missed.</PageHeader>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-bold">Today</p>
          {next && <p className="rounded-full bg-indigo-100 px-3 py-1 text-sm font-bold text-indigo-700">Next: {next.slot.entry.name} in {formatCountdown(next.inMinutes)}</p>}
        </div>
        {slots.length === 0 ? (
          <Empty>No dose times yet. Add times to a medicine below.</Empty>
        ) : (
          <>
            <div className="relative mt-4 h-12 rounded-2xl bg-gradient-to-r from-indigo-100 via-amber-100 to-indigo-100">
              {slots.map((s) => (
                <span key={s.key} title={`${s.entry.name} ${s.time}`} className={cn("absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white", taken.has(s.key) ? "bg-emerald-500" : missed.some((m) => m.key === s.key) ? "bg-rose-500" : "bg-indigo-500")} style={{ left: `${(s.minutes / 1440) * 100}%` }} />
              ))}
              {nowPct != null && <span className="absolute inset-y-0 w-0.5 bg-rose-500" style={{ left: `${nowPct}%` }} />}
            </div>
            <div className="mt-1 flex justify-between text-[10px] font-semibold text-slate-400"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
            <div className="mt-3 flex gap-4 text-xs font-semibold text-slate-500">
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> taken</span>
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> missed</span>
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-indigo-500" /> upcoming</span>
            </div>
          </>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-5">
          <SectionTitle icon={<Clock className="h-5 w-5 text-indigo-500" />}>Schedules</SectionTitle>
          {meds.length === 0 ? <Empty>No current medicines.</Empty> : (
            <ul className="space-y-2">
              {meds.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/70 p-3 ring-1 ring-white">
                  <div className="min-w-40 flex-1">
                    <p className="font-bold">{m.rawName} <span className="font-normal text-slate-500">{m.strength}</span></p>
                    {m.withFood && <p className="flex items-center gap-1 text-xs text-amber-700"><Utensils className="h-3 w-3" /> with food</p>}
                  </div>
                  {editing[m.id] !== undefined ? (
                    <>
                      <input aria-label={`Times for ${m.rawName}`} className={cn(inputClass, "min-h-11 w-44")} value={editing[m.id]} onChange={(e) => setEditing({ ...editing, [m.id]: e.target.value })} placeholder="08:00, 20:00" />
                      <button onClick={() => saveTimes(m.id, m.withFood)} className="min-h-11 rounded-xl bg-indigo-600 px-3 text-sm font-bold text-white">Save</button>
                    </>
                  ) : (
                    <>
                      <span className="font-mono text-sm font-semibold">{m.times.length ? m.times.join(" · ") : "no times"}</span>
                      <button onClick={() => setEditing({ ...editing, [m.id]: m.times.join(", ") })} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-indigo-600 hover:bg-indigo-50">Edit</button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <SectionTitle icon={<BellRing className="h-5 w-5 text-amber-500" />}>How to remind</SectionTitle>
            <Toggle icon={<Smartphone className="h-4 w-4" />} label="Push notification" checked={settings.push} onChange={(v) => update((s) => updateReminderSettings(s, { push: v }, new Date().toISOString()))} />
            <Toggle icon={<Mail className="h-4 w-4" />} label="Email" checked={settings.email} onChange={(v) => update((s) => updateReminderSettings(s, { email: v }, new Date().toISOString()))} />
            <label className="mt-2 flex min-h-11 items-center justify-between gap-2 text-sm font-semibold">
              Snooze for
              <select className={cn(inputClass, "min-h-11 w-32")} value={settings.snoozeMinutes} onChange={(e) => update((s) => updateReminderSettings(s, { snoozeMinutes: Number(e.target.value) }, new Date().toISOString()))}>
                {[5, 10, 15, 30].map((m) => <option key={m} value={m}>{m} minutes</option>)}
              </select>
            </label>
            <p className="mt-1 text-xs text-slate-500">SMS comes later (needs DLT registration in India).</p>
          </Card>
          <Card className="p-5">
            <SectionTitle icon={<HeartHandshake className="h-5 w-5 text-pink-500" />}>Caregiver alerts</SectionTitle>
            <Toggle label="Alert my caregivers when a dose is missed for 1 hour" checked={settings.caregiverMissedDoseAlert} onChange={(v) => update((s) => updateReminderSettings(s, { caregiverMissedDoseAlert: v }, new Date().toISOString()))} />
          </Card>
          <Card className="p-5">
            <SectionTitle>Missed-dose log</SectionTitle>
            {missed.length === 0 ? <Empty>No missed doses today.</Empty> : (
              <ul className="space-y-1 text-sm">
                {missed.map((m) => <li key={m.key} className="rounded-xl bg-rose-50 px-3 py-2 text-rose-800">Today {m.time} · {m.entry.name}</li>)}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export function Toggle({ label, checked, onChange, icon }: { label: string; checked: boolean; onChange: (v: boolean) => void; icon?: React.ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-semibold">
      <span className="flex items-center gap-2">{icon}{label}</span>
      <span className="relative inline-flex">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-7 w-12 rounded-full bg-slate-300 transition peer-checked:bg-indigo-600" />
        <span className="absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
      </span>
    </label>
  );
}
