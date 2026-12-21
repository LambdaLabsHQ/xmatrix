import {
  channel_edit_code_block_collapsed,
  channel_edit_focus_prevent_scroll,
  channel_edit_inline_code_ref_promoted,
  channel_edit_media_frame_mode,
  channel_edit_media_surface_state,
  channel_edit_row_slot_visible,
  channel_edit_seed_plan,
  channel_edit_stream_surface_mode,
  channel_edit_tail_slot_open,
  has_norn_run_line,
  has_trailing_incomplete_trigger,
  markdown_next_bracket_target,
  task_checkbox_replacement,
  trim_js_ws_end_index,
  trim_outer_code_bounds,
  trim_trailing_class_end_index,
  trim_trailing_codes_end_index,
} from "#mbt";
import { toUtf16Codes } from "./primitives.js";

// --- Channel Read-to-Edit Layout Parity Algebra ---

const CHANNEL_EDIT_ROW_SLOT_KINDS = {
  edit_diff: 0,
  goal_receipt: 1,
  pending_launch: 2,
  launch_choice: 3,
  ask_line: 4,
  attached_cursors: 5,
} as const;

export type ChannelEditRowSlotKind = keyof typeof CHANNEL_EDIT_ROW_SLOT_KINDS;

export const channelEditStreamSurfaceMode = (input: {
  readonly editRequested: boolean;
  readonly editorChunkReady: boolean;
  readonly isWritingNew: boolean;
  readonly isStreamActive: boolean;
  readonly isSmoothDraining: boolean;
  readonly wasAlreadyEditing: boolean;
}): "read" | "edit" =>
  channel_edit_stream_surface_mode(
    input.editRequested,
    input.editorChunkReady,
    input.isWritingNew,
    input.isStreamActive,
    input.isSmoothDraining,
    input.wasAlreadyEditing,
  ) === 1
    ? "edit"
    : "read";

export const channelEditRowSlotVisible = (
  slotKind: ChannelEditRowSlotKind,
  editing: boolean,
  hasCardBody: boolean,
  slotEligible: boolean,
): boolean =>
  channel_edit_row_slot_visible(
    CHANNEL_EDIT_ROW_SLOT_KINDS[slotKind],
    editing,
    hasCardBody,
    slotEligible,
  );

export const channelEditTailSlotOpen = (input: {
  readonly channelEligible: boolean;
  readonly hasTailDraftState: boolean;
  readonly hasPersistedDraft: boolean;
  readonly emptyDesktopTail: boolean;
  readonly inlineEditActive: boolean;
  readonly inlineInsertActive: boolean;
}): boolean =>
  channel_edit_tail_slot_open(
    input.channelEligible,
    input.hasTailDraftState,
    input.hasPersistedDraft,
    input.emptyDesktopTail,
    input.inlineEditActive,
    input.inlineInsertActive,
  );

export const channelEditFocusPreventScroll = (
  isEditMode: boolean,
  hasPointerCoords: boolean,
): boolean => channel_edit_focus_prevent_scroll(isEditMode, hasPointerCoords);

export type ChannelEditMediaFrameMode = "natural" | "image_tile" | "video";

export const channelEditMediaFrameMode = (
  editing: boolean,
  isAttachmentRef: boolean,
  isVideo: boolean,
): ChannelEditMediaFrameMode => {
  const mode = channel_edit_media_frame_mode(editing, isAttachmentRef, isVideo);
  if (mode === 2) return "video";
  if (mode === 1) return "image_tile";
  return "natural";
};

export type ChannelEditMediaSurfaceState =
  | "media"
  | "unavailable"
  | "download_progress"
  | "loading_skeleton"
  | "fallback_label";

export const channelEditMediaSurfaceState = (
  editing: boolean,
  isAttachmentRef: boolean,
  isVideo: boolean,
  hasUrl: boolean,
  loadFailed: boolean,
): ChannelEditMediaSurfaceState => {
  const state = channel_edit_media_surface_state(
    editing,
    isAttachmentRef,
    isVideo,
    hasUrl,
    loadFailed,
  );
  if (state === 0) return "media";
  if (state === 1) return "unavailable";
  if (state === 2) return "download_progress";
  if (state === 3) return "loading_skeleton";
  return "fallback_label";
};

export const channelEditInlineCodeRefPromoted = (
  isLoneRef: boolean,
  isRequestRef: boolean,
  caretInside: boolean,
): boolean => channel_edit_inline_code_ref_promoted(isLoneRef, isRequestRef, caretInside);

export const channelEditCodeBlockCollapsed = (input: {
  readonly lineCount: number;
  readonly threshold: number;
  readonly hasTrace: boolean;
  readonly userExpanded: boolean;
  readonly caretInside: boolean;
}): boolean =>
  channel_edit_code_block_collapsed(
    Math.max(0, Math.floor(input.lineCount)),
    Math.max(1, Math.floor(input.threshold)),
    input.hasTrace,
    input.userExpanded,
    input.caretInside,
  );

export type ChannelEditSeedPlan =
  | "block_entry_streaming"
  | "seed_from_committed"
  | "seed_from_persisted_overlay"
  | "seed_from_remote_draft";

export const channelEditSeedPlan = (input: {
  readonly isWritingNew: boolean;
  readonly isStreamActive: boolean;
  readonly isSmoothDraining: boolean;
  readonly hasPersistedOverlay: boolean;
  readonly hasRemoteDraft: boolean;
  readonly seedDiffersFromHistory: boolean;
}): ChannelEditSeedPlan => {
  const code = channel_edit_seed_plan(
    input.isWritingNew,
    input.isStreamActive,
    input.isSmoothDraining,
    input.hasPersistedOverlay,
    input.hasRemoteDraft,
    input.seedDiffersFromHistory,
  );
  if (code === 0) return "block_entry_streaming";
  if (code === 2) return "seed_from_persisted_overlay";
  if (code === 3) return "seed_from_remote_draft";
  return "seed_from_committed";
};

/** Apply only the single source-unit replacement authorized for this task. */
export function patchTaskCheckbox(
  source: string,
  item: { readonly start: number; readonly end: number },
  marker: number,
  wasChecked: boolean,
): string | null {
  const code = task_checkbox_replacement(toUtf16Codes(source), item.start, item.end, marker, wasChecked);
  return code < 0 ? null : source.slice(0, marker) + String.fromCharCode(code) + source.slice(marker + 1);
}

export function replaceMarkdownBracketTargets(
  text: string,
  options: {
    readonly isImage: boolean;
    readonly allowEmptyLabel: boolean;
    readonly replace: (label: string) => string;
  },
): string {
  if (!text || (options.isImage ? !text.includes("![") : !text.includes("["))) return text;
  const codes = toUtf16Codes(text);
  let out = "";
  let emitFrom = 0;
  let cursor = 0;
  while (cursor < codes.length) {
    const match = markdown_next_bracket_target(
      codes,
      cursor,
      options.isImage,
      options.allowEmptyLabel,
    ) as {
      found: boolean;
      span_start: number;
      label_start: number;
      label_end: number;
      span_end: number;
    };
    if (!match.found) break;
    out += text.slice(emitFrom, match.span_start) + options.replace(text.slice(match.label_start, match.label_end));
    emitFrom = match.span_end;
    cursor = match.span_end;
  }
  return emitFrom === 0 ? text : out + text.slice(emitFrom);
}

export const hasNornRunLine = (text: string): boolean =>
  Boolean(text && text.includes("norn") && text.includes("run") && has_norn_run_line(toUtf16Codes(text)));

export const hasTrailingIncompleteTrigger = (text: string): boolean =>
  Boolean(text && has_trailing_incomplete_trigger(toUtf16Codes(text)));

export const trimJsWhitespaceEndIndex = (text: string): number => {
  if (!text) return 0;
  const last = text.charCodeAt(text.length - 1);
  return last > 0x20 && last < 0x7f ? text.length : trim_js_ws_end_index(toUtf16Codes(text));
};

export const trimJsWhitespaceEnd = (text: string): string => text.slice(0, trimJsWhitespaceEndIndex(text));

export const trimAsciiSpacesEndIndex = (text: string): number => {
  if (!text) return 0;
  const last = text.charCodeAt(text.length - 1);
  return last !== 0x20 && last !== 0x09 ? text.length : trim_trailing_class_end_index(toUtf16Codes(text), 1);
};

export const trimAsciiSpacesEnd = (text: string): string => text.slice(0, trimAsciiSpacesEndIndex(text));

export const trailingAsciiSpaces = (text: string): string => text.slice(trimAsciiSpacesEndIndex(text));

export const trimTrailingNewlines = (text: string): string =>
  !text || text.charCodeAt(text.length - 1) !== 0x0a
    ? text
    : text.slice(0, trim_trailing_class_end_index(toUtf16Codes(text), 2));

export const trimOuterChar = (text: string, ch: string): string => {
  if (!text || !ch) return text;
  const code = ch.charCodeAt(0);
  if (text.charCodeAt(0) !== code && text.charCodeAt(text.length - 1) !== code) return text;
  const bounds = trim_outer_code_bounds(toUtf16Codes(text), code) as {
    span_start: number;
    span_end: number;
  };
  return text.slice(bounds.span_start, bounds.span_end);
};

export const trimTrailingChar = (text: string, ch: string): string => {
  if (!text || !ch) return text;
  const code = ch.charCodeAt(0);
  if (text.charCodeAt(text.length - 1) !== code) return text;
  return text.slice(0, trim_trailing_codes_end_index(toUtf16Codes(text), code, code));
};

export const trimTrailingChars = (text: string, chA: string, chB: string): string => {
  if (!text || !chA || !chB) return text;
  const a = chA.charCodeAt(0);
  const b = chB.charCodeAt(0);
  const last = text.charCodeAt(text.length - 1);
  if (last !== a && last !== b) return text;
  return text.slice(0, trim_trailing_codes_end_index(toUtf16Codes(text), a, b));
};
