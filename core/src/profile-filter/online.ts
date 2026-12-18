import { type ProfileFilterRule } from "@core/profile-filter/matcher.js";
import { STRINGS } from "@core/strings.js";

export interface OnlineFilter {
  enabled: boolean;
  minutes: number | null;
  pickedAt?: number;
  cutoff?: number;
}

export const DEFAULT_ONLINE_FILTER: OnlineFilter = { enabled: false, minutes: null };

export const ONLINE_MINUTES = [15, 30, 45, 60, 90, 180, 360, 720, 1440, 2160, 2880];

/**
 * @param minutes How long ago
 * @returns The menu's text for that choice
 */
export const onlineLabel = (minutes: number): string => STRINGS.filterMenu.onlineAgo(minutes);

/**
 * Reads a saved online filter, dropping anything that isn't valid.
 *
 * @param value The saved value, of unknown shape
 * @returns A valid online filter
 */
export const parseOnlineFilter = (value: unknown): OnlineFilter => {
  const raw = (value ?? {}) as { enabled?: unknown; minutes?: unknown; cutoff?: unknown };
  const minutes = ONLINE_MINUTES.includes(raw.minutes as number) ? (raw.minutes as number) : null;
  const filter: OnlineFilter = { enabled: raw.enabled === true && minutes !== null, minutes };
  if (minutes !== null && typeof raw.cutoff === "number" && isFinite(raw.cutoff)) {
    filter.cutoff = raw.cutoff;
  }
  return filter;
};

/**
 * Summarises what the online filter currently filters for, so a change can be told from the value at page load.
 *
 * @param filter The online filter
 * @returns An empty string while it filters nothing, else a string that differs for each setting
 */
export const onlineKey = (filter: OnlineFilter): string => {
  if (!filter.enabled || filter.minutes === null) {
    return "";
  }
  return filter.cutoff === undefined ? String(filter.minutes) : `static${filter.cutoff}`;
};

/**
 * @param time The moment to show
 * @param now The current time. The weekday is left out for a time on the same day
 * @returns The time of day, like "3:45PM" or "Tue 3:45PM"
 */
export const clockText = (time: number, now: number): string => {
  const at = new Date(time);
  const clock = at
    .toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    .replace(/\s+/g, "");
  const day =
    at.toDateString() === new Date(now).toDateString()
      ? ""
      : `${at.toLocaleDateString([], { weekday: "short" })} `;
  return `${day}${clock}`;
};

/**
 * @param minutes How long ago
 * @param from The moment that is measured back from
 * @returns The menu's text for the clock time that works out to
 */
export const onlineSinceLabel = (minutes: number, from: number): string =>
  STRINGS.filterMenu.cruisersOnlineAfter(clockText(from - minutes * 60_000, from));

/**
 * A rule that hides profiles that were not online recently. The window is measured from when the page
 * loaded, unless the filter has a fixed cutoff.
 *
 * @param getFilter Reads the current filter
 * @returns The rule
 */
export const onlineRule = (getFilter: () => OnlineFilter): ProfileFilterRule => {
  const loadedAt = Date.now();
  return {
    name: "online",
    mapOnly: true,
    keepsOnMap: true,
    isActive: () => onlineKey(getFilter()) !== "",
    hides: (profile) => {
      if (!profile.data) {
        return false;
      }
      // A missing connect time is NaN, it wasn't online recently.
      return !(
        Date.parse(profile.data.connectUpdateTime ?? "") >=
        (getFilter().cutoff ?? loadedAt - getFilter().minutes! * 60_000)
      );
    },
  };
};
