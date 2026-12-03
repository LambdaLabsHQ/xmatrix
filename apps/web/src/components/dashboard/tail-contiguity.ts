import {
  tailBeginReadMark,
  tailClaimEpoch,
  tailIsContiguous,
  tailNextDropEpoch,
} from "@xmatrix/core-mbt";

/**
 * Which Channels' held windows reach the live tail without a gap. Backed by the
 * Z3-proved monotonic epoch algebra in `packages/core-mbt/mbt/tail_contiguity.mbt`:
 * every drop strictly advances the epoch so all prior claims and in-flight read
 * marks become non-contiguous at once.
 */
export function createTailContiguity(live: () => boolean) {
  let epoch = 0n;
  let connection: object = {};
  const claims = new Map<string, bigint>();
  const applyClaim = (channelId: string, markEpoch: bigint) => {
    const next = tailClaimEpoch(markEpoch, epoch);
    if (next >= 0n) claims.set(channelId, next);
    else claims.delete(channelId);
  };
  return {
    /** The socket dropped: no window is contiguous until its next full read. */
    drop(): void {
      epoch = tailNextDropEpoch(epoch);
      connection = {};
    },
    /** This connection, as an identity that changes on every drop. */
    connection: (): object => connection,
    /** A full read just landed for this Channel. */
    record(channelId: string): void {
      applyClaim(channelId, tailBeginReadMark(live(), epoch));
    },
    /** A read starts now; the mark it returns claims contiguity only if the socket held throughout. */
    begin(): (channelId: string) => void {
      const mark = tailBeginReadMark(live(), epoch);
      return (channelId) => applyClaim(channelId, mark);
    },
    contiguous: (channelId: string): boolean =>
      tailIsContiguous(live(), claims.get(channelId) ?? -1n, epoch),
    forget(channelId?: string): void {
      if (channelId === undefined) claims.clear();
      else claims.delete(channelId);
    },
  };
}

export type TailContiguity = ReturnType<typeof createTailContiguity>;
