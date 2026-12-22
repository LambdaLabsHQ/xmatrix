import {
  commentCrystallizeTransition,
  commentReplyPlacementDecision,
  type CommentCrystallizeDecision,
  type CommentCrystallizeRejectCode,
} from "@xmatrix/core-mbt";
import {
  compareInlineCommentReplyEntries,
  deterministicUuid,
  pageBlockAt,
  pageBlocks,
  pageSection,
  parseInlineCommentBlock,
  sanitizeInlineCommentQuote,
  type ClassifiedCrystallizeTarget,
  type CommentAuthorMessageLike,
  type InlineCommentRange,
  type InlineCommentStatus,
  type ParsedInlineCommentBlock,
} from "@xmatrix/protocol";
import { isVisibleDocumentChunk, locateUniqueTextSpan } from "./channel-document-adapter";

export interface ChannelInlineCommentMessageRow {
  readonly messageId: string;
  readonly sequence?: number;
  readonly parentMessageId?: string | null;
  readonly afterMessageId?: string | null;
  readonly body: string;
  readonly sentAt?: string;
  readonly recalledAt?: string | null;
  readonly deletedAt?: string | null;
  readonly metadata?: Record<string, unknown> | null;
  readonly from?: {
    readonly kind?: string;
    readonly label?: string;
    readonly instanceId?: string;
  } | null;
}

export function inlineCommentAuthorLike(
  row: ChannelInlineCommentMessageRow | null | undefined,
): CommentAuthorMessageLike {
  return {
    ...(row?.from?.kind ? { senderKind: row.from.kind } : {}),
    ...(row?.from?.instanceId ? { senderInstanceId: row.from.instanceId } : {}),
    ...(row?.from?.label ? { author: row.from.label } : {}),
  };
}

/** Maps Z3-proved `commentCrystallizeTransition` reject codes to fail-closed HTTP responses. */
export function crystallizeRejectionHttp(code: Exclude<CommentCrystallizeRejectCode, "ok">): {
  readonly status: 400 | 409;
  readonly code: Exclude<CommentCrystallizeRejectCode, "ok">;
  readonly error: string;
} {
  switch (code) {
    case "already_resolving":
      return { status: 409, code, error: "Comment is already crystallizing (status: resolving)." };
    case "already_resolved":
      return { status: 409, code, error: "Comment is already resolved; reopen it before initiating crystallization." };
    case "self_mode_requires_agent":
      return { status: 400, code, error: "Target 'self' is only supported for Agent Runs." };
    case "missing_target_channel":
      return {
        status: 400,
        code,
        error: "No target Channel found for crystallizing this Page comment; pass channelId or use to:self.",
      };
  }
}

export type CrystallizeExecutionPlan =
  | {
      readonly ok: true;
      readonly decision: CommentCrystallizeDecision;
      readonly resolverAgentName: string | null;
      readonly effectiveLaunch: boolean;
    }
  | {
      readonly ok: false;
      readonly status: 400 | 409;
      readonly code: Exclude<CommentCrystallizeRejectCode, "ok">;
      readonly error: string;
    };

/**
 * Evaluates the Z3-proved `commentCrystallizeTransition` gate and computes the
 * effective resolver mention and `launch` flag shared across Flow comments,
 * Page comments, and Page discussions.
 */
export function evaluateCrystallizePlan(input: {
  readonly currentStatus: InlineCommentStatus;
  readonly callerIsAgent: boolean;
  readonly targetSpec: Extract<ClassifiedCrystallizeTarget, { readonly ok: true }>;
  readonly peerResolver: string | null;
  readonly hasTargetChannel: boolean;
  readonly explicitLaunch?: boolean;
}): CrystallizeExecutionPlan {
  const decision = commentCrystallizeTransition({
    currentStatus: input.currentStatus,
    callerIsAgent: input.callerIsAgent,
    mode: input.targetSpec.mode,
    hasPeerResolver: input.peerResolver !== null,
    targetIsAutoOrUnaddressed: input.targetSpec.targetIsAutoOrUnaddressed,
    hasTargetChannel: input.hasTargetChannel,
  });
  if (!decision.allowed && decision.rejectCode !== "ok") {
    return { ok: false, ...crystallizeRejectionHttp(decision.rejectCode) };
  }
  const resolverAgentName = input.targetSpec.mode === "explicit_target"
    ? input.targetSpec.resolverName
    : decision.selectsPeerResolver
      ? input.peerResolver
      : null;
  return {
    ok: true,
    decision,
    resolverAgentName,
    effectiveLaunch: Boolean(input.explicitLaunch || decision.needsLaunch),
  };
}

/**
 * Picks the target Channel for dispatching a Page inline comment crystallization request:
 * explicit `channelId` -> promoted Channel -> caller's current Channel -> open linked discussion
 * on the same block -> any open linked discussion on the Page -> `null`.
 */
export function pickPageCommentCrystallizeChannel(input: {
  readonly explicitChannelId?: string | null;
  readonly promotedConversationId?: string | null;
  readonly callerChannelId?: string | null;
  readonly blockId?: string | null;
  readonly pageLinks?: ReadonlyArray<{
    readonly conversationId: string;
    readonly blockId?: string | null;
    readonly resolvedAt?: string | null;
  }>;
}): string | null {
  const direct = input.explicitChannelId?.trim()
    || input.promotedConversationId?.trim()
    || input.callerChannelId?.trim();
  if (direct) return direct;
  const openLinks = (input.pageLinks ?? []).filter((link) => !link.resolvedAt && link.conversationId.trim().length > 0);
  if (openLinks.length === 0) return null;
  const block = input.blockId?.trim();
  if (block) {
    const exactBlock = openLinks.find((link) => link.blockId?.trim() === block);
    if (exactBlock) return exactBlock.conversationId.trim();
  }
  return openLinks[0]!.conversationId.trim();
}

export type InlineCommentPlacement =
  | { readonly underMessageId: string; readonly afterMessageId?: undefined }
  | { readonly afterMessageId: string; readonly underMessageId?: undefined };

export type LocateQuoteResult =
  | { readonly ok: true; readonly range: InlineCommentRange; readonly quote: string }
  | { readonly ok: false; readonly code: "target_not_found" | "ambiguous_match"; readonly error: string; readonly matchCount: number };

export type ResolvedInlineCommentTarget =
  | {
      readonly ok: true;
      readonly targetMessageId: string;
      readonly quote: string;
      readonly range: InlineCommentRange;
      readonly placement: InlineCommentPlacement;
    }
  | {
      readonly ok: false;
      readonly status: 400 | 404 | 409;
      readonly code: "target_not_found" | "ambiguous_match" | "invalid_comment_target";
      readonly error: string;
      readonly matchCount?: number;
    };

export type ResolvedInlineCommentThread =
  | {
      readonly ok: true;
      readonly root: ChannelInlineCommentMessageRow;
      readonly parsed: ParsedInlineCommentBlock;
      readonly replies: readonly ChannelInlineCommentMessageRow[];
      readonly replyPlacement: InlineCommentPlacement;
    }
  | {
      readonly ok: false;
      readonly status: 404;
      readonly code: "comment_not_found";
      readonly error: string;
    };

export type ResolvedPageCommentAnchor =
  | {
      readonly ok: true;
      readonly blockId: string;
      readonly quote: string;
      readonly range: InlineCommentRange;
      readonly contextBefore?: string;
      readonly contextAfter?: string;
    }
  | {
      readonly ok: false;
      readonly status: 404 | 409;
      readonly code: "target_not_found" | "ambiguous_match";
      readonly error: string;
      readonly matchCount: number;
    };

function normalizeWhitespaceWithMap(raw: string): { readonly text: string; readonly map: readonly number[] } {
  const chars: string[] = [];
  const map: number[] = [];
  let inSpace = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]!;
    if (/\s/u.test(ch)) {
      if (!inSpace && chars.length > 0) {
        chars.push(" ");
        map.push(i);
      }
      inSpace = true;
    } else {
      chars.push(ch);
      map.push(i);
      inSpace = false;
    }
  }
  while (chars.length > 0 && chars[chars.length - 1] === " ") {
    chars.pop();
    map.pop();
  }
  return { text: chars.join(""), map };
}

function ambiguousQuoteError(matchCount: number, scope: string): LocateQuoteResult {
  return {
    ok: false,
    code: "ambiguous_match",
    error: `Quote matched ${matchCount} times in ${scope}; provide contextBefore/contextAfter or a longer quote.`,
    matchCount,
  };
}

/**
 * Locates a unique occurrence of `quote` inside `body`, first by exact UTF-16
 * substring match and then by whitespace-collapsed match mapped back to raw
 * UTF-16 indices. Fails closed on 0 or >1 matches.
 */
export function locateQuoteInBlock(
  body: string,
  quote: string,
  contextBefore?: string,
  contextAfter?: string,
): LocateQuoteResult {
  const exact = locateUniqueTextSpan(body, quote, contextBefore, contextAfter);
  if (exact.ok) {
    return {
      ok: true,
      range: { start: exact.start, end: exact.end },
      quote: sanitizeInlineCommentQuote(body.slice(exact.start, exact.end)),
    };
  }
  if (exact.code === "ambiguous_match") {
    return ambiguousQuoteError(exact.matchCount, "the target block");
  }

  const normalizedQuote = quote.replace(/\s+/gu, " ").trim();
  if (!normalizedQuote) {
    return { ok: false, code: "target_not_found", error: "Quote must not be empty.", matchCount: 0 };
  }
  const normalizedBody = normalizeWhitespaceWithMap(body);
  const normBefore = contextBefore?.replace(/\s+/gu, " ").trim() || undefined;
  const normAfter = contextAfter?.replace(/\s+/gu, " ").trim() || undefined;
  const fuzzy = locateUniqueTextSpan(normalizedBody.text, normalizedQuote, normBefore, normAfter);
  if (!fuzzy.ok) {
    return fuzzy.code === "ambiguous_match"
      ? ambiguousQuoteError(fuzzy.matchCount, "the target block")
      : { ok: false, code: "target_not_found", error: "Quote was not found in the target block.", matchCount: 0 };
  }
  const rawStart = normalizedBody.map[fuzzy.start] ?? 0;
  const rawLast = normalizedBody.map[fuzzy.end - 1] ?? rawStart;
  const rawEnd = Math.min(body.length, rawLast + 1);
  return {
    ok: true,
    range: { start: rawStart, end: rawEnd },
    quote: sanitizeInlineCommentQuote(body.slice(rawStart, rawEnd)),
  };
}

type CandidateMatch<T> =
  | { readonly ok: true; readonly item: T; readonly quote: string; readonly range: InlineCommentRange }
  | { readonly ok: false; readonly status: 404 | 409; readonly code: "target_not_found" | "ambiguous_match"; readonly error: string; readonly matchCount: number };

function locateUniqueAcrossCandidates<T>(
  candidates: readonly T[],
  textOf: (item: T) => string,
  labelOf: (item: T) => string,
  input: { readonly quote: string; readonly contextBefore?: string; readonly contextAfter?: string },
  messages: { readonly notFound: string; readonly multiMatch: (count: number) => string; readonly innerAmbiguous: (label: string, count: number) => string },
): CandidateMatch<T> {
  const hits: Array<{ readonly item: T; readonly quote: string; readonly range: InlineCommentRange }> = [];
  for (const item of candidates) {
    const located = locateQuoteInBlock(textOf(item), input.quote, input.contextBefore, input.contextAfter);
    if (located.ok) {
      hits.push({ item, quote: located.quote, range: located.range });
    } else if (located.code === "ambiguous_match") {
      return {
        ok: false,
        status: 409,
        code: "ambiguous_match",
        error: messages.innerAmbiguous(labelOf(item), located.matchCount),
        matchCount: located.matchCount,
      };
    }
  }
  if (hits.length === 0) {
    return { ok: false, status: 404, code: "target_not_found", error: messages.notFound, matchCount: 0 };
  }
  if (hits.length > 1) {
    return { ok: false, status: 409, code: "ambiguous_match", error: messages.multiMatch(hits.length), matchCount: hits.length };
  }
  const hit = hits[0]!;
  return { ok: true, item: hit.item, quote: hit.quote, range: hit.range };
}

function isCommentableProseMessage(row: ChannelInlineCommentMessageRow): boolean {
  return isVisibleDocumentChunk(row) && row.body.trim().length > 0 && !parseInlineCommentBlock(row.body);
}

export function placementForNewInlineComment(target: {
  readonly messageId: string;
  readonly parentMessageId?: string | null;
}): InlineCommentPlacement {
  return target.parentMessageId?.trim()
    ? { afterMessageId: target.messageId }
    : { underMessageId: target.messageId };
}

/**
 * Resolves the target block, exact UTF-16 anchor span, and immediate-neighbor
 * placement (`under` or `after`) for a new Channel inline comment.
 */
export function resolveInlineCommentTarget(
  messages: readonly ChannelInlineCommentMessageRow[],
  input: {
    readonly targetMessageId?: string;
    readonly quote: string;
    readonly contextBefore?: string;
    readonly contextAfter?: string;
  },
): ResolvedInlineCommentTarget {
  const targetId = input.targetMessageId?.trim();
  if (targetId) {
    const target = messages.find((row) => row.messageId === targetId);
    if (!target || target.recalledAt || target.deletedAt) {
      return { ok: false, status: 404, code: "target_not_found", error: `Target block ${targetId} was not found.` };
    }
    if (parseInlineCommentBlock(target.body)) {
      return {
        ok: false,
        status: 400,
        code: "invalid_comment_target",
        error: "Target block is already an inline comment; use comment reply instead.",
      };
    }
    const located = locateQuoteInBlock(target.body, input.quote, input.contextBefore, input.contextAfter);
    if (!located.ok) {
      return {
        ok: false,
        status: located.code === "ambiguous_match" ? 409 : 404,
        code: located.code,
        error: located.error,
        matchCount: located.matchCount,
      };
    }
    return {
      ok: true,
      targetMessageId: target.messageId,
      quote: located.quote,
      range: located.range,
      placement: placementForNewInlineComment(target),
    };
  }

  const matched = locateUniqueAcrossCandidates(
    messages.filter(isCommentableProseMessage),
    (row) => row.body,
    (row) => row.messageId,
    input,
    {
      notFound: "Quote was not found in any visible block of this Channel.",
      multiMatch: (count) => `Quote matched ${count} blocks in this Channel; specify comment:#seq to pick the target block.`,
      innerAmbiguous: (id, count) => `Quote matched ${count} times in block ${id}; specify comment:#seq or provide contextBefore/contextAfter.`,
    },
  );
  if (!matched.ok) return matched;
  return {
    ok: true,
    targetMessageId: matched.item.messageId,
    quote: matched.quote,
    range: matched.range,
    placement: placementForNewInlineComment(matched.item),
  };
}

/**
 * Transitively resolves either a ` ```comment ` root messageId or any reply
 * messageId inside that thread back to its canonical ` ```comment ` root,
 * collects its confirmed replies in chronological order, and computes the
 * Z3-verified next reply placement (`commentReplyPlacementDecision`).
 */
export function resolveInlineCommentThread(
  messages: readonly ChannelInlineCommentMessageRow[],
  commentOrReplyId: string,
): ResolvedInlineCommentThread {
  const wanted = commentOrReplyId.trim();
  const byId = new Map<string, ChannelInlineCommentMessageRow>();
  const parsedByRootId = new Map<string, ParsedInlineCommentBlock>();
  for (const row of messages) {
    if (!row.messageId) continue;
    byId.set(row.messageId, row);
    if (!row.recalledAt && !row.deletedAt) {
      const parsed = parseInlineCommentBlock(row.body);
      if (parsed) parsedByRootId.set(row.messageId, parsed);
    }
  }

  const ownerMemo = new Map<string, string | null>();
  for (const rootId of parsedByRootId.keys()) ownerMemo.set(rootId, rootId);
  const resolveOwner = (id: string | null | undefined, visiting: Set<string>): string | null => {
    const key = id?.trim();
    if (!key) return null;
    if (ownerMemo.has(key)) return ownerMemo.get(key) ?? null;
    if (visiting.has(key)) return null;
    const node = byId.get(key);
    if (!node) return null;
    visiting.add(key);
    const owner = resolveOwner(node.parentMessageId, visiting)
      ?? resolveOwner(node.afterMessageId, visiting);
    visiting.delete(key);
    ownerMemo.set(key, owner);
    return owner;
  };

  const rootId = resolveOwner(wanted, new Set());
  const root = rootId ? byId.get(rootId) : undefined;
  const parsed = rootId ? parsedByRootId.get(rootId) : undefined;
  if (!rootId || !root || !parsed || root.recalledAt || root.deletedAt) {
    return { ok: false, status: 404, code: "comment_not_found", error: `Inline comment ${wanted} was not found.` };
  }

  const replies: ChannelInlineCommentMessageRow[] = [];
  for (const row of messages) {
    if (row.recalledAt || row.deletedAt || row.messageId === rootId || parsedByRootId.has(row.messageId)) {
      continue;
    }
    if (resolveOwner(row.messageId, new Set()) === rootId) {
      replies.push(row);
    }
  }
  replies.sort((a, b) =>
    compareInlineCommentReplyEntries(
      { id: a.messageId, sequence: a.sequence, sentAt: a.sentAt },
      { id: b.messageId, sequence: b.sequence, sentAt: b.sentAt },
    ),
  );

  const decision = commentReplyPlacementDecision({
    rootHasParent: Boolean(root.parentMessageId?.trim()),
    confirmedReplyCount: replies.length,
  });
  const anchorId = decision.anchorKind === "last_confirmed_reply"
    ? (replies[replies.length - 1]?.messageId ?? rootId)
    : rootId;
  const replyPlacement: InlineCommentPlacement = decision.placement === "under"
    ? { underMessageId: anchorId }
    : { afterMessageId: anchorId };

  return { ok: true, root, parsed, replies, replyPlacement };
}

/**
 * Derives a deterministic canonical UUID for an inline-comment message write
 * when the caller supplies `x-xmatrix-idempotency-key`, scoped by channel and
 * command prefix so sub-writes sharing one request key never collide while
 * retries of the same request resolve to the exact same `messageId`.
 */
export async function deriveInlineCommentMessageId(input: {
  readonly channelId: string;
  readonly commandPrefix: string;
  readonly idempotencyKey?: string | null;
}): Promise<string | null> {
  const key = input.idempotencyKey?.trim();
  if (!key) return null;
  return deterministicUuid(`xmatrix-inline-comment-msg-v1:${input.channelId}:${input.commandPrefix}:${key}`);
}

/**
 * Detects an already-committed idempotent inline-comment write in the current
 * channel window before re-appending, preventing both duplicate messages and
 * `afterMessageId` drift conflicts when a gateway 502 drops an initial 201.
 */
export function findIdempotentInlineMessageReplay(
  rows: readonly ChannelInlineCommentMessageRow[],
  messageId: string,
  expectedBody: string,
):
  | { readonly kind: "match"; readonly messageId: string; readonly sequence: number }
  | { readonly kind: "conflict" }
  | null {
  const existing = rows.find(
    (row) => row.messageId === messageId && !row.recalledAt && !row.deletedAt,
  );
  if (!existing) return null;
  if (existing.body !== expectedBody) return { kind: "conflict" };
  return {
    kind: "match",
    messageId: existing.messageId,
    sequence: Number(existing.sequence ?? 0),
  };
}

/**
 * Validates and resolves a Memory Page inline comment anchor (`quote` + optional
 * `blockId` / context) against the current Page markdown.
 * When `blockId` is omitted, locates the single section block containing `quote`
 * (fail-closed on missing or ambiguous matches).
 */
export function resolvePageCommentAnchor(
  pageMarkdown: string,
  input: {
    readonly blockId?: string;
    readonly quote: string;
    readonly contextBefore?: string;
    readonly contextAfter?: string;
  },
): ResolvedPageCommentAnchor {
  const blocks = pageBlocks(pageMarkdown);
  const requestedBlock = input.blockId?.trim();
  const requestedSection = requestedBlock ? pageSection(pageMarkdown, requestedBlock) : null;
  const candidates: ReadonlyArray<{ id: string; start: number; end: number }> = requestedBlock
    ? (requestedSection ? [{ id: requestedBlock, start: requestedSection.start, end: requestedSection.end }] : [])
    : blocks;
  if (requestedBlock && candidates.length === 0) {
    return { ok: false, status: 404, code: "target_not_found", error: `Page section "${requestedBlock}" was not found.`, matchCount: 0 };
  }

  const matched = locateUniqueAcrossCandidates(
    candidates,
    (block) => pageMarkdown.slice(block.start, block.end),
    (block) => block.id,
    input,
    {
      notFound: requestedBlock
        ? `Quote was not found in section "${requestedBlock}".`
        : "Quote was not found on this Page.",
      multiMatch: (count) => `Quote matched ${count} sections on this Page; pass block:<slug> or contextBefore/contextAfter to disambiguate.`,
      innerAmbiguous: (id, count) => `Quote matched ${count} times in section "${id}"; provide contextBefore/contextAfter or a longer quote.`,
    },
  );
  if (!matched.ok) return matched;
  const rangeStart = matched.item.start + matched.range.start;
  const rangeEnd = matched.item.start + matched.range.end;
  const resolvedLeafBlockId = requestedBlock
    ? (pageBlockAt(pageMarkdown, rangeStart) || matched.item.id)
    : matched.item.id;
  return {
    ok: true,
    blockId: resolvedLeafBlockId,
    quote: matched.quote,
    range: {
      start: rangeStart,
      end: rangeEnd,
    },
    ...(input.contextBefore ? { contextBefore: input.contextBefore } : {}),
    ...(input.contextAfter ? { contextAfter: input.contextAfter } : {}),
  };
}
