"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Check, Pill, Plus, Stethoscope, Trash2 } from "lucide-react";
import { useApp, errorText } from "@/lib/app/store";
import { api } from "@/lib/api";
import { useMedicineMatch } from "@/lib/app/useMedicineMatch";
import { drugName } from "@/lib/app/drugName";
import { profileMeds, sharedIngredients, unconfirmed } from "@/lib/app/selectors";
import { FREQUENCIES } from "@/lib/schedule";
import type { Medication } from "@/lib/app/types";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ErrorText, Label, inputClass } from "@/components/ui/Field";
import { MedicineAutocomplete } from "@/components/app/MedicineAutocomplete";
import { PageHeader } from "@/components/app/PageHeader";
import { Empty } from "@/components/app/Dashboard";
import { useToast } from "@/components/Toaster";
import { cn } from "@/lib/utils";

export function ConfidenceBadge({ med }: { med: Pick<Medication, "confidence" | "userConfirmed" | "matchScore"> }) {
  if (med.confidence === "exact") return <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">exact match</span>;
  if (med.confidence === "fuzzy")
    return med.userConfirmed
      ? <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-700">confirmed by you</span>
      : <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">please verify · {med.matchScore}%</span>;
  return <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">not recognised</span>;
}

export function Medications() {
  const router = useRouter();
  const toast = useToast();
  const { state, profile, can, mutate, run } = useApp();
  const canEdit = can("edit_medicines");
  const [tab, setTab] = useState<"current" | "past">("current");
  const current = profileMeds(state, profile.id, "current");
  const past = profileMeds(state, profile.id, "past");
  const pending = unconfirmed(current);
  const doubled = sharedIngredients(current);

  const [name, setName] = useState("");
  const [strength, setStrength] = useState("");
  const [form, setForm] = useState("tablet");
  const [freq, setFreq] = useState(0);
  const [withFood, setWithFood] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const preview = useMedicineMatch(name);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Enter a medicine name.");
    setBusy(true);
    setError(null);
    try {
      const added = await mutate(() => api.addMedication(profile.id, { rawName: name.trim(), strength, form, times: FREQUENCIES[freq].times, withFood }));
      toast({
        tone: added.confidence === "exact" ? "success" : "info",
        title: `${name.trim()} added`,
        body: added.confidence === "fuzzy" ? "Please confirm the match in the list." : added.confidence === "unknown" ? "We don’t know this medicine, so it can’t be checked." : undefined,
      });
      setName("");
      setStrength("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(m: Medication) {
    // Removing also deletes its dose history, so ask first. "Move to past" keeps it.
    if (removing !== m.id) return setRemoving(m.id);
    setRemoving(null);
    if (await run(() => api.deleteMedication(m.id))) toast({ tone: "info", title: `${m.rawName} removed` });
  }

  async function check() {
    if (current.length < 2) return toast({ tone: "info", title: "Add at least two medicines to check interactions." });
    if (pending.length) return toast({ tone: "error", title: "Confirm the amber medicines first", body: "A guess never goes into the interaction check." });
    setBusy(true);
    try {
      const { id } = await mutate(() => api.runCheck(profile.id));
      router.push(`/app/reports/${id}`);
    } catch (err) {
      toast({ tone: "error", title: errorText(err) });
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader kicker={profile.name} title="Medicines" action={canEdit &&
        <Button id="check" onClick={check} disabled={busy} className="min-h-11 px-5"><Stethoscope className="h-4 w-4" /> Check interactions ({current.length})</Button>
      }>
        Keep the list current. Only medicines you have confirmed go into the interaction check.
      </PageHeader>

      {pending.length > 0 && (
        <p className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {pending.length} medicine(s) need your confirmation before you can run a check.
        </p>
      )}

      {doubled.length > 0 && (
        <div role="status" data-testid="duplicate-warning" className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
          <p className="font-bold">Possible double dose</p>
          <ul className="list-disc pl-5">
            {doubled.map((d) => <li key={d.ingredient}>{d.medicines.join(" and ")} contain the same ingredient: <strong>{drugName(d.ingredient)}</strong>.</li>)}
          </ul>
          <p className="mt-1">Ask your doctor or pharmacist whether you should take both.</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-5">
          <div className="mb-4 inline-flex rounded-xl bg-slate-100 p-1 text-sm font-semibold" role="tablist">
            {(["current", "past"] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("min-h-10 rounded-lg px-4 capitalize", tab === t ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500")}>
                {t} ({t === "current" ? current.length : past.length})
              </button>
            ))}
          </div>
          {(tab === "current" ? current : past).length === 0 ? (
            <Empty>{tab === "current" ? "No current medicines. Add one with the form." : "No past medicines."}</Empty>
          ) : (
            <ul className="space-y-2">
              {(tab === "current" ? current : past).map((m) => (
                <li key={m.id} className="rounded-2xl bg-white/70 p-3 ring-1 ring-white">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-indigo-500 text-white"><Pill className="h-5 w-5" /></span>
                    <div className="min-w-40 flex-1">
                      <p className="font-bold">{m.rawName} {m.strength && <span className="font-normal text-slate-500">{m.strength}</span>}</p>
                      <p className="text-xs capitalize text-slate-500">
                        {m.confidence === "unknown" ? "Generic unknown" : drugName(m.generic)} · {m.form}
                        {m.times.length > 0 && ` · ${m.times.join(", ")}`}
                        {m.withFood && " · with food"}
                      </p>
                    </div>
                    <ConfidenceBadge med={m} />
                    {canEdit && <div className="flex gap-1">
                      {m.confidence === "fuzzy" && !m.userConfirmed && (
                        <Button variant="secondary" className="min-h-10 px-3 text-xs" onClick={() => run(() => api.confirmMedication(m.id, m.generic))}>
                          <Check className="h-3.5 w-3.5" /> It’s {m.brand ? `${m.brand} (${m.generic})` : m.generic}
                        </Button>
                      )}
                      <IconBtn label={m.status === "current" ? `Move ${m.rawName} to past` : `Move ${m.rawName} to current`} onClick={() => run(() => api.updateMedication(m.id, { status: m.status === "current" ? "past" : "current" }))}>
                        {m.status === "current" ? <Archive className="h-4 w-4" /> : <ArchiveRestore className="h-4 w-4" />}
                      </IconBtn>
                      {removing === m.id ? (
                        <button onClick={() => remove(m)} onBlur={() => setRemoving(null)} autoFocus className="min-h-10 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white">Remove with its dose history?</button>
                      ) : (
                        <IconBtn label={`Remove ${m.rawName}`} onClick={() => remove(m)}>
                          <Trash2 className="h-4 w-4" />
                        </IconBtn>
                      )}
                    </div>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {canEdit && <Card id="add" className="h-fit scroll-mt-24 p-5">
          <SectionTitle icon={<Plus className="h-5 w-5 text-teal-500" />}>Add a medicine</SectionTitle>
          <form onSubmit={add} className="space-y-3">
            <div>
              <Label htmlFor="med-name">Name</Label>
              <MedicineAutocomplete id="med-name" value={name} onChange={setName} />
              {preview && (
                <p className={cn("mt-1 text-xs font-semibold", preview.confidence === "exact" ? "text-emerald-600" : preview.confidence === "fuzzy" ? "text-amber-700" : "text-rose-600")}>
                  {preview.confidence === "exact" && `✓ ${drugName(preview.genericName)}`}
                  {preview.confidence === "fuzzy" && `Did you mean ${preview.suggestion}? (${preview.genericName})`}
                  {preview.note && <span className="mt-1 block font-normal text-slate-600">{preview.note}</span>}
                  {preview.confidence === "unknown" && (preview.reason ?? "Not recognised. It will be listed as not assessed.")}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="med-strength">Strength</Label>
                <input id="med-strength" className={cn(inputClass, "min-h-11")} value={strength} onChange={(e) => setStrength(e.target.value)} placeholder="e.g. 5 mg" />
              </div>
              <div>
                <Label htmlFor="med-form">Form</Label>
                <select id="med-form" className={cn(inputClass, "min-h-11")} value={form} onChange={(e) => setForm(e.target.value)}>
                  {["tablet", "capsule", "syrup", "injection", "inhaler", "drops", "cream"].map((f) => <option key={f}>{f}</option>)}
                </select>
              </div>
            </div>
            <div>
              <Label>Schedule</Label>
              <div className="flex flex-wrap gap-1.5">
                {FREQUENCIES.map((f, i) => (
                  <button key={f.label} type="button" aria-pressed={freq === i} onClick={() => setFreq(i)} className={cn("min-h-10 rounded-full px-3 text-xs font-semibold", freq === i ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600")}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={withFood} onChange={(e) => setWithFood(e.target.checked)} className="h-5 w-5 accent-indigo-600" /> Take with food
            </label>
            {error && <ErrorText>{error}</ErrorText>}
            <Button type="submit" disabled={busy} className="min-h-11 w-full"><Plus className="h-4 w-4" /> Add medicine</Button>
          </form>
        </Card>}
      </div>
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700">
      {children}
    </button>
  );
}
