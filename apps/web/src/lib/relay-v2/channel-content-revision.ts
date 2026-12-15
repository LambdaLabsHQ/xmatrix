// Applied revisions live only on their HistoryBook windows. Catalog and
// wire revisions are evidence for admission, never a second mutable clock.
const CHANNEL_CONTENT_PROTOCOL_VERSION = 1;

export function parseChannelContentRevision(value: unknown): number | undefined {
  if (!value || typeof value !== "object") return undefined;
  const authority = value as { protocolVersion?: unknown; contentRevision?: unknown };
  if (authority.protocolVersion !== CHANNEL_CONTENT_PROTOCOL_VERSION) return undefined;
  const revision = authority.contentRevision;
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0) {
    return undefined;
  }
  return revision;
}

/** Server-current revision as carried on a catalog channel row's
 * `contentAuthority`; undefined (older Hub, malformed) is no signal. */
export function channelCatalogContentRevision(
  channel: { contentAuthority?: unknown },
): number | undefined {
  return parseChannelContentRevision(channel.contentAuthority);
}
