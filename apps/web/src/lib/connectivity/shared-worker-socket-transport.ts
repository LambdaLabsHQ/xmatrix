import type {
  SharedClientRole,
  SharedHumanWorkerCommand,
  SharedHumanWorkerEvent,
} from "./human-shared-socket-worker";
import {
  createWorkerBackedTransport,
  type HumanSocketTransport,
} from "./worker-socket-transport";

export interface SharedHumanWorkerPortLike {
  postMessage(command: SharedHumanWorkerCommand): void;
  addEventListener(type: "message", listener: (event: MessageEvent<SharedHumanWorkerEvent>) => void): void;
  addEventListener(type: "messageerror", listener: (event: Event) => void): void;
  start?(): void;
  close?(): void;
}

export interface SharedHumanWorkerLike {
  readonly port: SharedHumanWorkerPortLike;
  addEventListener(type: "error", listener: (event: Event) => void): void;
}

export const SHARED_SOCKET_DISABLE_STORAGE_KEY = "xmatrix.disable-shared-socket";

/**
 * SharedWorker hot connection pool is strictly opt-in for the Chrome extension
 * and degrades seamlessly when disabled or when SharedWorker is unavailable.
 */
export function isSharedHumanSocketEnabled(isExtension: boolean): boolean {
  if (!isExtension || typeof SharedWorker !== "function") return false;
  if (typeof globalThis !== "undefined" &&
      (globalThis as Record<string, unknown>).__xmatrixDisableSharedSocket === true) {
    return false;
  }
  try {
    if (typeof window !== "undefined" && window.localStorage.getItem(SHARED_SOCKET_DISABLE_STORAGE_KEY) === "1") {
      return false;
    }
  } catch { /* Storage access unavailable; rely on SharedWorker startup fallback if needed. */ }
  return true;
}

/**
 * Per-owner opener backed by a browser-wide SharedWorker, with automatic
 * fallback to the dedicated Worker / native WebSocket opener if SharedWorker
 * is unavailable or fails to start.
 */
export function createSharedWorkerSocketOpener(options: {
  createSharedWorker: () => SharedHumanWorkerLike;
  fallbackOpener: (url: string) => HumanSocketTransport;
  userId: string;
  focusChannelId?: () => string | null;
  clientRole?: SharedClientRole;
  startupTimeoutMs?: number;
}): (url: string) => HumanSocketTransport {
  let useShared = true;
  return (url) => {
    if (!useShared || !options.userId) return options.fallbackOpener(url);
    const focusKey = options.focusChannelId?.() ?? null;
    const clientRole = options.clientRole ?? "app";
    return createWorkerBackedTransport({
      startupTimeoutMs: options.startupTimeoutMs,
      onUnavailable: () => { useShared = false; },
      openWorker(hooks) {
        const worker = options.createSharedWorker();
        const port = worker.port;
        let live = true;
        port.start?.();
        const detachPageHide = typeof window !== "undefined"
          ? hooks.scope.listen(window, "pagehide", () => {
              try { if (live) port.postMessage({ type: "dispose" }); } catch { /* ignore during teardown */ }
            })
          : undefined;
        const release = () => {
          if (!live) return;
          live = false;
          detachPageHide?.();
          try { port.close?.(); } catch { /* already closed */ }
        };
        const post = (command: SharedHumanWorkerCommand) => {
          try { if (live) port.postMessage(command); }
          catch { hooks.onWorkerFailed(); }
        };
        const failed = () => { if (live) hooks.onWorkerFailed(); };
        worker.addEventListener("error", failed);
        port.addEventListener("messageerror", failed);
        port.addEventListener("message", ({ data }) => {
          if (!live) return;
          if (data.type === "port-ping") { post({ type: "port-pong" }); return; }
          hooks.onWorkerEvent(data);
        });
        return {
          connect: () => post({ type: "connect", url, userId: options.userId, focusKey, clientRole }),
          send: (data) => post({ type: "send", data }),
          close: (code, reason) => post({ type: "close", code, reason }),
          dispose(code) {
            if (!live) return;
            try {
              if (code === 4000) port.postMessage({ type: "close", code, reason: "dispose" });
              else port.postMessage({ type: "dispose" });
            } catch { /* port already closed */ }
            release();
          },
          release,
        };
      },
      openFallback(hooks) {
        const transport = options.fallbackOpener(url);
        let live = true;
        transport.addEventListener("open", () => { if (live) hooks.onOpen(); });
        hooks.scope.defer(transport.subscribePackets((frames) => { if (live) hooks.onPacket(frames); }));
        transport.addEventListener("close", (event) => {
          if (!live) return;
          live = false;
          hooks.onClose(event.code, event.reason, event.wasClean);
        });
        transport.addEventListener("error", () => { if (live) hooks.onError(); });
        return {
          send: (text) => transport.send(text),
          close: (code, reason) => transport.close(code, reason),
          dispose: (code) => { live = false; transport.dispose?.(code); },
        };
      },
    });
  };
}

/** Immediately closes every pooled SharedWorker connection owned by `userId` (called on sign-out). */
export function sendClearSharedUser(
  userId: string,
  createSharedWorker: () => SharedHumanWorkerLike,
): void {
  if (!userId) return;
  try {
    const port = createSharedWorker().port;
    port.start?.();
    port.postMessage({ type: "clear-user", userId });
    setTimeout(() => { try { port.close?.(); } catch { /* ignore */ } }, 100);
  } catch { /* SharedWorker unavailable or already terminated. */ }
}
