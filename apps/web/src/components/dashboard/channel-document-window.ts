import {
  CHANNEL_DOC_YJS_FRAGMENT, CHANNEL_DOC_YJS_SECTION_NODE, CHANNEL_DOC_YJS_SECTION_DOC_NODE,
  CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR, HUB_ROUTES, WEB_PROXY_ROUTES, channelDocumentSessionSocketPath,
  type ChannelDocumentBlockSpan, type ChannelDocumentYjsFlushPayload, type ChannelDocumentYjsNotice,
  type ChannelDocumentYjsTicketRequest, type ChannelDocumentYjsTicketResponse,
  type ChannelBlockYjsFlushPayload, type DocumentTransactionFlowBlockUpdate,
} from "@xmatrix/protocol";
import * as Y from "yjs";
import { XMatrixApiError } from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { SESSION_ENDED_REASON, UserFacingProblem } from "@/lib/user-facing-error";
import {
  ChannelBlockYjsSession, type ChannelBlockYjsEvent, type ChannelBlockYjsSessionInput, type ChannelBlockYjsUser,
} from "./channel-block-yjs-client";

/**
 * Translates Hub-authoritative document session error notices into typed
 * `XMatrixApiError` instances so `describeError` renders the Hub reason
 * instead of reporting expected 4xx/5xx rejections as browser defects
 * (XMATRIX-WEB-1T). Unknown or client-protocol codes remain plain Errors with
 * `.code` attached so genuine client bugs still report with structured codes.
 */
function errorFromDocumentNotice(
  notice: Extract<ChannelDocumentYjsNotice, { type: "flush_error" }>,
): Error {
  const message = notice.message || "Document update failed.";
  switch (notice.code) {
    case "not_authenticated":
      return new XMatrixApiError({ status: 401, message, code: notice.code });
    case "document_readonly":
    case "forbidden":
    case "page_agent_suggest_only":
    case "cross_space_atomic_write_unsupported":
      return new XMatrixApiError({ status: 403, message, code: notice.code });
    case "target_not_found":
    case "not_found":
    case "comment_not_found":
      return new XMatrixApiError({ status: 404, message, code: notice.code });
    case "revision_conflict":
    case "window_mismatch":
    case "idempotency_conflict":
    case "idempotency_mismatch":
    case "overlapping_spans":
    case "invalid_undo":
      return new XMatrixApiError({ status: 409, message, code: notice.code, retryable: true });
    case "document_range_too_large":
      return new XMatrixApiError({ status: 413, message, code: notice.code });
    case "service_unavailable":
    case "service_restarting":
    case "channel_document_session_unavailable":
      return new XMatrixApiError({ status: 503, message, code: notice.code, retryable: true });
    case "commit_failed":
    case "internal_error":
      return new XMatrixApiError({ status: 500, message, code: notice.code, retryable: true });
    default:
      return Object.assign(new Error(message), { code: notice.code });
  }
}

/** Only an explicit refusal of document access should read as a permission loss. */
export function documentAccessError(reason: Extract<ChannelBlockYjsEvent, { type: "closed" }>["reason"]) {
  switch (reason) {
    case "not_authenticated":
      return new XMatrixApiError({ status: 401, message: SESSION_ENDED_REASON, code: reason });
    case "scope_changed":
      return new XMatrixApiError({ status: 409, message: "Your editing session changed. Copy any unsaved text and reload.", code: reason });
    case "section_readonly":
      return new XMatrixApiError({ status: 403, message: "This paragraph is read-only.", code: reason });
    case "forbidden":
      return new XMatrixApiError({ status: 403, message: "You don't have permission to edit this document.", code: reason });
    default:
      return undefined;
  }
}

type Input = ChannelBlockYjsSessionInput;
type EventListener = (event: ChannelBlockYjsEvent) => void;
type Request = (body: ChannelDocumentYjsTicketRequest, signal: AbortSignal) => Promise<ChannelDocumentYjsTicketResponse>;
type Receipt = Extract<ChannelDocumentYjsNotice, { type: "committed" }>;
type Lease = Pick<ChannelBlockYjsSession, "on" | "onPersistent" | "onEvict" | "fragment" | "awareness" |
  "start" | "synced" | "fallback" | "entityVersion" | "canPark" | "park" | "resume" | "destroy" |
  "hasPendingFlush" | "flush" | "flushDelete" | "bindComposingGate" | "bindInboundDeferGate" |
  "flushPendingIfReady" | "flushDeferredInbound">;
export type DocumentEditorBinding = Lease & {
  append?: (launch: boolean, reason: ChannelDocumentYjsFlushPayload["reason"], opId?: string) => Promise<DocumentTransactionFlowBlockUpdate>;
};

type Flush = ChannelDocumentYjsFlushPayload & { readonly opId: string };
type Pending = Readonly<{
  section: Section;
  payload: Flush;
  retries?: number;
  accept?: (notice: Receipt) => void;
  reject?: (error: Error) => void;
}>;

/** A single socket, awareness map and undoable Y.Doc for the current readable
 * window. A recycled editor leases a child of that root, never a new Y.Doc. */
class DocumentWindow {
  readonly wire: ChannelBlockYjsSession;
  readonly views = new Set<Section>();
  readonly pending = new Map<string, Pending & { readonly deadline: ReturnType<typeof setTimeout> }>();
  blocks?: readonly ChannelDocumentBlockSpan[];
  canAppend = false;
  revision = 0;
  private scope?: string;
  private started = false;
  private ended = false;
  private historical = false;
  constructor(readonly input: Input, request?: Request) {
    this.wire = new ChannelBlockYjsSession({
      ...input, window: {
        ticket: signal => this.ticket(signal, request),
        receive: notice => this.receive(notice),
        hasPending: () => this.pending.size > 0,
        onClosed: () => this.expirePending(),
      },
    });
    this.wire.bindComposingGate(() => [...this.views].some(view => view.composing?.()));
    this.wire.bindInboundDeferGate(() => [...this.views].some(view => view.deferring?.()));
    this.wire.onPersistent(event => {
      if (event.type === "synced") {
        // After a slow-network reconnect, Yjs state-vector sync already merged local edits into the server Y.Doc.
        // Re-submit any pending idempotent section edits on the fresh socket instead of timing out with document_unconfirmed.
        for (const [opId, item] of this.pending.entries()) {
          if (item.accept || item.payload.mode !== "edit") continue;
          const refreshedPayload: Flush = { ...item.payload, expectedContentRevision: this.revision };
          if (this.wire.flushDocument(refreshedPayload)) {
            clearTimeout(item.deadline);
            const deadline = setTimeout(() => this.unconfirmed(opId), 30000);
            deadline.unref?.();
            this.pending.set(opId, { ...item, payload: refreshedPayload, deadline });
          }
        }
        for (const view of this.views) view.ready();
      } else if (event.type === "fallback" || event.type === "closed") this.end(event);
      else if (event.type === "status") for (const view of this.views) view.emit(event);
    });
  }

  private async ticket(signal: AbortSignal, request?: Request) {
    const { channelId, token, blockId } = this.input;
    const read: Request = request ?? ((body, signal) => xmatrixHubRead({
      hubPath: HUB_ROUTES.channel_document_session(channelId),
      webUrl: WEB_PROXY_ROUTES.channel_document_session(channelId),
      method: "POST", token, signal, body,
    }));
    const base = { document: CHANNEL_DOC_YJS_FRAGMENT, limit: 80 } as const;
    const readWindow = async (body: ChannelDocumentYjsTicketRequest) => {
      try { return await read(body, signal); }
      catch (error) {
        const status = (error as { status?: number })?.status;
        if (status === 401) this.end({ type: "closed", reason: "not_authenticated" });
        if (status === 403) this.end({ type: "closed", reason: "forbidden" });
        throw error;
      }
    };
    let ticket = await readWindow(base);
    if (blockId && ticket.hasOlder && !ticket.blocks.some(block => block.blockId === blockId)) {
      this.historical = true;
      ticket = await readWindow({ ...base, anchorBlockId: blockId, focusBlockId: blockId });
    }
    const path = channelDocumentSessionSocketPath(channelId);
    if (ticket.fragment !== CHANNEL_DOC_YJS_FRAGMENT || !Array.isArray(ticket.blocks)
      || (ticket.socketPath !== path && !ticket.socketPath.startsWith(path + "?"))) throw new Error("invalid_document_ticket");
    const key = ticket.socketPath;
    if (this.scope) {
      if (this.scope !== key) {
        this.end({ type: "fallback", reason: "lineage_reset" });
        throw new Error("lineage_reset");
      }
      const blockIds = new Set(ticket.blocks.map(block => block.blockId));
      for (const view of this.views) {
        if (view.id && !blockIds.has(view.id)) {
          view.invalidate({ type: "fallback", reason: "lineage_reset" });
        }
      }
      if (this.views.size === 0) {
        this.end({ type: "fallback", reason: "lineage_reset" });
        throw new Error("lineage_reset");
      }
    }
    this.scope = key;
    if (ticket.contentRevision < this.revision) throw new Error("stale_document_ticket");
    this.blocks = ticket.blocks;
    this.canAppend = !this.historical && ticket.canAppend;
    if (!ticket.canEdit && !this.canAppend) {
      this.end({ type: "closed", reason: "forbidden" });
      throw new Error("read_only");
    }
    this.revision = ticket.contentRevision;
    return ticket;
  }

  start() {
    if (!this.started) { this.started = true; this.wire.start(); }
  }

  covers(input: Input) {
    return !this.ended && this.wire.canPark() && input.channelId === this.input.channelId && input.token === this.input.token
      && (!this.blocks || (input.blockId ? this.blocks.some(b => b.blockId === input.blockId) : this.canAppend));
  }

  section(id: string) {
    const matches = this.wire.fragment.toArray().filter((node): node is Y.XmlElement =>
      node instanceof Y.XmlElement && node.nodeName === CHANNEL_DOC_YJS_SECTION_NODE && node.getAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR) === id);
    return matches.length === 1 ? matches[0] : undefined;
  }

  submit(item: Pending) {
    const id = item.payload.opId;
    if (!id || this.pending.has(id) || !this.wire.flushDocument(item.payload)) return false;
    const deadline = setTimeout(() => this.unconfirmed(id), 30000);
    deadline.unref?.();
    this.pending.set(id, { ...item, deadline });
    return true;
  }

  private take(id: string | undefined) {
    if (!id) return;
    const item = this.pending.get(id);
    if (!item) return;
    this.pending.delete(id);
    clearTimeout(item.deadline);
    return item;
  }

  private unconfirmed(opId: string) {
    const item = this.take(opId);
    if (!item) return;
    const message = "The document save was not confirmed. Check the latest revision before retrying.";
    item.reject?.(new UserFacingProblem(message, false));
    item.section.emit({ type: "error", opId, code: "document_unconfirmed", message });
  }

  private receive(notice: ChannelDocumentYjsNotice) {
    if (notice.type === "closed") {
      if (notice.reason === "lineage_reset") {
        this.end({ type: "fallback", reason: notice.reason });
      } else if (notice.reason === "deleted" || notice.reason === "not_found" || notice.reason === "forbidden") {
        this.end({ type: "closed", reason: notice.reason });
      } else {
        this.end({ type: "fallback", reason: "closed" });
      }
      return;
    }
    // An old Hub's diagnostic cannot identify even a single pending save.
    // Keep its deadline and allow a later correlated commit to arrive.
    if (notice.type === "error") return;
    if (notice.type === "flush_error") {
      if (notice.outcome !== "rejected") return this.unconfirmed(notice.opId);
      const item = this.take(notice.opId);
      if (!item) return;
      if (!item.accept && item.payload.mode === "edit" && notice.code === "revision_conflict" && (item.retries ?? 0) < 2) {
        const noticeRev = "contentRevision" in notice && typeof (notice as { contentRevision?: unknown }).contentRevision === "number"
          ? (notice as { contentRevision: number }).contentRevision : undefined;
        const nextRev = noticeRev !== undefined && noticeRev > this.revision ? noticeRev : this.revision;
        this.revision = nextRev;
        const retried: Flush = { ...item.payload, expectedContentRevision: nextRev };
        if (this.submit({ ...item, payload: retried, retries: (item.retries ?? 0) + 1 })) return;
      }
      item.reject?.(errorFromDocumentNotice(notice));
      item.section.emit({ type: "error", opId: notice.opId, code: notice.code, message: notice.message });
      return;
    }
    if (notice.channelId !== this.input.channelId || !Array.isArray(notice.blocks)
      || !Number.isSafeInteger(notice.contentRevision)) return;
    if (notice.type === "committed") {
      if (!Array.isArray(notice.updatedBlocks) || !Array.isArray(notice.removedBlockIds)) return;
      // Settlement and projection are independent. A late ack still belongs
      // to its sender but cannot replace a newer snapshot or repeat callbacks.
      const item = this.take(notice.opId);
      // A pure append may advance only the sequence. At the same revision
      // accept a named extension of this exact prefix, never a replacement.
      const extendsTail = notice.contentRevision === this.revision && notice.appendedBlockId
        && this.blocks && notice.blocks.length === this.blocks.length + 1
        && notice.blocks.at(-1)?.blockId === notice.appendedBlockId
        && this.blocks.every((block, i) => block.blockId === notice.blocks[i]?.blockId
          && block.entityVersion === notice.blocks[i]?.entityVersion && block.editable === notice.blocks[i]?.editable);
      const advance = notice.contentRevision > this.revision || extendsTail;
      if (advance) {
        this.revision = notice.contentRevision;
        this.blocks = notice.blocks;
      }
      item?.accept?.(notice);
      if (advance || item) {
        for (const view of new Set([...this.views, ...(item ? [item.section] : [])])) {
          const changed = notice.updatedBlocks.find(block => block.blockId === view.id);
          // A window header can arrive ahead of the body. HistoryBook has
          // the row-version guard. Never feed a late body into an active Y.Doc.
          if (changed) {
            const event = { type: "committed", ...changed, editedAt: notice.editedAt, wokenInstanceIds: notice.wokenInstanceIds } as const;
            if (advance) view.emit(event);
            else view.project(event);
          }
          if (notice.removedBlockIds.includes(view.id) && (advance || !this.blocks?.some(block => block.blockId === view.id))) {
            view.invalidate({ type: "closed", reason: "deleted" });
          }
        }
      }
      if (item && notice.opId) item.section.emit({ type: "flush_confirmed", opId: notice.opId });
      return;
    }
    if (notice.contentRevision < this.revision) return;
    this.revision = notice.contentRevision;
    this.blocks = notice.blocks;
    if (notice.type === "session") {
      this.canAppend = !this.historical && notice.canAppend;
    } else if (notice.type === "external_sync") {
      for (const view of this.views) {
        if (view.id) view.checkAccess();
      }
      for (const view of this.views) {
        if (!view.fallback) view.emit({
          ...notice, blockId: view.id, entityVersion: view.entityVersion,
        });
      }
    }
  }

  detach(view: Section, drainFlush: boolean) {
    this.views.delete(view);
    if (!this.ended && !this.views.size) {
      this.ended = true;
      this.wire.destroy({ drainFlush: drainFlush || this.pending.size > 0 });
    } else this.wire.flushPendingIfReady();
  }

  private expirePending() {
    for (const id of this.pending.keys()) this.unconfirmed(id);
  }

  end(event: ChannelBlockYjsEvent) {
    // A closed session says nothing about transactions already sent.
    this.expirePending();
    if (this.ended) return;
    this.ended = true;
    for (const view of this.views) view.invalidate(event);
    this.wire.destroy();
  }
}

class Section implements DocumentEditorBinding {
  private readonly listeners = new Set<EventListener>();
  private readonly persistent = new Set<EventListener>();
  private readonly evictions = new Set<() => void>();
  private element?: Y.XmlElement;
  private promotedId?: string;
  private terminal?: ChannelBlockYjsEvent;
  private parked: boolean;
  fallback = false;
  composing: (() => boolean) | null = null;
  deferring: (() => boolean) | null = null;
  constructor(private readonly owner: DocumentWindow, private readonly input: Input) {
    owner.views.add(this);
    this.parked = !!input.startParked;
    if (!this.parked) this.resume(input.user);
  }

  get id() { return this.element?.getAttribute("blockId") || this.promotedId || this.input.blockId; }
  get fragment(): Y.XmlFragment {
    if (!this.element) throw new Error("Document section not synchronized");
    return this.element.get(0) as Y.XmlElement;
  }
  get awareness() { return this.owner.wire.awareness; }
  private isLive() { return !this.fallback && this.owner.wire.canPark() && this.owner.views.has(this); }
  get synced() { return this.owner.wire.synced && !!this.element && this.isLive(); }
  get entityVersion() { return this.owner.blocks?.find(b => b.blockId === this.id)?.entityVersion ?? 0; }
  get hasPendingFlush() { return [...this.owner.pending.values()].some(item => item.section === this); }
  start() {
    this.owner.start();
    if (this.owner.wire.synced) this.ready();
  }
  checkAccess() {
    // A lease can be requested before the shared ticket resolves. A missing
    // paragraph (or a tail in a historical window) needs a fresh window.
    const block = this.id ? this.owner.blocks?.find(b => b.blockId === this.id) : undefined;
    if (this.id ? !block : !this.owner.canAppend) {
      this.invalidate({ type: "fallback", reason: "lineage_reset" });
    } else if (block && !block.editable) {
      this.invalidate({ type: "closed", reason: "section_readonly" });
    }
  }
  ready() {
    this.checkAccess();
    if (this.terminal) return;
    const element = this.owner.section(this.id);
    const doc = element?.get(0);
    if (!element || !(doc instanceof Y.XmlElement) || doc.nodeName !== CHANNEL_DOC_YJS_SECTION_DOC_NODE || (this.element && this.element !== element)) {
      this.invalidate({ type: "fallback", reason: "lineage_reset" });
      return;
    }
    this.element = element;
    this.emit({ type: "synced" });
  }
  on(listener: EventListener) {
    this.listeners.add(listener);
    const terminal = this.terminal;
    if (terminal) queueMicrotask(() => { if (this.listeners.has(listener)) listener(terminal); });
    return () => { this.listeners.delete(listener); };
  }
  onPersistent(listener: EventListener) { this.persistent.add(listener); return () => { this.persistent.delete(listener); }; }
  onEvict(listener: () => void) { this.evictions.add(listener); return () => { this.evictions.delete(listener); }; }
  project(event: ChannelBlockYjsEvent) {
    for (const listener of this.persistent) listener(event);
  }
  emit(event: ChannelBlockYjsEvent) {
    this.project(event);
    for (const listener of this.listeners) listener(event);
  }
  invalidate(event: ChannelBlockYjsEvent) {
    if (this.terminal) return;
    this.terminal = event;
    this.fallback = true;
    this.emit(event);
    for (const listener of this.evictions) listener();
  }
  bindComposingGate(gate: (() => boolean) | null) { this.composing = gate; this.flushPendingIfReady(); }
  bindInboundDeferGate(gate: (() => boolean) | null) { this.deferring = gate; this.flushPendingIfReady(); }
  flushPendingIfReady() { this.owner.wire.flushPendingIfReady(); }
  flushDeferredInbound() { this.owner.wire.flushDeferredInbound(); }
  canPark() { return this.isLive() && this.id === this.input.blockId; }
  park() {
    this.parked = true;
    this.composing = this.deferring = null;
    this.listeners.clear();
    this.flushPendingIfReady();
    if ([...this.owner.views].every(view => view.parked)) this.awareness.setLocalState(null);
  }
  resume(user: ChannelBlockYjsUser) {
    this.parked = false;
    this.awareness.setLocalState({ user: { ...user, kind: "user" }, blockId: this.id });
  }
  destroy(options?: { drainFlush?: boolean }) {
    this.listeners.clear();
    this.evictions.clear();
    this.owner.detach(this, !!options?.drainFlush);
  }
  private payload(
    reason: ChannelBlockYjsFlushPayload["reason"] | ChannelDocumentYjsFlushPayload["reason"],
    opId = crypto.randomUUID() as string,
  ): Flush {
    return { opId, expectedContentRevision: this.owner.revision,
      ...(this.id ? { mode: "edit", blockId: this.id } : { mode: "append" }),
      reason: reason === "split" ? "submit" : reason };
  }
  flush(input: ChannelBlockYjsFlushPayload) {
    return this.synced && this.owner.submit({ section: this,
      payload: { ...this.payload(input.reason, input.commandId), invocationSelections: input.invocationSelections } });
  }
  flushDelete(reason: ChannelBlockYjsFlushPayload["reason"] = "blur") {
    const commandId = crypto.randomUUID();
    let resolve!: () => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<void>((ok, fail) => { resolve = ok; reject = fail; });
    const id = this.id;
    if (!this.synced || !this.owner.submit({ section: this, payload: this.payload(reason, commandId), reject,
      accept: notice => notice.removedBlockIds.includes(id) ? resolve() : reject(new Error("Deletion not confirmed")),
    })) return null;
    return { settled: promise, commandId, expectedEntityVersion: this.entityVersion };
  }
  append(launch: boolean, reason: ChannelDocumentYjsFlushPayload["reason"], opId?: string) {
    const known = new Set(this.owner.blocks?.map(block => block.blockId));
    return new Promise<DocumentTransactionFlowBlockUpdate>((resolve, reject) => {
      if (!this.synced || this.id || !this.owner.submit({ section: this, reject,
        payload: { ...this.payload(reason, opId), launch, wait: true },
        accept: notice => {
          const added = notice.updatedBlocks.filter(block => notice.appendedBlockId
            ? block.blockId === notice.appendedBlockId : !known.has(block.blockId));
          if (added.length === 1 && (!this.id || this.id === added[0]!.blockId)) {
            this.promotedId = added[0]!.blockId;
            resolve(added[0]!);
          }
          else reject(Object.assign(new Error("Append not confirmed"), { code: "append_not_confirmed" }));
        },
      })) reject(new UserFacingProblem("The live editing connection is not ready yet. Try again.", true));
    });
  }
}

/** Owned by one timeline. Hovering a distant row must not tear down a live edit. */
export function documentViewFactory(request?: Request) {
  let current: DocumentWindow | undefined;
  return (input: Input): DocumentEditorBinding => {
    if (!current?.covers(input)) {
      // Different windows, tokens or channels get their own connection. A rotated
      // session token is not a reason to end the previous editor: its final lease
      // drains and closes the old connection.
      current = new DocumentWindow(input, request);
    }
    return new Section(current, input);
  };
}
