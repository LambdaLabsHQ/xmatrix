import * as rlm from "#mbt/relay_and_lib_models";
import {
  PAGE_DOCUMENT_FRAGMENT, PAGE_MESSAGE_AWARENESS, PAGE_MESSAGE_NOTICE, PAGE_MESSAGE_SYNC,
  PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE, PAGE_SESSION_SUBPROTOCOL_PREFIX, WEB_PROXY_ROUTES, parsePageSessionNotice,
} from "@xmatrix/protocol";
import * as decoding from "lib0/decoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { ReconnectingSocket } from "@/lib/connectivity/reconnecting-socket";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { hubPage, type PageSessionNotice } from "./page-client";
import {
  YJS_SESSION_HEARTBEAT_INTERVAL_MS, YJS_SESSION_HEARTBEAT_PING, YJS_SESSION_HEARTBEAT_TIMEOUT_MS,
  checkCrdtReconnectEpoch, clearRemoteAwareness, createInboundSyncDeferBuffer, drainMergedYjsUpdates,
  encodePageAwareness, encodePageSync, publishLocalAwarenessUser, readPageSyncReply, resolveHubWebSocketUrl, sendYjsInitialSync,
} from "./page-sync-codec";

const PAGE_SESSION_PROTOCOL = PAGE_SESSION_SUBPROTOCOL_PREFIX;
const PAGE_TICKET_TIMEOUT_MS = 15_000;
const PAGE_MAKE_RETRY_MS = 2_000;
const PAGE_LEAVE_FLUSH_MS = 15_000;

export class PageLiveSession {
  readonly doc = new Y.Doc();
  pageId: string | null;
  private making: Promise<string> | null = null;
  private madeHandoffPending = false;
  private retryAt = 0;
  private reached = false;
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
  readonly fragment = this.doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  canEdit = false;
  synced = false;
  hasSyncedOnce = false;
  connected = false;
  headRevision: number | null = null;
  private token: string;
  private readonly heartbeatSockets = new WeakSet<WebSocket>();
  private readonly connection: ReconnectingSocket;
  private readonly listeners = new Set<(notice: PageSessionNotice | { type: "status"; connected: boolean }) => void>();

  constructor(private readonly input: {
    spaceId: string; pageId: string | null; token: string; user: { id?: string; name: string; color: string };
    startParked?: boolean; make?: (document: Uint8Array) => Promise<{ pageId: string; seeded: boolean }>;
  }) {
    this.token = input.token;
    this.pageId = input.pageId;
    this.user = input.user;
    this.parked = Boolean(input.startParked);
    if (this.pageId === null && this.fragment.length === 0) {
      this.doc.transact(() => {
        const title = new Y.XmlElement("heading");
        (title as unknown as { setAttribute(name: string, value: unknown): void }).setAttribute("level", 1);
        this.fragment.insert(0, [title]);
      }, this);
    }
    if (this.parked) this.awareness.setLocalState(null);
    else publishLocalAwarenessUser(this.awareness, this.user);

    this.doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === this) return;
      if (this.isComposingGate?.()) { this.composingDeferredUpdates.push(update); return; }
      this.sendLocalDocUpdate(update);
    });
    this.awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
      if (origin === this || (this.parked && origin !== "park")) return;
      this.send(encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(this.awareness, [...added, ...updated, ...removed])));
    });
    this.connection = new ReconnectingSocket({
      open: () => this.open(),
      onOpen: (socket) => {
        this.reached = true;
        this.connected = true;
        const startVerifiedSync = () => {
          this.awaitingEpochCheck = false;
          this.activeFrameReceiver = (data) => this.receiveVerified(data);
          sendYjsInitialSync(socket, this.doc, this.awareness, this.parked);
        };
        if (!this.hasSyncedOnce) {
          startVerifiedSync();
        } else {
          this.awaitingEpochCheck = true;
          const bufferedSyncFrames: Uint8Array[] = [];
          this.activeFrameReceiver = (data) => {
            const decoder = decoding.createDecoder(data);
            const type = decoding.readVarUint(decoder);
            if (type === PAGE_MESSAGE_SYNC) { bufferedSyncFrames.push(data); return; }
            if (type === PAGE_MESSAGE_AWARENESS) { awarenessProtocol.applyAwarenessUpdate(this.awareness, decoding.readVarUint8Array(decoder), this); return; }
            if (type === PAGE_MESSAGE_NOTICE) {
              const notice = parsePageSessionNotice(decoding.readVarString(decoder));
              if (!notice) return;
              if (notice.type === "session-reset") { this.triggerLineageReset(notice.reason, notice.docEpoch); return; }
              if (notice.type === "session") {
                const epochCheck = checkCrdtReconnectEpoch({ hasSyncedOnce: true, currentEpoch: this.docEpoch, serverEpoch: notice.docEpoch });
                if (epochCheck.action === "reset_epoch") { this.triggerLineageReset("crdt_lineage_mismatch", epochCheck.nextEpoch ?? undefined); return; }
                this.docEpoch = epochCheck.nextEpoch;
                this.canEdit = notice.canEdit;
                this.headRevision = notice.headRevision;
                this.emit(notice);
                startVerifiedSync();
                for (const frame of bufferedSyncFrames.splice(0)) this.receiveVerified(frame);
                return;
              }
              this.applyNonSessionNotice(notice);
            }
          };
        }
        this.emit({ type: "status", connected: true });
      },
      onMessage: (_socket, event) => { if (event.data instanceof ArrayBuffer) this.activeFrameReceiver?.(new Uint8Array(event.data)); },
      onDown: () => {
        this.activeFrameReceiver = null; this.awaitingEpochCheck = false; this.connected = false; this.synced = false;
        clearRemoteAwareness(this.awareness, this.doc, this);
        this.emit({ type: "status", connected: false });
      },
      onClose: (event) => {
        const action = rlm.mpSessionCloseAction(event.code, PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE);
        if (action === "lineage_reset") { this.triggerLineageReset(); return "stop"; }
        if (action === "reconnect") return "reconnect";
        this.awaitingEpochCheck = false; this.synced = false; this.hasSyncedOnce = false; this.accessRevoked = true;
        this.emit({ type: "access", canRead: false });
        return "stop";
      },
      heartbeat: { intervalMs: YJS_SESSION_HEARTBEAT_INTERVAL_MS, timeoutMs: YJS_SESSION_HEARTBEAT_TIMEOUT_MS, ping: (s) => s.send(YJS_SESSION_HEARTBEAT_PING), supported: (s) => this.heartbeatSockets.has(s) },
      backoff: { baseMs: 500, maxMs: 30_000 },
    });
    if (this.pageId !== null) this.connection.start();
  }

  get underway(): boolean { return !this.reached; }
  get isParked(): boolean { return this.parked; }
  get currentDocEpoch(): string | null { return this.docEpoch; }
  get hasPendingLocalEdits(): boolean { return this.hasUncommittedLocalEdits; }

  private canTransmitSync(): boolean { return rlm.mpSessionCanTransmitSync(this.connected, this.awaitingEpochCheck, this.lineageReset, this.accessRevoked); }
  canPark(): boolean { return rlm.mpSessionCanPark(this.destroyed, this.leaving, this.accessRevoked, this.lineageReset, this.pageId !== null, this.making !== null, this.madeHandoffPending); }

  park(): void {
    if (this.destroyed || this.parked) return;
    this.isComposingGate = null;
    this.inboundDefer.setGate(null);
    this.flushComposingUpdates();
    this.flushDeferredInbound();
    this.parked = true;
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "park");
  }

  resume(user?: { id?: string; name: string; color: string }): void {
    if (this.destroyed) return;
    if (user) this.user = user;
    this.parked = false;
    publishLocalAwarenessUser(this.awareness, this.user);
  }

  updateUser(user: { id?: string; name: string; color: string }): void {
    if (this.destroyed || !rlm.mpSessionUserChanged(this.user.id ?? "", this.user.name, this.user.color, user.id ?? "", user.name, user.color)) return;
    this.user = user;
    if (!this.parked) this.awareness.setLocalStateField("user", { ...this.user, kind: "user" });
  }

  make(): Promise<string> {
    if (this.pageId !== null) return Promise.resolve(this.pageId);
    if (!this.making) {
      this.making = this.input.make!(Y.encodeStateAsUpdate(this.doc)).then(({ pageId, seeded }) => {
        this.pageId = pageId; this.madeHandoffPending = seeded;
        if (this.destroyed) return pageId;
        if (!this.leaving) this.emit({ type: "made", pageId, seeded });
        if (seeded) this.connection.start(); else if (this.leaving) this.close();
        return pageId;
      }, (cause: unknown) => { this.making = null; this.retryAt = Date.now() + PAGE_MAKE_RETRY_MS; throw cause; });
    }
    return this.making;
  }

  setToken(token: string): void { this.token = token; }
  on(listener: (notice: PageSessionNotice | { type: "status"; connected: boolean }) => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private emit(notice: PageSessionNotice | { type: "status"; connected: boolean }): void { for (const l of this.listeners) l(notice); }

  private triggerLineageReset(reason?: string, docEpoch?: string): void {
    if (this.lineageReset) return;
    this.lineageReset = true; this.awaitingEpochCheck = false; this.synced = false;
    this.inboundDefer.clear();
    this.connection.stop();
    this.emit({ type: "session-reset", ...(reason ? { reason } : {}), ...(docEpoch ? { docEpoch } : {}) });
  }

  private send(data: Uint8Array): void { const s = this.connection.current; if (s?.readyState === WebSocket.OPEN) s.send(data); }

  private async open(): Promise<WebSocket> {
    const session = await xmatrixHubRead<{ protocol: string; socketPath: string; canEdit: boolean; heartbeat?: string }>({
      hubPath: hubPage(this.input.spaceId, this.pageId!, "live"), webUrl: WEB_PROXY_ROUTES.space_page_live(this.input.spaceId, this.pageId!),
      token: this.token, method: "POST", body: { document: PAGE_DOCUMENT_FRAGMENT }, signal: AbortSignal.timeout(PAGE_TICKET_TIMEOUT_MS),
    });
    if (!session.protocol.startsWith(PAGE_SESSION_PROTOCOL)) { this.emit({ type: "error", code: "page_server_outdated" }); throw new Error("page_server_outdated"); }
    this.canEdit = session.canEdit;
    this.emit({ type: "access", canEdit: session.canEdit });
    const socket = new WebSocket(resolveHubWebSocketUrl(session.socketPath), session.protocol);
    socket.binaryType = "arraybuffer";
    if (session.heartbeat === YJS_SESSION_HEARTBEAT_PING) this.heartbeatSockets.add(socket);
    return socket;
  }

  bindComposingGate(isComposing: (() => boolean) | null): void { this.isComposingGate = isComposing; if (!isComposing) this.flushComposingUpdates(); }
  bindInboundDeferGate(shouldDefer: (() => boolean) | null): void { this.inboundDefer.setGate(shouldDefer); if (!shouldDefer || !shouldDefer()) this.flushDeferredInbound(); }

  flushComposingUpdates(): void {
    if (!this.isComposingGate?.()) { const merged = drainMergedYjsUpdates(this.composingDeferredUpdates); if (merged) this.sendLocalDocUpdate(merged); }
    this.flushDeferredInbound();
  }

  flushDeferredInbound(): void {
    this.inboundDefer.drain({
      canApply: () => !this.destroyed && !this.lineageReset,
      applySyncFrame: (frame) => this.receiveVerified(frame),
      applyAwareness: (update) => awarenessProtocol.applyAwarenessUpdate(this.awareness, update, this),
    });
  }

  private sendLocalDocUpdate(update: Uint8Array): void {
    this.hasUncommittedLocalEdits = true;
    if (this.canTransmitSync()) this.send(encodePageSync((encoder) => syncProtocol.writeUpdate(encoder, update)));
    this.emit({ type: "local-edit" });
    if (rlm.mpShouldRetryMake(this.pageId !== null, Date.now(), this.retryAt)) void this.make().catch(() => undefined);
  }

  private applyNonSessionNotice(notice: PageSessionNotice): void {
    if (notice.type === "committed") { this.headRevision = notice.headRevision; this.hasUncommittedLocalEdits = false; }
    else if (notice.type === "access") {
      if (typeof notice.canEdit === "boolean") this.canEdit = notice.canEdit;
      if (notice.canRead === false) { this.synced = false; this.hasSyncedOnce = false; this.accessRevoked = true; }
    }
    this.emit(notice);
  }

  private receiveVerified(data: Uint8Array): void {
    const decoder = decoding.createDecoder(data);
    const type = decoding.readVarUint(decoder);
    if (type === PAGE_MESSAGE_SYNC) {
      if (this.inboundDefer.deferSyncFrameIfNeeded(decoder, data, this.synced)) return;
      const { kind, reply } = readPageSyncReply(decoder, this.doc, this);
      if (kind === syncProtocol.messageYjsSyncStep2 && !this.synced) { this.synced = true; this.hasSyncedOnce = true; this.connection.markHealthy(); this.emit({ type: "synced" }); }
      if (reply && this.canTransmitSync()) this.send(reply);
      if (kind === syncProtocol.messageYjsSyncStep1) this.madeHandoffPending = false;
      if (this.leaving && kind === syncProtocol.messageYjsSyncStep1) this.close();
    } else if (type === PAGE_MESSAGE_AWARENESS) {
      const update = decoding.readVarUint8Array(decoder);
      if (!this.inboundDefer.deferAwarenessIfNeeded(update, this.synced)) awarenessProtocol.applyAwarenessUpdate(this.awareness, update, this);
    } else if (type === PAGE_MESSAGE_NOTICE) {
      const notice = parsePageSessionNotice(decoding.readVarString(decoder));
      if (!notice) return;
      if (notice.type === "session-reset") { this.triggerLineageReset(notice.reason, notice.docEpoch); return; }
      if (notice.type === "session") {
        const epochAct = rlm.mpSessionVerifiedEpochAction(this.docEpoch !== null, this.docEpoch ?? "", typeof notice.docEpoch === "string", notice.docEpoch ?? "");
        if (epochAct === "lineage_reset") { this.triggerLineageReset("crdt_lineage_mismatch", notice.docEpoch); return; }
        if (epochAct === "set_epoch") this.docEpoch = notice.docEpoch ?? null;
        this.canEdit = notice.canEdit;
        this.headRevision = notice.headRevision;
      }
      this.applyNonSessionNotice(notice);
    }
  }

  destroy(): void {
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
    this.destroyed = true; this.isComposingGate = null; this.inboundDefer.setGate(null); this.inboundDefer.clear();
    if (this.leaveFlushTimer !== null) { clearTimeout(this.leaveFlushTimer); this.leaveFlushTimer = null; }
    this.parked = false;
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
    this.listeners.clear(); this.connection.stop(); this.awareness.destroy(); this.doc.destroy();
  }
}
