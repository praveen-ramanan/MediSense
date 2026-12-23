import { AppShell } from "@/components/app/AppShell";
import { AppDataProvider } from "@/lib/app/store";

/** Shared by /app and /care, so moving between them keeps the loaded data. */
export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppDataProvider>
      <AppShell>{children}</AppShell>
    </AppDataProvider>
  );
}
