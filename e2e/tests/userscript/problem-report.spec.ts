import { IDS } from "@core/ids.js";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { SNIFFIES_ORIGIN, injectUserscript, mockSniffiesPage } from "../../fixtures/userscript.js";

const ENDPOINT = "**/api/problem-report";

const openDialog = async (page: Page): Promise<void> => {
  await injectUserscript(page);
  await page.goto(`${SNIFFIES_ORIGIN}/`);
  await page.locator(`#${IDS.fab}`).click();
  // The button only exists in a build made with PROBLEM_REPORT_ENABLED=true (see e2e/README.md).
  const open = page.locator(".snp-problem-report-open");
  test.skip((await open.count()) === 0, "dist/ was built without PROBLEM_REPORT_ENABLED=true");
  await open.click();
};

test.beforeEach(async ({ context }) => {
  await mockSniffiesPage(context);
});

test("sends the report with the client and version, then closes", async ({ page, context }) => {
  const sent: { body: Record<string, unknown>; auth: string | undefined }[] = [];
  await context.route(ENDPOINT, (route) => {
    const request = route.request();
    sent.push({ body: request.postDataJSON(), auth: request.headers().authorization });
    return route.fulfill({ json: { ok: true } });
  });
  await openDialog(page);

  const dialog = page.locator("dialog.snp-problem-report-dialog");
  await dialog.locator('[name="description"]').fill("The filter menu will not open");
  await dialog.locator('[name="email"]').fill("me@example.com");
  await dialog.locator(".snp-problem-report-send").click();

  await expect(dialog.locator(".snp-problem-report-status")).toHaveText("Sent. Thank you!");
  await expect(dialog).toBeHidden();
  expect(sent).toHaveLength(1);
  expect(sent[0]!.body).toMatchObject({
    description: "The filter menu will not open",
    email: "me@example.com",
    clientType: "userscript",
  });
  expect(sent[0]!.body.version).toEqual(expect.any(String));
  expect(sent[0]!.auth).toMatch(/^Bearer /);
});

test("leaves the email out when none is given", async ({ page, context }) => {
  let body: Record<string, unknown> = {};
  await context.route(ENDPOINT, (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ json: { ok: true } });
  });
  await openDialog(page);
  await page.locator('dialog [name="description"]').fill("Something broke");
  await page.locator(".snp-problem-report-send").click();
  await expect(page.locator(".snp-problem-report-status")).toHaveText("Sent. Thank you!");
  expect(body).not.toHaveProperty("email");
});

test("stays open and lets you retry when the server refuses", async ({ page, context }) => {
  await context.route(ENDPOINT, (route) => route.fulfill({ status: 500, json: {} }));
  await openDialog(page);
  await page.locator('dialog [name="description"]').fill("Something broke");
  const send = page.locator(".snp-problem-report-send");
  await send.click();

  await expect(page.locator(".snp-problem-report-status")).toHaveText(
    "Failed to send. Please try again.",
  );
  await expect(page.locator("dialog.snp-problem-report-dialog")).toBeVisible();
  await expect(send).toBeEnabled();
});

test("won't send a description of only spaces", async ({ page, context }) => {
  let calls = 0;
  await context.route(ENDPOINT, (route) => {
    calls++;
    return route.fulfill({ json: { ok: true } });
  });
  await openDialog(page);
  await page.locator('dialog [name="description"]').fill("   ");
  await page.locator(".snp-problem-report-send").click();
  expect(calls).toBe(0);
  await expect(page.locator("dialog.snp-problem-report-dialog")).toBeVisible();
});

test("cancel closes the dialog without sending", async ({ page, context }) => {
  let calls = 0;
  await context.route(ENDPOINT, (route) => {
    calls++;
    return route.fulfill({ json: { ok: true } });
  });
  await openDialog(page);
  await page.locator(".snp-problem-report-cancel").click();
  await expect(page.locator("dialog.snp-problem-report-dialog")).toBeHidden();
  expect(calls).toBe(0);
});
