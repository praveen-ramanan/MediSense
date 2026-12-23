import { expect, test } from "@playwright/test";
import { login, register } from "./helpers";

test("pages behind the login send you to it and bring you back", async ({ page }) => {
  await page.goto("/app/medications");
  await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Fmedications/);
  await page.getByLabel("Email").fill("asha@example.com");
  await page.getByLabel("Password").fill("Demo-pass-2026");
  await page.getByRole("button", { name: "Log in as patient" }).click();
  await expect(page).toHaveURL(/\/app\/medications$/);
  await expect(page.getByRole("heading", { name: "Medicines", exact: true })).toBeVisible();
});

test("each portal opens its own home and refuses the wrong accounts", async ({ page, context }) => {
  await login(page, "Caregiver", "karthik@example.com");
  await expect(page).toHaveURL(/\/care$/);
  await expect(page.getByText("Lakshmi Kumar").first()).toBeVisible();
  await context.clearCookies();

  await login(page, "Staff", "asha@example.com");
  await expect(page.getByRole("alert").filter({ hasText: /\w/ }).first()).toBeVisible();
  await expect(page).toHaveURL(/\/login/);

  await login(page, "Staff", "rahul@medisense.example");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/admin$/);
});

test("a patient cannot open the staff console, by page or by API", async ({ page }) => {
  await login(page, "Patient", "asha@example.com");
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/app$/);
  expect((await page.request.get("/api/admin/users")).status()).toBe(403);
});

test("sign up, log out, log in again: the data is still there", async ({ page }) => {
  const email = await register(page, "Test Person");
  await page.goto("/app/medications");
  await page.getByRole("combobox", { name: "Name" }).fill("Zocor");
  await page.getByRole("button", { name: "Add medicine" }).click();
  await expect(page.getByRole("tab", { name: "current (1)" })).toBeVisible();
  await page.request.post("/api/auth/logout", { headers: { Origin: "http://localhost:3100" } });
  await login(page, "Patient", email, "wrong-pass-123");
  await expect(page.getByRole("alert").filter({ hasText: /password/i })).toBeVisible();
  await login(page, "Patient", email, "a-good-pass-1");
  await expect(page.getByRole("heading", { name: "Your medicines today" })).toBeVisible();
  await page.goto("/app/medications");
  await expect(page.getByRole("tab", { name: "current (1)" })).toBeVisible();
});

test("says so when the server is down", async ({ page }) => {
  await page.route("**/api/**", (route) => route.fulfill({ status: 500, body: "Internal Server Error" }));
  await login(page, "Patient", "asha@example.com");
  await expect(page.getByText(/Can’t reach the MediSense server/)).toBeVisible();
});
