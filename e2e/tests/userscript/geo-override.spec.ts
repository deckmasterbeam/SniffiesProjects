import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { mockApi } from "../../fixtures/sniffies-api.js";
import {
  SNIFFIES_ORIGIN,
  injectUserscript,
  mockSniffiesPage,
  seedUserscriptStorage,
} from "../../fixtures/userscript.js";

const GEO_KEY = "sniffies-geo";
const FLAGS_KEY = "sniffies-premium-feature-flags";
const LOCATION_URL = `${SNIFFIES_ORIGIN}/api/visitor/current/location?state=loaded`;

const REAL = { latitude: 10, longitude: 20 };
const SPOOFED = { latitude: 40.7128, longitude: -74.006 };
const OVERRIDE = { enabled: true, ...SPOOFED, label: "New York" };

type Coords = { latitude: number; longitude: number };

const load = async (page: Page, seed: Record<string, string> = {}): Promise<void> => {
  await seedUserscriptStorage(page, seed);
  await injectUserscript(page);
  await page.goto(`${SNIFFIES_ORIGIN}/`);
};

const currentPosition = (page: Page): Promise<Coords> =>
  page.evaluate(
    () =>
      new Promise<Coords>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
          (error) => reject(new Error(error.message)),
        ),
      ),
  );

const firstWatchedPosition = (page: Page): Promise<Coords> =>
  page.evaluate(
    () =>
      new Promise<Coords>((resolve) => {
        const id = navigator.geolocation.watchPosition(({ coords }) => {
          navigator.geolocation.clearWatch(id);
          resolve({ latitude: coords.latitude, longitude: coords.longitude });
        });
      }),
  );

test.beforeEach(async ({ context }) => {
  await mockSniffiesPage(context);
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(REAL);
});

test("an enabled override replaces the real position", async ({ page }) => {
  await load(page, { [GEO_KEY]: JSON.stringify(OVERRIDE) });
  expect(await currentPosition(page)).toEqual(SPOOFED);
  expect(await firstWatchedPosition(page)).toEqual(SPOOFED);
});

test("with no location saved, the real position is left alone", async ({ page }) => {
  await load(page);
  expect(await currentPosition(page)).toEqual(REAL);
  expect(await firstWatchedPosition(page)).toEqual(REAL);
});

test("nothing is spoofed while the location switch is off", async ({ page }) => {
  await load(page, {
    [GEO_KEY]: JSON.stringify(OVERRIDE),
    [FLAGS_KEY]: JSON.stringify({ location: false }),
  });
  expect(await currentPosition(page)).toEqual(REAL);
});

test("the override is kept across a reload", async ({ page }) => {
  await load(page, { [GEO_KEY]: JSON.stringify(OVERRIDE) });
  await page.reload();
  expect(await currentPosition(page)).toEqual(SPOOFED);
});

test.describe("the location update Sniffies sends", () => {
  const sendLocation = (page: Page) =>
    page.evaluate(
      (url) =>
        fetch(url, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            virtualLocation: { lat: 10, lng: 20 },
            physicalLocation: { lat: 10, lng: 20 },
          }),
        }).then(() => undefined),
      LOCATION_URL,
    );

  test("carries the spoofed coordinates", async ({ page, context }) => {
    const posted = await mockApi(context, {});
    await load(page, { [GEO_KEY]: JSON.stringify(OVERRIDE) });
    await sendLocation(page);

    const body = JSON.parse(posted["/api/visitor/current/location"]!.at(-1)!);
    const spoofed = { lat: SPOOFED.latitude, lng: SPOOFED.longitude };
    expect(body).toMatchObject({ virtualLocation: spoofed, physicalLocation: spoofed });
  });

  test("is sent as is when the override is off", async ({ page, context }) => {
    const posted = await mockApi(context, {});
    await load(page);
    await sendLocation(page);

    expect(JSON.parse(posted["/api/visitor/current/location"]!.at(-1)!)).toMatchObject({
      virtualLocation: { lat: 10, lng: 20 },
    });
  });
});
