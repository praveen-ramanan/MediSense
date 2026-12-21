"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, SearchX } from "lucide-react";
import { useDemo } from "@/lib/demo/store";
import { SpecReportView } from "@/components/demo/SpecReportView";
import { Card } from "@/components/ui/Card";

export function ReportDetail({ id }: { id: string }) {
  const [state] = useDemo();
  const report = state.reports.find((r) => r.id === id);
  if (!report) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <SearchX className="mx-auto h-10 w-10 text-indigo-500" />
        <p className="mt-3 font-bold">Report not found</p>
        <p className="text-sm text-slate-500">It may have been deleted, or the demo data was reset.</p>
        <Link href="/app/reports" className="mt-4 inline-flex min-h-11 items-center font-semibold text-indigo-600">Back to reports</Link>
      </Card>
    );
  }
  const profile = state.profiles.find((p) => p.id === report.profileId);
  return (
    <div className="space-y-4">
      <Link href="/app/reports" className="no-print inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-indigo-600"><ArrowLeft className="h-4 w-4" /> All reports</Link>
      <h1 className="text-3xl font-extrabold tracking-tight">Interaction report</h1>
      <SpecReportView report={report} profile={profile} />
    </div>
  );
}

export function ReportDetailFromQuery() {
  const id = useSearchParams().get("id") ?? "";
  return <ReportDetail id={id} />;
}
