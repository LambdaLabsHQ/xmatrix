import {
  LIVE_OUTPUT_APPEND_MAX_CHARS,
  LIVE_OUTPUT_STATES,
  LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS,
  type LiveOutputState,
} from "@xmatrix/protocol/connections/agent-instance";
import type { HumanInstanceLiveMessage } from "@xmatrix/protocol/connections/human";

/**
 * Transient cursor and work-step progress for Instances in the focused Channel,
 * as the Hub relays it (`instance_live`). Block content streaming and persistence
 * flow exclusively through `block_stream_v1` (`channel-block-stream-store.ts`).
 */

/** A tool an Instance began in its stretch of work, as this reader saw it begin. */
export type LiveWorkStep = Readonly<{ tool: string; detail?: string; diff?: string; at: number }>;

const LIVE_WORK_STEPS_MAX = 50;
const LIVE_TOOL_DETAIL_MAX_CHARS = 160;

/** One Instance's live work-progress state. */
export type InstanceLive = Readonly<{
  instanceId: string;
  channelId: string;
  seq: number;
  segmentId: string;
  state: LiveOutputState;
  toolName?: string;
  /** With `tool`: what the tool works on (a file, a command, a query), as the runtime summarises it. */
  toolDetail?: string;
  /** With `tool`: sanitized unified diff for a file modification. */
  toolDiff?: string;
  /** When this reader saw the Instance begin the stretch of work it is in, in ms. */
  workSince: number;
  /** Tools begun in that stretch. */
  actions: number;
  /** The newest of those tools, oldest first: what the work popover lists when opened. */
  steps: readonly LiveWorkStep[];
  /** The stretch becomes the Channel work activity message with this id when it ends. */
  workMessageId?: string;
  /** Channel block/message id this live work anchors to, for right-rail jump-to-block navigation. */
  anchorMessageId?: string;
  /** The last stretch's message, already finalized: a late frame still naming it does not restart it. */
  workEnded?: string;
}>;

export type InstanceLiveState = Readonly<{
  instances: ReadonlyMap<string, InstanceLive>;
}>;

export const NO_INSTANCE_LIVE: InstanceLiveState = {
  instances: new Map(),
};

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
    optionalString(frame.toolName) && optionalString((frame as { toolDetail?: unknown }).toolDetail) &&
    optionalString((frame as { toolDiff?: unknown }).toolDiff) &&
    optionalString((frame as { workMessageId?: unknown }).workMessageId) &&
    optionalString((frame as { anchorMessageId?: unknown }).anchorMessageId);
}

function withInstance(
  state: InstanceLiveState,
  instanceId: string,
  entry: InstanceLive | undefined,
): InstanceLiveState {
  const instances = new Map(state.instances);
  if (entry) instances.set(instanceId, entry);
  else instances.delete(instanceId);
  return { instances };
}

/** The state after one transient work-progress frame. `now` is this reader's clock in ms. */
export function applyInstanceLive(
  state: InstanceLiveState,
  frame: HumanInstanceLiveMessage,
  now: number,
): InstanceLiveState {
  const held = state.instances.get(frame.instanceId);
  if (frame.state === "idle") {
    return held ? withInstance(state, frame.instanceId, undefined) : state;
  }

  const sameSegment = held?.segmentId === frame.segmentId;
  const named = (frame as { workMessageId?: string }).workMessageId || undefined;
  const newStretch = named !== undefined && named !== held?.workMessageId && named !== held?.workEnded;
  const workSince = held && !newStretch ? held.workSince : now;
  const toolDetail = (frame as { toolDetail?: string }).toolDetail?.trim().slice(0, LIVE_TOOL_DETAIL_MAX_CHARS);
  const rawToolDiff = (frame as { toolDiff?: string }).toolDiff;
  const toolDiff = frame.state === "tool" && rawToolDiff && rawToolDiff.trim().length > 0
    ? rawToolDiff.slice(0, LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS)
    : undefined;
  const workMessageId = newStretch ? named : held?.workMessageId;
  const anchorMessageId = (frame as { anchorMessageId?: string }).anchorMessageId
    || (newStretch ? undefined : held?.anchorMessageId);
  const workEnded = newStretch ? undefined : held?.workEnded;
  const before = held && !newStretch ? held.steps : [];
  const last = before[before.length - 1];
  const targetChanges = frame.state === "tool"
    && held?.state === "tool"
    && sameSegment
    && held.toolName === frame.toolName
    && Boolean(last?.detail)
    && Boolean(toolDetail)
    && last!.detail !== toolDetail;
  const toolBegins = frame.state === "tool"
    && (held?.state !== "tool" || !sameSegment || held.toolName !== frame.toolName || targetChanges);
  const actions = (held && !newStretch ? held.actions : 0) + (toolBegins ? 1 : 0);
  const enrichedLast = frame.state === "tool" && last
    && ((toolDetail && last.detail !== toolDetail) || (toolDiff && last.diff !== toolDiff))
    ? { ...last, ...(toolDetail ? { detail: toolDetail } : {}), ...(toolDiff ? { diff: toolDiff } : {}) }
    : undefined;
  const nextSteps = toolBegins
    ? [...before, {
        tool: frame.toolName || "tool",
        ...(toolDetail ? { detail: toolDetail } : {}),
        ...(toolDiff ? { diff: toolDiff } : {}),
        at: now,
      }]
    : undefined;
  const steps = nextSteps
    ? (nextSteps.length > LIVE_WORK_STEPS_MAX
        ? nextSteps.slice(nextSteps.length - LIVE_WORK_STEPS_MAX)
        : nextSteps)
    : enrichedLast
      ? [...before.slice(0, -1), enrichedLast]
      : before;

  return withInstance(state, frame.instanceId, {
    instanceId: frame.instanceId,
    channelId: frame.channelId,
    seq: frame.seq,
    segmentId: frame.segmentId,
    state: frame.state,
    workSince,
    actions,
    steps,
    ...(workMessageId ? { workMessageId } : {}),
    ...(anchorMessageId ? { anchorMessageId } : {}),
    ...(workEnded ? { workEnded } : {}),
    ...(frame.state === "tool" && frame.toolName ? { toolName: frame.toolName } : {}),
    ...(frame.state === "tool" && toolDetail ? { toolDetail } : {}),
    ...(toolDiff ? { toolDiff } : {}),
  });
}

/** Finalizes an Instance's current work stretch, or steps an active writer back to thinking on block commit. */
export function clearLiveWork(
  state: InstanceLiveState,
  messageId: string,
  now: number = Date.now(),
  senderInstanceId?: string,
): InstanceLiveState {
  const worker = [...state.instances.values()].find((entry) => entry.workMessageId === messageId);
  if (worker) {
    const next: { -readonly [K in keyof InstanceLive]: InstanceLive[K] } = {
      ...worker,
      workSince: now,
      actions: 0,
      steps: [],
      workEnded: messageId,
    };
    delete next.workMessageId;
    delete next.toolDetail;
    delete next.toolDiff;
    return withInstance(state, worker.instanceId, next);
  }
  const writer = senderInstanceId ? state.instances.get(senderInstanceId) : undefined;
  if (writer && writer.state === "writing") {
    const next: { -readonly [K in keyof InstanceLive]: InstanceLive[K] } = {
      ...writer,
      state: "thinking",
      workSince: now,
      actions: 0,
      steps: [],
      anchorMessageId: messageId,
    };
    delete next.workMessageId;
    delete next.toolName;
    delete next.toolDetail;
    delete next.toolDiff;
    return withInstance(state, writer.instanceId, next);
  }
  return state;
}

/** Drops live work progress for any Instance no longer present in the focused Channel. */
export function keepLiveInstances(
  state: InstanceLiveState,
  liveInstanceIds: ReadonlySet<string>,
): InstanceLiveState {
  if ([...state.instances.keys()].every((id) => liveInstanceIds.has(id))) return state;
  return {
    instances: new Map([...state.instances].filter(([id]) => liveInstanceIds.has(id))),
  };
}

/** What an Instance's work popover says now: the step, then how far the stretch has come. */
export type InstanceLiveProgress = Readonly<{
  label: string;
  detail?: string;
  actions: number;
  since: number;
  steps: readonly LiveWorkStep[];
  /** The Channel work activity message id this live stretch belongs to, when known. */
  workMessageId?: string;
  /** Channel block/message id this live work anchors to, for right-rail jump-to-block navigation. */
  anchorMessageId?: string;
}>;

export function instanceLiveProgress(entry: InstanceLive | undefined): InstanceLiveProgress | undefined {
  const label = instanceLiveLabel(entry);
  if (!entry || !label) return undefined;
  return {
    label,
    actions: entry.actions,
    since: entry.workSince,
    steps: entry.steps,
    ...(entry.toolDetail ? { detail: entry.toolDetail } : {}),
    ...(entry.workMessageId ? { workMessageId: entry.workMessageId } : {}),
    ...(entry.anchorMessageId ? { anchorMessageId: entry.anchorMessageId } : {}),
  };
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

/**
 * Formats live progress for human-facing cursor pills and popovers.
 * Hides the internal `status` tool prefix emitted by `⟦status⟧…⟦/status⟧`
 * when a human-readable detail message is present.
 */
export function formatInstanceLiveProgress(
  progress: Pick<InstanceLiveProgress, "label" | "detail"> | undefined,
): string | undefined {
  if (!progress) return undefined;
  const detail = progress.detail?.trim();
  if (detail && progress.label.trim().toLowerCase() === "status") return detail;
  return detail ? `${progress.label} · ${detail}` : progress.label;
}
