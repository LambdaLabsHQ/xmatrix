import {
  compareBlockOrderCore,
  effectiveBlockPosition as mbtEffectiveBlockPosition,
  findInsertPlacementTarget,
  resolveAppendPlacementJson,
  scanInsertPlacementBounds,
} from "#mbt/page_presence_contracts";
import {
  blockResolveOneLevelParent,
  blockResolveReplyIntentCode,
} from "@xmatrix/core-mbt";
import { messagePositionBetween } from "./message-position.js";

/**
 * Canonical block placement algebra shared by streaming, live inline editing,
 * pending outgoing rows, and committed PostgreSQL history (`order=position`).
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
  readonly loBlockId: string | undefined;
  readonly loIndex: number;
  readonly loPosition: string | undefined;
  readonly hiPosition: string | undefined;
  readonly insertIndex: number;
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
  const pos = typeof entry.position === "string" && entry.position.length > 0 ? entry.position : undefined;
  const hasSeq = typeof entry.sequence === "number" && Number.isFinite(entry.sequence) && entry.sequence >= 1;
  return mbtEffectiveBlockPosition(pos, hasSeq, hasSeq ? entry.sequence! : 0);
}

/**
 * Canonical total-order comparator for document blocks.
 * Matches PostgreSQL `(effective_position COLLATE "C", message_id COLLATE "C")`.
 */
export function compareBlockOrder(a: BlockOrderNode, b: BlockOrderNode): number {
  const posA = effectiveBlockPosition(a);
  const posB = effectiveBlockPosition(b);
  const msA = a.sentAt ? Date.parse(a.sentAt) : Number.NaN;
  const msB = b.sentAt ? Date.parse(b.sentAt) : Number.NaN;
  const hasMsA = Number.isFinite(msA);
  const hasMsB = Number.isFinite(msB);
  return compareBlockOrderCore(
    posA,
    posB,
    a.messageId || a.id || "",
    b.messageId || b.id || "",
    Boolean(a.writing),
    Boolean(b.writing),
    hasMsA,
    hasMsA ? msA : 0,
    hasMsB,
    hasMsB ? msB : 0,
  );
}

/**
 * Resolves the exact insertion slot for `intent` in `orderedBlocks` (which must
 * be sorted by `compareBlockOrder`).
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
  const orderedJson = JSON.stringify(orderedBlocks);
  const excluded = options?.excludeMessageIds ? [...options.excludeMessageIds] : [];

  if (intent.kind === "append") {
    const raw = JSON.parse(resolveAppendPlacementJson(orderedJson, excluded)) as {
      loBlockId?: string;
      loIndex: number;
      loPosition?: string;
      insertIndex: number;
    };
    return {
      kind: "append",
      resolvedParentId: undefined,
      loBlockId: raw.loBlockId,
      loIndex: raw.loIndex,
      loPosition: raw.loPosition,
      hiPosition: undefined,
      insertIndex: raw.insertIndex,
      syntheticPosition: undefined,
      saturated: false,
    };
  }

  const target = findInsertPlacementTarget(orderedJson, intent.targetId, excluded);
  if (!target.found) return undefined;

  const targetParent = target.has_target_parent ? target.target_parent : undefined;
  const targetPos = target.has_target_pos ? target.target_pos : undefined;

  const parentPlan = blockResolveOneLevelParent(intent.mode === "under", target.has_target_parent);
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

  const bounds = scanInsertPlacementBounds(
    orderedJson,
    target.target_index,
    targetPos,
    subtreeParentId,
    excluded,
    options?.loPositionOverride,
  );

  let syntheticPosition: string | undefined;
  let saturated = false;
  if (bounds.needs_between && bounds.lo_position !== undefined && bounds.hi_position !== undefined) {
    const between = messagePositionBetween(bounds.lo_position, bounds.hi_position);
    syntheticPosition = between.position;
    saturated = between.saturated;
  }

  return {
    kind: "insert",
    resolvedParentId,
    loBlockId: bounds.lo_block_id,
    loIndex: bounds.lo_index,
    loPosition: bounds.lo_position,
    hiPosition: bounds.hi_position,
    insertIndex: bounds.insert_index,
    syntheticPosition,
    saturated,
  };
}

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
