/** The name of the one live session a page has. */
export function pageSessionId(spaceId: string, pageId: string): string {
  return `${spaceId}\u0000${pageId}`;
}

/**
 * Disjoint DO key for a Channel per-block Y.Doc CRDT session hosted inside
 * `RelayPageSession` (3 null-separated segments prefixed with `"channel-block"`,
 * never colliding with 2-segment `pageSessionId`).
 */
export function channelBlockSessionId(channelId: string, blockId: string): string {
  return `channel-block\u0000${channelId}\u0000${blockId}`;
}
