"use client";

import { useState } from "react";
import { Receipt } from "lucide-react";
import { useApp } from "@/lib/app/store";
import { api } from "@/lib/api";
import { PLAN_LIMITS } from "@/lib/plans";
import { DemoBanner } from "@/components/DemoBanner";
import type { Plan } from "@/lib/app/types";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/app/PageHeader";
import { PLAN_FEATURES, PricingTable, formatInr } from "@/components/PricingTable";
import { useToast } from "@/components/Toaster";

export function Billing() {
  const toast = useToast();
  const { state, run } = useApp();
  const own = state.profiles.filter((p) => p.access.isOwner).length;
  const [pending, setPending] = useState<{ plan: Plan; cycle: "monthly" | "yearly" } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const limits = PLAN_LIMITS[state.plan];

  async function apply(plan: Plan, cycle: "monthly" | "yearly") {
    if (await run(() => api.changePlan(plan, cycle)))
      toast({ tone: "success", title: `You are on ${PLAN_FEATURES[plan].title}`, body: "Demo: no payment was taken." });
    setPending(null);
  }

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-2xl"><DemoBanner>Demo billing: changing plan really changes your limits, but no payment is ever taken.</DemoBanner></div>
      <PageHeader kicker="Plan owner" title="Plan">What each plan allows. A real version would charge through UPI AutoPay or cards.</PageHeader>

      <Card className="hero-mesh flex flex-wrap items-center justify-between gap-4 p-6 text-white">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-white/70">Current plan</p>
          <p className="text-3xl font-extrabold">{PLAN_FEATURES[state.plan].title} <span className="text-base font-semibold text-white/80">· billed {state.billingCycle}</span></p>
          <p className="text-sm text-white/80">{own} of {limits.profiles} profiles · scan {limits.scan ? "included" : "not included"} · history {limits.historyDays ? `${limits.historyDays} days` : "unlimited"}</p>
        </div>
        {state.plan !== "free" && (confirmCancel ? (
          <div className="flex gap-2">
            <button className="min-h-11 rounded-xl bg-white px-4 text-sm font-bold text-rose-600" onClick={() => { apply("free", "monthly"); setConfirmCancel(false); }}>Yes, go to Free</button>
            <button className="glass-dark min-h-11 rounded-xl px-4 text-sm font-bold" onClick={() => setConfirmCancel(false)}>Keep plan</button>
          </div>
        ) : (
          <button className="glass-dark min-h-11 rounded-xl px-4 text-sm font-bold" onClick={() => setConfirmCancel(true)}>Go back to Free</button>
        ))}
      </Card>

      <PricingTable current={state.plan} onChoose={(plan, cycle) => (plan === "free" ? apply(plan, cycle) : setPending({ plan, cycle }))} />

      {pending && (
        <Card className="mx-auto max-w-lg space-y-3 p-6">
          <p className="text-lg font-bold">Confirm {PLAN_FEATURES[pending.plan].title} ({pending.cycle})</p>
          <p className="text-sm text-slate-600">The new limits apply right away. Nothing is charged.</p>
          <div className="flex gap-2">
            <Button className="min-h-11 flex-1" onClick={() => apply(pending.plan, pending.cycle)}>Switch plan (demo)</Button>
            <Button variant="ghost" className="min-h-11" onClick={() => setPending(null)}>Cancel</Button>
          </div>
        </Card>
      )}

        <Card className="p-5">
          <SectionTitle icon={<Receipt className="h-5 w-5 text-pink-500" />}>Demo invoices</SectionTitle>
          {state.invoices.length === 0 ? <p className="text-sm text-slate-500">No invoices.</p> : <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400"><tr><th className="py-1">Invoice</th><th>Date</th><th>Plan</th><th className="text-right">Amount</th></tr></thead>
            <tbody>
              {state.invoices.map((i) => (
                <tr key={i.id} className="border-t border-slate-100">
                  <td className="py-2 font-mono text-xs">{i.id}</td>
                  <td>{i.date}</td>
                  <td className="capitalize">{i.plan}</td>
                  <td className="text-right font-semibold">{formatInr(i.amountPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>}
          <p className="mt-2 text-xs text-slate-400">Demo invoices. No money was charged.</p>
        </Card>
    </div>
  );
}
