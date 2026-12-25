import { IDS } from "@core/ids.js";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import {
  SNIFFIES_ORIGIN,
  injectUserscript,
  mockSniffiesPage,
  seedUserscriptStorage,
} from "../../fixtures/userscript.js";

const ENABLED_KEY = "sniffies-saved-phrases-enabled";
const CHATS_KEY = "sniffies-saved-phrases";

const COMPOSER = `
  <div id="chat">
    <div data-testid="chatInputComposer" data-context="chatHistory">
      <textarea data-testid="inputV2TextArea"></textarea>
    </div>
  </div>`;

const load = async (page: Page, seed: Record<string, string> = {}): Promise<void> => {
  await seedUserscriptStorage(page, { [ENABLED_KEY]: "true", ...seed });
  await injectUserscript(page);
  await page.goto(`${SNIFFIES_ORIGIN}/`);
  await page.evaluate((html) => document.body.insertAdjacentHTML("beforeend", html), COMPOSER);
};

const saved = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "[]"), CHATS_KEY);

test.beforeEach(async ({ context }) => {
  await mockSniffiesPage(context);
});

test("shows the row above the chat input once a chat opens", async ({ page }) => {
  await load(page);
  const bar = page.locator(".snp-saved-phrases");
  await expect(bar).toHaveCount(1);
  await expect(bar.locator("+ [data-testid=chatInputComposer]")).toHaveCount(1);
  await expect(bar.locator(".snp-saved-phrase-add")).toBeVisible();
});

test("tapping a saved message fills the chat input", async ({ page }) => {
  await load(page, {
    [CHATS_KEY]: JSON.stringify([{ message: "Hey, what's up?", title: "Greeting" }]),
  });
  await page.locator(".snp-saved-phrase-fill", { hasText: "Greeting" }).click();
  await expect(page.locator('[data-testid="inputV2TextArea"]')).toHaveValue("Hey, what's up?");
  await expect(page.locator('[data-testid="inputV2TextArea"]')).toBeFocused();
});

test("the + button saves a new message from the dialog", async ({ page }) => {
  await load(page);
  await page.locator(".snp-saved-phrase-add").click();
  const dialog = page.locator("dialog.snp-saved-phrase-dialog");
  await expect(dialog).toBeVisible();
  await dialog.locator('[name="title"]').fill("Hi");
  await dialog.locator('[name="message"]').fill("Hello there");
  await dialog.locator(".snp-saved-phrase-save").click();

  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".snp-saved-phrase-fill", { hasText: "Hi" })).toBeVisible();
  expect(await saved(page)).toEqual([{ message: "Hello there", title: "Hi" }]);
});

test("cancelling the dialog saves nothing", async ({ page }) => {
  await load(page);
  await page.locator(".snp-saved-phrase-add").click();
  await page.locator('dialog [name="message"]').fill("never saved");
  await page.locator(".snp-saved-phrase-cancel").click();
  await expect(page.locator("dialog.snp-saved-phrase-dialog")).toHaveCount(0);
  expect(await saved(page)).toEqual([]);
});

test("a message of only spaces is not saved", async ({ page }) => {
  await load(page);
  await page.locator(".snp-saved-phrase-add").click();
  await page.locator('dialog [name="message"]').fill("   ");
  await page.locator(".snp-saved-phrase-save").click();
  await expect(page.locator("dialog.snp-saved-phrase-dialog")).toBeVisible();
  expect(await saved(page)).toEqual([]);
});

test("removing a message asks first, and keeps it on cancel", async ({ page }) => {
  await load(page, { [CHATS_KEY]: JSON.stringify([{ message: "bye" }]) });
  const remove = page.locator(".snp-saved-phrase-remove");

  page.once("dialog", (d) => d.dismiss());
  await remove.click();
  await expect(page.locator(".snp-saved-phrase")).toHaveCount(1);

  page.once("dialog", (d) => d.accept());
  await remove.click();
  await expect(page.locator(".snp-saved-phrase")).toHaveCount(0);
  expect(await saved(page)).toEqual([]);
});

test("switching Saved Phrases off in the panel removes the row", async ({ page }) => {
  await load(page);
  await expect(page.locator(".snp-saved-phrases")).toHaveCount(1);
  await page.locator(`#${IDS.fab}`).click();
  await page.locator(`#${IDS.savedPhrasesDetails} > summary`).click();
  await page.locator(`#${IDS.savedPhrasesEnabled}`).uncheck();
  await expect(page.locator(".snp-saved-phrases")).toHaveCount(0);
});

test("shows no row when Saved Phrases is off", async ({ page }) => {
  await load(page, { [ENABLED_KEY]: "false" });
  await expect(page.locator(".snp-saved-phrases")).toHaveCount(0);
});

test("the row stays hidden on the profile view's chat input", async ({ page }) => {
  await load(page);
  await page.locator('[data-testid="chatInputComposer"]').evaluate((el) => {
    el.setAttribute("data-context", "profile");
  });
  await expect(page.locator(".snp-saved-phrases")).toBeHidden();
});
