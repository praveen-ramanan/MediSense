export type RegisterInput = {
  name: string;
  email: string;
  password: string;
  acceptTerms: boolean;
  healthConsent: boolean;
};

export function validateRegister(v: RegisterInput): Partial<Record<keyof RegisterInput, string>> {
  const e: Partial<Record<keyof RegisterInput, string>> = {};
  if (!v.name.trim()) e.name = "Enter your name.";
  if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) e.email = "Enter a valid email address.";
  if (v.password.length < 10) e.password = "Use at least 10 characters.";
  else if (!/[A-Za-z]/.test(v.password) || !/\d/.test(v.password)) e.password = "Use letters and at least one number.";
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
