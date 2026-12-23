"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, CheckCircle2, FlaskConical, Headphones, LayoutDashboard, Loader2, Plus, ScrollText, Users, XCircle } from "lucide-react";
import { ApiError, request, send, type NewRule } from "@/lib/api";
import { errorText } from "@/lib/app/store";
import type { AdminRule, AuditEvent, Plan, Severity } from "@/lib/app/types";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ErrorText, Label, inputClass } from "@/components/ui/Field";
import { SeverityBadge } from "@/components/SeverityBadge";
import { formatInr } from "@/components/PricingTable";
import { useToast } from "@/components/Toaster";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, View: Overview },
  { id: "users", label: "Users", icon: Users, View: UsersTab },
  { id: "rules", label: "Rules & dataset", icon: FlaskConical, View: Rules },
  { id: "support", label: "Support", icon: Headphones, View: Support },
  { id: "audit", label: "Audit log", icon: ScrollText, View: Audit },
  { id: "health", label: "System health", icon: Activity, View: Health },
] as const;
type Tab = (typeof TABS)[number]["id"];

export function AdminConsole() {
  const [tab, setTab] = useState<Tab>("overview");
  const { View } = TABS.find((t) => t.id === tab)!;
  return (
    <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Staff sections" className="flex gap-1 overflow-x-auto lg:flex-col">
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
      <section className="min-w-0"><View /></section>
    </div>
  );
}

/** Loads one admin page. `act` runs a change and then reloads. */
function useAdmin<T>(path: string) {
  const router = useRouter();
  const toast = useToast();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await request<T>(`/admin${path}`));
      setError(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) router.replace("/login?portal=admin");
      else setError(errorText(e));
    }
  }, [path, router]);
  useEffect(() => {
    // The state is set after the request answers, not during the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function act(method: "POST" | "PUT", action: string, body: unknown, done: string) {
    try {
      await send(method, `/admin${action}`, body);
      toast({ tone: "success", title: done, body: "Written to the audit log." });
      return true;
    } catch (e) {
      toast({ tone: "error", title: "Not done", body: errorText(e) });
      return false;
    } finally {
      await load();
    }
  }
  return { data, error, load, act };
}

function Page<T>({ title, intro, source, children }: { title: string; intro?: string; source: { data: T | null; error: string | null }; children: (data: T) => React.ReactNode }) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">{title}</h1>
      {intro && <p className="text-sm text-slate-600">{intro}</p>}
      {source.error && <ErrorText>{source.error}</ErrorText>}
      {source.data ? children(source.data) : !source.error && <Loader2 className="h-6 w-6 animate-spin text-indigo-500" aria-label="Loading" />}
    </div>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string | number; hint: string; tone: string }) {
  return (
    <Card className="p-5">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={cn("mt-1 text-3xl font-extrabold", tone)}>{value}</p>
      <p className="text-xs text-slate-500">{hint}</p>
    </Card>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: { key: string; cells: React.ReactNode[] }[]; empty: string }) {
  if (rows.length === 0) return <Card className="p-6 text-sm text-slate-500">{empty}</Card>;
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-left text-sm">
        <thead className="bg-white/60 text-xs uppercase tracking-wide text-slate-500">
          <tr>{head.map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-white/80">{r.cells.map((c, j) => <td key={j} className="px-4 py-3">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

type OverviewData = { users: number; activeUsers7d: number; checks7d: number; highRisk7d: number; openTickets: number; byPlan: Record<Plan, number>; demoInvoices: number; demoInvoicePaise: number };

function Overview() {
  const source = useAdmin<OverviewData>("/overview");
  return (
    <Page title="Overview" intro="Live counts from the database. Staff never see anyone’s medicines or reports." source={source}>
      {(d) => (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Stat label="Accounts" value={d.users} hint={`${d.byPlan.free} free · ${d.byPlan.premium} premium · ${d.byPlan.family} family`} tone="text-indigo-600" />
          <Stat label="Active users" value={d.activeUsers7d} hint="did something in the last 7 days" tone="text-teal-600" />
          <Stat label="Checks run" value={d.checks7d} hint="last 7 days" tone="text-violet-600" />
          <Stat label="High-risk reports" value={d.highRisk7d} hint="last 7 days" tone="text-rose-600" />
          <Stat label="Open questions" value={d.openTickets} hint="waiting for support" tone="text-amber-700" />
          <Stat label="Demo invoices" value={formatInr(d.demoInvoicePaise)} hint={`${d.demoInvoices} invoice(s), no real money`} tone="text-slate-700" />
        </div>
      )}
    </Page>
  );
}

type AdminUser = { id: string; email: string; role: string; plan: string; profiles: number; status: "active" | "suspended"; joined: string };

function UsersTab() {
  const source = useAdmin<AdminUser[]>("/users");
  return (
    <Page title="Users" intro="Email addresses are masked. Suspending someone logs them out right away and also stops their caregivers’ access." source={source}>
      {(users) => (
        <Table
          empty="No users yet."
          head={["User", "Email", "Role", "Plan", "Profiles", "Joined", "Status", ""]}
          rows={users.map((u) => ({
            key: u.id,
            cells: [
              <span key="id" className="font-mono text-xs">{u.id.slice(0, 6)}</span>,
              <span key="e" data-testid="masked-email">{u.email}</span>,
              u.role === "admin" ? "staff" : "user", u.role === "admin" ? "–" : u.plan, u.profiles, u.joined,
              <span key="s" className={cn("rounded-full px-2 py-0.5 text-xs font-bold", u.status === "active" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800")}>{u.status}</span>,
              u.role !== "admin" && (
                <button key="b" className="min-h-10 rounded-xl px-3 text-xs font-bold text-indigo-600 hover:bg-indigo-50" onClick={() => source.act("PUT", `/users/${u.id}/status`, { status: u.status === "active" ? "suspended" : "active" }, u.status === "active" ? "User suspended" : "User reactivated")}>
                  {u.status === "active" ? "Suspend" : "Reactivate"}
                </button>
              ),
            ],
          }))}
        />
      )}
    </Page>
  );
}

type Golden = { pair: string; expected: Severity; got: Severity | null; pass: boolean };
type RulesData = { version: string; total: number; golden: Golden[]; medicines: string[]; drafts: AdminRule[] };

function Rules() {
  const source = useAdmin<RulesData>("/rules");
  return (
    <Page title="Rules & dataset" intro="An interaction rule goes live only after a second reviewer approves it. Nobody can approve their own draft." source={source}>
      {({ version, total, golden, medicines, drafts }) => {
        const passed = golden.filter((g) => g.pass).length;
        return (
          <>
            <Card className="p-5">
              <p className="font-bold">Rule changes</p>
              <ul className="mt-3 space-y-3">
                {drafts.length === 0 && <li className="text-sm text-slate-500">No changes yet.</li>}
                {drafts.map((d) => (
                  <li key={d.id} data-testid="rule" className="rounded-2xl bg-white/70 p-4 ring-1 ring-white">
                    <div className="flex flex-wrap items-center gap-3">
                      <SeverityBadge severity={d.severity} />
                      <span className="font-bold capitalize">{d.drugA} + {d.drugB}</span>
                      <span className="ml-auto rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold">{d.status}</span>
                      {d.status === "draft" && (d.isMine ? (
                        <span className="text-xs font-semibold text-amber-800">Waiting for a second reviewer</span>
                      ) : (
                        <button onClick={() => source.act("POST", `/rules/${d.id}/approve`, undefined, "Rule approved")} className="min-h-11 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white">Approve</button>
                      ))}
                      {d.status === "approved" && <button onClick={() => source.act("POST", `/rules/${d.id}/publish`, undefined, "Rule published")} className="min-h-11 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white">Publish</button>}
                    </div>
                    <p className="mt-2 text-sm text-slate-700">{d.mechanism}</p>
                    <p className="text-sm text-slate-700"><strong>Guidance:</strong> {d.recommendation}</p>
                    <p className="mt-1 text-xs text-slate-500">Source: {d.source} · by {d.maker}{d.checker ? ` · approved by ${d.checker}` : ""}</p>
                  </li>
                ))}
              </ul>
              <NewRuleForm medicines={medicines} onCreate={(rule) => source.act("POST", "/rules", rule, "Draft saved")} />
            </Card>

            <Card className="p-5">
              <div className="flex flex-wrap items-center gap-3">
                <p className="font-bold">Golden set</p>
                <span data-testid="golden-score" className={cn("rounded-full px-2.5 py-1 text-xs font-bold", passed === golden.length ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800")}>{passed}/{golden.length} pairs pass</span>
                <span className="text-xs text-slate-500 sm:ml-auto">Ruleset {version} · {total} rules in force</span>
              </div>
              <p className="mt-1 text-sm text-slate-600">Every reviewed pair, checked in both orders on the live rules. A rule that would change one of these can’t be published.</p>
              <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {golden.map((g) => (
                  <p key={g.pair} className="flex items-center gap-2 text-sm capitalize">
                    {g.pass ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> : <XCircle className="h-4 w-4 shrink-0 text-rose-500" />}
                    {g.pair} <span className="text-xs text-slate-500">{g.expected}</span>
                  </p>
                ))}
              </div>
            </Card>
          </>
        );
      }}
    </Page>
  );
}

const EMPTY_RULE: NewRule = { drugA: "", drugB: "", severity: "moderate", mechanism: "", recommendation: "", source: "" };

function NewRuleForm({ medicines, onCreate }: { medicines: string[]; onCreate: (rule: NewRule) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [rule, setRule] = useState(EMPTY_RULE);
  const set = (patch: Partial<NewRule>) => setRule((r) => ({ ...r, ...patch }));
  if (!open) return <Button variant="outline" className="mt-4 min-h-11" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Draft a rule</Button>;

  const text = (key: "mechanism" | "recommendation" | "source", label: string) => (
    <div>
      <Label htmlFor={`r-${key}`}>{label}</Label>
      <textarea id={`r-${key}`} rows={key === "source" ? 1 : 2} required className={inputClass} value={rule[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </div>
  );
  return (
    <form
      className="mt-4 space-y-3 rounded-2xl bg-white/60 p-4 ring-1 ring-white"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await onCreate(rule)) { setRule(EMPTY_RULE); setOpen(false); }
      }}
    >
      <datalist id="medicine-names">{medicines.map((m) => <option key={m} value={m} />)}</datalist>
      <div className="grid gap-3 sm:grid-cols-3">
        {(["drugA", "drugB"] as const).map((key, i) => (
          <div key={key}>
            <Label htmlFor={`r-${key}`}>Medicine {i + 1}</Label>
            <input id={`r-${key}`} list="medicine-names" required className={cn(inputClass, "min-h-11")} value={rule[key]} onChange={(e) => set({ [key]: e.target.value })} />
          </div>
        ))}
        <div>
          <Label htmlFor="r-severity">Severity</Label>
          <select id="r-severity" className={cn(inputClass, "min-h-11")} value={rule.severity} onChange={(e) => set({ severity: e.target.value as Severity })}>
            {["contraindicated", "major", "moderate", "minor"].map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      {text("mechanism", "Why it happens")}
      {text("recommendation", "Guidance")}
      {text("source", "Source")}
      <div className="flex gap-2">
        <Button type="submit" className="min-h-11">Save draft</Button>
        <Button type="button" variant="ghost" className="min-h-11" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}

type AdminTicket = { id: string; from: string; subject: string; message: string; status: "open" | "resolved"; reply: string; createdAt: string };

function Support() {
  const source = useAdmin<AdminTicket[]>("/tickets");
  const [replies, setReplies] = useState<Record<string, string>>({});
  return (
    <Page title="Support" intro="Answers appear on the user’s Help page." source={source}>
      {(tickets) => tickets.length === 0 ? <Card className="p-6 text-sm text-slate-500">No questions yet.</Card> : (
        <ul className="space-y-3">
          {tickets.map((t) => (
            <li key={t.id}>
              <Card className="p-5">
                <p className="flex flex-wrap items-center gap-2 font-bold">{t.subject}<span className={cn("rounded-full px-2 py-0.5 text-xs", t.status === "open" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800")}>{t.status}</span></p>
                <p className="text-xs text-slate-500">{t.from} · {new Date(t.createdAt).toLocaleString()}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{t.message}</p>
                {t.status === "resolved" ? <p className="mt-2 whitespace-pre-wrap rounded-xl bg-indigo-50 p-2.5 text-sm">{t.reply}</p> : (
                  <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void source.act("POST", `/tickets/${t.id}/resolve`, { reply: replies[t.id] ?? "" }, "Answer sent"); }}>
                    <input aria-label={`Answer to ${t.subject}`} className={cn(inputClass, "min-h-11 min-w-60 flex-1")} value={replies[t.id] ?? ""} onChange={(e) => setReplies({ ...replies, [t.id]: e.target.value })} />
                    <Button type="submit" className="min-h-11">Answer and close</Button>
                  </form>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

function Audit() {
  const source = useAdmin<AuditEvent[]>("/audit");
  return (
    <Page title="Audit log" intro="The last 200 actions. For patients and caregivers you see what kind of action it was, never which medicine." source={source}>
      {(events) => (
        <Table empty="Nothing logged yet." head={["Time", "Who", "Role", "Action", "Detail"]} rows={events.map((a) => ({ key: a.id, cells: [new Date(a.ts).toLocaleString(), a.actor, a.role, a.action, a.entity || "–"] }))} />
      )}
    </Page>
  );
}

function Health() {
  const source = useAdmin<{ name: string; value: string; ok: boolean }[]>("/health");
  return (
    <Page title="System health" intro="Measured when you open this page." source={source}>
      {(checks) => (
        <div className="grid gap-3 sm:grid-cols-2">
          {checks.map((h) => (
            <Card key={h.name} className="flex flex-wrap items-center gap-3 p-4">
              <span className={cn("h-3 w-3 rounded-full", h.ok ? "bg-emerald-500" : "bg-amber-500")} />
              <span className="font-semibold">{h.name}</span>
              <span className="ml-auto text-right text-sm text-slate-600">{h.value}</span>
            </Card>
          ))}
        </div>
      )}
    </Page>
  );
}
