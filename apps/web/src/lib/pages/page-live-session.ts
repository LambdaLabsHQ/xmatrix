import {
  DEFAULT_HUB_URL,
  PAGE_DOCUMENT_FRAGMENT,
  WEB_PROXY_ROUTES,
  normalizeHubUrl,
} from "@xmatrix/protocol";
import * as decoding from "lib0/decoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { ReconnectingSocket } from "@/lib/connectivity/reconnecting-socket";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { hubPage, type PageSessionNotice } from "./page-client";
import { encodePageAwareness, encodePageSync, readPageSyncReply } from "./page-sync-codec";

/** The page session protocol this editor speaks: the page as a document. */
const PAGE_SESSION_PROTOCOL = "xmatrix-page-v2.";

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const MESSAGE_NOTICE = 2;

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
  private destroyed = false;
  private composing = false;
  private pendingMakeAfterIme = false;
  private pendingFrames: Uint8Array[] = [];
  /** The page's document (docs/design/pages-live-document.md §4.1), which the editor binds. */
  readonly fragment = this.doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  canEdit = false;
  synced = false;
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
     * For a new page: makes it from this document as it stands (its Yjs state), when this person
     * first writes on it. Like copy-on-write, nothing is kept until then.
     */
    make?: (document: Uint8Array) => Promise<{ pageId: string; seeded: boolean }>;
  }) {
    this.token = input.token;
    this.pageId = input.pageId;
    this.awareness.setLocalStateField("user", { ...input.user, kind: "user" });
    this.doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === this) return;
      this.send(encodePageSync((encoder) => syncProtocol.writeUpdate(encoder, update)));
      // This person's own edit, for the page's "Saving… / Saved" line.
      this.emit({ type: "local-edit" });
      if (this.pageId === null && Date.now() >= this.retryAt) {
        if (this.composing) {
          this.pendingMakeAfterIme = true;
        } else {
          void this.make().catch(() => undefined);
        }
      }
    });
    this.awareness.on(
      "update",
      ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
        if (origin === this) return;
        const changed = [...added, ...updated, ...removed];
        this.send(encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed)));
      },
    );
    this.connection = new ReconnectingSocket({
      open: () => this.open(),
      onOpen: (socket) => {
        this.reached = true;
        socket.send(encodePageSync((encoder) => syncProtocol.writeSyncStep1(encoder, this.doc)));
        socket.send(encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID])));
        this.emit({ type: "status", connected: true });
      },
      onMessage: (_socket, event) => {
        if (event.data instanceof ArrayBuffer) this.receive(new Uint8Array(event.data));
      },
      onDown: () => {
        this.synced = false;
        awarenessProtocol.removeAwarenessStates(
          this.awareness,
          [...this.awareness.getStates().keys()].filter((id) => id !== this.doc.clientID),
          this,
        );
        this.emit({ type: "status", connected: false });
      },
      onClose: (event) => {
        // Access revoked (4003) or the page removed (4004): there is nothing to reconnect to.
        if (event.code !== 4003 && event.code !== 4004) return "reconnect";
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
    const socket = new WebSocket(hubSocketUrl(session.socketPath), session.protocol);
    socket.binaryType = "arraybuffer";
    if (session.heartbeat === PAGE_SESSION_PING) this.heartbeatSockets.add(socket);
    return socket;
  }

  /**
   * Buffers incoming sync/awareness frames and defers copy-on-write page creation
   * while an IME composition (e.g. CJK Pinyin) is active so `SyncStep2` / awareness
   * never mutates `contenteditable` mid-composition.
   */
  setComposing(active: boolean): void {
    if (this.destroyed || this.composing === active) return;
    this.composing = active;
    if (active) return;
    if (this.pendingMakeAfterIme) {
      this.pendingMakeAfterIme = false;
      if (this.pageId === null && Date.now() >= this.retryAt) {
        void this.make().catch(() => undefined);
      }
    }
    if (this.pendingFrames.length > 0) {
      const queued = this.pendingFrames;
      this.pendingFrames = [];
      for (const frame of queued) {
        if (this.destroyed || this.composing) {
          this.pendingFrames.push(frame);
          break;
        }
        this.applyFrame(frame);
      }
    }
  }

  private receive(data: Uint8Array): void {
    if (this.composing) {
      this.pendingFrames.push(data);
      return;
    }
    this.applyFrame(data);
  }

  private applyFrame(data: Uint8Array): void {
    const decoder = decoding.createDecoder(data);
    const type = decoding.readVarUint(decoder);
    if (type === MESSAGE_SYNC) {
      const { kind, reply } = readPageSyncReply(decoder, this.doc, this);
      if (kind === syncProtocol.messageYjsSyncStep2 && !this.synced) {
        this.synced = true;
        // Backoff resets once the session really works, not when a socket
        // opens: a restarting Durable Object accepts and then closes at once.
        this.connection.markHealthy();
        this.emit({ type: "synced" });
      }
      if (reply) this.send(reply);
      // Its answer to the session's first sync message carries what was written here since the page was made.
      if (kind === syncProtocol.messageYjsSyncStep1) this.madeHandoffPending = false;
      if (this.leaving && kind === syncProtocol.messageYjsSyncStep1) this.close();
    } else if (type === MESSAGE_AWARENESS) {
      awarenessProtocol.applyAwarenessUpdate(this.awareness, decoding.readVarUint8Array(decoder), this);
    } else if (type === MESSAGE_NOTICE) {
      const notice = JSON.parse(decoding.readVarString(decoder)) as PageSessionNotice;
      if (notice.type === "session") this.canEdit = notice.canEdit;
      if (notice.type === "access" && typeof notice.canEdit === "boolean") this.canEdit = notice.canEdit;
      this.emit(notice);
    }
  }

  destroy(): void {
    // Leaving after creation but before its first sync must hand over the later edits too.
    const making = this.pageId === null || this.madeHandoffPending ? this.making : null;
    if (making) {
      if (this.leaving) return;
      this.leaving = true;
      setTimeout(() => this.close(), PAGE_LEAVE_FLUSH_MS);
      making.catch(() => this.close());
      return;
    }
    this.close();
  }

  private close(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.composing = false;
    this.pendingMakeAfterIme = false;
    this.pendingFrames = [];
    // Tell the others this person left while the socket is still up.
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
    this.connection.stop();
    this.awareness.destroy();
    this.doc.destroy();
  }
}
