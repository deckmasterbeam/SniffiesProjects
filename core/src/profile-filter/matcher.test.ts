import {
  botBlockRule,
  createProfileMatcher,
  type ProfileFilterRule,
} from "@core/profile-filter/matcher.js";
import type { FilterableProfile } from "@core/sniffies-api.js";
import { describe, expect, it, vi } from "vitest";

const profile = (_id: string, connectUpdateTime = "2026-01-01T00:00:00Z"): FilterableProfile => ({
  _id,
  data: { connectUpdateTime },
});

const rule = (
  hides: (p: FilterableProfile) => boolean,
  extra: Partial<ProfileFilterRule> = {},
): ProfileFilterRule => ({ name: "test", isActive: () => true, hides, ...extra });

describe("createProfileMatcher", () => {
  it("hides a profile when an active rule hides it", () => {
    const matcher = createProfileMatcher([rule((p) => p._id === "a")]);
    expect(matcher.hidesProfile(profile("a"))).toBe(true);
    expect(matcher.hidesProfile(profile("b"))).toBe(false);
  });

  it("ignores rules that are switched off", () => {
    const matcher = createProfileMatcher([rule(() => true, { isActive: () => false })]);
    expect(matcher.isActive()).toBe(false);
    expect(matcher.hidesProfile(profile("a"))).toBe(false);
  });

  it("never hides the user from themselves", () => {
    const matcher = createProfileMatcher([rule(() => true)]);
    matcher.setSelfId("me");
    expect(matcher.hidesProfile(profile("me"))).toBe(false);
    expect(matcher.hidesId("me")).toBe(false);
    expect(matcher.hidesProfile(profile("other"))).toBe(true);
  });

  it("skips map-only rules for chat profiles", () => {
    const matcher = createProfileMatcher([rule(() => true, { mapOnly: true })]);
    expect(matcher.hidesProfile(profile("a"))).toBe(true);
    expect(matcher.chat.hidesProfile(profile("a"))).toBe(false);
  });

  it("reports whether an active rule keeps profiles on the map", () => {
    const keeps = rule(() => false, { keepsOnMap: true });
    expect(createProfileMatcher([keeps]).keepsOnMap()).toBe(true);
    expect(createProfileMatcher([{ ...keeps, isActive: () => false }]).keepsOnMap()).toBe(false);
    expect(createProfileMatcher([rule(() => false)]).keepsOnMap()).toBe(false);
  });

  describe("hidesId", () => {
    it("judges an id by the full profile seen earlier", () => {
      const matcher = createProfileMatcher([rule((p) => p.data?.connectUpdateTime === "old")]);
      matcher.hidesProfile(profile("a", "old"));
      expect(matcher.hidesId("a")).toBe(true);
    });

    it("judges an id it has never seen as an id-only profile", () => {
      const seenProfiles: FilterableProfile[] = [];
      const matcher = createProfileMatcher([
        rule((p) => {
          seenProfiles.push(p);
          return false;
        }),
      ]);
      matcher.hidesId("stranger");
      expect(seenProfiles).toEqual([{ _id: "stranger" }]);
    });

    it("does not remember a profile that has no data", () => {
      const matcher = createProfileMatcher([rule((p) => p.data !== undefined)]);
      matcher.hidesProfile({ _id: "a" });
      expect(matcher.hidesId("a")).toBe(false);
    });
  });

  describe("noteUpdate", () => {
    it("refreshes the connect time of a profile it already knows", () => {
      const cutoff = "2026-06-01T00:00:00Z";
      const matcher = createProfileMatcher([
        rule((p) => (p.data?.connectUpdateTime ?? "") < cutoff),
      ]);
      matcher.hidesProfile(profile("a", "2026-01-01T00:00:00Z"));
      expect(matcher.hidesId("a")).toBe(true);
      matcher.noteUpdate({ _id: "a", data: { connectUpdateTime: "2026-07-01T00:00:00Z" } });
      expect(matcher.hidesId("a")).toBe(false);
    });

    it("ignores an update for a profile it has not seen", () => {
      const matcher = createProfileMatcher([rule(() => false)]);
      expect(() =>
        matcher.noteUpdate({ _id: "x", data: { connectUpdateTime: "2026-07-01T00:00:00Z" } }),
      ).not.toThrow();
    });
  });

  describe("flush", () => {
    it("lists the ids each rule hid, once, then forgets them", () => {
      const matcher = createProfileMatcher([rule((p) => p._id !== "keep", { name: "r1" })]);
      matcher.hidesProfile(profile("a"));
      matcher.hidesProfile(profile("a"));
      matcher.hidesProfile(profile("b"));
      matcher.hidesProfile(profile("keep"));
      expect(matcher.flush()).toEqual([{ rule: "r1", ids: ["a", "b"] }]);
      expect(matcher.flush()).toEqual([]);
    });

    it("tells each rule what it hid", () => {
      const onFiltered = vi.fn();
      const matcher = createProfileMatcher([rule(() => true, { onFiltered })]);
      matcher.hidesProfile(profile("a"));
      matcher.flush();
      expect(onFiltered).toHaveBeenCalledWith(["a"]);
    });
  });

  it("credits a profile to the first rule that hides it", () => {
    const matcher = createProfileMatcher([
      rule(() => true, { name: "first" }),
      rule(() => true, { name: "second" }),
    ]);
    matcher.hidesProfile(profile("a"));
    expect(matcher.flush()).toEqual([{ rule: "first", ids: ["a"] }]);
  });
});

describe("botBlockRule", () => {
  it("is active only when enabled with at least one blocked id", () => {
    let state = { enabled: true, blockedIds: new Set<string>() };
    const bot = botBlockRule(() => state);
    expect(bot.isActive()).toBe(false);
    state = { enabled: true, blockedIds: new Set(["bot"]) };
    expect(bot.isActive()).toBe(true);
    state = { enabled: false, blockedIds: new Set(["bot"]) };
    expect(bot.isActive()).toBe(false);
  });

  it("hides only the blocked ids", () => {
    const bot = botBlockRule(() => ({ enabled: true, blockedIds: new Set(["bot"]) }));
    expect(bot.hides({ _id: "bot" })).toBe(true);
    expect(bot.hides({ _id: "human" })).toBe(false);
  });
});
