import type { ParsedSocketFrame } from "./reconnecting-socket";

/** Transport deferral only; validation and authorization remain with the owner. */
export function isDeferredHumanFrame(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  switch ((value as { type?: unknown }).type) {
    case "instance_activity":
    case "instance_live":
    case "channel_block_state":
    case "instance_records":
    case "presence":
    case "enhanced_presence":
    case "observable_event":
    case "agent_lifecycle":
    case "channel_updated":
      return true;
    default:
      return false;
  }
}

export const HUMAN_PACKET_MS = 16;
/** Z3-proved iOS WS packet coalescing floor (`ws_packet_coalesce_ms >= 100`). */
export const IOS_HUMAN_PACKET_MS = 100;
const MAX_PACKET_FRAMES = 256;
const MAX_PACKET_CHARACTERS = 1_048_576;

/**
 * Returns the deferred-frame coalescing window for the current JS context
 * (works both on the main thread and inside Dedicated/Shared Web Workers):
 * 100 ms (10 Hz) on iOS WKWebView/Safari to cut main-thread & radio wakeups by
 * 6.25x, 16 ms (60 Hz) on desktop. Control frames and chat messages still flush
 * immediately at 0 ms.
 */
export function resolveHumanPacketMs(explicitMs?: number): number {
  if (typeof explicitMs === "number" && explicitMs > 0) return explicitMs;
  if (typeof document !== "undefined" && document.documentElement?.getAttribute("data-desktop-platform") === "ios") {
    return IOS_HUMAN_PACKET_MS;
  }
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (/\b(iPhone|iPad|iPod)\b/u.test(ua)) return IOS_HUMAN_PACKET_MS;
  return HUMAN_PACKET_MS;
}

/** Lossless FIFO packets. A control frame flushes earlier state and itself at once. */
export function createHumanFramePackets(options: {
  deliver: (frames: ParsedSocketFrame[]) => void;
  setTimer?: (callback: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
  packetMs?: number;
}) {
  const setTimer = options.setTimer ?? ((callback, ms) => setTimeout(callback, ms));
  const clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  const packetMs = resolveHumanPacketMs(options.packetMs);
  let frames: ParsedSocketFrame[] = [];
  let characters = 0;
  let timer: unknown = null;
  let disposed = false;

  function take(): ParsedSocketFrame[] {
    if (timer !== null) clearTimer(timer);
    timer = null;
    const packet = frames;
    frames = [];
    characters = 0;
    return packet;
  }

  function flush(): void {
    const packet = take();
    if (packet.length) options.deliver(packet);
  }

  return {
    push(data: unknown): void {
      if (disposed) return;
      let frame: ParsedSocketFrame;
      try {
        frame = typeof data === "string" ? { kind: "json", value: JSON.parse(data) } : { kind: "raw", data };
      } catch {
        frame = { kind: "raw", data };
      }
      frames.push(frame);
      characters += typeof data === "string" ? data.length : 0;
      if (frame.kind !== "json" || !isDeferredHumanFrame(frame.value)
        || frames.length >= MAX_PACKET_FRAMES || characters >= MAX_PACKET_CHARACTERS) {
        flush();
      } else if (timer === null) {
        timer = setTimer(flush, packetMs);
      }
    },
    flush,
    dispose(): void {
      disposed = true;
      take();
    },
  };
}

export type HumanWorkerCommand =
  | { type: "connect"; url: string }
  | { type: "send"; data: string }
  | { type: "close"; code?: number; reason?: string };

export type HumanWorkerEvent =
  | { type: "ready" }
  | { type: "open" }
  | { type: "error" }
  | { type: "packet"; frames: ParsedSocketFrame[] }
  | { type: "close"; code: number; reason: string; wasClean: boolean }
  | { type: "failed" };
