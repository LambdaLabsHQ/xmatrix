/**
 * Which Channels' held windows reach the live tail without a gap. A window is
 * contiguous only while the socket it was read under is still the live one:
 * deltas arrive in order on one connection, so window + deltas === the Hub's
 * tail. A dropped socket ends that connection's claims at once; a window read
 * while no socket was live, or whose socket dropped during the read, has none.
 */
export function createTailContiguity(live: () => boolean) {
  // The live connection's identity; a fresh one per drop, so old claims stop matching.
  let connection: object = {};
  const base = new Map<string, object>();
  const claim = (channelId: string, at: object | null) => {
    if (at && at === connection) base.set(channelId, at);
    else base.delete(channelId);
  };
  return {
    /** The socket dropped: no window is contiguous until its next full read. */
    drop(): void {
      connection = {};
    },
    /** This connection, as an identity that changes on every drop. */
    connection: (): object => connection,
    /** A full read just landed for this Channel. */
    record(channelId: string): void {
      claim(channelId, live() ? connection : null);
    },
    /** A read starts now; the mark it returns claims contiguity only if the socket held throughout. */
    begin(): (channelId: string) => void {
      const at = live() ? connection : null;
      return (channelId) => claim(channelId, at);
    },
    contiguous: (channelId: string): boolean => live() && base.get(channelId) === connection,
    forget(channelId?: string): void {
      if (channelId === undefined) base.clear();
      else base.delete(channelId);
    },
  };
}

export type TailContiguity = ReturnType<typeof createTailContiguity>;
