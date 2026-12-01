import RAW_AUTO_CHATS_HTML from "@core/auto-chats.html";
import type { AutoChatsFormContract } from "@core/contracts.js";
// Same look as the Expanded Filters section, whose stylesheet covers both.
import RAW_CSS from "@core/profile-filters.css";
import { render } from "@core/strings.js";
import SWITCH_CSS from "@core/switch.css";

const AUTO_CHATS_HTML = render(RAW_AUTO_CHATS_HTML);
const AUTO_CHATS_CSS = SWITCH_CSS + RAW_CSS;

export { AUTO_CHATS_CSS, AUTO_CHATS_HTML };

export const wireAutoChatsForm = (container: Element, options: AutoChatsFormContract): void => {
  const details = container.querySelector<HTMLDetailsElement>("#auto-chats-details")!;
  const enabledCheckbox = container.querySelector<HTMLInputElement>("#auto-chats-enabled")!;

  details.open = options.initialOpen;
  details.addEventListener("toggle", () => options.onToggle(details.open));

  enabledCheckbox.checked = options.initialEnabled;
  enabledCheckbox.addEventListener("change", () => {
    void options.onToggleEnabled(enabledCheckbox.checked);
  });
};
