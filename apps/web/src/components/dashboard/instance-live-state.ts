import { LIVE_OUTPUT_APPEND_MAX_CHARS, LIVE_OUTPUT_STATES, type LiveOutputState } from "@xmatrix/protocol/connections/agent-instance";
import type { HumanInstanceLiveMessage } from "@xmatrix/protocol/connections/human";

/**
 * What the Instances of the Channel on screen are writing now, as the Hub
 * relays it (`instance_live`). Nothing here is stored or is a message: it is
 * drawn while it lasts and gone when its Instance, its Channel's focus or the
 * socket goes. Pure, so every rule below can be tested without a socket.
 */

/** A reply's message normally follows its last frame at once; a row still unanswered this long after is given up. */
export const LIVE_REPLY_SETTLE_MS = 10_000;
/** A segment is never held longer than this: the committed message carries the whole text. */
export const LIVE_TEXT_MAX_CHARS = 100_000;

/** One Instance's current segment. */
export type InstanceLive = Readonly<{
  instanceId: string;
  channelId: string;
  seq: number;
  segmentId: string;
  state: LiveOutputState;
  /** The segment's text so far, from where this reader began to hold it. */
  text: string;
  /** Frames were missed, so `text` does not start where the segment did. */
  clipped?: true;
  toolName?: string;
  /** The segment is a reply that becomes the Channel message with this id. */
  replyMessageId?: string;
  replyToMessageId?: string;
  /** When this reader first saw the reply, in ms: the time its row is drawn with. */
  replySince?: number;
}>;

/**
 * A reply its Instance has finished writing or moved on from, whose message
 * has not arrived yet. It keeps its row until the message takes its place,
 * the Instance gives it up, or `until` passes.
 */
export type SettlingReply = Readonly<{
  replyMessageId: string;
  instanceId: string;
  channelId: string;
  text: string;
  clipped?: true;
  replyToMessageId?: string;
  since: number;
  until: number;
}>;

export type InstanceLiveState = Readonly<{
  instances: ReadonlyMap<string, InstanceLive>;
  settling: readonly SettlingReply[];
}>;

export const NO_INSTANCE_LIVE: InstanceLiveState = { instances: new Map(), settling: [] };

/** A reply in progress, as the timeline needs it to place a row: never its text, which moves with every frame. */
export type LiveReplyRef = Readonly<{
  replyMessageId: string;
  instanceId: string;
  channelId: string;
  replyToMessageId?: string;
  since: number;
}>;

function optionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === "string";
}

/** The frame is what the protocol says it is. The Hub bounds it; a reader still never trusts a shape it did not check. */
export function isInstanceLiveFrame(value: unknown): value is HumanInstanceLiveMessage {
  if (!value || typeof value !== "object") return false;
  const frame = value as Partial<HumanInstanceLiveMessage>;
  return frame.type === "instance_live" &&
    typeof frame.instanceId === "string" && frame.instanceId.length > 0 &&
    typeof frame.channelId === "string" && frame.channelId.length > 0 &&
    typeof frame.segmentId === "string" && frame.segmentId.length > 0 &&
    typeof frame.seq === "number" && Number.isSafeInteger(frame.seq) &&
    typeof frame.state === "string" && (LIVE_OUTPUT_STATES as readonly string[]).includes(frame.state) &&
    optionalString(frame.append) && (frame.append?.length ?? 0) <= LIVE_OUTPUT_APPEND_MAX_CHARS &&
    optionalString(frame.toolName) && optionalString(frame.replyMessageId) && optionalString(frame.replyToMessageId) &&
    (frame.replyAbandoned === undefined || typeof frame.replyAbandoned === "boolean");
}

function withInstance(state: InstanceLiveState, instanceId: string, entry: InstanceLive | undefined,
  settling: readonly SettlingReply[]): InstanceLiveState {
  const instances = new Map(state.instances);
  if (entry) instances.set(instanceId, entry);
  else instances.delete(instanceId);
  return { instances, settling };
}

/** `held`'s reply, if it is writing one, waits for its message from now on. */
function settled(settling: readonly SettlingReply[], held: InstanceLive | undefined, now: number): readonly SettlingReply[] {
  if (!held?.replyMessageId) return settling;
  const { replyMessageId, instanceId, channelId, text, clipped, replyToMessageId } = held;
  return [...settling.filter((reply) => reply.replyMessageId !== replyMessageId), {
    replyMessageId, instanceId, channelId, text, since: held.replySince ?? now, until: now + LIVE_REPLY_SETTLE_MS,
    ...(clipped ? { clipped } : {}), ...(replyToMessageId ? { replyToMessageId } : {}),
  }];
}

function withoutReply(settling: readonly SettlingReply[], replyMessageId: string | undefined): readonly SettlingReply[] {
  if (!replyMessageId || !settling.some((reply) => reply.replyMessageId === replyMessageId)) return settling;
  return settling.filter((reply) => reply.replyMessageId !== replyMessageId);
}

/** The state after one frame. `now` is this reader's clock in ms. */
export function applyInstanceLive(state: InstanceLiveState, frame: HumanInstanceLiveMessage, now: number): InstanceLiveState {
  const held = state.instances.get(frame.instanceId);

  if (frame.replyAbandoned) {
    // No message will come: the reply's row goes, wherever it is held. A
    // frame that names no reply gives up the one its Instance is writing.
    const abandoned = frame.replyMessageId ?? held?.replyMessageId;
    const settling = withoutReply(state.settling, abandoned);
    if (!held) return settling === state.settling ? state : { instances: state.instances, settling };
    if (held.replyMessageId && held.replyMessageId !== abandoned) {
      // An earlier reply was refused after its Instance had moved on.
      return withInstance(state, frame.instanceId, { ...held, seq: frame.seq }, settling);
    }
    return withInstance(state, frame.instanceId, undefined, settling);
  }

  if (frame.state === "idle" && !frame.replyMessageId) {
    if (!held) return state;
    return withInstance(state, frame.instanceId, undefined, settled(state.settling, held, now));
  }

  const sameSegment = held?.segmentId === frame.segmentId;
  // `seq` counts frames on the Instance's connection: any other step means frames were missed.
  const gap = held !== undefined && frame.seq !== held.seq + 1;
  const sameReply = held?.replyMessageId !== undefined && held.replyMessageId === frame.replyMessageId;
  // A reply left behind without being given up is on its way as a message.
  const settling = sameReply ? state.settling : settled(state.settling, held, now);
  const text = ((sameSegment && !gap ? held.text : "") + (frame.append ?? "")).slice(0, LIVE_TEXT_MAX_CHARS);
  const clipped = gap || (sameSegment && held.clipped === true);
  return withInstance(state, frame.instanceId, {
    instanceId: frame.instanceId, channelId: frame.channelId, seq: frame.seq, segmentId: frame.segmentId,
    state: frame.state, text,
    ...(clipped ? { clipped: true as const } : {}),
    ...(frame.state === "tool" && frame.toolName ? { toolName: frame.toolName } : {}),
    ...(frame.replyMessageId ? {
      replyMessageId: frame.replyMessageId,
      replySince: sameReply ? held.replySince ?? now : now,
      ...(frame.replyToMessageId ? { replyToMessageId: frame.replyToMessageId } : {}),
    } : {}),
  }, settling);
}

/** The state once the replies nobody answered in time are given up. */
export function expireLiveReplies(state: InstanceLiveState, now: number): InstanceLiveState {
  if (!state.settling.some((reply) => reply.until <= now)) return state;
  return { instances: state.instances, settling: state.settling.filter((reply) => reply.until > now) };
}

/** When the next settling reply is given up, if any waits. */
export function nextLiveReplyExpiry(state: InstanceLiveState): number | undefined {
  return state.settling.length ? Math.min(...state.settling.map((reply) => reply.until)) : undefined;
}

/** The Channel message with this id arrived: it is the reply now, and nothing live stands for it. */
export function commitLiveReply(state: InstanceLiveState, messageId: string): InstanceLiveState {
  const settling = withoutReply(state.settling, messageId);
  const writer = [...state.instances.values()].find((entry) => entry.replyMessageId === messageId);
  if (!writer) return settling === state.settling ? state : { instances: state.instances, settling };
  return withInstance(state, writer.instanceId, undefined, settling);
}

/**
 * Only these Instances are live in the Channel: what any other was writing
 * goes with it. A reply already waiting for its message stays, since an
 * Instance may end right after its last reply.
 */
export function keepLiveInstances(state: InstanceLiveState, liveInstanceIds: ReadonlySet<string>): InstanceLiveState {
  if ([...state.instances.keys()].every((id) => liveInstanceIds.has(id))) return state;
  return {
    instances: new Map([...state.instances].filter(([id]) => liveInstanceIds.has(id))),
    settling: state.settling,
  };
}

/** Every reply that has a row: those being written, then those waiting for their message, oldest first. */
export function liveReplies(state: InstanceLiveState): LiveReplyRef[] {
  const replies: LiveReplyRef[] = [];
  for (const entry of state.instances.values()) {
    if (!entry.replyMessageId) continue;
    replies.push({
      replyMessageId: entry.replyMessageId, instanceId: entry.instanceId, channelId: entry.channelId,
      since: entry.replySince ?? 0, ...(entry.replyToMessageId ? { replyToMessageId: entry.replyToMessageId } : {}),
    });
  }
  for (const reply of state.settling) {
    if (replies.some((held) => held.replyMessageId === reply.replyMessageId)) continue;
    replies.push({
      replyMessageId: reply.replyMessageId, instanceId: reply.instanceId, channelId: reply.channelId,
      since: reply.since, ...(reply.replyToMessageId ? { replyToMessageId: reply.replyToMessageId } : {}),
    });
  }
  return replies.sort((left, right) => left.since - right.since);
}

/** A reply's words so far. A reply whose start was missed says so with a leading ellipsis. */
export function liveReplyText(state: InstanceLiveState, replyMessageId: string): string | undefined {
  const held = [...state.instances.values()].find((entry) => entry.replyMessageId === replyMessageId)
    ?? state.settling.find((reply) => reply.replyMessageId === replyMessageId);
  if (!held) return undefined;
  return held.clipped ? `…${held.text}` : held.text;
}

/** What the work row says an Instance is doing: thinking, writing, or the tool it runs. */
export function instanceLiveLabel(entry: InstanceLive | undefined): string | undefined {
  switch (entry?.state) {
    case "thinking": return "Thinking";
    case "writing": return "Writing";
    case "tool": return entry.toolName || "Using a tool";
    default: return undefined;
  }
}
