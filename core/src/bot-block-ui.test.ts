import { BOT_BLOCK_HTML, wireBotBlockForm } from "@core/bot-block-ui.js";
import { qs } from "@core/dom.js";
import { IDS } from "@core/ids.js";
import { STRINGS } from "@core/strings.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

// ── Helpers ───────────────────────────────────────────────────────────────────

const change = (el: HTMLElement) => el.dispatchEvent(new Event("change", { bubbles: true }));

// ── Setup ─────────────────────────────────────────────────────────────────────

let container: HTMLElement;

beforeEach(() => {
  container = document.createElement("div");
  container.innerHTML = BOT_BLOCK_HTML;
  document.body.appendChild(container);
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("wireBotBlockForm", () => {
  describe("initial values", () => {
    it("reflects the enabled flag", () => {
      wireBotBlockForm(container, {
        userEnabledReporting: true,
        initialCount: 0,
        initialOpen: false,
        onToggle: () => {},
        onToggleEnabled: vi.fn(),
      });
      expect(qs<HTMLInputElement>(container, `#${IDS.botBlockEnabled}`).checked).toBe(true);
    });

    it("shows the blocked count when positive", () => {
      wireBotBlockForm(container, {
        userEnabledReporting: true,
        initialCount: 3,
        initialOpen: false,
        onToggle: () => {},
        onToggleEnabled: vi.fn(),
      });
      expect(qs(container, `#${IDS.botBlockCount}`).textContent).toBe(STRINGS.botBlock.count(3));
    });

    it("uses singular phrasing for a count of 1", () => {
      wireBotBlockForm(container, {
        userEnabledReporting: true,
        initialCount: 1,
        initialOpen: false,
        onToggle: () => {},
        onToggleEnabled: vi.fn(),
      });
      expect(qs(container, `#${IDS.botBlockCount}`).textContent).toBe(STRINGS.botBlock.count(1));
    });

    it("leaves the count empty when zero", () => {
      wireBotBlockForm(container, {
        userEnabledReporting: true,
        initialCount: 0,
        initialOpen: false,
        onToggle: () => {},
        onToggleEnabled: vi.fn(),
      });
      expect(qs(container, `#${IDS.botBlockCount}`).textContent).toBe("");
    });
  });

  describe("enable toggle", () => {
    it("fires onToggleEnabled with the new checked state", () => {
      const onToggleEnabled = vi.fn();
      wireBotBlockForm(container, {
        userEnabledReporting: true,
        initialCount: 0,
        initialOpen: false,
        onToggle: () => {},
        onToggleEnabled,
      });
      const checkbox = qs<HTMLInputElement>(container, `#${IDS.botBlockEnabled}`);
      checkbox.checked = false;
      change(checkbox);
      expect(onToggleEnabled).toHaveBeenCalledWith(false);
    });
  });

  describe("collapsible", () => {
    it("sets details.open from initialOpen", () => {
      wireBotBlockForm(container, {
        userEnabledReporting: true,
        initialCount: 0,
        initialOpen: true,
        onToggle: () => {},
        onToggleEnabled: vi.fn(),
      });
      expect(container.querySelector<HTMLDetailsElement>(`#${IDS.botBlockDetails}`)!.open).toBe(
        true,
      );
    });

    it("fires onToggle when the section is toggled", () => {
      const onToggle = vi.fn();
      wireBotBlockForm(container, {
        userEnabledReporting: true,
        initialCount: 0,
        initialOpen: false,
        onToggle,
        onToggleEnabled: vi.fn(),
      });
      const details = container.querySelector<HTMLDetailsElement>(`#${IDS.botBlockDetails}`)!;
      details.dispatchEvent(new Event("toggle"));
      expect(onToggle).toHaveBeenCalledWith(details.open);
    });
  });
});
