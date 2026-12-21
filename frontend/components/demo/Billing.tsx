"use client";

import { useState } from "react";
import { CreditCard, Receipt, Smartphone } from "lucide-react";
import { useDemo } from "@/lib/demo/store";
import { PLAN_LIMITS, changePlan } from "@/lib/demo/actions";
import type { Plan } from "@/lib/demo/types";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/demo/PageHeader";
import { PLAN_FEATURES, PricingTable, formatInr } from "@/components/PricingTable";
import { useToast } from "@/components/Toaster";

export function Billing() {
  const toast = useToast();
  const [state, update] = useDemo();
  const [pending, setPending] = useState<{ plan: Plan; cycle: "monthly" | "yearly" } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const limits = PLAN_LIMITS[state.plan];

  function apply(plan: Plan, cycle: "monthly" | "yearly") {
    if (plan !== "free" && state.profiles.length > PLAN_LIMITS[plan].profiles) {
      toast({ tone: "error", title: `${PLAN_FEATURES[plan].title} allows ${PLAN_LIMITS[plan].profiles} profiles`, body: `You have ${state.profiles.length}. Remove some first.` });
      return;
    }
    update((s) => changePlan(s, plan, cycle, new Date().toISOString()));
    toast({ tone: "success", title: `You are on ${PLAN_FEATURES[plan].title}`, body: "Demo: no payment was taken." });
    setPending(null);
  }

  return (
    <div className="space-y-6">
      <PageHeader kicker="Plan owner" title="Subscription & billing">Payments would go through UPI AutoPay or cards via an Indian gateway. Nothing is charged in this demo.</PageHeader>

      <Card className="hero-mesh flex flex-wrap items-center justify-between gap-4 p-6 text-white">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-white/70">Current plan</p>
          <p className="text-3xl font-extrabold">{PLAN_FEATURES[state.plan].title} <span className="text-base font-semibold text-white/80">· billed {state.billingCycle}</span></p>
          <p className="text-sm text-white/80">{state.profiles.length} of {limits.profiles} profiles · scan {limits.scan ? "included" : "not included"} · history {limits.historyDays ? `${limits.historyDays} days` : "unlimited"}</p>
        </div>
        {state.plan !== "free" && (confirmCancel ? (
          <div className="flex gap-2">
            <button className="min-h-11 rounded-xl bg-white px-4 text-sm font-bold text-rose-600" onClick={() => { apply("free", "monthly"); setConfirmCancel(false); }}>Yes, cancel</button>
            <button className="glass-dark min-h-11 rounded-xl px-4 text-sm font-bold" onClick={() => setConfirmCancel(false)}>Keep plan</button>
          </div>
        ) : (
          <button className="glass-dark min-h-11 rounded-xl px-4 text-sm font-bold" onClick={() => setConfirmCancel(true)}>Cancel subscription</button>
        ))}
      </Card>

      <PricingTable current={state.plan} onChoose={(plan, cycle) => (plan === "free" ? apply(plan, cycle) : setPending({ plan, cycle }))} />

      {pending && (
        <Card className="mx-auto max-w-lg space-y-3 p-6">
          <p className="text-lg font-bold">Confirm {PLAN_FEATURES[pending.plan].title} ({pending.cycle})</p>
          <p className="text-sm text-slate-600">Includes a 14-day free trial. Recurring payments follow RBI e-mandate rules.</p>
          <div className="grid grid-cols-2 gap-2 text-sm font-semibold">
            <span className="flex min-h-11 items-center gap-2 rounded-xl bg-white p-3 ring-2 ring-indigo-500"><Smartphone className="h-4 w-4" /> UPI AutoPay</span>
            <span className="flex min-h-11 items-center gap-2 rounded-xl bg-white p-3 ring-1 ring-slate-200"><CreditCard className="h-4 w-4" /> Card</span>
          </div>
          <div className="flex gap-2">
            <Button className="min-h-11 flex-1" onClick={() => apply(pending.plan, pending.cycle)}>Start trial (demo)</Button>
            <Button variant="ghost" className="min-h-11" onClick={() => setPending(null)}>Cancel</Button>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle icon={<CreditCard className="h-5 w-5 text-indigo-500" />}>Payment methods</SectionTitle>
          <ul className="space-y-2 text-sm">
            <li className="flex min-h-11 items-center justify-between rounded-xl bg-white/70 px-3 ring-1 ring-white"><span className="flex items-center gap-2"><Smartphone className="h-4 w-4" /> UPI AutoPay · asha@okbank</span><span className="text-xs font-bold text-emerald-600">default</span></li>
            <li className="flex min-h-11 items-center justify-between rounded-xl bg-white/70 px-3 ring-1 ring-white"><span className="flex items-center gap-2"><CreditCard className="h-4 w-4" /> Visa ending 4242</span><span className="text-xs text-slate-400">exp 08/28</span></li>
          </ul>
          <p className="mt-2 text-xs text-slate-400">Sample methods. Card details would never be stored by MediSense.</p>
        </Card>
        <Card className="p-5">
          <SectionTitle icon={<Receipt className="h-5 w-5 text-pink-500" />}>Invoices</SectionTitle>
          <table className="w-full text-sm">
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
          </table>
          <p className="mt-2 text-xs text-slate-400">Prices include GST (assumed). GST invoices would be generated from verified gateway webhooks.</p>
        </Card>
      </div>
    </div>
  );
}
