import { evalTraceAttachSlot } from "@xmatrix/core-mbt";
import {
  channelActivityOf,
  isNonDocumentRuntimeRecord,
  isRetiredPlanActivity,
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

/**
 * Returns the message IDs of non-recalled `app` messages in oldest-first `messages`
 * whose retained private connector result belongs to `ownerUserId` AND renders as a
 * visible top-level surface on Frame 0 (e.g. standalone incoming Gmail cards, fix
 * receipts, or cross-page orphan receipts whose source command is outside `messages`).
 *
 * Receipts absorbed into an earlier unedited, non-recalled connector command in
 * `messages` (`xmatrixProvenance === "system_fact"`, valid `parseConnectorReceipt`,
 * and zero `connectorReceiptFixesOf`) live inside collapsed `ConnectorCallsFoldRow`
 * groups or hover-only inline chips and are fetched on demand when inspected.
 */
export function visibleOwnedPrivateConnectorResultIds(
  messages: readonly FoldableHistoryMessageLike[],
  ownerUserId: string | null | undefined,
  maxIds = Number.POSITIVE_INFINITY,
): string[] {
  if (!ownerUserId || messages.length === 0 || maxIds <= 0) return [];
  const activeCommandIds = new Set<string>();
  const visibleIds: string[] = [];
  const seenVisible = new Set<string>();

  for (const message of messages) {
    const id = typeof message.messageId === "string" ? message.messageId.trim() : "";
    const senderKind = message.from?.kind;
    const recalled = Boolean(message.recalledAt);
    const body = typeof message.body === "string" ? message.body : "";
    const metadata = isRecord(message.metadata) ? message.metadata : undefined;

    if (id && senderKind !== "app" && !recalled && !message.editedAt && parseConnectorInvocation(body) !== undefined) {
      activeCommandIds.add(id);
    }

    if (
      !id
      || senderKind !== "app"
      || recalled
      || metadata?.xmatrixPrivateConnectorResultOwner !== ownerUserId
      || seenVisible.has(id)
    ) {
      continue;
    }

    const replyToRaw = message.replyToMessageId ?? message.replyTo?.messageId;
    const replyToId = typeof replyToRaw === "string" && replyToRaw.trim() ? replyToRaw.trim() : undefined;
    const absorbedIntoCommand = Boolean(
      replyToId
      && activeCommandIds.has(replyToId)
      && metadata?.xmatrixProvenance === "system_fact"
      && parseConnectorReceipt(body) !== undefined
      && connectorReceiptFixesOf(metadata).length === 0,
    );
    if (absorbedIntoCommand) continue;

    seenVisible.add(id);
    visibleIds.push(id);
  }

  if (Number.isFinite(maxIds) && visibleIds.length > maxIds) {
    return visibleIds.slice(visibleIds.length - Math.floor(maxIds));
  }
  return visibleIds;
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

function actorKeyOf(message: FoldableHistoryMessageLike): string | undefined {
  const from = message.from;
  if (!from?.identityId) return undefined;
  return from.kind === "agent"
    ? `${from.identityId}#${from.instanceId ?? ""}`
    : `${from.kind ?? "user"}:${from.identityId}`;
}

function explicitSubjectBlockIdOf(message: FoldableHistoryMessageLike): { readonly id?: string; readonly hard: boolean } {
  const metadata = isRecord(message.metadata) ? message.metadata : undefined;
  const activity = isRecord(metadata?.xmatrixActivity) ? metadata.xmatrixActivity : undefined;
  const rawSubject = typeof activity?.subjectBlockId === "string" && activity.subjectBlockId.trim()
    ? activity.subjectBlockId.trim()
    : typeof metadata?.subjectBlockId === "string" && metadata.subjectBlockId.trim()
      ? metadata.subjectBlockId.trim()
      : undefined;
  if (rawSubject) return { id: rawSubject, hard: true };
  const legacy = typeof message.afterMessageId === "string" && message.afterMessageId.trim()
    ? message.afterMessageId.trim()
    : typeof message.parentMessageId === "string" && message.parentMessageId.trim()
      ? message.parentMessageId.trim()
      : undefined;
  return { id: legacy, hard: false };
}

/**
 * Classifies one decoded Channel message into its Flow timeline folding role,
 * mirroring `apps/web/src/components/dashboard/conversation-activity-rows.ts`.
 */
export function classifyFoldableHistoryRow(message: FoldableHistoryMessageLike): FoldableHistoryRowKind {
  const metadata = isRecord(message.metadata) ? message.metadata : undefined;
  if (isRetiredPlanActivity(metadata)) return "zero";
  if (isNonDocumentRuntimeRecord({ messageId: message.messageId, body: message.body, metadata })) return "zero";

  const body = typeof message.body === "string" ? message.body : "";
  const recalled = Boolean(message.recalledAt);
  const activity = channelActivityOf(metadata);

  if (!recalled && activity?.kind === "work") return "work_trace";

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
  const threadReplyCount = message.thread?.replyCount ?? message.threadSummary?.replyCount;
  const hasThreadReplies = typeof threadReplyCount === "number" && threadReplyCount > 0;
  const hasOwnedConnectorFixes = Boolean(
    message.commandResult?.connectorReceipts?.some((receipt) => Array.isArray(receipt.fixes) && receipt.fixes.length > 0),
  );
  if (
    !recalled
    && !message.editedAt
    && senderKind !== "app"
    && !hasAttachments
    && !hasThreadReplies
    && !hasOwnedConnectorFixes
    && !metadata?.xmatrixProvenance
    && !metadata?.xmatrixLinkOrigin
  ) {
    const invocation = parseConnectorInvocation(body);
    if (
      invocation !== undefined
      && (body.slice(invocation.end).trim().length === 0 || metadata?.xmatrixConnectorResultVisibility !== undefined)
    ) {
      return metadata?.xmatrixConnectorResultVisibility !== undefined
        ? "readonly_connector_trace"
        : "connector_call";
    }
  }

  return "block";
}

interface ClassifiedEntry {
  readonly kind: FoldableHistoryRowKind;
  readonly actor: string | undefined;
  readonly messageId: string | undefined;
  readonly subject: { readonly id?: string; readonly hard: boolean };
}

interface ProjectedRow {
  readonly isGithubSlip: boolean;
  readonly actor: string | undefined;
  readonly memberIds: string[];
}

interface BufferedTrace {
  readonly kind: "work" | "connector";
  readonly hostIndex: number;
  readonly entry: ClassifiedEntry;
}

/**
 * Counts the exact top-level visible timeline rows Web renders for a slice of
 * classified oldest-first messages, applying both Pass 1 folding (connector call
 * stretches, PR/workflow slips, absorbed receipts) and Pass 2 trace attachment
 * via the Z3-verified `evalTraceAttachSlot` rule.
 */
function countVisibleRowsInSlice(entries: readonly ClassifiedEntry[], startIndex: number): number {
  const rows: ProjectedRow[] = [];
  const pendingTraces: BufferedTrace[] = [];
  let inSlip = false;
  let slipMembers: string[] = [];
  let inConnectorStretch = false;
  let connectorActor: string | undefined;
  let connectorMembers: string[] = [];

  const flushSlip = () => {
    if (!inSlip) return;
    rows.push({ isGithubSlip: true, actor: undefined, memberIds: slipMembers });
    inSlip = false;
    slipMembers = [];
  };

  const flushConnectors = () => {
    if (!inConnectorStretch) return;
    rows.push({ isGithubSlip: false, actor: connectorActor, memberIds: connectorMembers });
    inConnectorStretch = false;
    connectorActor = undefined;
    connectorMembers = [];
  };

  for (let i = startIndex; i < entries.length; i += 1) {
    const entry = entries[i]!;
    if (entry.kind === "zero") continue;
    if (entry.kind === "work_trace") {
      pendingTraces.push({ kind: "work", hostIndex: rows.length, entry });
      continue;
    }
    if (entry.kind === "readonly_connector_trace") {
      pendingTraces.push({ kind: "connector", hostIndex: rows.length, entry });
      continue;
    }
    if (entry.kind === "connector_call") {
      flushSlip();
      if (inConnectorStretch && (!entry.actor || entry.actor !== connectorActor)) {
        flushConnectors();
      }
      inConnectorStretch = true;
      connectorActor = entry.actor;
      if (entry.messageId) connectorMembers.push(entry.messageId);
      continue;
    }
    flushConnectors();
    if (entry.kind === "pr_activity") {
      inSlip = true;
      if (entry.messageId) slipMembers.push(entry.messageId);
      continue;
    }
    flushSlip();
    rows.push({
      isGithubSlip: false,
      actor: entry.actor,
      memberIds: entry.messageId ? [entry.messageId] : [],
    });
  }
  flushSlip();
  flushConnectors();

  if (pendingTraces.length === 0) return rows.length;

  const hostIndexByMessageId = new Map<string, number>();
  for (let i = 0; i < rows.length; i += 1) {
    for (const id of rows[i]!.memberIds) {
      hostIndexByMessageId.set(id, i);
    }
  }

  const unanchoredBySlot = new Map<number, BufferedTrace[]>();
  for (const trace of pendingTraces) {
    const nextRow = rows[trace.hostIndex];
    const prevRow = trace.hostIndex > 0 ? rows[trace.hostIndex - 1] : undefined;
    const traceActor = trace.entry.actor;
    let hasExplicitSubject = false;
    if (trace.entry.subject.id) {
      const idx = hostIndexByMessageId.get(trace.entry.subject.id);
      if (idx !== undefined) {
        const candidate = rows[idx];
        hasExplicitSubject = Boolean(
          candidate
          && (trace.entry.subject.hard
            || candidate.isGithubSlip
            || (traceActor && candidate.actor === traceActor)),
        );
      }
    }
    const slot = evalTraceAttachSlot({
      hasExplicitSubject,
      hasNextSameActor: Boolean(nextRow && !nextRow.isGithubSlip && traceActor && nextRow.actor === traceActor),
      hasNextFact: Boolean(nextRow?.isGithubSlip),
      hasPrevSameActor: Boolean(prevRow && !prevRow.isGithubSlip && traceActor && prevRow.actor === traceActor),
      hasPrevFact: Boolean(prevRow?.isGithubSlip),
    });
    if (slot === "unanchored") {
      const bucket = unanchoredBySlot.get(trace.hostIndex);
      if (bucket) bucket.push(trace);
      else unanchoredBySlot.set(trace.hostIndex, [trace]);
    }
  }

  let extraUnanchoredRows = 0;
  for (const traces of unanchoredBySlot.values()) {
    let activeKind: "work" | "connector" | null = null;
    let activeActor: string | undefined;
    for (const trace of traces) {
      if (trace.kind === "connector") {
        if (activeKind !== "connector" || !trace.entry.actor || trace.entry.actor !== activeActor) {
          extraUnanchoredRows += 1;
        }
        activeKind = "connector";
        activeActor = trace.entry.actor;
      } else {
        if (activeKind !== "work" || !trace.entry.actor || trace.entry.actor !== activeActor) {
          extraUnanchoredRows += 1;
        }
        activeKind = "work";
        activeActor = trace.entry.actor;
      }
    }
  }

  return rows.length + extraUnanchoredRows;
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

/**
 * Selects the newest suffix of an oldest-first decoded `orderedMessages` scan
 * that reaches `targetVisibleBlocks` post-fold visible rows (and at least
 * `minRawRows` raw rows when available), capped at `maxRawRows`.
 *
 * Ordinary prose Channels stop at exactly `minRawRows` (zero extra wire bytes),
 * while connector-heavy Channels automatically scan past collapsed call stretches
 * and host-attached read-only traces so Frame 0 paints a full viewport with zero
 * blank void.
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
  const classified: ClassifiedEntry[] = orderedMessages.map((entry) => ({
    kind: classifyFoldableHistoryRow(entry),
    actor: actorKeyOf(entry),
    messageId: typeof entry.messageId === "string" && entry.messageId.trim() ? entry.messageId.trim() : undefined,
    subject: explicitSubjectBlockIdOf(entry),
  }));

  const isConnectorLike = (kind: FoldableHistoryRowKind): boolean =>
    kind === "connector_call" || kind === "readonly_connector_trace";

  const initialStart = Math.max(floorIndex, orderedMessages.length - minRawRows);
  let startIndex = initialStart;
  let visibleBlocks = countVisibleRowsInSlice(classified, startIndex);

  while (startIndex > floorIndex && visibleBlocks < targetVisibleBlocks) {
    startIndex -= 1;
    visibleBlocks = countVisibleRowsInSlice(classified, startIndex);
  }

  // If the boundary landed inside a contiguous same-actor connector-call stretch
  // and scan budget remains, absorb the rest of that stretch so the fold count
  // renders whole instead of splitting mid-run across pages.
  while (startIndex > floorIndex) {
    const boundary = classified[startIndex]!;
    if (!isConnectorLike(boundary.kind)) break;
    const nextOlder = classified[startIndex - 1]!;
    if (
      nextOlder.kind === "zero"
      || (isConnectorLike(nextOlder.kind) && boundary.actor !== undefined && nextOlder.actor === boundary.actor)
    ) {
      startIndex -= 1;
      continue;
    }
    break;
  }

  // When Phase 2 already reached the very start of the channel (zero extra DB
  // rows) and only a small head prefix remains above a fold-expanded window,
  // return the complete channel on Frame 0 so short folded Flows render top-aligned
  // immediately without a second-page spacer collapse shift.
  if (
    options.absorbSmallHeadToStart
    && startIndex > floorIndex
    && floorIndex === 0
    && startIndex < initialStart
    && startIndex <= targetVisibleBlocks
    && countVisibleRowsInSlice(classified, 0) <= targetVisibleBlocks * 2
  ) {
    startIndex = 0;
  }

  if (startIndex !== initialStart) {
    visibleBlocks = countVisibleRowsInSlice(classified, startIndex);
  }

  return {
    messages: orderedMessages.slice(startIndex),
    hasMoreFromScan: startIndex > 0,
    visibleBlocks,
  };
}
