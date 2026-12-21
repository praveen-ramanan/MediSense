"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, LogIn } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ErrorText, Label, inputClass } from "@/components/ui/Field";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [resetMode, setResetMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email) || !password) {
      setError("Enter your email and password.");
      return;
    }
    router.push("/app");
  }

  if (resetMode) {
    return (
      <Card className="space-y-4 p-6 sm:p-8">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold"><KeyRound className="h-6 w-6 text-pink-500" /> Reset password</h1>
        {resetSent ? (
          <p className="text-slate-600">If an account exists for <strong>{email}</strong>, a reset link is on its way (demo: nothing is sent).</p>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); if (/^\S+@\S+\.\S+$/.test(email)) setResetSent(true); else setError("Enter a valid email."); }} className="space-y-4">
            <div>
              <Label htmlFor="reset-email">Email</Label>
              <input id="reset-email" type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {error && <ErrorText>{error}</ErrorText>}
            <Button type="submit" className="min-h-11 w-full">Send reset link</Button>
          </form>
        )}
        <button type="button" onClick={() => { setResetMode(false); setResetSent(false); setError(null); }} className="text-sm font-semibold text-indigo-600">
          Back to log in
        </button>
      </Card>
    );
  }

  return (
    <Card className="p-6 sm:p-8">
      <form onSubmit={submit} noValidate className="space-y-4">
        <h1 className="text-2xl font-extrabold">Welcome back</h1>
        <div>
          <Label htmlFor="login-email">Email</Label>
          <input id="login-email" type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </div>
        <div>
          <Label htmlFor="login-password">Password</Label>
          <input id="login-password" type="password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        <Button type="submit" className="min-h-11 w-full"><LogIn className="h-4 w-4" /> Log in</Button>
        <div className="flex justify-between text-sm">
          <button type="button" onClick={() => { setResetMode(true); setError(null); }} className="font-semibold text-indigo-600">Forgot password?</button>
          <Link href="/register" className="font-semibold text-indigo-600">Create account</Link>
        </div>
      </form>
    </Card>
  );
}
