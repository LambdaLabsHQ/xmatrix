"use client";

import {
  wsnAppRouteInfo,
  wsnAppViewPath,
  wsnConversationViewOpen,
  wsnDockTabOf,
  wsnIsAppView,
  wsnIsFleetView,
  wsnMobileBackState,
  wsnPathnameOnly,
  wsnPlanBrowserPathPush,
  wsnPlanPendingNavStatus,
  wsnViewForRouteSegment,
} from "#mbt/cache_history_models";
import { isAppShellPath } from "@/lib/app-shell-route";
import { decodePathSegment } from "./workspace-shell-path";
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

/** One pushed-screen state for the mobile title bar and its layout clearance. */
export function mobileBackState(view: AppView, input: {
  channel: boolean; page: boolean; composing: boolean; conversationOverPage: boolean;
}) {
  const res = wsnMobileBackState(view, input.channel, input.page, input.composing, input.conversationOverPage);
  return {
    conversationOverPage: res.conversationOverPage,
    pageOpen: res.pageOpen,
    composingOpen: res.composingOpen,
    conversationOpen: res.conversationOpen,
    showBack: res.showBack,
  };
}

export const MOBILE_CHANNEL_ACTION_LONG_PRESS_MS = 420;
export const MOBILE_CHANNEL_ACTION_MOVE_TOLERANCE_PX = 10;
export const PENDING_CHANNEL_NAVIGATION_TTL_MS = 15_000;

export interface ChannelNavigationOptions {
  readonly sequence?: number;
  readonly includeUrlHash?: boolean;
}

export function usePendingChannelNavigation(
  channels: ChannelSnapshot[],
  channelsRef: MutableRefObject<ChannelSnapshot[]>,
  navigateToChannel: (channelId: string, messageId?: string, options?: ChannelNavigationOptions) => void,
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
    const status = wsnPlanPendingNavStatus(
      Date.now(),
      pending.requestedAt,
      PENDING_CHANNEL_NAVIGATION_TTL_MS,
      channels.some((channel) => channel.id === pending.channelId),
    );
    if (status === "expired") {
      clearPending();
      return;
    }
    if (status !== "ready") return;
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
  | "profile"
  | "settings"
  | "admin"
  | "more";

export const SPLIT_TOOL_VIEWS: readonly AppView[] = ["status", "settings", "admin", "machines", "local", "apps", "agents", "team"];
export const DOCK_TAB_VIEWS: readonly AppView[] = ["messages", "pages", "status", "more"];

export function isFleetView(view: AppView): boolean {
  return wsnIsFleetView(view);
}

export function dockTabOf(view: AppView): AppView {
  return wsnDockTabOf(view) as AppView;
}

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

export function viewForRouteSegment(value: string | null): AppView | null {
  if (!value) return null;
  return (wsnViewForRouteSegment(value) as AppView | undefined) ?? null;
}

/** @testonly */
export function isAppView(value: string | null): value is AppView {
  return Boolean(value && wsnIsAppView(value));
}

export type AppRouteInfo = {
  spaceKey: string | null;
  channelKey: string | null;
  legacyChannelId: string | null;
  conversationKey: string | null;
  view: AppView;
};

export function appRouteInfo(location: string): AppRouteInfo {
  const url = parseAppLocation(location);
  const segments = url.pathname.split("/").filter(Boolean).map(decodePathSegment);
  const info = wsnAppRouteInfo(
    segments,
    url.searchParams.get("channel") ?? "",
    url.searchParams.get("view") ?? "",
    url.searchParams.get("conversation") ?? "",
  );
  return {
    spaceKey: info.spaceKey ?? null,
    channelKey: info.channelKey ?? null,
    legacyChannelId: info.legacyChannelId ?? null,
    conversationKey: info.conversationKey ?? null,
    view: info.view as AppView,
  };
}

export function conversationViewOpen(view: AppView): boolean {
  return wsnConversationViewOpen(view);
}

export function pagesViewPath(spacePath: string, pageId: string | null, conversationId: string | null): string {
  const query = new URLSearchParams();
  if (pageId) query.set("page", pageId);
  if (pageId && conversationId) query.set("conversation", conversationId);
  const search = query.toString();
  return search ? `${spacePath}?${search}` : spacePath;
}

export function viewSelectionPath(viewPath: string, location: string): string {
  const view = appRouteInfo(viewPath).view;
  if (!isAppSelectionView(view)) return viewPath;
  const selected = parseAppLocation(location).searchParams.get(APP_VIEW_SELECTION_FIELDS[view])?.trim();
  return selected ? `${viewPath}?${appViewSelectionQuery(view, selected)}` : viewPath;
}

export function agentsProfileEditPath(viewPath: string, location: string): string {
  const query = parseAppLocation(location).searchParams;
  const agent = query.get(APP_VIEW_SELECTION_FIELDS.agents)?.trim();
  return agent && query.get("edit") === "profile"
    ? `${viewPath}?${appViewSelectionQuery("agents", agent, { edit: "profile" })}`
    : viewSelectionPath(viewPath, location);
}

export function adminViewPath(viewPath: string, location: string): string {
  const url = parseAppLocation(location);
  url.searchParams.delete("item");
  const query = url.searchParams.toString();
  return `${viewPath}${query ? `?${query}` : ""}${url.hash}`;
}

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
  spaces: SerializedSpace[],
): string {
  return wsnAppViewPath(
    view,
    Boolean(channel),
    channel ? spaceAppPath(channel.spaceId, spaces) : "",
    channel ? channelAppPath(channel, spaces) : "",
    Boolean(routeSpaceId),
    routeSpaceId ? spaceAppPath(routeSpaceId, spaces) : "",
  );
}

export const MOBILE_CHANNEL_DETAILS_HASH = "#channel-details";

export function isMobileChannelDetailsLocation(hash = typeof window === "undefined" ? "" : window.location.hash): boolean {
  return hash === MOBILE_CHANNEL_DETAILS_HASH;
}

function entryState(state: Record<string, unknown> | null): Record<string, unknown> | null {
  const current: unknown = window.history.state;
  const marked = Boolean(current && typeof current === "object"
    && (current as Record<string, unknown>)[BROWSER_BACK_ENTRY_STATE_KEY]);
  return marked ? { ...state, [BROWSER_BACK_ENTRY_STATE_KEY]: true } : state;
}

const nativeHistoryPushState =
  typeof History !== "undefined" ? History.prototype.pushState : undefined;
const nativeHistoryReplaceState =
  typeof History !== "undefined" ? History.prototype.replaceState : undefined;

function writeHistoryEntry(mode: "push" | "replace", data: unknown, path: string): void {
  const stayInAppShell = !window.__xmatrixBackEntryActive
    && isAppShellPath(window.location.pathname) && isAppShellPath(wsnPathnameOnly(path));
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
  const isPhone = window.matchMedia("(max-width: 767px)").matches;
  const action = wsnPlanBrowserPathPush(currentLoginReturnPath(), currentBrowserLocation(), path, isPhone);
  if (action === "noop") return;
  const navId = action === "replace" ? recordNavHistoryReplace(path) : recordNavHistoryPush(path);
  const baseData = state ? { ...window.history.state, ...state } : null;
  const data = withNavEntryId(baseData, navId);
  if (action === "replace") writeHistoryEntry("replace", entryState(data), path);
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
  routeSpaceId: string | null,
): string {
  if (event.channelId) {
    const channel = channels.find((item) => item.id === event.channelId);
    if (channel) return channelAppPath(channel, spaces);
  }
  if (routeSpaceId) return `${spaceAppPath(routeSpaceId, spaces)}/activity`;
  return "/app";
}
