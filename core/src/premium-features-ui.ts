import type { PremiumFeaturesFormContract } from "@core/contracts.js";
import { qs } from "@core/dom.js";
import { IDS, renderCss } from "@core/ids.js";
import RAW_CSS from "@core/premium-features.css";
import RAW_PREMIUM_FEATURES_HTML from "@core/premium-features.html";
import { render } from "@core/render.js";
import { hasCapturedCoords, type GeoOverride, type ProfileBorderOpen } from "@core/settings.js";
import { STRINGS } from "@core/strings.js";
import SWITCH_CSS from "@core/switch.css";

const PREMIUM_FEATURES_HTML = render(RAW_PREMIUM_FEATURES_HTML);
const PREMIUM_FEATURES_CSS = renderCss(SWITCH_CSS + RAW_CSS);

export { PREMIUM_FEATURES_CSS, PREMIUM_FEATURES_HTML };
export type { PremiumFeaturesFormContract };

export interface PremiumFeaturesFormHandle {
  setOverride: (next: GeoOverride) => void;
}

const describeLocation = (override: GeoOverride): string =>
  override.label ?? `${override.latitude.toFixed(5)}, ${override.longitude.toFixed(5)}`;

export const wirePremiumFeaturesForm = (
  container: Element,
  options: PremiumFeaturesFormContract,
): PremiumFeaturesFormHandle => {
  const details = qs<HTMLDetailsElement>(container, `#${IDS.premiumDetails}`);
  details.open = options.initialOpen;
  details.addEventListener("toggle", () => options.onToggle(details.open));

  qs(container, `#${IDS.premiumPlusNotice}`).style.display = options.hasPlus === true ? "" : "none";

  const enabled = qs<HTMLInputElement>(container, `#${IDS.premiumEnabled}`);
  const config = qs(container, `#${IDS.premiumConfig}`);
  // Master off: the feature list stays visible but its switches turn gray and can't be changed.
  const syncEnabled = (): void => {
    config.classList.toggle("snp-disabled", !enabled.checked);
    for (const input of config.querySelectorAll<HTMLInputElement>(".premium-feature-head input")) {
      input.disabled = !enabled.checked;
    }
  };
  enabled.checked = options.initialEnabled;
  syncEnabled();
  enabled.addEventListener("change", () => {
    syncEnabled();
    void options.onToggleEnabled(enabled.checked);
  });

  // Per-feature switches and their expanders
  const FLAG_INPUTS = {
    location: IDS.premiumFlagLocation,
    boundary: IDS.premiumFlagBoundary,
    photos: IDS.premiumFlagPhotos,
    readReceipts: IDS.premiumFlagReadReceipts,
  } as const;
  for (const [key, id] of Object.entries(FLAG_INPUTS) as [keyof typeof FLAG_INPUTS, string][]) {
    const input = qs<HTMLInputElement>(container, `#${id}`);
    input.checked = options.flags[key];
    input.addEventListener("change", () => {
      void options.onFlagChange(key, input.checked);
    });
  }
  for (const toggle of container.querySelectorAll<HTMLButtonElement>(".premium-feature-toggle")) {
    const body = qs(toggle.closest(".premium-feature")!, ".premium-feature-body");
    toggle.addEventListener("click", (event) => {
      body.hidden = !body.hidden;
      toggle.setAttribute("aria-expanded", String(!body.hidden));
      if (event.detail > 0) {
        toggle.blur();
      }
    });
  }

  // Location
  const geoClear = qs<HTMLButtonElement>(container, `#${IDS.geoClear}`);
  const geoSaved = qs(container, `#${IDS.geoSaved}`);
  let current: GeoOverride | null = options.geo ? { ...options.geo.initial } : null;

  const setOverride = (next: GeoOverride): void => {
    current = { ...next };
    renderGeo();
  };

  const renderGeo = (): void => {
    const captured = current !== null && hasCapturedCoords(current);
    geoClear.style.display = captured ? "" : "none";
    geoSaved.textContent = captured
      ? STRINGS.premium.location.saved(describeLocation(current!))
      : "";
  };

  if (!options.geo) {
    qs(container, `#${IDS.premiumGeo}`).style.display = "none";
  }
  renderGeo();

  geoClear.addEventListener("click", () => {
    current = { ...current!, latitude: 0, longitude: 0, label: undefined };
    renderGeo();
    void options.geo?.onClear(current);
  });

  // Profiles outside boundary
  const border = options.border;
  if (!border) {
    qs(container, `#${IDS.profileBorderHint}`).textContent =
      STRINGS.premium.boundary.hintNoTabChoice;
    qs(container, `#${IDS.profileBorderTabField}`).style.display = "none";
    return { setOverride };
  }
  const tabSelect = qs<HTMLSelectElement>(container, `#${IDS.profileBorderTab}`);
  const optionCurrent = qs<HTMLOptionElement>(tabSelect, 'option[value="current-tab"]');
  const optionNew = qs<HTMLOptionElement>(tabSelect, 'option[value="new-tab"]');
  const saveBtn = qs<HTMLButtonElement>(container, `#${IDS.profileBorderSave}`);

  const applyLabels = (openInNewTab: boolean): void => {
    optionCurrent.text = openInNewTab
      ? STRINGS.premium.boundary.currentTab
      : STRINGS.premium.boundary.currentTabSaved;
    optionNew.text = openInNewTab
      ? STRINGS.premium.boundary.newTabSaved
      : STRINGS.premium.boundary.newTab;
  };

  let saved: ProfileBorderOpen = { ...border.initial };
  tabSelect.value = saved.openInNewTab ? "new-tab" : "current-tab";
  applyLabels(saved.openInNewTab);
  saveBtn.style.display = "none";

  tabSelect.addEventListener("change", () => {
    saveBtn.style.display = (tabSelect.value === "new-tab") !== saved.openInNewTab ? "" : "none";
  });

  saveBtn.addEventListener("click", () => {
    const next = { ...saved, openInNewTab: tabSelect.value === "new-tab" };
    void Promise.resolve(border.onSave(next)).then(() => {
      saved = next;
      applyLabels(next.openInNewTab);
      saveBtn.style.display = "none";
    });
  });

  return { setOverride };
};
