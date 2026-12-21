"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { ErrorText, Label, inputClass } from "@/components/ui/Field";

export function validatePatientInput(name: string, age: string): string | null {
  if (!name.trim()) return "Name is required.";
  if (name.trim().length > 120) return "Name must be 120 characters or fewer.";
  if (age !== "") {
    const n = Number(age);
    if (!Number.isInteger(n) || n < 0 || n > 130) return "Age must be a whole number from 0 to 130.";
  }
  return null;
}

export function PatientForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const problem = validatePatientInput(name, age);
    if (problem) {
      setError(problem);
      return;
    }
    setLoading(true);
    try {
      const patient = await api.createPatient({
        name: name.trim(),
        age: age ? Number(age) : null,
        notes: notes.trim() || null,
      });
      router.push(`/live/patients/${patient.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reach the server. Is the backend running?");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div>
        <Label htmlFor="patient-name">Full name</Label>
        <input
          id="patient-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
          placeholder="e.g. Asha Kumar"
          autoComplete="off"
        />
      </div>
      <div>
        <Label htmlFor="patient-age">Age (optional)</Label>
        <input
          id="patient-age"
          value={age}
          onChange={(e) => setAge(e.target.value)}
          type="number"
          min={0}
          max={130}
          className={inputClass}
          placeholder="e.g. 67"
        />
      </div>
      <div>
        <Label htmlFor="patient-notes">Notes (optional)</Label>
        <textarea
          id="patient-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          className={inputClass}
          placeholder="Allergies, conditions, kidney function…"
        />
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      <Button type="submit" disabled={loading} className="w-full">
        <UserPlus className="h-4 w-4" />
        {loading ? "Adding…" : "Add patient"}
      </Button>
    </form>
  );
}
