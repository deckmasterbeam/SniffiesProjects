import { IDS } from "@core/ids.js";
import { render } from "@core/render.js";
import UPDATE_BANNER_CSS from "@core/update-banner.css";
import RAW_UPDATE_BANNER_HTML from "@core/update-banner.html";
import { isUpdateAvailable, type ReleaseChannel } from "@core/update-check.js";

const UPDATE_BANNER_HTML = render(RAW_UPDATE_BANNER_HTML);

export { UPDATE_BANNER_CSS, UPDATE_BANNER_HTML };

const DISMISS_KEY_PREFIX = "snp-update-dismissed-";
const DISMISS_TTL_MS = 24 * 60 * 60 * 1000;

const isDismissed = (channel: ReleaseChannel): boolean => {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY_PREFIX + channel));
    return Date.now() - at < DISMISS_TTL_MS;
  } catch {
    return false;
  }
};

const dismiss = (channel: ReleaseChannel): void => {
  try {
    localStorage.setItem(DISMISS_KEY_PREFIX + channel, String(Date.now()));
  } catch {
    // Storage unavailable — it'll just reappear next time.
  }
};

/**
 * Checks GitHub releases for a newer `channel` build and, if one is
 * published, un-hides the updateBanner element inside `container`.
 * The user can dismiss it, which keeps it hidden for 24h.
 */
export const wireUpdateBanner = (
  container: Element,
  channel: ReleaseChannel,
  currentVersion: string,
): void => {
  const el = container.querySelector<HTMLElement>(`#${IDS.updateBanner}`);
  if (!el || isDismissed(channel)) return;
  el.querySelector(`#${IDS.updateDismiss}`)?.addEventListener("click", () => {
    el.hidden = true;
    dismiss(channel);
  });
  void isUpdateAvailable(channel, currentVersion).then((outOfDate) => {
    if (outOfDate) {
      el.hidden = false;
    }
  });
};
