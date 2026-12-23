"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { MedicineMatch } from "./types";

/** What the server would make of this name. null while typing, for short names, or when offline. */
export function useMedicineMatch(name: string): MedicineMatch | null {
  const [match, setMatch] = useState<MedicineMatch | null>(null);
  const wanted = name.trim();
  useEffect(() => {
    if (wanted.length < 3) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      api.matchMedicine(wanted, abort.signal).then(setMatch, () => {});
    }, 200);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [wanted]);
  return match?.inputName === wanted && wanted.length >= 3 ? match : null;
}
