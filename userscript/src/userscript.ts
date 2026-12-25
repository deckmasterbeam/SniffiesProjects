import FAB_ICON_PNG from "@icons/icon48.png";
import {
  BOT_BLOCK_CSS,
  BOT_BLOCK_HTML,
  countDistinctBlockedBotsLast24h,
  createLogger,
  DEFAULT_GEO_OVERRIDE,
  DEFAULT_PROFILE_FILTERS,
  getHasPlus,
  getPremiumFeatureFlags,
  getPremiumFeaturesEnabled,
  getPremiumSectionOpen,
  getSavedPhrasesEnabled,
  getSavedPhrasesSectionOpen,
  hasCapturedCoords,
  IDS,
  installHidePhotoClick,
  installHidePhotoMenuButtons,
  installLocationOverrideController,
  installPlusHook,
  installProfileFiltersMenu,
  installReadReceipt,
  installSelectionLimitOverride,
  installSentPhotoHider,
  mountFab,
  PANEL_CSS,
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
  setHasPlus,
  setPremiumFeatureFlags,
  setPremiumFeaturesEnabled,
  setPremiumSectionOpen,
  setSavedPhrasesEnabled,
  setSavedPhrasesSectionOpen,
  STRINGS,
  syncSavedPhrases,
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
  type LocationOverrideController,
  type PremiumFeatureFlags,
} from "@sniffies-projects/core";
import PANEL_HTML from "@userscript/panel.html";
import {
  installReportFeature,
  refreshBlockedBotsIfStale,
  type ReportFeatureState,
} from "@userscript/report.js";
import { CLIENT_SECRET, SERVER_BASE, VERSION } from "@userscript/shared/env.js";
import {
  getBlockedBotEventsByDay,
  getBotBlockingEnabled,
  getBotBlockingSectionOpen,
  getGeoOverride,
  getProfileFilters,
  getProfileFiltersEnabled,
  getProfileFiltersSectionOpen,
  setBotBlockingEnabled,
  setBotBlockingSectionOpen,
  setGeoOverride,
  setProfileFilters,
  setProfileFiltersEnabled,
  setProfileFiltersSectionOpen,
} from "@userscript/shared/local-storage.js";
import { installUserIdLogging } from "@userscript/user-id-logger.js";

const log = createLogger("tools");

declare global {
  interface Window {
    __sniffiesInjected?: boolean;
  }
}

// ── Hooks (runs at document-start, before page scripts) ──────────────────────

interface PremiumState {
  enabled: boolean;
  flags: PremiumFeatureFlags;
}

const readPremium = (): PremiumState => ({
  enabled: getPremiumFeaturesEnabled(),
  flags: getPremiumFeatureFlags(),
});

interface HookState {
  premium: PremiumState;
  geoController: LocationOverrideController;
  reportState: ReportFeatureState;
}

function installHooks(): HookState {
  const premium = readPremium();
  const reportState = installReportFeature(() => premium.enabled && premium.flags.boundary);
  installUserIdLogging((userId) => {
    reportState.currentSniffiesUserId = userId;
  });
  refreshBlockedBotsIfStale(reportState);
  installSelectionLimitOverride(getProfileFiltersEnabled);
  installPlusHook(setHasPlus);
  syncSavedPhrases(getSavedPhrasesEnabled());

  // Each premium hook is live only while the master switch and its own switch are both on.
  const isPhotosEnabled = (): boolean => premium.enabled && premium.flags.photos;
  installHidePhotoClick(
    installSentPhotoHider(() => reportState.currentSniffiesUserId),
    isPhotosEnabled,
  );
  installHidePhotoMenuButtons(isPhotosEnabled);
  installReadReceipt(() => premium.enabled && premium.flags.readReceipts);

  const geoController = installLocationOverrideController({
    initialOverride: getGeoOverride(),
    isPremiumEnabled: () => premium.enabled && premium.flags.location,
    onOverrideChanged: setGeoOverride,
  });

  const initialOverride = geoController.getOverride();
  log("init", {
    version: VERSION,
    premiumFeatures: premium.enabled,
    geoSpoofing: {
      hasLocation: hasCapturedCoords(initialOverride),
    },
    botBlocking: reportState.botBlockState.enabled,
    profileFilters: reportState.appliedProfileFilters,
  });

  return {
    premium,
    geoController,
    reportState,
  };
}

// ── UI (runs after DOMContentLoaded) ─────────────────────────────────────────

export function mountUI(state: HookState | null): void {
  const premium = state?.premium ?? readPremium();
  const geoController = state?.geoController ?? null;
  const reportState = state?.reportState ?? {
    currentSniffiesUserId: "",
    botBlockState: { blockedIds: new Set<string>(), enabled: true },
    appliedProfileFilters: DEFAULT_PROFILE_FILTERS,
  };

  const shellStyle = document.createElement("style");
  shellStyle.textContent = PANEL_CSS;
  document.head.appendChild(shellStyle);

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

  const fab = document.createElement("button");
  fab.id = IDS.fab;
  fab.title = STRINGS.panel.fabTitle;
  const fabIcon = document.createElement("i");
  fabIcon.id = IDS.fabIcon;
  fabIcon.classList.add("fa", "snp-fab-icon-base-size");
  fabIcon.style.backgroundImage = `url("${FAB_ICON_PNG}")`;
  fab.appendChild(fabIcon);
  mountFab(fab);

  const panel = document.createElement("div");
  panel.id = IDS.panel;
  panel.style.display = "none";
  panel.innerHTML = render(PANEL_HTML);
  document.body.appendChild(panel);

  const versionRoot = qs<HTMLElement>(panel, `#${IDS.versionRoot}`);
  versionRoot.innerHTML = VERSION_BADGE_HTML;
  wireVersionBadge(versionRoot, VERSION);

  const updateRoot = qs<HTMLElement>(panel, `#${IDS.updateRoot}`);
  updateRoot.innerHTML = UPDATE_BANNER_HTML;
  wireUpdateBanner(updateRoot, "userscript", VERSION);

  const premiumRoot = qs<HTMLElement>(panel, `#${IDS.premiumRoot}`);
  premiumRoot.innerHTML = PREMIUM_FEATURES_HTML;

  // Re-run the spoof (or un-spoof) on any active location watches.
  const resyncLocation = (): void => {
    if (geoController) {
      geoController.syncOverride(geoController.getOverride());
      if (
        premium.enabled &&
        premium.flags.location &&
        hasCapturedCoords(geoController.getOverride())
      ) {
        void geoController.sendLocationUpdate(geoController.getOverride());
      }
    }
  };

  const premiumFormHandle = wirePremiumFeaturesForm(premiumRoot, {
    initialEnabled: premium.enabled,
    onToggleEnabled: (enabled) => {
      setPremiumFeaturesEnabled(enabled);
      premium.enabled = enabled;
      resyncLocation();
    },
    flags: premium.flags,
    onFlagChange: (key, enabled) => {
      premium.flags = { ...premium.flags, [key]: enabled };
      setPremiumFeatureFlags(premium.flags);
      if (key === "location") {
        resyncLocation();
      }
    },
    hasPlus: getHasPlus(),
    geo: {
      initial: geoController?.getOverride() ?? { ...DEFAULT_GEO_OVERRIDE },
      onClear: (next) => geoController?.setOverride(next),
    },
    initialOpen: getPremiumSectionOpen(),
    onToggle: setPremiumSectionOpen,
  });

  geoController?.subscribeChange((next) => {
    premiumFormHandle.setOverride(next);
  });

  const savedPhrasesRoot = qs<HTMLElement>(panel, `#${IDS.savedPhrasesRoot}`);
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

  const botBlockRoot = qs<HTMLElement>(panel, `#${IDS.botBlockRoot}`);
  botBlockRoot.innerHTML = BOT_BLOCK_HTML;

  wireBotBlockForm(botBlockRoot, {
    userEnabledReporting: getBotBlockingEnabled(),
    initialCount: countDistinctBlockedBotsLast24h(getBlockedBotEventsByDay()),
    initialOpen: getBotBlockingSectionOpen(),
    onToggle: setBotBlockingSectionOpen,
    onToggleEnabled: (enabled) => {
      setBotBlockingEnabled(enabled);
      reportState.botBlockState = { ...reportState.botBlockState, enabled };
    },
  });

  const profileFiltersRoot = qs<HTMLElement>(panel, `#${IDS.profileFiltersRoot}`);
  profileFiltersRoot.innerHTML = PROFILE_FILTERS_HTML;

  let removeFiltersMenu: (() => void) | null = null;
  const syncFiltersMenu = (enabled: boolean): void => {
    if (enabled && !removeFiltersMenu) {
      removeFiltersMenu = installProfileFiltersMenu({
        initial: getProfileFilters(),
        applied: reportState.appliedProfileFilters,
        onChange: setProfileFilters,
      });
    } else if (!enabled && removeFiltersMenu) {
      removeFiltersMenu();
      removeFiltersMenu = null;
    }
  };
  syncFiltersMenu(getProfileFiltersEnabled());

  wireProfileFiltersForm(profileFiltersRoot, {
    initialEnabled: getProfileFiltersEnabled(),
    onToggleEnabled: (enabled) => {
      setProfileFiltersEnabled(enabled);
      syncFiltersMenu(enabled);
    },
    initialOpen: getProfileFiltersSectionOpen(),
    onToggle: setProfileFiltersSectionOpen,
  });

  const problemReportRoot = qs<HTMLElement>(panel, `#${IDS.problemReportRoot}`);
  problemReportRoot.innerHTML = PROBLEM_REPORT_HTML;
  wireProblemReport(problemReportRoot, {
    serverBase: SERVER_BASE,
    clientSecret: CLIENT_SECRET,
    getUserId: () => reportState.currentSniffiesUserId,
    clientType: "userscript",
    version: VERSION,
  });

  const closeBtn = qs<HTMLButtonElement>(panel, `#${IDS.close}`);
  fab.addEventListener("click", () => {
    panel.style.display = panel.style.display === "none" ? "flex" : "none";
  });
  closeBtn.addEventListener("click", () => {
    panel.style.display = "none";
  });
}

// ── Entry point ───────────────────────────────────────────────────────────────
// Must run after all const declarations above are initialized.

if (window.__sniffiesInjected) {
  // Already installed — nothing to do.
} else {
  window.__sniffiesInjected = true;
  let hookState: HookState | null = null;
  try {
    hookState = installHooks();
  } catch (err) {
    log.error("hook install failed:", err);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => mountUI(hookState), { once: true });
  } else {
    mountUI(hookState);
  }
}
