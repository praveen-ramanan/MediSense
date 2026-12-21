import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  Bot,
  CircleHelp,
  FileText,
  HeartHandshake,
  ListChecks,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { PricingTable } from "@/components/PricingTable";
import { SafetyStatement } from "@/components/SafetyStatement";
import { Card } from "@/components/ui/Card";
import { KNOWN_LIMITS, NO_KNOWN_INTERACTION } from "@/lib/safety";

export default function LandingPage() {
  return (
    <div className="space-y-20">
      {/* Hero */}
      <section className="hero-mesh animate-fade-up relative overflow-hidden rounded-[2rem] p-8 text-white shadow-2xl shadow-indigo-500/30 sm:p-12">
        <div className="blob right-[-3rem] top-[-3rem] h-64 w-64 bg-pink-400" />
        <div className="blob bottom-[-4rem] left-1/4 h-56 w-56 bg-teal-300" style={{ animationDelay: "-5s" }} />
        <div className="relative grid items-center gap-10 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <span className="glass-dark inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" /> Medication safety for Indian families
            </span>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight sm:text-6xl">
              Your family’s medicines,
              <br />
              <span className="bg-gradient-to-r from-yellow-200 via-pink-200 to-teal-200 bg-clip-text text-transparent">
                checked with sources.
              </span>
            </h1>
            <p className="mt-4 max-w-xl text-lg text-white/85">
              Keep every family member’s medicines in one place, get a clear, sourced answer to “can these be taken
              together?”, and a plain-language explanation you can take to your doctor.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/register" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-indigo-700 shadow-lg hover:bg-indigo-50">
                Start free <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/app" className="glass-dark inline-flex min-h-12 items-center gap-2 rounded-xl px-5 text-sm font-bold hover:bg-white/25">
                Open the demo app
              </Link>
            </div>
          </div>
          <div className="glass-dark rounded-3xl p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-white/70">Sample report</p>
            <div className="mt-3 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 p-4">
              <p className="text-xs font-bold uppercase text-white/80">Overall risk</p>
              <p className="text-2xl font-extrabold">High</p>
            </div>
            <div className="mt-3 space-y-2 text-sm">
              <div className="rounded-xl bg-white/15 p-3">
                <p className="font-bold">Warfarin + Aspirin · <span className="text-rose-200">MAJOR</span></p>
                <p className="text-white/80">Bleeding risk adds up. Source and ruleset version shown on every finding.</p>
              </div>
              <div className="rounded-xl bg-white/15 p-3">
                <p className="font-bold">Metformin + Lisinopril</p>
                <p className="text-white/80">{NO_KNOWN_INTERACTION}</p>
              </div>
              <div className="rounded-xl bg-white/15 p-3">
                <p className="font-bold">“Xyzzy” · not assessed</p>
                <p className="text-white/80">Not recognised. Please verify with your pharmacist.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-24">
        <p className="text-center text-sm font-bold uppercase tracking-widest text-pink-500">How it works</p>
        <h2 className="mt-1 text-center text-3xl font-extrabold">Three steps to a clear answer</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            { icon: <ScanLine className="h-6 w-6" />, color: "from-teal-400 to-emerald-500", title: "1. Add or scan medicines", body: "Type names with autocomplete, or scan a prescription. Indian brand names are mapped to their generic ingredients." },
            { icon: <ListChecks className="h-6 w-6" />, color: "from-indigo-500 to-violet-500", title: "2. Confirm the list", body: "You always review what we found before anything is checked. Unsure matches are marked amber, unknown ones red." },
            { icon: <FileText className="h-6 w-6" />, color: "from-pink-500 to-rose-500", title: "3. Get a sourced report", body: "Each finding shows severity, mechanism, evidence and source, with a plain-language explanation and what to ask your doctor." },
          ].map((s) => (
            <Card key={s.title} className="lift p-6">
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow ${s.color}`}>{s.icon}</span>
              <p className="mt-4 text-lg font-bold">{s.title}</p>
              <p className="mt-1 text-sm text-slate-600">{s.body}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: <Users className="h-5 w-5" />, title: "Family profiles", body: "Switch between your own and your parents’ medicines." },
          { icon: <HeartHandshake className="h-5 w-5" />, title: "Caregiver access", body: "Patient-approved access with scopes and an expiry date." },
          { icon: <BellRing className="h-5 w-5" />, title: "Reminders", body: "Dose times, refill alerts and missed-dose alerts to caregivers." },
          { icon: <FileText className="h-5 w-5" />, title: "PDF reports", body: "Take a clean summary to your next doctor visit." },
        ].map((f) => (
          <Card key={f.title} className="lift p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">{f.icon}</span>
            <p className="mt-3 font-bold">{f.title}</p>
            <p className="text-sm text-slate-600">{f.body}</p>
          </Card>
        ))}
      </section>

      {/* Safety */}
      <section id="safety" className="scroll-mt-24">
        <p className="text-center text-sm font-bold uppercase tracking-widest text-teal-600">Safety and disclaimer</p>
        <h2 className="mt-1 text-center text-3xl font-extrabold">The AI explains. It never decides.</h2>
        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          <Card className="p-6">
            <BadgeCheck className="h-7 w-7 text-teal-500" />
            <p className="mt-3 font-bold">Deterministic engine</p>
            <p className="mt-1 text-sm text-slate-600">
              Interactions come from a curated dataset lookup. The same medicines and dataset version always give the same answer.
            </p>
          </Card>
          <Card className="p-6">
            <Bot className="h-7 w-7 text-indigo-500" />
            <p className="mt-3 font-bold">Restricted AI explanation</p>
            <p className="mt-1 text-sm text-slate-600">
              The AI only rewords verified findings, never sees your name, and is blocked from giving dosing or stop/start advice.
            </p>
          </Card>
          <Card className="p-6">
            <ShieldAlert className="h-7 w-7 text-pink-500" />
            <p className="mt-3 font-bold">Honest about gaps</p>
            <p className="mt-1 text-sm text-slate-600">
              We never say “safe”. Pairs not in our data say: “{NO_KNOWN_INTERACTION}” Unrecognised medicines are listed as not assessed.
            </p>
          </Card>
        </div>
        <p className="mt-4 flex items-start gap-2 text-sm text-slate-600">
          <CircleHelp className="mt-0.5 h-4 w-4 shrink-0" /> Known limits: {KNOWN_LIMITS}
        </p>
        <SafetyStatement className="mt-4" />
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-24">
        <p className="text-center text-sm font-bold uppercase tracking-widest text-indigo-500">Pricing</p>
        <h2 className="mt-1 text-center text-3xl font-extrabold">Start free. Upgrade when your family needs it.</h2>
        <div className="mt-8">
          <PricingTable />
        </div>
      </section>

      <section className="hero-mesh relative overflow-hidden rounded-[2rem] p-10 text-center text-white">
        <ShieldCheck className="mx-auto h-10 w-10" />
        <h2 className="mt-3 text-3xl font-extrabold">Your family’s medication record, in one safe place.</h2>
        <Link href="/register" className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-6 text-sm font-bold text-indigo-700">
          Create a free account <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </div>
  );
}
