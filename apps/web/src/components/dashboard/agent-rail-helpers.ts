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
