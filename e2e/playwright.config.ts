import { defineConfig, devices } from "@playwright/test";

const AUTH_FILE = ".auth/user.json";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // The html report bundles each test's video, plus the trace and screenshot of failures, into one
  // file (`playwright-report/index.html`). `yarn test:all` opens it when the run finishes.
  reporter: [
    ["list"],
    ["html", { open: process.env.npm_lifecycle_event === "test:all" ? "always" : "never" }],
  ],
  timeout: 60_000,
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "on",
  },
  projects: [
    {
      // Captures a logged-in session by hand (see auth.setup.ts). Never run it headless.
      name: "setup",
      testMatch: /auth\.setup\.ts/,
      use: { ...devices["Desktop Chrome"], video: "off" },
    },
    {
      // The live drift canary (see e2e/README.md). Run it with `--project=canary`.
      // It deliberately has no `dependencies: ["setup"]`: Playwright would re-run the manual login
      // on every invocation. Run `yarn auth:capture` yourself when the saved session is missing or
      // expired; a missing AUTH_FILE fails fast with ENOENT.
      name: "canary",
      testDir: "./tests/canary",
      use: {
        ...devices["Desktop Chrome"],
        storageState: AUTH_FILE,
      },
    },
    {
      // Fixture-based extension tests. fixtures/extension.ts launches its own persistent Chromium
      // with the extension loaded, so no `devices[...]` here.
      name: "extension",
      testDir: "./tests/extension",
    },
    {
      // Fixture-based userscript tests, injected directly (see fixtures/userscript.ts).
      name: "userscript",
      testDir: "./tests/userscript",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // Installs the built userscript through a real Tampermonkey (see fixtures/tampermonkey.ts).
      // Local only: skips without e2e/.tampermonkey.
      name: "tampermonkey",
      testDir: "./tests/tampermonkey",
    },
    {
      // Fixture-based bookmarklet tests. Same fixture page as "userscript", but the script is
      // injected after load (see fixtures/bookmarklet.ts).
      name: "bookmarklet",
      testDir: "./tests/bookmarklet",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
