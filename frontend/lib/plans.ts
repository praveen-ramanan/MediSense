import type { Cycle, Plan } from "@/lib/app/types";

// For display only. The backend enforces the limits (backend/app/core/plans.py).
export const PLAN_PRICES: Record<Plan, Record<Cycle, number>> = {
  free: { monthly: 0, yearly: 0 },
  premium: { monthly: 14900, yearly: 119900 },
  family: { monthly: 24900, yearly: 199900 },
};

export const PLAN_LIMITS: Record<Plan, { profiles: number; scan: boolean; historyDays: number | null }> = {
  free: { profiles: 1, scan: false, historyDays: 30 },
  premium: { profiles: 3, scan: true, historyDays: null },
  family: { profiles: 6, scan: true, historyDays: null },
};
