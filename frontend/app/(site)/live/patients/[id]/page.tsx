import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, NotebookPen, Stethoscope } from "lucide-react";
import { ApiError, api, type RiskReport } from "@/lib/api";
import { DoseSchedule } from "@/components/DoseSchedule";
import { RiskTrend, type TrendPoint } from "@/components/RiskTrend";
import { SEVERITY_ORDER } from "@/lib/report";
import { PrescriptionWorkspace } from "@/components/PrescriptionWorkspace";
import { HistoryTimeline } from "@/components/HistoryTimeline";
import { Avatar } from "@/components/Avatar";
import { Card, SectionTitle } from "@/components/ui/Card";

export const dynamic = "force-dynamic";

const TREND_LIMIT = 12;

function scheduleHints(report: RiskReport | null) {
  if (!report) return { suggestions: [] as string[], flagged: {} as Record<string, string> };
  const suggestions = report.medicines.filter((m) => m.confidence !== "unknown").map((m) => m.generic_name);
  const flagged: Record<string, string> = {};
  for (const i of report.interactions) {
    for (const name of [i.drug_a, i.drug_b]) {
      const key = name.toLowerCase();
      const prev = flagged[key] as keyof typeof SEVERITY_ORDER | undefined;
      if (!prev || SEVERITY_ORDER[i.severity] < SEVERITY_ORDER[prev]) flagged[key] = i.severity;
    }
  }
  // Also match the names the user typed (e.g. brand "Coumadin" for generic "warfarin").
  for (const m of report.medicines) {
    const sev = flagged[m.generic_name.toLowerCase()];
    if (sev) flagged[m.input_name.toLowerCase()] = sev;
  }
  return { suggestions, flagged };
}

export default async function PatientDetailPage({ params }: PageProps<"/live/patients/[id]">) {
  const { id } = await params;
  const patientId = Number(id);
  if (!Number.isInteger(patientId) || patientId <= 0) notFound();

  const patient = await api.getPatient(patientId).catch((err) => {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  });
  if (!patient) notFound();

  const prescriptions = await api.listPrescriptions(patientId).catch(() => []);

  // Fetch the most recent reports for the trend chart and dose schedule hints.
  // One failed report must not break the page, so use allSettled.
  const recent = [...prescriptions]
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .slice(-TREND_LIMIT);
  const settled = await Promise.allSettled(recent.map((p) => api.getReport(p.id)));
  const trend: TrendPoint[] = [];
  let latest: RiskReport | null = null;
  settled.forEach((r, i) => {
    if (r.status !== "fulfilled") return;
    latest = r.value;
    trend.push({
      prescriptionId: recent[i].id,
      createdAt: recent[i].created_at,
      level: r.value.overall_risk_level,
      interactions: r.value.interactions.length,
    });
  });
  const { suggestions, flagged } = scheduleHints(latest);

  return (
    <div className="space-y-6">
      <Link href="/live" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:underline">
        <ArrowLeft className="h-4 w-4" /> All patients
      </Link>

      <Card className="animate-fade-up flex flex-wrap items-center gap-5 p-5">
        <Avatar id={patient.id} name={patient.name} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-slate-900">{patient.name}</h1>
          <div className="mt-1 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-sky-100 px-2.5 py-1 text-sky-700">
              {patient.age != null ? `${patient.age} years old` : "Age not recorded"}
            </span>
            <span className="rounded-full bg-violet-100 px-2.5 py-1 text-violet-700">
              {prescriptions.length} {prescriptions.length === 1 ? "check" : "checks"}
            </span>
          </div>
          {patient.notes && (
            <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-600">
              <NotebookPen className="mt-0.5 h-4 w-4 shrink-0 text-pink-500" />
              {patient.notes}
            </p>
          )}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <SectionTitle icon={<Stethoscope className="h-5 w-5 text-teal-500" />}>
            New interaction check
          </SectionTitle>
          <PrescriptionWorkspace patientId={patientId} />
        </Card>
        <div className="space-y-6">
          <DoseSchedule patientId={patientId} suggestions={suggestions} flagged={flagged} />
          <RiskTrend points={trend} />
          <HistoryTimeline prescriptions={prescriptions} />
        </div>
      </div>
    </div>
  );
}
