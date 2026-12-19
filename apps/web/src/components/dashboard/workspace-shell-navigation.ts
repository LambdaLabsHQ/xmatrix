"use client";

/** One pushed-screen state for the mobile title bar and its layout clearance. */
export function mobileBackState(view: AppView, input: {
  channel: boolean; page: boolean; composing: boolean; conversationOverPage: boolean;
}) {
  const conversationOverPage = view === "pages" && input.channel && input.conversationOverPage;
  const pageOpen = view === "pages" && input.page && !conversationOverPage;
  const composingOpen = view === "messages" && input.composing;
  const conversationOpen = (view === "messages" || conversationOverPage) && input.channel;
  return { conversationOverPage, pageOpen, composingOpen, conversationOpen,
    showBack: conversationOpen || pageOpen || composingOpen };
}

import { isAppShellPath } from "@/lib/app-shell-route";
import {
  decodePathSegment,
} from "./workspace-shell-path";
import { BROWSER_BACK_ENTRY_STATE_KEY } from "./browser-back-entry-script";
import { pointerActivationAlreadyHandled } from "./pointer-activation-guard";
import {
  recordNavHistoryPush,
  recordNavHistoryReplace,
  withNavEntryId,
} from "./workspace-nav-history";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";































import {
  channelAppPath,
  spaceAppPath,
} from "@/components/dashboard/channel-links";


























import type {
  ObservabilityEvent,
  ChannelSnapshot,
  SerializedSpace,
} from "@xmatrix/protocol";
import { APP_VIEW_SELECTION_FIELDS, appViewSelectionQuery, isAppSelectionView } from "@xmatrix/protocol";

// Semantic module extracted from workspace-app-shell (AST-safe)


export const MOBILE_CHANNEL_ACTION_LONG_PRESS_MS = 420;


export const MOBILE_CHANNEL_ACTION_MOVE_TOLERANCE_PX = 10;


// A channel tapped on the cold-start disk catalog opens as soon as the
// authenticated list resolves that id. Past this window the tap is forgotten:
// a late catalog must not yank the user into a screen they asked for minutes
// ago and already moved on from.
export const PENDING_CHANNEL_NAVIGATION_TTL_MS = 15_000;


export interface ChannelNavigationOptions {
  readonly sequence?: number;
  /** False for Flow list preview clicks so the URL stays clean without a `#doc:` hash. */
  readonly includeUrlHash?: boolean;
}

/* Cold start paints the disk catalog while the authenticated channel list is
   still in flight, and navigation only resolves ids from that authenticated
   list. Dropping the tap left those rows looking dead — press highlight, no
   navigation — so the intent is remembered here and lands the moment the real
   channel arrives. The pending id is returned so the row can stay highlighted
   while it waits. */
export function usePendingChannelNavigation(
  channels: ChannelSnapshot[],
  channelsRef: MutableRefObject<ChannelSnapshot[]>,
  navigateToChannel: (channelId: string, messageId?: string, options?: ChannelNavigationOptions) => void
): {
  requestChannelNavigation: (channelId: string, messageId?: string, options?: ChannelNavigationOptions) => void;
  pendingChannelNavigationId: string | null;
} {
  const pendingRef = useRef<{
    channelId: string;
    messageId?: string;
    options?: ChannelNavigationOptions;
    requestedAt: number;
  } | null>(null);
  const timerRef = useRef<number | null>(null);
  const navigateRef = useRef(navigateToChannel);
  const [pendingChannelNavigationId, setPendingChannelNavigationId] = useState<string | null>(null);

  navigateRef.current = navigateToChannel;

  const clearPending = useCallback(() => {
    pendingRef.current = null;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setPendingChannelNavigationId((prev) => (prev === null ? prev : null));
  }, []);

  const requestChannelNavigation = useCallback((
    channelId: string,
    messageId?: string,
    options?: ChannelNavigationOptions,
  ) => {
    if ((!messageId || options?.includeUrlHash === false) && pointerActivationAlreadyHandled(channelId)) return;
    if (channelsRef.current.some((channel) => channel.id === channelId)) {
      clearPending();
      navigateRef.current(channelId, messageId, options);
      return;
    }
    pendingRef.current = { channelId, messageId, options, requestedAt: Date.now() };
    setPendingChannelNavigationId(channelId);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(clearPending, PENDING_CHANNEL_NAVIGATION_TTL_MS);
  }, [channelsRef, clearPending]);

  useEffect(() => {
    const pending = pendingRef.current;
    if (!pending) return;
    if (Date.now() - pending.requestedAt > PENDING_CHANNEL_NAVIGATION_TTL_MS) {
      clearPending();
      return;
    }
    if (!channels.some((channel) => channel.id === pending.channelId)) return;
    clearPending();
    navigateRef.current(pending.channelId, pending.messageId, pending.options);
  }, [channels, clearPending]);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  return { requestChannelNavigation, pendingChannelNavigationId };
}


export type AppView =
  | "pages"
  | "messages"
  | "local"
  | "machines"
  | "status"
  | "agents"
  | "apps"
  | "import"
  | "activity"
  | "team"
  /** A member's profile, viewer's own or a colleague's. Replaces the popovers. */
  | "profile"
  | "settings"
  | "admin"
  | "more";



// The mobile dock's tabs, in its order: each one's own screen is named by the
// dock, so its top bar carries only the Space.
/** Destinations that show their own list beside the chosen item, in the conversation list's place. */
export const SPLIT_TOOL_VIEWS: readonly AppView[] = ["status", "settings", "admin", "machines", "local", "apps", "agents", "team"];

export const DOCK_TAB_VIEWS: readonly AppView[] = ["messages", "pages", "status", "more"];

/** The addresses of the one Agents destination: its overview, an agent, a machine, this machine. */
export const FLEET_VIEWS: readonly AppView[] = ["status", "agents", "machines", "local"];

export function isFleetView(view: AppView): boolean {
  return FLEET_VIEWS.includes(view);
}

/** The dock tab a view belongs to: Agents holds all of its addresses, More everything without a tab. */
export function dockTabOf(view: AppView): AppView {
  return view === "pages" || view === "messages" ? view : isFleetView(view) ? "status" : "more";
}

// Views that live behind the mobile "More" dock tab: the hub screen itself plus
// every root view without a dedicated dock tab. The dock highlights "More" for
// all of them, and the mobile topbar shows a back-to-More chevron on children.
export const MORE_TAB_VIEWS: readonly AppView[] = [
  "more",
  "activity",
  "apps",
  "import",
  "team",
  "profile",
  "settings",
  "admin",
];



export const viewLabels: Record<AppView, string> = {
  pages: "Memory",
  messages: "Flow",
  local: "This Machine",
  machines: "Machines",
  status: "Agents",
  agents: "Agents",
  apps: "App",
  import: "Import",
  activity: "Activity",
  team: "Team",
  profile: "Profile",
  settings: "Settings",
  admin: "Platform admin",
  more: "More",
};



/**
 * Route segments that were renamed. A link someone already shared has to keep
 * landing on the replacement rather than falling through as an unknown path.
 *
 * `direct` was a dedicated Direct-messages destination; those conversations
 * now live in the Channels sidebar, so old `/direct` URLs open Channels.
 * `roles` was the Agents screen's segment while Agents could be given Roles.
 * Roles are retired, but published iOS builds still send
 * `roles` for their Agents tab and bookmarks still carry it, so it opens
 * Agents. Remove it once no supported native build sends `roles`.
 * `automation` was the Schedules list. Scheduled work is a program on a page,
 * so its old links (`/automation?schedule=…`) open Pages.
 */
export const LEGACY_VIEW_SEGMENTS: Record<string, AppView> = {
  direct: "messages",
  flow: "messages",
  memory: "pages",
  roles: "agents",
  automation: "pages",
};

/** The view a route segment names, following a rename. `null` when it names none. */
export function viewForRouteSegment(value: string | null): AppView | null {
  if (!value) return null;
  const renamed = LEGACY_VIEW_SEGMENTS[value];
  if (renamed) return renamed;
  return isAppView(value) ? value : null;
}

export function isAppView(value: string | null): value is AppView {
  return (
    value === "pages" ||
    value === "messages" ||
    value === "local" ||
    value === "machines" ||
    value === "status" ||
    value === "agents" ||
    value === "apps" ||
    value === "import" ||
    value === "activity" ||
    value === "team" ||
    value === "profile" ||
    value === "settings" ||
    value === "admin" ||
    value === "more"
  );
}



export type AppRouteInfo = {
  spaceKey: string | null;
  channelKey: string | null;
  legacyChannelId: string | null;
  /** The conversation open beside a page (`/pages?page=…&conversation=…`). */
  conversationKey: string | null;
  view: AppView;
};



export function appRouteInfo(location: string): AppRouteInfo {
  const url = parseAppLocation(location);
  const segments = url.pathname.split("/").filter(Boolean).map(decodePathSegment);
  const legacyChannelId = url.searchParams.get("channel")?.trim() || null;
  const queryView = url.searchParams.get("view");
  const fallbackView = viewForRouteSegment(queryView) || "messages";

  if (segments[0] !== "app") {
    return { spaceKey: null, channelKey: null, legacyChannelId, conversationKey: null, view: fallbackView };
  }

  const topLevelView = segments.length === 2 ? viewForRouteSegment(segments[1]) : null;
  const spaceKey = topLevelView ? null : (segments[1] || null);
  const appChildSegment = segments[2] || null;
  const channelKey = appChildSegment === "channels" || appChildSegment === "c"
    ? segments[3] || null
    : null;

  const segmentView = viewForRouteSegment(appChildSegment);
  let view: AppView = fallbackView;
  if (channelKey || legacyChannelId) {
    view = "messages";
  } else if (topLevelView) {
    view = topLevelView;
  } else if (segmentView) {
    view = segmentView;
  } else if (segments.length === 2) {
    view = "messages";
  }
  // A conversation opens beside the page it is about (pages-live-document.md §4.4).
  const conversationKey = view === "pages" ? pagesViewSelection(location).conversationId : null;

  return { spaceKey, channelKey, legacyChannelId, conversationKey, view };
}

/** Whether a view shows the selected conversation: its own view, or docked beside a page. */
export function conversationViewOpen(view: AppView): boolean {
  return view === "messages" || view === "pages";
}

/** The Pages view's address: the open page and the conversation open beside it. */
export function pagesViewPath(spacePath: string, pageId: string | null, conversationId: string | null): string {
  const query = new URLSearchParams();
  if (pageId) query.set("page", pageId);
  if (pageId && conversationId) query.set("conversation", conversationId);
  const search = query.toString();
  return search ? `${spacePath}?${search}` : spacePath;
}

/** A destination keeps only the domain selection it owns during Space URL normalization. */
export function viewSelectionPath(viewPath: string, location: string): string {
  const view = appRouteInfo(viewPath).view;
  if (!isAppSelectionView(view)) return viewPath;
  const selected = parseAppLocation(location).searchParams.get(APP_VIEW_SELECTION_FIELDS[view])?.trim();
  return selected ? `${viewPath}?${appViewSelectionQuery(view, selected)}` : viewPath;
}

/** Preserve the explicit request to focus this harness's profile as the Space URL hydrates. */
export function agentsProfileEditPath(viewPath: string, location: string): string {
  const query = parseAppLocation(location).searchParams;
  const agent = query.get(APP_VIEW_SELECTION_FIELDS.agents)?.trim();
  return agent && query.get("edit") === "profile"
    ? `${viewPath}?${appViewSelectionQuery("agents", agent, { edit: "profile" })}` : viewSelectionPath(viewPath, location);
}

/**
 * Settings/admin filters and Apps' single-use provider returns survive Space
 * URL hydration until their owning view consumes them. Retired item addresses
 * are discarded, never interpreted as another destination's selection.
 */
export function adminViewPath(viewPath: string, location: string): string {
  const url = parseAppLocation(location);
  url.searchParams.delete("item");
  const query = url.searchParams.toString();
  return `${viewPath}${query ? `?${query}` : ""}${url.hash}`;
}

/** What a Pages view address names; the reverse of `pagesViewPath`. */
export function pagesViewSelection(location: string): { pageId: string | null; conversationId: string | null } {
  const query = parseAppLocation(location).searchParams;
  return {
    pageId: query.get("page"),
    conversationId: query.get("conversation")?.trim() || null,
  };
}



export function appViewPath(
  channel: ChannelSnapshot | null,
  view: AppView,
  routeSpaceId: string | null,
  spaces: SerializedSpace[]
): string {
  const spacePath = view === "messages" && channel
    ? spaceAppPath(channel.spaceId, spaces)
    : routeSpaceId
      ? spaceAppPath(routeSpaceId, spaces)
      : channel
        ? spaceAppPath(channel.spaceId, spaces)
        : "/app";

  if (view === "messages") {
    if (channel) return channelAppPath(channel, spaces);
    return routeSpaceId ? `${spacePath}/channels` : spacePath;
  }
  return `${spacePath}/${encodeURIComponent(view)}`;
}



export const MOBILE_CHANNEL_DETAILS_HASH = "#channel-details";

export function isMobileChannelDetailsLocation(hash = typeof window === "undefined" ? "" : window.location.hash): boolean {
  return hash === MOBILE_CHANNEL_DETAILS_HASH;
}


/* Every write to the current entry keeps that mark: it says where the entry
   sits, not what it shows. */
function entryState(state: Record<string, unknown> | null): Record<string, unknown> | null {
  const current: unknown = window.history.state;
  const marked = Boolean(current && typeof current === "object" &&
    (current as Record<string, unknown>)[BROWSER_BACK_ENTRY_STATE_KEY]);
  return marked ? { ...state, [BROWSER_BACK_ENTRY_STATE_KEY]: true } : state;
}

/**
 * A phone screen goes Back to its parent screen, never to the entry before
 * it, so on a phone moving between screens rewrites the one entry instead of
 * stacking another. Elsewhere it is an ordinary browser step tracked in the
 * workspace viewing stack.
 */
const nativeHistoryPushState =
  typeof History !== "undefined" ? History.prototype.pushState : undefined;
const nativeHistoryReplaceState =
  typeof History !== "undefined" ? History.prototype.replaceState : undefined;

function pathnameOnly(path: string): string {
  const q = path.indexOf("?");
  const h = path.indexOf("#");
  const end = q >= 0 && h >= 0 ? Math.min(q, h) : q >= 0 ? q : h >= 0 ? h : path.length;
  return path.slice(0, end) || "/";
}

function writeHistoryEntry(mode: "push" | "replace", data: unknown, path: string): void {
  // The phone Back entry tracks the latest URL in its History wrappers.
  // Calling the prototype directly would restore the list when closing details.
  const stayInAppShell = !window.__xmatrixBackEntryActive
    && isAppShellPath(window.location.pathname) && isAppShellPath(pathnameOnly(path));
  if (mode === "push") {
    if (stayInAppShell && nativeHistoryPushState) {
      nativeHistoryPushState.call(window.history, data, "", path);
      return;
    }
    window.history.pushState(data, "", path);
    return;
  }
  if (stayInAppShell && nativeHistoryReplaceState) {
    nativeHistoryReplaceState.call(window.history, data, "", path);
    return;
  }
  window.history.replaceState(data, "", path);
}

export function pushBrowserPath(path: string, state?: Record<string, unknown>) {
  if (currentLoginReturnPath() === path) return;
  if (!path.includes("#") && currentBrowserLocation() === path) return;
  const isPhone = window.matchMedia("(max-width: 767px)").matches;
  const navId = isPhone ? recordNavHistoryReplace(path) : recordNavHistoryPush(path);
  const baseData = state ? { ...window.history.state, ...state } : null;
  const data = withNavEntryId(baseData, navId);
  if (isPhone) writeHistoryEntry("replace", entryState(data), path);
  else writeHistoryEntry("push", data, path);
}

export function replaceBrowserPath(path: string, options?: { readonly preserveMeta?: boolean }) {
  if (currentLoginReturnPath() === path) return;
  const navId = recordNavHistoryReplace(path, options);
  writeHistoryEntry("replace", entryState(withNavEntryId(null, navId)), path);
}



export function clearBrowserHash() {
  if (typeof window === "undefined" || !window.location.hash) return;
  const path = currentBrowserLocation();
  const navId = recordNavHistoryReplace(path);
  window.history.replaceState(entryState(withNavEntryId(null, navId)), "", path);
}



export { appLinkDocumentAddressFromHash, appLinkMessageIdFromHash } from "./channel-links";



export function currentBrowserLocation(fallbackPath = "/app"): string {
  if (typeof window === "undefined") return fallbackPath;
  return `${window.location.pathname}${window.location.search}`;
}



export function currentLoginReturnPath(fallbackPath = "/app"): string {
  if (typeof window === "undefined") return fallbackPath;
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}



export function parseAppLocation(location: string): URL {
  return new URL(location || "/app", "https://xmatrix.local");
}



export function notificationPathForEvent(
  event: ObservabilityEvent,
  channels: ChannelSnapshot[],
  spaces: SerializedSpace[],
  routeSpaceId: string | null
): string {
  if (event.channelId) {
    const channel = channels.find((item) => item.id === event.channelId);
    if (channel) return channelAppPath(channel, spaces);
  }

  if (routeSpaceId) {
    return `${spaceAppPath(routeSpaceId, spaces)}/activity`;
  }

  return "/app";
}
