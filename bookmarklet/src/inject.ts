import PANEL_HTML from "@bookmarklet/panel.html";
import FAB_ICON_PNG from "@icons/icon48.png";
import {
  SAVED_PHRASES_CSS,
  SAVED_PHRASES_HTML,
  getSavedPhrasesEnabled,
  getSavedPhrasesSectionOpen,
  getPremiumFeatureFlags,
  getPremiumFeaturesEnabled,
  getPremiumSectionOpen,
  getProfileBorderOpen,
  getProfileFiltersEnabled,
  getProfileFiltersSectionOpen,
  installHidePhotoClick,
  installHidePhotoMenuButtons,
  installProfileBorderRedirect,
  installReadReceipt,
  installSelectionLimitOverride,
  installSentPhotoHider,
  logInit,
  mountFab,
  PANEL_CSS,
  PREMIUM_FEATURES_CSS,
  PREMIUM_FEATURES_HTML,
  PROBLEM_REPORT_CSS,
  PROBLEM_REPORT_HTML,
  PROFILE_FILTERS_CSS,
  PROFILE_FILTERS_HTML,
  qs,
  setSavedPhrasesEnabled,
  setSavedPhrasesSectionOpen,
  setPremiumFeatureFlags,
  setPremiumFeaturesEnabled,
  setPremiumSectionOpen,
  setProfileBorderOpen,
  setProfileFiltersEnabled,
  setProfileFiltersSectionOpen,
  syncSavedPhrases,
  UPDATE_BANNER_CSS,
  UPDATE_BANNER_HTML,
  VERSION_BADGE_CSS,
  VERSION_BADGE_HTML,
  watchOwnIdInDom,
  wireSavedPhrasesForm,
  wirePremiumFeaturesForm,
  wireProblemReport,
  wireProfileFiltersForm,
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
  alert("Sniffies Tools loaded! Tap the Sniffies Tools button on the map to open the panel.");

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
  const shellStyle = document.createElement("style");
  shellStyle.textContent = PANEL_CSS;
  document.head.appendChild(shellStyle);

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

  const premiumStyle = document.createElement("style");
  premiumStyle.textContent = PREMIUM_FEATURES_CSS;
  document.head.appendChild(premiumStyle);

  const profileFiltersStyle = document.createElement("style");
  profileFiltersStyle.textContent = PROFILE_FILTERS_CSS;
  document.head.appendChild(profileFiltersStyle);

  // Inject trigger button into the map's icon row
  const fab = document.createElement("button");
  fab.id = "snp-fab";
  fab.title = "Sniffies Tools";
  const fabIcon = document.createElement("i");
  fabIcon.id = "snp-fab-icon";
  fabIcon.classList.add("fa", "snp-fab-icon-base-size");
  fabIcon.style.backgroundImage = `url("${FAB_ICON_PNG}")`;
  fab.appendChild(fabIcon);
  mountFab(fab);

  // Inject panel shell
  const panel = document.createElement("div");
  panel.id = "snp-panel";
  panel.style.display = "none";
  panel.innerHTML = PANEL_HTML;
  document.body.appendChild(panel);

  const versionRoot = qs<HTMLElement>(panel, "#snp-version-root");
  versionRoot.innerHTML = VERSION_BADGE_HTML;
  wireVersionBadge(versionRoot, __VERSION__);

  const updateRoot = qs<HTMLElement>(panel, "#snp-update-root");
  updateRoot.innerHTML = UPDATE_BANNER_HTML;
  wireUpdateBanner(updateRoot, "bookmarklet", __VERSION__);

  // Location spoofing isn't supported here (it has to hook the page before it loads), and a
  // bookmarklet runs too late to see whether the account has Plus.
  const premiumRoot = qs<HTMLElement>(panel, "#snp-premium-root");
  premiumRoot.innerHTML = PREMIUM_FEATURES_HTML;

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

  const savedPhrasesRoot = qs<HTMLElement>(panel, "#snp-saved-phrases-root");
  savedPhrasesRoot.innerHTML = SAVED_PHRASES_HTML;
  wireSavedPhrasesForm(savedPhrasesRoot, {
    initialEnabled: getSavedPhrasesEnabled(),
    onToggleEnabled: (enabled) => {
      setSavedPhrasesEnabled(enabled);
      syncSavedPhrases(enabled);
    },
    initialOpen: getSavedPhrasesSectionOpen(),
    onToggle: setSavedPhrasesSectionOpen,
  });

  const profileFiltersRoot = qs<HTMLElement>(panel, "#snp-profile-filters-root");
  profileFiltersRoot.innerHTML = PROFILE_FILTERS_HTML;

  wireProfileFiltersForm(profileFiltersRoot, {
    hint: 'Lifts the "Choose up to 3" cap on Sniffies\' own Sexuality, Body Type and Position filters. Reopen the Map Layers menu after changing this.',
    initialEnabled: profileFiltersEnabled,
    onToggleEnabled: (enabled) => {
      setProfileFiltersEnabled(enabled);
      profileFiltersEnabled = enabled;
    },
    initialOpen: getProfileFiltersSectionOpen(),
    onToggle: setProfileFiltersSectionOpen,
  });

  const problemReportRoot = qs<HTMLElement>(panel, "#snp-problem-report-root");
  problemReportRoot.innerHTML = PROBLEM_REPORT_HTML;
  wireProblemReport(problemReportRoot, {
    serverBase: __SERVER_BASE__,
    clientSecret: __CLIENT_SECRET__,
    getUserId: () => ownUserId,
    clientType: "bookmarklet",
    version: __VERSION__,
  });

  // Shell interaction
  const closeBtn = qs<HTMLButtonElement>(panel, "#snp-close");
  fab.addEventListener("click", () => {
    panel.style.display = panel.style.display === "none" ? "flex" : "none";
  });
  closeBtn.addEventListener("click", () => {
    panel.style.display = "none";
  });
};

// ── Entry point ───────────────────────────────────────────────────────────────

if (window.__sniffiesInjected) {
  const panel = document.getElementById("snp-panel");
  if (panel) {
    panel.style.display = panel.style.display === "none" ? "flex" : "none";
  }
} else {
  window.__sniffiesInjected = true;
  main();
}
