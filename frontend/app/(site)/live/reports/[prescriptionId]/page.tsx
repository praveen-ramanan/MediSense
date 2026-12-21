import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { RiskReportView } from "@/components/RiskReportView";

export const dynamic = "force-dynamic";

export default async function ReportPage({ params }: PageProps<"/live/reports/[prescriptionId]">) {
  const { prescriptionId } = await params;
  const idNum = Number(prescriptionId);
  if (!Number.isInteger(idNum) || idNum <= 0) notFound();

  const report = await api.getReport(idNum).catch((err) => {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  });
  if (!report) notFound();

  return (
    <div className="space-y-6">
      <Link
        href={`/live/patients/${report.patient_id}`}
        className="no-print inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Back to patient
      </Link>
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-pink-500">Report #{report.prescription_id}</p>
        <h1 className="text-3xl font-bold tracking-tight">Interaction risk report</h1>
      </div>
      <RiskReportView report={report} />
    </div>
  );
}
