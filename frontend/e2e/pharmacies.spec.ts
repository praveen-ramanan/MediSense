import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

// The map services are replaced by fixed answers: tests must not load free public servers.
const HERE = { latitude: 13.0827, longitude: 80.2707 };
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function open(page: Page, overpass: (url: string) => object | null) {
  await page.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/png", body: PIXEL }));
  await page.route("https://nominatim.openstreetmap.org/**", (r) => r.fulfill({ json: [{ lat: "13.0418", lon: "80.2341", display_name: "T. Nagar, Chennai, India" }] }));
  await page.route(/overpass/, (r) => {
    const json = overpass(r.request().url());
    return json ? r.fulfill({ json }) : r.fulfill({ status: 504, body: "busy" });
  });
  await login(page, "Patient", "asha@example.com");
  await page.waitForURL(/\/app$/);
  await page.goto("/app/pharmacies");
}
const pharmacies = (lat: number, lon: number) => ({
  elements: [
    { type: "node", id: 1, lat: lat + 0.004, lon, tags: { name: "Far <b>Pharmacy</b>" } },
    { type: "node", id: 2, lat: lat + 0.001, lon, tags: { name: "Near Pharmacy" } },
  ],
});

test("shows the nearest pharmacies around you as numbered pins", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(HERE);
  await open(page, () => pharmacies(HERE.latitude, HERE.longitude));
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.locator(".map-pin")).toHaveText(["1", "2"]);
  await expect(page.getByText("Near Pharmacy").first()).toBeVisible();
  await expect(page.getByText("Far <b>Pharmacy</b>").first()).toBeVisible();
  await expect(page.getByText("OpenStreetMap", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "radar" }).click();
  await expect(page.locator(".map-pin")).toHaveCount(0);
});

test("works without location by searching a place, and falls back to the second server", async ({ page }) => {
  const asked: string[] = [];
  await open(page, (url) => { asked.push(new URL(url).host); return url.includes("kumi") ? pharmacies(13.0418, 80.2341) : null; });
  await page.getByLabel("Search near a place").fill("T. Nagar");
  await page.getByRole("button", { name: "Search this place" }).click();
  await expect(page.locator(".map-pin")).toHaveCount(2);
  expect(asked).toEqual(["overpass-api.de", "overpass.kumi.systems"]);
});

test("says SAMPLE when location is refused and when no server answers", async ({ page }) => {
  await open(page, () => null);
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByRole("main").getByRole("status").filter({ hasText: /did not share your location/ })).toBeVisible();
  await page.getByLabel("Search near a place").fill("T. Nagar");
  await page.getByRole("button", { name: "Search this place" }).click();
  await expect(page.getByRole("main").getByRole("status").filter({ hasText: /could not be reached, so these are SAMPLE pins/ })).toBeVisible();
});
