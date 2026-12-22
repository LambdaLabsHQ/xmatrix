import { commentReplyOrderCmp, type CommentCrystallizeMode } from "@xmatrix/core-mbt";
import {
  classifyCrystallizeTargetMbt,
  formatChannelCommentResolveMessageMbt,
  formatInlineCommentBlockMbt,
  formatPageCommentResolveMessageMbt,
  formatPageDiscussionResolveMessageMbt,
  parseChannelInlineCommentCreateRequestJsonMbt,
  parseChannelInlineCommentReplyRequestJsonMbt,
  parseChannelInlineCommentUpdateRequestJsonMbt,
  parseCrystallizeRequestJsonMbt,
  parseInlineCommentBlockMbt,
  prepareCommentReplyOrderMbt,
  sanitizeInlineCommentQuoteMbt,
  selectCommentResolverAgentMbt,
  selectPageDiscussionResolverMbt,
  withInlineCommentAnchorMbt,
  withInlineCommentStatusMbt,
} from "#mbt/page_diff_cards";
import { summonMentions } from "./agent-invocation-selection.js";
import { isAddressableAgentInstance, isLiveAgentStatus } from "./authority-foundation.js";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

export type InlineCommentStatus = "open" | "resolving" | "resolved";

export interface InlineCommentRange {
  readonly start: number;
  readonly end: number;
}

export interface ParsedInlineCommentBlock {
  readonly targetMessageId: string;
  readonly quote: string;
  readonly range?: InlineCommentRange;
  readonly status: InlineCommentStatus;
  readonly content: string;
}

export const MAX_INLINE_COMMENT_QUOTE_CHARS = 240;

export function sanitizeInlineCommentQuote(raw: string): string {
  return sanitizeInlineCommentQuoteMbt(raw);
}

/**
 * Parses a Channel block body starting with a ` ```comment ` header into a
 * typed inline comment descriptor, or returns `null` for ordinary blocks.
 */
export function parseInlineCommentBlock(body: string | undefined): ParsedInlineCommentBlock | null {
  if (!body) return null;
  const parsed = parseInlineCommentBlockMbt(body);
  if (!parsed) return null;
  return {
    targetMessageId: parsed.target_message_id,
    quote: parsed.quote,
    ...(parsed.has_range ? { range: { start: parsed.range_start, end: parsed.range_end } } : {}),
    status: parsed.status as InlineCommentStatus,
    content: parsed.content,
  };
}

/** Formats a Channel inline comment block body with canonical ` ```comment ` header. */
/** @testonly */
export function formatInlineCommentBlock(input: {
  readonly targetMessageId: string;
  readonly quote?: string;
  readonly range?: InlineCommentRange;
  readonly status?: InlineCommentStatus;
  readonly content: string;
}): string {
  return formatInlineCommentBlockMbt(
    input.targetMessageId,
    input.quote ?? "",
    input.range !== undefined,
    input.range?.start ?? 0,
    input.range?.end ?? 0,
    input.status ?? "open",
    input.content,
  );
}

/** Updates only the status header of a ` ```comment ` block, preserving target, quote, range, and content. */
export function withInlineCommentStatus(rawBody: string, status: InlineCommentStatus): string {
  return withInlineCommentStatusMbt(rawBody, status);
}

/**
 * Updates only the anchor metadata (`quote` / `range`) of a ` ```comment `
 * block, preserving `target`, `status`, and comment `content` verbatim.
 */
export function withInlineCommentAnchor(
  rawBody: string,
  update: {
    readonly quote?: string;
    readonly range?: InlineCommentRange;
    readonly clearRange?: boolean;
  },
): string {
  return withInlineCommentAnchorMbt(
    rawBody,
    update.quote !== undefined,
    update.quote ?? "",
    update.range !== undefined,
    update.range?.start ?? 0,
    update.range?.end ?? 0,
    Boolean(update.clearRange),
  );
}

export interface ChannelInlineCommentCreateRequest {
  readonly targetMessageId?: string;
  readonly quote: string;
  readonly contextBefore?: string;
  readonly contextAfter?: string;
  readonly body: string;
  readonly launch?: boolean;
  readonly wait?: boolean;
  readonly finalForExecutionId?: string;
}

export interface ChannelInlineCommentReplyRequest {
  readonly body: string;
  readonly launch?: boolean;
  readonly wait?: boolean;
  readonly finalForExecutionId?: string;
}

export interface ChannelInlineCommentUpdateRequest {
  readonly status: InlineCommentStatus;
  readonly note?: string;
  readonly finalForExecutionId?: string;
}

/**
 * Canonical chronological comparator for replies in an inline comment thread,
 * backed by Z3-proved `commentReplyOrderCmp` and shared by Hub and Web.
 */
export function compareInlineCommentReplyEntries(
  a: { readonly id: string; readonly sequence?: number; readonly sentAt?: string; readonly writing?: boolean },
  b: { readonly id: string; readonly sequence?: number; readonly sentAt?: string; readonly writing?: boolean },
): number {
  const aMs = a.sentAt ? Date.parse(a.sentAt) : Number.NaN;
  const bMs = b.sentAt ? Date.parse(b.sentAt) : Number.NaN;
  const prepared = prepareCommentReplyOrderMbt(
    a.id,
    Boolean(a.writing),
    typeof a.sequence === "number" && Number.isFinite(a.sequence),
    typeof a.sequence === "number" && Number.isFinite(a.sequence) ? a.sequence : 0,
    Number.isFinite(aMs),
    Number.isFinite(aMs) ? aMs : 0,
    b.id,
    Boolean(b.writing),
    typeof b.sequence === "number" && Number.isFinite(b.sequence),
    typeof b.sequence === "number" && Number.isFinite(b.sequence) ? b.sequence : 0,
    Number.isFinite(bMs),
    Number.isFinite(bMs) ? bMs : 0,
  );
  return commentReplyOrderCmp({
    aHasSeq: prepared.a_has_seq,
    aSeq: prepared.a_seq,
    aHasTime: prepared.a_has_time,
    aTimeMs: prepared.a_time_ms,
    bHasSeq: prepared.b_has_seq,
    bSeq: prepared.b_seq,
    bHasTime: prepared.b_has_time,
    bTimeMs: prepared.b_time_ms,
    idCmp: prepared.id_cmp as -1 | 0 | 1,
  });
}

export function parseChannelInlineCommentCreateRequest(
  raw: unknown,
): ChannelInlineCommentCreateRequest | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const json = parseChannelInlineCommentCreateRequestJsonMbt(encodeMbtSentinelJson(raw));
  if (json === undefined) return undefined;
  return unshieldLoneSurrogatesInValue(JSON.parse(json) as ChannelInlineCommentCreateRequest);
}

export function parseChannelInlineCommentReplyRequest(
  raw: unknown,
): ChannelInlineCommentReplyRequest | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const json = parseChannelInlineCommentReplyRequestJsonMbt(encodeMbtSentinelJson(raw));
  if (json === undefined) return undefined;
  return unshieldLoneSurrogatesInValue(JSON.parse(json) as ChannelInlineCommentReplyRequest);
}

export function parseChannelInlineCommentUpdateRequest(
  raw: unknown,
): ChannelInlineCommentUpdateRequest | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const json = parseChannelInlineCommentUpdateRequestJsonMbt(encodeMbtSentinelJson(raw));
  if (json === undefined) return undefined;
  return unshieldLoneSurrogatesInValue(JSON.parse(json) as ChannelInlineCommentUpdateRequest);
}

export interface CommentResolverCandidate {
  readonly id?: string;
  readonly label?: string;
  readonly agentName: string;
  readonly status?: unknown;
  readonly rest?: unknown;
}

export interface CommentAuthorMessageLike {
  readonly senderKind?: string;
  readonly senderInstanceId?: string;
  readonly author?: string;
}

export interface PageCommentReplySummary {
  readonly authorLabel: string;
  readonly body: string;
}

function toRawCandidates(instances: readonly CommentResolverCandidate[] | undefined) {
  return (instances ?? []).map((inst) => ({
    id: inst.id ?? "",
    label: inst.label ?? "",
    agent_name: inst.agentName,
    status: typeof inst.status === "string" ? inst.status : "",
    is_addressable: isAddressableAgentInstance(inst),
    is_live: isLiveAgentStatus(inst.status),
  }));
}

/**
 * Picks the single addressable Agent Instance in a Channel that should summarize
 * and crystallize a comment thread.
 */
export function selectCommentResolverAgent(input: {
  readonly instances: readonly CommentResolverCandidate[];
  readonly threadMessages?: readonly CommentAuthorMessageLike[];
  readonly targetMessage?: CommentAuthorMessageLike | null;
  readonly excludeInstanceId?: string | null;
}): string | null {
  const res = selectCommentResolverAgentMbt(
    toRawCandidates(input.instances),
    (input.threadMessages ?? []).map((m) => ({
      sender_kind: m.senderKind ?? "",
      sender_instance_id: m.senderInstanceId ?? "",
      author: m.author ?? "",
    })),
    Boolean(input.targetMessage),
    input.targetMessage?.senderKind ?? "",
    input.targetMessage?.senderInstanceId ?? "",
    input.targetMessage?.author ?? "",
    input.excludeInstanceId ?? "",
  );
  return res ?? null;
}

/**
 * Picks the single addressable Agent in a Page discussion or target Channel that
 * should summarize and crystallize conclusions into the Page.
 */
export function selectPageDiscussionResolver(input: {
  readonly instances?: readonly CommentResolverCandidate[];
  readonly listedAgents?: ReadonlyArray<{ readonly name: string; readonly status?: unknown }>;
  readonly excludeInstanceId?: string | null;
}): string | null {
  const res = selectPageDiscussionResolverMbt(
    toRawCandidates(input.instances),
    (input.listedAgents ?? []).map((agent) => ({
      name: agent.name,
      status: typeof agent.status === "string" ? agent.status : "",
      is_live: isLiveAgentStatus(agent.status),
    })),
    input.excludeInstanceId ?? "",
  );
  return res ?? null;
}

/** Formats the in-thread crystallization request for a Channel inline comment. */
export function formatChannelCommentResolveMessage(input: {
  readonly commentMessageId: string;
  readonly targetMessageId?: string;
  readonly quote?: string;
  readonly resolverAgentName?: string | null;
  readonly note?: string | null;
}): string {
  return formatChannelCommentResolveMessageMbt(
    input.commentMessageId,
    input.targetMessageId ?? "",
    input.quote ?? "",
    input.resolverAgentName ?? "",
    input.note ?? "",
  );
}

/** Formats the crystallization request sent into a Channel for an in-place Page comment. */
export function formatPageCommentResolveMessage(input: {
  readonly pageId: string;
  readonly blockId?: string | null;
  readonly quote?: string | null;
  readonly commentId: string;
  readonly body: string;
  readonly replies?: readonly PageCommentReplySummary[];
  readonly resolverAgentName?: string | null;
  readonly note?: string | null;
}): string {
  const replies = input.replies ?? [];
  return formatPageCommentResolveMessageMbt(
    input.pageId,
    input.blockId ?? "",
    input.quote ?? "",
    input.commentId,
    input.body,
    replies.map((r) => r.authorLabel),
    replies.map((r) => r.body),
    input.resolverAgentName ?? "",
    input.note ?? "",
  );
}

/** Formats the crystallization request sent into a linked Page discussion Channel. */
export function formatPageDiscussionResolveMessage(input: {
  readonly pageId: string;
  readonly blockId?: string | null;
  readonly quote?: string | null;
  readonly linkId: string;
  readonly resolverAgentName?: string | null;
  readonly note?: string | null;
}): string {
  return formatPageDiscussionResolveMessageMbt(
    input.pageId,
    input.blockId ?? "",
    input.quote ?? "",
    input.linkId,
    input.resolverAgentName ?? "",
    input.note ?? "",
  );
}

export interface ChannelInlineCommentCrystallizeRequest {
  readonly to?: string;
  readonly note?: string;
  readonly launch?: boolean;
  readonly wait?: boolean;
  readonly finalForExecutionId?: string;
}

export interface PageCommentCrystallizeRequest extends ChannelInlineCommentCrystallizeRequest {
  readonly channelId?: string;
}

export type PageDiscussionCrystallizeRequest = ChannelInlineCommentCrystallizeRequest;

export type ClassifiedCrystallizeTarget =
  | { readonly ok: true; readonly mode: "auto_delegate"; readonly resolverName?: undefined; readonly targetIsAutoOrUnaddressed: false }
  | { readonly ok: true; readonly mode: "self_crystallize"; readonly resolverName?: undefined; readonly targetIsAutoOrUnaddressed: false }
  | { readonly ok: true; readonly mode: "explicit_target"; readonly resolverName: string; readonly targetIsAutoOrUnaddressed: boolean }
  | { readonly ok: false; readonly error: string };

/**
 * Classifies an optional `to` target (`@claude:1`, `@auto`, `self`, etc.) for
 * `commentCrystallizeTransition` and determines whether summoning requires `launch: true`
 * using the canonical `summonMentions` grammar.
 */
export function classifyCrystallizeTarget(rawTo?: string): ClassifiedCrystallizeTarget {
  const res = classifyCrystallizeTargetMbt(rawTo !== undefined, rawTo ?? "");
  if (!res.ok) return { ok: false, error: res.error };
  if (res.mode === "auto_delegate") {
    return { ok: true, mode: "auto_delegate", targetIsAutoOrUnaddressed: false };
  }
  if (res.mode === "self_crystallize") {
    return { ok: true, mode: "self_crystallize", targetIsAutoOrUnaddressed: false };
  }
  const resolverName = res.resolver_name ?? "";
  const targetIsAutoOrUnaddressed = res.is_auto || summonMentions(`@${resolverName}`).length > 0;
  return {
    ok: true,
    mode: "explicit_target" as Exclude<CommentCrystallizeMode, "auto_delegate" | "self_crystallize">,
    resolverName,
    targetIsAutoOrUnaddressed,
  };
}

function parseCrystallizeBase(
  raw: unknown,
  disallowSelf: boolean,
  allowChannelId: boolean,
): PageCommentCrystallizeRequest | undefined {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const json = parseCrystallizeRequestJsonMbt(encodeMbtSentinelJson(raw), disallowSelf, allowChannelId);
  if (json === undefined) return undefined;
  return unshieldLoneSurrogatesInValue(JSON.parse(json) as PageCommentCrystallizeRequest);
}

export function parseChannelInlineCommentCrystallizeRequest(
  raw: unknown,
): ChannelInlineCommentCrystallizeRequest | undefined {
  return parseCrystallizeBase(raw, false, false);
}

export function parsePageCommentCrystallizeRequest(
  raw: unknown,
): PageCommentCrystallizeRequest | undefined {
  return parseCrystallizeBase(raw, false, true);
}

export function parsePageDiscussionCrystallizeRequest(
  raw: unknown,
): PageDiscussionCrystallizeRequest | undefined {
  return parseCrystallizeBase(raw, true, false);
}
