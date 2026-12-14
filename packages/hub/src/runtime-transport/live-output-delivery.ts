import {
  isPlainRecord,
  parseHumanChannelBlockStateMessage,
  parseLiveBlockDraftRecord,
  parseWorkingPresenceRecord,
  utf8ByteLength,
} from "@xmatrix/protocol";
import { readBoundedRequestBody } from "../request-body";
import { boundedText, parseLiveOutputFrame, type ChannelLiveOutputFrame } from "./live-output-watches";

/**
 * Live output between cells. An Instance's socket lives in its owner's cell
 * and a watcher's sockets in the watcher's own, so a watch travels from the
 * watcher's cell to the owner's, and frames travel back. Every request here
 * is billed, so a person's frames of one moment travel together.
 */

/** The watcher's cell tells an owner's cell of a watch it authorized. */
export const RELAY_RUNTIME_CHANNEL_LIVE_WATCH_PATH = "/internal/product/channel-live-watch";
/** An owner's cell hands a watcher's cell that person's frames. */
export const RELAY_RUNTIME_INSTANCE_LIVE_PATH = "/internal/product/instance-live";
export const RUNTIME_CHANNEL_LIVE_WATCH_URL = `https://relay-runtime${RELAY_RUNTIME_CHANNEL_LIVE_WATCH_PATH}`;
export const RUNTIME_INSTANCE_LIVE_URL = `https://relay-runtime${RELAY_RUNTIME_INSTANCE_LIVE_PATH}`;

/** How long a person's frames are gathered before one request carries them. */
export const INSTANCE_LIVE_BATCH_MS = 100;
/** Frames one request carries; with a request in flight, later frames past this are dropped. */
export const INSTANCE_LIVE_BATCH_FRAMES = 64;
const INSTANCE_LIVE_BODY_BYTES = 256_000;
/** What the frames of one request may weigh, leaving room for the envelope around them. */
const INSTANCE_LIVE_FRAME_BYTES = INSTANCE_LIVE_BODY_BYTES - 1_000;

/** One person's frames, as their own cell receives them. */
export interface InstanceLiveDelivery {
  userId: string;
  frames: ChannelLiveOutputFrame[];
}

interface PendingDelivery {
  frames: string[];
  bytes: number;
  cancelWait?: () => void;
  /** At most one full batch ahead of an urgent snapshot, even when the receiver stalls. */
  preceding?: string[];
}

/**
 * Gathers each person's frames for `INSTANCE_LIVE_BATCH_MS` and sends them as
 * one request. A person has one request in flight at a time, so their frames
 * arrive in the order they were written; frames that come while it is in
 * flight wait in the next one. Urgent frames can start one additional bounded
 * batch when the ordinary batch is full, without building a promise per frame.
 */
export class InstanceLiveOutbox {
  private readonly gathering = new Map<string, PendingDelivery>();
  private readonly inFlight = new Map<string, Promise<void>>();
  private droppedFull = 0;

  constructor(
    /** Sends one body to the person's cell; a failure is this batch's loss and no other's. */
    private readonly send: (userId: string, body: string) => Promise<unknown>,
    /** Keeps the cell alive until the batch is sent (the Durable Object's waitUntil). */
    private readonly keepAlive: (task: Promise<unknown>) => void,
    private readonly batchMs = INSTANCE_LIVE_BATCH_MS,
  ) {}

  /** Takes one frame as its JSON text. False when the person's batch is full and the frame is dropped. */
  add(userId: string, encodedFrame: string): boolean {
    return this.queue(userId, encodedFrame, false);
  }

  /** Wake the same per-user sender, keeping earlier cursors and deltas ahead of the snapshot. */
  flushImmediate(userId: string, encodedFrames: readonly string[]): boolean {
    let accepted = false;
    for (const frame of encodedFrames) {
      if (!this.queue(userId, frame, true)) break;
      accepted = true;
    }
    if (encodedFrames.length) this.gathering.get(userId)?.cancelWait?.();
    return accepted;
  }

  private queue(userId: string, encodedFrame: string, urgent: boolean): boolean {
    const bytes = utf8ByteLength(encodedFrame) + 1;
    if (bytes > INSTANCE_LIVE_FRAME_BYTES) {
      this.droppedFull += 1;
      return false;
    }
    let batch = this.gathering.get(userId);
    if (!batch) {
      batch = { frames: [], bytes: 0 };
      this.gathering.set(userId, batch);
      this.keepAlive(this.sendAfterWindow(userId, batch));
    }
    const isBlockState = encodedFrame.includes('"type":"channel_block_state"');
    if (batch.frames.length >= INSTANCE_LIVE_BATCH_FRAMES || batch.bytes + bytes > INSTANCE_LIVE_FRAME_BYTES) {
      if (urgent && !batch.preceding) {
        batch.preceding = batch.frames;
        batch.frames = [];
        batch.bytes = 0;
      } else {
        if (isBlockState) {
          // Under multi-AI bursts, never let noisy cursor/telemetry frames crowd out
          // `channel_block_state` text frames or periodic self-healing keyframes.
          while (batch.frames.length >= INSTANCE_LIVE_BATCH_FRAMES || batch.bytes + bytes > INSTANCE_LIVE_FRAME_BYTES) {
            const dropIdx = batch.frames.findIndex((existing) => !existing.includes('"type":"channel_block_state"'));
            if (dropIdx === -1) break;
            const [evicted] = batch.frames.splice(dropIdx, 1);
            batch.bytes -= utf8ByteLength(evicted!) + 1;
            this.droppedFull += 1;
          }
        }
        if (batch.frames.length >= INSTANCE_LIVE_BATCH_FRAMES || batch.bytes + bytes > INSTANCE_LIVE_FRAME_BYTES) {
          this.droppedFull += 1;
          return false;
        }
      }
    }
    batch.frames.push(encodedFrame);
    batch.bytes += bytes;
    return true;
  }

  private async sendAfterWindow(userId: string, batch: PendingDelivery): Promise<void> {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, this.batchMs);
      batch.cancelWait = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    batch.cancelWait = undefined;
    await this.inFlight.get(userId);
    // Until this point, even repeated urgent flushes shared this one pending batch.
    this.gathering.delete(userId);
    const task = Promise.resolve().then(async () => {
      if (batch.preceding) await this.dispatchBatch(userId, batch.preceding);
      await this.dispatchBatch(userId, batch.frames);
    });
    this.inFlight.set(userId, task);
    try {
      await task;
    } finally {
      if (this.inFlight.get(userId) === task) this.inFlight.delete(userId);
    }
  }

  private async dispatchBatch(userId: string, frames: readonly string[]): Promise<void> {
    if (this.droppedFull > 0) {
      // A full batch means a watcher's cell answers slower than frames arrive.
      console.warn("Live output frames dropped: a watcher's cell is behind", { frames: this.droppedFull });
      this.droppedFull = 0;
    }
    try {
      await this.send(userId, `{"userId":${JSON.stringify(userId)},"frames":[${frames.join(",")}]}`);
    } catch (error) {
      console.warn("Live output cross-cell delivery failed", { errorCode: error instanceof Error ? error.name : "unknown" });
    }
  }
}

/** Bounds the bytes before parsing, then every frame as the Instance's own cell bounded it. */
export async function readInstanceLiveDelivery(request: Request): Promise<InstanceLiveDelivery | undefined> {
  const body = await readBoundedRequestBody(request, INSTANCE_LIVE_BODY_BYTES);
  if (!body) return undefined;
  let value: unknown;
  try { value = JSON.parse(new TextDecoder().decode(body)); } catch { return undefined; }
  if (!isPlainRecord(value) || !boundedText(value.userId, 200) || !Array.isArray(value.frames) ||
      value.frames.length === 0 || value.frames.length > INSTANCE_LIVE_BATCH_FRAMES) return undefined;
  const frames: ChannelLiveOutputFrame[] = [];
  for (const entry of value.frames) {
    if (isPlainRecord(entry) && entry.type === "working_presence") {
      const record = parseWorkingPresenceRecord(entry.record);
      if (!record || !boundedText(entry.channelId, 180)) return undefined;
      frames.push({ type: "working_presence", channelId: entry.channelId, record });
      continue;
    }
    if (isPlainRecord(entry) && entry.type === "channel_live_block_draft") {
      const draft = parseLiveBlockDraftRecord(entry.draft);
      if (!draft || !boundedText(entry.channelId, 180)) return undefined;
      frames.push({ type: "channel_live_block_draft", channelId: entry.channelId, draft });
      continue;
    }
    if (isPlainRecord(entry) && entry.type === "channel_block_state") {
      const blockState = parseHumanChannelBlockStateMessage(entry);
      if (!blockState) return undefined;
      frames.push(blockState);
      continue;
    }
    const frame = parseLiveOutputFrame(entry);
    if (!frame || !boundedText((entry as { instanceId?: unknown }).instanceId, 200)) return undefined;
    const rawActorName = (entry as { actorName?: unknown }).actorName;
    if (rawActorName !== undefined && !boundedText(rawActorName, 120)) return undefined;
    frames.push({
      type: "instance_live",
      ...frame,
      instanceId: (entry as { instanceId: string }).instanceId,
      ...(typeof rawActorName === "string" ? { actorName: rawActorName } : {}),
    });
  }
  return { userId: value.userId, frames };
}
