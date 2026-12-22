import { blockSessionCrdtReconnectAction } from "@xmatrix/core-mbt";
import {
  DEFAULT_HUB_URL,
  PAGE_DOCUMENT_FRAGMENT,
  PAGE_MESSAGE_AWARENESS,
  PAGE_MESSAGE_NOTICE,
  PAGE_MESSAGE_SYNC,
  PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE,
  PAGE_SESSION_SUBPROTOCOL_PREFIX,
  WEB_PROXY_ROUTES,
  normalizeHubUrl,
  parsePageSessionNotice,
} from "@xmatrix/protocol";
import * as decoding from "lib0/decoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { ReconnectingSocket } from "@/lib/connectivity/reconnecting-socket";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { hubPage, type PageSessionNotice } from "./page-client";
import { createInboundSyncDeferBuffer, encodePageAwareness, encodePageSync, readPageSyncReply } from "./page-sync-codec";

/** The page session protocol this editor speaks: the page as a document. */
const PAGE_SESSION_PROTOCOL = PAGE_SESSION_SUBPROTOCOL_PREFIX;

function hubSocketUrl(socketPath: string): string {
  const url = new URL(socketPath, normalizeHubUrl(process.env.NEXT_PUBLIC_XMATRIX_HUB_URL || DEFAULT_HUB_URL));
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

/**
 * The browser side of a page's live session: a Yjs document and awareness
 * kept in sync with the page's session object over a ticketed WebSocket,
 * reconnecting with backoff until closed or refused.
 */
const PAGE_TICKET_TIMEOUT_MS = 15_000;
/**
 * The Hub answers this text frame itself (a WebSocket auto-response), without
 * waking the page's Durable Object, so a dead socket is found in seconds at no
 * cost. Only a Hub whose ticket names it is pinged.
 */
const PAGE_SESSION_PING = "ping";
const PAGE_HEARTBEAT_INTERVAL_MS = 25_000;
const PAGE_HEARTBEAT_TIMEOUT_MS = 10_000;

/** A new page whose making failed is tried again on a write at least this much later. */
const PAGE_MAKE_RETRY_MS = 2_000;
/** A new page left while it is being made has this long to take what was written since. */
const PAGE_LEAVE_FLUSH_MS = 15_000;

export class PageLiveSession {
  readonly doc = new Y.Doc();
  /** The page; null while it is a new page nobody has written on yet, which exists only here. */
  pageId: string | null;
  private making: Promise<string> | null = null;
  /** The creation snapshot has not yet received the rest of this document over sync. */
  private madeHandoffPending = false;
  private retryAt = 0;
  private reached = false;
  /** Left while being made: it closes once what was written since has reached the made page. */
  private leaving = false;
  private leaveFlushTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;
  private parked: boolean;
  private accessRevoked = false;
  private lineageReset = false;
  private awaitingEpochCheck = false;
  private docEpoch: string | null = null;
  private hasUncommittedLocalEdits = false;
  private isComposingGate: (() => boolean) | null = null;
  private composingDeferredUpdates: Uint8Array[] = [];
  private readonly inboundDefer = createInboundSyncDeferBuffer();
  private activeFrameReceiver: ((data: Uint8Array) => void) | null = null;
  private user: { id?: string; name: string; color: string };
  /** The page's document (docs/design/pages-live-document.md §4.1), which the editor binds. */
  readonly fragment = this.doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  canEdit = false;
  synced = false;
  /** Monotonic flag: stays true across transient disconnects so reopening a parked offline session never hides the live editor behind stale static HTML. */
  hasSyncedOnce = false;
  connected = false;
  headRevision: number | null = null;
  private token: string;
  /** Sockets whose Hub answers the text heartbeat, from the ticket it issued. */
  private readonly heartbeatSockets = new WeakSet<WebSocket>();
  private readonly connection: ReconnectingSocket;
  private readonly listeners = new Set<(notice: PageSessionNotice | { type: "status"; connected: boolean }) => void>();

  constructor(private readonly input: {
    spaceId: string;
    pageId: string | null;
    token: string;
    user: { id?: string; name: string; color: string };
    /**
     * When true, opens and syncs the document silently without publishing local
     * awareness until `resume()` is called (used by `DocumentSessionPool` hover prewarm).
     */
    startParked?: boolean;
    /**
     * For a new page: makes it from this document as it stands (its Yjs state), when this person
     * first writes on it. Like copy-on-write, nothing is kept until then.
     */
    make?: (document: Uint8Array) => Promise<{ pageId: string; seeded: boolean }>;
  }) {
    this.token = input.token;
    this.pageId = input.pageId;
    this.user = input.user;
    this.parked = Boolean(input.startParked);
    // A new page starts directly as a materialized h1 document (not a <p> that later
    // morphs into <h1> via setNodeMarkup) so there is only ONE state from frame 0
    // and zero DOM node replacement mid-typing. Seeded with origin === this so an
    // untouched page never triggers `make()`.
    if (this.pageId === null && this.fragment.length === 0) {
      this.doc.transact(() => {
        const title = new Y.XmlElement("heading");
        // y-prosemirror stores numeric node attrs directly on Y.XmlElement (its .d.ts only types string).
        (title as unknown as { setAttribute(name: string, value: unknown): void }).setAttribute("level", 1);
        this.fragment.insert(0, [title]);
      }, this);
    }
    if (this.parked) {
      this.awareness.setLocalState(null);
    } else {
      this.awareness.setLocalStateField("user", { ...this.user, kind: "user" });
    }
    this.doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === this) return;
      if (this.isComposingGate?.()) {
        this.composingDeferredUpdates.push(update);
        return;
      }
      this.sendLocalDocUpdate(update);
    });
    this.awareness.on(
      "update",
      ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
        if (origin === this) return;
        if (this.parked && origin !== "park") return;
        const changed = [...added, ...updated, ...removed];
        this.send(encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed)));
      },
    );
    this.connection = new ReconnectingSocket({
      open: () => this.open(),
      onOpen: (socket) => {
        this.reached = true;
        this.connected = true;
        const startVerifiedSync = () => {
          this.awaitingEpochCheck = false;
          this.activeFrameReceiver = (data) => this.receiveVerified(data);
          socket.send(encodePageSync((encoder) => syncProtocol.writeSyncStep1(encoder, this.doc)));
          if (!this.parked) {
            socket.send(encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID])));
          }
        };
        if (!this.hasSyncedOnce) {
          startVerifiedSync();
        } else {
          // Reconnecting with an existing local Y.Doc lineage: block BOTH inbound sync
          // and outbound local updates until Hub's `session` notice passes Z3
          // `blockSessionCrdtReconnectAction`.
          this.awaitingEpochCheck = true;
          const bufferedSyncFrames: Uint8Array[] = [];
          this.activeFrameReceiver = (data) => {
            const decoder = decoding.createDecoder(data);
            const type = decoding.readVarUint(decoder);
            if (type === PAGE_MESSAGE_SYNC) {
              bufferedSyncFrames.push(data);
              return;
            }
            if (type === PAGE_MESSAGE_AWARENESS) {
              awarenessProtocol.applyAwarenessUpdate(this.awareness, decoding.readVarUint8Array(decoder), this);
              return;
            }
            if (type === PAGE_MESSAGE_NOTICE) {
              const notice = parsePageSessionNotice(decoding.readVarString(decoder));
              if (!notice) return;
              if (notice.type === "session-reset") {
                this.triggerLineageReset(notice.reason, notice.docEpoch);
                return;
              }
              if (notice.type === "session") {
                const serverEpoch = typeof notice.docEpoch === "string" && notice.docEpoch.length > 0
                  ? notice.docEpoch
                  : null;
                const action = blockSessionCrdtReconnectAction(
                  true,
                  serverEpoch !== null,
                  serverEpoch !== null && this.docEpoch !== null && serverEpoch === this.docEpoch,
                );
                if (action === "reset_epoch") {
                  this.triggerLineageReset("crdt_lineage_mismatch", serverEpoch ?? undefined);
                  return;
                }
                this.docEpoch = serverEpoch;
                this.canEdit = notice.canEdit;
                this.headRevision = notice.headRevision;
                this.emit(notice);
                startVerifiedSync();
                for (const frame of bufferedSyncFrames.splice(0)) {
                  this.receiveVerified(frame);
                }
                return;
              }
              this.applyNonSessionNotice(notice);
            }
          };
        }
        this.emit({ type: "status", connected: true });
      },
      onMessage: (_socket, event) => {
        if (event.data instanceof ArrayBuffer) this.activeFrameReceiver?.(new Uint8Array(event.data));
      },
      onDown: () => {
        this.activeFrameReceiver = null;
        this.awaitingEpochCheck = false;
        this.connected = false;
        this.synced = false;
        awarenessProtocol.removeAwarenessStates(
          this.awareness,
          [...this.awareness.getStates().keys()].filter((id) => id !== this.doc.clientID),
          this,
        );
        this.emit({ type: "status", connected: false });
      },
      onClose: (event) => {
        if (event.code === PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE) {
          this.triggerLineageReset();
          return "stop";
        }
        // Access revoked (4003) or the page removed (4004): there is nothing to reconnect to.
        if (event.code !== 4003 && event.code !== 4004) return "reconnect";
        this.awaitingEpochCheck = false;
        this.synced = false;
        this.hasSyncedOnce = false;
        this.accessRevoked = true;
        this.emit({ type: "access", canRead: false });
        return "stop";
      },
      heartbeat: {
        intervalMs: PAGE_HEARTBEAT_INTERVAL_MS,
        timeoutMs: PAGE_HEARTBEAT_TIMEOUT_MS,
        ping: (socket) => socket.send(PAGE_SESSION_PING),
        supported: (socket) => this.heartbeatSockets.has(socket),
      },
      backoff: { baseMs: 500, maxMs: 30_000 },
    });
    if (this.pageId !== null) this.connection.start();
  }

  /**
   * Edits are on their way, not stuck offline: the page is being made, or its session has not been
   * reached yet since it was.
   */
  get underway(): boolean {
    return !this.reached;
  }

  get isParked(): boolean {
    return this.parked;
  }

  /** Active server CRDT lineage epoch confirmed on this session, or null before handshake. */
  get currentDocEpoch(): string | null {
    return this.docEpoch;
  }

  /** True while local Y.Doc edits have not yet been confirmed by an authoritative Hub commit. */
  get hasPendingLocalEdits(): boolean {
    return this.hasUncommittedLocalEdits;
  }

  /** True only when outbound Yjs sync/update bytes are safe to transmit on the verified epoch. */
  private canTransmitSync(): boolean {
    return this.connected && !this.awaitingEpochCheck && !this.lineageReset && !this.accessRevoked;
  }

  /** True while this session is healthy and eligible to stay parked in `DocumentSessionPool`. */
  canPark(): boolean {
    return !this.destroyed
      && !this.leaving
      && !this.accessRevoked
      && !this.lineageReset
      && this.pageId !== null
      && this.making === null
      && !this.madeHandoffPending;
  }

  /**
   * Parks this session in the warm pool: clears local presence so collaborators never
   * see a ghost cursor while keeping the synced `Y.Doc` and hibernatable socket alive.
   */
  park(): void {
    if (this.destroyed || this.parked) return;
    this.isComposingGate = null;
    this.inboundDefer.setGate(null);
    this.flushComposingUpdates();
    this.flushDeferredInbound();
    this.parked = true;
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "park");
  }

  /** Resumes a parked or prewarmed session for an active editor and publishes local awareness. */
  resume(user?: { id?: string; name: string; color: string }): void {
    if (this.destroyed) return;
    if (user) this.user = user;
    this.parked = false;
    this.awareness.setLocalState({
      ...this.awareness.getLocalState(),
      user: { ...this.user, kind: "user" },
    });
  }

  /** Updates local awareness user metadata in place without tearing down the live Y.Doc session. */
  updateUser(user: { id?: string; name: string; color: string }): void {
    if (this.destroyed) return;
    if (this.user.id === user.id && this.user.name === user.name && this.user.color === user.color) return;
    this.user = user;
    if (!this.parked) {
      this.awareness.setLocalStateField("user", { ...this.user, kind: "user" });
    }
  }

  /**
   * Makes the new page this document is the start of, once, and resolves to its id. After a failure
   * a write tries again, at most every PAGE_MAKE_RETRY_MS.
   */
  make(): Promise<string> {
    if (this.pageId !== null) return Promise.resolve(this.pageId);
    if (!this.making) {
      this.making = this.input.make!(Y.encodeStateAsUpdate(this.doc)).then(({ pageId, seeded }) => {
        this.pageId = pageId;
        this.madeHandoffPending = seeded;
        if (this.destroyed) return pageId;
        if (!this.leaving) this.emit({ type: "made", pageId, seeded });
        if (seeded) this.connection.start();
        else if (this.leaving) this.close();
        return pageId;
      }, (cause: unknown) => {
        this.making = null;
        this.retryAt = Date.now() + PAGE_MAKE_RETRY_MS;
        throw cause;
      });
    }
    return this.making;
  }

  /**
   * A renewed token only matters for the next ticket. The document stays: it
   * holds edits the Hub may not have yet, and sync sends them on reconnect.
   */
  setToken(token: string): void {
    this.token = token;
  }

  on(listener: (notice: PageSessionNotice | { type: "status"; connected: boolean }) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(notice: PageSessionNotice | { type: "status"; connected: boolean }): void {
    for (const listener of this.listeners) listener(notice);
  }

  private triggerLineageReset(reason?: string, docEpoch?: string): void {
    if (this.lineageReset) return;
    this.lineageReset = true;
    this.awaitingEpochCheck = false;
    this.synced = false;
    this.inboundDefer.clear();
    this.connection.stop();
    this.emit({
      type: "session-reset",
      ...(reason ? { reason } : {}),
      ...(docEpoch ? { docEpoch } : {}),
    });
  }

  private send(data: Uint8Array): void {
    const socket = this.connection.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(data);
  }

  private async open(): Promise<WebSocket> {
    // From the Hub straight when it answers this page, as the socket itself is (lib/query/hub-read.ts).
    const session = await xmatrixHubRead<{
      protocol: string;
      socketPath: string;
      canEdit: boolean;
      heartbeat?: string;
    }>({
      hubPath: hubPage(this.input.spaceId, this.pageId!, "live"),
      webUrl: WEB_PROXY_ROUTES.space_page_live(this.input.spaceId, this.pageId!),
      token: this.token,
      method: "POST",
      body: { document: PAGE_DOCUMENT_FRAGMENT },
      // A ticket request stuck on a dead connection must not stop every later attempt.
      signal: AbortSignal.timeout(PAGE_TICKET_TIMEOUT_MS),
    });
    // A Hub from before pages were documents keeps markdown text; joining it
    // would show an empty document. Wait for the Hub that serves this editor.
    if (!session.protocol.startsWith(PAGE_SESSION_PROTOCOL)) {
      this.emit({ type: "error", code: "page_server_outdated" });
      throw new Error("page_server_outdated");
    }
    this.canEdit = session.canEdit;
    this.emit({ type: "access", canEdit: session.canEdit });
    const socket = new WebSocket(hubSocketUrl(session.socketPath), session.protocol);
    socket.binaryType = "arraybuffer";
    if (session.heartbeat === PAGE_SESSION_PING) this.heartbeatSockets.add(socket);
    return socket;
  }

  /** Buffers L0 mid-IME Y.Doc updates until composition settles, preventing uncommitted pinyin from hitting Hub or creating pages. */
  bindComposingGate(isComposing: (() => boolean) | null): void {
    this.isComposingGate = isComposing;
    if (!isComposing) this.flushComposingUpdates();
  }

  /**
   * Buffers inbound remote Yjs sync/awareness frames while the local user is actively
   * composing, typing, or dictating so remote AI edits never trigger mid-input DOM
   * replacement or cancel mobile voice dictation.
   */
  bindInboundDeferGate(shouldDefer: (() => boolean) | null): void {
    this.inboundDefer.setGate(shouldDefer);
    if (!shouldDefer || !shouldDefer()) this.flushDeferredInbound();
  }

  flushComposingUpdates(): void {
    if (this.composingDeferredUpdates.length > 0 && !this.isComposingGate?.()) {
      const merged = this.composingDeferredUpdates.length === 1
        ? this.composingDeferredUpdates[0]!
        : Y.mergeUpdates(this.composingDeferredUpdates);
      this.composingDeferredUpdates = [];
      this.sendLocalDocUpdate(merged);
    }
    this.flushDeferredInbound();
  }

  /** Applies buffered inbound remote sync & awareness frames once active input settles. */
  flushDeferredInbound(): void {
    this.inboundDefer.drain({
      canApply: () => !this.destroyed && !this.lineageReset,
      applySyncFrame: (frame) => this.receiveVerified(frame),
      applyAwareness: (update) => awarenessProtocol.applyAwarenessUpdate(this.awareness, update, this),
    });
  }

  private sendLocalDocUpdate(update: Uint8Array): void {
    this.hasUncommittedLocalEdits = true;
    // Block outbound Yjs updates during reconnect epoch verification so old-lineage bytes
    // can never contaminate a reset Hub Y.Doc; SyncStep1 reconciles once the epoch is verified.
    if (this.canTransmitSync()) {
      this.send(encodePageSync((encoder) => syncProtocol.writeUpdate(encoder, update)));
    }
    // This person's own edit, for the page's "Saving… / Saved" line.
    this.emit({ type: "local-edit" });
    if (this.pageId === null && Date.now() >= this.retryAt) void this.make().catch(() => undefined);
  }

  private applyNonSessionNotice(notice: PageSessionNotice): void {
    if (notice.type === "committed") {
      this.headRevision = notice.headRevision;
      this.hasUncommittedLocalEdits = false;
    }
    if (notice.type === "access") {
      if (typeof notice.canEdit === "boolean") this.canEdit = notice.canEdit;
      if (notice.canRead === false) {
        this.synced = false;
        this.hasSyncedOnce = false;
        this.accessRevoked = true;
      }
    }
    this.emit(notice);
  }

  private receiveVerified(data: Uint8Array): void {
    const decoder = decoding.createDecoder(data);
    const type = decoding.readVarUint(decoder);
    if (type === PAGE_MESSAGE_SYNC) {
      if (this.inboundDefer.deferSyncFrameIfNeeded(decoder, data, this.synced)) return;
      const { kind, reply } = readPageSyncReply(decoder, this.doc, this);
      if (kind === syncProtocol.messageYjsSyncStep2 && !this.synced) {
        this.synced = true;
        this.hasSyncedOnce = true;
        // Backoff resets once the session really works, not when a socket
        // opens: a restarting Durable Object accepts and then closes at once.
        this.connection.markHealthy();
        this.emit({ type: "synced" });
      }
      if (reply && this.canTransmitSync()) this.send(reply);
      // Its answer to the session's first sync message carries what was written here since the page was made.
      if (kind === syncProtocol.messageYjsSyncStep1) this.madeHandoffPending = false;
      if (this.leaving && kind === syncProtocol.messageYjsSyncStep1) this.close();
    } else if (type === PAGE_MESSAGE_AWARENESS) {
      const update = decoding.readVarUint8Array(decoder);
      if (this.inboundDefer.deferAwarenessIfNeeded(update, this.synced)) return;
      awarenessProtocol.applyAwarenessUpdate(this.awareness, update, this);
    } else if (type === PAGE_MESSAGE_NOTICE) {
      const notice = parsePageSessionNotice(decoding.readVarString(decoder));
      if (!notice) return;
      if (notice.type === "session-reset") {
        this.triggerLineageReset(notice.reason, notice.docEpoch);
        return;
      }
      if (notice.type === "session") {
        if (typeof notice.docEpoch === "string" && notice.docEpoch.length > 0) {
          if (this.docEpoch !== null && this.docEpoch !== notice.docEpoch) {
            this.triggerLineageReset("crdt_lineage_mismatch", notice.docEpoch);
            return;
          }
          this.docEpoch = notice.docEpoch;
        }
        this.canEdit = notice.canEdit;
        this.headRevision = notice.headRevision;
      }
      this.applyNonSessionNotice(notice);
    }
  }

  destroy(): void {
    // Leaving after creation but before its first sync must hand over the later edits too.
    const making = this.pageId === null || this.madeHandoffPending ? this.making : null;
    if (making) {
      if (this.leaving) return;
      this.leaving = true;
      this.leaveFlushTimer = setTimeout(() => this.close(), PAGE_LEAVE_FLUSH_MS);
      making.catch(() => this.close());
      return;
    }
    this.close();
  }

  private close(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.isComposingGate = null;
    this.inboundDefer.setGate(null);
    this.inboundDefer.clear();
    if (this.leaveFlushTimer !== null) {
      clearTimeout(this.leaveFlushTimer);
      this.leaveFlushTimer = null;
    }
    // Clear `parked` before removing local awareness so any residual local state
    // is never swallowed by the parked-session awareness guard while closing.
    this.parked = false;
    // Tell the others this person left while the socket is still up.
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
    this.listeners.clear();
    this.connection.stop();
    this.awareness.destroy();
    this.doc.destroy();
  }
}
