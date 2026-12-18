import { expect, test } from "@playwright/test";
import {
  OWNED_FILTERS,
  expectNoneListedHidden,
  expectNoneListedKept,
  expectRequestStripped,
  expectSavedFiltersLoadedDisabled,
  mockSniffiesApi,
} from "../../fixtures/stat-takeover.js";
import {
  SNIFFIES_ORIGIN,
  injectUserscript,
  mockSniffiesPage,
  seedUserscriptStorage,
} from "../../fixtures/userscript.js";

const FILTERS_KEY = "sniffies-profile-filters";
const ENABLED_KEY = "sniffies-profile-filters-enabled";

const load = async (
  page: import("@playwright/test").Page,
  filters: unknown,
  enabled = "true",
): Promise<void> => {
  await seedUserscriptStorage(page, {
    [FILTERS_KEY]: JSON.stringify(filters),
    [ENABLED_KEY]: enabled,
  });
  await injectUserscript(page);
  await page.goto(`${SNIFFIES_ORIGIN}/`);
};

test.beforeEach(async ({ context }) => {
  await mockSniffiesPage(context);
});

test("the map request leaves without the stats the userscript owns", async ({ page, context }) => {
  const posted = await mockSniffiesApi(context);
  await load(page, OWNED_FILTERS);
  await expectRequestStripped(page, posted);
});

test("Sniffies' saved filters load with those stats off", async ({ page, context }) => {
  await mockSniffiesApi(context);
  await load(page, OWNED_FILTERS);
  await expectSavedFiltersLoadedDisabled(page);
});

test("a profile with none listed stays on the map while 'none listed' is on", async ({
  page,
  context,
}) => {
  await mockSniffiesApi(context);
  await load(page, OWNED_FILTERS);
  await expectNoneListedKept(page);
});

test("and is hidden while it is off", async ({ page, context }) => {
  await mockSniffiesApi(context);
  await load(page, { ...OWNED_FILTERS, unlisted: { endowment: false } });
  await expectNoneListedHidden(page);
});

test("nothing is stripped or rewritten while the profile filters are off", async ({
  page,
  context,
}) => {
  const posted = await mockSniffiesApi(context);
  await load(page, OWNED_FILTERS, "false");

  const sent = JSON.stringify({
    filters: { CRUISER_STATS: { value: { "stats.endowment": { min: 20, max: 30 } } } },
  });
  await page.evaluate(
    ([url, body]) =>
      new Promise<void>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", url!);
        xhr.onload = () => resolve();
        xhr.send(body);
      }),
    [`${SNIFFIES_ORIGIN}/api/post-authentication`, sent],
  );
  expect(posted["/api/post-authentication"]!.at(-1)).toBe(sent);
});
