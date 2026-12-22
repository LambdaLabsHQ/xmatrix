import {
  createHumanPacketState,
  humanPacketDispose,
  humanPacketPush,
  humanPacketTake,
  isDeferredHumanFrame as mbtIsDeferredHumanFrame,
  resolveHumanPacketMs as mbtResolveHumanPacketMs,
} from "#mbt/lib_core";
import { mobilePlatform } from "../mobile-power";
import type { ParsedSocketFrame } from "./reconnecting-socket";

function extractFrameFields(value: unknown): {
  frameType: string;
  blockId: string;
  status: string;
  hasLiveRev: boolean;
  liveRev: number;
  hasVisibleText: boolean;
} {
  if (!value || typeof value !== "object") {
    return { frameType: "", blockId: "", status: "", hasLiveRev: false, liveRev: 0, hasVisibleText: false };
  }
  const record = value as {
    type?: unknown;
    blockId?: unknown;
    liveRev?: unknown;
    status?: unknown;
    body?: unknown;
    append?: unknown;
  };
  const hasVisibleText =
    (typeof record.body === "string" && record.body.trim().length > 0) ||
    (typeof record.append === "string" && record.append.trim().length > 0);
  return {
    frameType: typeof record.type === "string" ? record.type : "",
    blockId: typeof record.blockId === "string" ? record.blockId : "",
    status: typeof record.status === "string" ? record.status : "",
    hasLiveRev: typeof record.liveRev === "number" && Number.isInteger(record.liveRev),
    liveRev: typeof record.liveRev === "number" && Number.isInteger(record.liveRev) ? record.liveRev : 0,
    hasVisibleText,
  };
}

/** Transport deferral only; validation and authorization remain with the owner. */
export function isDeferredHumanFrame(value: unknown): boolean {
  const fields = extractFrameFields(value);
  return mbtIsDeferredHumanFrame(
    fields.frameType,
    fields.status,
    fields.hasLiveRev,
    fields.liveRev,
    fields.hasVisibleText,
  );
}

export const HUMAN_PACKET_MS = 16;
/** Z3-proved iOS WS packet coalescing floor (`ws_packet_coalesce_ms >= 100`). */
/** @testonly */
export const IOS_HUMAN_PACKET_MS = 100;

/**
 * Returns the deferred-frame coalescing window for the current JS context
 * (works both on the main thread and inside Dedicated/Shared Web Workers):
 * 100 ms (10 Hz) on iOS and Android (native shells and phone browsers) to cut
 * main-thread & radio wakeups by 6.25x, 16 ms (60 Hz) on desktop. Control frames
 * and chat messages still flush immediately at 0 ms.
 */
export function resolveHumanPacketMs(explicitMs?: number): number {
  const hasExplicit = typeof explicitMs === "number";
  return mbtResolveHumanPacketMs(hasExplicit, hasExplicit ? explicitMs : 0, Boolean(mobilePlatform()));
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
  const state = createHumanPacketState();
  let frames: ParsedSocketFrame[] = [];
  let timer: unknown = null;

  function take(): ParsedSocketFrame[] {
    const hadTimer = humanPacketTake(state);
    if (hadTimer && timer !== null) clearTimer(timer);
    timer = null;
    const packet = frames;
    frames = [];
    return packet;
  }

  function flush(): void {
    const packet = take();
    if (packet.length) options.deliver(packet);
  }

  return {
    push(data: unknown): void {
      let frame: ParsedSocketFrame;
      try {
        frame = typeof data === "string" ? { kind: "json", value: JSON.parse(data) } : { kind: "raw", data };
      } catch {
        frame = { kind: "raw", data };
      }
      const fields = frame.kind === "json"
        ? extractFrameFields(frame.value)
        : { frameType: "", blockId: "", status: "", hasLiveRev: false, liveRev: 0, hasVisibleText: false };
      const action = humanPacketPush(
        state,
        frame.kind === "json",
        fields.frameType,
        fields.blockId,
        fields.status,
        fields.hasLiveRev,
        fields.liveRev,
        fields.hasVisibleText,
        typeof data === "string" ? data.length : 0,
      );
      if (action === "ignore") return;
      frames.push(frame);
      if (action === "flush") {
        flush();
      } else if (action === "start_timer") {
        timer = setTimer(flush, packetMs);
      }
    },
    flush,
    dispose(): void {
      const hadTimer = humanPacketDispose(state);
      if (hadTimer && timer !== null) clearTimer(timer);
      timer = null;
      frames = [];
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
