import type { AgentRuntimeState } from "@xmatrix/protocol";

/**
 * Active unrecovered stall episode for an Instance in its Channel, so
 * consecutive stalled turns update one living notice in place instead of
 * stacking duplicate warning blocks.
 */
export interface ActiveStalledTurnNotice {
  readonly noticeId: string;
  readonly channelId: string;
  readonly firstSinceMillis: number;
  readonly lastSinceMillis: number;
  readonly lastReplyToMessageId: string;
  readonly stalledTurns: number;
  readonly body?: string;
  readonly appMetadata?: Record<string, unknown>;
}

export interface StalledTurnNoticePlan {
  readonly key: string;
  readonly body: string;
  readonly replyToMessageId: string;
  readonly address: string;
  readonly sinceMillis: number;
  readonly minutes: number;
  readonly stalledTurns: number;
  readonly updateNoticeId?: string;
}

/**
 * What the Channel is told when an Agent's turn stops making progress. The
 * host reports the fact (a turn it is running made no progress since a time:
 * `issue.kind === "stalled"`); the Hub decides it is worth saying, once per
 * stall episode (updating in place if consecutive turns keep stalling without
 * recovery), so nobody waits on a blank reply or sees stacked duplicates.
 */
export function stalledTurnNotice(input: {
  previous?: AgentRuntimeState;
  next?: AgentRuntimeState;
  channelId: string;
  instanceId: string;
  address: string;
  now: number;
  activeNotice?: ActiveStalledTurnNotice;
}): StalledTurnNoticePlan | undefined {
  const issue = input.next?.issue;
  if (issue?.kind !== "stalled" || input.next?.status !== "running") return undefined;
  const previous = input.previous?.issue;
  if (previous?.kind === "stalled" && previous.sinceMillis === issue.sinceMillis) return undefined;
  const replyToMessageId = input.next.activeMessageId;
  if (!replyToMessageId) return undefined;
  if (input.next.activeChannelId && input.next.activeChannelId !== input.channelId) return undefined;
  const active = input.activeNotice && input.activeNotice.channelId === input.channelId
    ? input.activeNotice
    : undefined;
  if (active && active.lastSinceMillis === issue.sinceMillis && active.lastReplyToMessageId === replyToMessageId) {
    return undefined;
  }
  const sinceMillis = active ? Math.min(active.firstSinceMillis, issue.sinceMillis) : issue.sinceMillis;
  const stalledTurns = active ? active.stalledTurns + 1 : 1;
  const minutes = Math.max(1, Math.round((input.now - sinceMillis) / 60_000));
  const durationPhrase = `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const lead = stalledTurns > 1
    ? `${input.address} has shown no progress for ${durationPhrase} across ${stalledTurns} turns.`
    : `${input.address} has shown no progress on this for ${durationPhrase}.`;
  return {
    key: `${input.instanceId}:${replyToMessageId}:${issue.sinceMillis}`,
    replyToMessageId,
    address: input.address,
    sinceMillis,
    minutes,
    stalledTurns,
    ...(active ? { updateNoticeId: active.noticeId } : {}),
    body: `${lead} It may be stuck: wait for it, stop it from the Collaborators panel or by removing its declaration, or ask another Agent.`,
  };
}

/**
 * A best-effort system notice: when the authority refuses only the reply
 * target (the turn's message was recalled or deleted first), say the notice at
 * the top level instead of failing it — the host's fact still matters.
 */
export async function appendNoticeWithReplyFallback(
  append: (replyToMessageId: string | undefined) => Promise<unknown>,
  replyToMessageId: string,
  refusedReplyTarget: (error: unknown) => boolean,
): Promise<void> {
  try { await append(replyToMessageId); }
  catch (error) {
    if (!refusedReplyTarget(error)) throw error;
    await append(undefined);
  }
}
