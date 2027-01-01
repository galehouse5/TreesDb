// Imports a trip through the browser, finds it on the public pages, then removes
// it. Needs only New York in the database, so unlike the walkthrough it runs in
// CI (see seed.sql), against a production build.
import fs from "node:fs";
import { expect, test } from "@playwright/test";
import { STATE_FILE, type WalkthroughState } from "./global-setup";

const SITE = "Zz Smoke Test Grove";

test("a trip can be imported, found and removed", async ({ page }) => {
  const user: WalkthroughState = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  page.on("dialog", (dialog) => dialog.accept());

  await page.goto("/import");
  await page.waitForURL(/\/account\/login/);
  await page.locator('[name="email"]').fill(user.email);
  await page.locator('[name="password"]').fill(user.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/import");

  await page.getByRole("button", { name: "Start a new trip" }).click();
  await page.waitForURL(/\/import\/\d+\/trip$/);
  const tripId = page.url().match(/import\/(\d+)/)![1];
  await page.locator('[name="name"]').fill("zz smoke test trip");
  await page.locator('[name="date"]').fill("2024-06-15");
  await page.locator('[name="measurerContactInfo"]').fill("smoke@treesdb.invalid");
  await page.locator('[name="firstMeasurer"]').fill("Tester, Smoke");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.waitForURL(/\/sites$/);

  await page.locator('[name="name"]').fill(SITE);
  // A stand-in for the lookup, so this doesn't depend on the Census service.
  await page.route("**/api/import/county?*", (route) =>
    route.fulfill({ json: { county: route.request().url().includes("lat=42") ? "Tompkins" : "Elsewhere" } }),
  );
  const county = page.locator('[name="county"]');
  await page.locator('[name="coordinates"]').fill("41.5, -76.5");
  await expect(county).toHaveValue("Elsewhere");
  // Its own answer follows the coordinates; a typed one is left alone.
  await page.locator('[name="coordinates"]').fill("42.44333, -76.5");
  await expect(county).toHaveValue("Tompkins");
  await county.fill("Typed by hand");
  await page.locator('[name="coordinates"]').fill("41.5, -76.5");
  await page.waitForTimeout(1500);
  await expect(county).toHaveValue("Typed by hand");

  // Address search in the picker, answered here instead of by OpenStreetMap.
  await page.route("https://nominatim.openstreetmap.org/**", (route) =>
    route.fulfill({
      json: route.request().url().includes("Nowhere")
        ? []
        : [{ lat: "42.4501", lon: "-76.4801", display_name: "1 Oak St, Ithaca", boundingbox: ["42.45", "42.4502", "-76.4802", "-76.48"] }],
    }),
  );
  await page.getByRole("button", { name: "Pick on map" }).click();
  const placeSearch = page.getByRole("searchbox", { name: "Search for an address or place" });
  await placeSearch.fill("Nowhere");
  await placeSearch.press("Enter");
  await expect(page.getByText("Nothing found.")).toBeVisible();
  await placeSearch.fill("1 Oak St");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("Pin placed at 1 Oak St, Ithaca")).toBeVisible();
  await page.getByRole("button", { name: "Use this location" }).click();
  await expect(page.locator('[name="coordinates"]')).toHaveValue(/^42\.45010, -0?76\.48010$/);

  await page.locator('[name="coordinates"]').fill("42.44333, -76.5");
  await page.locator('[name="stateId"]').selectOption({ label: await stateLabel(page) });
  await page.locator('[name="county"]').fill("Tompkins");
  await page.locator('[name="ownershipType"]').fill("Public");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.waitForURL(/\/trees$/);

  await page.locator('[name="commonName"]').fill("Smoke Oak");
  await page.locator('[name="scientificName"]').fill("Quercus smokensis");
  await page.locator('[name="height"]').fill("101.5");
  await page.locator('[name="girth"]').fill("10' 6\"");
  await page.locator('form[id^="tree-form-"] button[name="intent"][value="save"]').click();
  await expect(page.locator('form[id^="tree-form-"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.waitForURL(/\/review$/);
  await page.getByRole("button", { name: "Finish" }).click();
  await page.waitForURL(/\/view\?finished=1$/);

  await page.locator('a[href^="/sites/"]').first().click();
  await page.waitForURL(/\/sites\/\d+$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(SITE);
  const sitePath = new URL(page.url()).pathname;

  const csv = await page.request.get(`/export${sitePath}`);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(await csv.text()).toContain("Quercus smokensis");

  await page.goto("/species/quercus-smokensis--smoke-oak");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Smoke Oak");
  await page.goto(`/search?term=${encodeURIComponent(SITE)}`);
  await expect(page.locator(`main a[href="${sitePath}"]`).first()).toBeVisible();

  await page.goto("/import");
  await page.locator(`form:has(input[value="${tripId}"])`).getByRole("button", { name: "Remove" }).click();
  await expect(page.locator(`form:has(input[value="${tripId}"])`)).toHaveCount(0);
  expect((await page.request.get(sitePath)).status()).toBe(404);
});

async function stateLabel(page: import("@playwright/test").Page): Promise<string> {
  const labels = await page.locator('[name="stateId"] option').allTextContents();
  return labels.find((label) => label.startsWith("New York"))!;
}
