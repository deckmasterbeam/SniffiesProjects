import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { SNIFFIES_ORIGIN, injectUserscript, mockSniffiesPage } from "../../fixtures/userscript.js";

const REPORTED_ID = "aaaaaaaaaaaaaaaaaaaaaaaa";
const OWN_ID = "cccccccccccccccccccccccc";
const ENDPOINT = "**/api/report";
const REPORT_BUTTON = "[data-sniffies-report-injection]";
const BACKDROP = "#snp-report-backdrop";

const HEADLINE = `
  <div data-testid="profileHeadlineTableContainer"><span class="headline">Looking for fun</span></div>`;

/** Opens the profile for the one in-radius marker and its three-dot menu. */
const openMenu = async (page: Page): Promise<void> => {
  await page.locator(`#${REPORTED_ID} [data-testid="cv-marker-avatar-image"]`).click();
  await page.locator('[data-testid="threedotButton"]').click();
  await expect(page.locator(REPORT_BUTTON)).toBeVisible();
};

/** Sniffies' socket URL carries the user's own id, which is how the script learns it. */
const observeOwnId = (page: Page): Promise<void> =>
  page.evaluate((id) => {
    new WebSocket(`wss://prod.ws.sniffies.com/?userId=${id}`);
  }, OWN_ID);

const load = async (page: Page, { signedIn = true } = {}): Promise<void> => {
  await page.routeWebSocket(/prod.ws.sniffies.com/, () => {});
  await injectUserscript(page);
  await page.goto(`${SNIFFIES_ORIGIN}/`);
  if (signedIn) {
    await observeOwnId(page);
  }
};

test.beforeEach(async ({ context }) => {
  await mockSniffiesPage(context);
});

test("adds one report button to the profile menu, even when the menu changes again", async ({
  page,
}) => {
  await load(page);
  await openMenu(page);
  await page.locator('[data-testid="profileOptionsContainer"]').evaluate((menu) => {
    menu.append(document.createElement("span"));
    menu.append(document.createElement("span"));
  });
  // Mutation observers run in a microtask; a round trip through the page lets them all finish.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));
  await expect(page.locator(REPORT_BUTTON)).toHaveCount(1);
});

test("does nothing until the user's own id has been seen", async ({ page }) => {
  await load(page, { signedIn: false });
  await openMenu(page);
  await page.locator(REPORT_BUTTON).click();
  await expect(page.locator("#snp-report-root")).toHaveCount(0);
});

test("posts the report and closes after thanking the user", async ({ page, context }) => {
  const sent: Record<string, unknown>[] = [];
  await context.route(ENDPOINT, (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await load(page);
  await page.evaluate((html) => document.body.insertAdjacentHTML("beforeend", html), HEADLINE);
  await openMenu(page);
  await page.locator(REPORT_BUTTON).click();
  await page.locator("#snp-report-message").fill("Asked for money");
  await page.locator("#snp-report-submit").click();

  await expect(page.locator("#snp-report-status")).toHaveText("Reported. Thank you!");
  await expect(page.locator(BACKDROP)).toBeHidden();
  expect(sent).toEqual([
    {
      reportType: "bot_suspected",
      reportedUserId: REPORTED_ID,
      reporterUserId: OWN_ID,
      message: "Asked for money",
      headlineText: "Looking for fun",
    },
  ]);
});

test("a failed submit says so and lets the user try again", async ({ page, context }) => {
  await context.route(ENDPOINT, (route) => route.fulfill({ status: 500, json: {} }));
  await load(page);
  await openMenu(page);
  await page.locator(REPORT_BUTTON).click();
  await page.locator("#snp-report-submit").click();

  await expect(page.locator("#snp-report-status")).toHaveText(
    "Failed to submit report. Please try again.",
  );
  await expect(page.locator("#snp-report-submit")).toBeEnabled();
  await expect(page.locator(BACKDROP)).toBeVisible();
});

test("cancel and a backdrop click both close without sending", async ({ page, context }) => {
  let calls = 0;
  await context.route(ENDPOINT, (route) => {
    calls++;
    return route.fulfill({ json: { ok: true } });
  });
  await load(page);
  await openMenu(page);

  await page.locator(REPORT_BUTTON).click();
  await expect(page.locator(BACKDROP)).toBeVisible();
  await page.locator("#snp-report-cancel").click();
  await expect(page.locator(BACKDROP)).toBeHidden();

  await page.locator(REPORT_BUTTON).click();
  await page.locator(BACKDROP).click({ position: { x: 2, y: 2 } });
  await expect(page.locator(BACKDROP)).toBeHidden();
  expect(calls).toBe(0);
});
