import type { BrowserContext } from "@playwright/test";
import { readFileSync } from "node:fs";
import { SNIFFIES_ORIGIN } from "../../fixtures/constants.js";
import { expect, test, useDynamicContentScriptApi } from "../../fixtures/tampermonkey.js";

const PROBE = `<script>
  window.__ranBeforePage =
    window.__sniffiesInjected === true &&
    !String(XMLHttpRequest.prototype.open).includes("[native code]");
</script>`;

const FIXTURE_HTML = readFileSync(
  new URL("../../fixtures/sniffies-mock.html", import.meta.url),
  "utf-8",
).replace("<head>", `<head>${PROBE}`);

const openMockPage = async (context: BrowserContext) => {
  await context.route(`${SNIFFIES_ORIGIN}/**`, (route) =>
    route.fulfill({ contentType: "text/html", body: FIXTURE_HTML }),
  );
  const page = await context.newPage();
  await page.goto(`${SNIFFIES_ORIGIN}/`);
  return page;
};

const openAndExpectRunning = async (context: BrowserContext) => {
  const page = await openMockPage(context);
  await expect(page.locator("#snp-fab")).toBeVisible();
  expect(await page.evaluate("window.__sniffiesInjected")).toBe(true);
  return page;
};

test("Tampermonkey installs and runs the userscript with default settings", async ({ context }) => {
  await openAndExpectRunning(context);
});

test("in UserScripts API Dynamic mode, it runs before the page's scripts", async ({ context }) => {
  await useDynamicContentScriptApi(context);
  const page = await openAndExpectRunning(context);
  expect(await page.evaluate("window.__ranBeforePage")).toBe(true);
});

test("with default settings, it runs before the page's scripts", async ({ context }) => {
  const page = await openAndExpectRunning(context);
  // Expected to fail: Tampermonkey's default "UserScripts API" mode injects the userscript after
  // the page's first inline script, despite `@run-at document-start`. Marked only here, so an
  // install or run failure above still counts. If this starts passing, Playwright reports it:
  // the default now runs us first, so drop this line and update e2e/README.md.
  test.fail();
  expect(await page.evaluate("window.__ranBeforePage")).toBe(true);
});
