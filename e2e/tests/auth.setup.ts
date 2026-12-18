import { expect, test as setup } from "@playwright/test";

const AUTH_FILE = ".auth/user.json";

// Captures a logged in Sniffies session
setup("authenticate", async ({ page }) => {
  setup.setTimeout(5 * 60_000);
  await page.goto("https://sniffies.com/");
  await page.pause();

  const cookies = await page.context().cookies();
  expect(
    cookies.some((c) => c.name === "access_token_set"),
    "Not logged in: no access_token_set cookie. Log in before clicking Resume.",
  ).toBe(true);

  await page.context().storageState({ path: AUTH_FILE });
});
