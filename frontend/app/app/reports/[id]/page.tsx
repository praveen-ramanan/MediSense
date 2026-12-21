import { ReportDetail } from "@/components/demo/ReportDetail";

export const metadata = { title: "Interaction report · MediSense" };

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReportDetail id={id} />;
}
