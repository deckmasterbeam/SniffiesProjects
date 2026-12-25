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
const premiumStyle = document.createElement("style");
premiumStyle.textContent = PREMIUM_FEATURES_CSS;
document.head.appendChild(premiumStyle);

const botBlockStyle = document.createElement("style");
botBlockStyle.textContent = BOT_BLOCK_CSS;
document.head.appendChild(botBlockStyle);

const profileFiltersStyle = document.createElement("style");
profileFiltersStyle.textContent = PROFILE_FILTERS_CSS;
document.head.appendChild(profileFiltersStyle);

const savedPhrasesStyle = document.createElement("style");
savedPhrasesStyle.textContent = SAVED_PHRASES_CSS;
document.head.appendChild(savedPhrasesStyle);

const versionStyle = document.createElement("style");
versionStyle.textContent = VERSION_BADGE_CSS;
document.head.appendChild(versionStyle);

const updateBannerStyle = document.createElement("style");
updateBannerStyle.textContent = UPDATE_BANNER_CSS;
document.head.appendChild(updateBannerStyle);

const problemReportStyle = document.createElement("style");
problemReportStyle.textContent = PROBLEM_REPORT_CSS;
document.head.appendChild(problemReportStyle);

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

  const versionRoot = qs(document, `#${IDS.versionRoot}`);
  versionRoot.innerHTML = VERSION_BADGE_HTML;
  wireVersionBadge(versionRoot, chrome.runtime.getManifest().version);

  const updateRoot = qs(document, `#${IDS.updateRoot}`);
  updateRoot.innerHTML = UPDATE_BANNER_HTML;
  wireUpdateBanner(updateRoot, "chrome", chrome.runtime.getManifest().version);

  // Premium features form — inject HTML from core and wire up logic
  const premiumRoot = qs(document, `#${IDS.premiumRoot}`);
  premiumRoot.innerHTML = PREMIUM_FEATURES_HTML;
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

  const savedPhrasesRoot = qs(document, `#${IDS.savedPhrasesRoot}`);
  savedPhrasesRoot.innerHTML = SAVED_PHRASES_HTML;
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
  const botBlockRoot = qs(document, `#${IDS.botBlockRoot}`);
  botBlockRoot.innerHTML = BOT_BLOCK_HTML;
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
  const profileFiltersRoot = qs(document, `#${IDS.profileFiltersRoot}`);
  profileFiltersRoot.innerHTML = PROFILE_FILTERS_HTML;
  wireProfileFiltersForm(profileFiltersRoot, {
    initialEnabled: settings.profileFiltersEnabled,
    onToggleEnabled: setProfileFiltersEnabled,
    initialOpen: settings.profileFiltersSectionOpen,
    onToggle: (open) => {
      void setProfileFiltersSectionOpen(open);
    },
  });

  const problemReportRoot = qs(document, `#${IDS.problemReportRoot}`);
  problemReportRoot.innerHTML = PROBLEM_REPORT_HTML;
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
