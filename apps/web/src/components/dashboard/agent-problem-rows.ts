import { agentProblemOf, quotaRetryOfferId } from "@xmatrix/protocol";
import type { TimelineItem } from "./workspace-shell-message-model";

type Group = {
  cause: string;
  failures: TimelineItem[];
  receipts: TimelineItem[];
};

function notice(item: TimelineItem): boolean {
  return !item.recalledAt && !item.sendStatus && !item.isEvent && !item.linkOrigin
    && item.metadata?.xmatrixSystemNotice === true && item.metadata.xmatrixProvenance === "system_fact";
}

/**
 * Read independent failure receipts (including older Hubs) at the first
 * failure's position. Only an offer naming that exact failure belongs to it.
 * Never make unrelated messages, missing sources or separate actions vanish.
 */
export function agentProblemRows(timeline: readonly TimelineItem[]): readonly TimelineItem[] {
  const active = new Map<string, Group>();
  const bySource = new Map<string, Group>();
  const groups: Group[] = [];
  const anchored = new Set(timeline.flatMap(m => m.recalledAt ? [] :
    [m.replyToMessageId ?? m.replyTo?.messageId].filter((id): id is string => !!id)));
  let generation = 0;
  const replies = new Map<string, number>();
  for (const item of timeline) {
    if (!notice(item)) {
      if (item.senderKind === "agent" && !item.provenance && !item.metadata?.xmatrixProvenance &&
          !item.recalledAt && !item.sendStatus && !item.isEvent && !item.linkOrigin) {
        generation++;
        if (item.senderInstanceId) replies.set(item.senderInstanceId, generation);
        if (item.senderMention) {
          replies.set("@" + item.senderMention, generation);
          replies.set("@" + item.senderMention.replace(/:\d+$/u, ""), generation);
        }
        replies.set("@auto", generation);
      }
      continue;
    }
    if (!item.messageId || anchored.has(item.messageId) || item.threadReplyCount) continue;
    const identity = item.problemIdentity ?? agentProblemOf(item);
    if (!identity) continue;
    const address = identity.instanceId ?? identity.mention?.split(/\s/u, 1)[0]?.replace(/^＠/u, "@");
    const key = JSON.stringify([item.channelId, identity.target, address && replies.get(address)]);
    let group = active.get(key);
    if (!group || group.cause !== identity.cause) {
      group = { cause: identity.cause, failures: [], receipts: [] };
      groups.push(group);
      active.set(key, group);
    }
    group.failures.push(item);
    bySource.set(item.messageId, group);
  }
  if (!groups.length) return timeline;
  const offers = new Map<string, TimelineItem>();
  for (const item of timeline) {
    if (!notice(item) || !item.messageId || anchored.has(item.messageId) || item.threadReplyCount) continue;
    const source = item.metadata?.sourceMessageId;
    if (typeof source !== "string" || !quotaRetryOfferId(item.metadata)) continue;
    const group = bySource.get(source);
    if (group && group.failures[0]?.metadata?.xmatrixTurnFailure === true && !offers.has(source)) {
      group.receipts.push(item);
      offers.set(source, item);
    }
  }
  const projections = new Map<TimelineItem, TimelineItem | null>();
  for (const { failures, receipts } of groups) {
    const first = failures[0]!;
    const last = failures.at(-1)!;
    const retry = offers.get(last.messageId!);
    const count = failures.reduce((total, f) => total + (f.problemUpdate?.count ?? 1), 0);
    if (count === 1 && !receipts.length && !last.problemUpdate) continue;
    const folded = failures.flatMap(f => {
      const offer = offers.get(f.messageId!);
      return offer ? [f, offer] : [f];
    });
    for (const item of folded) projections.set(item, null);
    projections.set(first, { ...first, body: last.body, metadata: last.metadata, folded,
      problem: { count, latest: last, retry } });
  }
  return timeline.flatMap(item => projections.has(item) ? projections.get(item) ?? [] : item);
}

function uniqueIds(values: Iterable<string | undefined>): readonly string[] {
  const seen = new Set<string>();
  for (const value of values) if (value) seen.add(value);
  return [...seen];
}

/**
 * Underlying committed message IDs represented by a visible problem row
 * (including folded repeat notices, paired quota-retry offers, and folded
 * stalled-turn notices). Deleting all of them removes the whole card cleanly
 * so earlier occurrences do not resurface.
 */
export function collectDismissibleProblemMessageIds(message: TimelineItem): readonly string[] {
  return uniqueIds([
    ...(message.problem && message.folded?.length ? message.folded.map((entry) => entry.messageId) : []),
    ...(message.foldedStalledNotices?.length ? message.foldedStalledNotices.map((entry) => entry.messageId) : []),
    message.messageId,
  ]);
}

/**
 * Quota retry offer IDs attached to a problem row or any of its folded entries,
 * so dismissal can best-effort cancel active offers before removing the card.
 */
export function collectDismissibleQuotaRetryIds(message: TimelineItem): readonly string[] {
  const entries = [message, message.problem?.latest, message.problem?.retry, ...(message.folded ?? [])];
  return uniqueIds(entries.flatMap((entry) => (entry ? [entry.problemUpdate?.retryId, quotaRetryOfferId(entry.metadata)] : [])));
}
