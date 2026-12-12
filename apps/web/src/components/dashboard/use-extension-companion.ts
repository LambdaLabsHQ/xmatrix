"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  embedBrowserPage,
  embedRawBrowserPage,
  isExtensionCompanion,
  leaveOutEmbedBrowserPage,
  restoreEmbedBrowserPage,
  subscribeEmbedBoundTabs,
  subscribeEmbedBrowserPage,
  subscribeEmbedPage,
  subscribeEmbedRecent,
  type EmbedBoundTab,
  type EmbedPage,
  type EmbedRecent,
} from "@/lib/extension-embed";

/** What the extension's side panel knows of the page beside it, its bound tabs, and recent extension threads. */
export type ExtensionCompanion = {
  /** The page in the active tab; null until the extension says, or on a page it cannot read. */
  page: EmbedPage | null;
  recent: EmbedRecent[];
  /** Open browser tabs joined to `boundTabsChannelId` (readable by `xmatrix browse` without prompting). */
  boundTabs: EmbedBoundTab[];
  boundTabsChannelId: string;
};

/**
 * The side panel is a companion to the page beside it (Daniel 2026-11-23): the
 * conversation about that page and nothing else of the workspace. Null when
 * this app is not the extension's side panel.
 */
export function useExtensionCompanion(): ExtensionCompanion | null {
  const active = useMemo(() => isExtensionCompanion(), []);
  const [page, setPage] = useState<EmbedPage | null>(null);
  const [recent, setRecent] = useState<EmbedRecent[]>([]);
  const [boundTabsState, setBoundTabsState] = useState<{ channelId: string; tabs: EmbedBoundTab[] }>({
    channelId: "",
    tabs: [],
  });
  useEffect(() => {
    if (!active) return;
    const stopPage = subscribeEmbedPage(setPage);
    const stopRecent = subscribeEmbedRecent(setRecent);
    const stopBoundTabs = subscribeEmbedBoundTabs(setBoundTabsState);
    return () => {
      stopPage();
      stopRecent();
      stopBoundTabs();
    };
  }, [active]);
  return useMemo(
    () => (active
      ? { page, recent, boundTabs: boundTabsState.tabs, boundTabsChannelId: boundTabsState.channelId }
      : null),
    [active, page, recent, boundTabsState],
  );
}

/**
 * The page that goes with what the person writes in the side panel: the page beside
 * it, until they take it off. Null outside the side panel.
 */
export function useEmbedBrowserPage(): { title: string; href: string } | null {
  return useSyncExternalStore(subscribeEmbedBrowserPage, embedBrowserPage, () => null);
}

/**
 * Full page-attachment state for the side panel's context strip: exposes the active
 * webpage beside the panel even when temporarily omitted so the person can re-include it.
 */
export function useEmbedBrowserPageContext(): {
  page: { title: string; href: string } | null;
  attached: boolean;
  omit: () => void;
  restore: () => void;
} {
  const activePage = useSyncExternalStore(subscribeEmbedBrowserPage, embedBrowserPage, () => null);
  const rawPage = useSyncExternalStore(subscribeEmbedBrowserPage, embedRawBrowserPage, () => null);
  return useMemo(() => ({
    page: activePage ?? rawPage,
    attached: Boolean(activePage),
    omit: leaveOutEmbedBrowserPage,
    restore: restoreEmbedBrowserPage,
  }), [activePage, rawPage]);
}
