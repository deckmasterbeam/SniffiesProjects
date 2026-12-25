import { IDS } from "@core/ids.js";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SNIFFIES_ORIGIN, injectUserscript, mockSniffiesPage } from "../../fixtures/userscript.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { version: BUILT_VERSION } = JSON.parse(
  readFileSync(path.resolve(__dirname, "../../../userscript/package.json"), "utf-8"),
) as { version: string };

const BANNER = `#${IDS.updateBanner}`;

const releases = (context: BrowserContext, ...tags: string[]) =>
  context.route("https://api.github.com/**", (route) =>
    route.fulfill({ json: tags.map((tag_name) => ({ tag_name })) }),
  );

const openPanel = async (page: Page): Promise<void> => {
  await injectUserscript(page);
  await page.goto(`${SNIFFIES_ORIGIN}/`);
  await page.locator(`#${IDS.fab}`).click();
};

test.beforeEach(async ({ context }) => {
  await mockSniffiesPage(context);
});

test("the panel shows the version it was built with", async ({ page, context }) => {
  await releases(context);
  await openPanel(page);
  await expect(page.locator(`#${IDS.version}`)).toHaveText(`v${BUILT_VERSION}`);
});

test("offers an update when a newer userscript release is published", async ({ page, context }) => {
  await releases(context, "userscript-99.0.0", "chrome-100.0.0");
  await openPanel(page);
  await expect(page.locator(BANNER)).toBeVisible();
});

test("says nothing when the userscript is up to date", async ({ page, context }) => {
  await releases(context, "userscript-0.0.1", "chrome-100.0.0", "bookmarklet-100.0.0");
  await openPanel(page);
  await expect(page.locator(`#${IDS.version}`)).toBeVisible();
  await expect(page.locator(BANNER)).toBeHidden();
});

test("says nothing when the releases can't be fetched", async ({ page, context }) => {
  await context.route("https://api.github.com/**", (route) => route.fulfill({ status: 403 }));
  await openPanel(page);
  await expect(page.locator(`#${IDS.version}`)).toBeVisible();
  await expect(page.locator(BANNER)).toBeHidden();
});

test("dismissing the banner keeps it away after a reload", async ({ page, context }) => {
  await releases(context, "userscript-99.0.0");
  await openPanel(page);
  await expect(page.locator(BANNER)).toBeVisible();
  await page.locator(`#${IDS.updateDismiss}`).click();
  await expect(page.locator(BANNER)).toBeHidden();

  await page.reload();
  await page.locator(`#${IDS.fab}`).click();
  await expect(page.locator(`#${IDS.version}`)).toBeVisible();
  await expect(page.locator(BANNER)).toBeHidden();
});
