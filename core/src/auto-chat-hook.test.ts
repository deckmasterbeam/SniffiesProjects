import { installAutoChats, syncAutoChats } from "@core/auto-chat-hook.js";
import { getAutoChats, setAutoChats } from "@core/local-storage.js";
import { afterEach, describe, expect, it, vi } from "vitest";

const CHAT = `
  <div id="chat-input-panel">
    <div data-testid="chatInputComposer">
      <textarea data-testid="inputV2TextArea">draft</textarea>
    </div>
  </div>`;

let uninstall: (() => void) | null = null;

const openChat = async (): Promise<HTMLElement> => {
  uninstall = installAutoChats();
  document.body.innerHTML = CHAT;
  await Promise.resolve(); // let the MutationObserver run
  return document.querySelector<HTMLElement>(".snp-auto-chats")!;
};

const click = (selector: string): void => document.querySelector<HTMLElement>(selector)!.click();

const addAutoChat = (message: string, title = ""): void => {
  click(".snp-auto-chat-add");
  const dialog = document.querySelector("dialog")!;
  dialog.querySelector<HTMLInputElement>('[name="message"]')!.value = message;
  dialog.querySelector<HTMLInputElement>('[name="title"]')!.value = title;
  // jsdom submits a method="dialog" form without closing the dialog.
  dialog.querySelector("form")!.addEventListener("submit", (event) => {
    if (!event.defaultPrevented) {
      dialog.close();
    }
  });
  click(".snp-auto-chat-save");
};

// jsdom has no showModal/close.
HTMLDialogElement.prototype.showModal = function (): void {
  this.open = true;
};
HTMLDialogElement.prototype.close = function (): void {
  this.open = false;
  this.dispatchEvent(new Event("close"));
};

afterEach(() => {
  uninstall?.();
  localStorage.clear();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("installAutoChats", () => {
  it("mounts one row above the chat field", async () => {
    const bar = await openChat();
    document.body.append(document.createElement("div"));
    await Promise.resolve();

    expect(document.querySelectorAll(".snp-auto-chats")).toHaveLength(1);
    expect(bar.nextElementSibling!.getAttribute("data-testid")).toBe("chatInputComposer");
  });

  it("moves its row back when the page puts something above the chat field", async () => {
    const bar = await openChat();
    const composer = bar.nextElementSibling!;
    composer.before(document.createElement("div"));
    await Promise.resolve();

    expect(document.querySelectorAll(".snp-auto-chats")).toHaveLength(1);
    expect(bar.nextElementSibling).toBe(composer);
  });

  it("gives each of two chat fields in one container its own row", async () => {
    const bar = await openChat();
    bar.parentElement!.append(bar.nextElementSibling!.cloneNode(true));
    await Promise.resolve();

    expect(document.querySelectorAll(".snp-auto-chats")).toHaveLength(2);
  });

  it("fills the new chat field after the page swaps it out", async () => {
    setAutoChats([{ message: "hey" }]);
    const bar = await openChat();
    const next = bar.nextElementSibling!.cloneNode(true) as Element;
    bar.nextElementSibling!.replaceWith(next);
    await Promise.resolve();

    click(".snp-auto-chat-fill");

    expect(next.querySelector("textarea")!.value).toBe("hey");
  });

  it("leaves focus in the chat field when the row is pressed", async () => {
    const bar = await openChat();
    const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    bar.querySelector(".snp-auto-chat-add")!.dispatchEvent(press);

    expect(press.defaultPrevented).toBe(true);
  });

  it("saves a new auto chat from +, ignoring blanks, cancels and repeats", async () => {
    const bar = await openChat();
    addAutoChat("  hey  ");
    addAutoChat("hey");
    addAutoChat("   "); // blank, so the dialog stays open
    click(".snp-auto-chat-cancel");

    expect(getAutoChats()).toEqual([{ message: "hey" }]);
    expect(bar.querySelectorAll(".snp-auto-chat")).toHaveLength(1);
    expect(document.querySelector("dialog")).toBeNull();
  });

  it("shows the title on the chip but fills in the message", async () => {
    await openChat();
    addAutoChat("what's up?", " Greet ");

    expect(document.querySelector(".snp-auto-chat-fill")!.textContent).toBe("Greet");
    click(".snp-auto-chat-fill");
    expect(document.querySelector("textarea")!.value).toBe("what's up?");
  });

  it("fills the chat field and tells the page it changed", async () => {
    setAutoChats([{ message: "what's up?" }]);
    await openChat();
    const field = document.querySelector("textarea")!;
    const onInput = vi.fn();
    document.body.addEventListener("input", onInput, { once: true });

    click(".snp-auto-chat-fill");

    expect(field.value).toBe("what's up?");
    expect(onInput).toHaveBeenCalledOnce();
  });

  it("slides on a mouse drag without also tapping the chip", async () => {
    setAutoChats([{ message: "hey" }]);
    const bar = await openChat();
    bar.setPointerCapture = vi.fn(); // jsdom lacks it
    const fill = bar.querySelector<HTMLElement>(".snp-auto-chat-fill")!;
    const pointer = (type: string, clientX: number): void => {
      // jsdom has no PointerEvent either.
      const event = new MouseEvent(type, { bubbles: true, buttons: 1, clientX });
      fill.dispatchEvent(Object.assign(event, { pointerType: "mouse" }));
    };
    const field = document.querySelector("textarea")!;

    pointer("pointerdown", 100);
    pointer("pointermove", 40);
    fill.click();
    expect(bar.scrollLeft).toBe(60);
    expect(field.value).toBe("draft");

    pointer("pointerdown", 100);
    pointer("pointermove", 98); // a shaky click, not a slide
    fill.click();
    expect(field.value).toBe("hey");
  });

  it("takes the row away when switched off and brings it back when switched on", async () => {
    setAutoChats([{ message: "hey" }]);
    document.body.innerHTML = CHAT;
    syncAutoChats(true);
    syncAutoChats(true);
    expect(document.querySelectorAll(".snp-auto-chats")).toHaveLength(1);

    syncAutoChats(false);
    document.body.append(document.createElement("div"));
    await Promise.resolve();
    expect(document.querySelector(".snp-auto-chats")).toBeNull();

    syncAutoChats(true);
    expect(document.querySelectorAll(".snp-auto-chat")).toHaveLength(1);
    syncAutoChats(false);
  });

  it("removes an auto chat only once confirmed", async () => {
    setAutoChats([{ message: "a" }, { message: "b" }]);
    await openChat();
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false);
    click(".snp-auto-chat-remove");
    expect(getAutoChats()).toEqual([{ message: "a" }, { message: "b" }]);

    confirm.mockReturnValueOnce(true);
    click(".snp-auto-chat-remove");
    expect(getAutoChats()).toEqual([{ message: "b" }]);
  });
});
