import { createScope, type Disposer, type Scope } from "@/lib/lifecycle/scope";
import { createHumanFramePackets, type HumanWorkerCommand, type HumanWorkerEvent } from "./human-frame-packets";
import type { ParsedSocketFrame, SocketTransport } from "./reconnecting-socket";

export interface HumanSocketTransport extends SocketTransport {
  subscribePackets(listener: (frames: readonly ParsedSocketFrame[]) => void): () => void;
}

export interface HumanSocketWorker {
  postMessage(command: HumanWorkerCommand): void;
  addEventListener(type: "message", listener: (event: MessageEvent<HumanWorkerEvent>) => void): void;
  addEventListener(type: "error" | "messageerror", listener: (event: Event) => void): void;
  terminate(): void;
}

export interface WorkerBackendHandle {
  connect(): void;
  send(text: string): void;
  close(code?: number, reason?: string): void;
  dispose(code: number): void;
  release(): void;
}

export interface FallbackBackendHandle {
  send(text: string): void;
  close(code?: number, reason?: string): void;
  dispose(code: number): void;
}

export interface WorkerTransportHooks {
  readonly scope: Scope<"task">;
  readonly isOpen: () => boolean;
  readonly isClosed: () => boolean;
  onWorkerEvent(event: HumanWorkerEvent): void;
  onWorkerFailed(): void;
  onOpen(): void;
  onPacket(frames: readonly ParsedSocketFrame[]): void;
  onError(): void;
  onClose(code: number, reason: string, wasClean: boolean): void;
}

export interface WorkerBackedTransportOptions {
  startupTimeoutMs?: number;
  onUnavailable: () => void;
  openWorker?: (hooks: WorkerTransportHooks) => WorkerBackendHandle;
  openFallback: (hooks: WorkerTransportHooks) => FallbackBackendHandle;
}

/**
 * Shared functional transport lifecycle backed by `Scope`: defers start by one
 * macrotask (matching native WebSocket listener semantics), arms a startup
 * watchdog for the worker channel, transparently falls back before `ready`,
 * and disposes every timer/listener/channel atomically on close or dispose.
 */
export function createWorkerBackedTransport(options: WorkerBackedTransportOptions): HumanSocketTransport {
  const scope = createScope("task", "worker-socket-transport");
  const events = new EventTarget();
  const listeners = new Set<(frames: readonly ParsedSocketFrame[]) => void>();
  const startupTimeoutMs = options.startupTimeoutMs ?? 3_000;

  let readyState = 0;
  let workerReady = false;
  let worker: WorkerBackendHandle | undefined;
  let fallback: FallbackBackendHandle | undefined;
  let cancelStartup: Disposer | undefined;

  const clearStartup = () => { cancelStartup?.(); cancelStartup = undefined; };
  const deliver = (frames: readonly ParsedSocketFrame[]) => { for (const listener of listeners) listener(frames); };
  const opened = () => {
    if (readyState !== 0) return;
    readyState = 1;
    events.dispatchEvent(new Event("open"));
  };
  const closed = (code: number, reason: string, wasClean: boolean) => {
    if (readyState === 3) return;
    readyState = 3;
    clearStartup();
    const activeWorker = worker;
    worker = undefined;
    fallback = undefined;
    activeWorker?.release();
    scope.dispose();
    events.dispatchEvent(new CloseEvent("close", { code, reason, wasClean }));
    listeners.clear();
  };

  const hooks: WorkerTransportHooks = {
    scope,
    isOpen: () => readyState === 1,
    isClosed: () => readyState === 3,
    onOpen: opened,
    onPacket: (frames) => { if (readyState === 1) deliver(frames); },
    onError: () => { events.dispatchEvent(new Event("error")); },
    onClose: closed,
    onWorkerFailed: () => failWorker(),
    onWorkerEvent(data) {
      if (readyState === 3) return;
      switch (data.type) {
        case "ready":
          if (workerReady || readyState !== 0) return;
          clearStartup();
          workerReady = true;
          worker?.connect();
          return;
        case "open": opened(); return;
        case "error": events.dispatchEvent(new Event("error")); return;
        case "packet": if (readyState === 1) deliver(data.frames); return;
        case "close": closed(data.code, data.reason, data.wasClean); return;
        case "failed": failWorker(); return;
      }
    },
  };

  function startFallback(): void {
    if (readyState !== 0) return;
    try {
      fallback = options.openFallback(hooks);
    } catch {
      closed(1006, "", false);
    }
  }

  function failWorker(): void {
    if (readyState === 3) return;
    options.onUnavailable();
    clearStartup();
    const activeWorker = worker;
    worker = undefined;
    activeWorker?.release();
    if (!workerReady && readyState === 0) startFallback();
    else closed(1006, "", false);
  }

  // Match native WebSocket: callers can attach listeners before any event fires.
  scope.timeout(() => {
    if (readyState !== 0) return;
    if (!options.openWorker) { startFallback(); return; }
    try {
      worker = options.openWorker(hooks);
      cancelStartup = scope.timeout(failWorker, startupTimeoutMs);
    } catch {
      failWorker();
    }
  }, 0);

  return {
    get readyState() { return readyState; },
    addEventListener(type, listener, listenerOptions) {
      events.addEventListener(type, listener as EventListener, listenerOptions);
    },
    subscribePackets(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    send(data) {
      if (readyState === 0) throw new DOMException("Socket is still connecting", "InvalidStateError");
      if (readyState !== 1) return;
      if (typeof data !== "string") throw new TypeError("The Human socket sends text frames only");
      if (fallback) fallback.send(data);
      else worker?.send(data);
    },
    close(code, reason) {
      if (readyState >= 2) return;
      readyState = 2;
      clearStartup();
      if (fallback) { fallback.close(code, reason); return; }
      if (worker && workerReady) worker.close(code, reason);
      else closed(code ?? 1000, reason ?? "", true);
    },
    dispose(code = 1000) {
      if (readyState === 3) return;
      readyState = 3;
      clearStartup();
      const activeFallback = fallback;
      const activeWorker = worker;
      fallback = undefined;
      worker = undefined;
      activeFallback?.dispose(code);
      activeWorker?.dispose(code);
      scope.dispose();
      listeners.clear();
    },
  };
}

/** A per-owner opener: infrastructure failure uses native transport on the next dial. */
export function createWorkerSocketOpener(options: {
  createWorker: () => HumanSocketWorker;
  openNative?: (url: string) => SocketTransport;
  startupTimeoutMs?: number;
}): (url: string) => HumanSocketTransport {
  let useWorker = true;
  return (url) => createWorkerBackedTransport({
    startupTimeoutMs: options.startupTimeoutMs,
    onUnavailable: () => { useWorker = false; },
    openWorker: useWorker ? (hooks) => {
      const worker = options.createWorker();
      let live = true;
      const post = (command: HumanWorkerCommand) => {
        try { if (live) worker.postMessage(command); }
        catch { hooks.onWorkerFailed(); }
      };
      const release = () => { if (!live) return; live = false; worker.terminate(); };
      const failed = () => { if (live) hooks.onWorkerFailed(); };
      worker.addEventListener("message", ({ data }) => { if (live) hooks.onWorkerEvent(data); });
      worker.addEventListener("error", failed);
      worker.addEventListener("messageerror", failed);
      return {
        connect: () => post({ type: "connect", url }),
        send: (data) => post({ type: "send", data }),
        close: (code, reason) => post({ type: "close", code, reason }),
        dispose: release,
        release,
      };
    } : undefined,
    openFallback(hooks) {
      const packets = createHumanFramePackets({ deliver: hooks.onPacket });
      hooks.scope.defer(() => packets.dispose());
      const socket = (options.openNative ?? ((target) => new WebSocket(target)))(url);
      let live = true;
      socket.addEventListener("open", () => { if (live) hooks.onOpen(); });
      socket.addEventListener("message", (event) => { if (live && hooks.isOpen()) packets.push(event.data); });
      socket.addEventListener("close", (event) => {
        if (!live) return;
        live = false;
        packets.flush();
        hooks.onClose(event.code, event.reason, event.wasClean);
      });
      socket.addEventListener("error", () => {
        if (!live) return;
        packets.flush();
        hooks.onError();
      });
      return {
        send: (text) => socket.send(text),
        close: (code, reason) => { packets.dispose(); socket.close(code, reason); },
        dispose: (code) => {
          live = false;
          packets.dispose();
          if (socket.readyState === 0) socket.addEventListener("open", () => socket.close(code), { once: true });
          else if (socket.readyState === 1) socket.close(code);
        },
      };
    },
  });
}
