import { IDS } from "@core/ids.js";
import { render } from "@core/render.js";
import VERSION_BADGE_CSS from "@core/version-badge.css";
import RAW_VERSION_BADGE_HTML from "@core/version-badge.html";

const VERSION_BADGE_HTML = render(RAW_VERSION_BADGE_HTML);

export { VERSION_BADGE_CSS, VERSION_BADGE_HTML };

/** Renders `version` into the version element inside `container`. */
export const wireVersionBadge = (container: Element, version: string): void => {
  const el = container.querySelector<HTMLElement>(`#${IDS.version}`);
  if (el) {
    el.textContent = `v${version}`;
  }
};
