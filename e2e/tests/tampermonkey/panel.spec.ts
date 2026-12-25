import { IDS } from "@core/ids.js";
import { STRINGS } from "@core/strings.js";
import type { BrowserContext, Page } from "@playwright/test";
import { SNIFFIES_ORIGIN } from "../../fixtures/constants.js";
import { mockSniffiesPage } from "../../fixtures/core.js";
import { expect, test } from "../../fixtures/tampermonkey.js";

const KEYS = {
  premiumEnabled: "sniffies-premium-features-enabled",
  premiumFlags: "sniffies-premium-feature-flags",
  savedPhrasesEnabled: "sniffies-saved-phrases-enabled",
  savedPhrases: "sniffies-saved-phrases",
  botBlockEnabled: "sniffies-bot-blocking-enabled",
  filtersEnabled: "sniffies-profile-filters-enabled",
  hasPlus: "sniffies-has-plus",
  geo: "sniffies-geo",
  botEvents: "sniffies-blocked-bot-events",
  latestVersion: "snp-latest-version-userscript",
  updateDismissed: "snp-update-dismissed-userscript",
} as const;

const SECTIONS = [
  { id: IDS.premiumDetails, key: "sniffies-premium-section-open" },
  { id: IDS.savedPhrasesDetails, key: "sniffies-saved-phrases-section-open" },
  { id: IDS.botBlockDetails, key: "sniffies-bot-blocking-section-open" },
  { id: IDS.profileFiltersDetails, key: "sniffies-profile-filters-section-open" },
] as const;

const PREMIUM_FEATURES = [
  IDS.premiumGeo,
  IDS.premiumBorder,
  IDS.premiumPhotos,
  IDS.premiumReadReceipts,
];

const readStorage = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);

const expectStored = (page: Page, key: string, value: string) =>
  expect.poll(() => readStorage(page, key)).toBe(value);

const openPanel = async (context: BrowserContext, seed: Record<string, string> = {}) => {
  await mockSniffiesPage(context);
  await context.route("https://api.github.com/**", (route) =>
    route.fulfill({ json: [], headers: { "access-control-allow-origin": "*" } }),
  );
  const page = await context.newPage();
  await page.goto(`${SNIFFIES_ORIGIN}/`);
  if (Object.keys(seed).length > 0) {
    await page.evaluate((entries) => {
      for (const [key, value] of Object.entries(entries)) {
        localStorage.setItem(key, value);
      }
    }, seed);
    await page.reload();
  }
  await page.locator(`#${IDS.fab}`).click();
  await expect(page.locator(`#${IDS.panel}`)).toBeVisible();
  return page;
};

const section = (page: Page, id: string) => page.locator(`#${id}`);
const toggleSection = (page: Page, id: string) =>
  page.locator(`#${id} > summary .snp-label`).click();

const openSection = async (page: Page, id: string) => {
  if (!(await section(page, id).evaluate((el) => (el as HTMLDetailsElement).open))) {
    await toggleSection(page, id);
  }
};

const openSections = async (page: Page, ids: readonly string[]) => {
  for (const id of ids) {
    await openSection(page, id);
  }
};

const expandFeature = (page: Page, id: string) =>
  page.locator(`#${id} .premium-feature-toggle`).click();

test("the FAB and the close button open and close the panel", async ({ context }) => {
  const page = await openPanel(context);
  const panel = page.locator(`#${IDS.panel}`);
  await expect(panel.getByRole("heading", { name: STRINGS.panel.title })).toBeVisible();
  await expect(panel.locator(`#${IDS.version}`)).toHaveText(/^v\d+\.\d+\.\d+/);

  await page.locator(`#${IDS.fab}`).click();
  await expect(panel).toBeHidden();
  await page.locator(`#${IDS.fab}`).click();
  await expect(panel).toBeVisible();
  await panel.locator(`#${IDS.close}`).click();
  await expect(panel).toBeHidden();
});

test("sections open and close, and each one's state is saved and restored", async ({ context }) => {
  const page = await openPanel(context);
  for (const { id, key } of SECTIONS) {
    await expect(section(page, id)).toHaveJSProperty("open", false);
    await toggleSection(page, id);
    await expect(section(page, id)).toHaveJSProperty("open", true);
    await expectStored(page, key, "true");
  }

  // Closing one leaves the others as they were.
  await toggleSection(page, IDS.botBlockDetails);
  await expectStored(page, "sniffies-bot-blocking-section-open", "false");

  await page.reload();
  await page.locator(`#${IDS.fab}`).click();
  for (const { id } of SECTIONS) {
    await expect(section(page, id)).toHaveJSProperty("open", id !== IDS.botBlockDetails);
  }
});

test("each premium feature expands and collapses on its own", async ({ context }) => {
  const page = await openPanel(context);
  await openSection(page, IDS.premiumDetails);

  for (const id of PREMIUM_FEATURES) {
    const toggle = page.locator(`#${id} .premium-feature-toggle`);
    const body = page.locator(`#${id} .premium-feature-body`);
    await expect(body).toBeHidden();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    await toggle.click();
    await expect(body).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    // The others stay shut.
    await expect(page.locator(".premium-feature-body:visible")).toHaveCount(1);

    await toggle.click();
    await expect(body).toBeHidden();
  }
});

test("every switch saves its setting to localStorage and keeps it across a reload", async ({
  context,
}) => {
  const page = await openPanel(context);
  const switches = [
    { input: `#${IDS.premiumEnabled}`, key: KEYS.premiumEnabled },
    { input: `#${IDS.savedPhrasesEnabled}`, key: KEYS.savedPhrasesEnabled },
    { input: `#${IDS.botBlockEnabled}`, key: KEYS.botBlockEnabled },
    { input: `#${IDS.profileFiltersEnabled}`, key: KEYS.filtersEnabled },
  ];

  // The defaults differ, so flip each one from wherever it starts, and back.
  const flipped: boolean[] = [];
  for (const { input, key } of switches) {
    const start = await page.locator(input).isChecked();
    await page.locator(input).setChecked(!start);
    await expectStored(page, key, String(!start));
    await page.locator(input).setChecked(start);
    await expectStored(page, key, String(start));
    // Leave it flipped for the reload below.
    await page.locator(input).setChecked(!start);
    await expectStored(page, key, String(!start));
    flipped.push(!start);
  }
  // Premium Features may be off now, which greys its flags out, so turn it back on first.
  await page.locator(`#${IDS.premiumEnabled}`).check();
  await openSection(page, IDS.premiumDetails);
  await page.locator(`#${IDS.premiumFlagLocation}`).uncheck();
  await page.locator(`#${IDS.premiumFlagReadReceipts}`).uncheck();
  await expect
    .poll(async () => JSON.parse((await readStorage(page, KEYS.premiumFlags)) ?? "{}"))
    .toMatchObject({ location: false, boundary: true, photos: true, readReceipts: false });
  flipped[0] = true;

  await page.reload();
  await page.locator(`#${IDS.fab}`).click();
  for (const [i, { input }] of switches.entries()) {
    await expect(page.locator(input)).toBeChecked({ checked: flipped[i] });
  }
  await expect(page.locator(`#${IDS.premiumFlagLocation}`)).not.toBeChecked();
  await expect(page.locator(`#${IDS.premiumFlagBoundary}`)).toBeChecked();
  await expect(page.locator(`#${IDS.premiumFlagReadReceipts}`)).not.toBeChecked();
});

test("with Premium Features off, its feature switches are greyed out until it is back on", async ({
  context,
}) => {
  const page = await openPanel(context, { [KEYS.premiumEnabled]: "false" });
  const flags = page.locator(".premium-feature-head input");
  await expect(page.locator(`#${IDS.premiumConfig}`)).toHaveClass(/snp-disabled/);
  await expect(flags).toHaveCount(4);
  for (const flag of await flags.all()) {
    await expect(flag).toBeDisabled();
  }

  await page.locator(`#${IDS.premiumEnabled}`).check();
  await expect(page.locator(`#${IDS.premiumConfig}`)).not.toHaveClass(/snp-disabled/);
  for (const flag of await flags.all()) {
    await expect(flag).toBeEnabled();
  }
});

test.describe("conditional UI", () => {
  test("the Plus notice shows only for an account with Sniffies Plus", async ({ context }) => {
    const page = await openPanel(context);
    await openSection(page, IDS.premiumDetails);
    await expect(page.locator(`#${IDS.premiumPlusNotice}`)).toBeHidden();

    await page.evaluate((key) => localStorage.setItem(key, "true"), KEYS.hasPlus);
    await page.reload();
    await page.locator(`#${IDS.fab}`).click();
    await expect(page.locator(`#${IDS.premiumPlusNotice}`)).toBeVisible();
    await expect(page.locator(`#${IDS.premiumPlusNotice}`)).toContainText("You have Sniffies Plus");
  });

  test("the saved location and Clear button show only once a location is captured", async ({
    context,
  }) => {
    const page = await openPanel(context);
    await openSection(page, IDS.premiumDetails);
    await expandFeature(page, IDS.premiumGeo);
    await expect(page.locator(`#${IDS.geoClear}`)).toBeHidden();
    await expect(page.locator(`#${IDS.geoSaved}`)).toBeEmpty();

    await page.evaluate(
      ([key, value]) => localStorage.setItem(key!, value!),
      [
        KEYS.geo,
        JSON.stringify({ enabled: true, latitude: 40.7128, longitude: -74.006, label: "New York" }),
      ],
    );
    await page.reload();
    await page.locator(`#${IDS.fab}`).click();
    await openSection(page, IDS.premiumDetails);
    await expandFeature(page, IDS.premiumGeo);
    await expect(page.locator(`#${IDS.geoSaved}`)).toHaveText("Saved: New York");

    await page.locator(`#${IDS.geoClear}`).click();
    await expect(page.locator(`#${IDS.geoClear}`)).toBeHidden();
    await expect(page.locator(`#${IDS.geoSaved}`)).toBeEmpty();
    await expect
      .poll(async () => JSON.parse((await readStorage(page, KEYS.geo)) ?? "{}"))
      .toMatchObject({ latitude: 0, longitude: 0 });
  });

  test("the boundary feature offers no tab choice in the userscript", async ({ context }) => {
    const page = await openPanel(context);
    await openSection(page, IDS.premiumDetails);
    await expandFeature(page, IDS.premiumBorder);
    await expect(page.locator(`#${IDS.profileBorderHint}`)).toHaveText(
      "Click on profiles even if they would be outside the boundary.",
    );
    await expect(page.locator(`#${IDS.profileBorderTabField}`)).toBeHidden();
    await expect(page.locator(`#${IDS.profileBorderSave}`)).toBeHidden();
  });

  test("the blocked-bot count shows only when bots were blocked in the last 24 hours", async ({
    context,
  }) => {
    const today = new Date().toISOString().slice(0, 10);
    const page = await openPanel(context);
    await openSection(page, IDS.botBlockDetails);
    await expect(page.locator(`#${IDS.botBlockHint}`)).toHaveText(
      "Hide bot profiles from the map.",
    );
    await expect(page.locator(`#${IDS.botBlockCount}`)).toBeEmpty();

    const showCount = async (ids: string[]) => {
      await page.evaluate(
        ([key, value]) => localStorage.setItem(key!, value!),
        [KEYS.botEvents, JSON.stringify({ [today]: ids })],
      );
      await page.reload();
      await page.locator(`#${IDS.fab}`).click();
      await openSection(page, IDS.botBlockDetails);
    };
    await showCount(["a"]);
    await expect(page.locator(`#${IDS.botBlockCount}`)).toHaveText(
      "1 bot blocked in the last 24 hours",
    );
    await showCount(["a", "b", "b", "c"]);
    await expect(page.locator(`#${IDS.botBlockCount}`)).toHaveText(
      "3 bots blocked in the last 24 hours",
    );
    // Older than yesterday doesn't count.
    await page.evaluate(
      ([key, value]) => localStorage.setItem(key!, value!),
      [KEYS.botEvents, JSON.stringify({ "2020-01-01": ["old"] })],
    );
    await page.reload();
    await page.locator(`#${IDS.fab}`).click();
    await openSection(page, IDS.botBlockDetails);
    await expect(page.locator(`#${IDS.botBlockCount}`)).toBeEmpty();
  });

  test("the update banner shows for a newer release and stays dismissed", async ({ context }) => {
    const latest = (version: string) => JSON.stringify({ version, at: Date.now() });

    const current = await openPanel(context, { [KEYS.latestVersion]: latest("0.0.1") });
    await expect(current.locator(`#${IDS.updateBanner}`)).toBeHidden();
    await current.close();

    const page = await openPanel(context, { [KEYS.latestVersion]: latest("99.0.0") });
    const banner = page.locator(`#${IDS.updateBanner}`);
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("out of date");
    await expect(banner.getByRole("link")).toHaveAttribute("href", /joshbarnett\.dev/);

    await banner.getByRole("button", { name: "Dismiss for 24 hours" }).click();
    await expect(banner).toBeHidden();
    await expect.poll(() => readStorage(page, KEYS.updateDismissed)).not.toBeNull();

    await page.reload();
    await page.locator(`#${IDS.fab}`).click();
    await expect(banner).toBeHidden();
  });

  test("Saved Phrases puts a row above the chat field, where a saved message can be added and used", async ({
    context,
  }) => {
    const page = await openPanel(context);
    // The mock page has no chat open, so add the chat field the row mounts above.
    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        "beforeend",
        `<div id="chat"><div data-testid="chatInputComposer" data-context="chatHistory">
           <textarea data-testid="inputV2TextArea"></textarea></div></div>`,
      );
    });
    const row = page.locator(".snp-saved-phrases");
    // It is on by default.
    await expect(page.locator(`#${IDS.savedPhrasesEnabled}`)).toBeChecked();
    await expect(row).toHaveCount(1);

    await page.locator(`#${IDS.savedPhrasesEnabled}`).uncheck();
    await expect(row).toHaveCount(0);
    await page.locator(`#${IDS.savedPhrasesEnabled}`).check();
    await expect(row).toHaveCount(1);
    await expect(row.locator(".snp-saved-phrase")).toHaveCount(0);

    await page.locator(`#${IDS.close}`).click();
    await row.getByRole("button", { name: "Add saved phrase" }).click();
    const dialog = page.getByRole("dialog", { name: "Add saved phrase" });
    await dialog.getByLabel("Title (optional)").fill("Greet");
    await dialog.getByLabel("Message").fill("Hey, what's up?");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();

    const chip = row.getByRole("button", { name: "Greet", exact: true });
    await expect(chip).toBeVisible();
    expect(JSON.parse((await readStorage(page, KEYS.savedPhrases))!)).toEqual([
      { message: "Hey, what's up?", title: "Greet" },
    ]);

    await chip.click();
    await expect(page.locator('[data-testid="inputV2TextArea"]')).toHaveValue("Hey, what's up?");

    await page.locator(`#${IDS.fab}`).click();
    await page.locator(`#${IDS.savedPhrasesEnabled}`).uncheck();
    await expect(row).toHaveCount(0);
  });
});

test.describe("snapshots", () => {
  /** The version changes every release; the rest of the panel shouldn't. */
  const panelOf = (page: Page) => page.locator(`#${IDS.panel}`);

  test("the panel as first opened", async ({ context }) => {
    const page = await openPanel(context);
    await expect(panelOf(page)).toMatchAriaSnapshot({ name: "panel-default.aria.yml" });
    await expect(panelOf(page)).toHaveScreenshot("panel-default.png", {
      mask: [page.locator(`#${IDS.version}`)],
      animations: "disabled",
    });
  });

  test("the panel with every section and premium feature open", async ({ context }) => {
    const page = await openPanel(context);
    await openSections(
      page,
      SECTIONS.map((s) => s.id),
    );
    for (const id of PREMIUM_FEATURES) {
      await expandFeature(page, id);
    }
    await expect(panelOf(page)).toMatchAriaSnapshot({ name: "panel-all-open.aria.yml" });
    await expect(panelOf(page)).toHaveScreenshot("panel-all-open.png", {
      mask: [page.locator(`#${IDS.version}`)],
      animations: "disabled",
    });
  });

  test("the panel with Premium Features switched off", async ({ context }) => {
    const page = await openPanel(context, { [KEYS.premiumEnabled]: "false" });
    await openSection(page, IDS.premiumDetails);
    await expect(panelOf(page)).toMatchAriaSnapshot({ name: "panel-premium-off.aria.yml" });
  });
});
