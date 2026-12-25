import { IDS } from "@core/ids.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SNIFFIES_ORIGIN } from "../../fixtures/constants.js";
import { expect, test } from "../../fixtures/tampermonkey.js";

// The fixture launches its own browser, so the canary project's `storageState` doesn't reach it.
const AUTH_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.auth/user.json",
);

test("the Tampermonkey userscript mounts on live sniffies.com", async ({ context }) => {
  await context.setStorageState(AUTH_FILE);
  const page = await context.newPage();
  await page.goto(`${SNIFFIES_ORIGIN}/`);

  const fab = page.locator(`#${IDS.fab}`);
  await expect(fab).toBeVisible({ timeout: 30_000 });
  // Let the site finish rendering, so the recording shows it and we know our button survived.
  await page.waitForTimeout(8_000);
  await expect(fab).toBeVisible();
});
