import {
  ChannelBlockYjsSession,
  type ChannelBlockYjsSessionInput,
  type ChannelBlockYjsUser,
} from "./channel-block-yjs-client";

const DEFAULT_MAX_PARKED_SESSIONS = 6;
const DEFAULT_IDLE_TTL_MS = 120_000;

export interface ChannelBlockYjsPoolAcquireInput {
  readonly channelId: string;
  readonly blockId: string;
  readonly token: string;
  readonly user: ChannelBlockYjsUser;
}

export interface ChannelBlockYjsPoolOptions {
  readonly maxParked?: number;
  readonly idleTtlMs?: number;
  readonly createSession?: (input: ChannelBlockYjsSessionInput) => ChannelBlockYjsSession;
}

interface ParkedSessionEntry {
  readonly session: ChannelBlockYjsSession;
  readonly token: string;
  readonly unsubEvict: () => void;
  timer: ReturnType<typeof setTimeout> | null;
}

function poolKeyOf(channelId: string, blockId: string): string {
  return `${channelId}:${blockId}`;
}

/**
 * Per-timeline bounded LRU keep-alive pool for `ChannelBlockYjsSession`s.
 *
 * Keeps recently edited and speculatively prewarmed block CRDT sessions warm
 * over Cloudflare DO hibernatable WebSockets (zero DO active billing while
 * idle) so re-entering or clicking a prewarmed block attaches `ySyncPlugin`
 * on Frame 0 with 0 RTTs and 0ms latency.
 *
 * Strictly scoped to one `(channelId, token)` at a time with zero module-level
 * state: switching channels, rotating tokens, recalls/deletes, or unmounting
 * cleanly evicts and drains every parked socket.
 */
export class ChannelBlockYjsPool {
  private readonly maxParked: number;
  private readonly idleTtlMs: number;
  private readonly createSession: (input: ChannelBlockYjsSessionInput) => ChannelBlockYjsSession;

  private scope: { readonly channelId: string; readonly token: string } | null = null;
  private readonly active = new Map<string, ChannelBlockYjsSession>();
  private readonly parked = new Map<string, ParkedSessionEntry>();

  constructor(options: ChannelBlockYjsPoolOptions = {}) {
    this.maxParked = Math.max(1, options.maxParked ?? DEFAULT_MAX_PARKED_SESSIONS);
    this.idleTtlMs = Math.max(1_000, options.idleTtlMs ?? DEFAULT_IDLE_TTL_MS);
    this.createSession = options.createSession ?? ((input) => new ChannelBlockYjsSession(input));
  }

  get parkedSize(): number {
    return this.parked.size;
  }

  get activeSize(): number {
    return this.active.size;
  }

  /** Updates the active `(channelId, token)` scope, draining parked sessions from previous channels/tokens. */
  setScope(channelId: string | null, token: string | null): void {
    if (!channelId || !token) {
      this.scope = null;
      this.clearParked({ drainFlush: true });
      return;
    }
    if (this.scope && this.scope.channelId === channelId && this.scope.token === token) {
      return;
    }
    this.scope = { channelId, token };
    this.clearParked({ drainFlush: true });
  }

  /**
   * Silently prewarms a block's CRDT session (e.g. on `pointerdown` or debounced hover)
   * without publishing any local awareness cursor until `acquire()` resumes it.
   */
  prewarm(input: ChannelBlockYjsPoolAcquireInput): void {
    this.setScope(input.channelId, input.token);
    const key = poolKeyOf(input.channelId, input.blockId);
    if (this.active.has(key)) return;
    const existing = this.parked.get(key);
    if (existing) {
      if (existing.token === input.token && existing.session.canPark()) {
        this.touchParked(key, existing);
        return;
      }
      this.removeParked(key, { destroy: true, drainFlush: false });
    }
    const session = this.createSession({
      channelId: input.channelId,
      blockId: input.blockId,
      token: input.token,
      user: input.user,
      startParked: true,
    });
    this.insertParked(key, session, input.token);
    session.start();
  }

  /**
   * Acquires a live CRDT session for an opening `LiveBlockEditor`, reusing a warm
   * parked/prewarmed session whenever available or starting a fresh one otherwise.
   */
  acquire(input: ChannelBlockYjsPoolAcquireInput): {
    readonly session: ChannelBlockYjsSession;
    readonly reused: boolean;
  } {
    this.setScope(input.channelId, input.token);
    const key = poolKeyOf(input.channelId, input.blockId);
    const parkedEntry = this.parked.get(key);
    if (parkedEntry) {
      this.detachParkedEntry(key, parkedEntry);
      if (parkedEntry.token === input.token && parkedEntry.session.canPark()) {
        parkedEntry.session.resume(input.user);
        this.active.set(key, parkedEntry.session);
        return { session: parkedEntry.session, reused: true };
      }
      parkedEntry.session.destroy({ drainFlush: false });
    }
    const session = this.createSession({
      channelId: input.channelId,
      blockId: input.blockId,
      token: input.token,
      user: input.user,
    });
    this.active.set(key, session);
    session.start();
    return { session, reused: false };
  }

  /**
   * Returns a session when its `LiveBlockEditor` unmounts: healthy sessions matching
   * the current scope park in the LRU pool for 0ms re-entry (while any in-flight
   * `FLUSH` completes cleanly over the open socket); others destroy immediately.
   */
  release(
    channelId: string,
    blockId: string,
    token: string,
    session: ChannelBlockYjsSession,
    options?: { readonly drainFlush?: boolean },
  ): void {
    const key = poolKeyOf(channelId, blockId);
    if (this.active.get(key) === session) {
      this.active.delete(key);
    }
    const scopeMatches = Boolean(
      this.scope && this.scope.channelId === channelId && this.scope.token === token,
    );
    if (!scopeMatches || !session.canPark() || this.active.has(key)) {
      session.destroy({ drainFlush: options?.drainFlush });
      return;
    }
    session.park();
    this.insertParked(key, session, token);
  }

  /** Evicts a specific block from the warm pool (e.g. before a merge-with-previous override or recall). */
  evict(channelId: string, blockId: string, options?: { readonly drainFlush?: boolean }): void {
    const key = poolKeyOf(channelId, blockId);
    this.removeParked(key, { destroy: true, drainFlush: Boolean(options?.drainFlush) });
  }

  /** Destroys all parked sessions (called on timeline unmount). */
  destroyAll(options?: { readonly drainFlush?: boolean }): void {
    this.scope = null;
    this.clearParked({ drainFlush: Boolean(options?.drainFlush) });
    this.active.clear();
  }

  private clearParked(options: { readonly drainFlush: boolean }): void {
    for (const [key, entry] of Array.from(this.parked.entries())) {
      this.removeParked(key, {
        destroy: true,
        drainFlush: options.drainFlush && entry.session.hasPendingFlush,
      });
    }
  }

  private insertParked(key: string, session: ChannelBlockYjsSession, token: string): void {
    if (this.parked.has(key)) {
      this.removeParked(key, { destroy: true, drainFlush: false });
    }
    const unsubEvict = session.onEvict(() => {
      if (this.parked.get(key)?.session === session) {
        this.removeParked(key, { destroy: false, drainFlush: false });
      }
    });
    const entry: ParkedSessionEntry = {
      session,
      token,
      unsubEvict,
      timer: this.armIdleTimer(key, session),
    };
    this.parked.set(key, entry);
    while (this.parked.size > this.maxParked) {
      const oldestKey = this.parked.keys().next().value;
      if (oldestKey === undefined || oldestKey === key) break;
      const oldest = this.parked.get(oldestKey);
      this.removeParked(oldestKey, { destroy: true, drainFlush: Boolean(oldest?.session.hasPendingFlush) });
    }
  }

  private touchParked(key: string, entry: ParkedSessionEntry): void {
    if (entry.timer !== null) clearTimeout(entry.timer);
    entry.timer = this.armIdleTimer(key, entry.session);
    // Refresh LRU order.
    this.parked.delete(key);
    this.parked.set(key, entry);
  }

  private armIdleTimer(key: string, session: ChannelBlockYjsSession): ReturnType<typeof setTimeout> {
    const timer = setTimeout(() => {
      const current = this.parked.get(key);
      if (current && current.session === session) {
        this.removeParked(key, { destroy: true, drainFlush: session.hasPendingFlush });
      }
    }, this.idleTtlMs);
    (timer as unknown as { unref?: () => void }).unref?.();
    return timer;
  }

  private detachParkedEntry(key: string, entry: ParkedSessionEntry): void {
    this.parked.delete(key);
    if (entry.timer !== null) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
    entry.unsubEvict();
  }

  private removeParked(
    key: string,
    options: { readonly destroy: boolean; readonly drainFlush: boolean },
  ): void {
    const entry = this.parked.get(key);
    if (!entry) return;
    this.detachParkedEntry(key, entry);
    if (options.destroy) {
      entry.session.destroy({ drainFlush: options.drainFlush });
    }
  }
}
