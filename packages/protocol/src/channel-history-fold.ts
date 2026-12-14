import { channelActivityOf, isRetiredPlanActivity } from "./channel-activity.js";
import { parseConnectorInvocation } from "./connector-command.js";
import { connectorReceiptFixesOf, parseConnectorReceipt } from "./connector-receipt.js";
import { githubPullRequestFactOf } from "./github-pull-request-fact.js";
import { githubWorkflowRunFactOf } from "./github-workflow-run-fact.js";

/** Maximum raw rows scanned in one backward `order=position` read when expanding past folded stretches. */
export const MAX_FOLD_EXPANDED_HISTORY_LIMIT = 100;

/** Maximum raw rows scanned per Channel in a batch tail warmup query when expanding past folded stretches. */
export const MAX_BATCH_FOLD_EXPANDED_HISTORY_LIMIT = 40;

export type FoldableHistoryRowKind = "zero" | "connector_call" | "pr_activity" | "block";

export interface FoldableHistoryMessageLike {
  readonly messageId?: string;
  readonly body?: string;
  readonly from?: {
    readonly kind?: string;
    readonly identityId?: string;
    readonly instanceId?: string | null;
  };
  readonly metadata?: Record<string, unknown>;
  readonly editedAt?: string | null;
  readonly recalledAt?: string | null;
  readonly replyToMessageId?: string | null;
  readonly replyTo?: { readonly messageId?: string } | null;
  readonly attachments?: readonly unknown[];
  readonly threadSummary?: { readonly replyCount?: number } | null;
}

const FOLDABLE_PR_EVENTS = new Set([
  "status",
  "subscribed",
  "ci_passed",
  "ci_failed",
  "merged",
  "closed",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function connectorSenderKey(message: FoldableHistoryMessageLike): string {
  const from = message.from;
  if (!from) return "";
  return `${from.kind ?? ""}:${from.identityId ?? ""}:${from.instanceId ?? ""}`;
}

/**
 * Classifies one serialized Channel message into its Flow timeline folding role
 * so server-side history reads can scan past dense connector-call / receipt /
 * PR-activity stretches in a single B-tree index scan and return a full visual
 * viewport on Frame 0 without inflating normal prose Channels.
 */
export function classifyFoldableHistoryRow(message: FoldableHistoryMessageLike): FoldableHistoryRowKind {
  const metadata = isRecord(message.metadata) ? message.metadata : undefined;
  if (isRetiredPlanActivity(metadata)) return "zero";

  const body = typeof message.body === "string" ? message.body : "";
  const recalled = Boolean(message.recalledAt);
  const activity = channelActivityOf(metadata);

  if (!recalled && activity?.kind === "work") return "zero";

  const senderKind = message.from?.kind;
  const replyToId = message.replyToMessageId ?? message.replyTo?.messageId;
  if (
    !recalled
    && senderKind === "app"
    && metadata?.xmatrixProvenance === "system_fact"
    && typeof replyToId === "string"
    && replyToId.length > 0
    && parseConnectorReceipt(body) !== undefined
    && connectorReceiptFixesOf(metadata).length === 0
  ) {
    return "zero";
  }

  if (!recalled) {
    if (activity?.kind === "pull_request") return "pr_activity";
    if (senderKind === "app") {
      const prFact = githubPullRequestFactOf(metadata);
      if (prFact && FOLDABLE_PR_EVENTS.has(prFact.event)) return "pr_activity";
      if (githubWorkflowRunFactOf(metadata) !== undefined) return "pr_activity";
    }
  }

  const hasAttachments = Array.isArray(message.attachments) && message.attachments.length > 0;
  const hasThreadReplies = typeof message.threadSummary?.replyCount === "number" && message.threadSummary.replyCount > 0;
  if (
    !recalled
    && !message.editedAt
    && senderKind !== "app"
    && !hasAttachments
    && !hasThreadReplies
    && !metadata?.xmatrixProvenance
    && !metadata?.xmatrixLinkOrigin
  ) {
    const invocation = parseConnectorInvocation(body);
    if (
      invocation !== undefined
      && (body.slice(invocation.end).trim().length === 0 || metadata?.xmatrixConnectorResultVisibility !== undefined)
    ) {
      return "connector_call";
    }
  }

  return "block";
}

export interface FoldAwareHistoryWindowOptions {
  /** Desired number of visible (post-fold) blocks in the returned tail slice. */
  readonly targetVisibleBlocks: number;
  /** Minimum raw messages to include when available (defaults to `targetVisibleBlocks`). */
  readonly minRawRows?: number;
  /** Hard upper bound on raw messages returned (defaults to `MAX_FOLD_EXPANDED_HISTORY_LIMIT`). */
  readonly maxRawRows?: number;
}

export interface FoldAwareHistoryWindowResult<T> {
  readonly messages: T[];
  /** True when `orderedMessages` contains strictly older rows before the returned slice. */
  readonly hasMoreFromScan: boolean;
  /** Post-fold visible block count of `messages`. */
  readonly visibleBlocks: number;
}

/**
 * Selects the newest suffix of an oldest-first `orderedMessages` scan that
 * reaches `targetVisibleBlocks` post-fold visible rows (and at least `minRawRows`
 * raw rows when available), capped at `maxRawRows`.
 *
 * Ordinary prose Channels stop at exactly `minRawRows` (zero extra wire bytes),
 * while connector-heavy Channels automatically scan past collapsed call runs in
 * one server round trip so Frame 0 paints a full viewport with zero blank void.
 */
export function selectFoldAwareHistoryWindow<T extends FoldableHistoryMessageLike>(
  orderedMessages: readonly T[],
  options: FoldAwareHistoryWindowOptions,
): FoldAwareHistoryWindowResult<T> {
  const targetVisibleBlocks = Math.max(1, Math.floor(options.targetVisibleBlocks));
  const minRawRows = Math.max(1, Math.floor(options.minRawRows ?? targetVisibleBlocks));
  const maxRawRows = Math.max(minRawRows, Math.floor(options.maxRawRows ?? MAX_FOLD_EXPANDED_HISTORY_LIMIT));

  if (orderedMessages.length === 0) {
    return { messages: [], hasMoreFromScan: false, visibleBlocks: 0 };
  }

  const floorIndex = Math.max(0, orderedMessages.length - maxRawRows);
  let startIndex = floorIndex;
  let visibleBlocks = 0;
  let lastVisibleKind: Exclude<FoldableHistoryRowKind, "zero"> | null = null;
  let lastConnectorSender: string | null = null;

  for (let index = orderedMessages.length - 1; index >= floorIndex; index -= 1) {
    const entry = orderedMessages[index]!;
    const kind = classifyFoldableHistoryRow(entry);
    if (kind === "connector_call") {
      const sender = connectorSenderKey(entry);
      if (lastVisibleKind !== "connector_call" || lastConnectorSender !== sender) {
        visibleBlocks += 1;
      }
      lastVisibleKind = "connector_call";
      lastConnectorSender = sender;
    } else if (kind === "pr_activity") {
      if (lastVisibleKind !== "pr_activity") {
        visibleBlocks += 1;
      }
      lastVisibleKind = "pr_activity";
      lastConnectorSender = null;
    } else if (kind === "block") {
      visibleBlocks += 1;
      lastVisibleKind = "block";
      lastConnectorSender = null;
    }

    const selectedCount = orderedMessages.length - index;
    if (selectedCount >= minRawRows && visibleBlocks >= targetVisibleBlocks) {
      // If we landed inside a contiguous connector-call stretch and still have
      // scan budget, absorb the rest of that same-sender stretch so the fold
      // count renders whole instead of splitting mid-run across pages.
      if (lastVisibleKind === "connector_call" && index > floorIndex) {
        const nextOlder = orderedMessages[index - 1]!;
        const nextKind = classifyFoldableHistoryRow(nextOlder);
        if (
          nextKind === "zero"
          || (nextKind === "connector_call" && connectorSenderKey(nextOlder) === lastConnectorSender)
        ) {
          continue;
        }
      }
      startIndex = index;
      break;
    }
  }

  return {
    messages: orderedMessages.slice(startIndex),
    hasMoreFromScan: startIndex > 0,
    visibleBlocks,
  };
}
