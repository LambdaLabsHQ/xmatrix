import type { Hono } from "hono";
import { HUB_ROUTES, lowercaseHex, timingSafeEqual } from "@xmatrix/protocol";
import { jsonErrors, requireMachineDaemonAuth } from "./index-shared";
import { relayRuntimeCellsForOwners, relayRuntimeSingleCell } from "./relay-authority-locator";
import { getChannel } from "./space-reads";
import type { Env } from "./types";

export const RELAY_RUNTIME_HANDOFF_RELAY_PATH = "/internal/product-control/handoff-relay";
export const RELAY_RUNTIME_HANDOFF_PIPE_REGISTER_PATH = "/internal/handoff-pipe/register";
export const RELAY_RUNTIME_HANDOFF_PIPE_REQUEST_PATH = "/internal/handoff-pipe/request";
export const RELAY_RUNTIME_HANDOFF_PIPE_CONNECT_PATH = "/internal/handoff-pipe/connect";

const TRANSFER_ID_RE = /^[A-Za-z0-9_-]{8,128}$/u;
const MAX_TICKETS = 512;
const MAX_TICKET_TTL_MS = 10 * 60 * 1_000;
const RELAY_TOKEN_TTL_MS = 90 * 1_000;
const MAX_PIPE_FRAME_BYTES = 128 * 1024;
const MAX_BUFFERED_FRAMES = 8;
const MAX_BUFFERED_BYTES = 512 * 1024;

export interface HandoffPipeTicket {
  transferId: string;
  sourceOwnerUserId: string;
  sourceMachineId: string;
  sourceHostId: string;
  channelId: string;
  expiresAtMs: number;
}

interface ActivePipeSession {
  ticket: HandoffPipeTicket;
  senderToken?: string;
  receiverToken?: string;
  tokensExpiresAtMs?: number;
  sender?: WebSocket;
  receiver?: WebSocket;
  pendingForSender: ArrayBuffer[];
  pendingForReceiver: ArrayBuffer[];
  pendingBytes: number;
}

interface SocketRole {
  transferId: string;
  role: "sender" | "receiver";
}

function randomHexToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return lowercaseHex(bytes);
}

function validTransferId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return TRANSFER_ID_RE.test(trimmed) ? trimmed : undefined;
}

function validBoundedString(value: unknown, max = 200): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : undefined;
}

/**
 * Pure volatile-RAM blind binary WebSocket pipe broker inside `RelayRuntimeLive`.
 *
 * Zero bytes are ever written to Durable Object storage, PostgreSQL, or R2.
 * Frames are end-to-end encrypted (X25519 + ChaCha20-Poly1305) by the two
 * daemons before entering the pipe; this broker never inspects payload content.
 */
export class HandoffPipeBroker {
  private readonly sessions = new Map<string, ActivePipeSession>();
  private readonly socketRoles = new Map<WebSocket, SocketRole>();

  private pruneExpired(now = Date.now()): void {
    for (const [transferId, session] of this.sessions) {
      if (session.ticket.expiresAtMs <= now) {
        this.teardown(transferId, 1001, "Handoff pipe expired");
      }
    }
  }

  private teardown(transferId: string, code: number, reason: string): void {
    const session = this.sessions.get(transferId);
    if (!session) return;
    this.sessions.delete(transferId);
    for (const ws of [session.sender, session.receiver]) {
      if (!ws) continue;
      this.socketRoles.delete(ws);
      try {
        ws.close(code, reason);
      } catch {
        // Socket may already be closed.
      }
    }
  }

  register(input: Record<string, unknown>): Response {
    const now = Date.now();
    this.pruneExpired(now);
    const transferId = validTransferId(input.transferId);
    const sourceOwnerUserId = validBoundedString(input.sourceOwnerUserId);
    const sourceMachineId = validBoundedString(input.sourceMachineId);
    const sourceHostId = typeof input.sourceHostId === "string" ? input.sourceHostId.trim().slice(0, 160) : "";
    const channelId = validBoundedString(input.channelId);
    if (!transferId || !sourceOwnerUserId || !sourceMachineId || !channelId) {
      return Response.json({ error: "Invalid handoff pipe registration" }, { status: 400 });
    }
    const rawExpiry = typeof input.expiresAt === "string" ? Date.parse(input.expiresAt) : NaN;
    const expiresAtMs = Number.isFinite(rawExpiry)
      ? Math.min(rawExpiry, now + MAX_TICKET_TTL_MS)
      : now + MAX_TICKET_TTL_MS;
    if (expiresAtMs <= now) {
      return Response.json({ error: "Handoff pipe ticket already expired" }, { status: 400 });
    }
    while (this.sessions.size >= MAX_TICKETS) {
      const oldest = this.sessions.keys().next().value;
      if (!oldest) break;
      this.teardown(oldest, 1001, "Handoff pipe capacity reached");
    }
    this.sessions.set(transferId, {
      ticket: { transferId, sourceOwnerUserId, sourceMachineId, sourceHostId, channelId, expiresAtMs },
      pendingForSender: [],
      pendingForReceiver: [],
      pendingBytes: 0,
    });
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  }

  peekTicket(transferId: string): HandoffPipeTicket | undefined {
    this.pruneExpired();
    return this.sessions.get(transferId)?.ticket;
  }

  mintTokens(input: Record<string, unknown>): Response {
    const now = Date.now();
    this.pruneExpired(now);
    const transferId = validTransferId(input.transferId);
    const sourceMachineId = validBoundedString(input.sourceMachineId);
    if (!transferId || !sourceMachineId) {
      return Response.json({ error: "Invalid handoff relay request" }, { status: 400 });
    }
    const session = this.sessions.get(transferId);
    if (!session || session.ticket.sourceMachineId !== sourceMachineId) {
      return Response.json({ error: "Handoff transfer not found or expired" }, { status: 404 });
    }
    if (input.authorized !== true) {
      return Response.json({ error: "Not authorized for handoff transfer" }, { status: 403 });
    }
    // Reset any earlier stalled sockets for a fresh relay attempt.
    for (const ws of [session.sender, session.receiver]) {
      if (!ws) continue;
      this.socketRoles.delete(ws);
      try { ws.close(1000, "Superseded by retry"); } catch { /* ignore */ }
    }
    session.sender = undefined;
    session.receiver = undefined;
    session.pendingForSender = [];
    session.pendingForReceiver = [];
    session.pendingBytes = 0;
    const senderToken = randomHexToken();
    const receiverToken = randomHexToken();
    session.senderToken = senderToken;
    session.receiverToken = receiverToken;
    session.tokensExpiresAtMs = Math.min(now + RELAY_TOKEN_TTL_MS, session.ticket.expiresAtMs);
    return Response.json({
      sourceOwnerUserId: session.ticket.sourceOwnerUserId,
      sourceMachineId: session.ticket.sourceMachineId,
      sourceHostId: session.ticket.sourceHostId,
      channelId: session.ticket.channelId,
      senderToken,
      receiverToken,
    }, { headers: { "cache-control": "no-store" } });
  }

  connect(request: Request, acceptWebSocket: (socket: WebSocket) => void): Response {
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return Response.json({ error: "WebSocket upgrade required" }, { status: 426 });
    }
    const now = Date.now();
    this.pruneExpired(now);
    const url = new URL(request.url);
    const transferId = validTransferId(url.searchParams.get("transferId"));
    const role = url.searchParams.get("role");
    const token = validBoundedString(url.searchParams.get("token"), 256);
    if (!transferId || (role !== "sender" && role !== "receiver") || !token) {
      return Response.json({ error: "Invalid handoff pipe parameters" }, { status: 400 });
    }
    const session = this.sessions.get(transferId);
    if (!session || !session.tokensExpiresAtMs || session.tokensExpiresAtMs <= now) {
      return Response.json({ error: "Handoff pipe not found or expired" }, { status: 404 });
    }
    const expected = role === "sender" ? session.senderToken : session.receiverToken;
    if (!expected || !timingSafeEqual(token, expected)) {
      return Response.json({ error: "Invalid handoff pipe token" }, { status: 403 });
    }
    // Single-use token consumption.
    if (role === "sender") session.senderToken = undefined;
    else session.receiverToken = undefined;

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    acceptWebSocket(server);
    this.socketRoles.set(server, { transferId, role });
    if (role === "sender") {
      session.sender = server;
      for (const queued of session.pendingForSender) {
        try { server.send(queued); } catch { this.teardown(transferId, 1011, "Pipe send failed"); break; }
      }
      session.pendingForSender = [];
    } else {
      session.receiver = server;
      for (const queued of session.pendingForReceiver) {
        try { server.send(queued); } catch { this.teardown(transferId, 1011, "Pipe send failed"); break; }
      }
      session.pendingForReceiver = [];
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  owns(socket: WebSocket): boolean {
    return this.socketRoles.has(socket);
  }

  handleMessage(socket: WebSocket, message: string | ArrayBuffer): boolean {
    const info = this.socketRoles.get(socket);
    if (!info) return false;
    const session = this.sessions.get(info.transferId);
    if (!session) {
      this.socketRoles.delete(socket);
      try { socket.close(1001, "Handoff pipe ended"); } catch { /* ignore */ }
      return true;
    }
    // E2EE wire frames are strictly binary and bounded.
    if (!(message instanceof ArrayBuffer) || message.byteLength === 0 || message.byteLength > MAX_PIPE_FRAME_BYTES) {
      this.teardown(info.transferId, 1008, "Invalid handoff pipe frame");
      return true;
    }
    const peer = info.role === "sender" ? session.receiver : session.sender;
    if (peer) {
      try {
        peer.send(message);
      } catch {
        this.teardown(info.transferId, 1011, "Peer pipe closed");
      }
      return true;
    }
    const queue = info.role === "sender" ? session.pendingForReceiver : session.pendingForSender;
    if (queue.length >= MAX_BUFFERED_FRAMES || session.pendingBytes + message.byteLength > MAX_BUFFERED_BYTES) {
      this.teardown(info.transferId, 1009, "Handoff pipe buffer exceeded");
      return true;
    }
    queue.push(message);
    session.pendingBytes += message.byteLength;
    return true;
  }

  handleClose(socket: WebSocket): boolean {
    const info = this.socketRoles.get(socket);
    if (!info) return false;
    this.teardown(info.transferId, 1000, "Peer disconnected");
    return true;
  }
}

/** Register an ephemeral handoff P2P pipe ticket in volatile RAM on `cell-0`. */
export async function registerHandoffPipeTicket(env: Env, input: {
  transferId: string;
  sourceOwnerUserId: string;
  sourceMachineId: string;
  sourceHostId: string;
  channelId: string;
  expiresAt?: string;
}): Promise<void> {
  if (!env.RELAY_RUNTIME) return;
  const cell = relayRuntimeSingleCell(env);
  await cell.fetch(new Request(`https://relay-runtime${RELAY_RUNTIME_HANDOFF_PIPE_REGISTER_PATH}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  }));
}

export function registerHandoffP2pRoutes(app: Hono<{ Bindings: Env }>): void {
  app.post(HUB_ROUTES.machine_daemon_handoff_relay, (c) => jsonErrors(c, async () => {
    const principal = await requireMachineDaemonAuth(c.req.raw, c.env);
    const body = await c.req.json().catch(() => ({})) as Record<string, unknown>;
    const transferId = validTransferId(body.transferId);
    const sourceMachineId = validBoundedString(body.sourceMachineId);
    if (!transferId || !sourceMachineId) {
      return c.json({ error: "Invalid handoff relay request" }, 400);
    }
    const cell = relayRuntimeSingleCell(c.env);
    // Peek ticket to verify cross-owner Channel access when needed.
    const ticketRes = await cell.fetch(new Request(
      `https://relay-runtime${RELAY_RUNTIME_HANDOFF_PIPE_REQUEST_PATH}?peek=1&transferId=${encodeURIComponent(transferId)}`,
      { method: "GET" },
    ));
    if (!ticketRes.ok) {
      return c.json({ error: "Handoff transfer not found or expired" }, 404);
    }
    const ticket = await ticketRes.json<HandoffPipeTicket>();
    let authorized = principal.ownerUserId === ticket.sourceOwnerUserId;
    if (!authorized) {
      const channel = await getChannel(c.env, {
        channelId: ticket.channelId,
        principal: { kind: "user", id: principal.ownerUserId },
      }).catch(() => null);
      authorized = Boolean(channel);
    }
    if (!authorized) {
      return c.json({ error: "Not authorized for this handoff transfer" }, 403);
    }
    const mintedRes = await cell.fetch(new Request(`https://relay-runtime${RELAY_RUNTIME_HANDOFF_PIPE_REQUEST_PATH}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ transferId, sourceMachineId, authorized: true }),
    }));
    if (!mintedRes.ok) {
      const err = await mintedRes.json<{ error?: string }>().catch(() => ({} as { error?: string }));
      return c.json({ error: err.error ?? "Handoff relay unavailable" }, mintedRes.status as 400 | 403 | 404);
    }
    const minted = await mintedRes.json<{
      sourceOwnerUserId: string;
      sourceMachineId: string;
      sourceHostId: string;
      senderToken: string;
      receiverToken: string;
    }>();
    const pipePath = HUB_ROUTES.machine_daemon_handoff_pipe;
    const [sourceCell] = relayRuntimeCellsForOwners(c.env, [minted.sourceOwnerUserId]);
    if (!sourceCell) {
      return c.json({ error: "Source machine runtime cell unavailable" }, 503);
    }
    const wakeRes = await sourceCell.fetch(new Request(`https://relay-runtime${RELAY_RUNTIME_HANDOFF_RELAY_PATH}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ownerUserId: minted.sourceOwnerUserId,
        machineId: minted.sourceMachineId,
        hostId: minted.sourceHostId,
        transferId,
        pipePath,
        pipeToken: minted.senderToken,
      }),
    }));
    const wakeBody = await wakeRes.json<{ delivered?: boolean }>().catch(() => ({ delivered: false }));
    if (!wakeRes.ok || wakeBody.delivered !== true) {
      return c.json({ error: "Source daemon is not connected for E2EE handoff relay" }, 503);
    }
    return c.json({ pipePath, pipeToken: minted.receiverToken }, 200, { "cache-control": "no-store" });
  }));

  app.get(HUB_ROUTES.machine_daemon_handoff_pipe, async (c) => {
    const cell = relayRuntimeSingleCell(c.env);
    const incoming = new URL(c.req.url);
    const target = new URL(`https://relay-runtime${RELAY_RUNTIME_HANDOFF_PIPE_CONNECT_PATH}`);
    target.search = incoming.search;
    return cell.fetch(new Request(target.toString(), {
      method: "GET",
      headers: c.req.raw.headers,
    }));
  });
}
