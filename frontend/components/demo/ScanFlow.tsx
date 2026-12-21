"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, CheckCircle2, Circle, Keyboard, Loader2, Lock, Plus, ScanLine, Trash2, Wand2 } from "lucide-react";
import { useDemo } from "@/lib/demo/store";
import { PLAN_LIMITS, activeProfile, addMedication, isError, runCheck } from "@/lib/demo/actions";
import { DEMO_OCR_LINES, OCR_REVIEW_THRESHOLD, canConfirm, toReviewItem, type ReviewItem } from "@/lib/demo/scan";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";
import { ImageDropzone } from "@/components/ImageDropzone";
import { PageHeader } from "@/components/demo/PageHeader";
import { cn } from "@/lib/utils";
import { reportHref } from "@/lib/demo/routes";

const STAGES = ["Uploading securely", "Reading text (OCR)", "Matching medicines"];
const CHIP = {
  green: "bg-emerald-50 ring-emerald-300",
  amber: "bg-amber-50 ring-amber-300",
  red: "bg-rose-50 ring-rose-300",
};

export function ScanFlow() {
  const router = useRouter();
  const [state, update] = useDemo();
  const profile = activeProfile(state);
  const [step, setStep] = useState<"upload" | "processing" | "review">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState(0);
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [saveToList, setSaveToList] = useState(true);

  useEffect(() => {
    if (step !== "processing") return;
    const timers = [
      setTimeout(() => setStage(1), 700),
      setTimeout(() => setStage(2), 1500),
      setTimeout(() => {
        setItems(DEMO_OCR_LINES.map((l, i) => toReviewItem(`l${i}`, l.text, l.ocrConfidence)));
        setStep("review");
      }, 2300),
    ];
    return () => timers.forEach(clearTimeout);
  }, [step]);

  if (!PLAN_LIMITS[state.plan].scan) {
    return (
      <div>
        <PageHeader kicker="Premium" title="Scan a prescription" />
        <Card className="mx-auto max-w-lg p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-indigo-500" />
          <p className="mt-3 text-lg font-bold">Prescription scanning is part of Premium</p>
          <p className="mt-1 text-sm text-slate-600">On the Free plan you can still type medicines by hand.</p>
          <div className="mt-5 flex justify-center gap-2">
            <Link href="/app/billing" className="inline-flex min-h-11 items-center rounded-xl bg-gradient-to-r from-teal-500 to-indigo-600 px-4 text-sm font-bold text-white">Start 14-day trial</Link>
            <Link href="/app/medications" className="inline-flex min-h-11 items-center rounded-xl bg-white px-4 text-sm font-bold text-slate-700 ring-1 ring-slate-200">Type instead</Link>
          </div>
        </Card>
      </div>
    );
  }

  function edit(key: string, name: string, strength: string) {
    setItems((all) => all.map((it) => (it.key === key ? { ...toReviewItem(key, it.line, Math.max(it.ocrConfidence, OCR_REVIEW_THRESHOLD), { name, strength }) } : it)));
  }

  function confirmAndRun() {
    const now = new Date().toISOString();
    let reportId = "";
    update((s) => {
      let next = s;
      if (saveToList) {
        for (const it of items) {
          const r = addMedication(next, profile.id, { rawName: it.name, strength: it.strength, form: "tablet", times: [], withFood: false }, now);
          if (!isError(r)) next = { ...r, medications: r.medications.map((m, i, arr) => (i === arr.length - 1 ? { ...m, userConfirmed: true } : m)) };
        }
      }
      const { state: after, report } = runCheck(
        next,
        profile.id,
        items.map((it) => ({ name: it.name, generic: it.match.generic, confidence: it.match.confidence })),
        "scan",
        now
      );
      reportId = report.id;
      return after;
    });
    router.push(reportHref(reportId));
  }

  const counts = { green: items.filter((i) => i.status === "green").length, amber: items.filter((i) => i.status === "amber").length, red: items.filter((i) => i.status === "red").length };

  return (
    <div>
      <PageHeader kicker={`Scan for ${profile.name}`} title="Scan a prescription">
        Upload a clear photo. You will review everything we read before any check runs.
      </PageHeader>

      <ol className="mb-6 grid grid-cols-3 gap-2 text-xs font-bold">
        {["Upload", "Processing", "Review and confirm"].map((s, i) => {
          const idx = ["upload", "processing", "review"].indexOf(step);
          return (
            <li key={s} className={cn("rounded-xl px-3 py-2 text-center", i <= idx ? "bg-indigo-600 text-white" : "bg-white/60 text-slate-400")}>{i + 1}. {s}</li>
          );
        })}
      </ol>

      {step === "upload" && (
        <Card className="mx-auto max-w-2xl space-y-4 p-6">
          <ImageDropzone file={file} onFile={setFile} onError={setError} />
          <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-white text-sm font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <Camera className="h-4 w-4" /> Use camera
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])} />
          </label>
          {error && <p role="alert" className="text-sm font-semibold text-rose-600">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => { setStage(0); setStep("processing"); }} disabled={!file} className="min-h-11 flex-1"><ScanLine className="h-4 w-4" /> Read prescription</Button>
            <Button variant="outline" onClick={() => { setStage(0); setStep("processing"); }} className="min-h-11"><Wand2 className="h-4 w-4" /> Use sample prescription</Button>
          </div>
          <p className="text-xs text-slate-500">Demo: the image is not uploaded. Every scan returns the same sample prescription lines.</p>
        </Card>
      )}

      {step === "processing" && (
        <Card className="mx-auto max-w-md p-8">
          <ul className="space-y-4">
            {STAGES.map((s, i) => (
              <li key={s} className="flex items-center gap-3 text-sm font-semibold">
                {i < stage ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : i === stage ? <Loader2 className="h-5 w-5 animate-spin text-indigo-500" /> : <Circle className="h-5 w-5 text-slate-300" />}
                <span className={i > stage ? "text-slate-400" : ""}>{s}</span>
              </li>
            ))}
          </ul>
          <Link href="/app/medications" className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-indigo-600"><Keyboard className="h-4 w-4" /> Enter medicines manually instead</Link>
        </Card>
      )}

      {step === "review" && (
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card className="p-5">
            <p className="mb-3 text-sm font-semibold text-slate-700">Check each medicine. Fix names that look wrong.</p>
            <ul className="space-y-3">
              {items.map((it) => (
                <li key={it.key} className={cn("rounded-2xl p-3 ring-2", CHIP[it.status])} data-status={it.status}>
                  <p className="font-mono text-[11px] text-slate-500">Read: “{it.line}” · OCR {it.ocrConfidence}%</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input aria-label="Medicine name" className={cn(inputClass, "min-h-11 flex-1")} value={it.name} onChange={(e) => edit(it.key, e.target.value, it.strength)} />
                    <input aria-label="Strength" className={cn(inputClass, "min-h-11 w-28")} value={it.strength} onChange={(e) => edit(it.key, it.name, e.target.value)} />
                    <button aria-label={`Remove ${it.name}`} onClick={() => setItems(items.filter((x) => x.key !== it.key))} className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-white">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-2 text-sm">
                    {it.status === "green" && <p className="font-semibold text-emerald-700">✓ Confirmed: <span className="capitalize">{it.match.generic}</span></p>}
                    {it.status === "amber" && (
                      <label className="flex min-h-11 items-center gap-2 font-semibold text-amber-800">
                        <input type="checkbox" checked={it.verified} onChange={(e) => setItems(items.map((x) => (x.key === it.key ? { ...x, verified: e.target.checked } : x)))} className="h-5 w-5 accent-amber-600" />
                        {it.match.confidence === "fuzzy" ? `Did you mean ${it.match.suggestion} (${it.match.generic})? Tick to confirm.` : `Low OCR confidence. Tick if “${it.name}” is correct.`}
                      </label>
                    )}
                    {it.status === "red" && <p className="font-semibold text-rose-700">Not recognised. Fix the name, or it will be listed as “not assessed”.</p>}
                  </div>
                </li>
              ))}
            </ul>
            <Button variant="ghost" className="mt-3 min-h-11" onClick={() => setItems([...items, toReviewItem(`n${Date.now()}`, "", 100, { name: "", strength: "" })])}>
              <Plus className="h-4 w-4" /> Add a missing medicine
            </Button>
          </Card>
          <Card className="h-fit space-y-4 p-5">
            <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
              <span className="rounded-xl bg-emerald-100 p-2 text-emerald-700">{counts.green}<br />confirmed</span>
              <span className="rounded-xl bg-amber-100 p-2 text-amber-800">{counts.amber}<br />to verify</span>
              <span className="rounded-xl bg-rose-100 p-2 text-rose-700">{counts.red}<br />unknown</span>
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={saveToList} onChange={(e) => setSaveToList(e.target.checked)} className="h-5 w-5 accent-indigo-600" /> Also add these to {profile.name}’s medicine list
            </label>
            <Button onClick={confirmAndRun} disabled={!canConfirm(items)} className="min-h-12 w-full">Confirm and check interactions</Button>
            {!canConfirm(items) && <p className="text-xs font-semibold text-amber-700">Verify the amber items to continue.</p>}
          </Card>
        </div>
      )}
    </div>
  );
}
