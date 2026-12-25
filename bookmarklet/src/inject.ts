import FAB_ICON_PNG from "@icons/icon48.png";
import {
  getPremiumFeatureFlags,
  getPremiumFeaturesEnabled,
  getPremiumSectionOpen,
  getProfileBorderOpen,
  getProfileFiltersEnabled,
  getProfileFiltersSectionOpen,
  getSavedPhrasesEnabled,
  getSavedPhrasesSectionOpen,
  IDS,
  injectStyles,
  installHidePhotoClick,
  installHidePhotoMenuButtons,
  installProfileBorderRedirect,
  installReadReceipt,
  installSelectionLimitOverride,
  installSentPhotoHider,
  logInit,
  mountPanel,
  mountSection,
  PANEL_CSS,
  PREMIUM_FEATURES_CSS,
  PREMIUM_FEATURES_HTML,
  PROBLEM_REPORT_CSS,
  PROBLEM_REPORT_HTML,
  PROFILE_FILTERS_CSS,
  PROFILE_FILTERS_HTML,
  SAVED_PHRASES_CSS,
  SAVED_PHRASES_HTML,
  setPremiumFeatureFlags,
  setPremiumFeaturesEnabled,
  setPremiumSectionOpen,
  setProfileBorderOpen,
  setProfileFiltersEnabled,
  setProfileFiltersSectionOpen,
  setSavedPhrasesEnabled,
  setSavedPhrasesSectionOpen,
  STRINGS,
  syncSavedPhrases,
  togglePanel,
  UPDATE_BANNER_CSS,
  UPDATE_BANNER_HTML,
  VERSION_BADGE_CSS,
  VERSION_BADGE_HTML,
  watchOwnIdInDom,
  wirePremiumFeaturesForm,
  wireProblemReport,
  wireProfileFiltersForm,
  wireSavedPhrasesForm,
  wireUpdateBanner,
  wireVersionBadge,
} from "@sniffies-projects/core";

// ── Guard ────────────────────────────────────────────────────────────────────

declare global {
  interface Window {
    __sniffiesInjected?: boolean;
  }
}

// ── Main ─────────────────────────────────────────────────────────────────────

const main = () => {
  if (!location.hostname.endsWith("sniffies.com")) {
    return;
  }
  alert(STRINGS.panel.bookmarkletLoaded);

  let ownUserId = "";
  watchOwnIdInDom((userId) => {
    ownUserId = userId;
    void logInit({
      serverBase: __SERVER_BASE__,
      clientSecret: __CLIENT_SECRET__,
      userId,
      clientType: "bookmarklet",
      version: __VERSION__,
    });
  });

  let currentProfileBorderOpen = getProfileBorderOpen();
  let premiumEnabled = getPremiumFeaturesEnabled();
  let premiumFlags = getPremiumFeatureFlags();
  installProfileBorderRedirect(
    () => currentProfileBorderOpen,
    () => premiumEnabled && premiumFlags.boundary,
  );

  const isPhotosEnabled = (): boolean => premiumEnabled && premiumFlags.photos;
  installHidePhotoClick(
    installSentPhotoHider(() => ""),
    isPhotosEnabled,
  );
  installHidePhotoMenuButtons(isPhotosEnabled);
  installReadReceipt(() => premiumEnabled && premiumFlags.readReceipts);
  syncSavedPhrases(getSavedPhrasesEnabled());

  // Takes effect the next time the filter menu is opened. The other profile filters need to hook
  // the page's network requests from the start, which a bookmarklet can't.
  let profileFiltersEnabled = getProfileFiltersEnabled();
  installSelectionLimitOverride(() => profileFiltersEnabled);

  // Inject shell styles (FAB + panel chrome)
  injectStyles(
    PANEL_CSS,
    SAVED_PHRASES_CSS,
    VERSION_BADGE_CSS,
    UPDATE_BANNER_CSS,
    PROBLEM_REPORT_CSS,
    PREMIUM_FEATURES_CSS,
    PROFILE_FILTERS_CSS,
  );

  // Inject trigger button into the map's icon row
  const panel = mountPanel(FAB_ICON_PNG);

  const versionRoot = mountSection(panel, IDS.versionRoot, VERSION_BADGE_HTML);
  wireVersionBadge(versionRoot, __VERSION__);

  const updateRoot = mountSection(panel, IDS.updateRoot, UPDATE_BANNER_HTML);
  wireUpdateBanner(updateRoot, "bookmarklet", __VERSION__);

  // Location spoofing isn't supported here (it has to hook the page before it loads), and a
  // bookmarklet runs too late to see whether the account has Plus.
  const premiumRoot = mountSection(panel, IDS.premiumRoot, PREMIUM_FEATURES_HTML);

  wirePremiumFeaturesForm(premiumRoot, {
    initialEnabled: premiumEnabled,
    onToggleEnabled: (enabled) => {
      setPremiumFeaturesEnabled(enabled);
      premiumEnabled = enabled;
    },
    flags: premiumFlags,
    onFlagChange: (key, enabled) => {
      premiumFlags = { ...premiumFlags, [key]: enabled };
      setPremiumFeatureFlags(premiumFlags);
    },
    hasPlus: null,
    border: {
      initial: currentProfileBorderOpen,
      onSave: (next) => {
        setProfileBorderOpen(next);
        currentProfileBorderOpen = next;
      },
    },
    initialOpen: getPremiumSectionOpen(),
    onToggle: setPremiumSectionOpen,
  });

  const savedPhrasesRoot = mountSection(panel, IDS.savedPhrasesRoot, SAVED_PHRASES_HTML);
  wireSavedPhrasesForm(savedPhrasesRoot, {
    initialEnabled: getSavedPhrasesEnabled(),
    onToggleEnabled: (enabled) => {
      setSavedPhrasesEnabled(enabled);
      syncSavedPhrases(enabled);
    },
    initialOpen: getSavedPhrasesSectionOpen(),
    onToggle: setSavedPhrasesSectionOpen,
  });

  const profileFiltersRoot = mountSection(panel, IDS.profileFiltersRoot, PROFILE_FILTERS_HTML);

  wireProfileFiltersForm(profileFiltersRoot, {
    hint: STRINGS.profileFilters.bookmarkletHint,
    initialEnabled: profileFiltersEnabled,
    onToggleEnabled: (enabled) => {
      setProfileFiltersEnabled(enabled);
      profileFiltersEnabled = enabled;
    },
    initialOpen: getProfileFiltersSectionOpen(),
    onToggle: setProfileFiltersSectionOpen,
  });

  const problemReportRoot = mountSection(panel, IDS.problemReportRoot, PROBLEM_REPORT_HTML);
  wireProblemReport(problemReportRoot, {
    serverBase: __SERVER_BASE__,
    clientSecret: __CLIENT_SECRET__,
    getUserId: () => ownUserId,
    clientType: "bookmarklet",
    version: __VERSION__,
  });
};

// ── Entry point ───────────────────────────────────────────────────────────────

if (window.__sniffiesInjected) {
  const panel = document.getElementById(IDS.panel);
  if (panel) {
    togglePanel(panel);
  }
} else {
  window.__sniffiesInjected = true;
  main();
}
