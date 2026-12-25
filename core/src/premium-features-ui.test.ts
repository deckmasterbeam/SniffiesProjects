import type { PremiumFeaturesFormContract } from "@core/contracts.js";
import { qs } from "@core/dom.js";
import { IDS } from "@core/ids.js";
import { PREMIUM_FEATURES_HTML, wirePremiumFeaturesForm } from "@core/premium-features-ui.js";
import {
  DEFAULT_PREMIUM_FEATURE_FLAGS,
  DEFAULT_PROFILE_BORDER_OPEN,
  type GeoOverride,
} from "@core/settings.js";
import { STRINGS } from "@core/strings.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const NO_COORDS: GeoOverride = { enabled: false, latitude: 0, longitude: 0 };
const CAPTURED: GeoOverride = { enabled: true, latitude: 47.6, longitude: -122.3 };
const CAPTURED_LABEL: GeoOverride = { ...CAPTURED, label: "London, England" };

const fire = (target: HTMLElement, type: string) =>
  target.dispatchEvent(new Event(type, { bubbles: true }));

let container: HTMLElement;

beforeEach(() => {
  container = document.createElement("div");
  container.innerHTML = PREMIUM_FEATURES_HTML;
  document.body.appendChild(container);
});

afterEach(() => {
  document.body.removeChild(container);
});

const wire = (overrides: Partial<PremiumFeaturesFormContract> = {}) =>
  wirePremiumFeaturesForm(container, {
    initialOpen: false,
    onToggle: () => {},
    initialEnabled: true,
    onToggleEnabled: vi.fn(),
    flags: { ...DEFAULT_PREMIUM_FEATURE_FLAGS },
    onFlagChange: vi.fn(),
    hasPlus: null,
    geo: { initial: NO_COORDS, onClear: vi.fn() },
    border: { initial: { ...DEFAULT_PROFILE_BORDER_OPEN }, onSave: vi.fn() },
    ...overrides,
  });

describe("master toggle", () => {
  it("greys out and disables the feature switches when off, keeping the list visible", () => {
    wire({ initialEnabled: true });
    expect(qs<HTMLInputElement>(container, `#${IDS.premiumEnabled}`).checked).toBe(true);
    expect(qs<HTMLInputElement>(container, `#${IDS.premiumFlagLocation}`).disabled).toBe(false);
    wirePremiumFeaturesForm(container, {
      initialOpen: false,
      onToggle: () => {},
      initialEnabled: false,
      onToggleEnabled: vi.fn(),
      flags: { ...DEFAULT_PREMIUM_FEATURE_FLAGS },
      onFlagChange: vi.fn(),
      hasPlus: null,
      border: { initial: { ...DEFAULT_PROFILE_BORDER_OPEN }, onSave: vi.fn() },
    });
    expect(qs(container, `#${IDS.premiumConfig}`).classList.contains("snp-disabled")).toBe(true);
    expect(qs<HTMLInputElement>(container, `#${IDS.premiumFlagLocation}`).disabled).toBe(true);
    expect(qs(container, `#${IDS.premiumConfig}`).style.display).toBe("");
  });

  it("reports changes and disables the feature switches", () => {
    const onToggleEnabled = vi.fn();
    wire({ onToggleEnabled });
    const box = qs<HTMLInputElement>(container, `#${IDS.premiumEnabled}`);
    box.checked = false;
    fire(box, "change");
    expect(onToggleEnabled).toHaveBeenCalledWith(false);
    expect(qs<HTMLInputElement>(container, `#${IDS.premiumFlagBoundary}`).disabled).toBe(true);
  });
});

describe("feature switches", () => {
  it("shows each saved flag and reports changes", () => {
    const onFlagChange = vi.fn();
    wire({
      flags: { location: true, boundary: false, photos: true, readReceipts: true },
      onFlagChange,
    });
    expect(qs<HTMLInputElement>(container, `#${IDS.premiumFlagLocation}`).checked).toBe(true);
    const boundary = qs<HTMLInputElement>(container, `#${IDS.premiumFlagBoundary}`);
    expect(boundary.checked).toBe(false);
    boundary.checked = true;
    fire(boundary, "change");
    expect(onFlagChange).toHaveBeenCalledWith("boundary", true);
  });

  it("expands a feature's description without toggling its switch", () => {
    const onFlagChange = vi.fn();
    wire({ onFlagChange });
    const toggle = container.querySelector<HTMLButtonElement>(
      `#${IDS.premiumPhotos} .premium-feature-toggle`,
    )!;
    const body = container.querySelector<HTMLElement>(
      `#${IDS.premiumPhotos} .premium-feature-body`,
    )!;
    expect(body.hidden).toBe(true);
    toggle.click();
    expect(body.hidden).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(onFlagChange).not.toHaveBeenCalled();
  });
});

describe("Plus notice", () => {
  it.each([
    [true, ""],
    [false, "none"],
    [null, "none"],
  ])("hasPlus=%s -> display %j", (hasPlus, display) => {
    wire({ hasPlus });
    expect(qs(container, `#${IDS.premiumPlusNotice}`).style.display).toBe(display);
  });
});

describe("location", () => {
  it("hides clear when nothing is saved", () => {
    wire();
    expect(qs(container, `#${IDS.geoClear}`).style.display).toBe("none");
    expect(qs(container, `#${IDS.geoSaved}`).textContent).toBe("");
  });

  it("shows coords or the place name, and clears on click", () => {
    const onClear = vi.fn();
    const handle = wire({ geo: { initial: CAPTURED, onClear } });
    expect(qs(container, `#${IDS.geoSaved}`).textContent).toBe(
      STRINGS.premium.location.saved("47.60000, -122.30000"),
    );
    handle.setOverride(CAPTURED_LABEL);
    expect(qs(container, `#${IDS.geoSaved}`).textContent).toBe(
      STRINGS.premium.location.saved("London, England"),
    );
    fire(qs(container, `#${IDS.geoClear}`), "click");
    expect(qs(container, `#${IDS.geoSaved}`).textContent).toBe("");
    expect(onClear).toHaveBeenCalledWith(expect.objectContaining({ latitude: 0, longitude: 0 }));
  });

  it("hides the location block when geo is unsupported", () => {
    wire({ geo: undefined });
    expect(qs(container, `#${IDS.premiumGeo}`).style.display).toBe("none");
  });
});

describe("profiles outside boundary", () => {
  it("shows Save only when the tab choice differs, then saves", async () => {
    const onSave = vi.fn();
    wire({ border: { initial: { enabled: true, openInNewTab: true }, onSave } });
    const select = qs<HTMLSelectElement>(container, `#${IDS.profileBorderTab}`);
    const save = qs(container, `#${IDS.profileBorderSave}`);
    expect(select.value).toBe("new-tab");
    expect(save.style.display).toBe("none");
    select.value = "current-tab";
    fire(select, "change");
    expect(save.style.display).toBe("");
    fire(save, "click");
    expect(onSave).toHaveBeenCalledWith({ enabled: true, openInNewTab: false });
    await Promise.resolve();
    await Promise.resolve();
    expect(save.style.display).toBe("none");
  });
});
