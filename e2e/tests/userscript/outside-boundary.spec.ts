import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { mockApi } from "../../fixtures/sniffies-api.js";
import {
  SNIFFIES_ORIGIN,
  injectUserscript,
  mockSniffiesPage,
  seedUserscriptStorage,
} from "../../fixtures/userscript.js";

const FLAGS_KEY = "sniffies-premium-feature-flags";
const FAR_MILES = 40;
const RADIUS_MILES = 1;

const visitor = { _id: "dddddddddddddddddddddddd", distanceMiles: FAR_MILES };
const MAP = {
  nearbyVisitors: { visitors: [visitor], emitRadiusInMiles: RADIUS_MILES },
  partialVisitorData: [visitor],
};

const withinRadiusAfter = (page: Page, path: string): Promise<string> =>
  page.evaluate(
    async ([url, farMiles]) => {
      const body = await new Promise<{ nearbyVisitors: { emitRadiusInMiles: number } }>(
        (resolve) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", url!);
          xhr.onload = () => resolve(JSON.parse(xhr.responseText));
          xhr.send("{}");
        },
      );
      const marker = document.createElement("div");
      marker.id = "far-marker";
      marker.dataset.withinRadius = String(
        Number(farMiles) <= body.nearbyVisitors.emitRadiusInMiles,
      );
      document.body.append(marker);
      return marker.dataset.withinRadius;
    },
    [`${SNIFFIES_ORIGIN}${path}`, String(FAR_MILES)] as const,
  );

const load = async (page: Page, seed: Record<string, string> = {}): Promise<void> => {
  await seedUserscriptStorage(page, seed);
  await injectUserscript(page);
  await page.goto(`${SNIFFIES_ORIGIN}/`);
};

test.beforeEach(async ({ context }) => {
  await mockSniffiesPage(context);
  await mockApi(context, {
    "/api/post-authentication": structuredClone(MAP),
    "/api/softReload": structuredClone(MAP),
  });
});

for (const [name, path] of [
  ["the map init", "/api/post-authentication"],
  ["a soft reload (Cruise this area)", "/api/softReload"],
] as const) {
  test(`${name}: a far-away profile is inside the radius with Profiles Outside Boundary on`, async ({
    page,
  }) => {
    await load(page);
    expect(await withinRadiusAfter(page, path)).toBe("true");
  });

  test(`${name}: it is outside the radius with Profiles Outside Boundary off`, async ({ page }) => {
    await load(page, { [FLAGS_KEY]: JSON.stringify({ boundary: false }) });
    expect(await withinRadiusAfter(page, path)).toBe("false");
  });
}

test("the radius is left alone while the premium master switch is off", async ({ page }) => {
  await load(page, { "sniffies-premium-features-enabled": "false" });
  expect(await withinRadiusAfter(page, "/api/post-authentication")).toBe("false");
});
