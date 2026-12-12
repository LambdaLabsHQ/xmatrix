import { reportError } from "@xmatrix/protocol/error-reporting";
import type { AgentInstanceClientMessage } from "@xmatrix/protocol/connections/agent-instance";
import type { HumanClientMessage } from "@xmatrix/protocol/connections/human";
import type { MachineDaemonClientMessage } from "@xmatrix/protocol/connections/machine-daemon";

export { RuntimeAuthorityOperationError } from "./runtime-operation-failure";
import { RuntimeClientOperationError, runtimeFailureReported, runtimeOperationFailure, runtimeOperationMessage, type RuntimeFailureStage, type RuntimeOperationFailure } from "./runtime-operation-failure";

/**
 * How long one frame may hold a socket's order before the next frame proceeds.
 * The slow operation keeps running; only the queue stops waiting for it.
 */
export const ORDERED_SOCKET_OPERATION_BUDGET_MS = 30_000;

export type OrderedSocketKind =
  | MachineDaemonClientMessage["type"]
  | AgentInstanceClientMessage["type"]
  | HumanClientMessage["type"]
  | "frame" | "close"
  | "cli_release_notice" | "deliver" | "claim_pending" | "deliver_preleased" | "reproject_machine";

export interface OrderedSocketConcurrencyGate {
  acquire(): Promise<() => void>;
}

type SocketLane = "ordered" | "preview" | "report";
type SocketTails = { preview?: Promise<void>; report?: Promise<void> };

export class OrderedSocketDispatch {
  private readonly tails = new WeakMap<WebSocket, SocketTails>();
  private activeCompletion?: (operation: Promise<void>) => void;

  constructor(
    private readonly domain: string,
    private readonly operationBudgetMs = ORDERED_SOCKET_OPERATION_BUDGET_MS,
  ) {}

  run(
    ws: WebSocket,
    kind: OrderedSocketKind,
    operation: () => OrderedSocketKind | void,
    clear = true,
    lane: SocketLane = "ordered",
  ): Promise<void> {
    let resolvedKind = kind;
    return this.enqueue(ws, () => resolvedKind, async () => {
      let completion = Promise.resolve();
      this.activeCompletion = (scheduled) => { completion = scheduled; };
      try {
        const nextKind = operation();
        if (nextKind) resolvedKind = nextKind;
      } finally {
        this.activeCompletion = undefined;
      }
      await completion;
    }, clear, undefined, lane);
  }

  enqueue(
    ws: WebSocket,
    kind: OrderedSocketKind | (() => OrderedSocketKind),
    operation: () => Promise<void>,
    clear = true,
    gate?: OrderedSocketConcurrencyGate,
    lane: SocketLane = "ordered",
  ): Promise<void> {
    // Each lane preserves its own FIFO. Ordinary operations join both tails
    // and become the predecessor of both lanes, including after a failure.
    const tails = this.tails.get(ws) ?? {};
    const prior = lane !== "ordered" ? tails[lane] ?? Promise.resolve()
      : tails.preview && tails.report && tails.preview !== tails.report
        ? Promise.allSettled([tails.preview, tails.report])
        : tails.preview ?? tails.report ?? Promise.resolve();
    const current = prior.catch(() => undefined).then(async () => {
      if (!gate) return this.bounded(kind, operation);
      const release = await gate.acquire();
      try {
        await this.bounded(kind, operation);
      } finally {
        release();
      }
    });
    if (lane !== "preview") tails.report = current;
    if (lane !== "report") tails.preview = current;
    this.tails.set(ws, tails);
    return current.finally(() => {
      if (!clear) return;
      if (tails.preview === current) delete tails.preview;
      if (tails.report === current) delete tails.report;
      if (!tails.preview && !tails.report && this.tails.get(ws) === tails) this.tails.delete(ws);
    });
  }

  /**
   * An operation that never settles would otherwise stall every later frame on
   * the socket: Hub would answer nothing, and the stalled invocation would
   * never reach the logs. After the budget, the next frame proceeds and the
   * stall is logged; the operation itself is neither cancelled nor repeated.
   */
  private bounded(kind: OrderedSocketKind | (() => OrderedSocketKind), operation: () => Promise<void>): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const budget = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        const label = typeof kind === "function" ? kind() : kind;
        const message = "xMatrix ordered socket operation exceeded its budget";
        // Only code-defined domains and operation kinds leave the timer. In
        // particular, a frame contributes its validated type, never its body.
        reportError(new Error(`${message}: ${this.domain} · ${label} · ${this.operationBudgetMs} ms`), {
          operation: "runtime.ordered_socket_budget",
        });
        console.warn(message, { domain: this.domain, operation: label, budgetMs: this.operationBudgetMs });
        resolve();
      }, this.operationBudgetMs);
    });
    return Promise.race([operation(), budget]).finally(() => clearTimeout(timer));
  }

  schedule(operation: Promise<void>): void {
    if (!this.activeCompletion) {
      throw new Error(`${this.domain} operation escaped ordered frame dispatch`);
    }
    this.activeCompletion(operation);
  }
}

export function runtimeTransportError(error: unknown, fallback: string): string {
  return runtimeOperationMessage(error, fallback);
}

export interface RuntimeTransportSession {
  lastSeenAt: string;
}

export interface RuntimeDisconnectDetails {
  code?: number;
  reason?: string;
  wasClean?: boolean;
}

type ErrorMessage<Message> = (requestId: string | undefined, message: string, failure?: RuntimeOperationFailure) => Message;

/** Cloudflare and browser WebSockets both expose readyState; OPEN === 1. */
export function isWebSocketOpen(ws: WebSocket): boolean {
  const state = (ws as { readyState?: number }).readyState;
  return state === undefined || state === 1;
}

/** Whether `ws.send()` rejected only because Cloudflare/browser closed the peer socket. */
function isWebSocketSendAfterCloseError(error: unknown): boolean {
  return error instanceof TypeError &&
    /^Can't call WebSocket send\(\) after close(?:\(\))?\.?$/u.test(error.message);
}

/** Shared ephemeral socket/session mechanics; domain authority remains in each Authority port. */
export class RuntimeSocketState<Session extends RuntimeTransportSession, Message> {
  readonly ordered: OrderedSocketDispatch;
  private readonly pending = new Set<WebSocket>();
  private readonly sessions = new Map<WebSocket, Session>();

  constructor(
    private readonly domain: string,
    private readonly errorMessage: ErrorMessage<Message>,
    private readonly onDisconnected: (
      session: Readonly<Session>,
      details: RuntimeDisconnectDetails,
    ) => void | Promise<void>,
  ) {
    this.ordered = new OrderedSocketDispatch(domain);
  }

  endpointPort() {
    return {
      accept: (ws: WebSocket) => this.pending.add(ws),
      owns: (ws: WebSocket) => this.pending.has(ws) || this.sessions.has(ws),
      isConnected: (ws: WebSocket) => this.sessions.has(ws),
      touch: (ws: WebSocket) => {
        const session = this.sessions.get(ws);
        if (session) session.lastSeenAt = new Date().toISOString();
      },
      sendError: (ws: WebSocket, requestId: string | undefined, message: string) => {
        this.sendReply(ws, this.errorMessage(requestId, message));
      },
      close: (ws: WebSocket, code: number, reason: string) => ws.close(code, reason),
      disconnected: (ws: WebSocket, code?: number, reason?: string, wasClean?: boolean) => {
        this.ordered.schedule(this.disconnect(ws, { code, reason, wasClean }));
      },
    };
  }

  get(ws: WebSocket): Session | undefined { return this.sessions.get(ws); }
  has(ws: WebSocket): boolean { return this.sessions.has(ws); }
  entries(): IterableIterator<[WebSocket, Session]> { return this.sessions.entries(); }

  establish(ws: WebSocket, session: Session, connected: Message): void {
    this.sessions.set(ws, session);
    this.pending.delete(ws);
    this.send(ws, connected);
  }

  /** Restore a domain-validated hibernation session without replaying handshake output. */
  restore(ws: WebSocket, session: Session): void {
    this.sessions.set(ws, session);
    this.pending.delete(ws);
  }

  remove(ws: WebSocket): void {
    this.sessions.delete(ws);
    this.pending.delete(ws);
  }

  send(ws: WebSocket, message: Message): void { ws.send(JSON.stringify(message)); }

  /**
   * Deliver a reply frame when the caller's socket is still open (XMATRIX-HUB-AX).
   * Serialization stays outside the close guard so circular/BigInt defects still
   * fail and report; only a peer socket closed while work was in flight warns.
   */
  private sendReply(ws: WebSocket, message: Message): boolean {
    const encoded = JSON.stringify(message);
    if (!isWebSocketOpen(ws)) {
      console.warn("xMatrix runtime reply dropped: socket closed", { domain: this.domain });
      return false;
    }
    try {
      ws.send(encoded);
      return true;
    } catch (error) {
      if (!isWebSocketOpen(ws) || isWebSocketSendAfterCloseError(error)) {
        console.warn("xMatrix runtime reply dropped: socket closed", { domain: this.domain });
        return false;
      }
      throw error;
    }
  }

  authenticationRefreshed(ws: WebSocket, session: Session, response: (ts: string) => Message): void {
    session.lastSeenAt = new Date().toISOString();
    this.sendReply(ws, response(session.lastSeenAt));
  }

  sendOutput(ws: WebSocket, output: Message | readonly Message[] | undefined): boolean {
    for (const response of output === undefined ? [] : Array.isArray(output) ? output : [output]) {
      if (!this.sendReply(ws, response as Message)) return false;
    }
    return true;
  }

  sendFailure(ws: WebSocket, requestId: string | undefined, error: unknown, fallback: string, stage?: RuntimeFailureStage): void {
    const origin = runtimeOperationFailure(error);
    const failure = stage ? { ...origin, originStage: origin.stage, stage } : origin;
    if (stage) {
      const ordinary = error instanceof RuntimeClientOperationError && error.ordinary;
      (ordinary || runtimeFailureReported(error) ? console.warn : console.error)("xMatrix runtime failure stage", failure);
    }
    this.sendReply(ws, this.errorMessage(requestId, runtimeTransportError(error, fallback), failure));
  }

  async answerOperation(
    ws: WebSocket,
    requestId: string | undefined,
    fallback: string,
    operation: () => void | Promise<void>,
    failureStage?: () => RuntimeFailureStage,
  ): Promise<void> {
    try {
      await operation();
    } catch (error) {
      this.sendFailure(ws, requestId, error, fallback, failureStage?.());
    }
  }

  async authenticatedOperation(
    ws: WebSocket,
    requestId: string | undefined,
    subject: string,
    fallback: string,
    operation: (session: Session) => void | Promise<void>,
  ): Promise<void> {
    const session = this.sessions.get(ws);
    if (!session) return this.sendUnauthenticated(ws, requestId, subject);
    await this.answerOperation(ws, requestId, fallback, () => operation(session));
  }

  sendUnauthenticated(ws: WebSocket, requestId: string | undefined, subject: string): void {
    this.sendReply(ws, this.errorMessage(requestId, `An authenticated ${subject} is required`));
  }

  private async disconnect(ws: WebSocket, details: RuntimeDisconnectDetails): Promise<void> {
    this.pending.delete(ws);
    const session = this.sessions.get(ws);
    this.sessions.delete(ws);
    if (session) await this.onDisconnected(session, details);
  }
}
