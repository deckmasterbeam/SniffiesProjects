import { IDS } from "@core/ids.js";
import { expect, test } from "@playwright/test";
import { SNIFFIES_ORIGIN, injectUserscript, mockSniffiesPage } from "../../fixtures/userscript.js";

test("userscript direct-injects and mounts the FAB panel", async ({ page, context }) => {
  await mockSniffiesPage(context);
  await injectUserscript(page);
  await page.goto(`${SNIFFIES_ORIGIN}/`);

  const fab = page.locator(`#${IDS.fab}`);
  await expect(fab).toBeVisible();
  await fab.click();

  const panel = page.locator(`#${IDS.panel}`);
  await expect(panel).toBeVisible();
  await expect(panel.locator(`#${IDS.premiumRoot}`)).toBeVisible();
});
