import PANEL_HTML from "@bookmarklet/panel.html";
import FAB_ICON_PNG from "@icons/icon48.png";
import {
  AUTO_CHATS_CSS,
  AUTO_CHATS_HTML,
  getAutoChatsEnabled,
  getAutoChatsSectionOpen,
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
  setAutoChatsEnabled,
  setAutoChatsSectionOpen,
  setPremiumFeatureFlags,
  setPremiumFeaturesEnabled,
  setPremiumSectionOpen,
  setProfileBorderOpen,
  setProfileFiltersEnabled,
  setProfileFiltersSectionOpen,
  syncAutoChats,
  UPDATE_BANNER_CSS,
  UPDATE_BANNER_HTML,
  VERSION_BADGE_CSS,
  VERSION_BADGE_HTML,
  watchOwnIdInDom,
  wireAutoChatsForm,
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
  syncAutoChats(getAutoChatsEnabled());

  // Takes effect the next time the filter menu is opened. The other profile filters need to hook
  // the page's network requests from the start, which a bookmarklet can't.
  let profileFiltersEnabled = getProfileFiltersEnabled();
  installSelectionLimitOverride(() => profileFiltersEnabled);

  // Inject shell styles (FAB + panel chrome)
  const shellStyle = document.createElement("style");
  shellStyle.textContent = PANEL_CSS;
  document.head.appendChild(shellStyle);

  const autoChatsStyle = document.createElement("style");
  autoChatsStyle.textContent = AUTO_CHATS_CSS;
  document.head.appendChild(autoChatsStyle);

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

  const versionRoot = panel.querySelector<HTMLElement>("#snp-version-root")!;
  versionRoot.innerHTML = VERSION_BADGE_HTML;
  wireVersionBadge(versionRoot, __VERSION__);

  const updateRoot = panel.querySelector<HTMLElement>("#snp-update-root")!;
  updateRoot.innerHTML = UPDATE_BANNER_HTML;
  wireUpdateBanner(updateRoot, "bookmarklet", __VERSION__);

  // Location spoofing isn't supported here (it has to hook the page before it loads), and a
  // bookmarklet runs too late to see whether the account has Plus.
  const premiumRoot = panel.querySelector<HTMLElement>("#snp-premium-root")!;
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

  const autoChatsRoot = panel.querySelector<HTMLElement>("#snp-auto-chats-root")!;
  autoChatsRoot.innerHTML = AUTO_CHATS_HTML;
  wireAutoChatsForm(autoChatsRoot, {
    initialEnabled: getAutoChatsEnabled(),
    onToggleEnabled: (enabled) => {
      setAutoChatsEnabled(enabled);
      syncAutoChats(enabled);
    },
    initialOpen: getAutoChatsSectionOpen(),
    onToggle: setAutoChatsSectionOpen,
  });

  const profileFiltersRoot = panel.querySelector<HTMLElement>("#snp-profile-filters-root")!;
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

  const problemReportRoot = panel.querySelector<HTMLElement>("#snp-problem-report-root")!;
  problemReportRoot.innerHTML = PROBLEM_REPORT_HTML;
  wireProblemReport(problemReportRoot, {
    serverBase: __SERVER_BASE__,
    clientSecret: __CLIENT_SECRET__,
    getUserId: () => ownUserId,
    clientType: "bookmarklet",
    version: __VERSION__,
  });

  // Shell interaction
  const closeBtn = panel.querySelector<HTMLButtonElement>("#snp-close")!;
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
