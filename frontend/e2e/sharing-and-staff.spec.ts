import { expect, test } from "@playwright/test";
import { addMedicine, login, register } from "./helpers";

test("caregiver: invite, wrong code, accept, view only, revoke", async ({ browser }) => {
  const owner = await (await browser.newContext()).newPage();
  const carer = await (await browser.newContext()).newPage();
  await register(owner, "Olive Owner");
  const carerEmail = await register(carer, "Carl Carer");

  await owner.goto("/app/medications");
  await addMedicine(owner, "Zestril");
  await owner.goto("/app/profile");
  await owner.getByText("Allow caregiver access").click();
  await expect(owner.getByRole("switch", { name: "Allow caregiver access" })).toBeChecked();
  await owner.locator("#c-name").fill("Carl");
  await owner.locator("#c-email").fill(carerEmail);
  await owner.getByRole("button", { name: "Create invite code" }).click();
  const code = await owner.getByTestId("invite-code").innerText();

  await carer.goto("/care");
  await carer.getByLabel("Invite code").fill("AAAA-AAAA");
  await carer.getByRole("button", { name: "Accept" }).click();
  await expect(carer.getByRole("alert").filter({ hasText: /code/i })).toBeVisible();
  await carer.getByLabel("Invite code").fill(code);
  await carer.getByRole("button", { name: "Accept" }).click();
  await carer.getByRole("button", { name: /Open Olive’s medicines/ }).click();
  await expect(carer).toHaveURL(/\/app$/);
  await carer.goto("/app/medications");
  await expect(carer.getByRole("listitem").filter({ hasText: "Zestril" })).toBeVisible();
  await expect(carer.getByRole("button", { name: "Add medicine" })).toHaveCount(0);

  await owner.getByRole("button", { name: "Revoke now" }).click();
  await expect(owner.getByText("revoked", { exact: true })).toBeVisible();
  await carer.reload();
  await expect(carer.getByRole("heading", { name: "Medicines", exact: true })).toBeVisible();
  await expect(carer.getByText("Zestril")).toHaveCount(0);
});

test("staff: a rule needs a second person, then changes real checks", async ({ browser }) => {
  const meera = await (await browser.newContext()).newPage();
  const rahul = await (await browser.newContext()).newPage();
  const patient = await (await browser.newContext()).newPage();
  await login(meera, "Staff", "meera@medisense.example");
  await meera.getByRole("button", { name: "Rules & dataset" }).click();
  const mine = meera.getByTestId("rule").filter({ hasText: "clopidogrel + esomeprazole" });
  await expect(mine).toContainText("Waiting for a second reviewer");
  await expect(mine.getByRole("button", { name: "Approve" })).toHaveCount(0);

  await login(rahul, "Staff", "rahul@medisense.example");
  await rahul.getByRole("button", { name: "Rules & dataset" }).click();
  const rule = rahul.getByTestId("rule").filter({ hasText: "clopidogrel + esomeprazole" });
  await rule.getByRole("button", { name: "Approve" }).click();
  await rule.getByRole("button", { name: "Publish" }).click();
  await expect(rule).toContainText("published");
  await expect(rahul.getByTestId("golden-score")).toHaveText(/^(\d+)\/\1 pairs pass$/);

  await register(patient, "Rule Tester");
  await patient.goto("/app/medications");
  await addMedicine(patient, "clopidogrel");
  await addMedicine(patient, "esomeprazole");
  await patient.getByRole("button", { name: /Check interactions/ }).click();
  await expect(patient.getByTestId("mechanism").first()).toContainText("CYP2C19");
});

test("staff: draft form, support answer and suspension", async ({ browser }) => {
  const staff = await (await browser.newContext()).newPage();
  const user = await (await browser.newContext()).newPage();
  const subject = `Question ${Date.now()}`;
  await register(user, "Sam Suspended");
  await user.goto("/app/help");
  await user.getByLabel("Subject").fill(subject);
  await user.getByLabel("Message").fill("How do I print?");
  await user.getByRole("button", { name: "Send" }).click();
  await expect(user.getByText("Sent to support")).toBeVisible();

  await login(staff, "Staff", "rahul@medisense.example");
  await staff.getByRole("button", { name: "Support" }).click();
  await staff.getByLabel(`Answer to ${subject}`).fill("Open a report and press Print.");
  await staff.getByLabel(`Answer to ${subject}`).press("Enter");
  await user.reload();
  await expect(user.getByText("Open a report and press Print.")).toBeVisible();

  await staff.getByRole("button", { name: "Rules & dataset" }).click();
  await staff.getByRole("button", { name: "Draft a rule" }).click();
  await staff.getByLabel("Medicine 1").fill("metformin");
  await staff.getByLabel("Medicine 2").fill("amlodipine");
  await staff.getByLabel("Why it happens").fill("Test mechanism text.");
  await staff.getByLabel("Guidance").fill("Test guidance text.");
  await staff.getByLabel("Source").fill("Test source");
  await staff.getByRole("button", { name: "Save draft" }).click();
  await expect(staff.getByTestId("rule").filter({ hasText: "metformin + amlodipine" }).or(staff.getByTestId("rule").filter({ hasText: "amlodipine + metformin" }))).toContainText("Waiting for a second reviewer");

  const id = (await (await user.request.get("/api/auth/me")).json()).id as string;
  await staff.getByRole("button", { name: "Users" }).click();
  const row = staff.getByRole("row").filter({ hasText: id.slice(0, 6) });
  await expect(row.getByTestId("masked-email")).toContainText("*");
  await row.getByRole("button", { name: "Suspend" }).click();
  await expect(row).toContainText("suspended");
  await user.goto("/app");
  await expect(user).toHaveURL(/\/login/);

  for (const tab of ["Overview", "Audit log", "System health"]) {
    await staff.getByRole("button", { name: tab }).click();
    await expect(staff.getByRole("heading", { name: tab })).toBeVisible();
    await expect(staff.getByRole("alert").filter({ hasText: /\w/ })).toHaveCount(0);
  }
});
