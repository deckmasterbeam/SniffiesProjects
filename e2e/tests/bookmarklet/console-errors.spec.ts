import { IDS } from "@core/ids.js";
import { expect, test } from "@playwright/test";
import { SNIFFIES_ORIGIN, mockSniffiesPage, tapBookmarklet } from "../../fixtures/bookmarklet.js";

test("full pass produces no console or page errors", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.push(msg.text());
    }
  });

  await mockSniffiesPage(context);
  // The update check asks GitHub for releases; a rate-limited 403 would log an error unrelated to
  // the bookmarklet.
  await context.route("https://api.github.com/**", (route) => route.fulfill({ json: [] }));
  // The fixture's marker avatars point at a host that doesn't resolve, which
  // would log a resource error that has nothing to do with the bookmarklet.
  await context.route("https://cdn.sniffies.test/**", (route) =>
    route.fulfill({ contentType: "image/jpeg", body: "" }),
  );
  await page.goto(`${SNIFFIES_ORIGIN}/`);
  await tapBookmarklet(page);

  await page.locator('[data-testid="markerUserContainer"][data-within-radius="true"]').click();
  await expect(page.locator('[data-testid="cruiserNameLabel"]')).toBeVisible();

  await page.locator(`#${IDS.fab}`).click();
  await page.locator(`#${IDS.premiumDetails} > summary`).click();
  await page.locator(`#${IDS.premiumBorder} .premium-feature-toggle`).click();
  await page.locator(`#${IDS.profileBorderTab}`).selectOption("current-tab");
  await page.locator(`#${IDS.profileBorderSave}`).click();
  await page.locator(`#${IDS.premiumEnabled}`).uncheck();
  await page.locator(`#${IDS.close}`).click();
  await tapBookmarklet(page);

  await page.locator('[data-testid="markerUserContainer"][data-within-radius="false"]').click();

  expect(errors).toEqual([]);
});
