import { findSeenMessageId, installReadReceipt } from "@core/read-receipt-hook.js";
import { describe, expect, it } from "vitest";

const ME = "me";
const THEM = "them";
// Newest first, as the API returns them.
const messages = [
  { _id: "6aeeecd7", author: ME },
  { _id: "6aeeea2e", author: THEM },
  { _id: "6aeee9ef", author: ME },
];

describe("findSeenMessageId", () => {
  it("returns my newest message at or before their last-read id", () => {
    expect(findSeenMessageId({ messages, lastReadMessageIds: { [THEM]: "6aeeecd7" } })).toBe(
      "6aeeecd7",
    );
    expect(findSeenMessageId({ messages, lastReadMessageIds: { [THEM]: "6aeeea2e" } })).toBe(
      "6aeee9ef",
    );
  });

  it("returns null when nothing of mine has been read, or there is no read state", () => {
    expect(findSeenMessageId({ messages, lastReadMessageIds: { [THEM]: "6aeee000" } })).toBeNull();
    expect(findSeenMessageId({ messages })).toBeNull();
  });
});

describe("installReadReceipt", () => {
  it("hides Sniffies upgrade prompt only while enabled", async () => {
    let enabled = true;
    installReadReceipt(() => enabled);
    document.body.innerHTML = `<div class="chat-message-container read-receipt-warn"></div>`;
    await Promise.resolve(); // let the MutationObserver run
    const prompt = document.querySelector<HTMLElement>(".read-receipt-warn")!;
    expect(prompt.style.visibility).toBe("hidden");

    enabled = false;
    document.body.append(document.createElement("div"));
    await Promise.resolve();
    expect(prompt.style.visibility).toBe("");
    // The hook has no uninstall; detach the body it watches so teardown doesn't wake it.
    document.body.replaceWith(document.createElement("body"));
  });
});
