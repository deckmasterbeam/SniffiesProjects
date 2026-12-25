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
  injectStyles,
  installHidePhotoClick,
  installHidePhotoMenuButtons,
  installLocationOverrideController,
  installPlusHook,
  installProfileFiltersMenu,
  installReadReceipt,
  installSelectionLimitOverride,
  installSentPhotoHider,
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
  setHasPlus,
  setPremiumFeatureFlags,
  setPremiumFeaturesEnabled,
  setPremiumSectionOpen,
  setSavedPhrasesEnabled,
  setSavedPhrasesSectionOpen,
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

  injectStyles(
    PANEL_CSS,
    PREMIUM_FEATURES_CSS,
    BOT_BLOCK_CSS,
    PROFILE_FILTERS_CSS,
    SAVED_PHRASES_CSS,
    VERSION_BADGE_CSS,
    UPDATE_BANNER_CSS,
    PROBLEM_REPORT_CSS,
  );

  const panel = mountPanel(FAB_ICON_PNG);

  const versionRoot = mountSection(panel, IDS.versionRoot, VERSION_BADGE_HTML);
  wireVersionBadge(versionRoot, VERSION);

  const updateRoot = mountSection(panel, IDS.updateRoot, UPDATE_BANNER_HTML);
  wireUpdateBanner(updateRoot, "userscript", VERSION);

  const premiumRoot = mountSection(panel, IDS.premiumRoot, PREMIUM_FEATURES_HTML);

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

  const botBlockRoot = mountSection(panel, IDS.botBlockRoot, BOT_BLOCK_HTML);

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

  const profileFiltersRoot = mountSection(panel, IDS.profileFiltersRoot, PROFILE_FILTERS_HTML);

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

  const problemReportRoot = mountSection(panel, IDS.problemReportRoot, PROBLEM_REPORT_HTML);
  wireProblemReport(problemReportRoot, {
    serverBase: SERVER_BASE,
    clientSecret: CLIENT_SECRET,
    getUserId: () => reportState.currentSniffiesUserId,
    clientType: "userscript",
    version: VERSION,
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
