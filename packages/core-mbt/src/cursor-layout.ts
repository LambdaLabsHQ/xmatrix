import {
  cursor_agent_placement_slot,
  cursor_clamp_anchor_x,
  cursor_fallback_block_choice,
  cursor_ink_span_bounds,
  cursor_intersect_span,
  cursor_is_offscreen_notable,
  cursor_offscreen_priority,
  cursor_row_flag_limit,
  cursor_viewport_bucket,
} from "#mbt";
import { int, nat } from "./primitives.js";
import { attentionVerbCode } from "./attention.js";

// --- 8. Working cursor viewport, priority & ink-span geometry ---

const VIEWPORT_BUCKETS = ["above", "in_view", "below", "in_view_top_clipped"] as const;

export const cursorIsOffscreenNotable = (verb: string): boolean =>
  cursor_is_offscreen_notable(attentionVerbCode(verb));

export const cursorOffscreenPriority = (waitingOnViewer: boolean, verb: string | undefined, active: boolean): number =>
  cursor_offscreen_priority(waitingOnViewer, verb ? attentionVerbCode(verb) : 0, active);

export const cursorViewportBucket = (top: number, bottom: number, vpTop: number, vpBottom: number): (typeof VIEWPORT_BUCKETS)[number] =>
  VIEWPORT_BUCKETS[cursor_viewport_bucket(int(top), int(bottom), int(vpTop), int(vpBottom))] ?? "in_view";

export function cursorInkSpanBounds(curLen: number, prefix: number, suffix: number): { readonly start: number; readonly end: number } {
  const safeLen = nat(curLen);
  const raw = cursor_ink_span_bounds(safeLen, Math.min(nat(prefix), safeLen), Math.min(nat(suffix), safeLen)) as {
    span_start: number; span_end: number;
  };
  return { start: raw.span_start, end: raw.span_end };
}

export const cursorClampAnchorX = (desired: number, width: number, availWidth: number): number =>
  cursor_clamp_anchor_x(Number.isFinite(desired) ? int(desired) : 0, nat(width), nat(availWidth));

export interface CursorHorizontalSpan {
  readonly left: number;
  readonly right: number;
  readonly width: number;
}

export function cursorIntersectSpan(
  outerLeft: number,
  outerRight: number,
  innerLeft: number,
  innerRight: number,
  inset: number,
): CursorHorizontalSpan {
  const raw = cursor_intersect_span(
    int(outerLeft),
    int(outerRight),
    int(innerLeft),
    int(innerRight),
    nat(inset),
  ) as { left: number; right: number; width: number };
  return { left: raw.left, right: raw.right, width: raw.width };
}

export const cursorRowFlagLimit = (availWidth: number, count: number, gap: number): number =>
  cursor_row_flag_limit(nat(availWidth), Math.max(1, nat(count)), nat(gap));

const AGENT_CURSOR_PLACEMENT_SLOTS = [
  "none",
  "live_memory",
  "comment_thread",
  "host_block",
  "unloaded_older_offscreen",
  "fallback_last_host",
  "tail_slot",
] as const;
export type AgentCursorPlacementSlot = (typeof AGENT_CURSOR_PLACEMENT_SLOTS)[number];

export const cursorAgentPlacementSlot = (i: {
  readonly isOnline: boolean;
  readonly isActive: boolean;
  readonly hasTargetPage: boolean;
  readonly hasCommentHost: boolean;
  readonly hasResolvedHostBlock: boolean;
  readonly isUnloadedOlderBlock: boolean;
  readonly hasLastHostBlock: boolean;
}): AgentCursorPlacementSlot =>
  AGENT_CURSOR_PLACEMENT_SLOTS[cursor_agent_placement_slot(
    i.isOnline,
    i.isActive,
    i.hasTargetPage,
    i.hasCommentHost,
    i.hasResolvedHostBlock,
    i.isUnloadedOlderBlock,
    i.hasLastHostBlock,
  )] ?? "none";

const CURSOR_FALLBACK_BLOCK_CHOICES = ["none", "last_authored", "active_message", "last_host"] as const;
export type CursorFallbackBlockChoice = (typeof CURSOR_FALLBACK_BLOCK_CHOICES)[number];

export const cursorFallbackBlockChoice = (i: {
  readonly hasLastAuthored: boolean;
  readonly lastAuthoredIdx: number;
  readonly hasActiveMsg: boolean;
  readonly activeMsgIdx: number;
  readonly hasLastHost: boolean;
}): CursorFallbackBlockChoice =>
  CURSOR_FALLBACK_BLOCK_CHOICES[cursor_fallback_block_choice(
    i.hasLastAuthored,
    nat(i.lastAuthoredIdx),
    i.hasActiveMsg,
    nat(i.activeMsgIdx),
    i.hasLastHost,
  )] ?? "none";
