import type { DocumentTransactionSpan } from "@xmatrix/protocol";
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
import { executeUnifiedDocumentTransaction, type DocumentWriteActor } from "./document-transactions";
import { channelDocumentSessionId } from "./page-session-id";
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
  const id = env.RELAY_PAGE_SESSION.idFromName(channelDocumentSessionId(channelId, windowScopeHash));
  return env.RELAY_PAGE_SESSION.get(id);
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

        let latestReceipt: Awaited<ReturnType<typeof executeUnifiedDocumentTransaction>>["results"][number] | undefined;
        let appendedBlockId: string | undefined;

        if (input.edits.length > 0) {
          const currentHead = this.session?.currentHead;
          const blockById = new Map((currentHead?.blocks ?? []).map((b) => [b.blockId, b]));
          const spans: DocumentTransactionSpan[] = [];
          for (const edit of input.edits) {
            const spanMeta = blockById.get(edit.blockId);
            if (!spanMeta) continue;
            spans.push({
              source: { kind: "flow", channelId },
              expectedRevision: input.expectedContentRevision,
              from: spanMeta.start,
              to: spanMeta.end,
              windowToken: input.windowToken,
              startBlockId: edit.blockId,
              startCharOffset: 0,
              endBlockId: edit.blockId,
              endCharOffset: edit.previousBody.length,
              expectedText: edit.previousBody,
            });
          }
          // Apply each section edit atomically in document order.
          for (let i = 0; i < spans.length; i += 1) {
            const tx = await executeUnifiedDocumentTransaction(this.env, {
              hostChannelId: channelId,
              authUser,
              actor,
              request: {
                opId: spans.length === 1 ? input.opId : `${input.opId}:s${i}`,
                spans: [
                  i === 0 || !latestReceipt
                    ? spans[i]!
                    : {
                        ...spans[i]!,
                        expectedRevision: latestReceipt.newRevision,
                        ...(latestReceipt.windowToken ? { windowToken: latestReceipt.windowToken } : {}),
                      },
                ],
                insertText: input.edits[i]!.nextBody,
              },
            });
            latestReceipt = tx.results[0];
          }
        }

        if (input.tailAppendText && input.tailAppendText.trim().length > 0) {
          const baseRev = latestReceipt?.newRevision ?? input.expectedContentRevision;
          const baseToken = latestReceipt?.windowToken ?? input.windowToken;
          const totalChars = baseToken.totalChars;
          const tx = await executeUnifiedDocumentTransaction(this.env, {
            hostChannelId: channelId,
            authUser,
            actor,
            request: {
              opId: `${input.opId}:tail`,
              spans: [
                {
                  source: { kind: "flow", channelId },
                  expectedRevision: baseRev,
                  from: totalChars,
                  to: totalChars,
                  windowToken: baseToken,
                  expectedText: "",
                  appendAtTail: true,
                },
              ],
              insertText: input.tailAppendText,
            },
          });
          latestReceipt = tx.results[0];
          appendedBlockId = latestReceipt?.focusBlockId;
        }

        if (!latestReceipt) {
          throw new Error("No document changes were committed");
        }
        const refreshedHistory = await readSelectionHistory(this.env, {
          channelId,
          principal: actor.principal,
          order: "position",
          limit: MAX_DOCUMENT_WINDOW_CHUNKS,
        });
        const refreshedWindow = projectHistoryPayloadWindow(channelId, refreshedHistory);
        return {
          contentRevision: latestReceipt.newRevision,
          windowToken: latestReceipt.windowToken ?? refreshedWindow.view.windowToken!,
          blocks: latestReceipt.blocks ?? refreshedWindow.view.blocks ?? [],
          sections: sectionsFromWindow(refreshedWindow),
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
      if (match(att)) action(socket);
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

  async onSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const att = socket.deserializeAttachment() as ChannelDocumentSocketAttachment | null;
    if (!att || att.kind !== "channel-doc" || typeof message === "string") return;
    const session = this.bind(att.channelId, att.windowScopeHash);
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
