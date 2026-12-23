"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, Keyboard, Loader2, Lock, Plus, ScanLine, Trash2, Wand2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { errorText, useApp } from "@/lib/app/store";
import { canConfirm, emptyItem, fromScan, renamed, toConfirmBody, withMatch, type ReviewItem } from "@/lib/app/scan";
import type { Scan } from "@/lib/app/types";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ErrorText, Label, inputClass } from "@/components/ui/Field";
import { ImageDropzone, validateImage } from "@/components/ImageDropzone";
import { PageHeader } from "@/components/app/PageHeader";
import { cn } from "@/lib/utils";

const SAMPLE_TEXT = `Tab. Coumadn 5 mg 1-0-0
Tab. Ecotrin 75 mg 0-1-0 after food
Tab. Glucophage 500 mg 1-0-1
Cap. Xyzrol 10 mg 0-0-1`;

const CHIP = {
  green: "bg-emerald-50 ring-emerald-300",
  amber: "bg-amber-50 ring-amber-300",
  red: "bg-rose-50 ring-rose-300",
  checking: "bg-slate-50 ring-slate-200",
};

export function ScanFlow() {
  const { profile, can } = useApp();
  if (!can("upload")) {
    return (
      <Locked title="You can’t add prescriptions here" text={`${profile.access.ownerName} has not given you permission to add prescriptions for ${profile.name}.`} />
    );
  }
  if (!profile.canScan) {
    return (
      <Locked title="Prescription scanning is part of Premium" text="On the Free plan you can still type medicines on the Medicines page.">
        {profile.access.isOwner && (
          <Link href="/app/billing" className="inline-flex min-h-11 items-center rounded-xl bg-gradient-to-r from-teal-500 to-indigo-600 px-4 text-sm font-bold text-white">See plans (demo billing)</Link>
        )}
      </Locked>
    );
  }
  // A new key per profile, so a half-finished review can't be saved to another person.
  return <Scanner key={profile.id} />;
}

function Locked({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div>
      <PageHeader title="Scan a prescription" />
      <Card className="mx-auto max-w-lg p-8 text-center">
        <Lock className="mx-auto h-10 w-10 text-indigo-500" />
        <p className="mt-3 text-lg font-bold">{title}</p>
        <p className="mt-1 text-sm text-slate-600">{text}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {children}
          <Link href="/app/medications" className="inline-flex min-h-11 items-center rounded-xl bg-white px-4 text-sm font-bold text-slate-700 ring-1 ring-slate-200">Go to Medicines</Link>
        </div>
      </Card>
    </div>
  );
}

function Scanner() {
  const { profile } = useApp();
  const [scan, setScan] = useState<Scan | null>(null);
  const [mode, setMode] = useState<"photo" | "text">("photo");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function read(call: () => Promise<Scan>) {
    setBusy(true);
    setError(null);
    try {
      setScan(await call());
    } catch (e) {
      setError(errorText(e));
      if (e instanceof ApiError && e.code === "ocr_unavailable") setMode("text");
    } finally {
      setBusy(false);
    }
  }

  async function readSample() {
    await read(async () => {
      const image = await fetch("/sample-prescription.png");
      if (!image.ok) throw new Error("missing sample");
      return api.scanImage(profile.id, new File([await image.blob()], "sample-prescription.png", { type: "image/png" }));
    });
  }

  return (
    <div>
      <PageHeader kicker={`For ${profile.name}`} title="Scan a prescription">
        Add a clear photo or type the lines. You review everything we read before any check runs.
      </PageHeader>
      <ol className="mb-6 grid grid-cols-3 gap-2 text-xs font-bold">
        {["Add", "Review and confirm", "Report"].map((s, i) => (
          <li key={s} aria-current={i === (scan ? 1 : 0) ? "step" : undefined} className={cn("rounded-xl px-3 py-2 text-center", i <= (scan ? 1 : 0) ? "bg-indigo-600 text-white" : "bg-white/60 text-slate-500")}>{i + 1}. {s}</li>
        ))}
      </ol>

      {scan ? (
        <Review scan={scan} onRestart={() => { setScan(null); setFile(null); }} />
      ) : (
        <Card className="mx-auto max-w-2xl space-y-4 p-6">
          <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-bold">
            {(["photo", "text"] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(null); }} className={cn("flex min-h-11 items-center justify-center gap-2 rounded-lg", mode === m ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500")}>
                {m === "photo" ? <><ScanLine className="h-4 w-4" /> Photo</> : <><Keyboard className="h-4 w-4" /> Type the lines</>}
              </button>
            ))}
          </div>

          {error && <ErrorText>{error}</ErrorText>}

          {mode === "photo" ? (
            <>
              <ImageDropzone file={file} onFile={setFile} onError={setError} />
              <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-white text-sm font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
                <Camera className="h-4 w-4" /> Use camera
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={(e) => {
                    const photo = e.target.files?.[0];
                    if (!photo) return;
                    const problem = validateImage(photo);
                    setError(problem);
                    setFile(problem ? null : photo);
                  }}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => file && read(() => api.scanImage(profile.id, file))} disabled={!file || busy} className="min-h-11 flex-1">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />} {busy ? "Reading…" : "Read prescription"}
                </Button>
                <Button variant="outline" onClick={readSample} disabled={busy} className="min-h-11"><Wand2 className="h-4 w-4" /> Use sample photo</Button>
              </div>
              <p className="text-xs text-slate-500">The photo is read on the MediSense server and never saved. Printed text works best; handwriting often fails.</p>
            </>
          ) : (
            <>
              <div>
                <Label htmlFor="rx-text">Prescription, one medicine per line</Label>
                <textarea id="rx-text" rows={6} className={inputClass} value={text} onChange={(e) => setText(e.target.value)} placeholder={SAMPLE_TEXT} maxLength={4000} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => read(() => api.scanText(profile.id, text))} disabled={!text.trim() || busy} className="min-h-11 flex-1">Review medicines</Button>
                <Button variant="outline" onClick={() => setText(SAMPLE_TEXT)} disabled={busy} className="min-h-11"><Wand2 className="h-4 w-4" /> Fill in a sample</Button>
              </div>
            </>
          )}
        </Card>
      )}
    </div>
  );
}

function Review({ scan, onRestart }: { scan: Scan; onRestart: () => void }) {
  const router = useRouter();
  const { profile, can, mutate } = useApp();
  const [items, setItems] = useState<ReviewItem[]>(() => scan.items.map(fromScan));
  const [skipped, setSkipped] = useState(scan.skippedLines);
  const [saveToList, setSaveToList] = useState(can("edit_medicines"));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nextKey = useRef(0);

  const patch = (key: string, change: (item: ReviewItem) => ReviewItem) =>
    setItems((all) => all.map((it) => (it.key === key ? change(it) : it)));

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const { id } = await mutate(() => api.confirmScan(scan.id, toConfirmBody(items), saveToList));
      router.push(`/app/reports/${id}`);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  const count = (status: ReviewItem["status"]) => items.filter((i) => i.status === status).length;
  const ready = canConfirm(items);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <Card className="p-5">
        <p className="mb-3 text-sm font-semibold text-slate-700">Compare each medicine with your prescription. Fix names that look wrong.</p>
        {items.length === 0 && <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">We found no medicine in that prescription. Add them below or try another photo.</p>}
        <ul className="space-y-3">
          {items.map((it) => (
            <ReviewRow key={it.key} item={it} onChange={(change) => patch(it.key, change)} onRemove={() => setItems((all) => all.filter((x) => x.key !== it.key))} />
          ))}
        </ul>
        <Button variant="ghost" className="mt-3 min-h-11" onClick={() => setItems((all) => [...all, emptyItem(`n${nextKey.current++}`)])}>
          <Plus className="h-4 w-4" /> Add a missing medicine
        </Button>
        {skipped.length > 0 && (
          <details className="mt-3 rounded-2xl bg-white/70 p-3 text-sm ring-1 ring-white" open={items.length === 0}>
            <summary className="min-h-8 cursor-pointer font-semibold text-slate-700">{skipped.length} line(s) we skipped. Is a medicine missing?</summary>
            <ul className="mt-2 space-y-1">
              {skipped.map((line, i) => (
                <li key={`${i}-${line}`} className="flex items-center justify-between gap-2 text-slate-600">
                  <span className="font-mono text-xs">{line}</span>
                  <button className="min-h-9 shrink-0 rounded-lg px-2 text-xs font-bold text-indigo-600 hover:bg-indigo-50" onClick={() => { setItems((all) => [...all, emptyItem(`n${nextKey.current++}`, line.slice(0, 120))]); setSkipped((all) => all.filter((_, j) => j !== i)); }}>
                    It’s a medicine
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Card>

      <Card className="h-fit space-y-4 p-5">
        <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
          <span className="rounded-xl bg-emerald-100 p-2 text-emerald-800">{count("green")}<br />recognised</span>
          <span className="rounded-xl bg-amber-100 p-2 text-amber-900">{count("amber")}<br />to verify</span>
          <span className="rounded-xl bg-rose-100 p-2 text-rose-800">{count("red")}<br />unknown</span>
        </div>
        {can("edit_medicines") && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={saveToList} onChange={(e) => setSaveToList(e.target.checked)} className="h-5 w-5 accent-indigo-600" /> Also add these to {profile.name}’s medicine list
          </label>
        )}
        <p className="text-xs text-slate-500">They are checked against each other and against the medicines already on {profile.name}’s list.</p>
        {error && <ErrorText>{error}</ErrorText>}
        <Button onClick={confirm} disabled={!ready || busy} className="min-h-12 w-full">Confirm and check interactions</Button>
        {!ready && items.length > 0 && <p className="text-xs font-semibold text-amber-800">Tick the amber medicines and fill in empty names to continue.</p>}
        <button onClick={onRestart} className="min-h-11 text-sm font-semibold text-indigo-600">Start again</button>
      </Card>
    </div>
  );
}

function ReviewRow({ item, onChange, onRemove }: { item: ReviewItem; onChange: (change: (item: ReviewItem) => ReviewItem) => void; onRemove: () => void }) {
  const { status, name } = item;
  const [lookupFailed, setLookupFailed] = useState(false);
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });

  useEffect(() => {
    if (status !== "checking") return;
    const timer = setTimeout(() => {
      api.matchMedicine(name.trim()).then(
        (match) => { setLookupFailed(false); change.current((it) => withMatch(it, match)); },
        () => setLookupFailed(true)
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [status, name]);

  return (
    <li className={cn("rounded-2xl p-3 ring-2", CHIP[status])} data-status={status}>
      {item.line && <p className="font-mono text-[11px] text-slate-600">Read: “{item.line}”{item.ocrConfidence !== null && item.ocrConfidence < 100 && ` · ${item.ocrConfidence}% sure`}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input aria-label="Medicine name" className={cn(inputClass, "min-h-11 min-w-0 flex-1 basis-28")} value={name} maxLength={120} onChange={(e) => { const v = e.target.value; onChange((it) => renamed(it, v)); }} />
        <input aria-label="Strength" className={cn(inputClass, "min-h-11 w-24")} value={item.strength} maxLength={40} placeholder="e.g. 5 mg" onChange={(e) => { const v = e.target.value; onChange((it) => ({ ...it, strength: v })); }} />
        <button aria-label={`Remove ${name || "empty line"}`} onClick={onRemove} className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-white">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2 text-sm">
        {status === "checking" && <p className="text-slate-500">{lookupFailed ? "Could not look this name up. Edit it to try again." : "Looking up…"}</p>}
        {status === "green" && <p className="font-semibold text-emerald-800">✓ Recognised: <span className="capitalize">{item.generic}</span></p>}
        {status === "amber" && (
          <label className="flex min-h-11 items-center gap-2 font-semibold text-amber-900">
            <input type="checkbox" checked={item.verified} onChange={(e) => { const v = e.target.checked; onChange((it) => ({ ...it, verified: v })); }} className="h-5 w-5 shrink-0 accent-amber-600" />
            {item.confidence === "fuzzy" ? `Did you mean ${item.suggestion}${item.suggestion === item.generic ? "" : ` (${item.generic})`}? Tick to confirm.` : `The photo was hard to read here. Tick if “${name}” (${item.generic}) is correct.`}
          </label>
        )}
        {status === "red" && <p className="font-semibold text-rose-800">{name.trim() ? "Not recognised. Fix the name, or it will be listed as “not assessed”." : "Type the medicine name."}</p>}
      </div>
    </li>
  );
}
