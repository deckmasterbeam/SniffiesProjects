import { IDS } from "@core/ids.js";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mockApi, sendXhr } from "../../fixtures/sniffies-api.js";
import { SNIFFIES_ORIGIN, injectUserscript, mockSniffiesPage } from "../../fixtures/userscript.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOCK_HTML = readFileSync(
  path.resolve(__dirname, "../../fixtures/sniffies-mock.html"),
  "utf-8",
);
const ICON_HOLDER_HTML = /<div data-testid="iconHolderRightBottom">[\s\S]*?<\/div>/;
const ICON_HOLDER = '[data-testid="iconHolderRightBottom"]';

const OWN_ID = "cccccccccccccccccccccccc";
const AUTH_CURRENT = `${SNIFFIES_ORIGIN}/api/authenticate/current`;

const connectSocket = async (page: Page): Promise<void> => {
  await page.routeWebSocket(/prod.ws.sniffies.com/, () => {});
  await page.evaluate((id) => {
    new WebSocket(`wss://prod.ws.sniffies.com/?userId=${id}`);
  }, OWN_ID);
};

test.beforeEach(async ({ context }) => {
  await mockSniffiesPage(context);
});

test.describe("floating action button", () => {
  const withoutIconRow = (context: BrowserContext) =>
    context.route(`${SNIFFIES_ORIGIN}/**`, (route) =>
      route.fulfill({ contentType: "text/html", body: MOCK_HTML.replace(ICON_HOLDER_HTML, "") }),
    );

  test("falls back to the page, then docks when the icon row appears later", async ({
    page,
    context,
  }) => {
    await withoutIconRow(context);
    await injectUserscript(page);
    await page.goto(`${SNIFFIES_ORIGIN}/`);
    await expect(page.locator(`body > #${IDS.fab}`)).toBeVisible();

    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div data-testid="iconHolderRightBottom"><button class="lower-map-icon"></button></div>',
      );
    });
    await expect(page.locator(`${ICON_HOLDER} > #${IDS.fab}`)).toBeVisible();
    await expect(page.locator(`#${IDS.fab}`)).toHaveCount(1);
  });
});

test.describe("user id logging", () => {
  test("pings the server with the user id without the panel ever opening", async ({
    page,
    context,
  }) => {
    const pings: Record<string, unknown>[] = [];
    await context.route("**/api/logInit", (route) => {
      pings.push(route.request().postDataJSON());
      return route.fulfill({ json: { ok: true } });
    });
    await injectUserscript(page);
    await page.goto(`${SNIFFIES_ORIGIN}/`);
    await connectSocket(page);

    await expect.poll(() => pings.length).toBe(1);
    expect(pings[0]).toMatchObject({ userId: OWN_ID, clientType: "userscript" });
    await expect(page.locator(`#${IDS.panel}`)).toBeHidden();
  });
});

test.describe("Sniffies Plus notice", () => {
  const PLUS_NOTICE = `#${IDS.premiumPlusNotice}`;

  const accountWith = (membership?: Record<string, unknown>) => ({
    user: { private: membership ? { appstoreMembership: membership } : {} },
  });

  /** Sniffies reports the account at load; the notice reads what it stored, so reload to see it. */
  const noticeAfterLoading = async (
    page: Page,
    context: BrowserContext,
    account: unknown,
  ): Promise<ReturnType<Page["locator"]>> => {
    await mockApi(context, { "/api/authenticate/current": account });
    await injectUserscript(page);
    await page.goto(`${SNIFFIES_ORIGIN}/`);
    await sendXhr(page, "POST", AUTH_CURRENT, {});
    await page.reload();
    await page.locator(`#${IDS.fab}`).click();
    await page.locator(`#${IDS.premiumDetails} > summary`).click();
    return page.locator(PLUS_NOTICE);
  };

  test("appears for an active membership", async ({ page, context }) => {
    const notice = await noticeAfterLoading(
      page,
      context,
      accountWith({ subscriptionStatus: "active" }),
    );
    await expect(notice).toBeVisible();
  });

  test("does not appear for a free account", async ({ page, context }) => {
    const notice = await noticeAfterLoading(page, context, accountWith());
    await expect(notice).toBeHidden();
  });

  test("does not appear once the membership has ended", async ({ page, context }) => {
    const notice = await noticeAfterLoading(
      page,
      context,
      accountWith({ subscriptionStatus: "active", end: "2020-01-01T00:00:00Z" }),
    );
    await expect(notice).toBeHidden();
  });
});
