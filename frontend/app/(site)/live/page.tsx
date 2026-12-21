import Link from "next/link";
import {
  Activity,
  AlarmClock,
  AlertTriangle,
  ClipboardList,
  MapPin,
  Pill,
  ScanLine,
  ShieldAlert,
  UserPlus,
  Users,
} from "lucide-react";
import { api, type Patient } from "@/lib/api";
import { PatientForm } from "@/components/PatientForm";
import { PatientList } from "@/components/PatientList";
import { Card } from "@/components/ui/Card";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let patients: Patient[] = [];
  let loadError: string | null = null;
  try {
    patients = await api.listPatients();
  } catch {
    loadError =
      "Could not reach the MediSense backend. Make sure the FastAPI server is running and NEXT_PUBLIC_API_BASE_URL points to it.";
  }

  const newThisWeek = countRecent(patients, new Date());

  return (
    <div className="space-y-8">
      <section className="hero-mesh animate-fade-up relative overflow-hidden rounded-[2rem] p-7 text-white shadow-2xl shadow-indigo-500/30 sm:p-10">
        <div className="blob right-[-3rem] top-[-3rem] h-56 w-56 bg-pink-400" />
        <div className="blob bottom-[-4rem] left-1/4 h-56 w-56 bg-teal-300" style={{ animationDelay: "-5s" }} />
        <div className="relative grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <span className="glass-dark inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold">
              <span className={`pulse-dot h-2 w-2 rounded-full ${loadError ? "bg-rose-400" : "bg-emerald-400"}`} />
              {loadError ? "Backend offline" : "Interaction engine online"}
            </span>
            <p className="mt-3 inline-flex rounded-full bg-white/20 px-3 py-1 text-xs font-bold">Live API mode · real data from your FastAPI backend, not the demo store</p>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">
              Check medicines
              <br />
              <span className="bg-gradient-to-r from-yellow-200 via-pink-200 to-teal-200 bg-clip-text text-transparent">
                before they clash.
              </span>
            </h1>
            <p className="mt-3 max-w-xl text-white/85">
              Type medicines or snap a prescription. MediSense flags risky combinations, explains why,
              tells you what to do, keeps the dose schedule and finds a pharmacy near you.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#new-patient" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-indigo-700 shadow-lg hover:bg-indigo-50">
                <UserPlus className="h-4 w-4" /> Add a patient
              </a>
              <Link href="/app/pharmacies" className="glass-dark inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold hover:bg-white/25">
                <MapPin className="h-4 w-4" /> Find a pharmacy
              </Link>
            </div>
          </div>
          <ul className="grid gap-3 text-sm">
            {[
              { icon: <ScanLine className="h-5 w-5" />, title: "Scan or type", body: "OCR reads prescription photos" },
              { icon: <ShieldAlert className="h-5 w-5" />, title: "See the risk", body: "Severity, mechanism and what to do" },
              { icon: <AlarmClock className="h-5 w-5" />, title: "Stay on schedule", body: "Dose timeline with countdown" },
            ].map((f) => (
              <li key={f.title} className="glass-dark flex items-center gap-3 rounded-2xl p-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20">{f.icon}</span>
                <span>
                  <span className="block font-bold">{f.title}</span>
                  <span className="text-white/75">{f.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          icon={<Users className="h-5 w-5" />}
          label="Patients"
          value={loadError ? "–" : patients.length}
          color="from-sky-500 to-indigo-500"
        />
        <StatTile
          icon={<Activity className="h-5 w-5" />}
          label="Added this week"
          value={loadError ? "–" : newThisWeek}
          color="from-pink-500 to-rose-500"
        />
        <StatTile
          icon={<Pill className="h-5 w-5" />}
          label="Check modes"
          value="Typed + photo"
          color="from-teal-400 to-emerald-500"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Card id="new-patient" className="h-fit scroll-mt-24 p-5">
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-slate-800">
            <ClipboardList className="h-5 w-5 text-pink-500" />
            New patient
          </h2>
          <PatientForm />
        </Card>

        <div>
          {loadError ? (
            <Card className="flex items-start gap-3 border-rose-200 bg-rose-50 p-5 text-rose-700">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <p className="text-sm">{loadError}</p>
            </Card>
          ) : (
            <PatientList patients={patients} />
          )}
        </div>
      </div>
    </div>
  );
}

function StatTile({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  color: string;
}) {
  return (
    <Card className="lift flex items-center gap-4 p-4">
      <span
        className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow ${color}`}
      >
        {icon}
      </span>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="text-xl font-bold text-slate-900">{value}</p>
      </div>
    </Card>
  );
}

function countRecent(patients: Patient[], now: Date) {
  const weekAgo = now.getTime() - 7 * 24 * 3600 * 1000;
  return patients.filter((p) => new Date(p.created_at).getTime() >= weekAgo).length;
}
