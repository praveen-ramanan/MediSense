"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, HeartHandshake, History, Plus, ShieldCheck, Trash2, UserRound, Users, X } from "lucide-react";
import { errorText, useApp } from "@/lib/app/store";
import { api } from "@/lib/api";
import { PLAN_LIMITS } from "@/lib/plans";
import { SCOPE_LABELS } from "@/components/app/labels";
import { ageFromDob } from "@/lib/app/selectors";
import type { ConsentKey, Profile, Scope } from "@/lib/app/types";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ErrorText, Label, inputClass } from "@/components/ui/Field";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/app/PageHeader";
import { Toggle } from "@/components/app/Reminders";
import { passwordProblem } from "@/lib/app/validation";
import { useToast } from "@/components/Toaster";
import { dayKey } from "@/lib/schedule";
import { cn } from "@/lib/utils";

const CONSENT_LABELS: Record<ConsentKey, string> = {
  account: "Account and terms",
  healthData: "Store my health data",
  aiExplanation: "AI plain-language explanations",
  aiChat: "AI reads my chat questions",
  caregiverAccess: "Allow caregiver access",
  communications: "Product emails",
};

export function ProfilePage() {
  const toast = useToast();
  const { profile, run } = useApp();
  const save = async (patch: Parameters<typeof api.updateProfile>[1]) => {
    if (await run(() => api.updateProfile(profile.id, patch))) toast({ tone: "success", title: "Saved" });
  };

  return (
    <div className="space-y-6">
      <PageHeader kicker="Account" title="Profile & privacy">Personal and medical details, family profiles, caregiver access and your data rights.</PageHeader>
      {profile.access.isOwner && (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <PersonalCard key={profile.id} profile={profile} onSave={save} />
            <MedicalCard key={`${profile.id}-med`} profile={profile} onSave={save} />
          </div>
          <CaregiverCard key={`${profile.id}-care`} />
        </>
      )}
      <FamilyCard />
      <PrivacyCard />
    </div>
  );
}

function PersonalCard({ profile, onSave }: { profile: Profile; onSave: (p: Partial<Profile>) => void }) {
  const [name, setName] = useState(profile.name);
  const [dob, setDob] = useState(profile.dob);
  const [sex, setSex] = useState(profile.sex);
  const age = ageFromDob(dob, new Date());
  return (
    <Card className="p-5">
      <SectionTitle icon={<UserRound className="h-5 w-5 text-indigo-500" />}>Personal information</SectionTitle>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave({ name: name.trim(), dob, sex }); }}>
        <div className="flex items-center gap-3">
          <Avatar id={profile.id} name={name || "?"} size="lg" />
          <div>
            <p className="font-bold">{profile.isManaged ? `Managed profile · ${profile.relation ?? "family"}` : "Your own profile"}</p>
            {age !== null && <p className="text-sm text-slate-500">{age} years old</p>}
          </div>
        </div>
        <div><Label htmlFor="p-name">Name</Label><input id="p-name" className={cn(inputClass, "min-h-11")} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label htmlFor="p-dob">Date of birth</Label><input id="p-dob" type="date" className={cn(inputClass, "min-h-11")} value={dob} onChange={(e) => setDob(e.target.value)} /></div>
          <div>
            <Label htmlFor="p-sex">Sex</Label>
            <select id="p-sex" className={cn(inputClass, "min-h-11")} value={sex} onChange={(e) => setSex(e.target.value as Profile["sex"])}>
              {["female", "male", "other", "unspecified"].map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <Button type="submit" className="min-h-11">Save</Button>
      </form>
    </Card>
  );
}

function TagEditor({ label, values, onChange, color }: { label: string; values: string[]; onChange: (v: string[]) => void; color: string }) {
  const [draft, setDraft] = useState("");
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-1.5">
        {values.map((v) => (
          <span key={v} className={cn("inline-flex items-center gap-1 rounded-full py-1 pl-3 pr-1 text-sm font-semibold ring-1", color)}>
            {v}
            <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))} className="rounded-full p-1 hover:bg-black/10"><X className="h-3.5 w-3.5" /></button>
          </span>
        ))}
      </div>
      <input
        aria-label={`Add ${label.toLowerCase()}`}
        className={cn(inputClass, "mt-2 min-h-11")}
        value={draft}
        placeholder="Type and press Enter"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            const v = draft.trim();
            if (v && !values.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...values, v]);
            setDraft("");
          }
        }}
      />
    </div>
  );
}

function MedicalCard({ profile, onSave }: { profile: Profile; onSave: (p: Partial<Profile>) => void }) {
  const [conditions, setConditions] = useState(profile.conditions);
  const [allergies, setAllergies] = useState(profile.allergies);
  return (
    <Card className="p-5">
      <SectionTitle icon={<HeartHandshake className="h-5 w-5 text-pink-500" />}>Medical profile</SectionTitle>
      <div className="space-y-4">
        <TagEditor label="Conditions" values={conditions} onChange={setConditions} color="bg-violet-100 text-violet-800 ring-violet-200" />
        <TagEditor label="Allergies" values={allergies} onChange={setAllergies} color="bg-rose-100 text-rose-800 ring-rose-200" />
        <p className="text-xs text-slate-500">Self-reported. Recorded, but not yet checked against medicines.</p>
        <Button className="min-h-11" onClick={() => onSave({ conditions, allergies })}>Save</Button>
      </div>
    </Card>
  );
}

function FamilyCard() {
  const toast = useToast();
  const { state, profile: active, setActiveProfile, mutate, run } = useApp();
  const own = state.profiles.filter((p) => p.access.isOwner);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("Mother");
  const [dob, setDob] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const limit = PLAN_LIMITS[state.plan].profiles;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    try {
      const { id } = await mutate(() => api.addProfile({ name, dob, relation }));
      setActiveProfile(id);
      toast({ tone: "success", title: `${name.trim()} added`, body: "You are now viewing this profile." });
      setName(""); setDob(""); setError(null);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <Card id="new-profile" className="scroll-mt-24 p-5">
      <SectionTitle icon={<Users className="h-5 w-5 text-teal-500" />}>Family profiles <span className="text-sm font-normal text-slate-500">({own.length} of {limit} on {state.plan})</span></SectionTitle>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <ul className="space-y-2">
          {own.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/70 p-3 ring-1 ring-white">
              <Avatar id={p.id} name={p.name} />
              <div className="min-w-0 flex-1">
                <p className="font-bold">{p.name}</p>
                <p className="text-xs text-slate-500">{p.isManaged ? `Managed · ${p.relation ?? "family"}` : "You"} · {state.medications.filter((m) => m.profileId === p.id && m.status === "current").length} medicines</p>
              </div>
              {p.id === active.id ? (
                <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-700">Viewing</span>
              ) : (
                <button className="min-h-11 rounded-xl px-3 text-sm font-semibold text-indigo-600 hover:bg-indigo-50" onClick={() => setActiveProfile(p.id)}>Switch</button>
              )}
              {p.isManaged && (confirmDelete === p.id ? (
                <span className="flex items-center gap-1">
                  <button className="min-h-11 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white" onClick={async () => { setConfirmDelete(null); if (await run(() => api.deleteProfile(p.id))) toast({ tone: "info", title: `${p.name} deleted`, body: "Medicines, reports and reminders were deleted too." }); }}>Delete all data</button>
                  <button className="min-h-11 rounded-xl px-2 text-xs font-semibold" onClick={() => setConfirmDelete(null)}>Cancel</button>
                </span>
              ) : (
                <button aria-label={`Delete ${p.name}`} className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600" onClick={() => setConfirmDelete(p.id)}><Trash2 className="h-4 w-4" /></button>
              ))}
            </li>
          ))}
        </ul>
        <form onSubmit={add} className="space-y-3 rounded-2xl bg-white/60 p-4 ring-1 ring-white">
          <p className="font-bold">Add a managed profile</p>
          <div><Label htmlFor="f-name">Name</Label><input id="f-name" className={cn(inputClass, "min-h-11")} value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="f-rel">Relation</Label><select id="f-rel" className={cn(inputClass, "min-h-11")} value={relation} onChange={(e) => setRelation(e.target.value)}>{["Mother", "Father", "Spouse", "Child", "Grandparent", "Other"].map((r) => <option key={r}>{r}</option>)}</select></div>
            <div><Label htmlFor="f-dob">Date of birth</Label><input id="f-dob" type="date" className={cn(inputClass, "min-h-11")} value={dob} onChange={(e) => setDob(e.target.value)} /></div>
          </div>
          <p className="text-xs text-slate-500">Only add someone who agreed to it, or whose lawful guardian you are.</p>
          {error && <ErrorText>{error}</ErrorText>}
          <Button type="submit" className="min-h-11 w-full"><Plus className="h-4 w-4" /> Add profile</Button>
        </form>
      </div>
    </Card>
  );
}

function inMonths(months: number) {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return dayKey(d);
}

function CaregiverCard() {
  const { state, profile, mutate, run } = useApp();
  const grants = state.grants.filter((g) => g.profileId === profile.id);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [scopes, setScopes] = useState<Scope[]>(["view"]);
  const [expires, setExpires] = useState(() => inMonths(6));
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ name: string; email: string; code: string } | null>(null);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const { code } = await mutate(() => api.invite(profile.id, { name, email, scopes, expiresAt: expires }));
      setCreated({ name: name.trim(), email: email.trim(), code });
      setName(""); setEmail("");
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <Card className="p-5">
      <SectionTitle icon={<HeartHandshake className="h-5 w-5 text-violet-500" />}>Caregiver access for {profile.name}</SectionTitle>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div>
          {created && (
            <div role="status" className="mb-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950">
              <p className="font-bold">Give this code to {created.name}</p>
              <p className="my-1 font-mono text-2xl font-extrabold tracking-widest" data-testid="invite-code">{created.code}</p>
              <p>They log in as {created.email}, open the caregiver dashboard and type it in. It is shown only once.</p>
            </div>
          )}
          {grants.length === 0 ? <p className="text-sm text-slate-500">Nobody else can see this profile.</p> : (
            <ul className="space-y-2">
              {grants.map((g) => (
                <li key={g.id} className="rounded-2xl bg-white/70 p-3 ring-1 ring-white">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="flex-1 font-bold">{g.caregiverName} <span className="text-xs font-normal text-slate-500">{g.caregiverEmail}</span></p>
                    <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold", { active: "bg-emerald-100 text-emerald-700", pending: "bg-amber-100 text-amber-800", revoked: "bg-slate-200 text-slate-600", declined: "bg-slate-200 text-slate-600", expired: "bg-slate-200 text-slate-600" }[g.status])}>{g.status}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{g.scopes.map((s) => SCOPE_LABELS[s]).join(" · ")} · until {g.expiresAt}</p>
                  <div className="mt-2 flex gap-2">
                    {(g.status === "active" || g.status === "pending") && <Button variant="outline" className="min-h-10 px-3 text-xs text-rose-600" onClick={() => run(() => api.revokeGrant(g.id))}>Revoke now</Button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <form onSubmit={invite} className="space-y-3 rounded-2xl bg-white/60 p-4 ring-1 ring-white">
          <p className="font-bold">Invite a caregiver</p>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="c-name">Name</Label><input id="c-name" className={cn(inputClass, "min-h-11")} value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><Label htmlFor="c-email">Email</Label><input id="c-email" type="email" className={cn(inputClass, "min-h-11")} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(SCOPE_LABELS) as Scope[]).map((s) => (
              <button key={s} type="button" disabled={s === "view"} aria-pressed={scopes.includes(s)} onClick={() => setScopes(scopes.includes(s) ? scopes.filter((x) => x !== s) : [...scopes, s])} className={cn("min-h-10 rounded-full px-3 text-xs font-semibold", scopes.includes(s) ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600")}>
                {SCOPE_LABELS[s]}
              </button>
            ))}
          </div>
          <div><Label htmlFor="c-exp">Access expires</Label><input id="c-exp" type="date" className={cn(inputClass, "min-h-11")} value={expires} onChange={(e) => setExpires(e.target.value)} /></div>
          {error && <ErrorText>{error}</ErrorText>}
          <Button type="submit" className="min-h-11 w-full">Create invite code</Button>
        </form>
      </div>
    </Card>
  );
}

function PrivacyCard() {
  const router = useRouter();
  const toast = useToast();
  const { state, run } = useApp();
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function exportData() {
    try {
      const blob = new Blob([JSON.stringify(await api.exportAccount(), null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "medisense-my-data.json";
      a.click();
      URL.revokeObjectURL(url);
      toast({ tone: "success", title: "Your data was downloaded" });
    } catch (e) {
      toast({ tone: "error", title: errorText(e) });
    }
  }

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.deleteAccount(deletePassword);
      toast({ tone: "info", title: "Your account and all its data were deleted" });
      router.replace("/");
    } catch (err) {
      setDeleteError(errorText(err));
    }
  }

  return (
    <Card id="privacy" className="scroll-mt-24 p-5">
      <SectionTitle icon={<ShieldCheck className="h-5 w-5 text-emerald-500" />}>Privacy centre</SectionTitle>
      <div className="grid gap-6 lg:grid-cols-3">
        <div>
          <p className="mb-2 text-sm font-bold">Consents</p>
          {(Object.keys(CONSENT_LABELS) as ConsentKey[]).map((k) => (
            <div key={k}>
              <Toggle label={CONSENT_LABELS[k]} checked={state.consents[k]?.granted ?? false} disabled={k === "account"} onChange={(v) => run(() => api.setConsent(k, v))} />
              <p className="-mt-1 mb-1 text-[11px] text-slate-400">{state.consents[k]?.granted ? "Given" : "Not given"} {state.consents[k] && new Date(state.consents[k].at).toLocaleDateString()}</p>
            </div>
          ))}
        </div>
        <div>
          <p className="mb-2 flex items-center gap-1 text-sm font-bold"><History className="h-4 w-4" /> Who accessed what</p>
          <ul className="max-h-72 space-y-1.5 overflow-y-auto text-xs">
            {state.audit.map((a) => (
              <li key={a.id} className="rounded-xl bg-white/70 px-3 py-2 ring-1 ring-white">
                <span className="font-semibold">{a.actor}</span> ({a.role}) {a.action}{a.entity && <span className="text-slate-500"> · {a.entity}</span>}
                <span className="block text-slate-400">{new Date(a.ts).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-3">
          <p className="text-sm font-bold">Your data rights</p>
          <Button variant="outline" className="min-h-11 w-full" onClick={exportData}><Download className="h-4 w-4" /> Export my data (JSON)</Button>
          <ChangePassword />
          <form onSubmit={deleteAccount} className="rounded-2xl border border-rose-200 bg-rose-50 p-3">
            <p className="text-sm font-bold text-rose-800">Delete account</p>
            <p className="text-xs text-rose-700">Deletes all your profiles, medicines, reports and reminders right away. This can’t be undone.</p>
            <input type="password" autoComplete="current-password" aria-label="Your password, to delete the account" placeholder="Your password" className={cn(inputClass, "mt-2 min-h-11")} value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} />
            {deleteError && <p role="alert" className="mt-1 text-xs font-semibold text-rose-700">{deleteError}</p>}
            <Button type="submit" className="mt-2 min-h-11 w-full bg-none bg-rose-600" disabled={!deletePassword}>
              <Trash2 className="h-4 w-4" /> Delete my account
            </Button>
          </form>
        </div>
      </div>
    </Card>
  );
}

function ChangePassword() {
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(next);
    if (problem) return setError(problem);
    try {
      await api.changePassword(current, next);
      toast({ tone: "success", title: "Password changed", body: "Other devices were logged out." });
      setCurrent(""); setNext(""); setError(null);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-2xl bg-white/60 p-3 ring-1 ring-white">
      <p className="text-sm font-bold">Change password</p>
      <input type="password" autoComplete="current-password" aria-label="Current password" placeholder="Current password" className={cn(inputClass, "min-h-11")} value={current} onChange={(e) => setCurrent(e.target.value)} />
      <input type="password" autoComplete="new-password" aria-label="New password" placeholder="New password" className={cn(inputClass, "min-h-11")} value={next} onChange={(e) => setNext(e.target.value)} />
      {error && <p role="alert" className="text-xs font-semibold text-rose-700">{error}</p>}
      <Button type="submit" variant="outline" className="min-h-11 w-full" disabled={!current || !next}>Change password</Button>
    </form>
  );
}
