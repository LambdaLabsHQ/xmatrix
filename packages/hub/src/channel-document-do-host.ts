import { diffTextEditHunks, type DocumentTransactionSpan } from "@xmatrix/protocol";
import { DocumentFlushRejected } from "./document-flush-rejection";
import type { AuthUser } from "./auth";
import {
  ChannelDocumentSession,
  type ChannelDocumentLoadedHead,
  type ChannelDocumentPersistedState,
  type ChannelDocumentSessionClient,
  type ChannelDocumentSessionPrincipal,
} from "./channel-document-session";
import { MAX_DOCUMENT_WINDOW_CHUNKS, projectHistoryPayloadWindow, readSelectionHistory } from "./channel-document-window";
import { executeDocumentSessionChanges, type DocumentWriteActor } from "./document-transactions";
import { concatByteChunks, DOC_UPDATE_CHUNK_SIZE_BYTES, splitBytesIntoChunks } from "./page-block-shards";
import {
  type ChunkedSlotRef,
  cleanupSupersededByteChunks,
  createDoSocketPorts,
  deleteByteChunks,
  forEachAttachedSocket,
  issueDoTicket,
  loadByteChunks,
  upgradeDoWebSocket,
  validateDoTicketUpgrade,
  writeByteChunks,
} from "./do-chunked-storage";
import { channelDocumentSessionAccess, postgresMessageFailure } from "./postgres-message-authority";
import type { Env } from "./types";
export {
  CHANNEL_DOC_LIVE_SCOPE,
  channelDocumentSessionStub,
  notifyLiveChannelDocumentSessionExternalSync,
} from "./channel-block-session-sync";

const CHANNEL_DOC_TICKET_TTL_MS = 60_000;
const CHANNEL_DOC_MAX_CONNECTIONS = 64;
const CHANNEL_DOC_STATE_KEY = "channelDocState";
const CHANNEL_DOC_CHUNK_PREFIX = "channelDocChunk:";
const CHANNEL_DOC_INLINE_UPDATE_LIMIT_BYTES = 64 * 1024;

interface ChannelDocumentSocketAttachment {
  readonly kind: "channel-doc";
  readonly connectionId: string;
  readonly channelId: string;
  readonly windowScopeHash: string;
  readonly principal: ChannelDocumentSessionPrincipal;
  readonly canEdit: boolean;
  readonly canAppend: boolean;
}

interface ChannelDocumentTicket extends Omit<ChannelDocumentSocketAttachment, "kind" | "connectionId"> {
  readonly head?: ChannelDocumentLoadedHead;
  readonly expiresAt: number;
}

function isChannelDocumentAttachment(att: unknown): att is ChannelDocumentSocketAttachment {
  return Boolean(att && typeof att === "object" && (att as { kind?: unknown }).kind === "channel-doc");
}

export function isChannelDocumentSocket(socket: WebSocket): boolean {
  return isChannelDocumentAttachment(socket.deserializeAttachment());
}

export class ChannelDocumentDoHost {
  private readonly tickets = new Map<string, ChannelDocumentTicket>();
  private identity: { readonly channelId: string; readonly windowScopeHash: string } | null = null;
  private session: ChannelDocumentSession | null = null;
  private persistedChunk: ChunkedSlotRef = { count: 0 };
  private rehydrated: Promise<void> | null = null;

  constructor(private readonly ctx: DurableObjectState, private readonly env: Env) {}

  private async loadWindowHeadFromPg(channelId: string, userId: string): Promise<ChannelDocumentLoadedHead> {
    const history = await readSelectionHistory(this.env, {
      channelId,
      principal: { kind: "user", id: userId },
      order: "position",
      limit: MAX_DOCUMENT_WINDOW_CHUNKS,
    });
    const window = projectHistoryPayloadWindow(channelId, history);
    return {
      contentRevision: window.view.contentRevision ?? 0,
      hasOlder: window.view.hasOlder,
      windowToken: window.view.windowToken!,
      blocks: window.view.blocks ?? [],
      sections: window.chunks.map((ch) => ({
        blockId: ch.chunkId,
        body: ch.body,
        editable: ch.editable,
        ...(ch.entityVersion !== undefined ? { entityVersion: ch.entityVersion } : {}),
      })),
    };
  }

  private async persistSessionState(): Promise<void> {
    const storage = this.ctx.storage;
    if (!storage) return;
    const snapshot = this.session?.snapshotPersistedState();
    if (!snapshot || (this.session?.clientCount ?? 0) === 0) {
      await this.clearPersistedState();
      return;
    }
    let nextCount = 0;
    let nextGen: string | undefined;
    let stateToStore: ChannelDocumentPersistedState = snapshot;
    if (snapshot.update.byteLength > CHANNEL_DOC_INLINE_UPDATE_LIMIT_BYTES) {
      const chunks = splitBytesIntoChunks(snapshot.update, DOC_UPDATE_CHUNK_SIZE_BYTES);
      nextGen = crypto.randomUUID();
      nextCount = chunks.length;
      await writeByteChunks(storage, CHANNEL_DOC_CHUNK_PREFIX, chunks, nextGen);
      stateToStore = { ...snapshot, update: new Uint8Array(0), updateChunkCount: nextCount, updateChunkGen: nextGen };
    }
    await storage.put(CHANNEL_DOC_STATE_KEY, stateToStore);
    this.persistedChunk = await cleanupSupersededByteChunks(storage, CHANNEL_DOC_CHUNK_PREFIX, this.persistedChunk, nextCount, nextGen);
  }

  private async clearPersistedState(): Promise<void> {
    const storage = this.ctx.storage;
    if (!storage) return;
    await storage.delete(CHANNEL_DOC_STATE_KEY);
    if (this.persistedChunk.gen) {
      await deleteByteChunks(storage, CHANNEL_DOC_CHUNK_PREFIX, this.persistedChunk.count, this.persistedChunk.gen);
    }
    this.persistedChunk = { count: 0 };
  }

  private async ensureRehydrated(): Promise<ChannelDocumentSession | null> {
    if (this.session) return this.session;
    const storage = this.ctx.storage;
    if (!storage) return null;
    if (!this.rehydrated) {
      this.rehydrated = (async () => {
        const persisted = await storage.get<ChannelDocumentPersistedState>(CHANNEL_DOC_STATE_KEY);
        if (!persisted) return;
        let update = persisted.update;
        if ((persisted.updateChunkCount ?? 0) > 0 && persisted.updateChunkGen) {
          const chunks = await loadByteChunks(storage, CHANNEL_DOC_CHUNK_PREFIX, persisted.updateChunkCount!, persisted.updateChunkGen);
          if (!chunks) return;
          update = concatByteChunks(chunks);
          this.persistedChunk = { count: persisted.updateChunkCount!, gen: persisted.updateChunkGen };
        }
        const survivingClients: ChannelDocumentSessionClient[] = [];
        forEachAttachedSocket(this.ctx, isChannelDocumentAttachment, (_socket, att) => {
          if (att.channelId === persisted.channelId) {
            survivingClients.push({ id: att.connectionId, principal: att.principal, canEdit: att.canEdit, canAppend: att.canAppend });
          }
        });
        if (survivingClients.length === 0) {
          await this.clearPersistedState();
          return;
        }
        this.bind(persisted.channelId, persisted.windowScopeHash).restorePersistedState({ ...persisted, update }, survivingClients);
      })().finally(() => {
        this.rehydrated = null;
      });
    }
    await this.rehydrated;
    return this.session;
  }

  private async accessStatus(att: ChannelDocumentSocketAttachment | ChannelDocumentTicket): Promise<200 | 403 | 503> {
    try {
      const access = await channelDocumentSessionAccess(this.env, att.channelId, att.principal.id);
      if (access.canRead !== true) return 403;
      return access.canWrite === true || (!att.canEdit && !att.canAppend) ? 200 : 403;
    } catch (error) {
      const { status } = postgresMessageFailure(error);
      return status === 401 || status === 403 || status === 404 ? 403 : 503;
    }
  }

  private async checkSocket(socket: WebSocket, att: ChannelDocumentSocketAttachment, ping = false) {
    const status = await this.accessStatus(att);
    if (status === 503) socket.close(1013, "access_check_unavailable");
    else if (status === 403) socket.close(4003, "forbidden");
    else if (ping) socket.send("pong");
  }

  private bind(channelId: string, windowScopeHash: string): ChannelDocumentSession {
    if (this.identity && this.identity.channelId !== channelId) {
      throw new Error("channel document session identity mismatch");
    }
    this.identity = { channelId, windowScopeHash };
    this.session ??= this.createSession(channelId, windowScopeHash);
    return this.session;
  }

  private createSession(channelId: string, windowScopeHash: string): ChannelDocumentSession {
    const socketPorts = createDoSocketPorts(this.ctx, isChannelDocumentAttachment, {
      isEligible: (att) => Boolean(this.session?.hasClient(att.connectionId)),
    });
    return new ChannelDocumentSession({
      channelId,
      windowScopeHash,
      loadHead: (principal) => this.loadWindowHeadFromPg(channelId, principal.id),
      commitChanges: async (input) => {
        const authUser: AuthUser = { id: input.principal.id, email: "", name: input.principal.label };
        const actor: DocumentWriteActor = {
          principal: { kind: "user", id: input.principal.id },
          from: (input.principal.actorSnapshot ?? { kind: "user", id: input.principal.id, name: input.principal.label }) as DocumentWriteActor["from"],
        };
        const head = this.session?.currentHead;
        if (!head) throw new Error("Document head unavailable");
        const blocks = new Map(head.blocks.map((block) => [block.blockId, block]));
        const bodies = new Map(head.sections.map((section) => [section.blockId, section.body]));
        const base = { source: { kind: "flow" as const, channelId }, expectedRevision: input.expectedContentRevision, windowToken: input.windowToken };
        const treeEdits = new Map<string, readonly import("@xmatrix/db").TreeEdit[]>();
        const changes: { span: DocumentTransactionSpan; insertText: string }[] = input.edits.flatMap((edit) => {
          const block = blocks.get(edit.blockId);
          const previous = bodies.get(edit.blockId);
          if (!block || previous === undefined) throw new DocumentFlushRejected("window_mismatch", "Document section moved.");
          if (edit.liveEdits) treeEdits.set(edit.blockId, edit.liveEdits.edits);
          let delta = 0;
          return diffTextEditHunks(previous, edit.nextBody).map(({ start, delLen, insLen }) => {
            const insertText = edit.nextBody.slice(start + delta, start + delta + insLen);
            delta += insLen - delLen;
            return {
              span: {
                ...base, from: block.start + start, to: block.start + start + delLen,
                startBlockId: edit.blockId, startCharOffset: start, endBlockId: edit.blockId, endCharOffset: start + delLen,
                expectedText: previous.slice(start, start + delLen),
              },
              insertText,
            };
          });
        });
        if (input.tailAppendText) {
          const at = input.windowToken.totalChars;
          changes.push({ span: { ...base, from: at, to: at, expectedText: "", appendAtTail: true }, insertText: input.tailAppendText });
        }
        const { results } = await executeDocumentSessionChanges(this.env, {
          hostChannelId: channelId, authUser, actor, opId: input.opId, changes, treeEdits,
          ...(typeof this.ctx.waitUntil === "function"
            ? { scheduleBackground: (task: Promise<unknown>) => this.ctx.waitUntil(task.catch(() => undefined)) }
            : {}),
          session: {
            ...(input.launch !== undefined ? { launch: input.launch } : {}),
            ...(input.wait !== undefined ? { wait: input.wait } : {}),
            ...(input.invocationSelections !== undefined ? { invocationSelections: input.invocationSelections } : {}),
          },
        });
        const receipt = results[0];
        if (!receipt?.windowToken || !receipt.blocks) throw new Error("Missing document receipt");
        for (const update of receipt.updatedBlocks ?? []) bodies.set(update.blockId, update.body);
        return {
          contentRevision: receipt.newRevision,
          windowToken: receipt.windowToken,
          blocks: receipt.blocks,
          sections: receipt.blocks.map((block) => {
            const body = bodies.get(block.blockId);
            if (body === undefined) throw new Error("Unexpected section outside the committed window");
            return { blockId: block.blockId, body, editable: block.editable, entityVersion: block.entityVersion };
          }),
          updatedBlocks: receipt.updatedBlocks ?? [],
          removedBlockIds: receipt.removedBlockIds ?? [],
          evictBlockIds: receipt.evictBlockIds ?? [],
          editedAt: receipt.updatedAt ?? new Date().toISOString(),
          ...(input.tailAppendText && receipt.focusBlockId ? { appendedBlockId: receipt.focusBlockId } : {}),
        };
      },
      ...socketPorts,
    });
  }

  async onRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/internal/channel-doc/ticket") {
      const body = (await request.json().catch(() => null)) as (Omit<ChannelDocumentTicket, "expiresAt"> & { readonly ticket: string }) | null;
      if (!body?.ticket || !body.channelId || !body.windowScopeHash || !body.principal?.id) {
        return Response.json({ error: "Invalid channel document ticket" }, { status: 400 });
      }
      this.bind(body.channelId, body.windowScopeHash);
      const issued = issueDoTicket(this.tickets, body.ticket, {
        channelId: body.channelId, windowScopeHash: body.windowScopeHash, principal: body.principal,
        canEdit: body.canEdit === true, canAppend: body.canAppend === true, ...(body.head ? { head: body.head } : {}),
      }, CHANNEL_DOC_TICKET_TTL_MS, CHANNEL_DOC_MAX_CONNECTIONS);
      return issued ? Response.json({ ok: true }) : Response.json({ error: "Too many pending channel document tickets" }, { status: 429 });
    }

    if (request.method === "POST" && url.pathname === "/internal/channel-doc/external-sync") {
      const body = (await request.json().catch(() => null)) as
        | { readonly head?: ChannelDocumentLoadedHead; readonly authorLabel?: string; readonly reload?: boolean }
        | null;
      if (!this.session && !this.ctx.getWebSockets().some(isChannelDocumentSocket)) {
        return Response.json({ applied: false, inactive: true });
      }
      const session = await this.ensureRehydrated();
      if (!session) return Response.json({ applied: false });
      let head = body?.head;
      if (!head && body?.reload === true) {
        let reader: ChannelDocumentSocketAttachment | null = null;
        forEachAttachedSocket(this.ctx, isChannelDocumentAttachment, (_ws, att) => { reader ??= att; });
        if (!reader) return Response.json({ applied: false });
        head = await this.loadWindowHeadFromPg((reader as ChannelDocumentSocketAttachment).channelId, (reader as ChannelDocumentSocketAttachment).principal.id);
      }
      if (!head) return Response.json({ applied: false });
      const outcome = await session.applyExternalSync({ head, authorLabel: body?.authorLabel || "external" });
      await this.persistSessionState();
      return Response.json(outcome);
    }

    if (url.pathname === "/ws-channel-doc") {
      const validated = validateDoTicketUpgrade(request, this.ctx, this.tickets, {
        header: "x-xmatrix-channel-doc-ticket",
        invalidMessage: "Invalid or expired channel document ticket",
      });
      if (!validated.ok) return validated.response;
      const { ticket } = validated;
      const status = await this.accessStatus(ticket);
      if (status !== 200) return new Response(status === 503 ? "Access check unavailable" : "Channel access changed", { status });
      const session = this.bind(ticket.channelId, ticket.windowScopeHash);
      const connectionId = crypto.randomUUID();
      const attachment: ChannelDocumentSocketAttachment = {
        kind: "channel-doc", connectionId, channelId: ticket.channelId, windowScopeHash: ticket.windowScopeHash,
        principal: ticket.principal, canEdit: ticket.canEdit, canAppend: ticket.canAppend,
      };
      return upgradeDoWebSocket(request, this.ctx, attachment, async () => {
        await session.connect({ id: connectionId, principal: ticket.principal, canEdit: ticket.canEdit, canAppend: ticket.canAppend }, ticket.head);
        await this.persistSessionState();
      });
    }

    return new Response("Not found", { status: 404 });
  }

  async revalidate(): Promise<void> {
    await this.ensureRehydrated();
    const checks: Promise<void>[] = [];
    forEachAttachedSocket(this.ctx, isChannelDocumentAttachment, (socket, att) => {
      if (!this.session?.hasClient(att.connectionId)) socket.close(4009, "lineage_reset");
      else checks.push(this.checkSocket(socket, att));
    });
    await Promise.allSettled(checks);
  }

  async onSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const att = socket.deserializeAttachment();
    if (!isChannelDocumentAttachment(att)) return;
    const session = await this.ensureRehydrated();
    if (!session?.hasClient(att.connectionId)) {
      socket.close(4009, "lineage_reset");
      return;
    }
    if (typeof message === "string") return this.checkSocket(socket, att, message === "ping");
    try {
      await session.receive(att.connectionId, new Uint8Array(message));
    } catch {
      socket.close(1003, "Invalid channel document session frame");
      return;
    }
    await this.persistSessionState().catch(() => undefined);
  }

  async onSocketClose(socket: WebSocket): Promise<void> {
    const att = socket.deserializeAttachment();
    if (!isChannelDocumentAttachment(att)) return;
    const session = await this.ensureRehydrated();
    if (!session) return;
    await session.disconnect(att.connectionId);
    await this.persistSessionState().catch(() => undefined);
  }
}
