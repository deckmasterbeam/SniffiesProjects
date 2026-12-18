import {
  allowedGenders,
  genderRule,
  GENDERS,
  parseGenderFilter,
  profileGender,
  type GenderFilter,
} from "@core/profile-filter/gender.js";
import type { FilterableProfile } from "@core/sniffies-api.js";
import { describe, expect, it } from "vitest";

const withGender = (gender?: string): FilterableProfile =>
  ({ _id: "a", data: { profile: { extended: { sexuality: { gender } } } } }) as FilterableProfile;

describe("parseGenderFilter", () => {
  it("falls back to everyone, off, for junk", () => {
    for (const junk of [undefined, null, "x", 3, {}]) {
      expect(parseGenderFilter(junk)).toEqual({ enabled: false, genders: [...GENDERS] });
    }
  });

  it("keeps known genders in canonical order and drops unknown ones", () => {
    expect(parseGenderFilter({ enabled: true, genders: ["woman", "alien", "man"] })).toEqual({
      enabled: true,
      genders: ["man", "woman"],
    });
  });

  it("treats an empty pick as everyone", () => {
    expect(parseGenderFilter({ enabled: true, genders: [] }).genders).toEqual([...GENDERS]);
  });

  it("only turns on for a literal true", () => {
    expect(parseGenderFilter({ enabled: "true" }).enabled).toBe(false);
  });
});

describe("allowedGenders", () => {
  it("allows everyone while off, and the picks while on", () => {
    expect(allowedGenders({ enabled: false, genders: ["man"] })).toEqual(GENDERS);
    expect(allowedGenders({ enabled: true, genders: ["man"] })).toEqual(["man"]);
  });
});

describe("profileGender", () => {
  it("is null when only the id is known", () => {
    expect(profileGender({ _id: "a" })).toBeNull();
  });

  it("reads a listed gender", () => {
    expect(profileGender(withGender("woman"))).toBe("woman");
  });

  it("calls a missing or unrecognised gender undefined", () => {
    expect(profileGender(withGender())).toBe("undefined");
    expect(profileGender(withGender("alien"))).toBe("undefined");
    expect(profileGender({ _id: "a", data: {} })).toBe("undefined");
  });
});

describe("genderRule", () => {
  const ruleFor = (filter: GenderFilter) => genderRule(() => filter);

  it("is active only when on and some gender is excluded", () => {
    expect(ruleFor({ enabled: false, genders: ["man"] }).isActive()).toBe(false);
    expect(ruleFor({ enabled: true, genders: [...GENDERS] }).isActive()).toBe(false);
    expect(ruleFor({ enabled: true, genders: ["man"] }).isActive()).toBe(true);
  });

  it("hides genders that are not picked", () => {
    const rule = ruleFor({ enabled: true, genders: ["man"] });
    expect(rule.hides(withGender("woman"))).toBe(true);
    expect(rule.hides(withGender("man"))).toBe(false);
    expect(rule.hides(withGender())).toBe(true);
  });

  it("keeps profiles with no data yet", () => {
    expect(ruleFor({ enabled: true, genders: ["man"] }).hides({ _id: "a" })).toBe(false);
  });

  it("only applies to the map", () => {
    expect(ruleFor({ enabled: true, genders: ["man"] }).mapOnly).toBe(true);
  });
});
