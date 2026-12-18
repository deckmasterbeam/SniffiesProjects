import { type ProfileFilterRule } from "@core/profile-filter/matcher.js";
import { type FilterableProfile } from "@core/sniffies-api.js";

export const GENDERS = ["man", "woman", "nonbinary", "undefined"] as const;
export type Gender = (typeof GENDERS)[number];

export interface GenderFilter {
  enabled: boolean;
  genders: Gender[];
}

export const DEFAULT_GENDER_FILTER: GenderFilter = { enabled: false, genders: [...GENDERS] };

/**
 * Reads a saved gender filter, dropping anything that isn't valid.
 *
 * @param value The saved value, of unknown shape
 * @returns A valid gender filter. An empty or missing pick means everyone
 */
export const parseGenderFilter = (value: unknown): GenderFilter => {
  const raw = (value ?? {}) as { enabled?: unknown; genders?: unknown };
  const { genders } = raw;
  const picked = Array.isArray(genders) ? GENDERS.filter((g) => genders.includes(g)) : [];
  return { enabled: raw.enabled === true, genders: picked.length > 0 ? picked : [...GENDERS] };
};

/**
 * @param filter The gender filter
 * @returns The genders that show, which is all when the filter is off
 */
export const allowedGenders = (filter: GenderFilter): readonly Gender[] =>
  filter.enabled ? filter.genders : GENDERS;

/**
 * @param profile sniffies profile
 * @returns The profile's gender, "undefined" if it lists none, or null if only its id is known
 */
export const profileGender = (profile: FilterableProfile): Gender | null => {
  if (!profile.data) {
    return null;
  }
  const raw = profile.data.profile?.extended?.sexuality?.gender;
  return GENDERS.find((gender) => gender === raw) ?? "undefined";
};

/**
 * A rule that hides genders that are not picked.
 *
 * @param getFilter Reads the current filter
 * @returns The rule
 */
export const genderRule = (getFilter: () => GenderFilter): ProfileFilterRule => ({
  name: "gender",
  mapOnly: true,
  isActive: () => {
    const { enabled, genders } = getFilter();
    return enabled && genders.length > 0 && genders.length < GENDERS.length;
  },
  hides: (profile) => {
    const gender = profileGender(profile);
    return gender !== null && !getFilter().genders.includes(gender);
  },
});
