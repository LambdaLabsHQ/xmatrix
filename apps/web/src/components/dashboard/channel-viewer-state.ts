import {
  mergeChannelFreshInkReadState,
  type ChannelSnapshot,
} from "@xmatrix/protocol";

export type ChannelViewerStateAuthority = "authoritative" | "partial";

export type ChannelViewerState = Pick<
  ChannelSnapshot,
  "attention" | "readSequence" | "freshInkReadState"
>;

/**
 * A complete Channel catalog is scoped to the authenticated viewer, so an
 * omitted field authoritatively clears stale state. Realtime `channel_updated`
 * messages are partial shared snapshots and must preserve the viewer's local
 * projection instead. Fresh Ink read watermarks only move forward, so both
 * modes merge them monotonically to prevent stale catalog snapshots from
 * re-highlighting already-seen blocks across devices.
 */
export function mergeChannelViewerState(
  prior: ChannelSnapshot | undefined,
  incoming: ChannelSnapshot,
  authority: ChannelViewerStateAuthority,
): ChannelViewerState {
  const freshInkReadState = mergeChannelFreshInkReadState(
    prior?.freshInkReadState,
    incoming.freshInkReadState,
  );
  if (authority === "authoritative") {
    return {
      attention: incoming.attention,
      readSequence: incoming.readSequence,
      ...(freshInkReadState ? { freshInkReadState } : {}),
    };
  }
  return {
    attention: incoming.attention ?? prior?.attention,
    readSequence: incoming.readSequence ?? prior?.readSequence,
    ...(freshInkReadState ? { freshInkReadState } : {}),
  };
}
