import { LazyFactorySlot, WarmSessionLruPool } from "@/lib/document/warm-session-lru-pool";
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

export interface ChannelBlockYjsPoolCommittedEvent {
  readonly channelId: string;
  readonly blockId: string;
  readonly body: string;
  readonly entityVersion: number;
}

export interface ChannelBlockYjsPoolRejectedEvent {
  readonly channelId: string;
  readonly blockId: string;
  readonly code: string;
  readonly message: string;
  readonly settledRecoveryOpIds?: readonly string[];
  readonly rejectedIncomingBody?: string;
  readonly baseBody?: string;
  readonly currentBody?: string;
}

export interface ChannelBlockYjsPoolOptions {
  readonly maxParked?: number;
  readonly idleTtlMs?: number;
  readonly createSession?: ChannelBlockYjsSessionFactory;
  /**
   * Optional channel-level commit observer attached persistently to every
   * pooled session (survives `park()` and `destroy({ drainFlush: true })`) so
   * Read mode projects committed CRDT checkpoints directly from one store.
   */
  readonly onSessionCommitted?: (event: ChannelBlockYjsPoolCommittedEvent) => void;
  /**
   * Persistent observer for unicast CRDT save rejections (e.g. late `409` arriving
   * after blur-close while `draining`) so only the initiating tab preserves its rejected draft.
   */
  readonly onSessionRejected?: (event: ChannelBlockYjsPoolRejectedEvent) => void;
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
  private readonly sessionFactory: LazyFactorySlot<ChannelBlockYjsSessionFactory>;
  private readonly onSessionCommitted?: (event: ChannelBlockYjsPoolCommittedEvent) => void;
  private readonly onSessionRejected?: (event: ChannelBlockYjsPoolRejectedEvent) => void;
  private scope: { readonly channelId: string; readonly token: string } | null = null;
  private readonly store: WarmSessionLruPool<
    ChannelBlockYjsSession,
    { readonly token: string },
    { readonly drainFlush?: boolean }
  >;

  constructor(options: ChannelBlockYjsPoolOptions = {}) {
    this.onSessionCommitted = options.onSessionCommitted;
    this.onSessionRejected = options.onSessionRejected;
    this.sessionFactory = new LazyFactorySlot(
      options.createSession,
      () => import("./channel-block-yjs-client").then(({ ChannelBlockYjsSession }) => (input) => new ChannelBlockYjsSession(input)),
    );
    this.store = new WarmSessionLruPool<
      ChannelBlockYjsSession,
      { readonly token: string },
      { readonly drainFlush?: boolean }
    >({
      maxParked: options.maxParked ?? DEFAULT_MAX_PARKED_SESSIONS,
      idleTtlMs: options.idleTtlMs ?? DEFAULT_IDLE_TTL_MS,
      subscribeEvict: (session, onEvict) => session.onEvict(onEvict),
      onDestroy: (session, _meta, reason, destroyOptions) => {
        const drainFlush = reason === "lru" || reason === "ttl"
          ? session.hasPendingFlush
          : reason === "clear"
            ? Boolean(destroyOptions?.drainFlush) && session.hasPendingFlush
            : reason === "evict"
              ? Boolean(destroyOptions?.drainFlush)
              : false;
        session.destroy({ drainFlush });
      },
    });
  }

  get parkedSize(): number { return this.store.parkedSize; }
  get activeSize(): number { return this.store.activeSize; }

  private attachCommitForwarder(channelId: string, blockId: string, session: ChannelBlockYjsSession): void {
    const forwardCommitted = this.onSessionCommitted;
    const forwardRejected = this.onSessionRejected;
    if ((!forwardCommitted && !forwardRejected) || typeof session.onPersistent !== "function") return;
    session.onPersistent((event) => {
      if (event.type === "committed" && forwardCommitted) {
        forwardCommitted({
          channelId,
          blockId,
          body: event.body,
          entityVersion: event.entityVersion,
        });
      } else if (
        event.type === "error"
        && forwardRejected
        && (event.rejectedIncomingBody !== undefined || (event.settledRecoveryOpIds && event.settledRecoveryOpIds.length > 0))
      ) {
        forwardRejected({
          channelId,
          blockId,
          code: event.code,
          message: event.message,
          ...(event.settledRecoveryOpIds ? { settledRecoveryOpIds: event.settledRecoveryOpIds } : {}),
          ...(event.rejectedIncomingBody !== undefined ? { rejectedIncomingBody: event.rejectedIncomingBody } : {}),
          ...(event.baseBody !== undefined ? { baseBody: event.baseBody } : {}),
          ...(event.currentBody !== undefined ? { currentBody: event.currentBody } : {}),
        });
      }
    });
  }

  setScope(channelId: string | null, token: string | null): void {
    if (!channelId || !token) {
      this.scope = null;
      this.store.destroyActive({ drainFlush: true });
      this.store.clearParked({ drainFlush: true });
      return;
    }
    if (this.scope?.channelId === channelId && this.scope.token === token) return;
    const channelChanged = this.scope !== null && this.scope.channelId !== channelId;
    this.scope = { channelId, token };
    if (channelChanged) {
      this.store.destroyActive({ drainFlush: true });
    }
    this.store.clearParked({ drainFlush: true });
  }

  prewarm(input: ChannelBlockYjsPoolAcquireInput): void {
    this.setScope(input.channelId, input.token);
    this.sessionFactory.withFactory(
      (createSession) => {
        const key = `${input.channelId}:${input.blockId}`;
        this.store.prewarmIfIdle(key, {
          canReuse: (session, meta) => meta.token === input.token && session.canPark(),
          onEvictStale: () => this.store.evict(key, "evict", { drainFlush: false }),
          createParked: () => {
            const session = createSession({
              channelId: input.channelId,
              blockId: input.blockId,
              token: input.token,
              user: input.user,
              startParked: true,
            });
            this.attachCommitForwarder(input.channelId, input.blockId, session);
            session.start();
            return { session, meta: { token: input.token } };
          },
        });
      },
      () => this.scope?.channelId === input.channelId && this.scope.token === input.token,
    );
  }

  acquire(
    input: ChannelBlockYjsPoolAcquireInput,
    createSession?: ChannelBlockYjsSessionFactory,
  ): {
    readonly session: ChannelBlockYjsSession;
    readonly reused: boolean;
  } {
    const factory = this.sessionFactory.resolve(createSession, "ChannelBlockYjsPool.acquire requires a session factory");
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
        this.attachCommitForwarder(input.channelId, input.blockId, session);
        session.start();
        return session;
      },
      meta: { token: input.token },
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
    if (this.store.deactivate(key, session) > 0) return;
    const scopeMatches = Boolean(this.scope && this.scope.channelId === channelId && this.scope.token === token);
    if (!scopeMatches || !session.canPark() || this.store.hasActive(key)) {
      session.destroy({ drainFlush: options?.drainFlush });
      return;
    }
    session.park();
    this.store.park(key, session, { token });
  }

  evict(channelId: string, blockId: string, options?: { readonly drainFlush?: boolean }): void {
    this.store.evict(`${channelId}:${blockId}`, "evict", { drainFlush: Boolean(options?.drainFlush) });
  }

  destroyAll(options?: { readonly drainFlush?: boolean }): void {
    this.scope = null;
    this.store.destroyActive({ drainFlush: Boolean(options?.drainFlush) });
    this.store.clearParked({ drainFlush: Boolean(options?.drainFlush) });
  }
}
