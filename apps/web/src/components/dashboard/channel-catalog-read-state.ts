"use client";

import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { ChannelSnapshotCatalogPage, ChannelSnapshot } from "@xmatrix/protocol";

import { withChannelReadState, type ChannelReadStateUpdate } from "./channel-read-state";

/**
 * The sidebar renders catalog rows, not the shell's `channels` state, so read
 * state that only lands in `channels` leaves the badge lit: the unread count
 * reads the row's own `readSequence` and the mention dot short-circuits on the
 * row's own `attention`. Every path that advances read state writes the Hub's
 * authoritative answer back through here so the badge clears where it is read.
 */
export function applyChannelReadStateToCatalog(input: {
  client: QueryClient;
  /** Catalog key prefix; one Space's `channels(...)` key, or a whole user's. */
  prefix: readonly unknown[];
  readStates: ReadonlyMap<string, ChannelReadStateUpdate>;
}): void {
  if (input.readStates.size === 0) return;
  for (const query of input.client.getQueryCache().findAll({ queryKey: input.prefix })) {
    const queryKey = query.queryKey;
    if (queryKey[3] !== "channels" || queryKey[5] !== "catalog") continue;
    const held = query.state?.data as InfiniteData<ChannelSnapshotCatalogPage, unknown> | undefined;
    if (held && !held.pages.some((page) => page.rows.some((row) => input.readStates.has(row.channel.id)))) {
      continue;
    }
    input.client.setQueryData<InfiniteData<ChannelSnapshotCatalogPage, unknown>>(queryKey, (current) => {
      if (!current) return current;
      let changed = false;
      const pages = current.pages.map((page) => {
        const nextPage = applyToPage(page, input.readStates);
        if (nextPage !== page) changed = true;
        return nextPage;
      });
      return changed ? { ...current, pages } : current;
    });
  }
}

function applyToPage(
  page: ChannelSnapshotCatalogPage,
  readStates: ReadonlyMap<string, ChannelReadStateUpdate>,
): ChannelSnapshotCatalogPage {
  if (!page.rows.some((row) => readStates.has(row.channel.id))) return page;
  let unreadCleared = 0;
  let mentionsCleared = 0;
  let changed = false;
  const rows = page.rows.map((row) => {
    const update = readStates.get(row.channel.id);
    if (!update) return row;
    const channel = readChannel(row.channel, update);
    if (channel === row.channel) return row;
    changed = true;
    if (rowIsUnread(row.channel) && !rowIsUnread(channel)) unreadCleared += 1;
    if (rowIsMentioned(row.channel) && !rowIsMentioned(channel)) mentionsCleared += 1;
    return { ...row, channel };
  });
  if (!changed) return page;
  return {
    ...page,
    rows,
    counts: page.counts ? {
      ...page.counts,
      unread: Math.max(0, page.counts.unread - unreadCleared),
      mentions: Math.max(0, page.counts.mentions - mentionsCleared),
    } : null,
  };
}

function readChannel(
  channel: ChannelSnapshot,
  update: ChannelReadStateUpdate,
): ChannelSnapshot {
  // A cached row can be newer than the answer in hand, so the cursor takes the
  // later of the two rather than whichever write landed last.
  return withChannelReadState(channel, {
    attention: update.attention,
    readSequence: update.readSequence === undefined
      ? undefined
      : Math.max(channel.readSequence || 0, update.readSequence),
    ...(update.freshInkReadState ? { freshInkReadState: update.freshInkReadState } : {}),
  });
}

function rowIsUnread(channel: ChannelSnapshot): boolean {
  const unread = channel.messageCount === undefined
    ? 0
    : Math.max(0, channel.messageCount - (channel.readSequence ?? 0));
  return Math.max(unread, channel.attention?.unreadAttentionCount || 0) > 0;
}

function rowIsMentioned(channel: ChannelSnapshot): boolean {
  return (channel.attention?.unreadAttentionCount || 0) > 0;
}
