import { evalTraceAttachSlot } from "@xmatrix/core-mbt";
import {
  absorbConnectorStretchStartMbt,
  actorKeyMbt,
  classifyFoldableHistoryRowMbt,
  countFoldVisibleRowsMbt,
  explicitSubjectMbt,
  foldWindowBoundsMbt,
  projectFoldSliceMbt,
  shouldAbsorbSmallHeadMbt,
  visibleOwnedPrivateConnectorResultIdsMbt,
  type RawFoldClassifiedEntry,
  type RawFoldRowInput,
  type RawOwnedPrivateConnectorMsg,
} from "#mbt/page_diff_cards";
import {
  channelActivityOf,
  isDocumentBlockRecord,
} from "./channel-activity.js";
import { parseConnectorInvocation } from "./connector-command.js";
import { connectorReceiptFixesOf, parseConnectorReceipt } from "./connector-receipt.js";
import { githubPullRequestFactOf } from "./github-pull-request-fact.js";
import { githubWorkflowRunFactOf } from "./github-workflow-run-fact.js";

/** Maximum raw rows scanned in one backward `order=position` read when expanding past folded stretches. */
export const MAX_FOLD_EXPANDED_HISTORY_LIMIT = 100;

/** Maximum raw rows scanned per Channel in a batch tail warmup query when expanding past folded stretches. */
export const MAX_BATCH_FOLD_EXPANDED_HISTORY_LIMIT = 100;

export type FoldableHistoryRowKind =
  | "zero"
  | "work_trace"
  | "readonly_connector_trace"
  | "connector_call"
  | "pr_activity"
  | "block";

export interface FoldableHistoryMessageLike {
  readonly messageId?: string;
  readonly body?: string;
  readonly from?: {
    readonly kind?: string;
    readonly identityId?: string;
    readonly instanceId?: string | null;
  };
  readonly metadata?: Record<string, unknown>;
  readonly parentMessageId?: string | null;
  readonly afterMessageId?: string | null;
  readonly editedAt?: string | null;
  readonly recalledAt?: string | null;
  readonly replyToMessageId?: string | null;
  readonly replyTo?: { readonly messageId?: string } | null;
  readonly attachments?: readonly unknown[];
  readonly thread?: { readonly replyCount?: number } | null;
  readonly threadSummary?: { readonly replyCount?: number } | null;
  readonly commandResult?: { readonly connectorReceipts?: readonly { readonly fixes?: readonly unknown[] }[] } | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

/**
 * Returns the message IDs of non-recalled `app` messages in oldest-first `messages`
 * whose retained private connector result belongs to `ownerUserId` AND renders as a
 * visible top-level surface on Frame 0.
 */
export function visibleOwnedPrivateConnectorResultIds(
  messages: readonly FoldableHistoryMessageLike[],
  ownerUserId: string | null | undefined,
  maxIds = Number.POSITIVE_INFINITY,
): string[] {
  if (!ownerUserId || messages.length === 0 || maxIds <= 0) return [];
  const raw: RawOwnedPrivateConnectorMsg[] = messages.map((message) => {
    const body = typeof message.body === "string" ? message.body : "";
    const metadata = isRecord(message.metadata) ? message.metadata : undefined;
    const replyToRaw = message.replyToMessageId ?? message.replyTo?.messageId;
    return {
      message_id: typeof message.messageId === "string" ? message.messageId : "",
      sender_kind: message.from?.kind ?? "",
      recalled: Boolean(message.recalledAt),
      edited: Boolean(message.editedAt),
      has_connector_invocation: parseConnectorInvocation(body) !== undefined,
      private_result_owner: typeof metadata?.xmatrixPrivateConnectorResultOwner === "string"
        ? metadata.xmatrixPrivateConnectorResultOwner
        : "",
      reply_to_id: typeof replyToRaw === "string" ? replyToRaw : "",
      is_system_fact: metadata?.xmatrixProvenance === "system_fact",
      has_connector_receipt: parseConnectorReceipt(body) !== undefined,
      has_receipt_fixes: connectorReceiptFixesOf(metadata).length > 0,
    };
  });
  const hasMax = Number.isFinite(maxIds);
  return visibleOwnedPrivateConnectorResultIdsMbt(
    raw,
    ownerUserId,
    hasMax,
    hasMax ? Math.floor(maxIds) : 0,
  );
}

/**
 * Classifies one decoded Channel message into its Flow timeline folding role,
 * mirroring `apps/web/src/components/dashboard/conversation-activity-rows.ts`.
 */
export function classifyFoldableHistoryRow(message: FoldableHistoryMessageLike): FoldableHistoryRowKind {
  const metadata = isRecord(message.metadata) ? message.metadata : undefined;
  const isDoc = isDocumentBlockRecord({ messageId: message.messageId, body: message.body, metadata });
  if (!isDoc) return "zero";

  const body = typeof message.body === "string" ? message.body : "";
  const activity = channelActivityOf(metadata);
  const senderKind = message.from?.kind ?? "";
  const replyToId = message.replyToMessageId ?? message.replyTo?.messageId;
  const prFact = senderKind === "app" ? githubPullRequestFactOf(metadata) : undefined;
  const threadReplyCount = message.thread?.replyCount ?? message.threadSummary?.replyCount;
  const hasOwnedConnectorFixes = Boolean(
    message.commandResult?.connectorReceipts?.some((receipt) => Array.isArray(receipt.fixes) && receipt.fixes.length > 0),
  );
  const invocation = parseConnectorInvocation(body);

  const input: RawFoldRowInput = {
    is_document_block: true,
    recalled: Boolean(message.recalledAt),
    edited: Boolean(message.editedAt),
    sender_kind: senderKind,
    activity_kind: activity?.kind ?? "",
    is_system_fact: metadata?.xmatrixProvenance === "system_fact",
    has_reply_to: typeof replyToId === "string" && replyToId.length > 0,
    has_connector_receipt: parseConnectorReceipt(body) !== undefined,
    has_receipt_fixes: connectorReceiptFixesOf(metadata).length > 0,
    pr_fact_event: prFact?.event ?? "",
    has_workflow_run_fact: senderKind === "app" && githubWorkflowRunFactOf(metadata) !== undefined,
    has_attachments: Array.isArray(message.attachments) && message.attachments.length > 0,
    has_thread_replies: typeof threadReplyCount === "number" && threadReplyCount > 0,
    has_owned_connector_fixes: hasOwnedConnectorFixes,
    has_provenance: Boolean(metadata?.xmatrixProvenance),
    has_link_origin: Boolean(metadata?.xmatrixLinkOrigin),
    has_connector_invocation: invocation !== undefined,
    invocation_tail_blank: invocation !== undefined && body.slice(invocation.end).trim().length === 0,
    has_connector_result_visibility: metadata?.xmatrixConnectorResultVisibility !== undefined,
  };
  return classifyFoldableHistoryRowMbt(input) as FoldableHistoryRowKind;
}

export interface FoldAwareHistoryWindowOptions {
  /** Desired number of visible (post-fold) blocks in the returned tail slice. */
  readonly targetVisibleBlocks: number;
  /** Minimum raw messages to include when available (defaults to `targetVisibleBlocks`). */
  readonly minRawRows?: number;
  /** Hard upper bound on raw messages returned (defaults to `MAX_FOLD_EXPANDED_HISTORY_LIMIT`). */
  readonly maxRawRows?: number;
  /**
   * When true (caller confirmed no older rows exist beyond `orderedMessages[0]`)
   * and fold expansion already ran, absorb a small remaining head prefix so short
   * folded channels arrive complete (`hasMoreFromScan: false`) on Frame 0.
   */
  readonly absorbSmallHeadToStart?: boolean;
}

export interface FoldAwareHistoryWindowResult<T> {
  readonly messages: T[];
  /** True when `orderedMessages` contains strictly older rows before the returned slice. */
  readonly hasMoreFromScan: boolean;
  /** Post-fold visible block count of `messages` matching Web's rendered row count. */
  readonly visibleBlocks: number;
}

function countVisibleRowsInSlice(entries: readonly RawFoldClassifiedEntry[], startIndex: number): number {
  const proj = projectFoldSliceMbt(entries, startIndex);
  if (proj.pending_traces.length === 0) return proj.base_row_count;
  const unanchoredFlags = proj.pending_traces.map(
    (trace) =>
      evalTraceAttachSlot({
        hasExplicitSubject: trace.has_explicit_subject,
        hasNextSameActor: trace.has_next_same_actor,
        hasNextFact: trace.has_next_fact,
        hasPrevSameActor: trace.has_prev_same_actor,
        hasPrevFact: trace.has_prev_fact,
      }) === "unanchored",
  );
  return countFoldVisibleRowsMbt(proj.base_row_count, proj.pending_traces, unanchoredFlags);
}

/**
 * Selects the newest suffix of an oldest-first decoded `orderedMessages` scan
 * that reaches `targetVisibleBlocks` post-fold visible rows (and at least
 * `minRawRows` raw rows when available), capped at `maxRawRows`.
 */
export function selectFoldAwareHistoryWindow<T extends FoldableHistoryMessageLike>(
  orderedMessages: readonly T[],
  options: FoldAwareHistoryWindowOptions,
): FoldAwareHistoryWindowResult<T> {
  if (orderedMessages.length === 0) {
    return { messages: [], hasMoreFromScan: false, visibleBlocks: 0 };
  }

  const bounds = foldWindowBoundsMbt(
    orderedMessages.length,
    Math.floor(options.targetVisibleBlocks),
    options.minRawRows !== undefined,
    options.minRawRows !== undefined ? Math.floor(options.minRawRows) : 0,
    options.maxRawRows !== undefined,
    options.maxRawRows !== undefined ? Math.floor(options.maxRawRows) : MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  );

  const classified: RawFoldClassifiedEntry[] = orderedMessages.map((entry) => {
    const metadata = isRecord(entry.metadata) ? entry.metadata : undefined;
    const activity = isRecord(metadata?.xmatrixActivity) ? metadata.xmatrixActivity : undefined;
    const subject = explicitSubjectMbt(
      typeof activity?.subjectBlockId === "string" ? activity.subjectBlockId : "",
      typeof metadata?.subjectBlockId === "string" ? metadata.subjectBlockId : "",
      typeof entry.afterMessageId === "string" ? entry.afterMessageId : "",
      typeof entry.parentMessageId === "string" ? entry.parentMessageId : "",
    );
    const trimmedId = typeof entry.messageId === "string" ? entry.messageId.trim() : "";
    return {
      kind: classifyFoldableHistoryRow(entry),
      actor: actorKeyMbt(
        entry.from?.kind ?? "",
        entry.from?.identityId ?? "",
        entry.from?.instanceId ?? "",
      ),
      message_id: trimmedId || undefined,
      subject_id: subject.id,
      subject_hard: subject.hard,
    };
  });

  let startIndex = bounds.initial_start;
  let visibleBlocks = countVisibleRowsInSlice(classified, startIndex);

  while (startIndex > bounds.floor_index && visibleBlocks < bounds.target_visible_blocks) {
    startIndex -= 1;
    visibleBlocks = countVisibleRowsInSlice(classified, startIndex);
  }

  startIndex = absorbConnectorStretchStartMbt(classified, startIndex, bounds.floor_index);

  if (
    options.absorbSmallHeadToStart
    && startIndex > bounds.floor_index
    && bounds.floor_index === 0
    && startIndex < bounds.initial_start
    && startIndex <= bounds.target_visible_blocks
  ) {
    const fullVisible = countVisibleRowsInSlice(classified, 0);
    if (
      shouldAbsorbSmallHeadMbt(
        true,
        startIndex,
        bounds.floor_index,
        bounds.initial_start,
        bounds.target_visible_blocks,
        fullVisible,
      )
    ) {
      startIndex = 0;
    }
  }

  if (startIndex !== bounds.initial_start) {
    visibleBlocks = countVisibleRowsInSlice(classified, startIndex);
  }

  return {
    messages: orderedMessages.slice(startIndex),
    hasMoreFromScan: startIndex > 0,
    visibleBlocks,
  };
}
