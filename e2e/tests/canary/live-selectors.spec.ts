import { expect, test, type Locator, type Page } from "@playwright/test";
import { SELECTOR_CONTRACT } from "../../site-contract.js";

// Drift canary: checks that the DOM shapes our extension code depends on
// still exist on real sniffies.com. This is NOT a behavior test — it never
// asserts what our code does, only that Sniffies hasn't quietly changed
// something out from under it (see e2e/README.md and PLAYWRIGHT_TESTING_TODO.md
// §0b for why this is a separate, non-gating suite).
//
// Requires a captured session — run `yarn auth:capture` first if
// `.auth/user.json` doesn't exist yet or has expired.
//
// FIRST-PASS CAVEAT: this flow (which URL the map lands on, how long markers
// take to render, whether a fresh session lands straight on the map) is
// written from reading the source, not verified against the live site — it
// will likely need adjustment after the first real run.

const contract = (selector: string) => {
  const entry = SELECTOR_CONTRACT.find((e) => e.selector === selector);
  if (!entry) {
    throw new Error(`"${selector}" is not in site-contract.ts — add it there first`);
  }
  return entry;
};

// When the browser doesn't share its location (as in this suite's), Sniffies opens a "Your location
// may be inaccurate" dialog whose overlay covers the whole map. It comes and goes while the page
// settles, even after a marker has been picked to click, so every attempt at the click starts by
// calling this rather than it being done once up front.
// Only that dialog is closed: any other one is something this test shouldn't be dismissing.
const dismissLocationAlert = async (page: Page): Promise<void> => {
  const close = page
    .getByRole("dialog")
    .filter({ hasText: "Your location may be inaccurate" })
    .locator('[data-testid="closeModalButton"]');
  if (await close.isVisible()) {
    // A click can lose a race with the dialog closing itself; the next attempt tries again.
    await close.click({ timeout: 2_000 }).catch(() => {});
  }
};

/**
 * Finds the first avatar a user could click.
 *
 * @param avatars - Marker avatar images to look through.
 * @returns Its index in the list of avatars or -1
 */
const firstClickableIndex = (avatars: Locator): Promise<number> =>
  avatars.evaluateAll((els) =>
    els.findIndex((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !!hit && el.contains(hit);
    }),
  );

test.describe("live sniffies.com selector drift canary", () => {
  test("map shows at least one visitor marker", async ({ page }) => {
    const markerEntry = contract('[data-testid="markerUserContainer"]');
    const avatarEntry = contract('[data-testid="cv-marker-avatar-image"]');

    await page.goto("https://sniffies.com/");

    // look for avatars on the screen
    const avatars = page.locator(`${markerEntry.selector} ${avatarEntry.selector}`);

    await expect(async () => {
      await dismissLocationAlert(page);
      expect(
        await firstClickableIndex(avatars),
        `${markerEntry.description} (${markerEntry.source}) holding ${avatarEntry.description} ` +
          `(${avatarEntry.source}) — if this fails, either the selectors drifted or there are ` +
          `genuinely no visitors in view right now; try again before assuming drift`,
      ).toBeGreaterThanOrEqual(0);
    }).toPass({ timeout: 30_000 });
  });

  test("opening a profile panel exposes the expected controls", async ({ page }) => {
    const avatarEntry = contract('[data-testid="cv-marker-avatar-image"]');
    const screenEntry = contract("#app-screen");
    const nameLabelEntry = contract('[data-testid="cruiserNameLabel"]');
    const pinButtonEntry = contract('[data-testid="pinUserButton"]');

    await page.goto("https://sniffies.com/");

    const avatars = page.locator(avatarEntry.selector);

    await expect(async () => {
      await dismissLocationAlert(page);
      const index = await firstClickableIndex(avatars);
      expect(
        index,
        `${avatarEntry.description} (${avatarEntry.source}) — no marker avatar is on-screen and unobstructed`,
      ).toBeGreaterThanOrEqual(0);
      await avatars.nth(index).click({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });

    const screen = page.locator(screenEntry.selector);
    await expect(screen, `${screenEntry.description} (${screenEntry.source})`).toBeVisible({
      timeout: 15_000,
    });
    await expect(
      screen.locator(nameLabelEntry.selector),
      `${nameLabelEntry.description} (${nameLabelEntry.source})`,
    ).toBeVisible();
    await expect(
      screen.locator(pinButtonEntry.selector),
      `${pinButtonEntry.description} (${pinButtonEntry.source})`,
    ).toBeVisible();
  });

  test("the Map Layers filter menu has the structure our filter rows are built on", async ({
    page,
  }) => {
    const profileType = contract('label[for="IS_PROFILE_TYPE"]');
    const cruisingNow = contract('label[for="CONNECTED_NOW"]');
    const endowment = contract('label[for="stats.endowment"]');

    interface NativeRow {
      name: string;
      label: string;
      host: string;
      parts: string[];
      source: string;
    }
    const statLine = (name: string, key: string, label = `label[for="${key}"]`): NativeRow => ({
      name,
      label,
      host: "smart-select-filter ui-menu-item-group",
      parts: [
        ".menu-item-group",
        ".list-item",
        "label i",
        "label span",
        ".stat-button button .text-value",
      ],
      source: "core/src/filter-menu/stat-row.ts, range-row.ts",
    });
    const rows: NativeRow[] = [
      {
        name: profileType.description,
        label: profileType.selector,
        host: "filter-type-component",
        parts: [
          ".list-item-level-2",
          "label",
          "p",
          ".trailing input[type=checkbox]",
          ".options-container",
        ],
        source: "core/src/filter-menu/gender-row.ts",
      },
      {
        name: cruisingNow.description,
        label: cruisingNow.selector,
        host: "ui-list-item-level-2",
        parts: [
          ".list-item-level-2",
          ".details-title",
          "label i",
          "p",
          ".trailing label input[type=checkbox]",
          "#CONNECTED_NOW",
        ],
        source: "core/src/filter-menu/online-row.ts",
      },

      statLine("Age line", "stats.age"),
      statLine("Position line", "sexuality.attitude"),
      statLine(endowment.description, "stats.endowment", endowment.selector),
      statLine("Body Type line", "stats.body"),
      statLine("Sexuality line", "sexuality.spectrum"),
    ];

    await page.goto("https://sniffies.com/");

    await expect(async () => {
      await dismissLocationAlert(page);
      await page.locator('[data-testid="mapLayersButton"]').click({ timeout: 3_000 });
      await expect(page.locator(profileType.selector)).toBeAttached({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });

    for (const row of rows) {
      const host = page.locator(row.host).filter({ has: page.locator(row.label) });
      await expect(
        host,
        `${row.name}: no ${row.host} holds ${row.label} (${row.source})`,
      ).toHaveCount(1);
      for (const part of row.parts) {
        await expect(
          host.locator(part).first(),
          `${row.name}: missing "${part}" inside ${row.host} (${row.source}) — Sniffies may have ` +
            `changed this row's markup`,
        ).toBeAttached();
      }
    }

    for (const selector of ["input#CRUISER_STATS", ".smart-options-container"]) {
      await expect(
        page.locator(selector),
        `${selector} (core/src/filter-menu/stat-row.ts) is missing from the Map Layers menu`,
      ).toBeAttached();
    }
  });
});
