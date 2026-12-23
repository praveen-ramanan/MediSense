export type Severity = "contraindicated" | "major" | "moderate" | "minor";
export type Confidence = "exact" | "fuzzy" | "unknown";
export type OverallRisk = "high" | "moderate" | "low" | "none";
export type Plan = "free" | "premium" | "family";
export type Cycle = "monthly" | "yearly";
export type Scope = "view" | "edit_medicines" | "upload" | "reminders";
export type Portal = "patient" | "caregiver" | "admin";

export type User = { id: string; name: string; email: string; role: "user" | "admin"; plan: Plan };

export type Profile = {
  id: string;
  name: string;
  dob: string; // YYYY-MM-DD or ""
  sex: "female" | "male" | "other" | "unspecified";
  conditions: string[];
  allergies: string[];
  isManaged: boolean;
  relation: string | null; // e.g. "Mother" for a managed profile
  hiddenReports: number;
  canScan: boolean;
  missedDoseAlerts: boolean;
  access: { isOwner: boolean; ownerName: string; scopes: Scope[]; expiresAt: string | null };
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
  /** Only confirmed medicines enter the check. Exact matches are confirmed on entry. */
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
  sourceUrl?: string | null;
};

/** One ingredient that arrives through more than one medicine. */
export type Duplicate = { ingredient: string; medicines: string[] };

export type Report = {
  id: string;
  profileId: string;
  createdAt: string;
  source: "manual" | "scan";
  rulesetVersion: string;
  medicines: { name: string; generic: string; confidence: Confidence }[];
  findings: Finding[];
  /** Missing on reports saved before this check existed. */
  duplicates?: Duplicate[];
  noKnownPairs: [string, string][];
  notAssessed: { name: string; reason: string }[];
  overall: OverallRisk;
  explanation: string[];
  explanationSource: "template" | "ai";
};

/** What the backend read in a question. Sent back unchanged after "Did you mean …?". */
export type Understood = { intent: string; medicines: string[]; topics: string[]; doubtful: string[]; readBy: "ai" | "basic" };

export type ChatCheck = Pick<Report, "findings" | "noKnownPairs" | "notAssessed" | "overall" | "rulesetVersion"> & {
  duplicates: Duplicate[];
  status: "known" | "duplicate" | "incomplete" | "not_assessed" | "none_found" | "nothing_to_compare";
  title: string;
  asked: { name: string; generic: string; recognised: boolean }[];
  comparedWith: string[];
  notes: string[];
  limits: string;
};

export type ChatReply = {
  kind: "crisis" | "emergency" | "help" | "list" | "confirm" | "check";
  text: string;
  notices: string[];
  confirm?: { name: string; suggestion: string; generic: string }[];
  understood?: Understood;
  check?: ChatCheck;
  readBy: "ai" | "basic";
  aiProblem: "limit" | "unavailable" | null;
};

export type ChatStatus = { provider: string | null; consented: boolean };

export type Grant = {
  id: string;
  profileId: string;
  profileName: string;
  ownerName: string;
  caregiverName: string;
  caregiverEmail: string;
  scopes: Scope[];
  status: "pending" | "active" | "revoked" | "declined" | "expired";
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
export type Invoice = { id: string; date: string; amountPaise: number; plan: Plan };
export type ConsentKey = "account" | "healthData" | "aiExplanation" | "aiChat" | "caregiverAccess" | "communications";
export type ReminderSettings = { browser: boolean; snoozeMinutes: number; caregiverMissedDoseAlert: boolean };
export type Ticket = { id: string; subject: string; message: string; status: "open" | "resolved"; reply: string; createdAt: string };

/** What GET /api/state returns: everything the signed-in user may see. */
export type AppState = {
  user: { id: string; name: string; email: string };
  plan: Plan;
  billingCycle: Cycle;
  profiles: Profile[];
  medications: Medication[];
  reports: Report[];
  taken: Record<string, string[]>; // `${profileId}:${YYYY-MM-DD}` -> `${medicationId}@${HH:MM}`
  grants: Grant[];
  invites: Grant[];
  notifications: Notification[];
  invoices: Invoice[];
  consents: Record<ConsentKey, { granted: boolean; at: string }>;
  reminderSettings: ReminderSettings;
  audit: AuditEvent[];
  tickets: Ticket[];
};

export type MedicineMatch = {
  inputName: string;
  genericName: string;
  matchedBrand: string | null;
  matchScore: number;
  confidence: Confidence;
  suggestion: string | null;
  reason: string | null;
  note: string | null;
};

export type ScanItem = {
  line: string;
  ocrConfidence: number;
  name: string;
  strength: string;
  form: string;
  generic: string;
  suggestion: string | null;
  confidence: Confidence;
  status: "green" | "amber" | "red";
};
export type Scan = { id: string; items: ScanItem[]; skippedLines: string[] };

export type AdminRule = {
  id: string;
  drugA: string;
  drugB: string;
  severity: Severity;
  mechanism: string;
  recommendation: string;
  source: string;
  maker: string;
  checker: string | null;
  status: "draft" | "approved" | "published";
  isMine: boolean;
};
