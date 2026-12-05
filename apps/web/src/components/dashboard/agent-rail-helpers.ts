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

/**
 * The most recent committed message row authored by a human collaborator, used
 * as fallback jump target when they have no live working cursor in the Channel.
 */
export function humanWorkAnchorMessageId(
  timeline: readonly TimelineItem[],
  userId: string,
): string | undefined {
  const identityId = `user:${userId}`;
  for (let i = timeline.length - 1; i >= 0; i -= 1) {
    const item = timeline[i];
    if (!item.messageId) continue;
    if (
      (item.senderKind === "user" && (item.senderId === userId || item.senderId === identityId)) ||
      (item.face.kind === "user" && item.face.id === userId)
    ) {
      return item.messageId;
    }
  }
  return undefined;
}
