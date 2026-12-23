"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BellRing,
  ChevronDown,
  Contrast,
  CreditCard,
  FileText,
  Eye,
  HeartHandshake,
  Home,
  LifeBuoy,
  LogOut,
  MapPin,
  MessageCircleQuestion,
  Pill,
  ScanLine,
  ShieldCheck,
  Type,
  UserRound,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { Avatar } from "@/components/Avatar";
import { ReminderWatcher } from "@/components/app/ReminderWatcher";
import { SafetyStatement } from "@/components/SafetyStatement";
import { useApp } from "@/lib/app/store";
import { api } from "@/lib/api";
import { SCOPE_LABELS } from "@/components/app/labels";
import type { Profile } from "@/lib/app/types";
import { usePrefs } from "@/lib/prefs";
import { useToast } from "@/components/Toaster";
import { cn } from "@/lib/utils";

const PRIMARY = [
  { href: "/app", label: "Home", icon: Home, exact: true },
  { href: "/app/medications", label: "Medicines", icon: Pill },
  { href: "/app/prescriptions/new", label: "Scan", icon: ScanLine, center: true },
  { href: "/app/reports", label: "Reports", icon: FileText },
  { href: "/app/reminders", label: "Reminders", icon: BellRing },
];

const SECONDARY = [
  { href: "/app/assistant", label: "Ask MediSense", icon: MessageCircleQuestion },
  { href: "/app/pharmacies", label: "Nearby pharmacies", icon: MapPin },
  { href: "/care", label: "Caregiver dashboard", icon: HeartHandshake },
  { href: "/app/profile", label: "Profile & privacy", icon: UserRound },
  { href: "/app/billing", label: "Plan (demo billing)", icon: CreditCard },
  { href: "/app/help", label: "Help", icon: LifeBuoy },
];

export function profileLabel(p: Profile) {
  if (!p.access.isOwner) return `Shared by ${p.access.ownerName}`;
  return p.isManaged ? `Managed · ${p.relation ?? "family"}` : "You";
}

function isActive(pathname: string, href: string, exact?: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/app";
  return (
    <div className="flex min-h-screen flex-col">
      <ReminderWatcher />
      <div className="flex flex-1">
        <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-white/60 bg-white/50 p-4 backdrop-blur-xl lg:flex">
          <Logo href="/" />
          <nav className="mt-8 space-y-1" aria-label="Main">
            {PRIMARY.map(({ href, label, icon: Icon, exact, center }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(pathname, href, exact) ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition",
                  isActive(pathname, href, exact)
                    ? "bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow"
                    : center
                      ? "bg-pink-50 text-pink-600 hover:bg-pink-100"
                      : "text-slate-600 hover:bg-white/80"
                )}
              >
                <Icon className="h-5 w-5" /> {label}
              </Link>
            ))}
          </nav>
          <p className="mb-1 mt-6 px-3 text-[11px] font-bold uppercase tracking-widest text-slate-400">More</p>
          <nav className="space-y-1" aria-label="More">
            {SECONDARY.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(pathname, href) ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold",
                  isActive(pathname, href) ? "bg-indigo-100 text-indigo-700" : "text-slate-600 hover:bg-white/80"
                )}
              >
                <Icon className="h-5 w-5" /> {label}
              </Link>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 lg:pb-10">
            <SharedProfileNote />
            {children}
          </main>
          <footer className="border-t border-white/50 bg-white/40 px-4 py-4 pb-24 backdrop-blur-xl lg:pb-4">
            <SafetyStatement variant="footer" className="mx-auto max-w-6xl" />
          </footer>
        </div>
      </div>

      {/* Mobile bottom tab bar */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-white/70 bg-white/80 backdrop-blur-xl lg:hidden" aria-label="Main">
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {PRIMARY.map(({ href, label, icon: Icon, exact, center }) => {
            const active = isActive(pathname, href, exact);
            return (
              <li key={href} className="flex justify-center">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn("flex min-h-14 min-w-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold", active ? "text-indigo-600" : "text-slate-500")}
                >
                  {center ? (
                    <span className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-violet-600 text-white shadow-lg shadow-pink-500/40 ring-4 ring-white">
                      <Icon className="h-6 w-6" />
                    </span>
                  ) : (
                    <Icon className="h-5 w-5" />
                  )}
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

/** Shown while a caregiver looks at a profile that belongs to someone else. */
function SharedProfileNote() {
  const { profile } = useApp();
  if (profile.access.isOwner) return null;
  return (
    <p className="no-print mb-5 flex items-start gap-2 rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
      <Eye className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        You are looking at <strong>{profile.name}</strong>’s profile, shared by {profile.access.ownerName} until {profile.access.expiresAt}. You can:{" "}
        {profile.access.scopes.map((x) => SCOPE_LABELS[x].toLowerCase()).join(", ")}.
      </span>
    </p>
  );
}

function useClickOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function TopBar() {
  const toast = useToast();
  const { state, profile, setActiveProfile, run, logout } = useApp();
  const [prefs, setPrefs] = usePrefs();
  const [menu, setMenu] = useState<null | "profile" | "bell" | "account">(null);
  const close = useCallback(() => setMenu(null), []);
  const ref = useClickOutside(menu !== null, close);
  const unread = state.notifications.filter((n) => !n.read).length;

  return (
    <header ref={ref} className="no-print sticky top-0 z-30 border-b border-white/60 bg-white/50 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2.5">
        <div className="lg:hidden">
          <Logo href="/" subtitle={false} />
        </div>

        {/* Profile switcher */}
        <div className="relative ml-auto lg:ml-0">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={menu === "profile"}
            onClick={() => setMenu(menu === "profile" ? null : "profile")}
            className="flex min-h-11 items-center gap-2 rounded-2xl bg-white/70 px-2 pr-3 ring-1 ring-white hover:bg-white"
          >
            <Avatar id={profile.id} name={profile.name} size="sm" />
            <span className="hidden text-left leading-tight sm:block">
              <span className="block text-sm font-bold">{profile.name}</span>
              <span className="block text-[11px] text-slate-500">{profileLabel(profile)}</span>
            </span>
            <ChevronDown className="h-4 w-4 text-slate-400" />
          </button>
          {menu === "profile" && (
            <div role="menu" className="absolute left-0 mt-2 w-72 rounded-2xl bg-white p-2 shadow-2xl ring-1 ring-slate-200">
              <p className="px-2 py-1 text-[11px] font-bold uppercase tracking-widest text-slate-400">Switch profile</p>
              {state.profiles.map((p) => (
                <button
                  key={p.id}
                  role="menuitemradio"
                  aria-checked={p.id === profile.id}
                  onClick={() => {
                    setActiveProfile(p.id);
                    close();
                    toast({ tone: "info", title: `Now viewing ${p.name}` });
                  }}
                  className={cn("flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-indigo-50", p.id === profile.id && "bg-indigo-50")}
                >
                  <Avatar id={p.id} name={p.name} size="sm" />
                  <span className="flex-1">
                    <span className="block text-sm font-semibold">{p.name}</span>
                    <span className="block text-xs text-slate-500">{profileLabel(p)}</span>
                  </span>
                </button>
              ))}
              <Link href="/app/profile#new-profile" onClick={close} className="mt-1 flex min-h-11 items-center rounded-xl px-2 text-sm font-semibold text-indigo-600 hover:bg-indigo-50">
                + Add a family profile
              </Link>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 lg:ml-auto">
          <IconToggle label="Large text" active={prefs.largeText} onClick={() => setPrefs({ ...prefs, largeText: !prefs.largeText })}>
            <Type className="h-5 w-5" />
          </IconToggle>
          <IconToggle label="High contrast" active={prefs.highContrast} onClick={() => setPrefs({ ...prefs, highContrast: !prefs.highContrast })}>
            <Contrast className="h-5 w-5" />
          </IconToggle>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              aria-label={`Notifications, ${unread} unread`}
              aria-expanded={menu === "bell"}
              onClick={() => setMenu(menu === "bell" ? null : "bell")}
              className="relative flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-white/80"
            >
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{unread}</span>
              )}
            </button>
            {menu === "bell" && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white p-2 shadow-2xl ring-1 ring-slate-200">
                <div className="flex items-center justify-between px-2 py-1">
                  <p className="text-sm font-bold">Notifications</p>
                  <button className="text-xs font-semibold text-indigo-600" onClick={() => run(api.markAllRead)}>Mark all read</button>
                </div>
                {state.notifications.length === 0 && <p className="p-3 text-sm text-slate-500">Nothing new.</p>}
                <ul className="max-h-80 space-y-1 overflow-y-auto">
                  {state.notifications.map((n) => (
                    <li key={n.id} className={cn("rounded-xl p-2.5 text-sm", !n.read && "bg-indigo-50/70")}>
                      <p className="flex items-center gap-2 font-semibold">
                        <span className={cn("h-2 w-2 rounded-full", { danger: "bg-rose-500", warning: "bg-amber-500", info: "bg-sky-500", success: "bg-emerald-500" }[n.tone])} />
                        {n.title}
                      </p>
                      <p className="text-xs text-slate-500">{n.body}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Account menu */}
          <div className="relative">
            <button
              type="button"
              aria-label="Account menu"
              aria-expanded={menu === "account"}
              onClick={() => setMenu(menu === "account" ? null : "account")}
              className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-white/80"
            >
              <Avatar id="user" name={state.user.name} size="sm" />
            </button>
            {menu === "account" && (
              <div role="menu" className="absolute right-0 mt-2 w-60 rounded-2xl bg-white p-2 text-sm shadow-2xl ring-1 ring-slate-200">
                <p className="px-2 py-1.5 font-bold">{state.user.name}<span className="block text-xs font-normal text-slate-500">{state.user.email}</span></p>
                <MenuLink href="/app/profile" icon={<UserRound className="h-4 w-4" />} onClick={close}>Profile</MenuLink>
                <MenuLink href="/app/assistant" icon={<MessageCircleQuestion className="h-4 w-4" />} onClick={close}>Ask MediSense</MenuLink>
                <MenuLink href="/care" icon={<HeartHandshake className="h-4 w-4" />} onClick={close}>Caregiver dashboard</MenuLink>
                <MenuLink href="/app/pharmacies" icon={<MapPin className="h-4 w-4" />} onClick={close}>Nearby pharmacies</MenuLink>
                <MenuLink href="/app/billing" icon={<CreditCard className="h-4 w-4" />} onClick={close}>Plan (demo billing)</MenuLink>
                <MenuLink href="/app/profile#privacy" icon={<ShieldCheck className="h-4 w-4" />} onClick={close}>Privacy centre</MenuLink>
                <MenuLink href="/app/help" icon={<LifeBuoy className="h-4 w-4" />} onClick={close}>Help</MenuLink>
                <button className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-rose-600 hover:bg-rose-50" onClick={logout}>
                  <LogOut className="h-4 w-4" /> Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

function IconToggle({ label, active, onClick, children }: { label: string; active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      className={cn("hidden h-11 w-11 items-center justify-center rounded-xl sm:flex", active ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-white/80")}
    >
      {children}
    </button>
  );
}

function MenuLink({ href, icon, onClick, children }: { href: string; icon: React.ReactNode; onClick: () => void; children: React.ReactNode }) {
  return (
    <Link href={href} onClick={onClick} className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-slate-700 hover:bg-slate-50">
      {icon} {children}
    </Link>
  );
}
