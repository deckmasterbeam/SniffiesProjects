import {
  SETTINGS_KEYS,
  getLocalSettings,
  recordBlockedBotEvent,
  setProfileFilters,
} from "@client/shared/settings.js";
import {
  createLogger,
  gateProfileFilters,
  installProfileFiltersMenu,
  parseProfileFilters,
  saveFiltersMirror,
  type ExtensionLocalSettings,
  type ProfileFilters,
} from "@sniffies-projects/core";

const log = createLogger("bot-block-relay");

const postState = (
  blockedIds: string[],
  enabled: boolean,
  profileFilters: ProfileFilters,
  profileFiltersEnabled: boolean,
  premiumFeaturesEnabled: boolean,
  boundaryEnabled: boolean,
  readReceiptsEnabled: boolean,
  autoChatsEnabled: boolean,
): void => {
  window.postMessage(
    {
      source: "sniffies-bot-block-relay",
      blockedIds,
      enabled,
      profileFilters,
      profileFiltersEnabled,
      premiumFeaturesEnabled,
      boundaryEnabled,
      readReceiptsEnabled,
      autoChatsEnabled,
    },
    "*",
  );
};

// The filters the hook was given when the page loaded.
let appliedFilters: ProfileFilters | null = null;
let removeFiltersMenu: (() => void) | null = null;

const relay = (settings: ExtensionLocalSettings): void => {
  const { blockedBots, botBlockingEnabled, profileFiltersEnabled } = settings;
  const premiumFeaturesEnabled =
    settings.premiumFeaturesEnabled && settings.premiumFeatureFlags.photos;
  const stored = parseProfileFilters(settings.profileFilters);

  const effective = gateProfileFilters(stored, profileFiltersEnabled);
  appliedFilters ??= effective;
  // What the next page load starts from, until this relay's message reaches the hook.
  saveFiltersMirror(effective, profileFiltersEnabled);
  postState(
    blockedBots,
    botBlockingEnabled,
    appliedFilters,
    profileFiltersEnabled,
    premiumFeaturesEnabled,
    settings.premiumFeaturesEnabled && settings.premiumFeatureFlags.boundary,
    settings.premiumFeaturesEnabled && settings.premiumFeatureFlags.readReceipts,
    settings.autoChatsEnabled,
  );

  if (profileFiltersEnabled && !removeFiltersMenu) {
    removeFiltersMenu = installProfileFiltersMenu({
      initial: stored,
      applied: appliedFilters,
      onChange: setProfileFilters,
    });
  } else if (!profileFiltersEnabled && removeFiltersMenu) {
    removeFiltersMenu();
    removeFiltersMenu = null;
  }
};

void getLocalSettings().then((settings) => {
  log("relaying initial state", {
    count: settings.blockedBots.length,
    enabled: settings.botBlockingEnabled,
  });
  relay(settings);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") {
    return;
  }
  if (
    !changes[SETTINGS_KEYS.blockedBots] &&
    !changes[SETTINGS_KEYS.botBlockingEnabled] &&
    !changes[SETTINGS_KEYS.profileFilters] &&
    !changes[SETTINGS_KEYS.profileFiltersEnabled] &&
    !changes[SETTINGS_KEYS.premiumFeaturesEnabled] &&
    !changes[SETTINGS_KEYS.premiumFeatureFlags] &&
    !changes[SETTINGS_KEYS.autoChatsEnabled]
  ) {
    return;
  }
  void getLocalSettings().then((settings) => {
    log("relaying updated state", {
      count: settings.blockedBots.length,
      enabled: settings.botBlockingEnabled,
    });
    relay(settings);
  });
});

window.addEventListener("message", (event) => {
  if (event.source !== window) {
    return;
  }
  const msg = event.data as Record<string, unknown> | null;
  if (!msg || msg.source !== "sniffies-bot-block-hook" || msg.kind !== "filtered") {
    return;
  }
  const ids = Array.isArray(msg.ids) ? (msg.ids as string[]) : [];
  if (ids.length > 0) {
    void recordBlockedBotEvent(ids);
  }
});
