import POPUP_BODY_HTML from "@client/popup/popup-body.html";
import {
  CLIENT_SECRET,
  DEBUG,
  FAVORITES_NOTIFICATIONS_ENABLED,
  SERVER_BASE,
} from "@client/shared/env.js";
import {
  getLocalSettings,
  setBotBlockingEnabled,
  setBotBlockingSectionOpen,
  setFavoritesEnabled,
  setFavoritesSectionOpen,
  setGeoOverride,
  setPremiumFeatureFlags,
  setPremiumFeaturesEnabled,
  setPremiumSectionOpen,
  setProfileFiltersEnabled,
  setProfileFiltersSectionOpen,
  setSavedPhrasesEnabled,
  setSavedPhrasesSectionOpen,
} from "@client/shared/settings.js";
import {
  BOT_BLOCK_CSS,
  BOT_BLOCK_HTML,
  countDistinctBlockedBotsLast24h,
  createLogger,
  DEFAULT_GEO_OVERRIDE,
  IDS,
  injectStyles,
  mountSection,
  PREMIUM_FEATURES_CSS,
  PREMIUM_FEATURES_HTML,
  PROBLEM_REPORT_CSS,
  PROBLEM_REPORT_HTML,
  PROFILE_FILTERS_CSS,
  PROFILE_FILTERS_HTML,
  qs,
  render,
  SAVED_PHRASES_CSS,
  SAVED_PHRASES_HTML,
  UPDATE_BANNER_CSS,
  UPDATE_BANNER_HTML,
  VERSION_BADGE_CSS,
  VERSION_BADGE_HTML,
  wireBotBlockForm,
  wirePremiumFeaturesForm,
  wireProblemReport,
  wireProfileFiltersForm,
  wireSavedPhrasesForm,
  wireUpdateBanner,
  wireVersionBadge,
} from "@sniffies-projects/core";

const log = createLogger("popup");

// Inject premium features form, bot-block form, profile filters form, and version badge styles from core
injectStyles(
  PREMIUM_FEATURES_CSS,
  BOT_BLOCK_CSS,
  PROFILE_FILTERS_CSS,
  SAVED_PHRASES_CSS,
  VERSION_BADGE_CSS,
  UPDATE_BANNER_CSS,
  PROBLEM_REPORT_CSS,
);

// ── Element references ────────────────────────────────────────────────────────

qs(document, ".popup").innerHTML = render(POPUP_BODY_HTML);

const favoritesDetails = document.getElementById(IDS.favoritesDetails) as HTMLDetailsElement | null;
const favoritesEnabledCheckbox = document.getElementById(IDS.favoritesEnabled) as HTMLInputElement;

const openSettingsBtn = document.getElementById(IDS.openSettings);
// The settings page is a debug tool.
if (!DEBUG && openSettingsBtn) {
  openSettingsBtn.style.display = "none";
}

// ── Init ─────────────────────────────────────────────────────────────────────

const init = async (): Promise<void> => {
  const settings = await getLocalSettings();

  const versionRoot = mountSection(document, IDS.versionRoot, VERSION_BADGE_HTML);
  wireVersionBadge(versionRoot, chrome.runtime.getManifest().version);

  const updateRoot = mountSection(document, IDS.updateRoot, UPDATE_BANNER_HTML);
  wireUpdateBanner(updateRoot, "chrome", chrome.runtime.getManifest().version);

  // Premium features form — inject HTML from core and wire up logic
  const premiumRoot = mountSection(document, IDS.premiumRoot, PREMIUM_FEATURES_HTML);
  let premiumFlags = { ...settings.premiumFeatureFlags };
  wirePremiumFeaturesForm(premiumRoot, {
    initialEnabled: settings.premiumFeaturesEnabled,
    onToggleEnabled: setPremiumFeaturesEnabled,
    flags: premiumFlags,
    onFlagChange: (key, enabled) => {
      premiumFlags = { ...premiumFlags, [key]: enabled };
      return setPremiumFeatureFlags(premiumFlags);
    },
    hasPlus: settings.hasPlus,
    geo: {
      initial: { ...DEFAULT_GEO_OVERRIDE, ...settings.geoOverride },
      onClear: setGeoOverride,
    },
    initialOpen: settings.premiumSectionOpen,
    onToggle: (open) => {
      void setPremiumSectionOpen(open);
    },
  });

  const savedPhrasesRoot = mountSection(document, IDS.savedPhrasesRoot, SAVED_PHRASES_HTML);
  wireSavedPhrasesForm(savedPhrasesRoot, {
    initialEnabled: settings.savedPhrasesEnabled,
    onToggleEnabled: setSavedPhrasesEnabled,
    initialOpen: settings.savedPhrasesSectionOpen,
    onToggle: (open) => {
      void setSavedPhrasesSectionOpen(open);
    },
  });

  // Favorites
  if (favoritesDetails) {
    favoritesDetails.open = settings.favoritesSectionOpen;
  }
  if (!FAVORITES_NOTIFICATIONS_ENABLED) {
    // style.display rather than `hidden`: details.collapsible sets display: block.
    if (favoritesDetails) {
      favoritesDetails.style.display = "none";
    }
  } else {
    favoritesEnabledCheckbox.checked = settings.favoritesEnabled;
  }

  // Bot blocking form — inject HTML from core and wire up logic
  const botBlockRoot = mountSection(document, IDS.botBlockRoot, BOT_BLOCK_HTML);
  wireBotBlockForm(botBlockRoot, {
    userEnabledReporting: settings.botBlockingEnabled,
    initialCount: countDistinctBlockedBotsLast24h(settings.blockedBotEventsByDay),
    initialOpen: settings.botBlockingSectionOpen,
    onToggle: (open) => {
      void setBotBlockingSectionOpen(open);
    },
    onToggleEnabled: setBotBlockingEnabled,
  });

  // Profile filters form — inject HTML from core and wire up logic
  const profileFiltersRoot = mountSection(document, IDS.profileFiltersRoot, PROFILE_FILTERS_HTML);
  wireProfileFiltersForm(profileFiltersRoot, {
    initialEnabled: settings.profileFiltersEnabled,
    onToggleEnabled: setProfileFiltersEnabled,
    initialOpen: settings.profileFiltersSectionOpen,
    onToggle: (open) => {
      void setProfileFiltersSectionOpen(open);
    },
  });

  const problemReportRoot = mountSection(document, IDS.problemReportRoot, PROBLEM_REPORT_HTML);
  wireProblemReport(problemReportRoot, {
    serverBase: SERVER_BASE,
    clientSecret: CLIENT_SECRET,
    getUserId: () => settings.sniffiesUserId,
    clientType: "chrome-client",
    version: chrome.runtime.getManifest().version,
  });
};

// ── Event listeners ───────────────────────────────────────────────────────────

favoritesDetails?.addEventListener("toggle", () => {
  void setFavoritesSectionOpen(favoritesDetails.open);
});

favoritesEnabledCheckbox.addEventListener("change", () => {
  void setFavoritesEnabled(favoritesEnabledCheckbox.checked);
});

openSettingsBtn?.addEventListener("click", () => {
  void chrome.tabs.create({
    url: chrome.runtime.getURL("src/settings/settings.html"),
  });
  window.close();
});

log("popup loaded");

void init();
