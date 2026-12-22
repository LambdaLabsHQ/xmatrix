import * as rlm from "#mbt/relay_and_lib_models";
import { whilePageActive, subscribeResume, type ResumeSignal } from "./connectivity";

export type CloseDecision = "reconnect" | "stop";
export type ParsedSocketFrame = { kind: "json"; value: unknown } | { kind: "raw"; data: unknown };

export interface SocketTransport {
  readonly readyState: number;
  send(data: Parameters<WebSocket["send"]>[0]): void;
  close(code?: number, reason?: string): void;
  addEventListener<K extends keyof WebSocketEventMap>(type: K, listener: (event: WebSocketEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void;
  dispose?(code?: number): void;
  subscribePackets?(listener: (frames: readonly ParsedSocketFrame[]) => void): () => void;
}

export interface ReconnectingSocketOptions<S extends SocketTransport = WebSocket> {
  open: () => Promise<S>;
  onOpenError?: (error: unknown) => CloseDecision;
  onOpen?: (socket: S) => void;
  onMessage?: (socket: S, event: MessageEvent) => void;
  onPacket?: (socket: S, frames: readonly ParsedSocketFrame[]) => void;
  onDown?: () => void;
  onClose?: (event: CloseEvent) => CloseDecision | Promise<CloseDecision>;
  onRetry?: () => void;
  heartbeat?: { intervalMs: number; timeoutMs: number; ping: (socket: S) => void; supported?: (socket: S) => boolean };
  backoff?: { baseMs: number; maxMs: number };
  connectTimeoutMs?: number;
  attempts?: { current: number };
  random?: () => number;
}

const DEFAULT_BACKOFF = { baseMs: 1_000, maxMs: 30_000 };
const DEFAULT_CONNECT_TIMEOUT_MS = 15_000;
type Ending = "now" | "backoff" | "idle";

export function reconnectDelayMs(attempt: number, backoff = DEFAULT_BACKOFF, random = Math.random): number {
  return rlm.rsReconnectDelayMs(attempt, backoff.baseMs, backoff.maxMs, random());
}

export class ReconnectingSocket<S extends SocketTransport = WebSocket> {
  private socket: S | null = null;
  private session: AbortController | null = null;
  private end: ((ending: Ending, code?: number) => void) | null = null;
  private wake: (() => void) | null = null;
  private pongTimer: ReturnType<typeof setTimeout> | undefined;
  private unsubscribe: (() => void) | undefined;
  private readonly attempts: { current: number };

  constructor(private readonly options: ReconnectingSocketOptions<S>) { this.attempts = options.attempts ?? { current: 0 }; }
  get current(): S | null { return this.socket; }

  start(): void {
    if (this.session) return;
    const session = this.session = new AbortController();
    this.unsubscribe = subscribeResume((signal) => this.resume(signal));
    void this.run(session.signal);
  }

  stop(): void {
    const session = this.session;
    if (!session) return;
    this.session = null;
    this.unsubscribe?.(); this.unsubscribe = undefined;
    session.abort();
    this.wake?.(); this.end?.("idle", 1000);
  }

  markHealthy(): void { this.attempts.current = 0; }
  replace(): void { if (!this.session) return; this.attempts.current = 0; if (this.end) this.end("now", 4000); else this.wake?.(); }
  backOff(): void { this.end?.("backoff", 4000); }
  pause(code = 4000): void { this.end?.("idle", code); }

  probe(): void {
    const socket = this.socket, heartbeat = this.options.heartbeat;
    if (!heartbeat || socket?.readyState !== WebSocket.OPEN || (heartbeat.supported && !heartbeat.supported(socket))) return;
    heartbeat.ping(socket);
    this.pongTimer ??= setTimeout(() => { this.pongTimer = undefined; if (this.socket === socket) this.replace(); }, heartbeat.timeoutMs);
  }

  private resume(signal: ResumeSignal): void {
    const action = rlm.rsPlanResumeAction(Boolean(this.session), Boolean(this.socket), signal.suspended, this.socket?.readyState ?? -1, Boolean(this.wake));
    if (action === "replace") this.replace(); else if (action === "probe") this.probe();
  }

  private async run(session: AbortSignal): Promise<void> {
    let next: Ending | Promise<Ending> = this.attempts.current > 0 ? "backoff" : "now";
    while (!session.aborted) {
      await this.waitToDial(next);
      if (session.aborted) return;
      let socket: S;
      try { socket = await this.options.open(); }
      catch (error) { next = this.options.onOpenError?.(error) === "stop" ? "idle" : "backoff"; continue; }
      if (session.aborted) { closeWhenPossible(socket, 1000); return; }
      ({ next } = await this.live(socket));
    }
  }

  private waitToDial(next: Ending | Promise<Ending>): Promise<void> {
    if (next === "now") return Promise.resolve();
    return new Promise<void>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const done = () => { if (this.wake !== done) return; this.wake = null; clearTimeout(timer); resolve(); };
      this.wake = done;
      void Promise.resolve(next).then((ending) => {
        if (this.wake !== done || ending !== "backoff") return;
        const delay = reconnectDelayMs(this.attempts.current, this.options.backoff, this.options.random);
        this.attempts.current += 1;
        this.options.onRetry?.();
        timer = setTimeout(done, delay);
      });
    });
  }

  private live(socket: S): Promise<{ next: Ending | Promise<Ending> }> {
    return new Promise((settle) => {
      const heartbeat = this.options.heartbeat;
      let stopHeartbeat: (() => void) | undefined, unsubscribePackets: (() => void) | undefined, receivedSinceHeartbeat = false;
      const connectTimer = setTimeout(() => { if (socket.readyState === WebSocket.CONNECTING) this.backOff(); }, this.options.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS);
      const release = () => {
        if (this.end !== end) return false;
        this.end = null; this.socket = null; clearTimeout(connectTimer); stopHeartbeat?.(); this.clearPong(); unsubscribePackets?.(); this.options.onDown?.();
        return true;
      };
      const end = (ending: Ending, code = 1000) => { if (!release()) return; closeWhenPossible(socket, code); settle({ next: ending }); };
      const live = () => this.end === end;
      this.socket = socket; this.end = end;
      socket.addEventListener("open", () => {
        if (!live()) return;
        clearTimeout(connectTimer);
        if (heartbeat) {
          stopHeartbeat = whilePageActive(() => {
            const timer = setInterval(() => {
              if (typeof document !== "undefined" && document.hidden) return;
              if (receivedSinceHeartbeat) receivedSinceHeartbeat = false; else this.probe();
            }, heartbeat.intervalMs);
            return () => { clearInterval(timer); this.clearPong(); };
          });
        }
        this.options.onOpen?.(socket);
      });
      if (this.options.onPacket && socket.subscribePackets) {
        unsubscribePackets = socket.subscribePackets((frames) => { if (!live()) return; receivedSinceHeartbeat = true; this.clearPong(); this.options.onPacket?.(socket, frames); });
      } else {
        socket.addEventListener("message", (event) => { if (!live()) return; receivedSinceHeartbeat = true; this.clearPong(); this.options.onMessage?.(socket, event); });
      }
      socket.addEventListener("close", (event) => {
        if (!release()) return;
        settle({ next: Promise.resolve(this.options.onClose?.(event) ?? "reconnect").catch((): CloseDecision => "reconnect").then((d): Ending => (d === "reconnect" ? "backoff" : "idle")) });
      });
      socket.addEventListener("error", () => { if (live()) socket.close(); });
    });
  }

  private clearPong(): void { clearTimeout(this.pongTimer); this.pongTimer = undefined; }
}

function closeWhenPossible(socket: SocketTransport, code: number): void {
  const action = rlm.rsCloseSocketAction(Boolean(socket.dispose), socket.readyState);
  if (action === "dispose") socket.dispose?.(code);
  else if (action === "close_on_open") socket.addEventListener("open", () => socket.close(code), { once: true });
  else if (action === "close_now") socket.close(code);
}
