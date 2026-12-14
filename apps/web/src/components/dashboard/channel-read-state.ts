import {
  mergeChannelFreshInkReadState,
  sameChannelFreshInkReadState,
  sameValue,
  type ChannelFreshInkReadState,
  type ChannelSnapshot,
} from "@xmatrix/protocol";

export type ChannelReadStateUpdate = Pick<
  ChannelSnapshot,
  "attention" | "readSequence" | "freshInkReadState"
>;

/**
 * Applies one read-state answer to one Channel. Read-state responses are
 * authoritative for the current viewer: once the cursor passes the last
 * attention row the Hub omits the summary, and assigning `undefined` here is
 * what clears the stale badge. An absent cursor stays absent, because writing
 * a zero would claim "nothing read" over whatever baseline the reader holds.
 * Fresh Ink read state always merges monotonically so concurrent devices or
 * partial responses never roll back seen watermarks.
 */
export function withChannelReadState<C extends ChannelSnapshot>(
  channel: C,
  update: ChannelReadStateUpdate,
): C {
  const freshInkReadState = mergeChannelFreshInkReadState(
    channel.freshInkReadState,
    update.freshInkReadState,
  );
  const nextReadSequence = update.readSequence !== undefined ? update.readSequence : channel.readSequence;
  if (
    sameValue(channel.attention, update.attention)
    && nextReadSequence === channel.readSequence
    && sameChannelFreshInkReadState(channel.freshInkReadState, freshInkReadState)
  ) {
    return channel;
  }
  return {
    ...channel,
    attention: update.attention,
    ...(update.readSequence !== undefined ? { readSequence: update.readSequence } : {}),
    ...(freshInkReadState ? { freshInkReadState } : {}),
  };
}

/**
 * Monotonically hydrates server-authoritative Fresh Ink read state (and
 * optionally `readSequence`) without altering `attention`, used when history
 * responses or Fresh Ink mark-seen acknowledgements arrive.
 */
export function withChannelFreshInkReadState<C extends ChannelSnapshot>(
  channel: C,
  incoming: ChannelFreshInkReadState | undefined,
  readSequence?: number,
): C {
  const freshInkReadState = mergeChannelFreshInkReadState(channel.freshInkReadState, incoming);
  const nextReadSequence = readSequence !== undefined && Number.isFinite(readSequence) && readSequence >= 0
    ? Math.max(channel.readSequence ?? 0, readSequence)
    : channel.readSequence;
  if (freshInkReadState === channel.freshInkReadState && nextReadSequence === channel.readSequence) {
    return channel;
  }
  return {
    ...channel,
    ...(nextReadSequence !== undefined ? { readSequence: nextReadSequence } : {}),
    ...(freshInkReadState ? { freshInkReadState } : {}),
  };
}
