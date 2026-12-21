"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, MailCheck, UserRound } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Label, inputClass } from "@/components/ui/Field";
import { SafetyStatement } from "@/components/SafetyStatement";
import { passwordStrength, validateRegister, type RegisterInput } from "@/lib/demo/validation";
import { useDemo } from "@/lib/demo/store";
import { cn } from "@/lib/utils";

const STEPS = ["Account", "Verify email", "Your profile"];

export function RegisterFlow() {
  const router = useRouter();
  const [, update] = useDemo();
  const [step, setStep] = useState(0);
  const [v, setV] = useState<RegisterInput & { ai: boolean; comms: boolean }>({
    name: "", email: "", password: "", acceptTerms: false, healthConsent: false, ai: false, comms: false,
  });
  const [errors, setErrors] = useState<ReturnType<typeof validateRegister>>({});
  const [dob, setDob] = useState("");
  const [allergies, setAllergies] = useState("");
  const strength = passwordStrength(v.password);

  function submitAccount(e: React.FormEvent) {
    e.preventDefault();
    const errs = validateRegister(v);
    setErrors(errs);
    if (Object.keys(errs).length === 0) setStep(1);
  }

  function finish(e: React.FormEvent) {
    e.preventDefault();
    const now = new Date().toISOString();
    update((s) => ({
      ...s,
      user: { name: v.name.trim(), email: v.email.trim() },
      profiles: s.profiles.map((p) =>
        p.id === "p-self"
          ? { ...p, name: v.name.trim(), dob: dob || p.dob, allergies: allergies ? allergies.split(",").map((a) => a.trim()).filter(Boolean) : p.allergies }
          : p
      ),
      activeProfileId: "p-self",
      consents: {
        ...s.consents,
        account: { granted: true, at: now },
        healthData: { granted: true, at: now },
        aiExplanation: { granted: v.ai, at: now },
        communications: { granted: v.comms, at: now },
      },
    }));
    router.push("/app");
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
          <Button type="submit" className="min-h-11 w-full">Create account</Button>
          <p className="text-center text-sm text-slate-500">
            Already have an account? <Link href="/login" className="font-semibold text-indigo-600">Log in</Link>
          </p>
        </form>
      )}

      {step === 1 && (
        <div className="space-y-4 text-center">
          <MailCheck className="mx-auto h-12 w-12 text-indigo-500" />
          <h1 className="text-2xl font-extrabold">Check your email</h1>
          <p className="text-slate-600">
            We would send a verification link to <strong>{v.email}</strong>. In this demo, continue without it.
          </p>
          <Button onClick={() => setStep(2)} className="min-h-11">I’ve verified my email</Button>
        </div>
      )}

      {step === 2 && (
        <form onSubmit={finish} className="space-y-4">
          <h1 className="flex items-center gap-2 text-2xl font-extrabold"><UserRound className="h-6 w-6 text-pink-500" /> Set up your profile</h1>
          <Field id="dob" label="Date of birth">
            <input id="dob" type="date" className={inputClass} value={dob} onChange={(e) => setDob(e.target.value)} />
          </Field>
          <Field id="allergies" label="Allergies (optional, comma separated)">
            <input id="allergies" className={inputClass} value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="e.g. Penicillin" />
          </Field>
          <p className="text-xs text-slate-500">Allergies are recorded but not yet checked against medicines.</p>
          <Button type="submit" className="min-h-11 w-full">Go to my dashboard</Button>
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
