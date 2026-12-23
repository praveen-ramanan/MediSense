"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, SearchX } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { errorText, useApp } from "@/lib/app/store";
import type { Report } from "@/lib/app/types";
import { SpecReportView } from "@/components/app/SpecReportView";
import { Card } from "@/components/ui/Card";

/** Fetched on its own, so that opening a shared report is written to the owner's access log. */
export function ReportDetail({ id }: { id: string }) {
  const { state } = useApp();
  const [loaded, setLoaded] = useState<{ id: string; report?: Report; error?: unknown } | null>(null);

  useEffect(() => {
    let current = true;
    api.report(id).then(
      (report) => current && setLoaded({ id, report }),
      (error) => current && setLoaded({ id, error })
    );
    return () => {
      current = false;
    };
  }, [id]);

  if (loaded?.id !== id) return <p role="status" className="flex justify-center p-12"><Loader2 className="h-8 w-8 animate-spin text-indigo-500" /><span className="sr-only">Loading report</span></p>;
  const { report, error } = loaded;
  if (!report) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <SearchX className="mx-auto h-10 w-10 text-indigo-500" />
        <p className="mt-3 font-bold">{error instanceof ApiError && error.status === 404 ? "Report not found" : "Could not open this report"}</p>
        <p className="text-sm text-slate-500">{errorText(error)}</p>
        <Link href="/app/reports" className="mt-4 inline-flex min-h-11 items-center font-semibold text-indigo-600">Back to reports</Link>
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      <Link href="/app/reports" className="no-print inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-indigo-600"><ArrowLeft className="h-4 w-4" /> All reports</Link>
      <h1 className="text-3xl font-extrabold tracking-tight">Interaction report</h1>
      <SpecReportView report={report} profile={state.profiles.find((p) => p.id === report.profileId)} />
    </div>
  );
}
