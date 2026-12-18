import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { mockApi, sendXhr } from "../../fixtures/sniffies-api.js";
import {
  SNIFFIES_ORIGIN,
  injectUserscript,
  mockSniffiesPage,
  seedUserscriptStorage,
} from "../../fixtures/userscript.js";

const PREMIUM_KEY = "sniffies-premium-features-enabled";
const FLAGS_KEY = "sniffies-premium-feature-flags";
const MESSAGES_URL = `${SNIFFIES_ORIGIN}/api/messages?conversationId=c1`;
const ME = "aaaaaaaaaaaaaaaaaaaaaaaa";
const THEM = "bbbbbbbbbbbbbbbbbbbbbbbb";

// Newest first, as the API returns them. They have read up to my second message.
const THREAD = {
  messages: [
    { _id: "m3", author: ME },
    { _id: "m2", author: ME },
    { _id: "m1", author: THEM },
  ],
  lastReadMessageIds: { [THEM]: "m2" },
};

const CHAT_DOM = `
  <div id="thread">
    <div class="chat-message-container" id="row-m1"><span id="message-m1">hi</span></div>
    <div class="chat-message-container" id="row-m2"><span id="message-m2">hello</span></div>
    <div class="chat-message-container" id="row-m3"><span id="message-m3">anyone there?</span></div>
    <div class="chat-message-container read-receipt-warn" id="upgrade">Upgrade to see read receipts</div>
  </div>`;

const load = async (page: Page, seed: Record<string, string> = {}): Promise<void> => {
  await seedUserscriptStorage(page, seed);
  await injectUserscript(page);
  await page.goto(`${SNIFFIES_ORIGIN}/`);
  await page.evaluate((html) => document.body.insertAdjacentHTML("beforeend", html), CHAT_DOM);
  await sendXhr(page, "GET", MESSAGES_URL);
};

test.beforeEach(async ({ context }) => {
  await mockSniffiesPage(context);
  await mockApi(context, { "/api/messages": THREAD });
});

test("marks the newest message they have read as Seen", async ({ page }) => {
  await load(page);
  await expect(page.locator("#row-m2 [data-sniffies-read-marker]")).toContainText("Seen");
  await expect(page.locator("#row-m2")).toHaveClass(/read/);
  await expect(page.locator("[data-sniffies-read-marker]")).toHaveCount(1);
});

test("hides Sniffies' upgrade prompt so it can't cover the marker", async ({ page }) => {
  await load(page);
  await expect(page.locator("#upgrade")).toHaveCSS("visibility", "hidden");
});

test("does nothing while the premium master switch is off", async ({ page }) => {
  await load(page, { [PREMIUM_KEY]: "false" });
  await expect(page.locator("[data-sniffies-read-marker]")).toHaveCount(0);
  await expect(page.locator("#upgrade")).toHaveCSS("visibility", "visible");
});

test("does nothing while the read receipts switch is off", async ({ page }) => {
  await load(page, { [FLAGS_KEY]: JSON.stringify({ readReceipts: false }) });
  await expect(page.locator("[data-sniffies-read-marker]")).toHaveCount(0);
});

test("moves the marker when another chat opens", async ({ page, context }) => {
  await load(page);
  await expect(page.locator("#row-m2 [data-sniffies-read-marker]")).toHaveCount(1);

  await mockApi(context, {
    "/api/messages": {
      messages: [{ _id: "m3", author: ME }],
      lastReadMessageIds: { [THEM]: "m3" },
    },
  });
  await sendXhr(page, "GET", `${SNIFFIES_ORIGIN}/api/messages?conversationId=c2`);
  await expect(page.locator("#row-m3 [data-sniffies-read-marker]")).toHaveCount(1);
  await expect(page.locator("#row-m2 [data-sniffies-read-marker]")).toHaveCount(0);
});
