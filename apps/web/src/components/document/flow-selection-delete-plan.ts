import {
  flowBlockSelectionSpliceBounds,
  flowCrossBlockDeletePlan,
} from "@xmatrix/core-mbt";

export interface SelectedFlowBlockSlice {
  readonly blockId: string;
  readonly body: string;
  readonly editable: boolean;
  readonly hasAttachments: boolean;
  /** True when the selection covers this block's attachments (either all inline or explicitly dragged across unplaced media). */
  readonly deleteAttachments?: boolean;
  readonly startOffset: number;
  readonly endOffset: number;
}

export interface FlowSelectionEditOp {
  readonly kind: "edit";
  readonly blockId: string;
  readonly baseBody: string;
  readonly nextBody: string;
}

export interface FlowSelectionRecallOp {
  readonly kind: "recall";
  readonly blockId: string;
}

export type FlowSelectionMutationOp = FlowSelectionEditOp | FlowSelectionRecallOp;

export interface FlowSelectionDeletePlan {
  readonly ops: readonly FlowSelectionMutationOp[];
  readonly cutMarkdown: string;
  readonly focusBlockId: string | null;
  readonly focusCaretOffset: number;
  readonly focusBodyOverride?: string;
  /** These unselected words move to the first edit. Preserve their source until that edit lands. */
  readonly movedSuffixFrom?: string;
}

/**
 * Pure cross-block & single-block Flow selection deletion/cut/replace planner
 * backed by Z3-proved `@xmatrix/core-mbt` bounds and merge invariants:
 * - Single block: splices `[start, end)` -> replacement (recalls if emptied without attachments).
 * - Contiguous editable blocks: deletes head/middle/tail, recalls absorbed blocks, and merges
 *   surviving prefix + replacement + suffix into the first block with caret at the seam.
 * - Barrier-separated selection (non-editable card/event/streaming block in between): edits or
 *   recalls ONLY the editable blocks and NEVER merges across or mutates the barrier.
 */
export function planFlowSelectionDelete(
  rawSlices: readonly SelectedFlowBlockSlice[],
  replacement = "",
): FlowSelectionDeletePlan | null {
  if (rawSlices.length === 0) return null;

  const clamped = rawSlices.map((slice) => {
    const startOffset = Math.max(0, Math.min(slice.startOffset, slice.body.length));
    const endOffset = Math.max(startOffset, Math.min(slice.endOffset, slice.body.length));
    return { ...slice, startOffset, endOffset };
  });

  const preservesAttachments = (slice: SelectedFlowBlockSlice): boolean =>
    slice.hasAttachments && !slice.deleteAttachments;
  const isTouched = (slice: SelectedFlowBlockSlice): boolean =>
    slice.startOffset < slice.endOffset || Boolean(slice.hasAttachments && slice.deleteAttachments);

  // Trim untouched boundary slices (e.g., browser Range ending at offset 0 of the next block).
  let firstIdx = 0;
  while (firstIdx < clamped.length && !isTouched(clamped[firstIdx]!)) {
    firstIdx += 1;
  }
  let lastIdx = clamped.length - 1;
  while (lastIdx >= firstIdx && !isTouched(clamped[lastIdx]!)) {
    lastIdx -= 1;
  }
  if (firstIdx > lastIdx) return null;

  const effective = clamped.slice(firstIdx, lastIdx + 1);
  if (!effective.some((slice) => slice.editable)) return null;

  if (effective.length === 1) {
    const only = effective[0]!;
    if (!only.editable) return null;
    if (only.body.length === 0 && only.hasAttachments && only.deleteAttachments) {
      if (replacement.length > 0) return null;
      return {
        ops: [{ kind: "recall", blockId: only.blockId }],
        cutMarkdown: "",
        focusBlockId: null,
        focusCaretOffset: 0,
      };
    }
    const bounds = flowBlockSelectionSpliceBounds({
      bodyLen: only.body.length,
      rawStart: only.startOffset,
      rawEnd: only.endOffset,
      replacementLen: replacement.length,
    });
    if (!bounds.valid) return null;
    const cutMarkdown = only.body.slice(bounds.start, bounds.end);
    const nextBody = only.body.slice(0, bounds.start) + replacement + only.body.slice(bounds.end);
    if (nextBody.trim().length === 0 && !preservesAttachments(only)) {
      return {
        ops: [{ kind: "recall", blockId: only.blockId }],
        cutMarkdown,
        focusBlockId: null,
        focusCaretOffset: 0,
      };
    }
    return {
      ops: [{ kind: "edit", blockId: only.blockId, baseBody: only.body, nextBody }],
      cutMarkdown,
      focusBlockId: only.blockId,
      focusCaretOffset: bounds.caretOffset,
      focusBodyOverride: nextBody,
    };
  }

  // Trim outer non-editable blocks so endpoints are editable blocks.
  let firstEditableIdx = 0;
  while (firstEditableIdx < effective.length && !effective[firstEditableIdx]!.editable) {
    firstEditableIdx += 1;
  }
  let lastEditableIdx = effective.length - 1;
  while (lastEditableIdx >= firstEditableIdx && !effective[lastEditableIdx]!.editable) {
    lastEditableIdx -= 1;
  }
  if (firstEditableIdx > lastEditableIdx) return null;
  if (firstEditableIdx === lastEditableIdx) {
    return planFlowSelectionDelete([effective[firstEditableIdx]!], replacement);
  }

  const span = effective.slice(firstEditableIdx, lastEditableIdx + 1);
  const first = span[0]!;
  const last = span[span.length - 1]!;
  const middle = span.slice(1, -1);
  const hasMiddleBarrier = middle.some((item) => !item.editable);
  const hasMiddleEditable = middle.some((item) => item.editable);

  const plan = flowCrossBlockDeletePlan({
    firstLen: first.body.length,
    rawFirstStart: first.startOffset,
    lastLen: last.body.length,
    rawLastEnd: last.endOffset,
    hasMiddleEditable,
    hasMiddleBarrier,
    replacementLen: replacement.length,
  });
  if (!plan.valid) {
    if (replacement.length > 0) return null;
    const ops: FlowSelectionMutationOp[] = [];
    for (const item of span) {
      if (!item.editable || !item.hasAttachments || !item.deleteAttachments) continue;
      ops.push({ kind: "recall", blockId: item.blockId });
    }
    return ops.length > 0
      ? { ops, cutMarkdown: "", focusBlockId: null, focusCaretOffset: 0 }
      : null;
  }

  const cutParts: string[] = [];
  const firstCut = first.body.slice(plan.firstStart);
  if (firstCut) cutParts.push(firstCut);
  for (const mid of middle) {
    if (mid.editable && mid.body.trim()) cutParts.push(mid.body);
  }
  const lastCut = last.body.slice(0, plan.lastEnd);
  if (lastCut) cutParts.push(lastCut);
  const cutMarkdown = cutParts.join("\n\n");

  const ops: FlowSelectionMutationOp[] = [];
  const prefix = first.body.slice(0, plan.firstStart);
  const suffix = last.body.slice(plan.lastEnd);

  if (!hasMiddleBarrier) {
    const mergedBody = prefix + replacement + suffix;
    if (mergedBody.trim().length === 0 && !preservesAttachments(first)) {
      ops.push({ kind: "recall", blockId: first.blockId });
      for (const mid of middle) {
        ops.push(preservesAttachments(mid)
          ? { kind: "edit", blockId: mid.blockId, baseBody: mid.body, nextBody: "" }
          : { kind: "recall", blockId: mid.blockId });
      }
      ops.push(preservesAttachments(last)
        ? { kind: "edit", blockId: last.blockId, baseBody: last.body, nextBody: "" }
        : { kind: "recall", blockId: last.blockId });
      return {
        ops,
        cutMarkdown,
        focusBlockId: null,
        focusCaretOffset: 0,
      };
    }

    // When `first` is an attachment block being completely deleted (empty prefix) while
    // `last` retains surviving text, recall `first` so its deleted media disappears
    // instead of keeping `first` alive to host `last`'s suffix.
    if (first.hasAttachments && first.deleteAttachments && prefix.trim().length === 0) {
      const nextLastBody = replacement + suffix;
      ops.push({ kind: "recall", blockId: first.blockId });
      for (const mid of middle) {
        ops.push(preservesAttachments(mid)
          ? { kind: "edit", blockId: mid.blockId, baseBody: mid.body, nextBody: "" }
          : { kind: "recall", blockId: mid.blockId });
      }
      ops.push({ kind: "edit", blockId: last.blockId, baseBody: last.body, nextBody: nextLastBody });
      return {
        ops,
        cutMarkdown,
        focusBlockId: last.blockId,
        focusCaretOffset: replacement.length,
        focusBodyOverride: nextLastBody,
      };
    }

    ops.push({ kind: "edit", blockId: first.blockId, baseBody: first.body, nextBody: mergedBody });
    for (const mid of middle) {
      ops.push(preservesAttachments(mid)
        ? { kind: "edit", blockId: mid.blockId, baseBody: mid.body, nextBody: "" }
        : { kind: "recall", blockId: mid.blockId });
    }
    ops.push(preservesAttachments(last)
      ? { kind: "edit", blockId: last.blockId, baseBody: last.body, nextBody: "" }
      : { kind: "recall", blockId: last.blockId });

    return {
      ops,
      cutMarkdown,
      focusBlockId: first.blockId,
      focusCaretOffset: plan.caretOffset,
      ...(suffix.trim() ? { movedSuffixFrom: last.blockId } : {}),
      focusBodyOverride: mergedBody,
    };
  }

  // Barrier present: never merge across non-editable blocks; mutate only editable slices.
  const firstNextBody = prefix + replacement;
  let focusBlockId: string | null = null;
  let focusCaretOffset = 0;
  let focusBodyOverride: string | undefined;

  if (firstNextBody.trim().length === 0 && !preservesAttachments(first)) {
    ops.push({ kind: "recall", blockId: first.blockId });
  } else {
    ops.push({ kind: "edit", blockId: first.blockId, baseBody: first.body, nextBody: firstNextBody });
    focusBlockId = first.blockId;
    focusCaretOffset = plan.caretOffset;
    focusBodyOverride = firstNextBody;
  }

  for (const mid of middle) {
    if (!mid.editable) continue;
    ops.push(preservesAttachments(mid)
      ? { kind: "edit", blockId: mid.blockId, baseBody: mid.body, nextBody: "" }
      : { kind: "recall", blockId: mid.blockId });
  }

  if (suffix.trim().length === 0 && !preservesAttachments(last)) {
    ops.push({ kind: "recall", blockId: last.blockId });
  } else {
    ops.push({ kind: "edit", blockId: last.blockId, baseBody: last.body, nextBody: suffix });
    if (!focusBlockId) {
      focusBlockId = last.blockId;
      focusCaretOffset = 0;
      focusBodyOverride = suffix;
    }
  }

  return {
    ops,
    cutMarkdown,
    focusBlockId,
    focusCaretOffset,
    ...(focusBodyOverride !== undefined ? { focusBodyOverride } : {}),
  };
}
