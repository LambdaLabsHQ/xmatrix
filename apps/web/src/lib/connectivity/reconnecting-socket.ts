import { NATIVE_SUSPEND_EVENT, subscribeResume, type ResumeSignal } from "./connectivity";

/**
 * The one way the web client keeps a WebSocket up (docs/architecture/client-resilience.md).
 * Every live connection gets the same guarantees from here instead of each
 * owner re-deriving them:
 *
 * - one dial at a time: a delayed redial never opens a second socket;
 * - jittered exponential backoff, reset only when the owner says the session
 *   works (not when a socket merely opens: a restarting server accepts and
 *   closes at once);
 * - a dial that hangs is abandoned after `connectTimeoutMs`;
 * - an optional heartbeat that replaces a socket the OS dropped without a
 *   close event (sleep, NAT, network change);
 * - on resume (connectivity.ts): a suspended page replaces its socket, a page
 *   with no socket dials at once, a live one is probed.
 */

export type CloseDecision = "reconnect" | "stop";

export type ParsedSocketFrame =
  | { kind: "json"; value: unknown }
  | { kind: "raw"; data: unknown };

/** The capabilities shared by native sockets and the Human Worker transport. */
export interface SocketTransport {
  readonly readyState: number;
  send(data: Parameters<WebSocket["send"]>[0]): void;
  close(code?: number, reason?: string): void;
  addEventListener<K extends keyof WebSocketEventMap>(
    type: K,
    listener: (event: WebSocketEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  /** Releases a transport immediately when its owner is replaced or stopped. */
  dispose?(code?: number): void;
  subscribePackets?(listener: (frames: readonly ParsedSocketFrame[]) => void): () => void;
}

export interface ReconnectingSocketOptions<S extends SocketTransport = WebSocket> {
  /** Opens one socket (after any ticket request it needs). Rejecting schedules a retry unless `onOpenError` returns `"stop"`. */
  open: () => Promise<S>;
  /** Decides whether a rejected `open()` backs off or pauses idle until `replace()`. */
  onOpenError?: (error: unknown) => CloseDecision;
  onOpen?: (socket: S) => void;
  onMessage?: (socket: S, event: MessageEvent) => void;
  /** A transport packet is delivered once; the owner applies and flushes it once. */
  onPacket?: (socket: S, frames: readonly ParsedSocketFrame[]) => void;
  /** The current socket is gone (closed, replaced or stopped). */
  onDown?: () => void;
  /** Its close event, after `onDown`. A promise defers the redial until it settles. */
  onClose?: (event: CloseEvent) => CloseDecision | Promise<CloseDecision>;
  /**
   * A redial now waits out backoff: an attempt failed or the socket closed.
   * A socket replaced on purpose (resume, silent socket) dials at once and
   * does not call this.
   */
  onRetry?: () => void;
  heartbeat?: {
    intervalMs: number;
    timeoutMs: number;
    ping: (socket: S) => void;
    /** Whether this socket's server answers pings; a server that does not is never timed out. */
    supported?: (socket: S) => boolean;
  };
  backoff?: { baseMs: number; maxMs: number };
  connectTimeoutMs?: number;
  /** Shared attempt counter, so a re-created owner keeps backing off. */
  attempts?: { current: number };
  /** Injected for tests. */
  random?: () => number;
}

const DEFAULT_BACKOFF = { baseMs: 1_000, maxMs: 30_000 };
const DEFAULT_CONNECT_TIMEOUT_MS = 15_000;

/** Equal jitter: half the exponential step, plus a random half. */
export function reconnectDelayMs(attempt: number, backoff = DEFAULT_BACKOFF, random = Math.random): number {
  const ceiling = Math.min(backoff.maxMs, backoff.baseMs * 2 ** Math.min(attempt, 16));
  return ceiling / 2 + random() * (ceiling / 2);
}

/** When the next dial comes after a socket's life ends. */
type Ending = "now" | "backoff" | "idle";

/** `start` runs one loop: dial, live with the socket until its life ends, wait, dial again. */
export class ReconnectingSocket<S extends SocketTransport = WebSocket> {
  private socket: S | null = null;
  private session: AbortController | null = null;
  /** Settles the current socket's life; present only while one lives. */
  private end: ((ending: Ending, code?: number) => void) | null = null;
  /** Ends the current wait for a dial; present only while the loop waits. */
  private wake: (() => void) | null = null;
  private pongTimer: ReturnType<typeof setTimeout> | undefined;
  private unsubscribe: (() => void) | undefined;
  private readonly attempts: { current: number };

  constructor(private readonly options: ReconnectingSocketOptions<S>) {
    this.attempts = options.attempts ?? { current: 0 };
  }

  /** The live socket, if any. */
  get current(): S | null {
    return this.socket;
  }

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
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    session.abort();
    this.wake?.();
    this.end?.("idle", 1000);
  }

  /** The session works: the next failure starts backing off from the beginning. */
  markHealthy(): void {
    this.attempts.current = 0;
  }

  /** Drop the current socket and dial again at once. */
  replace(): void {
    if (!this.session) return;
    this.attempts.current = 0;
    if (this.end) this.end("now", 4000);
    else this.wake?.();
  }

  /** Drop the current socket and dial again after backoff (the server refused this attempt). */
  backOff(): void {
    this.end?.("backoff", 4000);
  }

  /** Drop the current socket and wait idle until `replace()` wakes a fresh dial. */
  pause(code = 4000): void {
    this.end?.("idle", code);
  }

  /** Send a heartbeat now; a dead socket is replaced when it stays silent. */
  probe(): void {
    const socket = this.socket;
    const heartbeat = this.options.heartbeat;
    if (!heartbeat || socket?.readyState !== WebSocket.OPEN) return;
    if (heartbeat.supported && !heartbeat.supported(socket)) return;
    heartbeat.ping(socket);
    // A second probe must not push the deadline back, or our own pings would
    // keep a half-open socket alive.
    this.pongTimer ??= setTimeout(() => {
      this.pongTimer = undefined;
      if (this.socket === socket) this.replace();
    }, heartbeat.timeoutMs);
  }

  private resume(signal: ResumeSignal): void {
    if (!this.session) return;
    const socket = this.socket;
    if (socket && signal.suspended) {
      // An iOS WebView or a slept laptop resumes with a socket that reports
      // OPEN (or CONNECTING) and is dead; a ping would wait out its timeout.
      this.replace();
      return;
    }
    if (socket?.readyState === WebSocket.OPEN) {
      this.probe();
      return;
    }
    // Waiting out a backoff while the page is back only delays recovery.
    if (!socket && this.wake) this.replace();
  }

  private async run(session: AbortSignal): Promise<void> {
    // A re-created owner keeps backing off.
    let next: Ending | Promise<Ending> = this.attempts.current > 0 ? "backoff" : "now";
    while (!session.aborted) {
      await this.waitToDial(next);
      if (session.aborted) return;
      let socket: S;
      try {
        socket = await this.options.open();
      } catch (error) {
        next = this.options.onOpenError?.(error) === "stop" ? "idle" : "backoff";
        continue;
      }
      if (session.aborted) {
        closeWhenPossible(socket, 1000);
        return;
      }
      ({ next } = await this.live(socket));
    }
  }

  /**
   * Waits until the next dial: at once, after backoff, or (idle) until woken.
   * A close whose owner has not decided yet waits for that decision, and is
   * wakeable meanwhile; a backoff counts as one retry only if it is waited out.
   */
  private waitToDial(next: Ending | Promise<Ending>): Promise<void> {
    if (next === "now") return Promise.resolve();
    return new Promise<void>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const done = () => {
        if (this.wake !== done) return;
        this.wake = null;
        clearTimeout(timer);
        resolve();
      };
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

  /** Lives with one socket until its life ends, and says how (a close says once its owner decides). */
  private live(socket: S): Promise<{ next: Ending | Promise<Ending> }> {
    return new Promise((settle) => {
      const heartbeat = this.options.heartbeat;
      let pingTimer: ReturnType<typeof setInterval> | undefined;
      let unsubscribePackets: (() => void) | undefined;
      let receivedSinceHeartbeat = false;
      let heartbeatArmed = false;
      const pageHidden = () => typeof document !== "undefined" && document.hidden;
      const stopHeartbeat = () => {
        clearInterval(pingTimer);
        pingTimer = undefined;
      };
      const startHeartbeat = () => {
        if (!heartbeat || !heartbeatArmed || pingTimer !== undefined || pageHidden()) return;
        pingTimer = setInterval(() => {
          if (pageHidden()) return;
          // Any inbound traffic within the last heartbeat window already proves
          // the connection is live; skip redundant radio ping/pong round-trips.
          if (receivedSinceHeartbeat) {
            receivedSinceHeartbeat = false;
            return;
          }
          this.probe();
        }, heartbeat.intervalMs);
      };
      // A hidden page or a suspended app keeps no heartbeat clock: the timer
      // would wake the CPU every interval only to find the page hidden. The
      // resume path probes or replaces the socket when the page comes back.
      const onLifecycle = (event: Event) => {
        if (event.type === NATIVE_SUSPEND_EVENT || pageHidden()) stopHeartbeat();
        else startHeartbeat();
      };
      const watchLifecycle = (watch: boolean) => {
        if (typeof window === "undefined" || typeof document === "undefined") return;
        const method = watch ? "addEventListener" : "removeEventListener";
        document[method]("visibilitychange", onLifecycle);
        window[method](NATIVE_SUSPEND_EVENT, onLifecycle);
      };
      const connectTimer = setTimeout(() => {
        if (socket.readyState === WebSocket.CONNECTING) this.backOff();
      }, this.options.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS);
      /** The socket is gone: release what was its, once. */
      const release = () => {
        if (this.end !== end) return false;
        this.end = null;
        this.socket = null;
        clearTimeout(connectTimer);
        stopHeartbeat();
        if (heartbeatArmed) watchLifecycle(false);
        heartbeatArmed = false;
        this.clearPong();
        unsubscribePackets?.();
        this.options.onDown?.();
        return true;
      };
      const end = (ending: Ending, code = 1000) => {
        if (!release()) return;
        closeWhenPossible(socket, code);
        settle({ next: ending });
      };
      const live = () => this.end === end;
      this.socket = socket;
      this.end = end;
      socket.addEventListener("open", () => {
        if (!live()) return;
        clearTimeout(connectTimer);
        if (heartbeat) {
          heartbeatArmed = true;
          watchLifecycle(true);
          startHeartbeat();
        }
        this.options.onOpen?.(socket);
      });
      if (this.options.onPacket && socket.subscribePackets) {
        unsubscribePackets = socket.subscribePackets((frames) => {
          if (!live()) return;
          receivedSinceHeartbeat = true;
          this.clearPong();
          this.options.onPacket?.(socket, frames);
        });
      } else {
        socket.addEventListener("message", (event) => {
          if (!live()) return;
          // Any frame proves the connection is alive.
          receivedSinceHeartbeat = true;
          this.clearPong();
          this.options.onMessage?.(socket, event);
        });
      }
      socket.addEventListener("close", (event) => {
        if (!release()) return;
        settle({ next: Promise.resolve(this.options.onClose?.(event) ?? "reconnect")
          .catch((): CloseDecision => "reconnect")
          .then((decision): Ending => decision === "reconnect" ? "backoff" : "idle") });
      });
      socket.addEventListener("error", () => {
        if (live()) socket.close();
      });
    });
  }

  private clearPong(): void {
    clearTimeout(this.pongTimer);
    this.pongTimer = undefined;
  }
}

/** Closing a CONNECTING socket logs a browser error; let it open, then close it. */
function closeWhenPossible(socket: SocketTransport, code: number): void {
  if (socket.dispose) {
    socket.dispose(code);
    return;
  }
  if (socket.readyState === WebSocket.CONNECTING) {
    socket.addEventListener("open", () => socket.close(code), { once: true });
    return;
  }
  if (socket.readyState === WebSocket.OPEN) socket.close(code);
}
