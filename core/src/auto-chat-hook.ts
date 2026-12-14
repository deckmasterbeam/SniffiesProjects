import RAW_DIALOG_HTML from "@core/auto-chat-dialog.html";
import RAW_CSS from "@core/auto-chat.css";
import { getAutoChats, setAutoChats, type AutoChat } from "@core/local-storage.js";
import { makeButton } from "@core/make-button.js";
import { CHAT_COMPOSER_SELECTOR, CHAT_TEXTAREA_SELECTOR } from "@core/sniffies-selectors.js";
import { render, STRINGS } from "@core/strings.js";

const BAR_CLASS = "snp-auto-chats";
const DIALOG_CLASS = "snp-auto-chat-dialog";
const DIALOG_HTML = render(RAW_DIALOG_HTML);
const DRAG_THRESHOLD = 5;

/**
 * Replaces the chat field's text with a saved message. Focuses the chat field.
 *
 * @param bar - The auto chat row
 * @param text - The message to put in the field
 * @returns None
 */
const fillChatField = (bar: Element, text: string): void => {
  const field = bar.nextElementSibling?.querySelector<HTMLTextAreaElement>(CHAT_TEXTAREA_SELECTOR);
  if (!field) {
    return;
  }
  field.value = text;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.focus();
};

/**
 * Opens a dialog asking for a new auto chat message and title.
 * The dialog removes itself once closed.
 *
 * @param onSave - Run with the trimmed input on Save. Not run on Cancel or Escape.
 * @returns None
 */
const openAddDialog = (onSave: (chat: AutoChat) => void): void => {
  const dialog = document.createElement("dialog");
  dialog.className = DIALOG_CLASS;
  dialog.setAttribute("aria-label", STRINGS.autoChat.add);
  dialog.innerHTML = DIALOG_HTML;

  /**
   * Reads one of the dialog's form fields.
   *
   * @param name - The field's `name` attribute.
   * @returns The field's value without surrounding whitespace.
   */
  const field = (name: string): string =>
    dialog.querySelector<HTMLInputElement>(`[name="${name}"]`)!.value.trim();
  dialog.querySelector("form")!.addEventListener("submit", (event) => {
    const message = field("message");
    const title = field("title");
    // `required` lets a message of only spaces through.
    if (!message) {
      event.preventDefault();
      return;
    }
    onSave({ message, ...(title && { title }) });
  });
  dialog.querySelector(".snp-auto-chat-cancel")!.addEventListener("click", () => dialog.close());
  // Fires on Save, Cancel and Escape alike.
  dialog.addEventListener("close", () => dialog.remove());

  document.body.append(dialog);
  dialog.showModal();
};

/**
 * Redraws the row: the create new auto chat button and a chip for each saved auto chat.
 *
 * @param bar - The row whose contents are replaced.
 * @returns None
 */
const renderBar = (bar: HTMLElement): void => {
  const save = (next: AutoChat[]): void => {
    setAutoChats(next);
    renderBar(bar);
  };

  const add = makeButton("snp-auto-chat-add", "+", () => {
    openAddDialog((added) => {
      const saved = getAutoChats();
      if (!saved.some((chat) => chat.message === added.message)) {
        save([...saved, added]);
      }
    });
  });
  add.setAttribute("aria-label", STRINGS.autoChat.add);

  const chips = getAutoChats().map(({ message, title }) => {
    const label = title || message;
    const chip = document.createElement("span");
    chip.className = "snp-auto-chat";
    const remove = makeButton("snp-auto-chat-remove", "×", () => {
      if (window.confirm(STRINGS.autoChat.removeConfirm(label))) {
        save(getAutoChats().filter((chat) => chat.message !== message));
      }
    });
    remove.setAttribute("aria-label", STRINGS.autoChat.remove(label));
    chip.append(
      makeButton("snp-auto-chat-fill", label, () => fillChatField(bar, message)),
      remove,
    );
    return chip;
  });

  bar.replaceChildren(add, ...chips);
};

/**
 * Lets a mouse slide the row by dragging; touch already does this natively.
 *
 * @param bar - The row to make draggable.
 * @returns Nothing.
 */
const enableMouseDrag = (bar: HTMLElement): void => {
  let startX = 0;
  let startScroll = 0;
  let dragged = false;

  bar.addEventListener("pointerdown", (event) => {
    startX = event.clientX;
    startScroll = bar.scrollLeft;
    dragged = false;
  });
  bar.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || !(event.buttons & 1)) {
      return;
    }
    const distance = event.clientX - startX;
    if (!dragged && Math.abs(distance) > DRAG_THRESHOLD) {
      dragged = true;
      // Keeps the drag going when the pointer leaves the row.
      bar.setPointerCapture(event.pointerId);
    }
    if (dragged) {
      bar.scrollLeft = startScroll - distance;
    }
  });
  // Releasing after a slide must not also tap the chip underneath.
  bar.addEventListener(
    "click",
    (event) => {
      if (dragged) {
        event.stopPropagation();
        dragged = false;
      }
    },
    true,
  );
};

/**
 * Shows a row of saved messages above each chat field.
 * Tapping a message fills the field with it.
 *
 * @returns A function that removes the rows, any open dialog and the styles.
 */
export const installAutoChats = (): (() => void) => {
  const style = document.createElement("style");
  style.textContent = RAW_CSS;

  const createBar = (): HTMLElement => {
    const bar = document.createElement("div");
    bar.className = BAR_CLASS;
    renderBar(bar);
    enableMouseDrag(bar);
    bar.addEventListener("mousedown", (event) => event.preventDefault());
    return bar;
  };

  const mount = (): void => {
    for (const composer of document.querySelectorAll(CHAT_COMPOSER_SELECTOR)) {
      if (composer.previousElementSibling?.classList.contains(BAR_CLASS)) {
        continue;
      }

      const stray = [...composer.parentElement!.children].find(
        (child) =>
          child.classList.contains(BAR_CLASS) &&
          !child.nextElementSibling?.matches(CHAT_COMPOSER_SELECTOR),
      );
      composer.before(stray ?? createBar());
    }
  };

  const observer = new MutationObserver(mount);

  const start = (): void => {
    document.head.appendChild(style);
    mount();
    observer.observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) {
    start();
  } else {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  }
  return () => {
    document.removeEventListener("DOMContentLoaded", start);
    observer.disconnect();
    style.remove();
    for (const added of document.querySelectorAll(`.${BAR_CLASS}, .${DIALOG_CLASS}`)) {
      added.remove();
    }
  };
};

let uninstall: (() => void) | null = null;

/**
 * Shows the auto chat row if Auto Chats setting is enabled.
 *
 * @param enabled - Whether Auto Chats is switched on.
 * @returns Nothing.
 */
export const syncAutoChats = (enabled: boolean): void => {
  if (enabled && !uninstall) {
    uninstall = installAutoChats();
  } else if (!enabled && uninstall) {
    uninstall();
    uninstall = null;
  }
};
