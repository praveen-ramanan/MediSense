"use client";

import { useCallback, useSyncExternalStore } from "react";
import { SEED } from "./seed";
import type { DemoState } from "./types";

const KEY = "medisense:demo:v1";
const listeners = new Set<() => void>();
let cache: { raw: string | null; state: DemoState } | null = null;

function read(): DemoState {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return cache?.state ?? SEED;
  }
  if (cache && cache.raw === raw) return cache.state;
  let state = SEED;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed?.version === 1) state = parsed;
    } catch {
      state = SEED;
    }
  }
  cache = { raw, state };
  return state;
}

function write(state: DemoState) {
  const raw = JSON.stringify(state);
  try {
    window.localStorage.setItem(KEY, raw);
  } catch {
    // storage blocked: keep the change in memory for this tab
  }
  cache = { raw, state };
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Demo state kept in this browser. The server renders the seed data. */
export function useDemo(): [DemoState, (fn: (s: DemoState) => DemoState) => void] {
  const state = useSyncExternalStore(subscribe, read, () => SEED);
  const update = useCallback((fn: (s: DemoState) => DemoState) => write(fn(read())), []);
  return [state, update];
}

export function resetDemo() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  cache = null;
  listeners.forEach((l) => l());
}
