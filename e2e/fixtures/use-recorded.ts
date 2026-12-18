import type { BrowserContext, Page, TestInfo } from "@playwright/test";

/**
 * Hands a self-launched context to the test, then attaches a video of each tab it opened to the
 * report. The config's `video` option doesn't reach such a context, so launch it with
 * `recordVideo` set. Tabs opened before this call, such as during setup, are left out.
 *
 * @param context - The context to hand to the test; it is closed afterwards.
 * @param use - The fixture's `use` callback.
 * @param testInfo - The running test, which the videos are attached to.
 * @returns Nothing.
 */
export const useRecorded = async (
  context: BrowserContext,
  use: (context: BrowserContext) => Promise<void>,
  testInfo: TestInfo,
): Promise<void> => {
  const testPages: Page[] = [];
  context.on("page", (page) => testPages.push(page));
  await use(context);
  await context.close(); // finishes writing the videos
  for (const page of testPages) {
    await testInfo.attach("video", {
      path: await page.video()!.path(),
      contentType: "video/webm",
    });
  }
};
