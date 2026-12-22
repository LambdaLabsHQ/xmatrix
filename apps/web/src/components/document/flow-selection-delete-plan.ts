import {
  fsdBuildMultiPlanJson,
  fsdBuildSinglePlanJson,
  fsdPrepareSelectionJson,
} from "#mbt/voice_workspace_models";
import {
  flowBlockSelectionSpliceBounds,
  flowCrossBlockDeletePlan,
} from "@xmatrix/core-mbt";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "@xmatrix/protocol";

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

type PreparedSelection =
  | { readonly kind: "none" }
  | { readonly kind: "direct"; readonly plan: FlowSelectionDeletePlan }
  | {
      readonly kind: "single";
      readonly only: SelectedFlowBlockSlice;
      readonly bodyLen: number;
      readonly rawStart: number;
      readonly rawEnd: number;
    }
  | {
      readonly kind: "multi";
      readonly span: readonly SelectedFlowBlockSlice[];
      readonly firstLen: number;
      readonly rawFirstStart: number;
      readonly lastLen: number;
      readonly rawLastEnd: number;
      readonly hasMiddleEditable: boolean;
      readonly hasMiddleBarrier: boolean;
    };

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
  const prepared = unshieldLoneSurrogatesInValue(
    JSON.parse(fsdPrepareSelectionJson(encodeMbtSentinelJson(rawSlices), replacement.length)),
  ) as PreparedSelection;

  if (prepared.kind === "none") return null;
  if (prepared.kind === "direct") return prepared.plan;

  if (prepared.kind === "single") {
    const bounds = flowBlockSelectionSpliceBounds({
      bodyLen: prepared.bodyLen,
      rawStart: prepared.rawStart,
      rawEnd: prepared.rawEnd,
      replacementLen: replacement.length,
    });
    return unshieldLoneSurrogatesInValue(
      JSON.parse(
        fsdBuildSinglePlanJson(
          encodeMbtSentinelJson(prepared.only),
          bounds.valid,
          bounds.start,
          bounds.end,
          bounds.caretOffset,
          replacement,
        ),
      ),
    ) as FlowSelectionDeletePlan | null;
  }

  const plan = flowCrossBlockDeletePlan({
    firstLen: prepared.firstLen,
    rawFirstStart: prepared.rawFirstStart,
    lastLen: prepared.lastLen,
    rawLastEnd: prepared.rawLastEnd,
    hasMiddleEditable: prepared.hasMiddleEditable,
    hasMiddleBarrier: prepared.hasMiddleBarrier,
    replacementLen: replacement.length,
  });
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      fsdBuildMultiPlanJson(
        encodeMbtSentinelJson(prepared.span),
        prepared.hasMiddleBarrier,
        plan.valid,
        plan.firstStart,
        plan.lastEnd,
        plan.caretOffset,
        replacement,
      ),
    ),
  ) as FlowSelectionDeletePlan | null;
}
