import { qs } from "@core/dom.js";
import { IDS } from "@core/ids.js";
import { mountFab } from "@core/mount-fab.js";
import RAW_PANEL_CSS from "@core/panel.css";
import RAW_PANEL_HTML from "@core/panel.html";
import { render, renderCss } from "@core/render.js";
import { STRINGS } from "@core/strings.js";

export const PANEL_CSS = renderCss(RAW_PANEL_CSS);

/** Shows the panel if it is hidden, and hides it if it is showing. */
export const togglePanel = (panel: HTMLElement): void => {
  panel.style.display = panel.style.display === "none" ? "flex" : "none";
};

/**
 * Adds the floating button and the hidden panel it opens to the page.
 *
 * @param iconUrl Image shown on the button
 * @returns The panel, with an empty mount point for each section
 */
export const mountPanel = (iconUrl: string): HTMLElement => {
  const fab = document.createElement("button");
  fab.id = IDS.fab;
  fab.title = STRINGS.panel.title;
  const fabIcon = document.createElement("i");
  fabIcon.id = IDS.fabIcon;
  fabIcon.classList.add("fa", "snp-fab-icon-base-size");
  fabIcon.style.backgroundImage = `url("${iconUrl}")`;
  fab.appendChild(fabIcon);
  mountFab(fab);

  const panel = document.createElement("div");
  panel.id = IDS.panel;
  panel.style.display = "none";
  panel.innerHTML = render(RAW_PANEL_HTML);
  document.body.appendChild(panel);

  fab.addEventListener("click", () => togglePanel(panel));
  qs(panel, `#${IDS.close}`).addEventListener("click", () => {
    panel.style.display = "none";
  });
  return panel;
};
