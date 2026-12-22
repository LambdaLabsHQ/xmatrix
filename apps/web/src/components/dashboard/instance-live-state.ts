import {
  ilApplyFrameJson,
  ilClearLiveWorkJson,
  ilFormatProgress,
  ilIsValidFrameJson,
  ilLiveLabel,
  ilResolvePhaseSince,
} from "#mbt/voice_workspace_models";
import {
  encodeMbtSentinelJson,
  isActiveWorkingPresenceVerb,
  unshieldLoneSurrogatesInValue,
  type WorkingPresenceRecord,
} from "@xmatrix/protocol";
import {
  LIVE_OUTPUT_APPEND_MAX_CHARS,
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
  /** When the current live phase (`thinking`, `writing`, or current `tool`) began, in ms. */
  phaseSince: number;
  /** True when `phaseSince` came from Hub's authoritative `phaseSince` stamp. */
  authoritativePhaseSince: boolean;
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

/** The frame is what the protocol says it is. The Hub bounds it; a reader still never trusts a shape it did not check. */
export function isInstanceLiveFrame(value: unknown): value is HumanInstanceLiveMessage {
  if (!value || typeof value !== "object") return false;
  return ilIsValidFrameJson(encodeMbtSentinelJson(value), LIVE_OUTPUT_APPEND_MAX_CHARS);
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
  const raw = ilApplyFrameJson(
    encodeMbtSentinelJson(held),
    encodeMbtSentinelJson(frame),
    now,
    LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS,
  );
  const outcome = unshieldLoneSurrogatesInValue(JSON.parse(raw)) as {
    action: "noop" | "delete" | "set";
    stepsUnchanged?: boolean;
    entry?: InstanceLive;
  };
  if (outcome.action === "noop") return state;
  if (outcome.action === "delete") return withInstance(state, frame.instanceId, undefined);
  const nextEntry = outcome.entry && outcome.stepsUnchanged && held
    ? { ...outcome.entry, steps: held.steps }
    : outcome.entry;
  return withInstance(state, frame.instanceId, nextEntry);
}

/** Finalizes an Instance's current work stretch when its legacy `work` row commits (never fabricates state transitions). */
export function clearLiveWork(
  state: InstanceLiveState,
  messageId: string,
  now: number = Date.now(),
): InstanceLiveState {
  const worker = [...state.instances.values()].find((entry) => entry.workMessageId === messageId);
  if (!worker) return state;
  const next = unshieldLoneSurrogatesInValue(
    JSON.parse(ilClearLiveWorkJson(encodeMbtSentinelJson(worker), messageId, now)),
  ) as InstanceLive | null;
  return next ? withInstance(state, worker.instanceId, next) : state;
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

/** What an Instance's cursor and work popover say now: its current phase, phase clock, and stretch steps. */
export type InstanceLiveProgress = Readonly<{
  state: LiveOutputState;
  label: string;
  detail?: string;
  actions: number;
  /** Epoch ms when the current phase (`Thinking`, `Writing`, or current tool) started. */
  phaseSince: number;
  /** True when `phaseSince` was stamped authoritatively by Hub. */
  authoritativePhaseSince: boolean;
  /** Epoch ms when the current work stretch began (for cumulative popover totals). */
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
    state: entry.state,
    label,
    actions: entry.actions,
    phaseSince: entry.phaseSince,
    authoritativePhaseSince: entry.authoritativePhaseSince,
    since: entry.workSince,
    steps: entry.steps,
    ...(entry.toolDetail ? { detail: entry.toolDetail } : {}),
    ...(entry.workMessageId ? { workMessageId: entry.workMessageId } : {}),
    ...(entry.anchorMessageId ? { anchorMessageId: entry.anchorMessageId } : {}),
  };
}

/**
 * Single pure phase-clock selector for live Agent cursors, off-viewport pills, and collaborator rows:
 *   1. Hub-stamped `progress.phaseSince` (identical to `working_presence.since`),
 *   2. `workingCursor.since` when active and matching the live phase (or before `instance_live` arrives),
 *   3. `progress.phaseSince` (local phase clock fallback when no matching `working_presence` exists).
 * Never substitutes persisted whole-turn `WorkSpan.startedAt`.
 */
export function resolveLivePhaseSince(
  progress: Pick<InstanceLiveProgress, "state" | "phaseSince" | "authoritativePhaseSince"> | undefined,
  workingCursor: Pick<WorkingPresenceRecord, "verb" | "since"> | undefined,
): number | undefined {
  const res = ilResolvePhaseSince(
    progress !== undefined,
    progress?.state ?? "",
    progress?.phaseSince ?? 0,
    Boolean(progress?.authoritativePhaseSince),
    workingCursor !== undefined,
    workingCursor !== undefined && isActiveWorkingPresenceVerb(workingCursor.verb),
    workingCursor?.verb ?? "",
    workingCursor?.since ?? 0,
  );
  return res.hasValue ? res.value : undefined;
}

/** What the work row says an Instance is doing: thinking, writing, or the tool it runs. */
export function instanceLiveLabel(entry: InstanceLive | undefined): string | undefined {
  return ilLiveLabel(entry !== undefined, entry?.state ?? "", entry?.toolName ?? "");
}

/**
 * Formats live progress for human-facing cursor pills and popovers.
 * Hides the internal `status` tool prefix emitted by `⟦status⟧…⟦/status⟧`
 * when a human-readable detail message is present.
 */
export function formatInstanceLiveProgress(
  progress: Pick<InstanceLiveProgress, "label" | "detail"> | undefined,
): string | undefined {
  return ilFormatProgress(progress !== undefined, progress?.label ?? "", progress?.detail ?? "");
}
