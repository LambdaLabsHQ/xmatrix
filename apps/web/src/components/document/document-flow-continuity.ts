import { CHANNEL_DOCUMENT_SEPARATOR, type ChannelDocumentView } from "@xmatrix/protocol";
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
    if (block.body.trim()) parts.push(block.body);
  }
  return parts.join(CHANNEL_DOCUMENT_SEPARATOR);
}

/** Read one revision in document order. No history mutation, scrolling or
 * editor mounts are needed to include the beginning of a long document. */
export async function readWholeFlowForCopy(
  read: (before?: { beforePosition: string; beforeMessageId: string }) => Promise<ChannelDocumentView>,
  rows: readonly TimelineItem[],
  projected: ReadonlyMap<string, string>,
): Promise<string> {
  const loaded = new Map(rows.filter(r => r.messageId).map(row => [row.messageId!, row]));
  const missing = new Set(rows.filter(row => isCoEditableFlowRow(row) && row.body.trim()).map(row => row.messageId));
  const seen = new Set<string>();
  const cursors = new Set<string>();
  const pages: string[] = [];
  const head = await read();
  const mismatch = () => new Error("Could not copy one complete revision of the document.");
  let page = head;
  let bytes = 0;
  for (;;) {
    const { blocks, text, windowToken: token, beforePosition, beforeMessageId } = page;
    if (!blocks || !token || page.channelId !== head.channelId || page.contentRevision === undefined
      || page.contentRevision !== head.contentRevision || page.historyHeadSequence !== head.historyHeadSequence
      || token.contentRevision !== page.contentRevision || token.totalChars !== text.length || page.totalChars !== text.length
      || token.firstBlockId !== (blocks[0]?.blockId ?? null) || token.lastBlockId !== (blocks.at(-1)?.blockId ?? null)) {
      throw mismatch();
    }
    bytes += new TextEncoder().encode(text).byteLength;
    if (bytes > 4 * 1024 * 1024) throw mismatch();
    const parts: { body: string }[] = [];
    let offset = 0;
    for (const block of blocks) {
      if ((offset && text.slice(offset - CHANNEL_DOCUMENT_SEPARATOR.length, offset) !== CHANNEL_DOCUMENT_SEPARATOR)
          || block.start !== offset || !Number.isSafeInteger(block.end) || block.end < offset || block.end > text.length
          || seen.has(block.blockId)) throw mismatch();
      seen.add(block.blockId);
      const body = text.slice(block.start, block.end);
      offset = block.end + CHANNEL_DOCUMENT_SEPARATOR.length;
      const row = loaded.get(block.blockId);
      if (row && isCoEditableFlowRow(row)) {
        if (!block.editable || row.body !== body) throw mismatch();
        missing.delete(block.blockId);
        parts.push({ body: projected.get(row.id) ?? body });
      } else if (!row && block.editable && !parseGoalCommandStatement(body)) {
        parts.push({ body });
      }
    }
    if ((blocks.at(-1)?.end ?? 0) !== text.length) throw mismatch();
    const part = serializeFlowBlocksForCopy(parts);
    if (part) pages.push(part);
    if (!page.hasOlder) break;
    if (!beforePosition || !beforeMessageId || cursors.has(beforeMessageId)) throw mismatch();
    cursors.add(beforeMessageId);
    page = await read({ beforePosition, beforeMessageId });
  }
  if (missing.size || !pages.length) throw mismatch();
  return pages.reverse().join(CHANNEL_DOCUMENT_SEPARATOR);
}
