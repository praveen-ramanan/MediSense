"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { HeartHandshake, KeyRound, Loader2, LogIn, ShieldCheck, UserRound } from "lucide-react";
import { api, type Meta } from "@/lib/api";
import { errorText } from "@/lib/app/store";
import { safeNext } from "@/lib/app/validation";
import type { Portal } from "@/lib/app/types";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ErrorText, Label, inputClass } from "@/components/ui/Field";
import { cn } from "@/lib/utils";

const PORTALS: Record<Portal, { label: string; home: string; icon: typeof UserRound; title: string; text: string; color: string }> = {
  patient: {
    label: "Patient",
    home: "/app",
    icon: UserRound,
    title: "Your medicines, checked",
    text: "Keep your list, scan a prescription, check interactions and tick off today’s doses.",
    color: "from-teal-400 to-indigo-500",
  },
  caregiver: {
    label: "Caregiver",
    home: "/care",
    icon: HeartHandshake,
    title: "Look after your family",
    text: "See everyone who shared their profile with you: doses taken today, latest risk and open alerts.",
    color: "from-pink-500 to-violet-600",
  },
  admin: {
    label: "Staff",
    home: "/admin",
    icon: ShieldCheck,
    title: "Run MediSense safely",
    text: "Review interaction rules with a second person, answer support questions and watch system health.",
    color: "from-slate-700 to-indigo-700",
  },
};

function asPortal(value: string | null): Portal {
  return value === "caregiver" || value === "admin" ? value : "patient";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  const [portal, setPortal] = useState<Portal>(
    params.get("portal") ? asPortal(params.get("portal")) : next?.startsWith("/care") ? "caregiver" : next?.startsWith("/admin") ? "admin" : "patient"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [meta, setMeta] = useState<Meta | null>(null);
  const info = PORTALS[portal];

  useEffect(() => {
    api.meta().then(setMeta, () => {
      /* the form itself reports an unreachable server */
    });
  }, []);

  async function login(asEmail: string, asPassword: string) {
    setBusy(true);
    setError(null);
    try {
      await api.login(asEmail.trim(), asPassword, portal);
      const allowed = next && (portal === "admin") === next.startsWith("/admin") ? next : null;
      router.replace(safeNext(allowed, info.home));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim()) || !password) return setError("Enter your email and password.");
    void login(email, password);
  }

  const demo = meta?.demoAccounts.filter((a) => a.portal === portal) ?? [];
  const Icon = info.icon;

  return (
    <div className="grid items-stretch gap-6 lg:grid-cols-[1fr_1.1fr]">
      <section className={cn("relative hidden overflow-hidden rounded-[2rem] bg-gradient-to-br p-10 text-white shadow-2xl lg:flex lg:flex-col lg:justify-end", info.color)}>
        <div className="blob right-[-3rem] top-[-3rem] h-64 w-64 bg-white/40" />
        <Icon className="h-14 w-14" />
        <p className="mt-5 text-4xl font-extrabold leading-tight">{info.title}</p>
        <p className="mt-3 max-w-sm text-white/85">{info.text}</p>
      </section>

      <Card className="p-6 sm:p-8">
        {forgot ? (
          <ForgotPassword email={email} onBack={() => setForgot(false)} />
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            <h1 className="text-2xl font-extrabold">Log in to MediSense</h1>
            <div role="radiogroup" aria-label="Choose your portal" className="grid grid-cols-3 gap-2">
              {(Object.keys(PORTALS) as Portal[]).map((key) => {
                const P = PORTALS[key];
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={portal === key}
                    onClick={() => { setPortal(key); setError(null); }}
                    className={cn("flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl text-sm font-bold ring-1 transition", portal === key ? `bg-gradient-to-br text-white shadow-lg ring-transparent ${P.color}` : "bg-white/70 text-slate-600 ring-slate-200 hover:bg-white")}
                  >
                    <P.icon className="h-5 w-5" /> {P.label}
                  </button>
                );
              })}
            </div>
            <div>
              <Label htmlFor="login-email">Email</Label>
              <input id="login-email" type="email" className={cn(inputClass, "min-h-11")} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </div>
            <div>
              <Label htmlFor="login-password">Password</Label>
              <input id="login-password" type="password" className={cn(inputClass, "min-h-11")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </div>
            {error && <ErrorText>{error}</ErrorText>}
            <Button type="submit" disabled={busy} className="min-h-11 w-full">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />} Log in as {info.label.toLowerCase()}
            </Button>
            <div className="flex justify-between text-sm">
              <button type="button" onClick={() => setForgot(true)} className="min-h-11 font-semibold text-indigo-600">Forgot password?</button>
              {portal !== "admin" && <Link href="/register" className="inline-flex min-h-11 items-center font-semibold text-indigo-600">Create account</Link>}
            </div>

            {demo.length > 0 && (
              <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <p className="font-bold">Try a demo account</p>
                <p className="text-xs">Made-up people, only on this test server.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {demo.map((a) => (
                    <button key={a.email} type="button" disabled={busy} onClick={() => login(a.email, meta?.demoPassword ?? "")} className="min-h-11 rounded-xl bg-white px-3 text-sm font-bold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100 disabled:opacity-50">
                      Log in as {a.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>
        )}
      </Card>
    </div>
  );
}

function ForgotPassword({ email: initial, onBack }: { email: string; onBack: () => void }) {
  const [email, setEmail] = useState(initial);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      setDone((await api.forgot(email)).message);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold"><KeyRound className="h-6 w-6 text-pink-500" /> Reset password</h1>
      {done ? (
        <div className="space-y-2 text-slate-600">
          <p role="status">{done}</p>
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Email is not connected yet, so the link is printed in the backend server window.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label htmlFor="reset-email">Email</Label>
            <input id="reset-email" type="email" className={cn(inputClass, "min-h-11")} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {error && <ErrorText>{error}</ErrorText>}
          <Button type="submit" className="min-h-11 w-full">Create reset link</Button>
        </form>
      )}
      <button type="button" onClick={onBack} className="min-h-11 text-sm font-semibold text-indigo-600">Back to log in</button>
    </div>
  );
}
