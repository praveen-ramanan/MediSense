"use client";

import { useState } from "react";
import { Camera, Keyboard, Loader2, Sparkles, Stethoscope } from "lucide-react";
import { api, ApiError, type RiskReport } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/Field";
import { MedicineChipsInput, addUnique, splitMedicineNames } from "@/components/MedicineChipsInput";
import { ImageDropzone } from "@/components/ImageDropzone";
import { cn } from "@/lib/utils";

const EXAMPLE = ["Coumadin", "Aspirin", "Tylenol"];

export function PrescriptionForm({
  patientId,
  onReport,
}: {
  patientId: number;
  onReport: (report: RiskReport) => void;
}) {
  const [mode, setMode] = useState<"manual" | "ocr">("manual");
  const [medicines, setMedicines] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (mode === "manual") {
        // Include whatever is still typed in the box but not yet turned into a chip.
        const names = addUnique(medicines, splitMedicineNames(draft));
        if (names.length === 0) {
          setError("Enter at least one medicine name.");
          return;
        }
        setLoading(true);
        const report = await api.createManualPrescription(patientId, names);
        onReport(report);
        setMedicines([]);
        setDraft("");
      } else {
        if (!file) {
          setError("Choose a prescription image first.");
          return;
        }
        setLoading(true);
        const report = await api.createOcrPrescription(patientId, file);
        onReport(report);
        setFile(null);
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not reach the server. Is the backend running?"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div role="tablist" className="inline-flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        <ModeTab active={mode === "manual"} onClick={() => setMode("manual")} icon={<Keyboard className="h-4 w-4" />}>
          Type medicines
        </ModeTab>
        <ModeTab active={mode === "ocr"} onClick={() => setMode("ocr")} icon={<Camera className="h-4 w-4" />}>
          Scan prescription
        </ModeTab>
      </div>

      {mode === "manual" ? (
        <div className="space-y-2">
          <MedicineChipsInput value={medicines} onChange={setMedicines} draft={draft} onDraftChange={setDraft} />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Brand or generic names both work. Press Enter or comma after each one.</span>
            <button
              type="button"
              onClick={() => setMedicines(addUnique(medicines, EXAMPLE))}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-pink-600 hover:bg-pink-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Try an example
            </button>
          </div>
        </div>
      ) : (
        <ImageDropzone file={file} onFile={setFile} onError={setError} />
      )}

      {error && <ErrorText>{error}</ErrorText>}

      <Button type="submit" disabled={loading} className="px-6 py-2.5">
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Stethoscope className="h-4 w-4" />}
        {loading ? (mode === "ocr" ? "Reading prescription…" : "Checking…") : "Check interactions"}
      </Button>
    </form>
  );
}

function ModeTab({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 transition",
        active ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
      )}
    >
      {icon}
      {children}
    </button>
  );
}
