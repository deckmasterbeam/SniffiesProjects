import RAW_DIALOG_HTML from "@core/auto-chat-dialog.html";
import RAW_CSS from "@core/auto-chat.css";
import { getAutoChats, setAutoChats, type AutoChat } from "@core/local-storage.js";
import { CHAT_COMPOSER_SELECTOR, CHAT_TEXTAREA_SELECTOR } from "@core/sniffies-selectors.js";
import { render, STRINGS } from "@core/strings.js";

const BAR_CLASS = "snp-auto-chats";
const DIALOG_CLASS = "snp-auto-chat-dialog";
const DIALOG_HTML = render(RAW_DIALOG_HTML);

const makeButton = (className: string, text: string, onClick: () => void): HTMLButtonElement => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
};

const fillChatField = (bar: Element, text: string): void => {
  // Looked up on each tap: the page can swap the chat field out from under the row.
  const field = bar.nextElementSibling?.querySelector<HTMLTextAreaElement>(CHAT_TEXTAREA_SELECTOR);
  if (!field) {
    return;
  }
  field.value = text;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.focus();
};

/** Asks for a new auto chat's message and optional title. */
const openAddDialog = (onSave: (chat: AutoChat) => void): void => {
  const dialog = document.createElement("dialog");
  dialog.className = DIALOG_CLASS;
  dialog.setAttribute("aria-label", STRINGS.autoChat.add);
  dialog.innerHTML = DIALOG_HTML;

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

/** Pointer travel, in px, past which a press counts as a slide and not a click. */
const DRAG_THRESHOLD = 5;

/** Touch slides the row natively; a mouse needs this. */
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

const createBar = (): HTMLElement => {
  const bar = document.createElement("div");
  bar.className = BAR_CLASS;
  renderBar(bar);
  enableMouseDrag(bar);
  bar.addEventListener("mousedown", (event) => event.preventDefault());
  return bar;
};

/** Shows a row of saved messages above the chat field; tapping one fills the field with it. */
export const installAutoChats = (): (() => void) => {
  const style = document.createElement("style");
  style.textContent = RAW_CSS;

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

/** Shows or removes the row to match the Auto Chats setting; saved messages are kept either way. */
export const syncAutoChats = (enabled: boolean): void => {
  if (enabled && !uninstall) {
    uninstall = installAutoChats();
  } else if (!enabled && uninstall) {
    uninstall();
    uninstall = null;
  }
};
