"use client";

import { useState } from "react";
import { AlarmClock, Check, CircleAlert, Plus, Trash2, Utensils } from "lucide-react";
import {
  type DoseEntry,
  FREQUENCIES,
  dailySlots,
  dayKey,
  formatCountdown,
  isValidTime,
  missedDoses,
  nextDose,
} from "@/lib/schedule";
import { useLocalStorage, useMinuteClock } from "@/lib/useLocalStorage";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ErrorText, Label, inputClass } from "@/components/ui/Field";
import { useToast } from "@/components/Toaster";
import { cn } from "@/lib/utils";

const NO_ENTRIES: DoseEntry[] = [];
const NO_TAKEN: string[] = [];

const DOT_COLORS = ["bg-teal-500", "bg-indigo-500", "bg-pink-500", "bg-amber-500", "bg-violet-500", "bg-sky-500"];

export function DoseSchedule({
  patientId,
  suggestions,
  flagged,
}: {
  patientId: number;
  /** Medicine names from the latest report, offered as one-tap adds. */
  suggestions: string[];
  /** lower-case medicine name -> worst interaction severity in the latest report */
  flagged: Record<string, string>;
}) {
  const toast = useToast();
  const clock = useMinuteClock();
  const now = clock ? new Date(clock) : null;
  const [entries, setEntries] = useLocalStorage<DoseEntry[]>(`medisense:doses:${patientId}`, NO_ENTRIES);
  const takenKey = `medisense:taken:${patientId}:${now ? dayKey(now) : "server"}`;
  const [takenList, setTakenList] = useLocalStorage<string[]>(takenKey, NO_TAKEN);
  const taken = new Set(takenList);

  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [freq, setFreq] = useState(1);
  const [customTimes, setCustomTimes] = useState<string[]>(FREQUENCIES[1].times);
  const [withFood, setWithFood] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const slots = dailySlots(entries);
  const next = now ? nextDose(entries, now, taken) : null;
  const missed = now ? missedDoses(entries, now, taken) : [];
  const nowPct = now ? ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100 : null;
  const colorOf = (id: string) => DOT_COLORS[Math.max(0, entries.findIndex((e) => e.id === id)) % DOT_COLORS.length];

  function save(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setError("Enter the medicine name.");
    const times = [...new Set(customTimes)].filter(Boolean);
    if (times.length === 0 || !times.every(isValidTime)) return setError("Each time must be a valid time of day.");
    if (entries.some((x) => x.name.toLowerCase() === n.toLowerCase()))
      return setError(`${n} is already on the schedule. Remove it first to change its times.`);
    setEntries([...entries, { id: `${Date.now()}`, name: n, times: times.sort(), withFood }]);
    toast({ tone: "success", title: `${n} added to the schedule`, body: times.join(" · ") });
    setName("");
    setError(null);
    setAdding(false);
  }

  function toggleTaken(key: string) {
    setTakenList(taken.has(key) ? takenList.filter((k) => k !== key) : [...takenList, key]);
  }

  const missingSuggestions = suggestions.filter(
    (s) => !entries.some((e) => e.name.toLowerCase() === s.toLowerCase())
  );

  return (
    <Card className="p-5">
      <SectionTitle
        icon={<AlarmClock className="h-5 w-5 text-amber-500" />}
        action={
          !adding && (
            <Button variant="secondary" onClick={() => setAdding(true)} className="px-3 py-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" /> Add dose
            </Button>
          )
        }
      >
        Dose schedule
      </SectionTitle>

      {/* Next dose countdown */}
      <div className="hero-mesh relative mb-4 overflow-hidden rounded-2xl p-4 text-white">
        {next ? (
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-white/75">
                Next dose {next.tomorrow ? "· tomorrow" : ""}
              </p>
              <p className="text-lg font-bold">
                {next.slot.entry.name} at {next.slot.time}
              </p>
            </div>
            <div className="glass-dark rounded-xl px-3 py-2 text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-white/75">Due in</p>
              <p className="text-xl font-extrabold" data-testid="countdown">
                {formatCountdown(next.inMinutes)}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-white/90">
            {now ? "No doses scheduled yet. Add one to get a countdown to the next dose." : "Loading schedule…"}
          </p>
        )}
      </div>

      {missed.length > 0 && (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-rose-50 p-2.5 text-xs text-rose-700 ring-1 ring-rose-200">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          Not ticked yet today: {missed.map((s) => `${s.entry.name} (${s.time})`).join(", ")}.
        </p>
      )}

      {/* 24h timeline */}
      {slots.length > 0 && (
        <div className="mb-4">
          <div className="relative h-10 rounded-xl bg-gradient-to-r from-indigo-100 via-amber-100 to-indigo-100">
            {slots.map((s) => (
              <span
                key={s.key}
                title={`${s.entry.name} ${s.time}`}
                className={cn(
                  "absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white",
                  colorOf(s.entry.id),
                  taken.has(s.key) && "opacity-40"
                )}
                style={{ left: `${(s.minutes / 1440) * 100}%` }}
              />
            ))}
            {nowPct != null && (
              <span className="absolute inset-y-0 w-0.5 bg-rose-500" style={{ left: `${nowPct}%` }}>
                <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-rose-500" />
              </span>
            )}
          </div>
          <div className="mt-1 flex justify-between text-[10px] font-semibold text-slate-400">
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>24:00</span>
          </div>
        </div>
      )}

      {adding && (
        <form onSubmit={save} className="mb-4 space-y-3 rounded-2xl bg-white/70 p-3 ring-1 ring-indigo-100">
          <div>
            <Label htmlFor="dose-name">Medicine</Label>
            <input id="dose-name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="e.g. Warfarin" />
          </div>
          <div>
            <Label>How often</Label>
            <div className="flex flex-wrap gap-1.5">
              {FREQUENCIES.map((f, i) => (
                <button
                  key={f.label}
                  type="button"
                  aria-pressed={freq === i}
                  onClick={() => {
                    setFreq(i);
                    setCustomTimes(f.times);
                  }}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold",
                    freq === i ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {customTimes.map((t, i) => (
              <input
                key={i}
                type="time"
                aria-label={`Dose time ${i + 1}`}
                value={t}
                onChange={(e) => setCustomTimes(customTimes.map((x, j) => (j === i ? e.target.value : x)))}
                className={cn(inputClass, "w-32")}
              />
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={withFood} onChange={(e) => setWithFood(e.target.checked)} className="h-4 w-4 accent-indigo-600" />
            Take with food
          </label>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <Button type="submit" className="px-3 py-1.5 text-xs">Save</Button>
            <Button type="button" variant="ghost" onClick={() => { setAdding(false); setError(null); }} className="px-3 py-1.5 text-xs">
              Cancel
            </Button>
          </div>
        </form>
      )}

      {missingSuggestions.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-500">From the latest check:</span>
          {missingSuggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setName(s);
                setAdding(true);
              }}
              className="rounded-full bg-teal-50 px-2.5 py-1 font-semibold capitalize text-teal-700 ring-1 ring-teal-200 hover:bg-teal-100"
            >
              + {s}
            </button>
          ))}
        </div>
      )}

      {slots.length > 0 && (
        <ul className="space-y-1.5">
          {slots.map((s) => {
            const done = taken.has(s.key);
            const sev = flagged[s.entry.name.toLowerCase()];
            return (
              <li key={s.key} className="flex items-center gap-3 rounded-xl bg-white/60 p-2 ring-1 ring-white/80">
                <button
                  type="button"
                  aria-label={`${done ? "Untick" : "Tick"} ${s.entry.name} at ${s.time}`}
                  aria-pressed={done}
                  onClick={() => toggleTaken(s.key)}
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-lg ring-1 transition",
                    done ? "bg-emerald-500 text-white ring-emerald-500" : "bg-white text-transparent ring-slate-300 hover:text-slate-300"
                  )}
                >
                  <Check className="h-4 w-4" />
                </button>
                <span className={cn("h-2.5 w-2.5 rounded-full", colorOf(s.entry.id))} />
                <span className="w-12 font-mono text-sm font-semibold text-slate-700">{s.time}</span>
                <span className={cn("flex-1 text-sm font-medium capitalize", done && "text-slate-400 line-through")}>
                  {s.entry.name}
                </span>
                {s.entry.withFood && <Utensils className="h-3.5 w-3.5 text-amber-500" aria-label="With food" />}
                {sev && (
                  <span title={`${sev} interaction in the latest report`} className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase", sev === "major" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700")}>
                    {sev}
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${s.entry.name}`}
                  onClick={() => setEntries(entries.filter((e) => e.id !== s.entry.id))}
                  className="rounded-lg p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-[11px] text-slate-400">
        Saved in this browser only. Spacing doses apart does not remove an interaction: follow the report’s advice.
      </p>
    </Card>
  );
}
