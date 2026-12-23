import { AdminShell } from "@/components/app/AdminShell";

export const metadata = { title: "Staff console · MediSense" };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
