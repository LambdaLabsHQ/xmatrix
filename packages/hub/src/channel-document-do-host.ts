import { diffTextEditHunks, type DocumentTransactionSpan } from "@xmatrix/protocol";
import { DocumentFlushRejected } from "./document-flush-rejection";
import type { AuthUser } from "./auth";
import {
  ChannelDocumentSession,
  type ChannelDocumentLoadedHead,
  type ChannelDocumentSessionPrincipal,
} from "./channel-document-session";
import {
  MAX_DOCUMENT_WINDOW_CHUNKS,
  projectHistoryPayloadWindow,
  readSelectionHistory,
} from "./channel-document-window";
import { executeDocumentSessionChanges, type DocumentWriteActor } from "./document-transactions";
import { channelDocumentSessionAccess, postgresMessageFailure } from "./postgres-message-authority";
import { channelDocumentSessionId } from "./page-session-id";
import { relayRuntimeLocationHint } from "./relay-authority-locator";
import type { Env } from "./types";

const CHANNEL_DOC_TICKET_TTL_MS = 60_000;
const CHANNEL_DOC_MAX_CONNECTIONS = 64;

interface ChannelDocumentSocketAttachment {
  readonly kind: "channel-doc";
  readonly connectionId: string;
  readonly channelId: string;
  readonly windowScopeHash: string;
  readonly principal: ChannelDocumentSessionPrincipal;
  readonly canEdit: boolean;
  readonly canAppend: boolean;
}

interface ChannelDocumentTicket {
  readonly channelId: string;
  readonly windowScopeHash: string;
  readonly principal: ChannelDocumentSessionPrincipal;
  readonly canEdit: boolean;
  readonly canAppend: boolean;
  readonly head?: ChannelDocumentLoadedHead;
  readonly expiresAt: number;
}

export function isChannelDocumentSocket(socket: WebSocket): boolean {
  const att = socket.deserializeAttachment() as { kind?: unknown } | null;
  return att?.kind === "channel-doc";
}

export function channelDocumentSessionStub(
  env: Env,
  channelId: string,
  windowScopeHash: string,
): DurableObjectStub | null {
  if (!env.RELAY_PAGE_SESSION) return null;
  // XMATRIX-HUB-J9/K6/G0: ChannelDocumentDoHost stores no durable DO state
  // (it hydrates from PostgreSQL on connect) and runs multi-statement
  // document.transaction writes, so pin it beside PostgreSQL via locationHint
  // and include the hint in the DO name to migrate existing remote sessions.
  const locationHint = relayRuntimeLocationHint(env.XMATRIX_RUNTIME_LOCATION_HINT);
  const baseName = channelDocumentSessionId(channelId, windowScopeHash);
  const objectName = locationHint ? `${baseName}@${locationHint}` : baseName;
  const id = env.RELAY_PAGE_SESSION.idFromName(objectName);
  return locationHint ? env.RELAY_PAGE_SESSION.get(id, { locationHint }) : env.RELAY_PAGE_SESSION.get(id);
}

function sectionsFromWindow(
  window: ReturnType<typeof projectHistoryPayloadWindow>,
) {
  return window.chunks.map((ch) => ({
    blockId: ch.chunkId,
    body: ch.body,
    editable: ch.editable,
    ...(ch.entityVersion !== undefined ? { entityVersion: ch.entityVersion } : {}),
  }));
}

export class ChannelDocumentDoHost {
  private readonly tickets = new Map<string, ChannelDocumentTicket>();
  private identity: { readonly channelId: string; readonly windowScopeHash: string } | null = null;
  private session: ChannelDocumentSession | null = null;

  constructor(
    private readonly ctx: DurableObjectState,
    private readonly env: Env,
  ) {}

  private async accessStatus(att: ChannelDocumentSocketAttachment | ChannelDocumentTicket): Promise<200 | 403 | 503> {
    try {
      const access = await channelDocumentSessionAccess(this.env, att.channelId, att.principal.id);
      if (access.canRead !== true) return 403;
      return access.canWrite === true || (!att.canEdit && !att.canAppend) ? 200 : 403;
    } catch (error) {
      // A failed lookup must also stop the socket, but only a decided denial
      // should permanently lock the editor. Reconnect requires a fresh ticket.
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
    if (
      this.identity
      && (this.identity.channelId !== channelId || this.identity.windowScopeHash !== windowScopeHash)
    ) {
      throw new Error("channel document session identity mismatch");
    }
    this.identity = { channelId, windowScopeHash };
    if (!this.session) {
      this.session = this.createSession(channelId, windowScopeHash);
    }
    return this.session;
  }

  private forEachSocket(fn: (socket: WebSocket, att: ChannelDocumentSocketAttachment) => void): void {
    for (const socket of this.ctx.getWebSockets()) {
      const att = socket.deserializeAttachment() as ChannelDocumentSocketAttachment | null;
      if (!att || att.kind !== "channel-doc") continue;
      try {
        fn(socket, att);
      } catch {
        /* socket already closed */
      }
    }
  }

  private createSession(channelId: string, windowScopeHash: string): ChannelDocumentSession {
    return new ChannelDocumentSession({
      channelId,
      windowScopeHash,
      loadHead: async (principal) => {
        const history = await readSelectionHistory(this.env, {
          channelId,
          principal: { kind: "user", id: principal.id },
          order: "position",
          limit: MAX_DOCUMENT_WINDOW_CHUNKS,
        });
        const window = projectHistoryPayloadWindow(channelId, history);
        return {
          contentRevision: window.view.contentRevision ?? 0,
          hasOlder: window.view.hasOlder,
          windowToken: window.view.windowToken!,
          blocks: window.view.blocks ?? [],
          sections: sectionsFromWindow(window),
        };
      },
      commitChanges: async (input) => {
        const authUser: AuthUser = {
          id: input.principal.id,
          email: "",
          name: input.principal.label,
        };
        const actor: DocumentWriteActor = {
          principal: { kind: "user", id: input.principal.id },
          from: (input.principal.actorSnapshot ?? {
            kind: "user",
            id: input.principal.id,
            name: input.principal.label,
          }) as DocumentWriteActor["from"],
        };

        const head = this.session?.currentHead;
        if (!head) throw new Error("Document head unavailable");
        const blocks = new Map(head.blocks.map(block => [block.blockId, block]));
        const bodies = new Map(head.sections.map(section => [section.blockId, section.body]));
        const base = {
          source: { kind: "flow" as const, channelId },
          expectedRevision: input.expectedContentRevision, windowToken: input.windowToken,
        };
        const treeEdits = new Map<string, readonly import("@xmatrix/db").TreeEdit[]>();
        const changes: { span: DocumentTransactionSpan; insertText: string }[] = input.edits.flatMap(edit => {
          const block = blocks.get(edit.blockId);
          const previous = bodies.get(edit.blockId);
          if (!block || previous === undefined) throw new DocumentFlushRejected("window_mismatch", "Document section moved.");
          if (edit.liveEdits) treeEdits.set(edit.blockId, edit.liveEdits.edits);
          // Transport only. Durable positions follow the observed Yjs items.
          let delta = 0;
          return diffTextEditHunks(previous, edit.nextBody).map(({ start, delLen, insLen }) => {
            const insertText = edit.nextBody.slice(start + delta, start + delta + insLen);
            delta += insLen - delLen;
            return { span: {
              ...base, from: block.start + start, to: block.start + start + delLen,
              startBlockId: edit.blockId, startCharOffset: start,
              endBlockId: edit.blockId, endCharOffset: start + delLen,
              expectedText: previous.slice(start, start + delLen),
            }, insertText };
          });
        });
        if (input.tailAppendText) {
          const at = input.windowToken.totalChars;
          changes.push({ span: { ...base, from: at, to: at, expectedText: "", appendAtTail: true },
            insertText: input.tailAppendText });
        }
        const { results } = await executeDocumentSessionChanges(this.env, {
          hostChannelId: channelId, authUser, actor, opId: input.opId, changes, treeEdits,
          session: {
            ...(input.launch !== undefined ? { launch: input.launch } : {}),
            ...(input.wait !== undefined ? { wait: input.wait } : {}),
            ...(input.invocationSelections !== undefined ? { invocationSelections: input.invocationSelections } : {}),
          },
        });
        const latestReceipt = results[0];
        if (!latestReceipt?.windowToken || !latestReceipt.blocks) throw new Error("Missing document receipt");
        const appendedBlockId = input.tailAppendText ? latestReceipt.focusBlockId : undefined;
        for (const update of latestReceipt.updatedBlocks ?? []) bodies.set(update.blockId, update.body);
        return {
          contentRevision: latestReceipt.newRevision,
          windowToken: latestReceipt.windowToken,
          blocks: latestReceipt.blocks,
          sections: latestReceipt.blocks.map(block => {
            const body = bodies.get(block.blockId);
            if (body === undefined) throw new Error("Unexpected section outside the committed window");
            return { blockId: block.blockId, body, editable: block.editable, entityVersion: block.entityVersion };
          }),
          updatedBlocks: latestReceipt.updatedBlocks ?? [],
          removedBlockIds: latestReceipt.removedBlockIds ?? [],
          evictBlockIds: latestReceipt.evictBlockIds ?? [],
          editedAt: latestReceipt.updatedAt ?? new Date().toISOString(),
          ...(appendedBlockId ? { appendedBlockId } : {}),
        };
      },
      send: (connectionId, data) => this.dispatchSocket((att) => att.connectionId === connectionId, (ws) => ws.send(data)),
      broadcast: (data, exceptConnectionId) => this.dispatchSocket((att) => att.connectionId !== exceptConnectionId, (ws) => ws.send(data)),
      close: (connectionId, code, reason) => this.dispatchSocket((att) => att.connectionId === connectionId, (ws) => ws.close(code, reason)),
    });
  }

  private dispatchSocket(
    match: (att: ChannelDocumentSocketAttachment) => boolean,
    action: (socket: WebSocket) => void,
  ): void {
    this.forEachSocket((socket, att) => {
      if (this.session?.hasClient(att.connectionId) && match(att)) action(socket);
    });
  }

  async onRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/internal/channel-doc/ticket") {
      const body = (await request.json().catch(() => null)) as
        | (Omit<ChannelDocumentTicket, "expiresAt"> & { readonly ticket: string })
        | null;
      if (!body?.ticket || !body.channelId || !body.windowScopeHash || !body.principal?.id) {
        return Response.json({ error: "Invalid channel document ticket" }, { status: 400 });
      }
      this.bind(body.channelId, body.windowScopeHash);
      const now = Date.now();
      for (const [key, item] of this.tickets) {
        if (item.expiresAt < now) this.tickets.delete(key);
      }
      if (this.tickets.size >= CHANNEL_DOC_MAX_CONNECTIONS) {
        return Response.json({ error: "Too many pending channel document tickets" }, { status: 429 });
      }
      this.tickets.set(body.ticket, {
        channelId: body.channelId,
        windowScopeHash: body.windowScopeHash,
        principal: body.principal,
        canEdit: body.canEdit === true,
        canAppend: body.canAppend === true,
        ...(body.head ? { head: body.head } : {}),
        expiresAt: now + CHANNEL_DOC_TICKET_TTL_MS,
      });
      return Response.json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/internal/channel-doc/external-sync") {
      const body = (await request.json().catch(() => null)) as
        | { readonly head?: ChannelDocumentLoadedHead; readonly authorLabel?: string }
        | null;
      if (!body?.head || !this.session) {
        return Response.json({ applied: false });
      }
      const outcome = await this.session.applyExternalSync({
        head: body.head,
        authorLabel: body.authorLabel || "external",
      });
      return Response.json(outcome);
    }

    if (url.pathname === "/ws-channel-doc") {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
        return new Response("Expected WebSocket upgrade", { status: 426 });
      }
      const ticketValue = request.headers.get("x-xmatrix-channel-doc-ticket") ?? "";
      const ticket = this.tickets.get(ticketValue);
      this.tickets.delete(ticketValue);
      if (!ticket || ticket.expiresAt < Date.now()) {
        return new Response("Invalid or expired channel document ticket", { status: 401 });
      }
      const status = await this.accessStatus(ticket);
      if (status !== 200) {
        return new Response(status === 503 ? "Access check unavailable" : "Channel access changed", { status });
      }
      const session = this.bind(ticket.channelId, ticket.windowScopeHash);
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      const connectionId = crypto.randomUUID();
      const attachment: ChannelDocumentSocketAttachment = {
        kind: "channel-doc",
        connectionId,
        channelId: ticket.channelId,
        windowScopeHash: ticket.windowScopeHash,
        principal: ticket.principal,
        canEdit: ticket.canEdit,
        canAppend: ticket.canAppend,
      };
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment(attachment);
      await session.connect(
        {
          id: connectionId,
          principal: ticket.principal,
          canEdit: ticket.canEdit,
          canAppend: ticket.canAppend,
        },
        ticket.head,
      );
      const protocol = request.headers.get("sec-websocket-protocol")?.split(",")[0]?.trim();
      return new Response(null, {
        status: 101,
        webSocket: client,
        ...(protocol ? { headers: { "sec-websocket-protocol": protocol } } : {}),
      });
    }

    return new Response("Not found", { status: 404 });
  }

  async revalidate(): Promise<void> {
    const checks: Promise<void>[] = [];
    this.forEachSocket((socket, att) => {
      if (!this.session?.hasClient(att.connectionId)) {
        socket.close(4009, "lineage_reset");
        return;
      }
      checks.push(this.checkSocket(socket, att));
    });
    await Promise.allSettled(checks);
  }

  async onSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const att = socket.deserializeAttachment() as ChannelDocumentSocketAttachment | null;
    if (!att || att.kind !== "channel-doc") return;
    const session = this.session;
    if (!session?.hasClient(att.connectionId)) {
      socket.close(4009, "lineage_reset");
      return;
    }
    if (typeof message === "string") {
      return this.checkSocket(socket, att, message === "ping");
    }
    try {
      await session.receive(att.connectionId, new Uint8Array(message));
    } catch {
      socket.close(1003, "Invalid channel document session frame");
    }
  }

  async onSocketClose(socket: WebSocket): Promise<void> {
    const att = socket.deserializeAttachment() as ChannelDocumentSocketAttachment | null;
    if (!att || att.kind !== "channel-doc" || !this.session) return;
    await this.session.disconnect(att.connectionId);
  }
}
