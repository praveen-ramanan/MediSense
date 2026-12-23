"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, UserRound } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ErrorText, Label, inputClass } from "@/components/ui/Field";
import { SafetyStatement } from "@/components/SafetyStatement";
import { passwordStrength, validateRegister, type RegisterInput } from "@/lib/app/validation";
import { errorText } from "@/lib/app/store";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const STEPS = ["Account", "Your profile"];

export function RegisterFlow() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [v, setV] = useState<RegisterInput & { ai: boolean; comms: boolean }>({
    name: "", email: "", password: "", acceptTerms: false, healthConsent: false, ai: false, comms: false,
  });
  const [errors, setErrors] = useState<ReturnType<typeof validateRegister>>({});
  const [dob, setDob] = useState("");
  const [allergies, setAllergies] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const strength = passwordStrength(v.password);

  function submitAccount(e: React.FormEvent) {
    e.preventDefault();
    const errs = validateRegister(v);
    setErrors(errs);
    if (Object.keys(errs).length === 0) setStep(1);
  }

  async function finish(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      await api.register({
        name: v.name,
        email: v.email,
        password: v.password,
        acceptTerms: v.acceptTerms,
        healthConsent: v.healthConsent,
        aiConsent: v.ai,
        communicationsConsent: v.comms,
        dob,
        allergies: allergies.split(",").map((a) => a.trim()).filter(Boolean),
      });
      router.replace("/app");
    } catch (err) {
      setFailure(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Card className="p-6 sm:p-8">
      <ol className="mb-6 flex items-center gap-2 text-xs font-bold">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span className={cn("flex h-7 w-7 items-center justify-center rounded-full", i <= step ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-500")}>
              {i < step ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
            </span>
            <span className={cn("hidden sm:inline", i <= step ? "text-slate-800" : "text-slate-400")}>{s}</span>
            {i < STEPS.length - 1 && <span className="h-0.5 flex-1 rounded bg-slate-200" />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <form onSubmit={submitAccount} noValidate className="space-y-4">
          <h1 className="text-2xl font-extrabold">Create your account</h1>
          <Field id="name" label="Full name" error={errors.name}>
            <input id="name" className={inputClass} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoComplete="name" />
          </Field>
          <Field id="email" label="Email" error={errors.email}>
            <input id="email" type="email" className={inputClass} value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} autoComplete="email" />
          </Field>
          <Field id="password" label="Password" error={errors.password}>
            <input id="password" type="password" className={inputClass} value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} autoComplete="new-password" />
            <div className="mt-1.5 flex gap-1" aria-label={`Password strength ${strength} of 4`}>
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < strength ? ["bg-rose-400", "bg-amber-400", "bg-lime-400", "bg-emerald-500"][strength - 1] : "bg-slate-200")} />
              ))}
            </div>
          </Field>
          <fieldset className="space-y-2 rounded-2xl bg-slate-50 p-4 text-sm">
            <legend className="px-1 text-xs font-bold uppercase tracking-wide text-slate-500">Consent</legend>
            <Check checked={v.acceptTerms} onChange={(c) => setV({ ...v, acceptTerms: c })} error={errors.acceptTerms}>
              I accept the Terms and Privacy notice. <span className="text-rose-500">*</span>
            </Check>
            <Check checked={v.healthConsent} onChange={(c) => setV({ ...v, healthConsent: c })} error={errors.healthConsent}>
              I consent to MediSense storing my health data (medicines, conditions, allergies) to provide the service. <span className="text-rose-500">*</span>
            </Check>
            <Check checked={v.ai} onChange={(c) => setV({ ...v, ai: c })}>
              Optional: use AI to explain verified findings in plain language. No name or identifiers are sent.
            </Check>
            <Check checked={v.comms} onChange={(c) => setV({ ...v, comms: c })}>
              Optional: send me product updates by email.
            </Check>
          </fieldset>
          <SafetyStatement />
          <Button type="submit" className="min-h-11 w-full">Continue</Button>
          <p className="text-center text-sm text-slate-500">
            Already have an account? <Link href="/login" className="font-semibold text-indigo-600">Log in</Link>
          </p>
        </form>
      )}

      {step === 1 && (
        <form onSubmit={finish} className="space-y-4">
          <h1 className="flex items-center gap-2 text-2xl font-extrabold"><UserRound className="h-6 w-6 text-pink-500" /> Set up your profile</h1>
          <Field id="dob" label="Date of birth">
            <input id="dob" type="date" className={inputClass} value={dob} onChange={(e) => setDob(e.target.value)} />
          </Field>
          <Field id="allergies" label="Allergies (optional, comma separated)">
            <input id="allergies" className={inputClass} value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="e.g. Penicillin" />
          </Field>
          <p className="text-xs text-slate-500">Allergies are recorded but not yet checked against medicines.</p>
          {failure && <ErrorText>{failure}</ErrorText>}
          <div className="flex gap-2">
            <Button variant="outline" className="min-h-11" onClick={() => { setStep(0); setFailure(null); }} type="button">Back</Button>
            <Button type="submit" disabled={busy} className="min-h-11 flex-1">Create my account</Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && <p className="mt-1 text-xs font-semibold text-rose-600" role="alert">{error}</p>}
    </div>
  );
}

function Check({ checked, onChange, error, children }: { checked: boolean; onChange: (c: boolean) => void; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-indigo-600" />
        <span className="text-slate-700">{children}</span>
      </label>
      {error && <p className="ml-8 text-xs font-semibold text-rose-600" role="alert">{error}</p>}
    </div>
  );
}
