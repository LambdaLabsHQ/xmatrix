import {
  blockResolveOneLevelParent,
  blockResolveReplyIntentCode,
} from "@xmatrix/core-mbt";
import {
  compareBytewise,
  compareMessagePosition,
  defaultMessagePosition,
  messagePositionBetween,
} from "./message-position.js";

/**
 * Canonical block placement algebra shared by streaming, live inline editing,
 * pending outgoing rows, and committed PostgreSQL history (`order=position`).
 *
 * Design invariants (formally proved in `packages/core-mbt/mbt/block_placement.mbt`
 * via Z3 `moon prove`, with integration model tests in `block-placement-model-check.test.mjs`):
 *
 * 1. Single ordering truth: document order is `(effectiveBlockPosition, messageId)`
 *    using bytewise `COLLATE "C"` comparison. In-place edits never mutate
 *    `position`, `parentMessageId`, or `sentAt`.
 * 2. Stream-to-commit rank invariance: streaming replies, live inline insert
 *    editors, remote insert drafts, pending outgoing messages, and PostgreSQL
 *    `resolveBlockPlacement` all compute placement from the same `BlockPlacementIntent`
 *    and the same 1-level subtree rule.
 * 3. Attention != placement: working-cursor `blockId` / `anchorMessageId` only
 *    describes where an actor is attending; it never fabricates a block position.
 */

export type BlockInsertMode = "after" | "under";

export type BlockEditStreamMode = "replace" | "append";

export type BlockPlacementIntent =
  | { readonly kind: "edit"; readonly blockId: string; readonly editMode?: BlockEditStreamMode }
  | { readonly kind: "insert"; readonly mode: BlockInsertMode; readonly targetId: string }
  | { readonly kind: "append" };

export interface BlockOrderNode {
  readonly messageId?: string;
  readonly id?: string;
  readonly position?: string | null;
  readonly sequence?: number;
  readonly parentMessageId?: string | null;
  readonly sentAt?: string;
  readonly writing?: boolean;
}

export interface ResolvedInMemoryPlacement {
  readonly kind: "insert" | "append";
  readonly resolvedParentId: string | undefined;
  /** The document-order block immediately preceding the insertion point, if any. */
  readonly loBlockId: string | undefined;
  readonly loIndex: number;
  readonly loPosition: string | undefined;
  readonly hiPosition: string | undefined;
  /** Exact array insertion index (`loIndex + 1`) inside `orderedBlocks`. */
  readonly insertIndex: number;
  /**
   * Synthetic Base-62 position key for mid-channel insertions (`hiPosition !== undefined`).
   * `undefined` for tail insertions, matching PostgreSQL leaving `position = NULL` when
   * `anchor.hi IS NULL` so `COALESCE(position, lpad(seq, 19, '0'))` stays canonical.
   */
  readonly syntheticPosition: string | undefined;
  readonly saturated: boolean;
}

/**
 * Effective Base-62 sort key matching SQL:
 * `COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C"`.
 */
export function effectiveBlockPosition(entry: {
  readonly position?: string | null;
  readonly sequence?: number;
}): string | undefined {
  if (typeof entry.position === "string" && entry.position.length > 0) {
    return entry.position;
  }
  if (typeof entry.sequence === "number" && Number.isFinite(entry.sequence) && entry.sequence >= 1) {
    return defaultMessagePosition(entry.sequence);
  }
  return undefined;
}

function nodeKeyId(node: Pick<BlockOrderNode, "messageId" | "id">): string {
  return node.messageId || node.id || "";
}

/**
 * Canonical total-order comparator for document blocks.
 * Matches PostgreSQL `(effective_position COLLATE "C", message_id COLLATE "C")`.
 * Unpositioned live tail rows sort strictly after positioned blocks.
 */
export function compareBlockOrder(a: BlockOrderNode, b: BlockOrderNode): number {
  const posA = effectiveBlockPosition(a);
  const posB = effectiveBlockPosition(b);
  if (posA !== undefined && posB !== undefined) {
    return compareMessagePosition(
      { position: posA, messageId: nodeKeyId(a) },
      { position: posB, messageId: nodeKeyId(b) },
    );
  }
  const tailLiveA = Boolean(a.writing) && posA === undefined;
  const tailLiveB = Boolean(b.writing) && posB === undefined;
  if (tailLiveA !== tailLiveB) return tailLiveA ? 1 : -1;
  const msA = a.sentAt ? Date.parse(a.sentAt) : Number.NaN;
  const msB = b.sentAt ? Date.parse(b.sentAt) : Number.NaN;
  if (Number.isFinite(msA) && Number.isFinite(msB) && msA !== msB) {
    return msA - msB;
  }
  return compareBytewise(nodeKeyId(a), nodeKeyId(b));
}

/**
 * Resolves the exact insertion slot for `intent` in `orderedBlocks` (which must
 * be sorted by `compareBlockOrder`).
 *
 * Mirrors `packages/db/src/message-move.ts#resolveBlockPlacement` +
 * `allocateBlockPosition` verbatim:
 * - `mode === "under"`: `resolvedParentId = target.parent ?? target.id`; appends
 *   after `target` and all existing children of `resolvedParentId`.
 * - `mode === "after"` on a top-level block (`target.parent == null`):
 *   `resolvedParentId = undefined`; appends after `target` and its entire 1-level
 *   subtree so children remain contiguous beneath their parent.
 * - `mode === "after"` on a child block (`target.parent != null`):
 *   `resolvedParentId = target.parent`; inserts immediately after `target` as its
 *   next sibling child.
 * - Returns `undefined` when an `"insert"` target is not present in `orderedBlocks`
 *   (or when `intent.kind === "edit"`), so callers can handle fallback explicitly.
 */
export function resolveBlockPlacementInMemory(
  orderedBlocks: readonly BlockOrderNode[],
  intent: BlockPlacementIntent,
  options?: {
    readonly excludeMessageIds?: ReadonlySet<string>;
    readonly loPositionOverride?: string;
  },
): ResolvedInMemoryPlacement | undefined {
  if (intent.kind === "edit") return undefined;
  const excluded = options?.excludeMessageIds;

  if (intent.kind === "append") {
    let loIndex = -1;
    for (let i = orderedBlocks.length - 1; i >= 0; i -= 1) {
      const id = nodeKeyId(orderedBlocks[i]!);
      if (excluded?.has(id)) continue;
      loIndex = i;
      break;
    }
    const loBlock = loIndex >= 0 ? orderedBlocks[loIndex] : undefined;
    return {
      kind: "append",
      resolvedParentId: undefined,
      loBlockId: loBlock?.messageId,
      loIndex,
      loPosition: loBlock ? effectiveBlockPosition(loBlock) : undefined,
      hiPosition: undefined,
      insertIndex: orderedBlocks.length,
      syntheticPosition: undefined,
      saturated: false,
    };
  }

  const targetIndex = orderedBlocks.findIndex(
    (block) => block.messageId === intent.targetId && !excluded?.has(nodeKeyId(block)),
  );
  if (targetIndex < 0) return undefined;

  const target = orderedBlocks[targetIndex]!;
  const targetParent = target.parentMessageId ?? undefined;
  const targetPos = effectiveBlockPosition(target);

  const parentPlan = blockResolveOneLevelParent(intent.mode === "under", targetParent !== undefined);
  const resolvedParentId =
    parentPlan.resolvedParentKind === "target_parent"
      ? targetParent
      : parentPlan.resolvedParentKind === "target_self"
        ? intent.targetId
        : undefined;
  const subtreeParentId =
    parentPlan.subtreeParentKind === "target_parent"
      ? targetParent
      : parentPlan.subtreeParentKind === "target_self"
        ? intent.targetId
        : undefined;

  let loIndex = targetIndex;
  let loPos = targetPos;

  if (subtreeParentId !== undefined) {
    for (let i = 0; i < orderedBlocks.length; i += 1) {
      const candidate = orderedBlocks[i]!;
      const cid = nodeKeyId(candidate);
      if (excluded?.has(cid)) continue;
      if (candidate.parentMessageId !== subtreeParentId) continue;
      const candidatePos = effectiveBlockPosition(candidate);
      if (targetPos !== undefined && candidatePos !== undefined) {
        if (compareBytewise(candidatePos, targetPos) > 0 &&
            (loPos === undefined || compareBytewise(candidatePos, loPos) >= 0)) {
          loPos = candidatePos;
          loIndex = i;
        }
      } else if (i > loIndex) {
        loIndex = i;
        loPos = candidatePos;
      }
    }
  }

  const effectiveLoPos = options?.loPositionOverride ?? loPos;

  let hiIndex: number | undefined;
  let hiPos: string | undefined;
  for (let i = loIndex + 1; i < orderedBlocks.length; i += 1) {
    const candidate = orderedBlocks[i]!;
    if (excluded?.has(nodeKeyId(candidate))) continue;
    const candidatePos = effectiveBlockPosition(candidate);
    if (effectiveLoPos !== undefined && candidatePos !== undefined) {
      if (compareBytewise(candidatePos, effectiveLoPos) > 0) {
        hiIndex = i;
        hiPos = candidatePos;
        break;
      }
    } else if (effectiveLoPos === undefined) {
      hiIndex = i;
      hiPos = candidatePos;
      break;
    }
  }

  let syntheticPosition: string | undefined;
  let saturated = false;
  if (hiPos !== undefined && effectiveLoPos !== undefined) {
    if (compareBytewise(effectiveLoPos, hiPos) < 0) {
      const between = messagePositionBetween(effectiveLoPos, hiPos);
      syntheticPosition = between.position;
      saturated = between.saturated;
    } else {
      syntheticPosition = effectiveLoPos;
      saturated = true;
    }
  } else if (hiIndex !== undefined && effectiveLoPos !== undefined && hiPos === undefined) {
    syntheticPosition = effectiveLoPos;
    saturated = true;
  }

  const loBlock = orderedBlocks[loIndex];
  return {
    kind: "insert",
    resolvedParentId,
    loBlockId: loBlock?.messageId,
    loIndex,
    loPosition: effectiveLoPos,
    hiPosition: hiPos,
    insertIndex: loIndex + 1,
    syntheticPosition,
    saturated,
  };
}

/**
 * Resolves the exact committed block id directly beneath which an inline insert
 * editor (`LiveBlockEditor mode="insert"`) or remote insert draft
 * (`RemoteLiveInsertBlock`) must render so its live visual position matches the
 * committed PostgreSQL placement with zero jump.
 *
 * Returns `undefined` when the insert lands at the document tail (or target absent).
 */
export function resolveVisualInsertAnchorId(
  orderedBlocks: readonly BlockOrderNode[],
  anchor: { readonly afterBlockId?: string; readonly underBlockId?: string },
): string | undefined {
  const intent: BlockPlacementIntent = anchor.underBlockId
    ? { kind: "insert", mode: "under", targetId: anchor.underBlockId }
    : anchor.afterBlockId
      ? { kind: "insert", mode: "after", targetId: anchor.afterBlockId }
      : { kind: "append" };
  if (intent.kind === "append") return undefined;
  const resolved = resolveBlockPlacementInMemory(orderedBlocks, intent);
  return resolved?.loBlockId;
}

/**
 * Builds the canonical `BlockPlacementIntent` for an Agent reply given explicit
 * marker attributes and an optional turn-scoped default placement (for mid-channel
 * edits or mid-channel inserted blocks). Both streaming frames and committed HTTP
 * writes consume this single decision so streaming and commit never diverge.
 */
export function resolveReplyPlacementIntent(input: {
  readonly editMessageId?: string;
  readonly coalescedTargetId?: string;
  readonly afterMessageId?: string;
  readonly underMessageId?: string;
  readonly defaultUnderMessageId?: string;
}): BlockPlacementIntent {
  const choice = blockResolveReplyIntentCode({
    hasEdit: Boolean(input.editMessageId),
    hasCoalesced: Boolean(input.coalescedTargetId),
    hasUnder: Boolean(input.underMessageId),
    hasAfter: Boolean(input.afterMessageId),
    hasDefaultUnder: Boolean(input.defaultUnderMessageId),
  });
  if (choice === "edit_replace") return { kind: "edit", blockId: input.editMessageId!, editMode: "replace" };
  if (choice === "edit_append") return { kind: "edit", blockId: input.coalescedTargetId!, editMode: "append" };
  if (choice === "insert_under") return { kind: "insert", mode: "under", targetId: input.underMessageId! };
  if (choice === "insert_after") return { kind: "insert", mode: "after", targetId: input.afterMessageId! };
  if (choice === "insert_default_under") return { kind: "insert", mode: "under", targetId: input.defaultUnderMessageId! };
  return { kind: "append" };
}
