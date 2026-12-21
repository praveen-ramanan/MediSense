"use client";

import { useEffect } from "react";
import { useLocalStorage } from "@/lib/useLocalStorage";

export type Prefs = { largeText: boolean; highContrast: boolean };
const DEFAULT: Prefs = { largeText: false, highContrast: false };

export function usePrefs() {
  return useLocalStorage<Prefs>("medisense:prefs", DEFAULT);
}

/** Applies accessibility preferences as classes on <html>. */
export function PrefsApplier() {
  const [prefs] = usePrefs();
  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle("pref-large", prefs.largeText);
    el.classList.toggle("pref-contrast", prefs.highContrast);
  }, [prefs]);
  return null;
}
