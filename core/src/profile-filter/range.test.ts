import {
  defaultRangeFilter,
  HEIGHT_OPTIONS,
  nearestChoice,
  parseRangeFilter,
  rangeKey,
  rangeLabel,
  rangeRule,
  unitChoices,
  WEIGHT_OPTIONS,
  type RangeFilter,
} from "@core/profile-filter/range.js";
import { saveUnits } from "@core/profile-filter/units.js";
import type { FilterableProfile } from "@core/sniffies-api.js";
import { afterEach, describe, expect, it } from "vitest";

const filter = (over: Partial<RangeFilter> = {}): RangeFilter => ({
  ...defaultRangeFilter(),
  enabled: true,
  ...over,
});

const heighted = (heightInCm?: number | null): FilterableProfile => ({
  _id: "a",
  data: { profile: { extended: { stats: { heightInCm } } } },
});

const readHeight = (p: FilterableProfile) => p.data?.profile?.extended?.stats?.heightInCm;

describe("parseRangeFilter", () => {
  it("falls back to the default for junk", () => {
    for (const junk of [undefined, null, "x", 4]) {
      expect(parseRangeFilter(junk)).toEqual(defaultRangeFilter());
    }
  });

  it("keeps finite numbers and drops everything else", () => {
    expect(
      parseRangeFilter({ enabled: true, min: 150, max: Infinity, includeUnspecified: true }),
    ).toEqual({ enabled: true, min: 150, max: null, includeUnspecified: true });
    expect(parseRangeFilter({ min: "150", max: NaN })).toMatchObject({ min: null, max: null });
  });
});

describe("rangeKey", () => {
  it("is empty when off or when neither bound is set", () => {
    expect(rangeKey(filter({ enabled: false, min: 1 }))).toBe("");
    expect(rangeKey(filter())).toBe("");
  });

  it("changes with each bound and with including unspecified", () => {
    expect(rangeKey(filter({ min: 150 }))).toBe("150-");
    expect(rangeKey(filter({ max: 180 }))).toBe("-180");
    expect(rangeKey(filter({ min: 150, max: 180 }))).toBe("150-180");
    expect(rangeKey(filter({ min: 150, includeUnspecified: true }))).toBe("150-+unspecified");
  });
});

describe("rangeRule", () => {
  const ruleFor = (f: RangeFilter) => rangeRule("height", () => f, readHeight);

  it("is active only with a bound set", () => {
    expect(ruleFor(filter()).isActive()).toBe(false);
    expect(ruleFor(filter({ min: 150 })).isActive()).toBe(true);
  });

  it("hides values outside the range and keeps the bounds themselves", () => {
    const rule = ruleFor(filter({ min: 150, max: 180 }));
    expect(rule.hides(heighted(149))).toBe(true);
    expect(rule.hides(heighted(181))).toBe(true);
    expect(rule.hides(heighted(150))).toBe(false);
    expect(rule.hides(heighted(180))).toBe(false);
  });

  it("works with only one bound", () => {
    expect(ruleFor(filter({ min: 150 })).hides(heighted(300))).toBe(false);
    expect(ruleFor(filter({ max: 180 })).hides(heighted(100))).toBe(false);
  });

  it("hides unlisted values unless told to include them", () => {
    expect(ruleFor(filter({ min: 150 })).hides(heighted(null))).toBe(true);
    expect(ruleFor(filter({ min: 150 })).hides(heighted())).toBe(true);
    expect(ruleFor(filter({ min: 150, includeUnspecified: true })).hides(heighted(null))).toBe(
      false,
    );
  });

  it("keeps profiles that have no data yet", () => {
    expect(ruleFor(filter({ min: 150 })).hides({ _id: "a" })).toBe(false);
  });
});

describe("choices", () => {
  afterEach(() => localStorage.clear());

  it("steps through every inch and cm for height", () => {
    expect(HEIGHT_OPTIONS.imperial.choices).toHaveLength(37);
    expect(HEIGHT_OPTIONS.imperial.choices[0]).toEqual({ value: 122, label: "4'0\"" });
    expect(HEIGHT_OPTIONS.metric.choices).toHaveLength(91);
  });

  it("steps by five for weight, always storing kg", () => {
    expect(WEIGHT_OPTIONS.metric.choices.map((c) => c.value).slice(0, 3)).toEqual([40, 45, 50]);
    expect(WEIGHT_OPTIONS.imperial.choices[0]!.value).toBe(Math.round(90 / 2.20462));
  });

  it("picks the account's units", () => {
    saveUnits("metric");
    expect(unitChoices(HEIGHT_OPTIONS)).toBe(HEIGHT_OPTIONS.metric.choices);
    saveUnits("imperial");
    expect(unitChoices(HEIGHT_OPTIONS)).toBe(HEIGHT_OPTIONS.imperial.choices);
  });

  it("finds the nearest choice", () => {
    const choices = [
      { value: 150, label: "a" },
      { value: 160, label: "b" },
    ];
    expect(nearestChoice(choices, 154).label).toBe("a");
    expect(nearestChoice(choices, 156).label).toBe("b");
    expect(nearestChoice(choices, 1000).label).toBe("b");
  });
});

describe("rangeLabel", () => {
  afterEach(() => localStorage.clear());

  it("is null with no bounds", () => {
    expect(rangeLabel({ min: null, max: null }, HEIGHT_OPTIONS)).toBeNull();
  });

  it("describes a closed, a lower-only and an upper-only range", () => {
    saveUnits("metric");
    const both = rangeLabel({ min: 150, max: 180 }, HEIGHT_OPTIONS)!;
    expect(both).toContain("150");
    expect(both).toContain("180");
    expect(rangeLabel({ min: 150, max: null }, HEIGHT_OPTIONS)).toContain("150");
    expect(rangeLabel({ min: null, max: 180 }, HEIGHT_OPTIONS)).toContain("180");
    expect(rangeLabel({ min: 150, max: null }, HEIGHT_OPTIONS)).not.toContain("180");
  });
});
