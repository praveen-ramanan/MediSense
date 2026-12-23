"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { KeyRound } from "lucide-react";
import { api } from "@/lib/api";
import { errorText } from "@/lib/app/store";
import { passwordProblem } from "@/lib/app/validation";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ErrorText, Label, inputClass } from "@/components/ui/Field";

export function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    try {
      await api.reset(token, password);
      setDone(true);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <Card className="space-y-4 p-6 sm:p-8">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold"><KeyRound className="h-6 w-6 text-pink-500" /> Choose a new password</h1>
      {done ? (
        <p role="status" className="text-slate-600">
          Your password was changed and every device was logged out. <Link href="/login" className="font-semibold text-indigo-600">Log in</Link>
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label htmlFor="new-password">New password</Label>
            <input id="new-password" type="password" autoComplete="new-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <ErrorText>{error}</ErrorText>}
          <Button type="submit" className="min-h-11 w-full">Save password</Button>
        </form>
      )}
    </Card>
  );
}
