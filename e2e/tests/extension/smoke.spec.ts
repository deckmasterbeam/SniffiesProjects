import { IDS } from "@core/ids.js";
import { STRINGS } from "../../../core/src/strings.js";
import { expect, SNIFFIES_ORIGIN, test } from "../../fixtures/extension.js";
import { setExtensionStorage } from "../../fixtures/storage.js";

test("extension loads and injects on the fixture page", async ({ context, extensionId }) => {
  expect(extensionId).toMatch(/^[a-p]{32}$/);

  await setExtensionStorage(context, { sniffiesUserId: "cccccccccccccccccccccccc" });

  const page = await context.newPage();
  await page.goto(`${SNIFFIES_ORIGIN}/`);

  // Within-radius marker
  await page
    .locator(
      '[data-testid="markerUserContainer"][data-within-radius="true"] [data-testid="cv-marker-avatar-image"]',
    )
    .click();

  const nameLabel = page.locator('[data-testid="cruiserNameLabel"]');
  await expect(nameLabel).toBeVisible({ timeout: 5_000 });

  // The report entry mounts inside the three-dot options menu, only exists once opened.
  await page.locator('[data-testid="threedotButton"]').click();
  const reportButton = page.locator(
    '[data-testid="profileOptionsContainer"] [data-sniffies-report-injection]',
  );
  await expect(reportButton).toHaveText(STRINGS.report.menuButton, { timeout: 5_000 });

  await reportButton.click();
  const modalStatus = page.locator(`#${IDS.reportStatus}`);
  await page.locator(`#${IDS.reportSubmit}`).click();
  await expect(modalStatus).toHaveText(STRINGS.report.submitted, { timeout: 5_000 });
});
