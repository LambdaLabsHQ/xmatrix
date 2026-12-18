import type { Dispatch, RefObject, SetStateAction } from "react";
import { useEffect } from "react";
import { isMobileChannelDetailsLocation, currentBrowserLocation, pagesViewSelection, isTimelineNearBottom, scrollTimelineToBottom } from "./workspace-shell-modules";

export interface ShellLocationSyncContext {
  markSelectedChannelReadNow: () => void;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  onCancelFastSwitch?: () => void;
  pathname: string;
  setBrowserHash: Dispatch<SetStateAction<string>>;
  setBrowserPath: Dispatch<SetStateAction<string>>;
  setComposingConversation: Dispatch<SetStateAction<boolean>>;
  setMobileChannelDetailsOpen: Dispatch<SetStateAction<boolean>>;
  setPendingExplicitSpaceId: Dispatch<SetStateAction<string | null>>;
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
    markSelectedChannelReadNow, messagesEndRef, onCancelFastSwitch, pathname, setBrowserHash, setBrowserPath,
    setComposingConversation, setMobileChannelDetailsOpen, setPendingExplicitSpaceId,
    setSelectedPageId, timelineActiveRef, timelinePinnedToBottomRef, timelineScrollRef,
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
      onCancelFastSwitch?.();
      setComposingConversation(false);
      setPendingExplicitSpaceId(null);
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
  }, [
    setBrowserHash, setBrowserPath, setComposingConversation, setMobileChannelDetailsOpen,
    setPendingExplicitSpaceId, setSelectedPageId, pathname, onCancelFastSwitch,
  ]);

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
}
