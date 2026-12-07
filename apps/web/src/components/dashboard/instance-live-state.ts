import {
  liveStreamCommitPlan,
  liveStreamEditVisibleSource,
  liveStreamFencedFrameAction,
  liveStreamFrameAction,
  liveStreamHasSeqGap,
  liveStreamIsClipped,
  liveStreamIsNewStretch,
  liveStreamShouldSettleEdit,
  liveStreamStepSliceStart,
  type LiveStreamCommitKind,
} from "@xmatrix/core-mbt";
import {
  LIVE_OUTPUT_APPEND_MAX_CHARS,
  LIVE_OUTPUT_STATES,
  LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS,
  type LiveOutputState,
} from "@xmatrix/protocol/connections/agent-instance";
import type { HumanInstanceLiveMessage } from "@xmatrix/protocol/connections/human";

/**
 * What the Instances of the Channel on screen are writing now, as the Hub
 * relays it (`instance_live`). Nothing here is stored or is a message: it is
 * drawn while it lasts and gone when its Instance, its Channel's focus or the
 * socket goes. Pure, so every rule below can be tested without a socket.
 */

/** A reply's message normally follows its last frame at once; a row still unanswered this long after is given up. */
export const LIVE_REPLY_SETTLE_MS = 10_000;
/** How long a committed segment/reply id is fenced against late buffered `instance_live` frames. */
export const LIVE_COMMIT_FENCE_MS = 15_000;
const LIVE_COMMIT_FENCES_MAX = 64;
/** A segment is never held longer than this: the committed message carries the whole text. */
export const LIVE_TEXT_MAX_CHARS = 100_000;

/** A tool an Instance began in its stretch of work, as this reader saw it begin. */
export type LiveWorkStep = Readonly<{ tool: string; detail?: string; diff?: string; at: number }>;
/** A work row lists at most this many steps, the newest: as many as a committed stretch stores. */
export const LIVE_WORK_STEPS_MAX = 50;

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
  /** With `tool`: what the tool works on (a file, a command, a query), as the runtime summarises it. */
  toolDetail?: string;
  /** With `tool`: sanitized unified diff for a file modification. */
  toolDiff?: string;
  /** When this reader saw the Instance begin the stretch of work it is in, in ms: what its work row counts from. */
  workSince: number;
  /** Tools begun in that stretch. */
  actions: number;
  /** The newest of those tools, oldest first: what the work row lists when opened. */
  steps: readonly LiveWorkStep[];
  /** The stretch becomes the Channel message with this id when it ends, as its runtime said when it began. */
  workMessageId?: string;
  /** Channel block/message id this live work anchors to, for right-rail jump-to-block navigation. */
  anchorMessageId?: string;
  /** The last stretch's message, already here: a frame still naming it does not begin that stretch again. */
  workEnded?: string;
  /** The segment is a reply that becomes the Channel message with this id. */
  replyMessageId?: string;
  replyToMessageId?: string;
  /** Explicit document placement (`after:<id>`), matching committed `POST /messages`. */
  replyAfterMessageId?: string;
  /** Explicit document placement (`under:<id>`), matching committed `POST /messages`. */
  replyUnderMessageId?: string;
  /** Target committed block id when streaming an in-place edit (`edit:<id>` or progress coalesce). */
  editMessageId?: string;
  /** With `editMessageId`: `"replace"` or `"append"`. */
  editMode?: "replace" | "append";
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
  replyAfterMessageId?: string;
  replyUnderMessageId?: string;
  anchorMessageId?: string;
  since: number;
  until: number;
}>;

/**
 * An in-place streamed edit (`edit:<id>` or coalesced progress append) whose
 * closing WS frame (`thinking` / `tool` / `idle`) arrived before the Hub's
 * `channel_message_updated` broadcast. Held in FIFO order until its update
 * lands, the runtime abandons it, or `until` passes, preventing any regression
 * to stale pre-edit text.
 */
export type SettlingEdit = Readonly<{
  blockId: string;
  segmentId: string;
  instanceId: string;
  channelId: string;
  mode: "replace" | "append";
  text: string;
  clipped?: true;
  until: number;
}>;

/** Bounded reverse-race fence blocking late frames of an already-committed segment or reply. */
export type CommittedStreamFence = Readonly<{
  kind: "segment" | "reply";
  id: string;
  until: number;
}>;

export type InstanceLiveState = Readonly<{
  instances: ReadonlyMap<string, InstanceLive>;
  settling: readonly SettlingReply[];
  settlingEdits?: readonly SettlingEdit[];
  committedFences?: readonly CommittedStreamFence[];
}>;

const NO_SETTLING_EDITS: readonly SettlingEdit[] = [];
const NO_COMMITTED_FENCES: readonly CommittedStreamFence[] = [];

export const NO_INSTANCE_LIVE: InstanceLiveState = {
  instances: new Map(),
  settling: [],
  settlingEdits: NO_SETTLING_EDITS,
  committedFences: NO_COMMITTED_FENCES,
};

/** A tool summary is a line, never a paragraph: the runtime bounds it and a reader still does. */
export const LIVE_TOOL_DETAIL_MAX_CHARS = 160;

/** A reply in progress, as the timeline needs it to place a row: never its text, which moves with every frame. */
export type LiveReplyRef = Readonly<{
  replyMessageId: string;
  instanceId: string;
  channelId: string;
  replyToMessageId?: string;
  replyAfterMessageId?: string;
  replyUnderMessageId?: string;
  anchorMessageId?: string;
  since: number;
}>;

/** An Agent's live in-place edit stream (`edit:<id>` or coalesced progress append) onto an existing committed block. */
export type LiveBlockEditView = Readonly<{
  blockId: string;
  instanceId: string;
  mode: "replace" | "append";
  text: string;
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
    optionalString(frame.toolName) && optionalString((frame as { toolDetail?: unknown }).toolDetail) &&
    optionalString((frame as { toolDiff?: unknown }).toolDiff) &&
    optionalString((frame as { workMessageId?: unknown }).workMessageId) &&
    optionalString((frame as { anchorMessageId?: unknown }).anchorMessageId) &&
    optionalString(frame.replyMessageId) && optionalString(frame.replyToMessageId) &&
    optionalString((frame as { replyAfterMessageId?: unknown }).replyAfterMessageId) &&
    optionalString((frame as { replyUnderMessageId?: unknown }).replyUnderMessageId) &&
    optionalString((frame as { editMessageId?: unknown }).editMessageId) &&
    ((frame as { editMode?: unknown }).editMode === undefined ||
      (frame as { editMode?: unknown }).editMode === "replace" ||
      (frame as { editMode?: unknown }).editMode === "append") &&
    (frame.replyAbandoned === undefined || typeof frame.replyAbandoned === "boolean");
}

function settlingEditsOf(state: InstanceLiveState): readonly SettlingEdit[] {
  return state.settlingEdits ?? NO_SETTLING_EDITS;
}

function committedFencesOf(state: InstanceLiveState): readonly CommittedStreamFence[] {
  return state.committedFences ?? NO_COMMITTED_FENCES;
}

function withInstance(
  state: InstanceLiveState,
  instanceId: string,
  entry: InstanceLive | undefined,
  settling: readonly SettlingReply[],
  settlingEdits: readonly SettlingEdit[] = settlingEditsOf(state),
  committedFences: readonly CommittedStreamFence[] = committedFencesOf(state),
): InstanceLiveState {
  const instances = new Map(state.instances);
  if (entry) instances.set(instanceId, entry);
  else instances.delete(instanceId);
  return { instances, settling, settlingEdits, committedFences };
}

/** `held`'s reply, if it is writing one, waits for its message from now on. */
function settled(settling: readonly SettlingReply[], held: InstanceLive | undefined, now: number): readonly SettlingReply[] {
  if (!held?.replyMessageId) return settling;
  const {
    replyMessageId, instanceId, channelId, text, clipped,
    replyToMessageId, replyAfterMessageId, replyUnderMessageId, anchorMessageId,
  } = held;
  return [...settling.filter((reply) => reply.replyMessageId !== replyMessageId), {
    replyMessageId, instanceId, channelId, text, since: held.replySince ?? now, until: now + LIVE_REPLY_SETTLE_MS,
    ...(clipped ? { clipped } : {}),
    ...(replyToMessageId ? { replyToMessageId } : {}),
    ...(replyAfterMessageId ? { replyAfterMessageId } : {}),
    ...(replyUnderMessageId ? { replyUnderMessageId } : {}),
    ...(anchorMessageId ? { anchorMessageId } : {}),
  }];
}

/** `held`'s in-place edit, if it has streamed text, waits in FIFO order for `channel_message_updated`. */
function settledEdits(
  edits: readonly SettlingEdit[],
  held: InstanceLive | undefined,
  now: number,
): readonly SettlingEdit[] {
  if (!held?.editMessageId || !held.text) return edits;
  const entry: SettlingEdit = {
    blockId: held.editMessageId,
    segmentId: held.segmentId,
    instanceId: held.instanceId,
    channelId: held.channelId,
    mode: held.editMode ?? "replace",
    text: held.text,
    ...(held.clipped ? { clipped: true as const } : {}),
    until: now + LIVE_REPLY_SETTLE_MS,
  };
  return [...edits.filter((item) => item.segmentId !== held.segmentId), entry];
}

function withoutReply(settling: readonly SettlingReply[], replyMessageId: string | undefined): readonly SettlingReply[] {
  if (!replyMessageId || !settling.some((reply) => reply.replyMessageId === replyMessageId)) return settling;
  return settling.filter((reply) => reply.replyMessageId !== replyMessageId);
}

function withoutSettlingEdit(
  edits: readonly SettlingEdit[],
  blockId: string | undefined,
  segmentId?: string,
): readonly SettlingEdit[] {
  if (!blockId) return edits;
  if (segmentId && edits.some((edit) => edit.blockId === blockId && edit.segmentId === segmentId)) {
    return edits.filter((edit) => !(edit.blockId === blockId && edit.segmentId === segmentId));
  }
  if (!edits.some((edit) => edit.blockId === blockId)) return edits;
  return edits.filter((edit) => edit.blockId !== blockId);
}

function popOldestSettlingEdit(
  edits: readonly SettlingEdit[],
  blockId: string,
): { readonly popped?: SettlingEdit; readonly remaining: readonly SettlingEdit[] } {
  const index = edits.findIndex((edit) => edit.blockId === blockId);
  if (index < 0) return { remaining: edits };
  return {
    popped: edits[index],
    remaining: [...edits.slice(0, index), ...edits.slice(index + 1)],
  };
}

function withCommitFence(
  fences: readonly CommittedStreamFence[],
  kind: CommittedStreamFence["kind"],
  id: string | undefined,
  now: number,
): readonly CommittedStreamFence[] {
  if (!id) return fences;
  const next: CommittedStreamFence[] = [
    ...fences.filter((fence) => fence.until > now && !(fence.kind === kind && fence.id === id)),
    { kind, id, until: now + LIVE_COMMIT_FENCE_MS },
  ];
  return next.length > LIVE_COMMIT_FENCES_MAX
    ? next.slice(next.length - LIVE_COMMIT_FENCES_MAX)
    : next;
}

function hasActiveFence(
  fences: readonly CommittedStreamFence[],
  kind: CommittedStreamFence["kind"],
  id: string | undefined,
  now: number,
): boolean {
  if (!id || fences.length === 0) return false;
  return fences.some((fence) => fence.kind === kind && fence.id === id && fence.until > now);
}

/** The state after one frame. `now` is this reader's clock in ms. */
export function applyInstanceLive(state: InstanceLiveState, frame: HumanInstanceLiveMessage, now: number): InstanceLiveState {
  const held = state.instances.get(frame.instanceId);
  const prevSettlingEdits = settlingEditsOf(state);
  const prevFences = committedFencesOf(state);
  const frameEditMessageId = (frame as { editMessageId?: string }).editMessageId || undefined;
  const frameHasStreamPayload = Boolean(frameEditMessageId || frame.replyMessageId || frame.append);
  const fencedAction = liveStreamFencedFrameAction(
    frameHasStreamPayload && hasActiveFence(prevFences, "segment", frame.segmentId, now),
    Boolean(frame.replyMessageId) && hasActiveFence(prevFences, "reply", frame.replyMessageId, now),
    Boolean(held),
  );
  if (fencedAction === "drop_noop") return state;
  if (fencedAction === "advance_seq_only") {
    return withInstance(state, frame.instanceId, { ...held!, seq: frame.seq }, state.settling, prevSettlingEdits, prevFences);
  }

  const abandonedReply = frame.replyAbandoned
    ? (frame.replyMessageId ?? (!frameEditMessageId ? held?.replyMessageId : undefined))
    : undefined;
  const abandonedEdit = frame.replyAbandoned
    ? (frameEditMessageId ?? (!frame.replyMessageId ? held?.editMessageId : undefined))
    : undefined;
  const heldOtherStream = Boolean(
    (held?.replyMessageId && held.replyMessageId !== abandonedReply)
    || (held?.editMessageId && held.editMessageId !== abandonedEdit),
  );
  const action = liveStreamFrameAction(
    Boolean(frame.replyAbandoned),
    Boolean(held),
    heldOtherStream,
    frame.state === "idle" && !frame.replyMessageId && !frameEditMessageId,
  );
  if (frame.replyAbandoned) {
    const settling = withoutReply(state.settling, abandonedReply);
    const nextSettlingEdits = withoutSettlingEdit(prevSettlingEdits, abandonedEdit, frame.segmentId);
    if (action === "noop") {
      return settling === state.settling && nextSettlingEdits === prevSettlingEdits
        ? state
        : { instances: state.instances, settling, settlingEdits: nextSettlingEdits, committedFences: prevFences };
    }
    if (action === "update_seq_only") {
      return withInstance(state, frame.instanceId, { ...held!, seq: frame.seq }, settling, nextSettlingEdits, prevFences);
    }
    return withInstance(state, frame.instanceId, undefined, settling, nextSettlingEdits, prevFences);
  }
  if (action === "noop") return state;
  if (action === "settle_and_clear") {
    const nextSettling = settled(state.settling, held, now);
    const nextSettlingEdits = liveStreamShouldSettleEdit(false, Boolean(held?.editMessageId), Boolean(held?.text), false)
      ? settledEdits(prevSettlingEdits, held, now)
      : prevSettlingEdits;
    return withInstance(state, frame.instanceId, undefined, nextSettling, nextSettlingEdits, prevFences);
  }

  const sameSegment = held?.segmentId === frame.segmentId;
  // `seq` counts frames on the Instance's connection: any other step means frames were missed.
  const gap = liveStreamHasSeqGap(Boolean(held), held?.seq ?? 0, frame.seq);
  const sameReply = held?.replyMessageId !== undefined && held.replyMessageId === frame.replyMessageId;
  const sameEditSegment = held?.editMessageId !== undefined
    && held.editMessageId === frameEditMessageId
    && sameSegment;
  // A reply or in-place edit left behind without being given up is on its way as a committed message.
  const settling = sameReply ? state.settling : settled(state.settling, held, now);
  const nextSettlingEdits = liveStreamShouldSettleEdit(false, Boolean(held?.editMessageId), Boolean(held?.text), sameEditSegment)
    ? settledEdits(prevSettlingEdits, held, now)
    : prevSettlingEdits;
  const text = ((sameSegment && !gap ? held!.text : "") + (frame.append ?? "")).slice(0, LIVE_TEXT_MAX_CHARS);
  const clipped = liveStreamIsClipped(gap, sameSegment, held?.clipped === true);
  // A stretch of work runs until the Instance goes idle; a reply it writes on the way does not end it.
  const named = (frame as { workMessageId?: string }).workMessageId || undefined;
  // A runtime that names each stretch's message begins a new stretch with a new name.
  const newStretch = liveStreamIsNewStretch(
    named !== undefined, named === held?.workMessageId, named === held?.workEnded,
  );
  const workSince = held && !newStretch ? held.workSince : now;
  const toolDetail = (frame as { toolDetail?: string }).toolDetail?.trim().slice(0, LIVE_TOOL_DETAIL_MAX_CHARS);
  const rawToolDiff = (frame as { toolDiff?: string }).toolDiff;
  const toolDiff = frame.state === "tool" && rawToolDiff && rawToolDiff.trim().length > 0
    ? rawToolDiff.slice(0, LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS)
    : undefined;
  const workMessageId = newStretch ? named : held?.workMessageId;
  const anchorMessageId = (frame as { anchorMessageId?: string }).anchorMessageId || (newStretch ? undefined : held?.anchorMessageId);
  const workEnded = newStretch ? undefined : held?.workEnded;
  const before = held && !newStretch ? held.steps : [];
  const last = before[before.length - 1];
  // Consecutive calls to the same tool with a new target are distinct steps; learning a target or diff a frame late updates `last`.
  const targetChanges = frame.state === "tool" && held?.state === "tool" && sameSegment && held.toolName === frame.toolName
    && Boolean(last?.detail) && Boolean(toolDetail) && last!.detail !== toolDetail;
  const toolBegins = frame.state === "tool"
    && (held?.state !== "tool" || !sameSegment || held.toolName !== frame.toolName || targetChanges);
  const actions = (held && !newStretch ? held.actions : 0) + (toolBegins ? 1 : 0);
  // A runtime may name what a tool works on or emit its diff a frame after it names the tool: the step it began learns both.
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
    ? nextSteps.slice(liveStreamStepSliceStart(nextSteps.length, LIVE_WORK_STEPS_MAX))
    : enrichedLast
      ? [...before.slice(0, -1), enrichedLast]
      : before;
  const replyAfterMessageId = (frame as { replyAfterMessageId?: string }).replyAfterMessageId || undefined;
  const replyUnderMessageId = (frame as { replyUnderMessageId?: string }).replyUnderMessageId || undefined;
  const editMessageId = frameEditMessageId;
  const editMode = (frame as { editMode?: "replace" | "append" }).editMode;
  return withInstance(state, frame.instanceId, {
    instanceId: frame.instanceId, channelId: frame.channelId, seq: frame.seq, segmentId: frame.segmentId,
    state: frame.state, text, workSince, actions, steps, ...(workMessageId ? { workMessageId } : {}),
    ...(anchorMessageId ? { anchorMessageId } : {}),
    ...(workEnded ? { workEnded } : {}),
    ...(clipped ? { clipped: true as const } : {}),
    ...(frame.state === "tool" && frame.toolName ? { toolName: frame.toolName } : {}),
    ...(frame.state === "tool" && toolDetail ? { toolDetail } : {}),
    ...(toolDiff ? { toolDiff } : {}),
    ...(frame.replyMessageId ? {
      replyMessageId: frame.replyMessageId,
      replySince: sameReply ? held.replySince ?? now : now,
      ...(frame.replyToMessageId ? { replyToMessageId: frame.replyToMessageId } : {}),
      ...(replyAfterMessageId ? { replyAfterMessageId } : {}),
      ...(replyUnderMessageId ? { replyUnderMessageId } : {}),
    } : {}),
    ...(!frame.replyMessageId && editMessageId ? {
      editMessageId,
      editMode: editMode ?? "replace",
    } : {}),
  }, settling, nextSettlingEdits, prevFences);
}

/** The state once the replies, edits, and commit fences nobody answered in time are given up. */
export function expireLiveReplies(state: InstanceLiveState, now: number): InstanceLiveState {
  const prevSettlingEdits = settlingEditsOf(state);
  const prevFences = committedFencesOf(state);
  const dropReplies = state.settling.some((reply) => reply.until <= now);
  const dropEdits = prevSettlingEdits.some((edit) => edit.until <= now);
  const dropFences = prevFences.some((fence) => fence.until <= now);
  if (!dropReplies && !dropEdits && !dropFences) return state;
  return {
    instances: state.instances,
    settling: dropReplies ? state.settling.filter((reply) => reply.until > now) : state.settling,
    settlingEdits: dropEdits ? prevSettlingEdits.filter((edit) => edit.until > now) : prevSettlingEdits,
    committedFences: dropFences ? prevFences.filter((fence) => fence.until > now) : prevFences,
  };
}

/** When the next settling reply or edit is given up, if any waits. */
export function nextLiveReplyExpiry(state: InstanceLiveState): number | undefined {
  const edits = settlingEditsOf(state);
  if (!state.settling.length && !edits.length) return undefined;
  let earliest = Number.POSITIVE_INFINITY;
  for (const reply of state.settling) earliest = Math.min(earliest, reply.until);
  for (const edit of edits) earliest = Math.min(earliest, edit.until);
  return Number.isFinite(earliest) ? earliest : undefined;
}

/**
 * The Channel message with this id arrived (`commitKind = "create"`) or was
 * edited (`commitKind = "update"`): reconcile active/settling streams and fence
 * committed segments/replies per the Z3-proved `liveStreamCommitPlan`.
 */
export function commitLiveReply(
  state: InstanceLiveState,
  messageId: string,
  commitKind: LiveStreamCommitKind = "any",
  now: number = Date.now(),
  streamSegmentId?: string,
): InstanceLiveState {
  const causalSegmentId = typeof streamSegmentId === "string" && streamSegmentId.trim()
    ? streamSegmentId.trim()
    : undefined;
  const prevSettlingEdits = settlingEditsOf(state);
  const prevFences = committedFencesOf(state);
  const worker = [...state.instances.values()].find((entry) => entry.workMessageId === messageId);
  const hasSettlingEdit = prevSettlingEdits.some((edit) => edit.blockId === messageId);
  const hasMatchingSettlingEdit = Boolean(
    causalSegmentId && prevSettlingEdits.some((edit) => edit.blockId === messageId && edit.segmentId === causalSegmentId),
  );
  const editor = [...state.instances.values()].find((entry) => entry.editMessageId === messageId);
  const activeEditMatchesSegment = Boolean(causalSegmentId && editor && editor.segmentId === causalSegmentId);
  const hasSettlingReply = state.settling.some((reply) => reply.replyMessageId === messageId);
  const writer = [...state.instances.values()].find((entry) => entry.replyMessageId === messageId);

  const plan = liveStreamCommitPlan({
    commitKind,
    hasWorker: Boolean(worker),
    hasSettlingEdit,
    hasActiveEdit: Boolean(editor),
    hasSettlingReply,
    hasActiveReply: Boolean(writer),
    hasStreamSegmentId: Boolean(causalSegmentId),
    hasMatchingSettlingEdit,
    activeEditMatchesSegment,
  });

  const settling = plan.clearSettlingReply ? withoutReply(state.settling, messageId) : state.settling;
  let nextFences = plan.fenceReplyId ? withCommitFence(prevFences, "reply", messageId, now) : prevFences;
  if (plan.fenceStreamSegment && causalSegmentId) {
    nextFences = withCommitFence(nextFences, "segment", causalSegmentId, now);
  }

  if (plan.clearWorker && worker) {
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
    return withInstance(state, worker.instanceId, next, settling, prevSettlingEdits, nextFences);
  }

  let nextSettlingEdits = prevSettlingEdits;
  if (plan.removeMatchingSettlingEdit && causalSegmentId) {
    nextSettlingEdits = withoutSettlingEdit(prevSettlingEdits, messageId, causalSegmentId);
  } else if (plan.popOldestSettlingEdit) {
    const { popped, remaining } = popOldestSettlingEdit(prevSettlingEdits, messageId);
    nextSettlingEdits = remaining;
    if (popped) nextFences = withCommitFence(nextFences, "segment", popped.segmentId, now);
  }

  if (plan.clearActiveEdit && editor) {
    nextFences = withCommitFence(nextFences, "segment", editor.segmentId, now);
    const next: { -readonly [K in keyof InstanceLive]: InstanceLive[K] } = {
      ...editor,
      text: "",
    };
    delete next.clipped;
    delete next.editMessageId;
    delete next.editMode;
    return withInstance(state, editor.instanceId, next, settling, nextSettlingEdits, nextFences);
  }

  if (plan.clearActiveReply && writer) {
    if (writer.state === "idle") {
      return withInstance(state, writer.instanceId, undefined, settling, nextSettlingEdits, nextFences);
    }
    // An interim reply landed while the Instance is still active in its turn:
    // hand the reply row to the committed message and keep a live work row
    // ("Thinking") until the next tool/text frame or `idle` arrives.
    const next: { -readonly [K in keyof InstanceLive]: InstanceLive[K] } = {
      ...writer,
      state: "thinking",
      text: "",
      workSince: now,
      actions: 0,
      steps: [],
      anchorMessageId: messageId,
    };
    delete next.clipped;
    delete next.replyMessageId;
    delete next.replyToMessageId;
    delete next.replyAfterMessageId;
    delete next.replyUnderMessageId;
    delete next.replySince;
    delete next.workMessageId;
    delete next.toolName;
    delete next.toolDetail;
    delete next.toolDiff;
    return withInstance(state, writer.instanceId, next, settling, nextSettlingEdits, nextFences);
  }

  if (
    settling === state.settling
    && nextSettlingEdits === prevSettlingEdits
    && nextFences === prevFences
  ) {
    return state;
  }
  return {
    instances: state.instances,
    settling,
    settlingEdits: nextSettlingEdits,
    committedFences: nextFences,
  };
}

/**
 * Only these Instances are live in the Channel: what any other was writing
 * goes with it. A reply or edit already waiting for its committed message stays,
 * since an Instance may end right after its last reply or edit.
 */
export function keepLiveInstances(state: InstanceLiveState, liveInstanceIds: ReadonlySet<string>): InstanceLiveState {
  if ([...state.instances.keys()].every((id) => liveInstanceIds.has(id))) return state;
  return {
    instances: new Map([...state.instances].filter(([id]) => liveInstanceIds.has(id))),
    settling: state.settling,
    settlingEdits: settlingEditsOf(state),
    committedFences: committedFencesOf(state),
  };
}

/** Every reply that has a row: those being written, then those waiting for their message, oldest first. */
export function liveReplies(state: InstanceLiveState): LiveReplyRef[] {
  const replies: LiveReplyRef[] = [];
  for (const entry of state.instances.values()) {
    if (!entry.replyMessageId) continue;
    replies.push({
      replyMessageId: entry.replyMessageId, instanceId: entry.instanceId, channelId: entry.channelId,
      since: entry.replySince ?? 0,
      ...(entry.replyToMessageId ? { replyToMessageId: entry.replyToMessageId } : {}),
      ...(entry.replyAfterMessageId ? { replyAfterMessageId: entry.replyAfterMessageId } : {}),
      ...(entry.replyUnderMessageId ? { replyUnderMessageId: entry.replyUnderMessageId } : {}),
      ...(entry.anchorMessageId ? { anchorMessageId: entry.anchorMessageId } : {}),
    });
  }
  for (const reply of state.settling) {
    if (replies.some((held) => held.replyMessageId === reply.replyMessageId)) continue;
    replies.push({
      replyMessageId: reply.replyMessageId, instanceId: reply.instanceId, channelId: reply.channelId,
      since: reply.since,
      ...(reply.replyToMessageId ? { replyToMessageId: reply.replyToMessageId } : {}),
      ...(reply.replyAfterMessageId ? { replyAfterMessageId: reply.replyAfterMessageId } : {}),
      ...(reply.replyUnderMessageId ? { replyUnderMessageId: reply.replyUnderMessageId } : {}),
      ...(reply.anchorMessageId ? { anchorMessageId: reply.anchorMessageId } : {}),
    });
  }
  return replies.sort((left, right) => left.since - right.since);
}

/** What an Instance's work row says now: the step, then how far the stretch has come. */
export type InstanceLiveProgress = Readonly<{
  label: string; detail?: string; actions: number; since: number; steps: readonly LiveWorkStep[];
  /** The Channel work activity message id this live stretch belongs to, when known. */
  workMessageId?: string;
  /** The reply the Instance is writing now, if it is writing one. */
  reply?: string;
  /** Channel block/message id this live work anchors to, for right-rail jump-to-block navigation. */
  anchorMessageId?: string;
}>;

export function instanceLiveProgress(entry: InstanceLive | undefined): InstanceLiveProgress | undefined {
  const label = instanceLiveLabel(entry);
  if (!entry || !label) return undefined;
  return { label, actions: entry.actions, since: entry.workSince, steps: entry.steps,
    ...(entry.toolDetail ? { detail: entry.toolDetail } : {}),
    ...(entry.workMessageId ? { workMessageId: entry.workMessageId } : {}),
    ...(entry.replyMessageId ? { reply: entry.replyMessageId } : {}),
    ...(entry.anchorMessageId ? { anchorMessageId: entry.anchorMessageId } : {}) };
}

/** A reply's words so far. A reply whose start was missed says so with a leading ellipsis. */
export function liveReplyText(state: InstanceLiveState, replyMessageId: string): string | undefined {
  const held = [...state.instances.values()].find((entry) => entry.replyMessageId === replyMessageId)
    ?? state.settling.find((reply) => reply.replyMessageId === replyMessageId);
  if (!held) return undefined;
  return held.clipped ? `…${held.text}` : held.text;
}

/** Active or settling in-place live edit stream targeting `blockId`. */
export function liveBlockEditForMessage(state: InstanceLiveState, blockId: string): LiveBlockEditView | undefined {
  let activeEdit: InstanceLive | undefined;
  for (const entry of state.instances.values()) {
    if (entry.editMessageId !== blockId || entry.state === "idle" || !entry.text) continue;
    activeEdit = entry;
    break;
  }
  const edits = settlingEditsOf(state);
  let latestSettlingEdit: SettlingEdit | undefined;
  for (let i = edits.length - 1; i >= 0; i -= 1) {
    if (edits[i]!.blockId === blockId) {
      latestSettlingEdit = edits[i];
      break;
    }
  }
  const source = liveStreamEditVisibleSource(Boolean(activeEdit), Boolean(latestSettlingEdit), false);
  if (source === "active_edit" && activeEdit) {
    return {
      blockId,
      instanceId: activeEdit.instanceId,
      mode: activeEdit.editMode ?? "replace",
      text: activeEdit.clipped ? `…${activeEdit.text}` : activeEdit.text,
    };
  }
  if (source === "settling_edit" && latestSettlingEdit) {
    return {
      blockId,
      instanceId: latestSettlingEdit.instanceId,
      mode: latestSettlingEdit.mode,
      text: latestSettlingEdit.clipped ? `…${latestSettlingEdit.text}` : latestSettlingEdit.text,
    };
  }
  return undefined;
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
