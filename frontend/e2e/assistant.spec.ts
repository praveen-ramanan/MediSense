import { expect, test } from "@playwright/test";
import { login, register } from "./helpers";

// No AI key here: this is the chat that everyone gets, with or without a provider.

test("Lakshmi's list: ibuprofen is flagged, with its source", async ({ page }) => {
  await login(page, "Patient", "asha@example.com");
  await page.getByRole("button", { name: /Asha Kumar/ }).first().click();
  await page.getByRole("menuitemradio", { name: /Lakshmi Kumar/ }).click();
  await page.getByRole("link", { name: "Ask a question" }).click();
  await page.getByRole("button", { name: "Can I take ibuprofen with my current medicines?" }).click();
  const reply = page.getByTestId("chat-reply");
  await expect(reply.getByTestId("chat-result")).toHaveAttribute("data-status", "known");
  await expect(reply).toContainText("Coumadin");
  await expect(reply.getByRole("listitem").filter({ hasText: "ibuprofen + warfarin" })).toContainText("Source:");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/chat.png`, fullPage: true });

  // Another person must not see this answer.
  await page.getByRole("button", { name: /Lakshmi Kumar/ }).first().click();
  await page.getByRole("menuitemradio", { name: /Ravi Kumar/ }).click();
  await expect(page.getByTestId("chat-reply")).toHaveCount(0);
});

test("a misspelled name is confirmed, and an emergency gets the number", async ({ page }) => {
  await register(page, "Chat Tester");
  await page.goto("/app/assistant");
  const box = page.getByLabel("Your question");
  await box.fill("is warfrin ok with aspirin");
  await box.press("Enter");
  await expect(page.getByText("is this what you meant?")).toBeVisible();
  await expect(page.getByTestId("chat-result")).toHaveCount(0);
  await page.getByRole("button", { name: "Yes" }).click();
  await expect(page.getByTestId("chat-result")).toHaveAttribute("data-status", "known");

  await box.fill("I can't breathe after taking it");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByRole("link", { name: "Call 112" })).toBeVisible();
  await expect(page.getByTestId("chat-reply")).toHaveCount(2);
});

test("on a phone the chat is reachable and fits the screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await register(page, "Phone Tester");
  await page.getByRole("link", { name: "Ask a question" }).click();
  await page.getByRole("button", { name: "Is Dolo 650 OK with Combiflam?" }).click();
  await expect(page.getByTestId("chat-result")).toHaveAttribute("data-status", "duplicate");
  await expect(page.getByTestId("chat-result")).toBeInViewport({ ratio: 1 }); // the result, not the end of the answer
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/chat-phone.png` });
});
