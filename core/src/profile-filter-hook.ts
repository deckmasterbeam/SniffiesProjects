import { createLogger, type Logger } from "@core/log.js";
import {
  createProfileMatcher,
  type ProfileChecks,
  type ProfileFilterRule,
  type ProfileMatcher,
} from "@core/profile-filter.js";
import {
  ADVANCED_SEARCH_PATH,
  AUTHENTICATE_CURRENT_PATH,
  CHAT_DATA_PATH,
  MESSAGES_PATH,
  POST_AUTH_PATH,
  SOFT_RELOAD_PATH,
  WS_HOST,
  WS_USER_ID_PARAM,
  isSniffiesApiHost,
  type AdvancedSearchPayload,
  type ChatDataPayload,
  type Conversation,
  type FilterableProfile,
  type MessagesPayload,
  type NearbyVisitorsPayload,
  type NewConversationFrame,
  type NewMsgFrame,
} from "@core/sniffies-api.js";

type FilterKind =
  | "post-authentication"
  | "soft-reload"
  | "search"
  | "chat-data"
  | "messages"
  | "authenticate-current";

const shapeLog = createLogger("profile-filter");
const reportedShapes = new Set<string>();

/** Warns, once per page load, that a payload lacks something the filters read. */
const expectShape = (ok: boolean, what: string): void => {
  if (!ok && !reportedShapes.has(what)) {
    reportedShapes.add(what);
    shapeLog.warn(`${what}; Sniffies may have changed its API`);
  }
};

const filterProfiles = (
  items: FilterableProfile[] | undefined,
  checks: ProfileChecks,
): FilterableProfile[] | undefined => items?.filter((item) => !checks.hidesProfile(item));

/** Removes hidden accounts from the map init */
export const filterPostAuthenticationPayload = (
  payload: NearbyVisitorsPayload,
  matcher: ProfileMatcher,
): NearbyVisitorsPayload => {
  expectShape(
    Array.isArray(payload.nearbyVisitors?.visitors),
    "map init has no nearbyVisitors.visitors list",
  );
  expectShape(Array.isArray(payload.partialVisitorData), "map init has no partialVisitorData list");
  if (payload.nearbyVisitors?.visitors) {
    payload.nearbyVisitors.visitors = filterProfiles(payload.nearbyVisitors.visitors, matcher);
  }
  // The profile cards behind the chat list, not map markers.
  if (payload.partialVisitorData) {
    payload.partialVisitorData = filterProfiles(payload.partialVisitorData, matcher.chat);
  }
  return payload;
};

/** Removes hidden accounts from the filter menu's Apply results. */
export const filterSearchPayload = (
  payload: AdvancedSearchPayload,
  matcher: ProfileMatcher,
): AdvancedSearchPayload => {
  expectShape(
    Array.isArray(payload.result?.nearbyUsers),
    "search result has no result.nearbyUsers list",
  );
  if (payload.result?.nearbyUsers) {
    payload.result.nearbyUsers = filterProfiles(payload.result.nearbyUsers, matcher);
  }
  return payload;
};

/** The farthest two points on Earth can be apart, so every profile counts as inside the radius. */
const ANTIPODE_MILES = 12500;

export const raiseRadiusInPayload = (payload: NearbyVisitorsPayload): NearbyVisitorsPayload => {
  const nearby = payload.nearbyVisitors;
  expectShape(
    typeof nearby?.emitRadiusInMiles === "number",
    "map payload has no nearbyVisitors.emitRadiusInMiles",
  );
  if (nearby && typeof nearby.emitRadiusInMiles === "number") {
    nearby.emitRadiusInMiles = Math.max(nearby.emitRadiusInMiles, ANTIPODE_MILES);
  }
  return payload;
};

/** Removes hidden accounts from the chat init payload's conversation lists. */
export const filterChatDataPayload = (
  payload: ChatDataPayload,
  { chat }: ProfileMatcher,
): ChatDataPayload => {
  expectShape(
    Array.isArray(payload.conversationData?.conversations) &&
      Array.isArray(payload.conversationData?.userIds),
    "chat init has no conversationData.conversations / userIds list",
  );
  expectShape(
    Array.isArray(payload.partialVisitorData),
    "chat init has no partialVisitorData list",
  );
  if (payload.partialVisitorData) {
    payload.partialVisitorData = filterProfiles(payload.partialVisitorData, chat);
  }
  const isHiddenConversation = (c: Conversation): boolean => {
    let hidden = false;
    for (const id of [c.participants, c.author1, c.author2]) {
      if (id && chat.hidesId(id)) {
        hidden = true;
      }
    }
    return hidden;
  };

  if (payload.conversationData?.conversations) {
    payload.conversationData.conversations = payload.conversationData.conversations.filter(
      (c) => !isHiddenConversation(c),
    );
  }
  if (payload.conversationData?.userIds) {
    payload.conversationData.userIds = payload.conversationData.userIds.filter(
      (id) => !chat.hidesId(id),
    );
  }
  return payload;
};

/** Removes a hidden account's messages (and profile card) from an opened chat thread. */
export const filterMessagesPayload = (
  payload: MessagesPayload,
  { chat }: ProfileMatcher,
): MessagesPayload => {
  expectShape(Array.isArray(payload.messages), "chat thread has no messages list");
  expectShape(Array.isArray(payload.partialUsers), "chat thread has no partialUsers list");
  if (payload.partialUsers) {
    payload.partialUsers = filterProfiles(payload.partialUsers, chat);
  }
  if (payload.messages) {
    payload.messages = payload.messages.filter((m) => !(m.author && chat.hidesId(m.author)));
  }
  return payload;
};

const applyFilter = (kind: FilterKind, payload: unknown, matcher: ProfileMatcher): unknown => {
  switch (kind) {
    case "post-authentication":
    case "soft-reload":
      return filterPostAuthenticationPayload(payload as NearbyVisitorsPayload, matcher);
    case "search":
      return filterSearchPayload(payload as AdvancedSearchPayload, matcher);
    case "chat-data":
      return filterChatDataPayload(payload as ChatDataPayload, matcher);
    case "messages":
      return filterMessagesPayload(payload as MessagesPayload, matcher);
    case "authenticate-current":
      return payload;
  }
};

interface WsFrameInfo {
  eventName: string;
  /** The account the frame is about: a profile when the frame carries one, else a bare id. */
  subject: FilterableProfile | string | null;
  /** The partial profile a `userUpdated` frame carries. */
  update?: FilterableProfile;
  /** A chat event rather than someone's presence on the map. */
  chat?: boolean;
}

const asProfile = (value: unknown): FilterableProfile | null =>
  typeof (value as { _id?: unknown } | undefined)?._id === "string"
    ? (value as FilterableProfile)
    : null;

/** Pulls the event name + subject account (if any) out of a raw WS frame. */
const parseWsFrame = (raw: string): WsFrameInfo | null => {
  let obj: { eventName?: unknown; data?: unknown };
  try {
    obj = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof obj.eventName !== "string") {
    return null;
  }
  if (obj.eventName === "userJoined") {
    const joined = asProfile(obj.data);
    expectShape(joined !== null, "userJoined frame has no profile with an _id");
    return { eventName: obj.eventName, subject: joined };
  }
  if (obj.eventName === "userUpdated") {
    // Carries only the changed fields, so it's judged by id against the last full profile.
    const update = asProfile(obj.data);
    expectShape(update !== null, "userUpdated frame has no profile with an _id");
    return { eventName: obj.eventName, subject: update?._id ?? null, update: update ?? undefined };
  }
  if (
    obj.eventName === "userAwake" ||
    obj.eventName === "userDisconnected" ||
    obj.eventName === "userRemoved"
  ) {
    expectShape(typeof obj.data === "string", `${obj.eventName} frame has no string id`);
    return { eventName: obj.eventName, subject: typeof obj.data === "string" ? obj.data : null };
  }
  if (obj.eventName === "newMsg") {
    const author = (obj.data as NewMsgFrame["data"] | undefined)?.message?.author;
    return {
      eventName: obj.eventName,
      subject: typeof author === "string" ? author : null,
      chat: true,
    };
  }
  if (obj.eventName === "newConversation") {
    const partialUser = (obj.data as NewConversationFrame["data"] | undefined)?.partialUser;
    return { eventName: obj.eventName, subject: asProfile(partialUser), chat: true };
  }
  return { eventName: obj.eventName, subject: null };
};

const hidesFrame = (frame: WsFrameInfo | null, matcher: ProfileMatcher): boolean => {
  if (
    (frame?.eventName === "userDisconnected" || frame?.eventName === "userRemoved") &&
    matcher.keepsOnMap()
  ) {
    return true;
  }
  if (!frame?.subject) {
    return false;
  }
  if (frame.update) {
    matcher.noteUpdate(frame.update);
  }
  const checks = frame.chat ? matcher.chat : matcher;
  return typeof frame.subject === "string"
    ? checks.hidesId(frame.subject)
    : checks.hidesProfile(frame.subject);
};

/** Decides whether a single live WebSocket frame carries a hidden account. */
export const shouldFilterWebSocketFrame = (raw: string, matcher: ProfileMatcher): boolean =>
  matcher.isActive() && hidesFrame(parseWsFrame(raw), matcher);

// ── XHR ────────────────────────────────────────────────────────────────────

type PatchedXHRPrototype = typeof XMLHttpRequest.prototype & {
  __sniffiesBotBlockPatched?: boolean;
};
type XhrWithFilterKind = XMLHttpRequest & {
  __sniffiesFilterKind?: FilterKind | null;
  __sniffiesSynchronous?: boolean;
  /** Identifies the send being held back; cleared if the page cancels or reuses the request. */
  __sniffiesHeldSend?: object | null;
};

/**
 * Works out which Sniffies response, if any, a request's URL is for.
 *
 * @param url The request URL
 * @returns The kind of response to filter, or null for any other request
 */
const classifyXhrUrl = (url: string): FilterKind | null => {
  try {
    const parsed = new URL(url, typeof location !== "undefined" ? location.href : undefined);
    if (!isSniffiesApiHost(parsed.host)) {
      return null;
    }
    if (parsed.pathname === POST_AUTH_PATH) {
      return "post-authentication";
    }
    if (parsed.pathname === SOFT_RELOAD_PATH) {
      return "soft-reload";
    }
    if (parsed.pathname === ADVANCED_SEARCH_PATH) {
      return "search";
    }
    if (parsed.pathname === AUTHENTICATE_CURRENT_PATH) {
      return "authenticate-current";
    }
    if (parsed.pathname === CHAT_DATA_PATH) {
      return "chat-data";
    }
    if (parsed.pathname === MESSAGES_PATH) {
      return "messages";
    }
    return null;
  } catch {
    return null;
  }
};

/**
 * Patches XMLHttpRequest so the responses Sniffies reads are filtered, and the requests that load the
 * map are rewritten, before the page sees them.
 *
 * @param matcher Decides which profiles are hidden
 * @param log Where to log what was filtered
 * @param raiseRadius Whether to widen the radius in map responses
 * @param rewriteBody Rewrites the body of a map request before it is sent
 * @param rewriteSaved Rewrites the saved filters in the account response
 * @param settingsReady While pending, requests this hook changes are held back until it resolves
 * @returns Whether the patch was installed, which is false if it already was
 */
const installXhrFilter = (
  matcher: ProfileMatcher,
  log: Logger,
  raiseRadius: () => boolean,
  rewriteBody?: (body: string) => string,
  rewriteSaved?: (payload: unknown) => unknown,
  settingsReady?: Promise<void>,
): boolean => {
  let holding = settingsReady !== undefined;
  void settingsReady?.then(() => {
    holding = false;
  });
  const proto = XMLHttpRequest.prototype as PatchedXHRPrototype;
  if (proto.__sniffiesBotBlockPatched) {
    log("XHR filter not installed (already patched)");
    return false;
  }

  const nativeOpen = proto.open;
  const nativeSend = proto.send;
  const nativeAbort = proto.abort;
  const responseTextDescriptor = Object.getOwnPropertyDescriptor(proto, "responseText");
  const responseDescriptor = Object.getOwnPropertyDescriptor(proto, "response");
  if (!responseTextDescriptor?.get || !responseDescriptor?.get) {
    log.warn("XHR filter not installed (responseText/response are not accessor properties)");
    return false;
  }

  proto.open = function (
    this: XhrWithFilterKind,
    method: string,
    url: string | URL,
    ...rest: unknown[]
  ) {
    this.__sniffiesFilterKind = classifyXhrUrl(url.toString());
    this.__sniffiesSynchronous = rest[0] === false;
    this.__sniffiesHeldSend = null;
    return (nativeOpen as (...a: unknown[]) => unknown).apply(this, [method, url, ...rest]);
  } as typeof proto.open;

  const transmit = function (this: XhrWithFilterKind, ...args: unknown[]): unknown {
    const kind = this.__sniffiesFilterKind;
    if (kind === "post-authentication" || kind === "soft-reload" || kind === "search") {
      if (rewriteBody && typeof args[0] === "string") {
        args[0] = rewriteBody(args[0]);
      }
    }
    if (kind) {
      const responseType = this.responseType || "";
      if (responseType === "" || responseType === "text" || responseType === "json") {
        let cached: { text: string; json: unknown } | null = null;
        const compute = (): { text: string; json: unknown } => {
          if (cached) {
            return cached;
          }
          const shouldFilter = kind !== "authenticate-current" && matcher.isActive();
          const shouldRestate = kind === "authenticate-current" && rewriteSaved !== undefined;
          const shouldRaise =
            raiseRadius() && (kind === "post-authentication" || kind === "soft-reload");
          const shouldRewrite = shouldFilter || shouldRaise || shouldRestate;
          log(`${kind} response read`, {
            filtering: shouldFilter,
            ms: Math.round(performance.now()),
          });
          let json: unknown;
          let text = "";
          if (responseType === "json") {
            json = responseDescriptor.get!.call(this);
          } else {
            text = responseTextDescriptor.get!.call(this) as string;
            if (shouldRewrite) {
              try {
                json = JSON.parse(text);
              } catch {
                cached = { text, json: undefined };
                return cached;
              }
            }
          }
          if (shouldRewrite) {
            if (shouldFilter) {
              json = applyFilter(kind, json, matcher);
              for (const { rule, ids } of matcher.flush()) {
                log.warn(`${rule} filtered account(s) from ${kind} response:`, ids);
              }
            }
            if (shouldRaise) {
              json = raiseRadiusInPayload(json as NearbyVisitorsPayload);
            }
            if (shouldRestate) {
              json = rewriteSaved!(json);
            }
            if (responseType !== "json") {
              text = JSON.stringify(json);
            }
          }
          cached = { text, json };
          return cached;
        };
        if (responseType !== "json") {
          Object.defineProperty(this, "responseText", {
            configurable: true,
            get: () => compute().text,
          });
        }
        Object.defineProperty(this, "response", {
          configurable: true,
          get: () => (responseType === "json" ? compute().json : compute().text),
        });
      } else {
        log.warn(`unsupported responseType "${responseType}" for ${kind}, not filtering`);
      }
    }
    return (nativeSend as (...a: unknown[]) => unknown).apply(this, args);
  };

  proto.send = function (this: XhrWithFilterKind, ...args: unknown[]) {
    if (!holding || !this.__sniffiesFilterKind || this.__sniffiesSynchronous) {
      return transmit.apply(this, args);
    }
    const held = {};
    this.__sniffiesHeldSend = held;
    void settingsReady!.then(() => {
      if (this.__sniffiesHeldSend === held) {
        transmit.apply(this, args);
      }
    });
    return undefined;
  } as typeof proto.send;

  // A request cancelled while held fires no abort event. Synthesize one here if a caller needs it.
  proto.abort = function (this: XhrWithFilterKind) {
    this.__sniffiesHeldSend = null;
    return nativeAbort.call(this);
  };

  proto.__sniffiesBotBlockPatched = true;
  log("XHR filter installed");
  return true;
};

// ── WebSocket ────────────────────────────────────────────────────────────────

type PatchedWebSocketCtor = typeof WebSocket & { __sniffiesBotBlockPatched?: boolean };

const isWsTargetHost = (url: string | URL): boolean => {
  try {
    const parsed = new URL(url, typeof location !== "undefined" ? location.href : undefined);
    return parsed.host === WS_HOST;
  } catch {
    return false;
  }
};

const patchSocketInstance = (
  socket: WebSocket,
  matcher: ProfileMatcher,
  nativeOnMessageDescriptor: PropertyDescriptor | undefined,
  log: Logger,
): void => {
  const shouldSuppress = (event: Event): boolean => {
    if (!(event instanceof MessageEvent) || typeof event.data !== "string") {
      return false;
    }
    if (!matcher.isActive()) {
      return false;
    }
    const frame = parseWsFrame(event.data);
    if (!hidesFrame(frame, matcher)) {
      return false;
    }
    for (const { rule, ids } of matcher.flush()) {
      log.warn(`${rule} filtered account from WS ${frame!.eventName} frame:`, ...ids);
    }
    return true;
  };

  const nativeAddEventListener = socket.addEventListener.bind(socket) as (
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) => void;
  const nativeRemoveEventListener = socket.removeEventListener.bind(socket) as (
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) => void;
  const wrappedListeners = new WeakMap<EventListenerOrEventListenerObject, EventListener>();

  const wrap = (listener: EventListenerOrEventListenerObject): EventListener => {
    const existing = wrappedListeners.get(listener);
    if (existing) {
      return existing;
    }
    const handle = typeof listener === "function" ? listener : listener.handleEvent.bind(listener);
    const wrapped: EventListener = (event) => {
      if (shouldSuppress(event)) {
        return;
      }
      handle(event);
    };
    wrappedListeners.set(listener, wrapped);
    return wrapped;
  };

  socket.addEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) => {
    if (type !== "message" || !listener) {
      return nativeAddEventListener(type, listener, options);
    }
    return nativeAddEventListener(type, wrap(listener), options);
  }) as typeof socket.addEventListener;

  socket.removeEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) => {
    if (type !== "message" || !listener) {
      return nativeRemoveEventListener(type, listener, options);
    }
    return nativeRemoveEventListener(type, wrappedListeners.get(listener) ?? listener, options);
  }) as typeof socket.removeEventListener;

  if (nativeOnMessageDescriptor?.get && nativeOnMessageDescriptor.set) {
    let currentHandler: ((this: WebSocket, ev: MessageEvent) => unknown) | null = null;
    Object.defineProperty(socket, "onmessage", {
      configurable: true,
      enumerable: true,
      get: () => currentHandler,
      set: (handler: ((this: WebSocket, ev: MessageEvent) => unknown) | null) => {
        currentHandler = handler;
        if (typeof handler !== "function") {
          nativeOnMessageDescriptor.set!.call(socket, handler);
          return;
        }
        nativeOnMessageDescriptor.set!.call(
          socket,
          function (this: WebSocket, event: MessageEvent) {
            if (shouldSuppress(event)) {
              return;
            }
            handler.call(this, event);
          },
        );
      },
    });
  }
};

/**
 * Patches WebSocket so live frames about hidden accounts never reach the page.
 *
 * @param matcher Decides which profiles are hidden
 * @param log Where to log what was filtered
 * @returns Whether the patch was installed, which is false if it already was
 */
const installWebSocketFilter = (matcher: ProfileMatcher, log: Logger): boolean => {
  const NativeWebSocket = (typeof WebSocket !== "undefined" ? WebSocket : undefined) as
    | PatchedWebSocketCtor
    | undefined;
  if (!NativeWebSocket || NativeWebSocket.__sniffiesBotBlockPatched) {
    log("WebSocket filter not installed (no WebSocket or already patched)");
    return false;
  }

  const nativeOnMessageDescriptor = Object.getOwnPropertyDescriptor(
    NativeWebSocket.prototype,
    "onmessage",
  );

  const PatchedWebSocket = function (
    this: WebSocket,
    url: string | URL,
    protocols?: string | string[],
  ): WebSocket {
    const socket =
      protocols === undefined ? new NativeWebSocket(url) : new NativeWebSocket(url, protocols);
    if (isWsTargetHost(url)) {
      // Sniffies connects with ?userId=<own id> — never hide the user from themselves.
      matcher.setSelfId(new URL(url, location.href).searchParams.get(WS_USER_ID_PARAM) ?? "");
      patchSocketInstance(socket, matcher, nativeOnMessageDescriptor, log);
    }
    return socket;
  } as unknown as PatchedWebSocketCtor;

  PatchedWebSocket.prototype = NativeWebSocket.prototype;
  // Inherit CONNECTING / OPEN / CLOSING / CLOSED from the real constructor.
  Object.setPrototypeOf(PatchedWebSocket, NativeWebSocket);
  PatchedWebSocket.__sniffiesBotBlockPatched = true;

  window.WebSocket = PatchedWebSocket;
  log("WebSocket filter installed");
  return true;
};

export interface ProfileFilterHookResult {
  xhrInstalled: boolean;
  wsInstalled: boolean;
}

/**
 * Installs the filters on Sniffies network traffic: its XHR responses and its live WebSocket.
 *
 * @param rules The filter rules, in priority order
 * @param raiseRadius Whether to widen the radius in map responses
 * @param rewriteBody Rewrites the body of a map request before it is sent
 * @param rewriteSaved Rewrites the saved filters in the account response
 * @param settingsReady While pending, requests this hook changes are held back until it resolves
 * @returns Which of the two patches were installed
 */
export const installProfileFilterHook = (
  rules: readonly ProfileFilterRule[],
  raiseRadius: () => boolean = () => false,
  rewriteBody?: (body: string) => string,
  rewriteSaved?: (payload: unknown) => unknown,
  /** Requests this hook changes are held until this resolves, for settings that load late. */
  settingsReady?: Promise<void>,
): ProfileFilterHookResult => {
  const log = createLogger("profile-filter");
  const matcher = createProfileMatcher(rules);
  return {
    xhrInstalled: installXhrFilter(
      matcher,
      log,
      raiseRadius,
      rewriteBody,
      rewriteSaved,
      settingsReady,
    ),
    wsInstalled: installWebSocketFilter(matcher, log),
  };
};
