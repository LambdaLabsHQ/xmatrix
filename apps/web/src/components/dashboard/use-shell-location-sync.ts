import type { Dispatch, RefObject, SetStateAction } from "react";
import { useEffect } from "react";
import { isMobileChannelDetailsLocation, currentBrowserLocation, pagesViewSelection, isTimelineNearBottom, scrollTimelineToBottom } from "./workspace-shell-modules";
import { isExtensionCompanion } from "@/lib/extension-embed";

export interface ShellLocationSyncContext {
  isMobileViewportRef: RefObject<boolean>;
  markSelectedChannelReadNow: () => void;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  pathname: string;
  setBrowserHash: Dispatch<SetStateAction<string>>;
  setBrowserPath: Dispatch<SetStateAction<string>>;
  setMobileChannelDetailsOpen: Dispatch<SetStateAction<boolean>>;
  setSelectedPageId: Dispatch<SetStateAction<string | null>>;
  timelineActiveRef: RefObject<boolean>;
  timelinePinnedToBottomRef: RefObject<boolean>;
  timelineScrollRef: RefObject<HTMLDivElement | null>;
  timelineScrollTopRef: RefObject<number>;
}

/**
 * Keeps the shell in step with the address bar and the page's visibility:
 * the details sheet, the hash and page selection from the location, and
 * whether the timeline is being looked at.
 */
export function useShellLocationSync(ctx: ShellLocationSyncContext) {
  const {
    isMobileViewportRef, markSelectedChannelReadNow, messagesEndRef, pathname, setBrowserHash, setBrowserPath,
    setMobileChannelDetailsOpen, setSelectedPageId, timelineActiveRef, timelinePinnedToBottomRef, timelineScrollRef,
    timelineScrollTopRef,
  } = ctx;
  useEffect(() => {
    setBrowserPath(currentBrowserLocation(pathname));
  }, [pathname, setBrowserPath]);
  useEffect(() => {
    const syncDetailsFromLocation = () => {
      setMobileChannelDetailsOpen(isMobileChannelDetailsLocation(window.location.hash));
    };
    const handlePopState = () => {
      setBrowserPath(currentBrowserLocation(pathname));
      setBrowserHash(window.location.hash);
      // Back and forward between pages restore the page the URL names.
      setSelectedPageId(pagesViewSelection(currentBrowserLocation()).pageId);
      // Summary / channel-info is a hash + history-state overlay on the same
      // channel route. Swipe-back must close it here; the pathname did not change.
      syncDetailsFromLocation();
    };
    const handleHashChange = () => {
      setBrowserHash(window.location.hash);
      syncDetailsFromLocation();
    };
    setBrowserHash(window.location.hash);
    window.addEventListener("popstate", handlePopState);
    window.addEventListener("hashchange", handleHashChange);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, [setBrowserHash, setBrowserPath, setMobileChannelDetailsOpen, setSelectedPageId, pathname]);

  useEffect(() => {
    const markInactive = () => {
      timelineActiveRef.current = false;
      const scrollContainer = timelineScrollRef.current;
      if (!scrollContainer) return;
      timelinePinnedToBottomRef.current = isTimelineNearBottom(scrollContainer);
      timelineScrollTopRef.current = scrollContainer.scrollTop;
    };
    const markActive = () => {
      timelineActiveRef.current = true;
      markSelectedChannelReadNow();
      if (timelinePinnedToBottomRef.current) {
        window.requestAnimationFrame(() => {
          scrollTimelineToBottom(timelineScrollRef.current, messagesEndRef.current);
          timelinePinnedToBottomRef.current = true;
        });
      }
    };
    const handleVisibilityChange = () => {
      if (document.hidden) {
        markInactive();
      } else {
        markActive();
      }
    };

    window.addEventListener("blur", markInactive);
    window.addEventListener("focus", markActive);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("blur", markInactive);
      window.removeEventListener("focus", markActive);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [messagesEndRef, timelineActiveRef, timelinePinnedToBottomRef, timelineScrollRef, timelineScrollTopRef, markSelectedChannelReadNow]);

  useEffect(() => {
    if (isExtensionCompanion()) {
      isMobileViewportRef.current = false;
      return;
    }
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => {
      isMobileViewportRef.current = query.matches;
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [isMobileViewportRef]);
}
