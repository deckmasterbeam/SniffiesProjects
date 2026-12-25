import { IDS, STRINGS } from "@sniffies-projects/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const POPUP_HTML = `<main class="popup"></main>`;

const flushPromises = () => new Promise<void>((r) => setTimeout(r, 0));

const getElements = () => ({
  version: document.getElementById(IDS.version) as HTMLElement,
  favoritesEnabled: document.getElementById(IDS.favoritesEnabled) as HTMLInputElement,
  favoritesDetails: document.getElementById(IDS.favoritesDetails) as HTMLDetailsElement,
  botBlockingEnabled: document.getElementById(IDS.botBlockEnabled) as HTMLInputElement,
  botBlockingDetails: document.getElementById(IDS.botBlockDetails) as HTMLDetailsElement,
  botBlockingCount: document.getElementById(IDS.botBlockCount) as HTMLElement,
  premiumEnabled: document.getElementById(IDS.premiumEnabled) as HTMLInputElement,
  premiumConfig: document.getElementById(IDS.premiumConfig) as HTMLElement,
  premiumDetails: document.getElementById(IDS.premiumDetails) as HTMLDetailsElement,
  plusNotice: document.getElementById(IDS.premiumPlusNotice) as HTMLElement,
  geoClear: document.getElementById(IDS.geoClear) as HTMLButtonElement,
  geoSaved: document.getElementById(IDS.geoSaved) as HTMLElement,
  profileBorderTab: document.getElementById(IDS.profileBorderTab) as HTMLSelectElement,
});

const loadModule = async () => {
  vi.resetModules();
  document.body.innerHTML = POPUP_HTML;
  Object.defineProperty(navigator, "geolocation", {
    value: { getCurrentPosition: vi.fn() },
    writable: true,
    configurable: true,
  });
  await import("@client/popup/popup.js");
  await flushPromises();
};

describe("popup: settings button", () => {
  it("is hidden outside debug builds", async () => {
    await loadModule();
    expect(document.getElementById(IDS.openSettings)!.style.display).toBe("none");
  });

  it("is shown in debug builds", async () => {
    vi.resetModules();
    vi.doMock("@client/shared/env.js", async () => {
      const actual =
        await vi.importActual<typeof import("@client/shared/env.js")>("@client/shared/env.js");
      return { ...actual, DEBUG: true };
    });
    document.body.innerHTML = POPUP_HTML;
    await import("@client/popup/popup.js");
    await flushPromises();
    vi.doUnmock("../shared/env.js");
    expect(document.getElementById(IDS.openSettings)!.style.display).toBe("");
  });
});

describe("popup: version badge", () => {
  beforeEach(loadModule);

  it("renders the extension's manifest version", () => {
    const { version } = getElements();
    expect(version.textContent).toBe("v0.0.0");
  });

  it("renders a different version when the manifest reports one", async () => {
    (chrome.runtime.getManifest as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      version: "2.3.4",
    });
    await loadModule();
    const { version } = getElements();
    expect(version.textContent).toBe("v2.3.4");
  });
});

const loadWithStored = async (stored: Record<string, unknown>) => {
  vi.resetModules();
  (chrome.storage.local.get as ReturnType<typeof vi.fn>).mockResolvedValueOnce(stored);
  document.body.innerHTML = POPUP_HTML;
  await import("@client/popup/popup.js");
  await flushPromises();
};

describe("popup: premium features master toggle", () => {
  it("is on by default with the configuration visible", async () => {
    await loadModule();
    const { premiumEnabled, premiumConfig } = getElements();
    expect(premiumEnabled.checked).toBe(true);
    expect(premiumConfig.style.display).toBe("");
  });

  it("saves the switch and greys out the feature list when turned off", async () => {
    await loadModule();
    const { premiumEnabled, premiumConfig } = getElements();
    premiumEnabled.checked = false;
    premiumEnabled.dispatchEvent(new Event("change"));
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ premiumFeaturesEnabled: false });
    expect(premiumConfig.style.display).toBe("");
    expect(premiumConfig.classList.contains("snp-disabled")).toBe(true);
  });

  it("a saved master value wins over the old toggles", async () => {
    await loadWithStored({
      premiumFeaturesEnabled: false,
      geoOverride: { enabled: true, latitude: 1, longitude: 1 },
    });
    expect(getElements().premiumEnabled.checked).toBe(false);
  });

  it("shows the Plus notice only when the account is known to have Plus", async () => {
    await loadWithStored({ hasPlus: true });
    expect(getElements().plusNotice.style.display).toBe("");
    await loadWithStored({ hasPlus: false });
    expect(getElements().plusNotice.style.display).toBe("none");
    await loadModule();
    expect(getElements().plusNotice.style.display).toBe("none");
  });

  it("saves the section open state on toggle", async () => {
    await loadModule();
    const { premiumDetails } = getElements();
    premiumDetails.open = true;
    premiumDetails.dispatchEvent(new Event("toggle"));
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ premiumSectionOpen: true });
  });
});

describe("popup: profiles outside boundary", () => {
  beforeEach(loadModule);

  it("has no open-in picker, since those profiles open natively", () => {
    expect(getElements().profileBorderTab.closest("label")!.style.display).toBe("none");
  });
});

describe("popup: favorites", () => {
  beforeEach(loadModule);

  it("hides the favorites section when FAVORITES_NOTIFICATIONS_ENABLED is false", () => {
    const { favoritesDetails, favoritesEnabled } = getElements();
    expect(favoritesDetails.style.display).toBe("none");
    expect(favoritesEnabled.checked).toBe(false);
  });

  it("saves favoritesEnabled when checkbox is toggled (when enabled)", async () => {
    vi.resetModules();
    (chrome.storage.local.get as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      favoritesEnabled: false,
      favoritesSectionOpen: false,
      profileBorderOpen: { enabled: false, openInNewTab: false },
      profileBorderSectionOpen: false,
      geoOverride: { enabled: false, latitude: 0, longitude: 0 },
      geoSectionOpen: false,
      guid: "",
      phone: "",
    });
    document.body.innerHTML = POPUP_HTML;
    Object.defineProperty(navigator, "geolocation", {
      value: { getCurrentPosition: vi.fn() },
      writable: true,
      configurable: true,
    });
    const mod = await import("@client/popup/popup.js");
    await flushPromises();
    const { favoritesEnabled } = getElements();
    favoritesEnabled.checked = true;
    favoritesEnabled.dispatchEvent(new Event("change"));
    await flushPromises();
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ favoritesEnabled: true });
    return mod;
  });

  it("saves favorites section open state on toggle", () => {
    const { favoritesDetails } = getElements();
    favoritesDetails.open = true;
    favoritesDetails.dispatchEvent(new Event("toggle"));
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ favoritesSectionOpen: true });
  });
});

describe("popup: bot blocking", () => {
  beforeEach(loadModule);

  it("saves bot blocking section open state on toggle", () => {
    const { botBlockingDetails } = getElements();
    botBlockingDetails.open = true;
    botBlockingDetails.dispatchEvent(new Event("toggle"));
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ botBlockingSectionOpen: true });
  });
});

describe("popup: bot blocking count", () => {
  it("shows the distinct count blocked across today and yesterday", async () => {
    const today = new Date().toISOString().slice(0, 10);
    await chrome.storage.local.set({
      blockedBotEventsByDay: { [today]: ["a", "b", "c"] },
    });
    await loadModule();
    const { botBlockingCount } = getElements();
    expect(botBlockingCount.textContent).toBe(STRINGS.botBlock.count(3));
  });

  it("uses singular phrasing for a count of 1", async () => {
    const today = new Date().toISOString().slice(0, 10);
    await chrome.storage.local.set({ blockedBotEventsByDay: { [today]: ["a"] } });
    await loadModule();
    const { botBlockingCount } = getElements();
    expect(botBlockingCount.textContent).toBe(STRINGS.botBlock.count(1));
  });

  it("is empty when nothing has been blocked", async () => {
    await loadModule();
    const { botBlockingCount } = getElements();
    expect(botBlockingCount.textContent).toBe("");
  });
});

describe("popup: location", () => {
  it("shows no saved location and hides Clear when nothing has been captured", async () => {
    await loadModule();
    const { geoSaved, geoClear } = getElements();
    expect(geoSaved.textContent).toBe("");
    expect(geoClear.style.display).toBe("none");
  });

  it("shows the saved coords, and Clear wipes them", async () => {
    await loadWithStored({
      geoOverride: { enabled: true, latitude: 40.7128, longitude: -74.006 },
    });
    const { geoSaved, geoClear } = getElements();
    expect(geoSaved.textContent).toBe(STRINGS.premium.location.saved("40.71280, -74.00600"));
    geoClear.click();
    await flushPromises();
    expect(chrome.storage.local.set).toHaveBeenCalledWith({
      geoOverride: { enabled: true, latitude: 0, longitude: 0, label: undefined },
    });
  });
});

describe("popup: profile filters", () => {
  beforeEach(loadModule);

  it("is off by default and saves the switch when toggled", () => {
    const enabled = document.getElementById(IDS.profileFiltersEnabled) as HTMLInputElement;
    expect(enabled.checked).toBe(false);
    enabled.checked = true;
    enabled.dispatchEvent(new Event("change"));
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ profileFiltersEnabled: true });
  });

  it("saves the section open state on toggle", () => {
    const details = document.getElementById(IDS.profileFiltersDetails) as HTMLDetailsElement;
    details.open = true;
    details.dispatchEvent(new Event("toggle"));
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ profileFiltersSectionOpen: true });
  });
});

describe("popup: problem report", () => {
  beforeEach(loadModule);

  it("shows no button when PROBLEM_REPORT_ENABLED is false", () => {
    expect(document.getElementById(IDS.problemReportRoot)!.innerHTML).toBe("");
  });
});
