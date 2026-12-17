import { SNIFFIES_SELECTORS, type SniffiesSelectorName } from "../core/src/sniffies-selectors.js";

interface SelectorMeta {
  description: string;
  source: string;
}

const SELECTOR_METADATA: Record<SniffiesSelectorName, SelectorMeta> = {
  MARKER_CONTAINER_SELECTOR: {
    description:
      "Marker container carrying data-within-radius, used by the profile-border redirect",
    source: "core/src/profile-border-hook.ts",
  },
  MARKER_AVATAR_SELECTOR: {
    description: "Map marker avatar image. Click target that resolves a profile's user id",
    source: "core/src/report-button-hook.ts",
  },
  APP_SCREEN_SELECTOR: {
    description: "Profile panel root, hosts the name label and pin button",
    source: "core/src/report-button-hook.ts, client/src/content/sniffies-profile-id.ts",
  },
  NAME_LABEL_SELECTOR: {
    description: "Cruiser name label inside the open profile panel",
    source: "core/src/report-button-hook.ts, client/src/content/sniffies-profile-id.ts",
  },
  PIN_BUTTON_SELECTOR: {
    description: "Pin-user button. Its appearance signals a (re)rendered profile panel",
    source: "core/src/report-button-hook.ts",
  },
  PROFILE_OPTIONS_MENU_SELECTOR: {
    description: "Profile three-dot options menu. The report button mounts inside it",
    source: "core/src/report-button-hook.ts",
  },
  PROFILE_HEADLINE_SELECTOR: {
    description: "The profile's headline text. Sent along with a bot report",
    source: "core/src/report-button-hook.ts",
  },
  ICON_HOLDER_RIGHT_BOTTOM_SELECTOR: {
    description:
      "Map's own travel-mode/hide-me/find-me icon row. This is the FAB's preferred mount target",
    source: "core/src/mount-fab.ts",
  },
  TRAVEL_HERE_BUTTON_SELECTOR: {
    description: "Confirm button in Sniffies' own Travel Mode UI",
    source: "core/src/city-search-hook.ts",
  },
  CITIES_INPUT_SELECTOR: {
    description: "Travel Mode's city search box. Anchors the pending-capture status message",
    source: "core/src/city-search-status-hook.ts",
  },
  PROFILE_TYPE_FILTER_LABEL_SELECTOR: {
    description: "Profile Type row in the Cruisers filter menu. Our filter rows mount after it",
    source: "core/src/filter-menu/gender-row.ts",
  },
  CONNECTED_NOW_FILTER_LABEL_SELECTOR: {
    description:
      "Cruising Now row in the Cruisers filter menu. Our Last Online row mounts after it",
    source: "core/src/filter-menu/online-row.ts",
  },
  ENDOWMENT_FILTER_LABEL_SELECTOR: {
    description:
      "Endowment line under Cruiser Stats in the filter menu. Our Height and Weight lines mount after it",
    source: "core/src/filter-menu/range-row.ts",
  },
  HIDE_PHOTO_BUTTON_SELECTOR: {
    description:
      "Sniffies' own Hide Photo tooltip button on a sent chat photo. The hide-photo hook takes over its click",
    source: "core/src/hide-photo-click-hook.ts",
  },
  PHOTO_MESSAGE_SELECTOR: {
    description:
      "A chat photo message; its inner element's id is message-<message _id>, which the hide-photo hook reads",
    source: "core/src/hide-photo-click-hook.ts",
  },
  HIDE_ALL_PHOTOS_BUTTON_SELECTOR: {
    description:
      "Hide All My Photos in the profile options menu (only in the DOM while the menu is open). The hide-photo hook takes over its click",
    source: "core/src/hide-photo-click-hook.ts",
  },
  UNHIDE_ALL_PHOTOS_BUTTON_SELECTOR: {
    description:
      "Unhide All My Photos in the profile options menu (only in the DOM while the menu is open). The hide-photo hook takes over its click",
    source: "core/src/hide-photo-click-hook.ts",
  },
  CHAT_MESSAGE_CONTAINER_SELECTOR: {
    description: "One chat message row. The read-receipt hook appends the Seen marker to it",
    source: "core/src/read-receipt-hook.ts",
  },
  READ_MARKER_SELECTOR: {
    description:
      "Sniffies' own Seen marker in a message row (paid accounts). The read-receipt hook skips drawing its own when present",
    source: "core/src/read-receipt-hook.ts",
  },
  READ_RECEIPT_PROMPT_SELECTOR: {
    description:
      "Sniffies upgrade-to-see-read-receipts row in a chat (free accounts). The read-receipt hook hides it",
    source: "core/src/read-receipt-hook.ts",
  },
  OWN_MARKER_SELECTOR: {
    description: "The account's own map marker. Its element id is the user id the bookmarklet logs",
    source: "core/src/own-id-dom.ts",
  },
  CHAT_COMPOSER_SELECTOR: {
    description: "The chat input row. Our auto chat row mounts just above it",
    source: "core/src/auto-chat-hook.ts",
  },
  CHAT_TEXTAREA_SELECTOR: {
    description: "The message textarea in the chat input row. Tapping an auto chat fills it",
    source: "core/src/auto-chat-hook.ts",
  },
};

export interface SelectorContractEntry {
  description: string;
  selector: string;
  source: string;
}

export const SELECTOR_CONTRACT: SelectorContractEntry[] = (
  Object.keys(SNIFFIES_SELECTORS) as SniffiesSelectorName[]
).map((name) => ({
  selector: SNIFFIES_SELECTORS[name],
  ...SELECTOR_METADATA[name],
}));
