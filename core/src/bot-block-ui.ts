import RAW_CSS from "@core/bot-block.css";
import RAW_BOT_BLOCK_HTML from "@core/bot-block.html";
import type { BotBlockFormContract } from "@core/contracts.js";
import { qs } from "@core/dom.js";
import { STRINGS, render } from "@core/strings.js";
import SWITCH_CSS from "@core/switch.css";

const BOT_BLOCK_HTML = render(RAW_BOT_BLOCK_HTML);
const BOT_BLOCK_CSS = SWITCH_CSS + RAW_CSS;

export { BOT_BLOCK_CSS, BOT_BLOCK_HTML };
export type { BotBlockFormContract };

export const wireBotBlockForm = (container: Element, options: BotBlockFormContract): void => {
  const details = container.querySelector<HTMLDetailsElement>("#bot-block-details");
  const countEl = qs<HTMLElement>(container, "#bot-block-count");
  const hintEl = qs<HTMLElement>(container, "#bot-block-hint");
  const enabledCheckbox = qs<HTMLInputElement>(container, "#bot-block-enabled");

  if (details) {
    details.open = options.initialOpen;
    details.addEventListener("toggle", () => options.onToggle(details.open));
  }

  enabledCheckbox.checked = options.userEnabledReporting;
  hintEl.textContent = STRINGS.botBlock.hint;
  countEl.textContent =
    options.initialCount > 0 ? STRINGS.botBlock.count(options.initialCount) : "";

  enabledCheckbox.addEventListener("change", () => {
    void options.onToggleEnabled(enabledCheckbox.checked);
  });
};
