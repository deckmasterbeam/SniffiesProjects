import RAW_SAVED_PHRASES_HTML from "@core/saved-phrases.html";
import type { SavedPhrasesFormContract } from "@core/contracts.js";
import { qs } from "@core/dom.js";
// Same look as the Expanded Filters section, whose stylesheet covers both.
import RAW_CSS from "@core/profile-filters.css";
import { render } from "@core/strings.js";
import SWITCH_CSS from "@core/switch.css";

const SAVED_PHRASES_HTML = render(RAW_SAVED_PHRASES_HTML);
const SAVED_PHRASES_CSS = SWITCH_CSS + RAW_CSS;

export { SAVED_PHRASES_CSS, SAVED_PHRASES_HTML };

export const wireSavedPhrasesForm = (container: Element, options: SavedPhrasesFormContract): void => {
  const details = qs<HTMLDetailsElement>(container, "#saved-phrases-details");
  const enabledCheckbox = qs<HTMLInputElement>(container, "#saved-phrases-enabled");

  details.open = options.initialOpen;
  details.addEventListener("toggle", () => options.onToggle(details.open));

  enabledCheckbox.checked = options.initialEnabled;
  enabledCheckbox.addEventListener("change", () => {
    void options.onToggleEnabled(enabledCheckbox.checked);
  });
};
