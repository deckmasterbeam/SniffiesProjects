import type { SniffiesBodyType, SniffiesPosition, SniffiesSexuality } from "@core/sniffies-api.js";

export const STRINGS = {
  updateBanner: {
    message:
      'This extension is out of date. go to <a href="https://www.joshbarnett.dev/projects/sniffies-project/install/" target="_blank" rel="noopener noreferrer">https://www.joshbarnett.dev/projects/sniffies-project/install/</a> to update.',
    dismiss: "Dismiss for 24 hours",
  },
  report: {
    title: "Report profile",
    hint: "Flag this profile as a suspected bot account for manual review.",
    messageLabel: "Message (optional)",
    messagePlaceholder: "Any information that would help in reviewing this report",
    cancel: "Cancel",
    submit: "Report bot",
    submitting: "Submitting...",
    submitted: "Reported. Thank you!",
    failed: "Failed to submit report. Please try again.",
    menuButton: "Sniffies Project: Report",
    menuButtonTitle: "Report as suspected bot",
  },
  problemReport: {
    button: "Report a problem",
    title: "Report a problem",
    description: "What went wrong?",
    email: "Contact email (optional, only if you'd like a reply)",
    cancel: "Cancel",
    send: "Send",
    sending: "Sending...",
    sent: "Sent. Thank you!",
    failed: "Failed to send. Please try again.",
  },
  botBlock: {
    label: "Block Bot Accounts",
    hint: "Hide bot profiles from the map.",
    count: (n: number): string => `${n} bot${n === 1 ? "" : "s"} blocked in the last 24 hours`,
  },
  profileFilters: {
    label: "Expanded Filters",
    hint: "Add Gender, Height, and Weight filters. Enable choosing any number of options in the Sexuality, Body Type, and Position filters.",
  },
  premium: {
    label: "Premium Features",
    plusNotice: "You have Sniffies Plus, so you don't need these features.",
    hint: "Unlocks features that Sniffies normally paywalls: location spoofing, no boundary restrictions, hiding/unhiding sent photos, and read receipts.",
    location: {
      label: "Location Spoofing",
      hint: 'Use the Sniffies "Travel Mode" to select a location to travel to. In that mode, search for any location, then click "Travel here". Only searching by name is supported for the override, manually dragging the map is not supported.',
      clear: "Clear location",
      saved: (location: string): string => `Saved: ${location}`,
    },
    boundary: {
      label: "No Boundary Restrictions",
      hint: "Ignore the boundary restrictions that Sniffies normally enforces.",
      hintNoTabChoice: "Click on profiles even if they would be outside the boundary.",
      openIn: "Open in",
      currentTab: "Current tab",
      currentTabSaved: "Current tab (saved)",
      newTab: "New tab",
      newTabSaved: "New tab (saved)",
      save: "Save",
    },
    photos: {
      label: "Hide Sent Photos",
      hint: "Enables Sniffies 'Hide Photo' action on photos you've sent.",
    },
    readReceipts: {
      label: "Read Receipts",
      hint: 'Shows "Seen" under the last message you sent that the other person has read. Updates when you open or reload a chat.',
    },
  },
  citySearch: {
    note: 'Location spoofing only picks up on locations you search for. Moving the map before tapping "Travel here" won\'t be captured.',
    pending: (description: string): string =>
      `Captured "${description}". Location change pending until you click "Travel here".`,
  },
  hidePhotoMenu: {
    hideAll: "Hide All My Photos",
    unhideAll: "Unhide All My Photos",
  },
  readReceipt: {
    seen: "Seen",
  },
  autoChat: {
    label: "Auto Chats",
    hint: "When chatting with someone, you can press the + sign above the chat input to create a new Auto Chat. When you click on an auto chat, the chat input is filled with that saved message.",
    add: "Add auto chat",
    message: "Message",
    title: "Title (optional)",
    cancel: "Cancel",
    save: "Save",
    remove: (text: string): string => `Remove auto chat: ${text}`,
    removeConfirm: (text: string): string => `Remove auto chat "${text}"?`,
  },
  filterMenu: {
    gender: "Gender",
    man: "Man",
    woman: "Woman",
    nonbinary: "Nonbinary",
    notSpecified: "Not specified",
    onlineAfter: "Online After",
    rolling: "Rolling",
    static: "Static",
    height: "Height",
    weight: "Weight",
    includeUnlisted: "Include profiles with none listed",
    noneListed: "none listed",
    select: "Select",
    cut: "Cut:",
    cutLabel: "Cut",
    uncutLabel: "Uncut",
    reloadToApply: "Reload to apply",
    onlineAgo: (minutes: number): string =>
      `< ${minutes < 60 ? `${minutes} min` : `${minutes / 60} hour${minutes === 60 ? "" : "s"}`} ago`,
    cruisersOnlineAfter: (time: string): string => `Cruisers online after ${time}`,
  },
  range: {
    makeASelection: (title: string): string => `${title}: Make a Selection`,
    min: "Min",
    max: "Max",
    to: "to",
    cancel: "Cancel",
    done: "Done",
    selectAValue: "Select a value:",
    chooseSeveral: "Choose up to 99:",
    includeUnlisted: (title: string): string => ` Include profiles with no ${title} listed`,
    upTo: (value: string): string => `Up to ${value}`,
    between: (from: string, to: string): string => `${from} - ${to}`,
    orMore: (value: string): string => `${value} +`,
    /** Added to the top stop of a "from" wheel, which has no upper limit. */
    moreSuffix: " +",
    /** The wheel stop that leaves that end of a range (or a pick) open. */
    openEnded: "-",
    inches: (value: number): string => `${value}"`,
    feetAndInches: (feet: number, inches: number): string => `${feet}'${inches}"`,
    cm: (value: number): string => `${value}cm`,
    lb: (value: number): string => `${value}lb`,
    kg: (value: number): string => `${value}kg`,
  },
  /** Labels for the values of the stats Sniffies lets you pick several of, keyed by its values. */
  stats: {
    position: {
      side: "Side",
      "bottom-sub": "Submissive bottom",
      bottom: "Bottom",
      "bottom-power": "Power bottom",
      "vers-bottom": "Vers bottom",
      vers: "Vers",
      "vers-top": "Vers top",
      "top-sub": "Passive top",
      top: "Top",
      "top-dom": "Dom top (breeder)",
    } satisfies Record<SniffiesPosition, string>,
    bodyType: {
      slim: "Slim",
      athletic: "Athletic",
      muscular: "Muscular",
      average: "Average",
      stocky: "Stocky",
      chubby: "Chubby",
      large: "Large",
    } satisfies Record<SniffiesBodyType, string>,
    sexuality: {
      straight: "Straight",
      "straight-curious": "Straight-curious",
      bicurious: "Bicurious",
      bi: "Bi",
      gay: "Gay",
    } satisfies Record<SniffiesSexuality, string>,
  },
};

const lookup = (path: string): string => {
  let node: unknown = STRINGS;
  for (const key of path.split(".")) {
    node = (node as Record<string, unknown> | undefined)?.[key];
  }
  if (typeof node !== "string") {
    throw new Error(`Unknown string key: ${path}`);
  }
  return node;
};

/** Replaces each `{{path.to.key}}` in an HTML template with its entry in `STRINGS`. */
export const render = (html: string): string =>
  html.replace(/\{\{([\w.]+)\}\}/g, (_, path: string) => lookup(path));
