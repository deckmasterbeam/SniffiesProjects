import { test as base, chromium, type BrowserContext, type Page } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mockServerApis } from "./server-mocks.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TAMPERMONKEY_PATH = path.resolve(__dirname, "../.tampermonkey");
const USERSCRIPT_PATH = path.resolve(__dirname, "../../userscript/dist/sniffies-tools.user.js");

/** Flips Chrome's per-extension switch; without it Tampermonkey can't run any script. */
const allowUserScripts = async (context: BrowserContext, extensionId: string) => {
  const page = await context.newPage();
  await page.goto(`chrome://extensions/?id=${extensionId}`);
  const toggle = page.getByRole("button", { name: /^Allow User Scripts/ });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.close();
};

const installUserscript = async (context: BrowserContext) => {
  const code = readFileSync(USERSCRIPT_PATH);
  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/javascript; charset=utf-8" });
    response.end(code);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const page = await context.newPage();
    const url = `http://127.0.0.1:${port}/sniffies-tools.user.js`;
    const isAskPage = (p: Page) => p.url().includes("/ask.html");
    // Right after the switch flips, Tampermonkey isn't listening yet and the URL is a plain
    // download, so keep opening it until the Install tab shows up.
    await expect(async () => {
      if (!context.pages().some(isAskPage)) {
        const opened = context.waitForEvent("page", { predicate: isAskPage, timeout: 3_000 });
        // The goto is aborted either way: by the download, or by Tampermonkey taking over.
        await page.goto(url).catch(() => {});
        await opened;
      }
    }).toPass({ timeout: 30_000 });
    const askPage = context.pages().find(isAskPage)!;
    const closed = askPage.waitForEvent("close");
    await askPage.getByRole("button", { name: "Install" }).click();
    await closed;
    await page.close();
  } finally {
    server.close();
  }
};

/**
 * Switches Tampermonkey's "Content Script API" from its default to "UserScripts API Dynamic",
 * the way a user does it in the dashboard.
 */
export const useDynamicContentScriptApi = async (context: BrowserContext) => {
  const page = await context.newPage();
  const extensionId = new URL(context.serviceWorkers()[0].url()).host;
  await page.goto(`chrome-extension://${extensionId}/options.html#nav=settings`);
  const selectWith = (option: string) =>
    page.locator("select:visible").filter({ has: page.locator("option", { hasText: option }) });
  // The setting is hidden until the config mode is Advanced. The first match is that mode select.
  await selectWith("Advanced").first().selectOption({ label: "Advanced" });
  const api = selectWith("UserScripts API Dynamic");
  await api.selectOption({ label: "UserScripts API Dynamic" });
  const save = page.locator('input[value="Save"]:visible, button:visible:has-text("Save")');
  await page
    .locator("table")
    .filter({ has: api })
    .filter({ has: save })
    .last()
    .locator(save)
    .click();
  // In this mode Tampermonkey registers our script with Chrome itself. Wait for that rather than
  // a fixed delay; in the default mode it never shows up here.
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await chrome.userScripts.getScripts()).some((script) =>
          script.js?.some((source) => source.code?.includes("__sniffiesInjected")),
        ),
      ),
    )
    .toBe(true);
  await page.close();
};

/** A context with the real Tampermonkey loaded and the built userscript installed in it. */
export const test = base.extend<{ context: BrowserContext }>({
  context: async ({}, use, testInfo) => {
    base.skip(
      !existsSync(TAMPERMONKEY_PATH),
      "No Tampermonkey copy in e2e/.tampermonkey — see e2e/README.md",
    );
    const context = await chromium.launchPersistentContext("", {
      headless: false,
      // The config's `video` option doesn't reach a context we launch ourselves.
      recordVideo: { dir: testInfo.outputDir },
      args: [
        `--disable-extensions-except=${TAMPERMONKEY_PATH}`,
        `--load-extension=${TAMPERMONKEY_PATH}`,
      ],
    });
    // Tampermonkey opens tabs on its own site (welcome, install helper); keep them offline.
    await context.route(/^https:\/\/(www\.)?tampermonkey\.net\//, (route) =>
      route.fulfill({ contentType: "text/html", body: "" }),
    );
    await mockServerApis(context);

    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await allowUserScripts(context, new URL(worker.url()).host);
    await installUserscript(context);

    // Only the tabs the test itself opens, not the setup ones above.
    const testPages: Page[] = [];
    context.on("page", (page) => testPages.push(page));
    await use(context);
    await context.close(); // finishes writing the videos
    for (const page of testPages) {
      await testInfo.attach("video", {
        path: await page.video()!.path(),
        contentType: "video/webm",
      });
    }
  },
});

export const expect = test.expect;
