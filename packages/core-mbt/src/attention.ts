import {
  attention_classify_locus_diff,
  attention_decide_focus,
  attention_decide_rest,
  attention_is_active_verb,
  attention_is_presence_alive,
  attention_leave_keeps_prev,
  attention_live_frame_target_mode,
  attention_resolve_char_span_mode,
  attention_resolve_phase_since,
  attention_should_keep_channel_presence,
} from "#mbt";
import { clampI64, i64, INT64_MAX, num } from "./primitives.js";

// --- 1. Single-instance Agent attention algebra ---

const VERB_CODES: Record<string, number> = {
  idle: 0, reading: 1, thinking: 2, tool: 3, writing: 4, editing: 5, waiting: 6,
};
const FOCUS_ACTIONS = ["clear", "keep_prev", "emit_idle", "emit_active"] as const;
const REST_ACTIONS = ["clear", "keep_prev", "emit_resting"] as const;
const DIFF_ACTIONS = ["noop", "evict_prev", "evict_and_focus", "focus_next"] as const;

export const attentionVerbCode = (verb: string): number => VERB_CODES[verb] ?? 7;

export const attentionIsActiveVerb = (verb: string): boolean =>
  attention_is_active_verb(attentionVerbCode(verb));

export function attentionResolvePhaseSince(i: {
  readonly hasPrev: boolean;
  readonly sameContainer: boolean;
  readonly prevVerb: string;
  readonly nextVerb: string;
  readonly sameObject: boolean;
  readonly prevSince: number;
  readonly explicitSince?: number;
  readonly at: number;
}): number {
  return num(attention_resolve_phase_since(
    i.explicitSince !== undefined,
    i64(i.explicitSince ?? 0),
    i.hasPrev,
    i.sameContainer,
    attentionVerbCode(i.prevVerb),
    attentionVerbCode(i.nextVerb),
    i.sameObject,
    i64(i.prevSince),
    clampI64(i.at, 0n, INT64_MAX, 0n),
  ));
}

export function attentionDecideFocus(i: {
  readonly hasPrev: boolean;
  readonly sameContainer: boolean;
  readonly sameBlock: boolean;
  readonly prevVerb: string;
  readonly prevSince: number;
  readonly nextVerb: string;
  readonly sameObject: boolean;
  readonly softRead: boolean;
  readonly hasResolvedBlock: boolean;
  readonly explicitSince?: number;
  readonly at: number;
}): { readonly action: (typeof FOCUS_ACTIONS)[number]; readonly since: number; readonly keepWaitingOn: boolean } {
  const raw = attention_decide_focus(
    i.hasPrev, i.sameContainer, i.sameBlock, attentionVerbCode(i.prevVerb), i64(i.prevSince),
    attentionVerbCode(i.nextVerb), i.sameObject, i.softRead, i.hasResolvedBlock,
    i.explicitSince !== undefined, i64(i.explicitSince ?? 0), clampI64(i.at, 0n, INT64_MAX, 0n),
  ) as { action: number; since: bigint; keep_waiting_on: boolean };
  return { action: FOCUS_ACTIONS[raw.action] ?? "clear", since: num(raw.since), keepWaitingOn: raw.keep_waiting_on };
}

export const attentionDecideRest = (i: {
  readonly hasPrev: boolean;
  readonly hasInputContainer: boolean;
  readonly sameContainer: boolean;
  readonly allowCrossContainerReturn?: boolean;
  readonly hasResolvedActor: boolean;
  readonly hasResolvedContainer: boolean;
  readonly hasResolvedBlock: boolean;
}): (typeof REST_ACTIONS)[number] =>
  REST_ACTIONS[attention_decide_rest(
    i.hasPrev, i.hasInputContainer, i.sameContainer, Boolean(i.allowCrossContainerReturn),
    i.hasResolvedActor, i.hasResolvedContainer, i.hasResolvedBlock,
  )] ?? "clear";

export const attentionLeaveKeepsPrev = (hasPrev: boolean, hasTargetContainer: boolean, sameContainer: boolean): boolean =>
  attention_leave_keeps_prev(hasPrev, hasTargetContainer, sameContainer);

export const attentionClassifyLocusDiff = (hasPrev: boolean, hasNext: boolean, sameContainer: boolean): (typeof DIFF_ACTIONS)[number] =>
  DIFF_ACTIONS[attention_classify_locus_diff(hasPrev, hasNext, sameContainer)] ?? "noop";

export const attentionShouldKeepChannelPresence = (verb: string, isAgent: boolean, hasBlock: boolean): boolean =>
  attention_should_keep_channel_presence(attentionVerbCode(verb), isAgent, hasBlock);

export const attentionIsPresenceAlive = (isUser: boolean, now: number, since: number, ttlMs: number): boolean =>
  attention_is_presence_alive(isUser, i64(now), i64(since), clampI64(ttlMs, 1n, INT64_MAX, 1n));

const CHAR_SPAN_MODES = ["clear", "use_input", "preserve_prev"] as const;
export type AttentionCharSpanMode = (typeof CHAR_SPAN_MODES)[number];

export const attentionResolveCharSpanMode = (i: {
  readonly hasInputOffset: boolean;
  readonly sameResolvedBlock: boolean;
  readonly nextVerb: string;
}): AttentionCharSpanMode =>
  CHAR_SPAN_MODES[attention_resolve_char_span_mode(
    i.hasInputOffset,
    i.sameResolvedBlock,
    attentionVerbCode(i.nextVerb),
  )] ?? "clear";

const LIVE_FRAME_TARGET_MODES = ["use_explicit", "keep_attention_anchor", "infer_anchor_or_fallback"] as const;
export type AttentionLiveFrameTargetMode = (typeof LIVE_FRAME_TARGET_MODES)[number];

export const attentionLiveFrameTargetMode = (i: {
  readonly hasStructuralTarget: boolean;
  readonly hasWorkingPresenceBlock: boolean;
  readonly hasAttentionAnchor: boolean;
  readonly wpMatchesWorkBlock: boolean;
  readonly wpMatchesActiveTrigger: boolean;
  readonly isWritingFrame: boolean;
}): AttentionLiveFrameTargetMode =>
  LIVE_FRAME_TARGET_MODES[attention_live_frame_target_mode(
    i.hasStructuralTarget,
    i.hasWorkingPresenceBlock,
    i.hasAttentionAnchor,
    i.wpMatchesWorkBlock,
    i.wpMatchesActiveTrigger,
    i.isWritingFrame,
  )] ?? "infer_anchor_or_fallback";
