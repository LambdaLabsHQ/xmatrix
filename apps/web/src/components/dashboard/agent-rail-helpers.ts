import type { TimelineItem } from "./workspace-shell-message-model";

/**
 * The most recent committed message row authored by this Instance, used as fallback
 * jump target when the right rail has no live attention block for it yet.
 */
export function agentWorkAnchorMessageId(
  timeline: readonly TimelineItem[],
  instanceId: string,
): string | undefined {
  for (let i = timeline.length - 1; i >= 0; i -= 1) {
    const item = timeline[i];
    if (item.senderInstanceId === instanceId && item.messageId) return item.messageId;
  }
  return undefined;
}
