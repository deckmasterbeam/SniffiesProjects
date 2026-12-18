import { type ProfileFilterRule } from "@core/profile-filter/matcher.js";
import { preferredUnits } from "@core/profile-filter/units.js";
import {
  CM_PER_INCH,
  HEIGHT_LIMITS,
  LB_PER_KG,
  WEIGHT_LIMITS,
  type FilterableProfile,
} from "@core/sniffies-api.js";
import { STRINGS } from "@core/strings.js";

export interface RangeFilter {
  enabled: boolean;
  min: number | null;
  max: number | null;
  /** Also show profiles that don't list the value at all. */
  includeUnspecified: boolean;
}

/**
 * @returns A range filter that is off, with no bounds
 */
export const defaultRangeFilter = (): RangeFilter => ({
  enabled: false,
  min: null,
  max: null,
  includeUnspecified: false,
});

/**
 * Reads a saved range filter, dropping anything that isn't valid.
 *
 * @param value The saved value, of unknown shape
 * @returns A valid range filter
 */
export const parseRangeFilter = (value: unknown): RangeFilter => {
  const raw = (value ?? {}) as Partial<Record<keyof RangeFilter, unknown>>;
  const bound = (v: unknown): number | null => (typeof v === "number" && isFinite(v) ? v : null);
  return {
    enabled: raw.enabled === true,
    min: bound(raw.min),
    max: bound(raw.max),
    includeUnspecified: raw.includeUnspecified === true,
  };
};

/**
 * Summarises what a range filter currently filters for, so a change can be told from the value at page load.
 *
 * @param filter The range filter
 * @returns An empty string while it filters nothing, else a string that differs for each setting
 */
export const rangeKey = (filter: RangeFilter): string =>
  filter.enabled && (filter.min !== null || filter.max !== null)
    ? `${filter.min ?? ""}-${filter.max ?? ""}${filter.includeUnspecified ? "+unspecified" : ""}`
    : "";

/**
 * A rule that hides profiles outside a range.
 *
 * @param name The rule's name, used in logs
 * @param getFilter Reads the current filter
 * @param read Reads the value being filtered from a profile
 * @returns The rule
 */
export const rangeRule = (
  name: string,
  getFilter: () => RangeFilter,
  read: (profile: FilterableProfile) => number | null | undefined,
): ProfileFilterRule => ({
  name,
  mapOnly: true,
  isActive: () => rangeKey(getFilter()) !== "",
  hides: (profile) => {
    if (!profile.data) {
      return false;
    }
    const value = read(profile);
    const { min, max, includeUnspecified } = getFilter();
    if (typeof value !== "number") {
      return !includeUnspecified;
    }
    return (min !== null && value < min) || (max !== null && value > max);
  },
});

export interface RangeChoices {
  choices: { value: number; label: string }[];
}

/** Both unit systems' choices (values always in cm / kg); the account's units pick one. */
export interface RangeOptions {
  imperial: RangeChoices;
  metric: RangeChoices;
}

/**
 * @param options Both unit systems' choices
 * @returns The choices in the account's preferred units
 */
export const unitChoices = (options: RangeOptions): RangeChoices["choices"] =>
  options[preferredUnits()].choices;

const steps = (limits: { min: number; max: number }, step: number): number[] => {
  const result: number[] = [];
  for (let n = limits.min; n <= limits.max; n += step) {
    result.push(n);
  }
  return result;
};

export const HEIGHT_OPTIONS: RangeOptions = {
  imperial: {
    choices: steps(HEIGHT_LIMITS.inches, 1).map((inches) => ({
      value: Math.round(inches * CM_PER_INCH),
      label: STRINGS.range.feetAndInches(Math.floor(inches / 12), inches % 12),
    })),
  },
  metric: {
    choices: steps(HEIGHT_LIMITS.cm, 1).map((cm) => ({ value: cm, label: STRINGS.range.cm(cm) })),
  },
};

export const WEIGHT_OPTIONS: RangeOptions = {
  imperial: {
    choices: steps(WEIGHT_LIMITS.lb, 5).map((lb) => ({
      value: Math.round(lb / LB_PER_KG),
      label: STRINGS.range.lb(lb),
    })),
  },
  metric: {
    choices: steps(WEIGHT_LIMITS.kg, 5).map((kg) => ({ value: kg, label: STRINGS.range.kg(kg) })),
  },
};

type RangeChoice = RangeChoices["choices"][number];

/**
 * @param choices The values to pick from
 * @param value The value to match
 * @returns The choice closest to `value`
 */
export const nearestChoice = (choices: RangeChoice[], value: number): RangeChoice =>
  choices.reduce((a, b) => (Math.abs(b.value - value) < Math.abs(a.value - value) ? b : a));

/**
 * Describes a range, like "5'6" to 6'0"".
 *
 * @param filter The range's bounds
 * @param options The choices whose labels to use
 * @returns The description, or null if neither bound is set
 */
export const rangeLabel = (
  filter: Pick<RangeFilter, "min" | "max">,
  options: RangeOptions,
): string | null => {
  const choices = unitChoices(options);
  const label = (value: number): string => nearestChoice(choices, value).label;
  if (filter.min !== null && filter.max !== null) {
    return STRINGS.range.between(label(filter.min), label(filter.max));
  }
  if (filter.min !== null) {
    return STRINGS.range.orMore(label(filter.min));
  }
  return filter.max !== null ? STRINGS.range.upTo(label(filter.max)) : null;
};
