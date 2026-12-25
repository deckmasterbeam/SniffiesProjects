/**
 * Element ids shared across the project.
 *
 * HTML templates use `{{ids.name}}`
 * stylesheets use `#__name__`
 */
export const IDS = {
  // Floating button and panel shell
  fab: "snp-fab",
  fabIcon: "snp-fab-icon",
  panel: "snp-panel",
  close: "snp-close",

  // Mount points in the panel and popup
  versionRoot: "snp-version-root",
  updateRoot: "snp-update-root",
  premiumRoot: "snp-premium-root",
  savedPhrasesRoot: "snp-saved-phrases-root",
  botBlockRoot: "snp-bot-block-root",
  profileFiltersRoot: "snp-profile-filters-root",
  problemReportRoot: "snp-problem-report-root",

  // Elements inside the mounted sections that are also looked up elsewhere
  version: "snp-version",
  updateBanner: "snp-update-banner",
  updateDismiss: "snp-update-dismiss",

  // Report modal
  reportRoot: "snp-report-root",
  reportBackdrop: "snp-report-backdrop",
  reportTitle: "snp-report-title",
  reportMessage: "snp-report-message",
  reportStatus: "snp-report-status",
  reportCancel: "snp-report-cancel",
  reportSubmit: "snp-report-submit",

  // Popup only
  openSettings: "open-settings",
  favoritesDetails: "favorites-details",
  favoritesHint: "favorites-hint",
  favoritesEnabled: "favorites-enabled",
  favoritesEnableLabel: "favorites-enable-label",

  // Bot blocking section
  botBlockDetails: "bot-block-details",
  botBlockEnabled: "bot-block-enabled",
  botBlockCount: "bot-block-count",
  botBlockHint: "bot-block-hint",

  // Premium features section
  premiumDetails: "premium-details",
  premiumEnabled: "premium-enabled",
  premiumPlusNotice: "premium-plus-notice",
  premiumConfig: "premium-config",
  premiumGeo: "premium-geo",
  premiumFlagLocation: "premium-flag-location",
  geoClear: "geo-clear",
  geoSaved: "geo-saved",
  premiumBorder: "premium-border",
  premiumFlagBoundary: "premium-flag-boundary",
  profileBorderHint: "profile-border-hint",
  profileBorderTabField: "profile-border-tab-field",
  profileBorderTab: "profile-border-tab",
  profileBorderSave: "profile-border-save",
  premiumPhotos: "premium-photos",
  premiumFlagPhotos: "premium-flag-photos",
  premiumReadReceipts: "premium-read-receipts",
  premiumFlagReadReceipts: "premium-flag-read-receipts",

  // Expanded filters section
  profileFiltersDetails: "profile-filters-details",
  profileFiltersEnabled: "profile-filters-enabled",
  profileFiltersHint: "profile-filters-hint",

  // Saved phrases section
  savedPhrasesDetails: "saved-phrases-details",
  savedPhrasesEnabled: "saved-phrases-enabled",
} as const;

/** The id behind a template or stylesheet placeholder. Throws if there is a name thats not in `IDS` */
export const lookupId = (name: string): string => {
  if (!Object.hasOwn(IDS, name)) {
    throw new Error(`Unknown id: ${name}`);
  }
  return IDS[name as keyof typeof IDS];
};

/** Replaces each `#__name__` selector in a stylesheet with `#` and that id. */
export const renderCss = (css: string): string =>
  css.replace(/#__([a-zA-Z]+)__/g, (_, name: string) => `#${lookupId(name)}`);
