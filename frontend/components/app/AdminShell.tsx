"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { errorText, Waiting } from "@/lib/app/store";
import type { User } from "@/lib/app/types";
import { Logo } from "@/components/Logo";
import { useToast } from "@/components/Toaster";

/** This only decides what to show. Every /api/admin route checks the staff role itself. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(() => {
    api.me().then(
      (me) => {
        if (me.role === "admin") setUser(me);
        else router.replace("/app");
      },
      (e: ApiError) => (e.status === 401 ? router.replace("/login?portal=admin") : setError(e))
    );
  }, [router]);
  useEffect(load, [load]);

  async function logout() {
    try {
      await api.logout();
      router.replace("/login?portal=admin");
    } catch (e) {
      toast({ tone: "error", title: "You are still logged in", body: errorText(e) });
    }
  }

  if (!user) return <Waiting error={error} onRetry={() => { setError(null); load(); }} />;
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-white/70 bg-white/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <Logo href="/admin" subtitle={false} />
          <span className="hidden rounded-full bg-slate-900 px-2.5 py-1 text-xs font-bold text-white sm:inline">Staff console</span>
          <span className="ml-auto text-sm font-semibold text-slate-700" data-testid="staff-name">{user.name}</span>
          <button onClick={logout} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-rose-600 hover:bg-rose-50"><LogOut className="h-4 w-4" /> Log out</button>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
