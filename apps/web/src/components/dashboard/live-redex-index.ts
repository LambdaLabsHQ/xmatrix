import { crossSpaceReadMetadata } from "./cross-space-read-card";
import { nornRequestMetadata } from "./norn-request-metadata";
import { questionnaireMetadata } from "./questionnaire-card";
import { parseReductionRequestBlock } from "./reduction-request";
import type { TimelineItem } from "./workspace-shell-message-model";

export type OpenRedexKind =
  | "norn_request"
  | "reduction_request"
  | "cross_space_read"
  | "questionnaire";

export interface OpenRedexEntry {
  readonly blockId: string;
  readonly rowIndex: number;
  readonly kind: OpenRedexKind;
  readonly label: string;
}

export interface CollectOpenRedexesOptions {
  /** Signed-in viewer's user ID; filters Norn cards to those actionable by this viewer. */
  readonly viewerUserId?: string;
  /** Live pending cross-space read grant IDs confirmed by Hub for this viewer. */
  readonly pendingCrossSpaceGrantIds?: ReadonlySet<string>;
  /** Reader display locale for fallback labels (`"en"` by default). */
  readonly locale?: "en" | "zh";
}

export function formatOpenRedexPillLabel(count: number, locale: "en" | "zh" = "en"): string {
  return locale === "zh" ? `${count} 项待处理` : `${count} need you`;
}

/**
 * Pure functional Redex index over a rendered live document: collects ONLY
 * currently open, viewer-actionable items with deterministic settlement signals
 * (open embedded comments, unsettled human-held Norn decision cards for this
 * viewer, unanswered questionnaires, and Hub-confirmed pending cross-space read
 * grants).
 *
 * Intentionally excluded so "待处理" never points to items the user cannot act
 * on or clear:
 * - GitHub PR / CI / workflow fact blocks (`githubSlip`, `pr_lifecycle`):
 *   self-updating external facts, not human-actionable tasks (e.g. a running
 *   release train or historical failed workflow).
 * - Agent-held or other-person-held Norn cards.
 * - Static cards / runtime notices whose recovery state lives in per-card live
 *   queries rather than row metadata (settings, secret, support handoff,
 *   offline/signed-out/turn-failure/quota notices).
 */
export function collectOpenRedexes(
  rows: readonly TimelineItem[],
  options?: CollectOpenRedexesOptions,
): OpenRedexEntry[] {
  const viewerUserId = options?.viewerUserId?.trim() || undefined;
  const pendingCrossSpaceGrantIds = options?.pendingCrossSpaceGrantIds;
  const zh = options?.locale === "zh";
  const redexes: OpenRedexEntry[] = [];
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex]!;
    if (row.recalledAt) continue;
    const blockId = row.messageId ?? row.id;
    const hubMetadata = row.provenance === "system_fact" ? row.metadata : undefined;

    // 1. Embedded Reduction Requests (` ```comment ` blocks with status === "open")
    const reduction = parseReductionRequestBlock(row.body);
    if (reduction && reduction.status === "open") {
      redexes.push({ blockId, rowIndex, kind: "reduction_request", label: zh ? "批注" : "Comment" });
      continue;
    }

    // 2. Norn Request cards (open human-held cards actionable by this viewer)
    const norn = nornRequestMetadata(
      hubMetadata
      ?? (row.senderKind === "system" ? row.metadata : undefined)
      ?? (row.metadata?.kind === "xmatrix.questionnaire.v1" ? row.metadata : undefined),
    );
    if (norn) {
      const settled = Boolean(row.commandNotices?.[0]?.nornResolution || row.commandNotices?.[0]?.body);
      const actionableByViewer =
        norn.holderKind === "person"
        && (!viewerUserId || !norn.holderUserId || norn.holderUserId === viewerUserId);
      if (!settled && actionableByViewer) {
        redexes.push({ blockId, rowIndex, kind: "norn_request", label: norn.header || (zh ? "待定决策" : "Pending decision") });
      }
      continue;
    }

    // 3. Questionnaire cards (`questionnaireState` is set once settled as answered or withdrawn)
    if (questionnaireMetadata(row.metadata)) {
      if (!row.questionnaireState) {
        redexes.push({ blockId, rowIndex, kind: "questionnaire", label: zh ? "待答问卷" : "Open questionnaire" });
      }
      continue;
    }

    // 4. Cross-space read approval cards confirmed still pending on Hub for this viewer
    const crossSpace = crossSpaceReadMetadata(hubMetadata);
    if (crossSpace && pendingCrossSpaceGrantIds?.has(crossSpace.grantId)) {
      redexes.push({ blockId, rowIndex, kind: "cross_space_read", label: zh ? "跨空间授权" : "Cross-space access" });
    }
  }
  return redexes;
}

export type DocumentOpeningAnchor =
  | { readonly index: "LAST"; readonly align: "end"; readonly useTailOpening: true }
  | { readonly index: number; readonly align: "center"; readonly useTailOpening: false; readonly edit?: { readonly body: string; readonly start?: number } };

/**
 * Pure declarative document opening anchor: replaces blind chat-room bottom-snapping
 * with attention-driven placement:
 *   0. Explicit jump target row (e.g. Flow row line-2 preview change, deep link, search jump)
 *      -> paint directly around that row on frame 1 so the document never flashes the tail first.
 *   1. Open Redex (first viewer-actionable pending card / open comment) above the tail -> focus it directly.
 *   2. Active working Agent cursor on an earlier block -> focus that active block.
 *   3. Otherwise (settled document or active tail item) -> open at the latest document frontier (`LAST`).
 */
/**
 * True when a sidebar line-2 preview target has been superseded by a newer
 * appended tail row (strictly lower sequence and no newer edit timestamp).
 * Mid-document inserts and mid-document edits keep newer sequence or activity
 * time than the tail and therefore remain valid preview targets.
 */
export function isSupersededPreviewTarget(
  targetRow: Pick<TimelineItem, "sequence" | "sentAt" | "editedAt"> | undefined,
  tailRow: Pick<TimelineItem, "sequence" | "sentAt" | "editedAt"> | undefined,
): boolean {
  const targetSeq = targetRow?.sequence;
  const tailSeq = tailRow?.sequence;
  if (typeof targetSeq !== "number" || typeof tailSeq !== "number" || targetSeq >= tailSeq) {
    return false;
  }
  const targetActivityMs = Date.parse(targetRow?.editedAt || targetRow?.sentAt || "");
  const tailActivityMs = Date.parse(tailRow?.editedAt || tailRow?.sentAt || "");
  return !Number.isFinite(targetActivityMs) || !Number.isFinite(tailActivityMs) || targetActivityMs <= tailActivityMs;
}

export function resolveDocumentOpeningAnchor(params: {
  readonly rows: readonly TimelineItem[];
  readonly openRedexes: readonly OpenRedexEntry[];
  readonly activeCursorBlockIds?: ReadonlySet<string>;
  readonly targetRowIndex?: number | null;
  readonly targetSource?: "explicit" | "preview";
  readonly edit?: { readonly body: string; readonly start?: number };
}): DocumentOpeningAnchor {
  const { rows, openRedexes, activeCursorBlockIds, targetRowIndex, targetSource = "explicit" } = params;
  if (rows.length === 0) {
    return { index: "LAST", align: "end", useTailOpening: true };
  }
  const lastIndex = rows.length - 1;
  const hasValidTarget =
    typeof targetRowIndex === "number"
    && Number.isInteger(targetRowIndex)
    && targetRowIndex >= 0
    && targetRowIndex <= lastIndex;

  // Even the final block can be taller than the viewport. Align its
  // changed passage rather than the bottom edge of the entire document.
  if (hasValidTarget && params.edit) {
    return { index: targetRowIndex, align: "center", useTailOpening: false, edit: params.edit };
  }

  // 0. Explicit jump target (or mid-document Flow row preview target) paints directly at that row on frame 1.
  // A sidebar preview target whose row has been superseded by newer appended tail rows is a stale tail
  // preview (not a mid-document change) and must open at the live tail instead of stranding the reader above it.
  if (hasValidTarget && (targetRowIndex < lastIndex || targetSource !== "preview")) {
    if (targetRowIndex >= lastIndex) {
      return { index: "LAST", align: "end", useTailOpening: true };
    }
    if (targetSource === "preview" && isSupersededPreviewTarget(rows[targetRowIndex], rows[lastIndex])) {
      return { index: "LAST", align: "end", useTailOpening: true };
    }
    return { index: targetRowIndex, align: "center", useTailOpening: false };
  }

  // 1. Focus first open Redex (unless it is already the tail block, which gets instant tail paint).
  const firstRedex = openRedexes[0];
  if (firstRedex) {
    if (firstRedex.rowIndex >= lastIndex) {
      return { index: "LAST", align: "end", useTailOpening: true };
    }
    return { index: firstRedex.rowIndex, align: "center", useTailOpening: false };
  }

  // 2. Tail preview target beats stray earlier working cursors so line 2's tail message stays in view.
  if (hasValidTarget && targetRowIndex >= lastIndex) {
    return { index: "LAST", align: "end", useTailOpening: true };
  }

  // 2. Focus an active working cursor on a non-tail block.
  if (activeCursorBlockIds && activeCursorBlockIds.size > 0) {
    const activeIndex = rows.findIndex((row) => {
      const key = row.messageId ?? row.id;
      return activeCursorBlockIds.has(key) || activeCursorBlockIds.has(row.id);
    });
    if (activeIndex >= 0 && activeIndex < lastIndex) {
      return { index: activeIndex, align: "center", useTailOpening: false };
    }
    if (activeIndex === lastIndex) {
      return { index: "LAST", align: "end", useTailOpening: true };
    }
  }

  // 3. Settled document with no non-tail redex or active cursor opens at the latest frontier.
  return { index: "LAST", align: "end", useTailOpening: true };
}
