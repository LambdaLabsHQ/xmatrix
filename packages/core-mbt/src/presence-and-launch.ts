import {
  activity_is_agent_context,
  activity_work_diff_admits,
  flow_block_selection_splice_bounds,
  flow_cross_block_delete_plan,
  launch_network_freshness_ppm,
  launch_pareto_dominates,
  launch_tier_compare,
  member_read_cursor_advance,
  mention_read_state,
  presence_keep_earlier_ts,
  presence_keep_later_ts,
  presence_report_applies,
  reading_selection_phase,
  run_transition_valid,
  selection_normalize_span,
  working_presence_block_anchor_slot,
  working_presence_derived_verb,
} from "#mbt";
import { bi64, i64, int, nat, num } from "./primitives.js";

// --- 16. Instance presence merge, run lifecycle & mention read state ---

const RUN_STATUS_CODE: Record<string, number> = {
  starting: 0, running: 1, stopping: 2, stopped: 3, failed: 4, exited: 5, completed: 6,
};
const MENTION_READ_STATES = ["unknown", "unread", "read"] as const;
const MENTION_READ_CODE: Record<string, number> = { unknown: 0, unread: 1, read: 2 };

const optTs = (ms: number): readonly [boolean, ReturnType<typeof i64>] =>
  Number.isFinite(ms) ? [true, i64(ms)] : [false, bi64(0n)];

export const presenceReportApplies = (offlineNoRest: boolean, curMs: number, updMs: number): boolean =>
  presence_report_applies(offlineNoRest, ...optTs(curMs), ...optTs(updMs));
export const presenceKeepEarlierTs = (curMs: number, updMs: number): boolean =>
  presence_keep_earlier_ts(...optTs(curMs), ...optTs(updMs));
export const presenceKeepLaterTs = (curMs: number, updMs: number): boolean =>
  presence_keep_later_ts(...optTs(curMs), ...optTs(updMs));

export const runTransitionValid = (from: string, to: string): boolean => {
  const f = RUN_STATUS_CODE[from];
  const t = RUN_STATUS_CODE[to];
  return f !== undefined && t !== undefined && run_transition_valid(f, t);
};

export const mentionReadState = (i: {
  readonly unresolved: boolean;
  readonly serverState: string | undefined;
  readonly messageSequence: number | undefined;
  readonly hasMemberMap: boolean;
  readonly memberSequence: number | undefined;
}): (typeof MENTION_READ_STATES)[number] =>
  MENTION_READ_STATES[mention_read_state(
    i.unresolved,
    i.serverState ? (MENTION_READ_CODE[i.serverState] ?? 0) : 0,
    Boolean(i.messageSequence),
    i.hasMemberMap,
    i.memberSequence !== undefined,
    i.memberSequence !== undefined ? i64(i.memberSequence) : bi64(0n),
    i.messageSequence ? i64(i.messageSequence) : bi64(0n),
  )] ?? "unknown";

export const memberReadCursorAdvance = (prior: number | undefined, incoming: number): number =>
  num(member_read_cursor_advance(prior !== undefined, prior !== undefined ? i64(Math.max(0, prior)) : bi64(0n), i64(Math.max(0, incoming))));

// --- 17. Launch ranking freshness, Pareto dominance & tiering ---

export const launchNetworkFreshnessFactor = (ageMs: number, freshMs: number, decaySpanMs: number): number =>
  num(launch_network_freshness_ppm(i64(ageMs), i64(Math.max(0, freshMs)), i64(Math.max(1, decaySpanMs)))) / 1_000_000;

export const launchParetoDominates = (
  sameTier: boolean,
  a: readonly [number, number, number, number, number],
  b: readonly [number, number, number, number, number],
): boolean => {
  const s = (x: number) => Math.round(Math.max(-1000, Math.min(1000, Number.isFinite(x) ? x : 0)) * 1_000_000);
  return launch_pareto_dominates(sameTier, s(a[0]), s(a[1]), s(a[2]), s(a[3]), s(a[4]), s(b[0]), s(b[1]), s(b[2]), s(b[3]), s(b[4]));
};

export const launchTierCompare = (
  a: { readonly tripped: boolean; readonly quotaOut: boolean; readonly frontier: boolean },
  b: { readonly tripped: boolean; readonly quotaOut: boolean; readonly frontier: boolean },
): number => launch_tier_compare(a.tripped, a.quotaOut, a.frontier, b.tripped, b.quotaOut, b.frontier);

// --- 20. Channel Activity & Working Presence live-frame algebra ---

const PROVENANCE_CODE: Record<string, number> = { activity: 1, system_fact: 2 };
const FRAME_STATE_CODE: Record<string, number> = { idle: 0, thinking: 1, writing: 2, tool: 3 };
const DERIVED_VERBS = ["idle", "thinking", "writing", "editing", "tool"] as const;
const ANCHOR_SLOTS = ["none", "explicit", "edit", "reply_writing", "anchor", "reply", "work", "reply_to"] as const;

export const activityIsAgentContext = (provenance: unknown): boolean =>
  typeof provenance === "string" && activity_is_agent_context(PROVENANCE_CODE[provenance] ?? 0);
export const activityWorkDiffAdmits = (
  stepDiffLen: number, priorTotalDiff: number, maxStepDiff: number, maxTotalDiff: number,
): boolean => activity_work_diff_admits(nat(stepDiffLen), nat(priorTotalDiff), Math.max(1, int(maxStepDiff)), Math.max(1, int(maxTotalDiff)));
export const workingPresenceDerivedVerb = (
  state: string, hasEditId: boolean, hasAnchorId: boolean, hasReplyId: boolean,
): (typeof DERIVED_VERBS)[number] =>
  DERIVED_VERBS[working_presence_derived_verb(FRAME_STATE_CODE[state] ?? 0, hasEditId, hasAnchorId, hasReplyId)] ?? "idle";
export const workingPresenceBlockAnchorSlot = (i: {
  readonly hasExplicit: boolean;
  readonly hasEdit: boolean;
  readonly isWriting: boolean;
  readonly hasReply: boolean;
  readonly hasAnchor: boolean;
  readonly hasWork: boolean;
  readonly hasReplyTo: boolean;
}): (typeof ANCHOR_SLOTS)[number] =>
  ANCHOR_SLOTS[working_presence_block_anchor_slot(
    i.hasExplicit, i.hasEdit, i.isWriting, i.hasReply, i.hasAnchor, i.hasWork, i.hasReplyTo,
  )] ?? "none";

// --- 23. Selection range & launch intent ---

const READING_PHASES = ["expired", "visible", "fading"] as const;

export function selectionNormalizeSpan(
  start: number | undefined, end: number | undefined, maxLength?: number,
): { readonly start: number; readonly end: number } | null {
  if (typeof start !== "number" || typeof end !== "number" || !Number.isFinite(start) || !Number.isFinite(end)) return null;
  const hasMax = typeof maxLength === "number" && Number.isFinite(maxLength);
  const raw = selection_normalize_span(Math.floor(start), Math.floor(end), hasMax, hasMax ? nat(Math.floor(maxLength!)) : 0) as {
    valid: boolean; span_start: number; span_end: number;
  };
  return raw.valid ? { start: raw.span_start, end: raw.span_end } : null;
}

export const readingSelectionPhase = (
  elapsedMs: number, durationMs: number, fadeMs: number, reducedMotion: boolean,
): (typeof READING_PHASES)[number] =>
  READING_PHASES[reading_selection_phase(i64(elapsedMs), i64(Math.max(0, durationMs)), i64(Math.max(0, fadeMs)), reducedMotion)] ?? "expired";

export function flowBlockSelectionSpliceBounds(input: {
  readonly bodyLen: number;
  readonly rawStart: number;
  readonly rawEnd: number;
  readonly replacementLen?: number;
}): {
  readonly valid: boolean;
  readonly start: number;
  readonly end: number;
  readonly nextLen: number;
  readonly caretOffset: number;
} {
  const raw = flow_block_selection_splice_bounds(
    Math.min(1073741824, nat(input.bodyLen)),
    int(input.rawStart),
    int(input.rawEnd),
    Math.min(1048576, nat(input.replacementLen ?? 0)),
  ) as {
    valid: boolean;
    start: number;
    end: number;
    next_len: number;
    caret_offset: number;
  };
  return {
    valid: raw.valid,
    start: raw.start,
    end: raw.end,
    nextLen: raw.next_len,
    caretOffset: raw.caret_offset,
  };
}

export function flowCrossBlockDeletePlan(input: {
  readonly firstLen: number;
  readonly rawFirstStart: number;
  readonly lastLen: number;
  readonly rawLastEnd: number;
  readonly hasMiddleEditable: boolean;
  readonly hasMiddleBarrier: boolean;
  readonly replacementLen?: number;
}): {
  readonly valid: boolean;
  readonly firstStart: number;
  readonly lastEnd: number;
  readonly shouldMerge: boolean;
  readonly keepFirst: boolean;
  readonly keepLast: boolean;
  readonly caretInFirst: boolean;
  readonly caretOffset: number;
} {
  const raw = flow_cross_block_delete_plan(
    Math.min(536870912, nat(input.firstLen)),
    int(input.rawFirstStart),
    Math.min(536870912, nat(input.lastLen)),
    int(input.rawLastEnd),
    input.hasMiddleEditable,
    input.hasMiddleBarrier,
    Math.min(1048576, nat(input.replacementLen ?? 0)),
  ) as {
    valid: boolean;
    first_start: number;
    last_end: number;
    should_merge: boolean;
    keep_first: boolean;
    keep_last: boolean;
    caret_in_first: boolean;
    caret_offset: number;
  };
  return {
    valid: raw.valid,
    firstStart: raw.first_start,
    lastEnd: raw.last_end,
    shouldMerge: raw.should_merge,
    keepFirst: raw.keep_first,
    keepLast: raw.keep_last,
    caretInFirst: raw.caret_in_first,
    caretOffset: raw.caret_offset,
  };
}
