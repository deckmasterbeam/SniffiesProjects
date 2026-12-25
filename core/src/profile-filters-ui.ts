import type { ProfileFiltersFormContract } from "@core/contracts.js";
import { qs } from "@core/dom.js";
import { IDS } from "@core/ids.js";
import RAW_CSS from "@core/profile-filters.css";
import RAW_PROFILE_FILTERS_HTML from "@core/profile-filters.html";
import { render, renderCss } from "@core/render.js";
import SWITCH_CSS from "@core/switch.css";

const PROFILE_FILTERS_HTML = render(RAW_PROFILE_FILTERS_HTML);
const PROFILE_FILTERS_CSS = renderCss(SWITCH_CSS + RAW_CSS);

export { PROFILE_FILTERS_CSS, PROFILE_FILTERS_HTML };
export type { ProfileFiltersFormContract };

export const wireProfileFiltersForm = (
  container: Element,
  options: ProfileFiltersFormContract,
): void => {
  const details = container.querySelector<HTMLDetailsElement>(`#${IDS.profileFiltersDetails}`);
  const enabledCheckbox = qs<HTMLInputElement>(container, `#${IDS.profileFiltersEnabled}`);

  if (details) {
    details.open = options.initialOpen;
    details.addEventListener("toggle", () => options.onToggle(details.open));
  }

  if (options.hint) {
    qs(container, `#${IDS.profileFiltersHint}`).textContent = options.hint;
  }

  enabledCheckbox.checked = options.initialEnabled;
  enabledCheckbox.addEventListener("change", () => {
    void options.onToggleEnabled(enabledCheckbox.checked);
  });
};
