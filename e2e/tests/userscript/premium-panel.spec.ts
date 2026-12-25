import { IDS } from "@core/ids.js";
import { expect, test } from "@playwright/test";
import {
  SNIFFIES_ORIGIN,
  injectUserscript,
  mockSniffiesPage,
  seedUserscriptStorage,
} from "../../fixtures/userscript.js";

const ICON_HOLDER = '[data-testid="iconHolderRightBottom"]';
const AUTH_CURRENT = "https://uswapi.sniffies.com/api/authenticate/current";
const PREMIUM_KEY = "sniffies-premium-features-enabled";
const FLAGS_KEY = "sniffies-premium-feature-flags";
const HAS_PLUS_KEY = "sniffies-has-plus";

const storage = (page: import("@playwright/test").Page, key: string) =>
  page.evaluate((k) => localStorage.getItem(k), key);

const openPremium = async (page: import("@playwright/test").Page) => {
  await page.locator(`#${IDS.fab}`).click();
  await page.locator(`#${IDS.premiumDetails} > summary`).click();
};

test.beforeEach(async ({ context }) => {
  await mockSniffiesPage(context);
});

test("FAB docks in the icon row and opens and closes the panel", async ({ page }) => {
  await injectUserscript(page);
  await page.goto(`${SNIFFIES_ORIGIN}/`);
  const fab = page.locator(`#${IDS.fab}`);
  const panel = page.locator(`#${IDS.panel}`);
  await expect(page.locator(`${ICON_HOLDER} > #${IDS.fab}`)).toBeVisible();
  await expect(panel).toBeHidden();

  await fab.click();
  await expect(panel).toBeVisible();
  await fab.click();
  await expect(panel).toBeHidden();

  await fab.click();
  await panel.locator(`#${IDS.close}`).click();
  await expect(panel).toBeHidden();
});

test("master switch and per-feature switches persist across a reload", async ({ page }) => {
  await injectUserscript(page);
  await page.goto(`${SNIFFIES_ORIGIN}/`);
  await openPremium(page);
  await page.locator(`#${IDS.premiumEnabled}`).uncheck();
  expect(await storage(page, PREMIUM_KEY)).toBe("false");
  await page.locator(`#${IDS.premiumEnabled}`).check();
  // Flags default to on, so turn two off.
  await page.locator(`#${IDS.premiumFlagLocation}`).uncheck();
  await page.locator(`#${IDS.premiumFlagPhotos}`).uncheck();
  expect(JSON.parse((await storage(page, FLAGS_KEY))!)).toMatchObject({
    location: false,
    boundary: true,
    photos: false,
  });

  await page.reload();
  await page.locator(`#${IDS.fab}`).click();
  // The section's own open/closed state is remembered too.
  await expect(page.locator(`#${IDS.premiumEnabled}`)).toBeChecked();
  await expect(page.locator(`#${IDS.premiumFlagLocation}`)).not.toBeChecked();
  await expect(page.locator(`#${IDS.premiumFlagBoundary}`)).toBeChecked();
  await expect(page.locator(`#${IDS.premiumFlagPhotos}`)).not.toBeChecked();
});

test("master off greys out the per-feature switches", async ({ page }) => {
  await seedUserscriptStorage(page, { [PREMIUM_KEY]: "false" });
  await injectUserscript(page);
  await page.goto(`${SNIFFIES_ORIGIN}/`);
  await openPremium(page);

  for (const id of ["location", "boundary", "photos", "read-receipts"]) {
    await expect(page.locator(`#premium-flag-${id}`)).toBeDisabled();
  }
  await page.locator(`#${IDS.premiumEnabled}`).check();
  for (const id of ["location", "boundary", "photos", "read-receipts"]) {
    await expect(page.locator(`#premium-flag-${id}`)).toBeEnabled();
  }
});

for (const [name, user, plus] of [
  [
    "active Plus membership",
    { private: { appstoreMembership: { name: "Plus", subscriptionStatus: "active" } } },
    true,
  ],
  // A free account has no appstoreMembership key at all.
  ["free account", { private: { profile: {} } }, false],
] as const) {
  test(`Plus notice for ${name}`, async ({ page, context }) => {
    await context.route(AUTH_CURRENT, (route) =>
      route.fulfill({
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify({ user }),
      }),
    );
    await injectUserscript(page);
    await page.goto(`${SNIFFIES_ORIGIN}/`);
    await page.evaluate((url) => fetch(url, { method: "POST" }), AUTH_CURRENT);
    await expect.poll(() => storage(page, HAS_PLUS_KEY)).toBe(String(plus));

    // The notice is read when the panel is built, so it shows from the next load.
    await page.reload();
    await openPremium(page);
    const notice = page.locator(`#${IDS.premiumPlusNotice}`);
    if (plus) {
      await expect(notice).toBeVisible();
    } else {
      await expect(notice).toBeHidden();
    }
  });
}
