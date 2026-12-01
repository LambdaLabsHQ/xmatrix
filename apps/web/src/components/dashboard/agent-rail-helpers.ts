import { useSyncExternalStore } from "react";
import { liveWorkOf } from "./live-reply-rows";
import type { TimelineItem } from "./workspace-shell-message-model";

/**
 * The message row in the conversation where this Instance is currently working
 * (its live work row first, otherwise its most recent message), so clicking its
 * panel in the right rail jumps directly to its place in the document.
 */
export function agentWorkAnchorMessageId(
  timeline: readonly TimelineItem[],
  instanceId: string,
): string | undefined {
  for (let i = timeline.length - 1; i >= 0; i -= 1) {
    const item = timeline[i];
    if (liveWorkOf(item.metadata)?.instanceId === instanceId && item.messageId) return item.messageId;
  }
  for (let i = timeline.length - 1; i >= 0; i -= 1) {
    const item = timeline[i];
    if (item.senderInstanceId === instanceId && item.messageId) return item.messageId;
  }
  return undefined;
}

/**
 * Whether the desktop right-side details rail is shown at the current viewport
 * width (`xl` = 1280px, or `2xl` = 1536px when `wideOnly`).
 */
export function useDesktopDetailsRailVisible(enabled: boolean, wideOnly = false): boolean {
  const query = wideOnly ? "(min-width: 1536px)" : "(min-width: 1280px)";
  return useSyncExternalStore(
    (onStoreChange) => {
      if (!enabled || typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return () => {};
      }
      const media = window.matchMedia(query);
      media.addEventListener("change", onStoreChange);
      return () => media.removeEventListener("change", onStoreChange);
    },
    () => {
      if (!enabled || typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return false;
      }
      return window.matchMedia(query).matches;
    },
    () => false,
  );
}
