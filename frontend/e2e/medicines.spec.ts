import { expect, test } from "@playwright/test";
import { addMedicine, login, register } from "./helpers";

test("a guessed name must be confirmed before the check, and a generic name is found", async ({ page }) => {
  await register(page, "Med Tester");
  await page.goto("/app/medications");
  await addMedicine(page, "clarithromycin");
  await expect(page.getByText("exact match")).toHaveCount(1); // was "not recognised" before the fix
  await addMedicine(page, "Zocorr"); // close to several Indian brands with different drugs, so it is not guessed
  await expect(page.getByText("not recognised")).toBeVisible();
  await page.getByRole("button", { name: "Remove Zocorr" }).click();
  await page.getByRole("button", { name: "Remove with its dose history?" }).click();
  await expect(page.getByText("not recognised")).toHaveCount(0);
  await addMedicine(page, "simvastatn");
  await expect(page.getByText(/please verify/)).toBeVisible();

  await page.getByRole("button", { name: /Check interactions/ }).click();
  await expect(page.getByText("Confirm the amber medicines first")).toBeVisible();
  await expect(page).toHaveURL(/medications/);

  await page.getByRole("button", { name: /It’s simvastatin/i }).click();
  await expect(page.getByText("confirmed by you")).toBeVisible();
  await page.getByRole("button", { name: /Check interactions/ }).click();
  await expect(page).toHaveURL(/\/app\/reports\/.+/);
  await expect(page.getByTestId("overall")).toContainText(/high/i);
  await expect(page.getByTestId("spec-report").getByTestId("safety-statement")).toBeVisible();
});

test("reads the sample photo, makes you verify it and reports what it could not assess", async ({ page }) => {
  await login(page, "Patient", "asha@example.com");
  await page.waitForURL(/\/app$/);
  await page.goto("/app/prescriptions/new");
  await page.getByRole("button", { name: "Use sample photo" }).click();
  const confirm = page.getByRole("button", { name: "Confirm and check interactions" });
  await expect(page.locator('[data-status="amber"]').first()).toBeVisible();
  await expect(page.locator('[data-status="red"]')).toHaveCount(1);
  await expect(confirm).toBeDisabled();
  for (const box of await page.locator('[data-status="amber"]').getByRole("checkbox").all()) await box.check();
  await page.getByLabel(/Also add these/).uncheck();
  await confirm.click();
  await expect(page).toHaveURL(/\/app\/reports\/.+/);
  await expect(page.getByTestId("not-assessed")).toContainText("Xyzrol");
  await expect(page.getByTestId("overall")).toContainText(/high/i); // warfarin + aspirin
});

test("typed prescription lines work without a photo", async ({ page }) => {
  await login(page, "Patient", "asha@example.com");
  await page.waitForURL(/\/app$/);
  await page.goto("/app/prescriptions/new");
  await page.getByRole("tab", { name: "Type the lines" }).click();
  await page.getByLabel(/one medicine per line/).fill("Tab. Coumadin 5 mg 0-0-1\nTab. Aspirin 75 mg 1-0-0");
  await page.getByRole("button", { name: "Review medicines" }).click();
  await expect(page.locator('[data-status="green"]')).toHaveCount(2);
});

test("a photo close to the 10 MB limit gets through, a bigger one is refused", async ({ page }) => {
  await login(page, "Patient", "asha@example.com");
  await page.waitForURL(/\/app$/);
  const me = await (await page.request.get("/api/state")).json();
  const upload = (bytes: number) =>
    page.request.post(`/api/profiles/${me.profiles[0].id}/scans/image`, {
      headers: { Origin: "http://localhost:3100" },
      multipart: { file: { name: "a.png", mimeType: "image/png", buffer: Buffer.alloc(bytes, 1) } },
    });
  const fits = await upload(9.8 * 1024 * 1024);
  expect((await fits.json()).code).not.toMatch(/too_large|offline/); // arrives whole, then fails as "not an image"
  const tooBig = await upload(10.5 * 1024 * 1024);
  expect((await tooBig.json()).message).toMatch(/10 ?MB/);
});

test("reminders: a due dose pops up, ticking it is saved", async ({ page }) => {
  await register(page, "Dose Tester");
  await page.clock.install({ time: new Date(2026, 11, 22, 8, 5) });
  await page.goto("/app/medications");
  await addMedicine(page, "Zestril");
  await page.goto("/app/reminders");
  await page.getByText("Remind me in this browser").click();
  await expect(page.getByRole("switch", { name: "Remind me in this browser" })).toBeChecked();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Times for Zestril").fill("25:00");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/Use 24-hour times/)).toBeVisible();
  await page.getByLabel("Times for Zestril").fill("08:00");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Schedule saved")).toBeVisible();
  await expect(page.getByText("Time for Zestril")).toBeVisible();

  await page.goto("/app");
  await page.getByRole("button", { name: /Mark taken: Zestril/ }).click();
  await expect(page.getByRole("button", { name: /Untick: Zestril/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Untick: Zestril/ })).toBeVisible();
});

test("two brands with paracetamol are allowed in, warned about and reported", async ({ page }) => {
  await register(page, "Double Tester");
  await page.goto("/app/medications");
  await addMedicine(page, "Dolo 650");
  await addMedicine(page, "Combiflam");
  await expect(page.getByTestId("duplicate-warning")).toContainText("paracetamol");
  await page.getByRole("button", { name: /Check interactions/ }).click();
  await expect(page).toHaveURL(/\/app\/reports\/.+/);
  await expect(page.getByTestId("duplicates")).toContainText("Combiflam and Dolo 650");
  await expect(page.getByTestId("overall")).not.toContainText(/no known/i);
});
