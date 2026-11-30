// Coalesces viewport read acknowledgements so one rendered range cannot turn
// into one mutation per row. Kept free of React/DOM imports for direct tests.

export const CHANNEL_READ_SYNC_RETRY_DELAYS_MS = [1_000, 5_000, 15_000, 30_000] as const;

export type ChannelReadSyncResult = {
  readSequence?: number;
};

type TimerHandle = ReturnType<typeof setTimeout>;

/** What is known of one Channel's read cursor in this session. */
type ChannelReadSyncEntry = {
  acknowledgedSequence: number;
  desiredSequence: number;
  attentionSequence: number;
  attemptedAttentionSequence: number;
  /** How far this device has read the Channel since the last reset. */
  readHere: number;
  /** Ends the wait of the Channel's sync loop early; present only while that loop runs. */
  wake?: () => void;
};

export interface ChannelReadSyncOptions<T extends ChannelReadSyncResult> {
  send: (channelId: string, sequence: number) => Promise<T | undefined>;
  onSuccess?: (channelId: string, result: T) => void;
  /** Whose reads these are now. A read asked for one reader and answered when
   * another is here is nobody's, even before the reset that follows. */
  reader?: () => string | undefined;
  retryDelaysMs?: readonly number[];
  schedule?: (callback: () => void, delayMs: number) => TimerHandle;
  cancel?: (handle: TimerHandle) => void;
}

export type ChannelReadSync = ReturnType<typeof channelReadSync>;

/**
 * At most one read mutation per Channel, always sending the latest exposed
 * sequence. Each Channel that needs syncing runs one `async` loop: wait, send
 * the latest sequence, and on failure wait longer, so a virtualized timeline
 * reporting the same range repeatedly never adds a second request or timer.
 * A session is an `AbortSignal`: `reset` aborts it, which ends every loop and
 * makes every answer still on its way nobody's.
 */
export function channelReadSync<T extends ChannelReadSyncResult>(options: ChannelReadSyncOptions<T>) {
  const retryDelaysMs = options.retryDelaysMs ?? CHANNEL_READ_SYNC_RETRY_DELAYS_MS;
  const scheduleTimer = options.schedule ?? ((callback, delayMs) => setTimeout(callback, delayMs));
  const cancelTimer = options.cancel ?? ((handle) => clearTimeout(handle));
  let entries = new Map<string, ChannelReadSyncEntry>();
  let session = new AbortController();

  const entry = (channelId: string): ChannelReadSyncEntry => {
    let found = entries.get(channelId);
    if (!found) entries.set(channelId, found = {
      acknowledgedSequence: 0, desiredSequence: 0, attentionSequence: 0, attemptedAttentionSequence: 0, readHere: 0,
    });
    return found;
  };
  const needsSync = (e: ChannelReadSyncEntry) =>
    e.desiredSequence > e.acknowledgedSequence || e.attentionSequence > e.attemptedAttentionSequence;
  /** The session and reader a read is asked for, and whether they are still the ones here. */
  const asked = () => {
    const signal = session.signal;
    const reader = options.reader?.();
    return () => !signal.aborted && reader === options.reader?.();
  };
  /** Waits `delayMs`, or less when the session ends or the entry is woken. */
  const wait = (e: ChannelReadSyncEntry, delayMs: number, signal: AbortSignal) => new Promise<void>((resolve) => {
    const done = () => {
      cancelTimer(timer);
      signal.removeEventListener("abort", done);
      e.wake = undefined;
      resolve();
    };
    const timer = scheduleTimer(done, delayMs);
    signal.addEventListener("abort", done);
    e.wake = done;
  });

  async function sync(channelId: string, e: ChannelReadSyncEntry) {
    const stillAsked = asked();
    const { signal } = session;
    let failures = 0;
    let delayMs = 0;
    while (needsSync(e)) {
      await wait(e, delayMs, signal);
      if (!stillAsked() || !needsSync(e)) return;
      const target = e.desiredSequence;
      const result = await options.send(channelId, target).catch(() => undefined);
      // Another session or reader goes on without this one's answers or retries.
      if (!stillAsked()) return;
      if (result && validSequence(result.readSequence)) {
        e.acknowledgedSequence = Math.max(e.acknowledgedSequence, result.readSequence);
        // One acknowledgement reconciles attention for this exposed high-water mark;
        // attention left over belongs to a later message and waits for its exposure.
        e.attemptedAttentionSequence = Math.max(e.attemptedAttentionSequence, target);
        failures = 0;
        delayMs = 0;
        options.onSuccess?.(channelId, result);
      } else {
        // Product errors are surfaced by the caller; this owns only the bounded
        // retry cadence of an idempotent read acknowledgement.
        delayMs = retryDelaysMs[Math.min(failures, retryDelaysMs.length - 1)] ?? 30_000;
        failures += 1;
      }
    }
  }
  const running = new WeakSet<ChannelReadSyncEntry>();
  const start = (channelId: string, e: ChannelReadSyncEntry) => {
    if (running.has(e) || !needsSync(e)) return;
    running.add(e);
    void sync(channelId, e).finally(() => running.delete(e));
  };

  /** A read made on this device: no Hub answer takes its count below it (readCountsFromHub). */
  const noteRead = (channelId: string, sequence: number): void => {
    if (!channelId || !validSequence(sequence)) return;
    const e = entry(channelId);
    e.readHere = Math.max(e.readHere, sequence);
  };

  return {
    observe(channelId: string, readSequence: number | undefined): void {
      if (!validSequence(readSequence)) return;
      const e = entry(channelId);
      e.acknowledgedSequence = Math.max(e.acknowledgedSequence, readSequence);
      if (!needsSync(e)) e.wake?.();
    },
    enqueue(channelId: string, sequence: number, { attentionUnread }: { attentionUnread: boolean }): void {
      if (!channelId || !validSequence(sequence) || sequence <= 0) return;
      const e = entry(channelId);
      e.desiredSequence = Math.max(e.desiredSequence, sequence);
      if (attentionUnread) e.attentionSequence = Math.max(e.attentionSequence, sequence);
      start(channelId, e);
    },
    noteRead,
    /** How far this device has read the Channel since the last reset. */
    readHere: (channelId: string): number => entries.get(channelId)?.readHere ?? 0,
    /**
     * The reader is done with the Channel, read to `sequence`: `send` asks the
     * Hub, and `commit` writes its answer. The answer belongs to the session
     * and reader that asked: a reset or another reader while it is on its way
     * (signed out, another account, even the same one back) and it is written
     * nowhere. `commit` runs in the same step as that check, so nothing queued
     * behind the answer can come between them. Only an answer the Hub gave
     * counts as a read made here.
     */
    async respond<A>(channelId: string, sequence: number, send: () => Promise<A | undefined>,
      commit: (answer: A | undefined) => void): Promise<void> {
      const stillAsked = asked();
      const answer = await send();
      if (!stillAsked()) return;
      if (answer) noteRead(channelId, sequence);
      commit(answer);
    },
    reset(): void {
      session.abort();
      session = new AbortController();
      entries = new Map();
    },
  };
}

function validSequence(value: number | undefined): value is number {
  return value !== undefined && Number.isSafeInteger(value) && value >= 0;
}

/**
 * The read counts the Channels' Hub read state gives. The Hub's answer
 * replaces what the device remembered, but not what it has read since: the
 * Hub's cursor only moves forward, so an answer short of that read was given
 * before the read reached it. A Channel without read state keeps its count, or
 * starts from its message count. The same object comes back when nothing
 * changed.
 */
export function readCountsFromHub(
  current: Record<string, number>,
  channels: readonly { id: string; readSequence?: number; messageCount?: number }[],
  readHere: (channelId: string) => number,
): Record<string, number> {
  let next: Record<string, number> | undefined;
  for (const channel of channels) {
    const known = (next ?? current)[channel.id];
    const count = channel.readSequence !== undefined
      ? Math.max(channel.readSequence, readHere(channel.id))
      : known === undefined ? channel.messageCount : known;
    if (count === undefined || count === known) continue;
    (next ??= { ...current })[channel.id] = count;
  }
  return next ?? current;
}
