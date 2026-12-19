import { Selection, type EditorState } from "prosemirror-state";
import { timelineItemActivity } from "@/components/dashboard/conversation-activity-rows";
import type { LiveBlockCaretTarget } from "@/components/dashboard/live-block-editor";
import { parseGoalCommandStatement } from "@/components/dashboard/repl-command-blocks";
import { isHumanReadOnlyBlock, type TimelineItem } from "@/components/dashboard/workspace-shell-message-model";

export interface TimelineEditBridge {
  focusLastCoEditable: (caret: LiveBlockCaretTarget) => boolean;
  mergeTailWithLastCoEditable: (tailBody: string, boundBlockId?: string) => boolean;
  openBlockEdit: (
    blockId: string,
    caret: LiveBlockCaretTarget,
    initialBodyOverride?: string,
    initialBaselineBody?: string,
    initialFiles?: readonly File[],
  ) => boolean;
  closeInlineDrafts: () => void;
}

export interface MergedBlockResult {
  readonly merged: string;
  /** Exact Markdown character offset where the two blocks meet (for placing the caret). */
  readonly joinOffset: number;
}

/**
 * Joins two adjacent Flow blocks on cross-block Backspace or forward Delete,
 * preserving the exact join offset so the caret lands at the seam rather than
 * jumping to the end of the merged block.
 */
export function computeMergedBlockBody(prevBody: string, nextBody: string): MergedBlockResult {
  const trimmedPrev = prevBody.trimEnd();
  const trimmedNext = nextBody.trim();
  if (!trimmedNext) {
    return { merged: prevBody, joinOffset: trimmedPrev.length };
  }
  if (!trimmedPrev) {
    return { merged: nextBody, joinOffset: 0 };
  }
  return {
    merged: `${trimmedPrev}\n${nextBody}`,
    joinOffset: trimmedPrev.length,
  };
}

/**
 * Returns true when a Flow timeline row is a co-editable prose block eligible for
 * cross-block navigation, merging, and whole-Flow selection.
 */
export function isCoEditableFlowRow(
  candidate: TimelineItem,
  isStreaming?: (item: TimelineItem) => boolean,
): boolean {
  return Boolean(
    !isHumanReadOnlyBlock(candidate)
    && !candidate.autoFold
    && !candidate.connectorCalls?.length
    && !candidate.recalledAt
    && !candidate.isEvent
    && !candidate.githubSlip
    && !candidate.writing
    && !isStreaming?.(candidate)
    && timelineItemActivity(candidate)?.kind !== "work"
    && candidate.senderKind !== "system"
    && candidate.senderKind !== "app"
    && candidate.messageId
    && !parseGoalCommandStatement(candidate.body),
  );
}

/** Direct editor requests (including dropped files) may target an owned
 * row outside prose navigation, but cannot override a protected block. */
export function canOpenFlowBlockEditor(
  row: TimelineItem | undefined,
  hasFiles: boolean,
  isStreaming: (item: TimelineItem) => boolean,
): boolean {
  return Boolean(row && !isHumanReadOnlyBlock(row) && !isStreaming(row)
    && (!hasFiles || row.own || isCoEditableFlowRow(row)));
}

/** Finds the nearest adjacent co-editable Flow row above or below `fromId`. */
export function findAdjacentCoEditableRow(
  rows: readonly TimelineItem[],
  fromId: string,
  direction: "up" | "down",
  isStreaming?: (item: TimelineItem) => boolean,
): TimelineItem | undefined {
  const idx = rows.findIndex((item) => item.messageId === fromId);
  if (idx < 0) return undefined;
  const step = direction === "up" ? -1 : 1;
  for (let i = idx + step; i >= 0 && i < rows.length; i += step) {
    const candidate = rows[i]!;
    if (isCoEditableFlowRow(candidate, isStreaming)) return candidate;
  }
  return undefined;
}

/** Finds the last co-editable Flow row in the current timeline. */
export function findLastCoEditableRow(
  rows: readonly TimelineItem[],
  isStreaming?: (item: TimelineItem) => boolean,
): TimelineItem | undefined {
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const candidate = rows[i]!;
    if (isCoEditableFlowRow(candidate, isStreaming)) return candidate;
  }
  return undefined;
}

/**
 * Returns true when a ProseMirror block's selection already spans the entire
 * editable text range (used by escalating `Mod-a`: first press selects the
 * active block, second press escalates to Flow-wide selection).
 */
export function isFullBlockSelected(state: EditorState): boolean {
  const start = Selection.atStart(state.doc).from;
  const end = Selection.atEnd(state.doc).to;
  if (end <= start) return true;
  return state.selection.from <= start && state.selection.to >= end;
}

/**
 * Serializes a sequence of Flow prose blocks into clean clipboard Markdown
 * separated by blank lines (stripping empty/recalled blocks).
 */
export function serializeFlowBlocksForCopy(
  blocks: readonly { readonly body: string; readonly recalledAt?: string | null }[],
): string {
  const parts: string[] = [];
  for (const block of blocks) {
    if (block.recalledAt) continue;
    const trimmed = block.body.trim();
    if (trimmed) parts.push(trimmed);
  }
  return parts.join("\n\n");
}
