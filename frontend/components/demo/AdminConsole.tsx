"use client";

import { useMemo, useState } from "react";
import { Activity, BookOpen, CheckCircle2, CreditCard, FileClock, FlaskConical, Headphones, LayoutDashboard, ScrollText, Users, XCircle } from "lucide-react";
import { useDemo } from "@/lib/demo/store";
import { approveRule, isError, publishRule } from "@/lib/demo/actions";
import { RULESET_VERSION, runGoldenSet } from "@/lib/demo/engine";
import { Card } from "@/components/ui/Card";
import { SeverityBadge } from "@/components/SeverityBadge";
import { useToast } from "@/components/Toaster";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "users", label: "Users", icon: Users },
  { id: "subscriptions", label: "Subscriptions", icon: CreditCard },
  { id: "rules", label: "Rules & datasets", icon: FlaskConical },
  { id: "audit", label: "Audit logs", icon: ScrollText },
  { id: "content", label: "Content", icon: BookOpen },
  { id: "support", label: "Support", icon: Headphones },
  { id: "health", label: "System health", icon: Activity },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Masks an email for admin views: "asha@example.com" -> "a***@e******.com". */
export function maskEmail(email: string) {
  const [user, domain = ""] = email.split("@");
  const dot = domain.lastIndexOf(".");
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : "";
  return `${user.slice(0, 1)}***@${host.slice(0, 1)}${"*".repeat(Math.max(host.length - 1, 1))}${tld}`;
}

const DEMO_USERS = [
  { id: "u-1042", email: "asha.kumar@example.com", plan: "family", profiles: 3, status: "active", joined: "2026-11-30" },
  { id: "u-1043", email: "vikram.r@example.in", plan: "free", profiles: 1, status: "active", joined: "2026-12-02" },
  { id: "u-1051", email: "priya.s@example.com", plan: "premium", profiles: 2, status: "active", joined: "2026-12-07" },
  { id: "u-1060", email: "test.account@example.org", plan: "free", profiles: 1, status: "suspended", joined: "2026-12-10" },
];

const TICKETS = [
  { id: "T-311", subject: "Scan did not read my prescription", priority: "normal", age: "2 h" },
  { id: "T-309", subject: "Charged twice for Premium", priority: "high", age: "5 h" },
  { id: "T-302", subject: "Please delete my account and data", priority: "high", age: "1 d" },
];

const HEALTH = [
  { name: "API p95 latency", value: "182 ms", ok: true },
  { name: "Interaction engine", value: RULESET_VERSION, ok: true },
  { name: "OCR queue", value: "3 jobs, 4 s avg", ok: true },
  { name: "AI explanation (feature flag)", value: "off, template fallback", ok: true },
  { name: "Reminder delivery (24 h)", value: "97.8 %", ok: false },
  { name: "Backups", value: "last 02:00 IST", ok: true },
];

export function AdminConsole() {
  const [tab, setTab] = useState<Tab>("overview");
  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <nav aria-label="Admin sections" className="flex gap-1 overflow-x-auto lg:flex-col">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            aria-current={tab === id ? "page" : undefined}
            className={cn("flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-semibold", tab === id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-white/70")}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </nav>
      <section>
        {tab === "overview" && <Overview />}
        {tab === "users" && <UsersTab />}
        {tab === "subscriptions" && <Subscriptions />}
        {tab === "rules" && <Rules />}
        {tab === "audit" && <Audit />}
        {tab === "content" && <Content />}
        {tab === "support" && <Support />}
        {tab === "health" && <Health />}
      </section>
    </div>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint: string; tone: string }) {
  return (
    <Card className="p-5">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={cn("mt-1 text-3xl font-extrabold", tone)}>{value}</p>
      <p className="text-xs text-slate-500">{hint}</p>
    </Card>
  );
}

function Overview() {
  const [state] = useDemo();
  const high = state.reports.filter((r) => r.overall === "high").length;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">Overview</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Weekly active users" value="1,284" hint="sample figure" tone="text-indigo-600" />
        <Stat label="Checks run (7 d)" value="3,902" hint="sample figure" tone="text-teal-600" />
        <Stat label="High-risk reports" value={String(high)} hint="from this demo account" tone="text-rose-600" />
        <Stat label="Paid conversion" value="6.1 %" hint="sample figure, spec target 5 %" tone="text-violet-600" />
      </div>
      <Card className="p-5 text-sm text-slate-600">
        Everything on this console is sample data. Users, revenue and health numbers are made up for the demo. Only the rules,
        reports and audit entries come from this browser’s demo store.
      </Card>
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-left text-sm">
        <thead className="bg-white/60 text-xs uppercase tracking-wide text-slate-500">
          <tr>{head.map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-white/80">{r.map((c, j) => <td key={j} className="px-4 py-3">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function UsersTab() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Users</h1>
      <p className="text-sm text-slate-600">Identifiers are masked. Opening health data needs a support ticket and is written to the audit log.</p>
      <Table
        head={["User", "Email", "Plan", "Profiles", "Status", "Joined"]}
        rows={DEMO_USERS.map((u) => [
          <span key="id" className="font-mono text-xs">{u.id}</span>,
          <span key="e" data-testid="masked-email">{maskEmail(u.email)}</span>,
          u.plan, u.profiles,
          <span key="s" className={cn("rounded-full px-2 py-0.5 text-xs font-bold", u.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700")}>{u.status}</span>,
          u.joined,
        ])}
      />
    </div>
  );
}

function Subscriptions() {
  const [state] = useDemo();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Subscriptions</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="MRR" value="₹1.9 L" hint="sample figure" tone="text-teal-600" />
        <Stat label="Trials ending (7 d)" value="42" hint="sample figure" tone="text-amber-600" />
        <Stat label="Failed payments" value="7" hint="sample figure" tone="text-rose-600" />
      </div>
      <Table
        head={["Invoice", "Date", "Plan", "Amount", "Status"]}
        rows={state.invoices.map((i) => [i.id, i.date, i.plan, `₹${(i.amountPaise / 100).toLocaleString("en-IN")}`, i.status])}
      />
    </div>
  );
}

const REVIEWERS = ["Dr. Meera (clinical admin)", "Rahul (super admin)"];

function Rules() {
  const [state, update] = useDemo();
  const toast = useToast();
  const [actingAs, setActingAs] = useState(REVIEWERS[0]);
  const golden = useMemo(() => runGoldenSet(), []);
  const passed = golden.filter((g) => g.pass).length;

  function act(kind: "approve" | "publish", id: string) {
    let fail: string | null = null;
    const now = new Date().toISOString();
    update((s) => {
      const r = kind === "approve" ? approveRule(s, id, actingAs, now) : publishRule(s, id, now);
      if (isError(r)) { fail = r.error; return s; }
      return r;
    });
    if (fail) toast({ tone: "error", title: "Not allowed", body: fail });
    else toast({ tone: "success", title: kind === "approve" ? "Rule approved" : "Rule published", body: "Written to the audit log." });
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">Rules & datasets</h1>
      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-bold">Rule changes need two people</p>
          <label className="ml-auto flex items-center gap-2 text-sm">
            Acting as
            <select value={actingAs} onChange={(e) => setActingAs(e.target.value)} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3">
              {REVIEWERS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
        </div>
        <p className="mt-1 text-sm text-slate-600">The author of a rule cannot approve it. Try approving as Dr. Meera, then switch to Rahul.</p>
        <ul className="mt-4 space-y-3">
          {state.ruleDrafts.map((d) => (
            <li key={d.id} data-testid={`rule-${d.id}`} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/70 p-4 ring-1 ring-white">
              <SeverityBadge severity={d.severity} />
              <span className="font-bold capitalize">{d.drugA} + {d.drugB}</span>
              <span className="text-xs text-slate-500">{d.source} · by {d.maker}{d.checker ? ` · checked by ${d.checker}` : ""}</span>
              <span className="ml-auto rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold">{d.status}</span>
              {d.status === "draft" && <button onClick={() => act("approve", d.id)} className="min-h-11 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white">Approve</button>}
              {d.status === "approved" && <button onClick={() => act("publish", d.id)} className="min-h-11 rounded-xl bg-teal-600 px-4 text-sm font-bold text-white">Publish</button>}
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-5">
        <div className="flex items-center gap-3">
          <p className="font-bold">Golden set</p>
          <span data-testid="golden-score" className={cn("rounded-full px-2.5 py-1 text-xs font-bold", passed === golden.length ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700")}>
            {passed}/{golden.length} pairs pass
          </span>
          <span className="ml-auto text-xs text-slate-500">Ruleset {RULESET_VERSION} · each pair checked in both orders</span>
        </div>
        <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {golden.map((g) => (
            <p key={g.pair} className="flex items-center gap-2 text-sm capitalize">
              {g.pass ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <XCircle className="h-4 w-4 text-rose-500" />}
              {g.pair} <span className="text-xs text-slate-400">{g.expected}</span>
            </p>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Audit() {
  const [state] = useDemo();
  return (
    <div className="space-y-4">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold"><FileClock className="h-6 w-6" /> Audit logs</h1>
      <p className="text-sm text-slate-600">Append-only. Every action in this demo writes an entry.</p>
      <Table head={["Time", "Actor", "Role", "Action", "Entity"]} rows={state.audit.map((a) => [new Date(a.ts).toLocaleString("en-IN"), a.actor, a.role, a.action, a.entity])} />
    </div>
  );
}

function Content() {
  const items = [
    { title: "Safety statement", status: "locked", note: "Legal wording, changes need legal sign-off" },
    { title: "When to seek professional help", status: "needs clinical review", note: "Demo symptom list" },
    { title: "Pricing page copy", status: "draft", note: "Prices are proposals" },
  ];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Content</h1>
      <Table head={["Block", "Status", "Note"]} rows={items.map((i) => [i.title, i.status, i.note])} />
    </div>
  );
}

function Support() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Support queue</h1>
      <Table head={["Ticket", "Subject", "Priority", "Age"]} rows={TICKETS.map((t) => [t.id, t.subject, <span key="p" className={t.priority === "high" ? "font-bold text-rose-600" : ""}>{t.priority}</span>, t.age])} />
    </div>
  );
}

function Health() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">System health</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        {HEALTH.map((h) => (
          <Card key={h.name} className="flex items-center gap-3 p-4">
            <span className={cn("pulse-dot h-3 w-3 rounded-full", h.ok ? "bg-emerald-500" : "bg-amber-500")} />
            <span className="font-semibold">{h.name}</span>
            <span className="ml-auto text-sm text-slate-500">{h.value}</span>
          </Card>
        ))}
      </div>
      <p className="text-xs text-slate-500">Sample values. A real deployment would read these from monitoring.</p>
    </div>
  );
}
