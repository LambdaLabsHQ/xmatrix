import { WarmSessionLruPool } from "@/lib/document/warm-session-lru-pool";
import type {
  ChannelBlockYjsSession,
  ChannelBlockYjsSessionInput,
  ChannelBlockYjsUser,
} from "./channel-block-yjs-client";

const DEFAULT_MAX_PARKED_SESSIONS = 6;
const DEFAULT_IDLE_TTL_MS = 120_000;

export interface ChannelBlockYjsPoolAcquireInput {
  readonly channelId: string;
  readonly blockId: string;
  readonly token: string;
  readonly user: ChannelBlockYjsUser;
}

export type ChannelBlockYjsSessionFactory = (input: ChannelBlockYjsSessionInput) => ChannelBlockYjsSession;

export interface ChannelBlockYjsPoolOptions {
  readonly maxParked?: number;
  readonly idleTtlMs?: number;
  readonly createSession?: ChannelBlockYjsSessionFactory;
}

/**
 * Per-timeline bounded LRU keep-alive pool for `ChannelBlockYjsSession`s.
 *
 * Shares `WarmSessionLruPool` with `DocumentSessionPool`: keeps recently edited
 * and speculatively prewarmed block CRDT sessions warm over Cloudflare DO
 * hibernatable WebSockets (zero DO active billing while idle) so re-entering or
 * clicking a prewarmed block attaches `ySyncPlugin` on Frame 0 with 0 RTTs.
 *
 * Keeps `ChannelBlockYjsSession` (`y-prosemirror`, `yjs`, `prosemirror-*`) out
 * of the initial timeline chunk: the factory is injected by lazy `LiveBlockEditor`
 * or loaded dynamically on prewarm.
 */
export class ChannelBlockYjsPool {
  private createSession?: ChannelBlockYjsSessionFactory;
  private scope: { readonly channelId: string; readonly token: string } | null = null;
  private readonly store: WarmSessionLruPool<ChannelBlockYjsSession, { readonly token: string }>;
  private pendingDrainFlush = false;

  constructor(options: ChannelBlockYjsPoolOptions = {}) {
    this.createSession = options.createSession;
    this.store = new WarmSessionLruPool<ChannelBlockYjsSession, { readonly token: string }>({
      maxParked: options.maxParked ?? DEFAULT_MAX_PARKED_SESSIONS,
      idleTtlMs: options.idleTtlMs ?? DEFAULT_IDLE_TTL_MS,
      subscribeEvict: (session, onEvict) => session.onEvict(onEvict),
      onDestroy: (session, _meta, reason) => {
        const drainFlush = reason === "lru" || reason === "ttl"
          ? session.hasPendingFlush
          : reason === "clear"
            ? this.pendingDrainFlush && session.hasPendingFlush
            : reason === "evict"
              ? this.pendingDrainFlush
              : false;
        session.destroy({ drainFlush });
      },
    });
  }

  get parkedSize(): number { return this.store.parkedSize; }
  get activeSize(): number { return this.store.activeSize; }

  setScope(channelId: string | null, token: string | null): void {
    if (!channelId || !token) {
      this.scope = null;
      this.clearParked(true);
      return;
    }
    if (this.scope?.channelId === channelId && this.scope.token === token) return;
    this.scope = { channelId, token };
    this.clearParked(true);
  }

  prewarm(input: ChannelBlockYjsPoolAcquireInput): void {
    this.setScope(input.channelId, input.token);
    if (!this.createSession) {
      void import("./channel-block-yjs-client").then(({ ChannelBlockYjsSession }) => {
        if (!this.createSession) this.createSession = (sessionInput) => new ChannelBlockYjsSession(sessionInput);
        if (this.scope?.channelId === input.channelId && this.scope.token === input.token) {
          this.prewarm(input);
        }
      }).catch(() => undefined);
      return;
    }
    const createSession = this.createSession;
    const key = `${input.channelId}:${input.blockId}`;
    this.store.prewarmIfIdle(key, {
      canReuse: (session, meta) => meta.token === input.token && session.canPark(),
      onEvictStale: () => this.evictParked(key, false),
      createParked: () => {
        const session = createSession({
          channelId: input.channelId,
          blockId: input.blockId,
          token: input.token,
          user: input.user,
          startParked: true,
        });
        session.start();
        return { session, meta: { token: input.token } };
      },
    });
  }

  acquire(
    input: ChannelBlockYjsPoolAcquireInput,
    createSession?: ChannelBlockYjsSessionFactory,
  ): {
    readonly session: ChannelBlockYjsSession;
    readonly reused: boolean;
  } {
    if (createSession && !this.createSession) this.createSession = createSession;
    const factory = createSession ?? this.createSession;
    if (!factory) {
      throw new Error("ChannelBlockYjsPool.acquire requires a session factory");
    }
    this.setScope(input.channelId, input.token);
    return this.store.acquireOrCreate(`${input.channelId}:${input.blockId}`, {
      canReuse: (session, meta) => meta.token === input.token && session.canPark(),
      onReuse: (session) => session.resume(input.user),
      onDiscardStale: (session) => session.destroy({ drainFlush: false }),
      createFresh: () => {
        const session = factory({
          channelId: input.channelId,
          blockId: input.blockId,
          token: input.token,
          user: input.user,
        });
        session.start();
        return session;
      },
    });
  }

  release(
    channelId: string,
    blockId: string,
    token: string,
    session: ChannelBlockYjsSession,
    options?: { readonly drainFlush?: boolean },
  ): void {
    const key = `${channelId}:${blockId}`;
    this.store.deactivate(key, session);
    const scopeMatches = Boolean(this.scope && this.scope.channelId === channelId && this.scope.token === token);
    if (!scopeMatches || !session.canPark() || this.store.hasActive(key)) {
      session.destroy({ drainFlush: options?.drainFlush });
      return;
    }
    session.park();
    this.store.park(key, session, { token });
  }

  evict(channelId: string, blockId: string, options?: { readonly drainFlush?: boolean }): void {
    this.evictParked(`${channelId}:${blockId}`, Boolean(options?.drainFlush));
  }

  destroyAll(options?: { readonly drainFlush?: boolean }): void {
    this.scope = null;
    this.clearParked(Boolean(options?.drainFlush));
    this.store.clearActive();
  }

  private clearParked(drainFlush: boolean): void {
    this.pendingDrainFlush = drainFlush;
    try {
      this.store.clearParked();
    } finally {
      this.pendingDrainFlush = false;
    }
  }

  private evictParked(key: string, drainFlush: boolean): void {
    this.pendingDrainFlush = drainFlush;
    try {
      this.store.evict(key, "evict");
    } finally {
      this.pendingDrainFlush = false;
    }
  }
}
