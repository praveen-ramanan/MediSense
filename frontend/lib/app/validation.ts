export type RegisterInput = {
  name: string;
  email: string;
  password: string;
  acceptTerms: boolean;
  healthConsent: boolean;
};

/** Same rule as the backend (schemas.py), so the user hears about it before sending. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return "Use at least 10 characters.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "Use letters and at least one number.";
  return null;
}

/** Only follow links inside this app, so /login?next=https://evil.example goes nowhere. */
export function safeNext(next: string | null, fallback: string) {
  return next && /^\/(?![/\\])/.test(next) ? next : fallback;
}

export function validateRegister(v: RegisterInput): Partial<Record<keyof RegisterInput, string>> {
  const e: Partial<Record<keyof RegisterInput, string>> = {};
  if (!v.name.trim()) e.name = "Enter your name.";
  if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) e.email = "Enter a valid email address.";
  const password = passwordProblem(v.password);
  if (password) e.password = password;
  if (!v.acceptTerms) e.acceptTerms = "You need to accept the terms and privacy notice.";
  if (!v.healthConsent) e.healthConsent = "Health-data consent is needed to store medicines.";
  return e;
}

/** 0-4 score for the password meter. */
export function passwordStrength(pw: string): number {
  let s = 0;
  if (pw.length >= 10) s++;
  if (pw.length >= 14) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}
