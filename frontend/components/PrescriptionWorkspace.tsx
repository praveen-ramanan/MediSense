"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { RiskReport } from "@/lib/api";
import { PrescriptionForm } from "@/components/PrescriptionForm";
import { RiskReportView } from "@/components/RiskReportView";
import { useToast } from "@/components/Toaster";

const RISK_LABEL = { high: "High risk", moderate: "Moderate risk", low: "Low risk", none: "No known interactions" } as const;

export function PrescriptionWorkspace({ patientId }: { patientId: number }) {
  const router = useRouter();
  const toast = useToast();
  const [report, setReport] = useState<RiskReport | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (report) reportRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [report]);

  return (
    <div className="space-y-6">
      <PrescriptionForm
        patientId={patientId}
        onReport={(r) => {
          setReport(r);
          toast({
            tone: r.overall_risk_level === "high" || r.overall_risk_level === "moderate" ? "error" : "success",
            title: `Report ready: ${RISK_LABEL[r.overall_risk_level] ?? r.overall_risk_level}`,
            body: `${r.medicines.length} medicines, ${r.interactions.length} interactions found`,
          });
          // Re-fetch the server component so the history list includes this check.
          router.refresh();
        }}
      />
      {report && (
        <div ref={reportRef} className="animate-fade-up scroll-mt-6">
          <RiskReportView report={report} />
        </div>
      )}
    </div>
  );
}
