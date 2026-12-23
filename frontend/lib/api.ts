import type { Duplicate,
  AppState,
  ChatReply,
  ChatStatus,
  ConsentKey,
  Cycle,
  Medication,
  MedicineMatch,
  Plan,
  Portal,
  Profile,
  ReminderSettings,
  Report,
  Scan,
  Scope,
  Severity,
  Understood,
  User,
} from "@/lib/app/types";

/** Every failed call becomes one of these. `message` is safe to show to the user. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const OFFLINE_MESSAGE = "Can’t reach the MediSense server. Check that the backend is running, then try again.";

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { cache: "no-store", ...init });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(OFFLINE_MESSAGE, 0, "offline");
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (response.ok) return body as T;
  // The backend always answers {code, message, request_id}. Anything else came
  // from the Next.js proxy, which means the backend itself is not running.
  if (typeof body?.message !== "string") throw new ApiError(OFFLINE_MESSAGE, response.status, "offline");
  throw new ApiError(body.message, response.status, body.code ?? "error");
}

export function send<T = void>(method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown) {
  return request<T>(path, {
    method,
    ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
}

export type RegisterBody = {
  name: string;
  email: string;
  password: string;
  acceptTerms: boolean;
  healthConsent: boolean;
  aiConsent: boolean;
  communicationsConsent: boolean;
  dob: string;
  allergies: string[];
};

export type Meta = {
  demoAccounts: { portal: Portal; name: string; email: string }[];
  demoPassword: string | null;
};

export type NewMedicine = Pick<Medication, "rawName" | "strength" | "form" | "times" | "withFood">;
export type NewRule = {
  drugA: string;
  drugB: string;
  severity: Severity;
  mechanism: string;
  recommendation: string;
  source: string;
};

export const api = {
  meta: () => request<Meta>("/meta"),
  state: () => request<AppState>("/state"),
  report: (id: string) => request<Report>(`/reports/${encodeURIComponent(id)}`),

  me: () => request<User>("/auth/me"),
  register: (body: RegisterBody) => send<User>("POST", "/auth/register", body),
  login: (email: string, password: string, portal: Portal) => send<User>("POST", "/auth/login", { email, password, portal }),
  logout: () => send("POST", "/auth/logout"),
  forgot: (email: string) => send<{ message: string }>("POST", "/auth/forgot", { email }),
  reset: (token: string, password: string) => send("POST", "/auth/reset", { token, password }),
  changePassword: (currentPassword: string, newPassword: string) =>
    send("POST", "/auth/password", { currentPassword, newPassword }),

  addProfile: (body: { name: string; dob: string; relation: string }) => send<{ id: string }>("POST", "/profiles", body),
  updateProfile: (id: string, patch: Partial<Pick<Profile, "name" | "dob" | "sex" | "conditions" | "allergies">>) =>
    send("PATCH", `/profiles/${id}`, patch),
  deleteProfile: (id: string) => send("DELETE", `/profiles/${id}`),

  addMedication: (profileId: string, body: NewMedicine) =>
    send<Pick<Medication, "id" | "confidence" | "generic"> & { duplicates: Duplicate[] }>("POST", `/profiles/${profileId}/medications`, body),
  confirmMedication: (id: string, generic: string) => send("POST", `/medications/${id}/confirm`, { generic }),
  updateMedication: (id: string, patch: Partial<Pick<Medication, "status" | "times" | "withFood">>) =>
    send("PATCH", `/medications/${id}`, patch),
  deleteMedication: (id: string) => send("DELETE", `/medications/${id}`),
  setDose: (profileId: string, dose: { medicationId: string; day: string; time: string; taken: boolean }) =>
    send("PUT", `/profiles/${profileId}/doses`, dose),
  runCheck: (profileId: string) => send<{ id: string }>("POST", `/profiles/${profileId}/checks`),

  chatStatus: () => request<ChatStatus>("/chat/status"),
  chat: (
    profileId: string,
    body: {
      message: string;
      earlier: string[];
      understood?: Understood;
      confirmed?: { name: string; generic: string }[];
      rejected?: string[];
    }
  ) => send<ChatReply>("POST", `/profiles/${profileId}/chat`, body),

  searchMedicines: (q: string, signal?: AbortSignal) =>
    request<{ label: string; generic: string }[]>(`/medicines/search?q=${encodeURIComponent(q)}`, { signal }),
  matchMedicine: (name: string, signal?: AbortSignal) =>
    request<MedicineMatch>(`/medicines/match?name=${encodeURIComponent(name)}`, { signal }),

  scanImage: (profileId: string, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return request<Scan>(`/profiles/${profileId}/scans/image`, { method: "POST", body });
  },
  scanText: (profileId: string, text: string) => send<Scan>("POST", `/profiles/${profileId}/scans/text`, { text }),
  confirmScan: (
    id: string,
    items: { name: string; strength: string; confirmedGeneric: string }[],
    saveToList: boolean
  ) => send<{ id: string }>("POST", `/scans/${id}/confirm`, { items, saveToList }),

  invite: (profileId: string, body: { name: string; email: string; scopes: Scope[]; expiresAt: string }) =>
    send<{ id: string; code: string }>("POST", `/profiles/${profileId}/grants`, body),
  revokeGrant: (id: string) => send("POST", `/grants/${id}/revoke`),
  acceptInvite: (id: string, code: string) => send("POST", `/invites/${id}/accept`, { code }),
  declineInvite: (id: string) => send("POST", `/invites/${id}/decline`),

  setConsent: (key: ConsentKey, granted: boolean) => send("PUT", `/consents/${key}`, { granted }),
  setReminders: (patch: Partial<ReminderSettings>) => send("PATCH", "/reminder-settings", patch),
  markAllRead: () => send("POST", "/notifications/read"),
  changePlan: (plan: Plan, cycle: Cycle) => send("PUT", "/plan", { plan, cycle }),
  createTicket: (subject: string, message: string) => send("POST", "/tickets", { subject, message }),
  exportAccount: () => request<unknown>("/account/export"),
  deleteAccount: (password: string) => send("POST", "/account/delete", { password }),
};
