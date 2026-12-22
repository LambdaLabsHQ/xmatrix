import {
  isPlainRecord,
  parseHumanChannelBlockStateMessage,
  parseLiveBlockDraftRecord,
  parseWorkingPresenceRecord,
  utf8ByteLength,
} from "@xmatrix/protocol";
import { readBoundedRequestBody } from "../request-body";
import { boundedText, parseLiveOutputFrame, type ChannelLiveOutputFrame } from "./live-output-watches";
import { omitUndefined, warnErrorCode } from "./relay-socket-port-shared";

export const RELAY_RUNTIME_CHANNEL_LIVE_WATCH_PATH = "/internal/product/channel-live-watch";
export const RELAY_RUNTIME_INSTANCE_LIVE_PATH = "/internal/product/instance-live";
export const RUNTIME_CHANNEL_LIVE_WATCH_URL = `https://relay-runtime${RELAY_RUNTIME_CHANNEL_LIVE_WATCH_PATH}`;
export const RUNTIME_INSTANCE_LIVE_URL = `https://relay-runtime${RELAY_RUNTIME_INSTANCE_LIVE_PATH}`;

export const INSTANCE_LIVE_BATCH_MS = 100;
export const INSTANCE_LIVE_BATCH_FRAMES = 64;
const INSTANCE_LIVE_BODY_BYTES = 256_000;
const INSTANCE_LIVE_FRAME_BYTES = INSTANCE_LIVE_BODY_BYTES - 1_000;

export interface InstanceLiveDelivery {
  userId: string;
  frames: ChannelLiveOutputFrame[];
}

interface PendingDelivery {
  frames: string[];
  bytes: number;
  cancelWait?: () => void;
  preceding?: string[];
}

/** Gathers each person's frames for `INSTANCE_LIVE_BATCH_MS` and sends one ordered request per user. */
export class InstanceLiveOutbox {
  private readonly gathering = new Map<string, PendingDelivery>();
  private readonly inFlight = new Map<string, Promise<void>>();
  private droppedFull = 0;

  constructor(
    private readonly send: (userId: string, body: string) => Promise<unknown>,
    private readonly keepAlive: (task: Promise<unknown>) => void,
    private readonly batchMs = INSTANCE_LIVE_BATCH_MS,
  ) {}

  add(userId: string, encodedFrame: string): boolean {
    return this.queue(userId, encodedFrame, false);
  }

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
    const exceeds = () => batch!.frames.length >= INSTANCE_LIVE_BATCH_FRAMES || batch!.bytes + bytes > INSTANCE_LIVE_FRAME_BYTES;
    if (exceeds()) {
      if (urgent && !batch.preceding) {
        batch.preceding = batch.frames;
        batch.frames = [];
        batch.bytes = 0;
      } else {
        if (encodedFrame.includes('"type":"channel_block_state"')) {
          while (exceeds()) {
            const dropIdx = batch.frames.findIndex((existing) => !existing.includes('"type":"channel_block_state"'));
            if (dropIdx === -1) break;
            const [evicted] = batch.frames.splice(dropIdx, 1);
            batch.bytes -= utf8ByteLength(evicted!) + 1;
            this.droppedFull += 1;
          }
        }
        if (exceeds()) {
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
      batch.cancelWait = () => { clearTimeout(timer); resolve(); };
    });
    batch.cancelWait = undefined;
    await this.inFlight.get(userId);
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
      console.warn("Live output frames dropped: a watcher's cell is behind", { frames: this.droppedFull });
      this.droppedFull = 0;
    }
    try {
      await this.send(userId, `{"userId":${JSON.stringify(userId)},"frames":[${frames.join(",")}]}`);
    } catch (error) {
      warnErrorCode("Live output cross-cell delivery failed", error);
    }
  }
}

function parseLiveDeliveryFrame(entry: unknown): ChannelLiveOutputFrame | undefined {
  if (isPlainRecord(entry)) {
    if (entry.type === "working_presence") {
      const record = parseWorkingPresenceRecord(entry.record);
      return record && boundedText(entry.channelId, 180) ? { type: "working_presence", channelId: entry.channelId, record } : undefined;
    }
    if (entry.type === "channel_live_block_draft") {
      const draft = parseLiveBlockDraftRecord(entry.draft);
      return draft && boundedText(entry.channelId, 180) ? { type: "channel_live_block_draft", channelId: entry.channelId, draft } : undefined;
    }
    if (entry.type === "channel_block_state") return parseHumanChannelBlockStateMessage(entry);
  }
  const frame = parseLiveOutputFrame(entry);
  const instanceId = (entry as { instanceId?: unknown })?.instanceId;
  const actorName = (entry as { actorName?: unknown })?.actorName;
  if (!frame || !boundedText(instanceId, 200) || (actorName !== undefined && !boundedText(actorName, 120))) return undefined;
  return omitUndefined({ type: "instance_live" as const, ...frame, instanceId, actorName: typeof actorName === "string" ? actorName : undefined });
}

export async function readInstanceLiveDelivery(request: Request): Promise<InstanceLiveDelivery | undefined> {
  const body = await readBoundedRequestBody(request, INSTANCE_LIVE_BODY_BYTES);
  if (!body) return undefined;
  let value: unknown;
  try { value = JSON.parse(new TextDecoder().decode(body)); } catch { return undefined; }
  if (!isPlainRecord(value) || !boundedText(value.userId, 200) || !Array.isArray(value.frames) ||
      value.frames.length === 0 || value.frames.length > INSTANCE_LIVE_BATCH_FRAMES) return undefined;
  const frames: ChannelLiveOutputFrame[] = [];
  for (const entry of value.frames) {
    const parsed = parseLiveDeliveryFrame(entry);
    if (!parsed) return undefined;
    frames.push(parsed);
  }
  return { userId: value.userId, frames };
}
