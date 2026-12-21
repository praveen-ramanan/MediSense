"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import type { Plan } from "@/lib/demo/types";
import { PLAN_PRICES } from "@/lib/demo/actions";
import { cn } from "@/lib/utils";

export const PLAN_FEATURES: Record<Plan, { title: string; tagline: string; features: string[] }> = {
  free: {
    title: "Free",
    tagline: "For checking your own medicines",
    features: ["1 personal profile", "Manual medicine entry", "Basic interaction check with severity", "30 days of history", "Basic time-based reminders"],
  },
  premium: {
    title: "Premium",
    tagline: "For people on several medicines",
    features: ["Up to 3 profiles (you + 2 managed)", "Prescription scan (OCR) with review screen", "Detailed reports: mechanism, evidence, sources", "Full, searchable history", "Refill alerts and missed-dose tracking", "PDF reports for doctor visits"],
  },
  family: {
    title: "Family",
    tagline: "For caregivers managing parents",
    features: ["Up to 6 family profiles", "Up to 4 caregiver seats", "Everything in Premium, for every profile", "Missed-dose alerts to caregivers", "Central caregiver dashboard", "Family summary PDF"],
  },
};

export function formatInr(paise: number) {
  return `₹${(paise / 100).toLocaleString("en-IN")}`;
}

export function PricingTable({
  current,
  onChoose,
}: {
  current?: Plan;
  onChoose?: (plan: Plan, cycle: "monthly" | "yearly") => void;
}) {
  const [cycle, setCycle] = useState<"monthly" | "yearly">("yearly");
  return (
    <div>
      <div className="mb-6 flex justify-center">
        <div className="inline-flex rounded-2xl bg-white/70 p-1 text-sm font-bold ring-1 ring-white" role="group" aria-label="Billing cycle">
          {(["yearly", "monthly"] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cycle === c}
              onClick={() => setCycle(c)}
              className={cn("min-h-11 rounded-xl px-4 capitalize", cycle === c ? "bg-indigo-600 text-white" : "text-slate-600")}
            >
              {c}
              {c === "yearly" && <span className="ml-1.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-700">save ~33%</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {(Object.keys(PLAN_FEATURES) as Plan[]).map((plan) => {
          const info = PLAN_FEATURES[plan];
          const price = PLAN_PRICES[plan][cycle];
          const featured = plan === "family";
          return (
            <div
              key={plan}
              className={cn(
                "lift relative flex flex-col rounded-3xl p-6",
                featured ? "hero-mesh text-white shadow-2xl shadow-indigo-500/30" : "border border-white/70 bg-white/70 backdrop-blur-xl"
              )}
            >
              {featured && <span className="glass-dark absolute right-4 top-4 rounded-full px-2.5 py-1 text-[11px] font-bold">Best for caregivers</span>}
              {current === plan && <span className="absolute right-4 top-4 rounded-full bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white">Current plan</span>}
              <p className="text-lg font-extrabold">{info.title}</p>
              <p className={cn("text-sm", featured ? "text-white/80" : "text-slate-500")}>{info.tagline}</p>
              <p className="mt-4 text-4xl font-extrabold">
                {formatInr(price)}
                <span className={cn("text-sm font-semibold", featured ? "text-white/75" : "text-slate-500")}>
                  {price ? (cycle === "yearly" ? " /year" : " /month") : ""}
                </span>
              </p>
              <ul className="mt-5 flex-1 space-y-2 text-sm">
                {info.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className={cn("mt-0.5 h-4 w-4 shrink-0", featured ? "text-teal-200" : "text-teal-500")} />
                    {f}
                  </li>
                ))}
              </ul>
              {onChoose ? (
                <button
                  type="button"
                  disabled={current === plan}
                  onClick={() => onChoose(plan, cycle)}
                  className={cn(
                    "mt-6 min-h-11 rounded-xl px-4 text-sm font-bold disabled:opacity-50",
                    featured ? "bg-white text-indigo-700" : "bg-gradient-to-r from-teal-500 to-indigo-600 text-white"
                  )}
                >
                  {current === plan ? "Your plan" : plan === "free" ? "Switch to Free" : `Choose ${info.title}`}
                </button>
              ) : (
                <Link
                  href="/register"
                  className={cn(
                    "mt-6 inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-bold",
                    featured ? "bg-white text-indigo-700" : "bg-gradient-to-r from-teal-500 to-indigo-600 text-white"
                  )}
                >
                  {plan === "free" ? "Start free" : "Start 14-day trial"}
                </Link>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-center text-xs text-slate-500">
        Proposed pricing from the product spec draft, in INR assumed inclusive of GST. Not final.
      </p>
    </div>
  );
}
