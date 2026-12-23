import type { Scope } from "@/lib/app/types";

export const SCOPE_LABELS: Record<Scope, string> = {
  view: "View",
  edit_medicines: "Edit medicines",
  upload: "Add prescriptions",
  reminders: "Tick doses",
};
