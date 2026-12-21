import { Suspense } from "react";
import { ReportDetailFromQuery } from "@/components/demo/ReportDetail";

export const metadata = { title: "Interaction report · MediSense" };

export default function ReportPage() {
  // useSearchParams needs a Suspense boundary so the page can still be pre-rendered.
  return (
    <Suspense fallback={null}>
      <ReportDetailFromQuery />
    </Suspense>
  );
}
