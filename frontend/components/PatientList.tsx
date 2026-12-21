"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search, Users } from "lucide-react";
import type { Patient } from "@/lib/api";
import { Avatar } from "@/components/Avatar";
import { Card } from "@/components/ui/Card";
import { inputClass } from "@/components/ui/Field";

export function PatientList({ patients }: { patients: Patient[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...patients].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    return q ? sorted.filter((p) => p.name.toLowerCase().includes(q)) : sorted;
  }, [patients, query]);

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold text-slate-800">
          <Users className="h-5 w-5 text-indigo-500" />
          Patients
          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-700">
            {patients.length}
          </span>
        </h2>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            aria-label="Search patients"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name"
            className={`${inputClass} pl-9`}
          />
        </div>
      </div>

      {patients.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 p-8 text-center">
          <p className="font-semibold text-indigo-700">No patients yet</p>
          <p className="mt-1 text-sm text-slate-500">Add your first patient with the form.</p>
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">No patient matches “{query}”.</p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((patient) => (
            <li key={patient.id}>
              <Link
                href={`/live/patients/${patient.id}`}
                className="group flex items-center gap-3 rounded-xl border border-transparent p-2.5 transition hover:border-indigo-100 hover:bg-indigo-50/60"
              >
                <Avatar id={patient.id} name={patient.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-800">{patient.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {patient.age != null ? `${patient.age} yrs` : "Age not recorded"}
                    {patient.notes ? ` · ${patient.notes}` : ""}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
