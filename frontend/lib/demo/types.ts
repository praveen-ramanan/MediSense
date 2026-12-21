export type Severity = "contraindicated" | "major" | "moderate" | "minor";
export type Confidence = "exact" | "fuzzy" | "unknown";
export type OverallRisk = "high" | "moderate" | "low" | "none";
export type Plan = "free" | "premium" | "family";

export type Profile = {
  id: string;
  name: string;
  dob: string; // YYYY-MM-DD
  sex: "female" | "male" | "other" | "unspecified";
  conditions: string[];
  allergies: string[];
  isManaged: boolean;
  relation: string | null; // e.g. "Mother" for a managed profile
};

export type Medication = {
  id: string;
  profileId: string;
  rawName: string;
  generic: string;
  brand: string | null;
  strength: string;
  form: string;
  status: "current" | "past";
  confidence: Confidence;
  matchScore: number;
  /** Spec: only user-confirmed medicines enter the engine. Exact matches are confirmed on entry. */
  userConfirmed: boolean;
  times: string[];
  withFood: boolean;
  addedAt: string;
};

export type Finding = {
  drugA: string;
  drugB: string;
  severity: Severity;
  mechanism: string;
  recommendation: string;
  evidenceLevel: string;
  source: string;
};

export type NotAssessed = { name: string; reason: string };

export type Report = {
  id: string;
  profileId: string;
  createdAt: string;
  source: "manual" | "scan";
  rulesetVersion: string;
  medicines: { name: string; generic: string; confidence: Confidence }[];
  findings: Finding[];
  noKnownPairs: [string, string][];
  notAssessed: NotAssessed[];
  overall: OverallRisk;
  explanation: string[];
  explanationSource: "template";
};

export type Grant = {
  id: string;
  caregiverName: string;
  caregiverEmail: string;
  profileId: string;
  scopes: ("view" | "edit_medicines" | "upload" | "reminders")[];
  status: "pending" | "active" | "revoked" | "expired";
  expiresAt: string;
};

export type Notification = {
  id: string;
  profileId: string | null;
  tone: "danger" | "warning" | "info" | "success";
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
};

export type AuditEvent = { id: string; ts: string; actor: string; role: string; action: string; entity: string };

export type RuleDraft = {
  id: string;
  drugA: string;
  drugB: string;
  severity: Severity;
  source: string;
  maker: string;
  checker: string | null;
  status: "draft" | "approved" | "published";
};

export type Invoice = { id: string; date: string; amountPaise: number; plan: Plan; status: "paid" | "refunded" };

export type Consents = Record<"account" | "healthData" | "aiExplanation" | "caregiverAccess" | "communications", { granted: boolean; at: string }>;

export type ReminderSettings = {
  push: boolean;
  email: boolean;
  snoozeMinutes: number;
  caregiverMissedDoseAlert: boolean;
};

export type DemoState = {
  version: 1;
  user: { name: string; email: string };
  activeProfileId: string;
  profiles: Profile[];
  medications: Medication[];
  reports: Report[];
  taken: Record<string, string[]>; // `${profileId}:${YYYY-MM-DD}` -> slot keys
  grants: Grant[];
  notifications: Notification[];
  plan: Plan;
  billingCycle: "monthly" | "yearly";
  invoices: Invoice[];
  consents: Consents;
  reminderSettings: ReminderSettings;
  audit: AuditEvent[];
  ruleDrafts: RuleDraft[];
};
