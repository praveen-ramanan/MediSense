"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, ServerCrash } from "lucide-react";
import { api, ApiError, OFFLINE_MESSAGE } from "@/lib/api";
import { useLocalStorage } from "@/lib/useLocalStorage";
import { useToast } from "@/components/Toaster";
import type { AppState, Profile, Scope } from "./types";

type AppContextValue = {
  state: AppState;
  /** The profile being viewed. */
  profile: Profile;
  setActiveProfile: (id: string) => void;
  /** True if the user may do this to the active profile. The server checks it again. */
  can: (scope: Scope) => boolean;
  /** Calls the API, then reloads the state. Throws ApiError so a form can show it. */
  mutate: <T>(call: () => Promise<T>) => Promise<T>;
  /** Like mutate, but shows errors as a toast. Resolves to false when it failed. */
  run: (call: () => Promise<unknown>) => Promise<boolean>;
  logout: () => Promise<void>;
};

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside <AppDataProvider>");
  return value;
}

const REFRESH_MS = 60_000;

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/app";
  const toast = useToast();
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [chosen, setChosen] = useLocalStorage<string | null>("medisense:profile", null);
  // Only the newest reload may write the state. Without this, a slow older
  // answer could overwrite a newer one and undo a tick on screen.
  const latest = useRef(0);

  const onAuthError = useCallback(
    (e: unknown) => {
      if (!(e instanceof ApiError)) return false;
      if (e.status === 401) {
        router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        return true;
      }
      if (e.message.startsWith("Staff accounts")) {
        router.replace("/admin");
        return true;
      }
      return false;
    },
    [router, pathname]
  );

  const refresh = useCallback(async () => {
    const ticket = ++latest.current;
    try {
      const next = await api.state();
      if (ticket !== latest.current) return;
      setState(next);
      setError(null);
    } catch (e) {
      if (ticket !== latest.current || onAuthError(e)) return;
      setError(e instanceof ApiError ? e : new ApiError(OFFLINE_MESSAGE, 0, "offline"));
    }
  }, [onAuthError]);

  // Load once, then keep up with changes made by a caregiver or on another device.
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);
  useEffect(() => {
    const reload = () => {
      if (document.visibilityState === "visible") void refreshRef.current();
    };
    reload();
    const timer = setInterval(reload, REFRESH_MS);
    window.addEventListener("focus", reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", reload);
    };
  }, []);

  const mutate = useCallback(
    async <T,>(call: () => Promise<T>): Promise<T> => {
      try {
        const result = await call();
        await refresh();
        return result;
      } catch (e) {
        onAuthError(e);
        throw e;
      }
    },
    [refresh, onAuthError]
  );

  const run = useCallback(
    async (call: () => Promise<unknown>) => {
      try {
        await mutate(call);
        return true;
      } catch (e) {
        toast({ tone: "error", title: errorText(e) });
        return false;
      }
    },
    [mutate, toast]
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) {
        toast({ tone: "error", title: "You are still logged in", body: errorText(e) });
        return;
      }
    }
    router.replace("/login");
  }, [router, toast]);

  const value = useMemo<AppContextValue | null>(() => {
    if (!state) return null;
    const profile = state.profiles.find((p) => p.id === chosen) ?? state.profiles[0];
    return {
      state,
      profile,
      setActiveProfile: setChosen,
      can: (scope) => profile.access.scopes.includes(scope),
      mutate,
      run,
      logout,
    };
  }, [state, chosen, setChosen, mutate, run, logout]);

  // The functions in `value` read a ref when they are called, never while rendering.
  /* eslint-disable react-hooks/refs */
  if (!value) return <Waiting error={error} onRetry={refresh} />;
  return (
    <AppContext.Provider value={value}>
      {error && (
        <p role="alert" className="no-print bg-rose-600 px-4 py-2 text-center text-sm font-semibold text-white">
          {error.message} You are looking at the last loaded data.
        </p>
      )}
      {children}
    </AppContext.Provider>
  );
  /* eslint-enable react-hooks/refs */
}

export function errorText(e: unknown) {
  return e instanceof ApiError ? e.message : "Something went wrong. Please try again.";
}

export function Waiting({ error, onRetry }: { error: ApiError | null; onRetry: () => void }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      {error ? (
        <>
          <ServerCrash className="h-10 w-10 text-rose-500" />
          <p role="alert" className="max-w-md font-semibold text-slate-700">{error.message}</p>
          <button onClick={onRetry} className="min-h-11 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white">Try again</button>
        </>
      ) : (
        <>
          <Loader2 className="h-8 w-8 animate-spin text-indigo-500" aria-hidden />
          <p role="status" className="text-sm font-semibold text-slate-600">Loading your data…</p>
        </>
      )}
    </div>
  );
}
