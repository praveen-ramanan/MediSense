import { expect, type Page } from "@playwright/test";

export const PASSWORD = "Demo-pass-2026";
let counter = 0;

/** Logs in through the real form. */
export async function login(page: Page, portal: "Patient" | "Caregiver" | "Staff", email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByRole("radio", { name: portal }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: `Log in as ${portal.toLowerCase()}`, exact: true }).click();
}

/** A new account per test, so tests do not depend on each other. */
export async function register(page: Page, name: string) {
  const email = `t${Date.now()}-${process.pid}-${counter++}@example.com`;
  await page.goto("/register");
  await page.getByLabel("Full name").fill(name);
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a-good-pass-1");
  await page.getByLabel(/I accept the Terms/).check();
  await page.getByLabel(/I consent to MediSense/).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByRole("heading", { name: "Your medicines today" })).toBeVisible();
  return email;
}

export async function addMedicine(page: Page, name: string, schedule?: string) {
  await page.getByRole("combobox", { name: "Name" }).fill(name);
  if (schedule) await page.getByRole("button", { name: schedule, exact: true }).click();
  await page.getByRole("button", { name: "Add medicine" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: name }).first()).toBeVisible();
}
