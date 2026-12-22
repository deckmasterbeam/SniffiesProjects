// All the sniffies.com selectors that the project depends on
export const SNIFFIES_SELECTORS = {
  /** On the sniffies map, each user is a marker. The marker container carries the data-within-radius, which is important for the radius override. */
  MARKER_CONTAINER_SELECTOR: '[data-testid="markerUserContainer"]',
  /** On the sniffies map, each user is a marker. This is the selector for the avatar image. This avatar image is important for how we pick up the profile's user id. */
  MARKER_AVATAR_SELECTOR: '[data-testid="cv-marker-avatar-image"]',
  /** Profile panel root, hosts the name label. */
  APP_SCREEN_SELECTOR: "#app-screen",
  /** Cruiser name label inside the open profile panel. */
  NAME_LABEL_SELECTOR: '[data-testid="cruiserNameLabel"]',
  /** Profile three-dot options menu (only in the DOM while profile is open). The report button mounts inside the menu. */
  PROFILE_OPTIONS_MENU_SELECTOR: '[data-testid="profileOptionsContainer"]',
  /** The profile's headline text (inside the profile panel). Sent along with a bot report. */
  PROFILE_HEADLINE_SELECTOR: '[data-testid="profileHeadlineTableContainer"] .headline',
  /** Sniffies map travel-mode/hide-me/find-me icon row. This is the FAB's preferred mount target. */
  ICON_HOLDER_RIGHT_BOTTOM_SELECTOR: '[data-testid="iconHolderRightBottom"]',
  /** Confirm button in Sniffies Travel Mode UI. Clicking it PUTs the picked pin to the location API. */
  TRAVEL_HERE_BUTTON_SELECTOR: '[data-testid="travelHereButton"]',
  /** Travel Mode's city search box. Anchors the pending-capture status message next to it. */
  CITIES_INPUT_SELECTOR: '[data-testid="citiesInput"]',
  /** "Profile Type" row in the Cruiser filter menu (only in the DOM while open). The new filter rows mount in the filter menu after it. */
  PROFILE_TYPE_FILTER_LABEL_SELECTOR: 'label[for="IS_PROFILE_TYPE"]',
  /** "Cruising Now" row in the same menu — our Last Online row mounts after it. */
  CONNECTED_NOW_FILTER_LABEL_SELECTOR: 'label[for="CONNECTED_NOW"]',
  /** "Endowment" line under Cruiser Stats in the stats menu. Height and Weight lines mount after it. */
  ENDOWMENT_FILTER_LABEL_SELECTOR: 'label[for="stats.endowment"]',
  /** Sniffies' own "Hide Photo" tooltip button on a sent chat photo (paywalled for free users). */
  HIDE_PHOTO_BUTTON_SELECTOR: '[aria-label="Hide Photo"]',
  /** A photo message in a chat. Holds the photo container, whose id is `message-<message _id>`. */
  PHOTO_MESSAGE_SELECTOR: "chat-photo-message",
  /** "Hide All My Photos" in the profile options menu — paywalled for free users. */
  HIDE_ALL_PHOTOS_BUTTON_SELECTOR: '[data-testid="hideAllPhotosButton"]',
  /** "Unhide All My Photos" in the same menu. */
  UNHIDE_ALL_PHOTOS_BUTTON_SELECTOR: '[data-testid="unhideAllPhotosButton"]',
  /** One chat message row; Sniffies adds `.read` and a `.read-marker` child to the last seen one. */
  CHAT_MESSAGE_CONTAINER_SELECTOR: ".chat-message-container",
  /** Sniffies' own "Seen" marker inside a chat message row (paid accounts only). */
  READ_MARKER_SELECTOR: ".read-marker",
  /** Sniffies' "Have they seen it? Upgrade to find out" row in a chat (free accounts only). */
  READ_RECEIPT_PROMPT_SELECTOR: ".read-receipt-warn",
  /** The account's own marker on the map; its element id is the user id. */
  OWN_MARKER_SELECTOR: '[data-testid="cv-marker-container"][id]',
  /** The chat input row. Our saved phrases row mounts just above it. */
  CHAT_COMPOSER_SELECTOR: '[data-testid="chatInputComposer"]',
  /** The message textarea inside the chat input row. */
  CHAT_TEXTAREA_SELECTOR: '[data-testid="inputV2TextArea"]',
} as const;

export type SniffiesSelectorName = keyof typeof SNIFFIES_SELECTORS;

export const {
  MARKER_CONTAINER_SELECTOR,
  MARKER_AVATAR_SELECTOR,
  APP_SCREEN_SELECTOR,
  NAME_LABEL_SELECTOR,
  PROFILE_OPTIONS_MENU_SELECTOR,
  PROFILE_HEADLINE_SELECTOR,
  ICON_HOLDER_RIGHT_BOTTOM_SELECTOR,
  TRAVEL_HERE_BUTTON_SELECTOR,
  CITIES_INPUT_SELECTOR,
  PROFILE_TYPE_FILTER_LABEL_SELECTOR,
  CONNECTED_NOW_FILTER_LABEL_SELECTOR,
  ENDOWMENT_FILTER_LABEL_SELECTOR,
  HIDE_PHOTO_BUTTON_SELECTOR,
  PHOTO_MESSAGE_SELECTOR,
  HIDE_ALL_PHOTOS_BUTTON_SELECTOR,
  UNHIDE_ALL_PHOTOS_BUTTON_SELECTOR,
  CHAT_MESSAGE_CONTAINER_SELECTOR,
  READ_MARKER_SELECTOR,
  READ_RECEIPT_PROMPT_SELECTOR,
  OWN_MARKER_SELECTOR,
  CHAT_COMPOSER_SELECTOR,
  CHAT_TEXTAREA_SELECTOR,
} = SNIFFIES_SELECTORS;
