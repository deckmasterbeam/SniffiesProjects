import type { BrowserContext, Page } from "@playwright/test";
import { deliverFrames, routeLiveSocket } from "../../fixtures/bot-block.js";
import { expect, SNIFFIES_ORIGIN, test } from "../../fixtures/extension.js";
import {
  CASES,
  joinedFrames,
  mapIds,
  profiles,
  responses,
  searchIds,
} from "../../fixtures/profile-filters.js";
import { mockApi } from "../../fixtures/sniffies-api.js";
import {
  expectBodyStripped,
  mockSniffiesApi,
  OWNED_FILTERS,
  pageRequestingTheMapAtOnce,
} from "../../fixtures/stat-takeover.js";
import { getExtensionStorage, setExtensionStorage } from "../../fixtures/storage.js";

/**
 * Same cases as `tests/userscript/profile-filters.spec.ts`, against the real extension: its state
 * reaches the page hook by message after load, so the first assertion polls for it.
 */

const load = async (context: BrowserContext, filters: unknown, enabled = true): Promise<Page> => {
  await mockApi(context, responses());
  await context.route("https://api.github.com/**", (route) => route.fulfill({ json: [] }));
  await setExtensionStorage(context, {
    sniffiesUserId: "cccccccccccccccccccccccc",
    profileFiltersEnabled: enabled,
    profileFilters: filters,
  });
  const page = await context.newPage();
  await routeLiveSocket(page, joinedFrames());
  await page.goto(`${SNIFFIES_ORIGIN}/`);
  return page;
};

for (const { name, filters, keeps } of CASES) {
  test(`${name}: the map init, an Apply result and live frames keep ${keeps.length} of 5`, async ({
    context,
  }) => {
    const page = await load(context, filters);

    await expect.poll(() => mapIds(page)).toEqual(keeps);
    expect(await searchIds(page)).toEqual(keeps);

    const { addEventListener, onmessage } = await deliverFrames(page);
    const expected = keeps.map((id) => `userJoined:${id}`);
    expect(addEventListener).toEqual(expected);
    expect(onmessage).toEqual(expected);
  });
}

test("the master switch off filters nothing, whatever is set", async ({ context }) => {
  const [, { filters }] = CASES;
  const page = await load(context, filters, false);
  // Give the extension's state time to arrive, so "nothing filtered" isn't just "not loaded yet".
  await page.waitForTimeout(500);

  const everyone = profiles().map((p) => p._id);
  expect(await mapIds(page)).toEqual(everyone);
  expect(await searchIds(page)).toEqual(everyone);
});

test("filters combine: a profile has to pass all of them", async ({ context }) => {
  const page = await load(context, {
    gender: { enabled: true, genders: ["man"] },
    height: { enabled: true, min: 170, max: 190, includeUnspecified: false },
    online: { enabled: true, minutes: 60 },
  });
  // Men, 170–190 cm, seen within the hour: man180 only (stale is out on time, tall200 on height).
  await expect.poll(() => mapIds(page)).toEqual(["man180"]);
});

/** Clicks the real switch in the popup, and waits for the extension to save it. */
const setSwitchInPopup = async (context: BrowserContext, extensionId: string, on: boolean) => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);
  await popup.locator("#profile-filters-enabled").setChecked(on);
  await expect
    .poll(async () => (await getExtensionStorage(context)).profileFiltersEnabled)
    .toBe(on);
  await popup.close();
};

const expectSwitchInPopup = async (context: BrowserContext, extensionId: string, on: boolean) => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);
  await expect(popup.locator("#profile-filters-enabled")).toBeChecked({ checked: on });
  await popup.close();
};

test("the master switch set in the popup is remembered across a reload, on and off", async ({
  context,
  extensionId,
}) => {
  const [, { filters, keeps }] = CASES;
  const everyone = profiles().map((p) => p._id);
  const page = await load(context, filters, false);

  await setSwitchInPopup(context, extensionId, true);
  await page.reload();
  await expect.poll(() => mapIds(page)).toEqual(keeps);
  await expectSwitchInPopup(context, extensionId, true);

  await setSwitchInPopup(context, extensionId, false);
  await page.reload();
  await page.waitForTimeout(500);
  expect(await mapIds(page)).toEqual(everyone);
  await expectSwitchInPopup(context, extensionId, false);
});

/**
 * The copy of the settings kept in the page's storage is only updated by an open Sniffies tab, so
 * a request made as the page loads has to wait for the extension's own settings.
 */
for (const { name, tabOpen } of [
  { name: "with a Sniffies tab open", tabOpen: true },
  { name: "with no Sniffies tab open", tabOpen: false },
]) {
  test(`switched on ${name}, the next load's first request already follows it`, async ({
    context,
    extensionId,
  }) => {
    const posted = await mockSniffiesApi(context);
    await setExtensionStorage(context, {
      sniffiesUserId: "cccccccccccccccccccccccc",
      profileFiltersEnabled: false,
      profileFilters: OWNED_FILTERS,
    });
    const mirrorSays = (page: Page, enabled: boolean) =>
      page.waitForFunction(
        (expected) =>
          localStorage.getItem("snp-applied-profile-filters")?.includes(`"enabled":${expected},`),
        enabled,
      );
    let page = await context.newPage();
    await page.goto(`${SNIFFIES_ORIGIN}/`);
    await mirrorSays(page, false);
    if (!tabOpen) {
      await page.close();
    }

    await setSwitchInPopup(context, extensionId, true);
    if (tabOpen) {
      await mirrorSays(page, true);
      await page.close();
    }

    await pageRequestingTheMapAtOnce(context);
    page = await context.newPage();
    await page.goto(`${SNIFFIES_ORIGIN}/`);
    await expect.poll(() => posted["/api/post-authentication"]?.length).toBe(1);
    expectBodyStripped(posted["/api/post-authentication"]![0]!);
  });
}
