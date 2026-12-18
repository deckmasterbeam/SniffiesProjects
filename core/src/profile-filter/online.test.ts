import {
  clockText,
  DEFAULT_ONLINE_FILTER,
  ONLINE_MINUTES,
  onlineKey,
  onlineRule,
  parseOnlineFilter,
  type OnlineFilter,
} from "@core/profile-filter/online.js";
import type { FilterableProfile } from "@core/sniffies-api.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const NOW = new Date("2026-03-10T15:00:00").getTime();
const MINUTE = 60_000;

const connectedAt = (offsetMinutes: number | null): FilterableProfile => ({
  _id: "a",
  data: {
    connectUpdateTime:
      offsetMinutes === null ? undefined : new Date(NOW - offsetMinutes * MINUTE).toISOString(),
  },
});

describe("parseOnlineFilter", () => {
  it("falls back to off for junk", () => {
    for (const junk of [undefined, null, "x", {}]) {
      expect(parseOnlineFilter(junk)).toEqual(DEFAULT_ONLINE_FILTER);
    }
  });

  it("only accepts the offered minutes", () => {
    expect(parseOnlineFilter({ enabled: true, minutes: 45 })).toEqual({
      enabled: true,
      minutes: 45,
    });
    expect(parseOnlineFilter({ enabled: true, minutes: 50 })).toEqual({
      enabled: false,
      minutes: null,
    });
  });

  it("is never on without minutes", () => {
    expect(parseOnlineFilter({ enabled: true }).enabled).toBe(false);
  });

  it("keeps a numeric cutoff only alongside valid minutes", () => {
    expect(parseOnlineFilter({ enabled: true, minutes: 15, cutoff: 123 }).cutoff).toBe(123);
    expect(parseOnlineFilter({ enabled: true, minutes: 15, cutoff: "x" }).cutoff).toBeUndefined();
    expect(parseOnlineFilter({ enabled: true, minutes: 5, cutoff: 123 }).cutoff).toBeUndefined();
  });

  it("offers a sensible list of choices", () => {
    expect(ONLINE_MINUTES).toEqual([...ONLINE_MINUTES].sort((a, b) => a - b));
  });
});

describe("onlineKey", () => {
  it("is empty when off", () => {
    expect(onlineKey({ enabled: false, minutes: 15 })).toBe("");
    expect(onlineKey({ enabled: true, minutes: null })).toBe("");
  });

  it("tells a rolling window from a fixed cutoff", () => {
    expect(onlineKey({ enabled: true, minutes: 15 })).toBe("15");
    expect(onlineKey({ enabled: true, minutes: 15, cutoff: 99 })).toBe("static99");
  });
});

describe("clockText", () => {
  it("shows only the time for today", () => {
    expect(clockText(NOW - 30 * MINUTE, NOW)).toMatch(/^\d{1,2}:\d{2}(AM|PM)?$/);
  });

  it("puts the weekday in front for another day", () => {
    expect(clockText(NOW - 3 * 24 * 60 * MINUTE, NOW)).toMatch(/^\S+ \d{1,2}:\d{2}(AM|PM)?$/);
  });
});

describe("onlineRule", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  const ruleFor = (filter: OnlineFilter) => onlineRule(() => filter);

  it("is active only when on", () => {
    expect(ruleFor(DEFAULT_ONLINE_FILTER).isActive()).toBe(false);
    expect(ruleFor({ enabled: true, minutes: 30 }).isActive()).toBe(true);
  });

  it("hides anyone last online before the window", () => {
    const rule = ruleFor({ enabled: true, minutes: 30 });
    expect(rule.hides(connectedAt(10))).toBe(false);
    expect(rule.hides(connectedAt(31))).toBe(true);
  });

  it("measures the window from when the page loaded, not from each check", () => {
    const rule = ruleFor({ enabled: true, minutes: 30 });
    vi.setSystemTime(NOW + 60 * MINUTE);
    expect(rule.hides(connectedAt(10))).toBe(false);
  });

  it("uses a fixed cutoff when one is set", () => {
    const rule = ruleFor({ enabled: true, minutes: 30, cutoff: NOW - 120 * MINUTE });
    expect(rule.hides(connectedAt(100))).toBe(false);
    expect(rule.hides(connectedAt(130))).toBe(true);
  });

  it("hides a profile with no connect time", () => {
    expect(ruleFor({ enabled: true, minutes: 30 }).hides(connectedAt(null))).toBe(true);
  });

  it("keeps profiles that have no data yet, and keeps hidden ones on the map", () => {
    const rule = ruleFor({ enabled: true, minutes: 30 });
    expect(rule.hides({ _id: "a" })).toBe(false);
    expect(rule.keepsOnMap).toBe(true);
    expect(rule.mapOnly).toBe(true);
  });
});
