import {
  pemChooseIncomingAuthority,
  pemIsPeerChannelSnapshotStale,
  pemParseChannelRevision,
} from "#mbt/page_editor_models";

// Applied revisions live only on their HistoryBook windows. Catalog and
// wire revisions are evidence for admission, never a second mutable clock.
const CHANNEL_CONTENT_PROTOCOL_VERSION = 1;

export function parseChannelContentRevision(value: unknown): number | undefined {
  if (!value || typeof value !== "object") return undefined;
  const authority = value as { protocolVersion?: unknown; contentRevision?: unknown };
  const revision = authority.contentRevision;
  const hasRevision = typeof revision === "number";
  return pemParseChannelRevision(
    authority.protocolVersion === CHANNEL_CONTENT_PROTOCOL_VERSION,
    hasRevision,
    hasRevision ? revision : 0,
  )?.value;
}

/** Server-current revision as carried on a catalog channel row's
 * `contentAuthority`; undefined (older Hub, malformed) is no signal. */
export function channelCatalogContentRevision(
  channel: { contentAuthority?: unknown },
): number | undefined {
  return parseChannelContentRevision(channel.contentAuthority);
}

/** Monotonic catalog `contentAuthority` merger: never lets an older or missing
 * authority regress a channel row's confirmed server `contentRevision`. */
export function mergeMonotonicChannelAuthority<
  T extends { readonly protocolVersion?: unknown; readonly contentRevision?: unknown },
>(
  prior: T | undefined,
  incoming: T | undefined,
): T | undefined {
  const priorRev = parseChannelContentRevision(prior);
  const incomingRev = parseChannelContentRevision(incoming);
  const chooseIncoming = pemChooseIncomingAuthority(
    priorRev !== undefined,
    priorRev ?? 0,
    incomingRev !== undefined,
    incomingRev ?? 0,
  );
  return chooseIncoming
    ? (incomingRev !== undefined ? incoming : prior)
    : (priorRev !== undefined ? prior : (incomingRev !== undefined ? incoming : prior));
}

/** Monotonic non-negative sequence merger for channel tail watermarks. */
export function mergeMonotonicSequence(
  prior: number | undefined,
  incoming: number | undefined,
): number | undefined {
  const priorValid = typeof prior === "number" && Number.isSafeInteger(prior) && prior >= 0;
  const incomingValid = typeof incoming === "number" && Number.isSafeInteger(incoming) && incoming >= 0;
  if (!priorValid) return incomingValid ? incoming : prior;
  if (!incomingValid) return prior;
  return Math.max(prior, incoming);
}

function channelSnapshotHeadSequence(channel: {
  readonly historyHeadSequence?: number;
  readonly lastMessageSequence?: number;
}): number {
  const head = typeof channel.historyHeadSequence === "number"
    && Number.isSafeInteger(channel.historyHeadSequence)
    && channel.historyHeadSequence >= 0
    ? channel.historyHeadSequence
    : 0;
  const last = typeof channel.lastMessageSequence === "number"
    && Number.isSafeInteger(channel.lastMessageSequence)
    && channel.lastMessageSequence >= 0
    ? channel.lastMessageSequence
    : 0;
  return Math.max(head, last);
}

/**
 * True when a cross-tab `BroadcastChannel` `channel-upsert` snapshot is strictly
 * stale relative to the local tab's held catalog entry, so an older peer tab
 * never rewinds `contentRevision`, `historyHeadSequence`, or channel metadata.
 */
export function isPeerChannelSnapshotStale(
  prior: {
    readonly contentAuthority?: unknown;
    readonly historyHeadSequence?: number;
    readonly lastMessageSequence?: number;
  },
  incoming: {
    readonly contentAuthority?: unknown;
    readonly historyHeadSequence?: number;
    readonly lastMessageSequence?: number;
  },
): boolean {
  const priorRev = parseChannelContentRevision(prior.contentAuthority);
  const incomingRev = parseChannelContentRevision(incoming.contentAuthority);
  return pemIsPeerChannelSnapshotStale(
    priorRev !== undefined,
    priorRev ?? 0,
    incomingRev !== undefined,
    incomingRev ?? 0,
    channelSnapshotHeadSequence(prior),
    channelSnapshotHeadSequence(incoming),
  );
}
