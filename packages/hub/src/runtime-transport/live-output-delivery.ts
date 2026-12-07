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

/**
 * Gathers each person's frames for `INSTANCE_LIVE_BATCH_MS` and sends them as
 * one request. A person has one request in flight at a time, so their frames
 * arrive in the order they were written; frames that come while it is in
 * flight wait in the next one. A batch that is full drops what comes after
 * it: the reader sees the gap in `seq` and discards the text it holds.
 */
export class InstanceLiveOutbox {
  private readonly gathering = new Map<string, { frames: string[]; bytes: number; cancelWait?: () => void }>();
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
    const bytes = utf8ByteLength(encodedFrame) + 1;
    const batch = this.gathering.get(userId);
    if (!batch) {
      const opened: { frames: string[]; bytes: number; cancelWait?: () => void } = { frames: [encodedFrame], bytes };
      this.gathering.set(userId, opened);
      this.keepAlive(this.sendAfterWindow(userId, opened));
      return true;
    }
    if (batch.frames.length >= INSTANCE_LIVE_BATCH_FRAMES || batch.bytes + bytes > INSTANCE_LIVE_FRAME_BYTES) {
      this.droppedFull += 1;
      return false;
    }
    batch.frames.push(encodedFrame);
    batch.bytes += bytes;
    return true;
  }

  /**
   * Sends an urgent snapshot batch (such as a late-joiner cursor replay on watch grant)
   * without waiting for the `batchMs` coalescing window, while preserving per-user FIFO order.
   */
  flushImmediate(userId: string, encodedFrames: readonly string[]): boolean {
    if (encodedFrames.length === 0) return false;
    const existing = this.gathering.get(userId);
    if (existing) {
      this.gathering.delete(userId);
      existing.cancelWait?.();
    }
    const frames: string[] = existing ? [...existing.frames] : [];
    let bytes = existing ? existing.bytes : 0;
    let accepted = false;
    for (const encodedFrame of encodedFrames) {
      const frameBytes = utf8ByteLength(encodedFrame) + 1;
      if (frames.length >= INSTANCE_LIVE_BATCH_FRAMES || bytes + frameBytes > INSTANCE_LIVE_FRAME_BYTES) {
        this.droppedFull += 1;
        break;
      }
      frames.push(encodedFrame);
      bytes += frameBytes;
      accepted = true;
    }
    if (frames.length === 0) return false;
    this.keepAlive(this.sendBatch(userId, frames));
    return accepted;
  }

  private async sendAfterWindow(
    userId: string,
    batch: { frames: string[]; cancelWait?: () => void },
  ): Promise<void> {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        batch.cancelWait = undefined;
        resolve();
      }, this.batchMs);
      batch.cancelWait = () => {
        clearTimeout(timer);
        batch.cancelWait = undefined;
        resolve();
      };
    });
    // An urgent flush may have already drained and dispatched this batch.
    if (this.gathering.get(userId) !== batch) return;
    await this.inFlight.get(userId);
    if (this.gathering.get(userId) !== batch) return;
    // From here a new frame opens the next batch, which waits for this one.
    this.gathering.delete(userId);
    await this.sendBatch(userId, batch.frames);
  }

  private async sendBatch(userId: string, frames: readonly string[]): Promise<void> {
    const previous = this.inFlight.get(userId);
    const task = (previous ? previous.catch(() => undefined) : Promise.resolve())
      .then(() => this.dispatchBatch(userId, frames));
    this.inFlight.set(userId, task);
    await task;
    if (this.inFlight.get(userId) === task) this.inFlight.delete(userId);
  }

  private async dispatchBatch(userId: string, frames: readonly string[]): Promise<void> {
    if (this.droppedFull > 0) {
      // A full batch means a watcher's cell answers slower than frames arrive.
      console.warn("Live output frames dropped: a watcher's cell is behind", { frames: this.droppedFull });
      this.droppedFull = 0;
    }
    await this.send(userId, `{"userId":${JSON.stringify(userId)},"frames":[${frames.join(",")}]}`)
      .then(() => undefined, (error: unknown) => {
        console.warn("Live output cross-cell delivery failed", { errorCode: error instanceof Error ? error.name : "unknown" });
      });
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
