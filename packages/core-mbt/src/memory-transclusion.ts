import {
  memory_slice_focus_window,
  memory_transclusion_edit_authority,
  memory_transclusion_render_mode,
  memory_transclusion_slice_mode,
  memory_transclusion_unplace_effect,
} from "#mbt";

// --- Memory Live Transclusion invariants (Depth = 1, home authority, safe unplace) ---

export type MemoryTransclusionRenderMode = "unavailable" | "chip_only" | "live_window";
const MEMORY_TRANSCLUSION_RENDER_MODES: readonly MemoryTransclusionRenderMode[] = [
  "unavailable",
  "chip_only",
  "live_window",
];

export type MemoryTransclusionEditAuthority = "read_only" | "suggest_only" | "direct_edit";
const MEMORY_TRANSCLUSION_EDIT_AUTHORITIES: readonly MemoryTransclusionEditAuthority[] = [
  "read_only",
  "suggest_only",
  "direct_edit",
];

export type MemoryTransclusionUnplaceEffect = "deny" | "remove_window_only";
const MEMORY_TRANSCLUSION_UNPLACE_EFFECTS: readonly MemoryTransclusionUnplaceEffect[] = [
  "deny",
  "remove_window_only",
];

export type MemoryTransclusionSliceMode = "unavailable" | "chip_only" | "live_slice";
const MEMORY_TRANSCLUSION_SLICE_MODES: readonly MemoryTransclusionSliceMode[] = [
  "unavailable",
  "chip_only",
  "live_slice",
];

export interface MemorySliceFocusWindowResult {
  readonly startBlock: number;
  readonly endBlock: number;
  readonly omittedBefore: number;
  readonly omittedAfter: number;
}

export function memoryTransclusionRenderMode(i: {
  readonly depth: number;
  readonly isSameContainer: boolean;
  readonly canReadHome: boolean;
}): MemoryTransclusionRenderMode {
  const clampedDepth = Math.max(0, Math.min(100, Math.trunc(i.depth)));
  const code = memory_transclusion_render_mode(clampedDepth, i.isSameContainer, i.canReadHome);
  return MEMORY_TRANSCLUSION_RENDER_MODES[code] ?? "unavailable";
}

export function memoryTransclusionSliceMode(i: {
  readonly depth: number;
  readonly isSameContainer: boolean;
  readonly canReadHome: boolean;
  readonly hasScopedSlice: boolean;
}): MemoryTransclusionSliceMode {
  const clampedDepth = Math.max(0, Math.min(100, Math.trunc(i.depth)));
  const code = memory_transclusion_slice_mode(
    clampedDepth,
    i.isSameContainer,
    i.canReadHome,
    i.hasScopedSlice,
  );
  return MEMORY_TRANSCLUSION_SLICE_MODES[code] ?? "unavailable";
}

export function memorySliceFocusWindow(i: {
  readonly blockCount: number;
  readonly focusStart: number;
  readonly focusEnd: number;
  readonly contextBlocks: number;
  readonly maxBlocks: number;
}): MemorySliceFocusWindowResult {
  const blockCount = Math.max(1, Math.min(100_000, Math.trunc(i.blockCount)));
  const focusStart = Math.max(0, Math.min(blockCount - 1, Math.trunc(i.focusStart)));
  const focusEnd = Math.max(focusStart, Math.min(blockCount - 1, Math.trunc(i.focusEnd)));
  const contextBlocks = Math.max(0, Math.min(1000, Math.trunc(i.contextBlocks)));
  const maxBlocks = Math.max(1, Math.min(1000, Math.trunc(i.maxBlocks)));
  const raw = memory_slice_focus_window(
    blockCount,
    focusStart,
    focusEnd,
    contextBlocks,
    maxBlocks,
  ) as {
    start_block: number;
    end_block: number;
    omitted_before: number;
    omitted_after: number;
  };
  return {
    startBlock: raw.start_block,
    endBlock: raw.end_block,
    omittedBefore: raw.omitted_before,
    omittedAfter: raw.omitted_after,
  };
}

export function memoryTransclusionEditAuthority(i: {
  readonly canEditHome: boolean;
  readonly isAgent: boolean;
  readonly agentSuggestOnly: boolean;
}): MemoryTransclusionEditAuthority {
  const code = memory_transclusion_edit_authority(i.canEditHome, i.isAgent, i.agentSuggestOnly);
  return MEMORY_TRANSCLUSION_EDIT_AUTHORITIES[code] ?? "read_only";
}

export function memoryTransclusionUnplaceEffect(i: {
  readonly isHomeContainer: boolean;
  readonly canWriteHost: boolean;
}): MemoryTransclusionUnplaceEffect {
  const code = memory_transclusion_unplace_effect(i.isHomeContainer, i.canWriteHost);
  return MEMORY_TRANSCLUSION_UNPLACE_EFFECTS[code] ?? "deny";
}
