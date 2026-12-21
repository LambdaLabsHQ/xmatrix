import { commentReplyOrderCmp, type CommentCrystallizeMode } from "@xmatrix/core-mbt";
import { isAddressableAgentInstance, isLiveAgentStatus } from "./authority-foundation.js";
import { summonMentions } from "./agent-invocation-selection.js";
import { pageReferenceToken } from "./page-markdown.js";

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
const MAX_INLINE_COMMENT_BODY_CHARS = 16_000;
const MAX_INLINE_COMMENT_CONTEXT_CHARS = 400;

const LEADING_COMMENT_FENCE_RE = /^```comment[ \t]*\r?\n([\s\S]*?)\r?\n```(?:[ \t]*\r?\n|$)/u;
const COMMENT_RANGE_RE = /^(\d+):(\d+)$/u;

export function sanitizeInlineCommentQuote(raw: string): string {
  const collapsed = raw.replace(/\s+/gu, " ").replace(/`+/gu, "'").trim();
  if (collapsed.length <= MAX_INLINE_COMMENT_QUOTE_CHARS) return collapsed;
  return `${collapsed.slice(0, MAX_INLINE_COMMENT_QUOTE_CHARS - 1).trimEnd()}…`;
}

function parseAnchorRange(value: string): InlineCommentRange | undefined {
  const match = COMMENT_RANGE_RE.exec(value);
  if (!match) return undefined;
  const start = Number(match[1]);
  const end = Number(match[2]);
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && end > start
    ? { start, end }
    : undefined;
}

/**
 * Parses a Channel block body starting with a ` ```comment ` header into a
 * typed inline comment descriptor, or returns `null` for ordinary blocks.
 */
export function parseInlineCommentBlock(body: string | undefined): ParsedInlineCommentBlock | null {
  if (!body || !body.startsWith("```comment")) return null;
  const match = LEADING_COMMENT_FENCE_RE.exec(body);
  if (!match) return null;
  const headerText = match[1] ?? "";
  let targetMessageId = "";
  let quote = "";
  let range: InlineCommentRange | undefined;
  let status: InlineCommentStatus = "open";

  for (const rawLine of headerText.split(/\r?\n/u)) {
    const colon = rawLine.indexOf(":");
    if (colon <= 0) continue;
    const key = rawLine.slice(0, colon).trim().toLowerCase();
    const value = rawLine.slice(colon + 1).trim();
    if (key === "target") targetMessageId = value;
    else if (key === "quote") quote = value;
    else if (key === "range") range = parseAnchorRange(value);
    else if (key === "status" && (value === "open" || value === "resolving" || value === "resolved")) {
      status = value;
    }
  }

  if (!targetMessageId) return null;
  const content = body.slice(match[0].length).replace(/^\r?\n+/u, "");
  return {
    targetMessageId,
    quote,
    ...(range ? { range } : {}),
    status,
    content,
  };
}

/** Formats a Channel inline comment block body with canonical ` ```comment ` header. */
export function formatInlineCommentBlock(input: {
  readonly targetMessageId: string;
  readonly quote?: string;
  readonly range?: InlineCommentRange;
  readonly status?: InlineCommentStatus;
  readonly content: string;
}): string {
  const target = input.targetMessageId.trim();
  const quote = input.quote ? sanitizeInlineCommentQuote(input.quote) : "";
  const status = input.status ?? "open";
  const headerLines = [`target: ${target}`];
  if (quote) headerLines.push(`quote: ${quote}`);
  if (input.range && input.range.end > input.range.start) {
    headerLines.push(`range: ${input.range.start}:${input.range.end}`);
  }
  if (status === "resolving" || status === "resolved") headerLines.push(`status: ${status}`);
  const body = input.content.trim();
  const fence = `\`\`\`comment\n${headerLines.join("\n")}\n\`\`\``;
  return body ? `${fence}\n${body}` : fence;
}

/** Updates only the status header of a ` ```comment ` block, preserving target, quote, range, and content. */
export function withInlineCommentStatus(rawBody: string, status: InlineCommentStatus): string {
  const parsed = parseInlineCommentBlock(rawBody);
  if (!parsed) return rawBody;
  return formatInlineCommentBlock({
    targetMessageId: parsed.targetMessageId,
    quote: parsed.quote,
    range: parsed.range,
    status,
    content: parsed.content,
  });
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
  const parsed = parseInlineCommentBlock(rawBody);
  if (!parsed) return rawBody;
  return formatInlineCommentBlock({
    targetMessageId: parsed.targetMessageId,
    quote: update.quote !== undefined ? update.quote : parsed.quote,
    range: update.clearRange ? undefined : (update.range ?? parsed.range),
    status: parsed.status,
    content: parsed.content,
  });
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

function asPlainRecord(raw: unknown): Record<string, unknown> | undefined {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : undefined;
}

function optionalTrimmedString(raw: unknown, maxLen: number): string | undefined | null {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > maxLen) return null;
  return trimmed;
}

function optionalRawString(raw: unknown, maxLen: number): string | undefined | null {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "string") return null;
  if (!raw.length) return undefined;
  if (raw.length > maxLen) return null;
  return raw;
}

function optionalBoolean(raw: unknown): boolean | undefined | null {
  if (raw === undefined) return undefined;
  return typeof raw === "boolean" ? raw : null;
}

/**
 * Canonical chronological comparator for replies in an inline comment thread,
 * backed by Z3-proved `commentReplyOrderCmp` and shared by Hub and Web.
 */
export function compareInlineCommentReplyEntries(
  a: { readonly id: string; readonly sequence?: number; readonly sentAt?: string; readonly writing?: boolean },
  b: { readonly id: string; readonly sequence?: number; readonly sentAt?: string; readonly writing?: boolean },
): number {
  const aHasSeq = !a.writing && typeof a.sequence === "number" && Number.isFinite(a.sequence) && a.sequence > 0;
  const bHasSeq = !b.writing && typeof b.sequence === "number" && Number.isFinite(b.sequence) && b.sequence > 0;
  const aMs = a.sentAt ? Date.parse(a.sentAt) : Number.NaN;
  const bMs = b.sentAt ? Date.parse(b.sentAt) : Number.NaN;
  const idCmp: -1 | 0 | 1 = a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  return commentReplyOrderCmp({
    aHasSeq,
    aSeq: aHasSeq ? a.sequence! : 0,
    aHasTime: Number.isFinite(aMs),
    aTimeMs: Number.isFinite(aMs) ? aMs : 0,
    bHasSeq,
    bSeq: bHasSeq ? b.sequence! : 0,
    bHasTime: Number.isFinite(bMs),
    bTimeMs: Number.isFinite(bMs) ? bMs : 0,
    idCmp,
  });
}

function parseOptionalDeliveryFlags(obj: Record<string, unknown>): {
  readonly launch?: boolean;
  readonly wait?: boolean;
  readonly finalForExecutionId?: string;
} | undefined {
  const launch = optionalBoolean(obj.launch);
  if (launch === null) return undefined;
  const wait = optionalBoolean(obj.wait);
  if (wait === null) return undefined;
  const finalForExecutionId = optionalTrimmedString(obj.finalForExecutionId, 200);
  if (finalForExecutionId === null) return undefined;
  return {
    ...(launch !== undefined ? { launch } : {}),
    ...(wait !== undefined ? { wait } : {}),
    ...(finalForExecutionId ? { finalForExecutionId } : {}),
  };
}

function parseDeliveryBodyFields(obj: Record<string, unknown>): ChannelInlineCommentReplyRequest | undefined {
  const body = optionalTrimmedString(obj.body, MAX_INLINE_COMMENT_BODY_CHARS);
  if (!body) return undefined;
  const flags = parseOptionalDeliveryFlags(obj);
  return flags ? { body, ...flags } : undefined;
}

export function parseChannelInlineCommentCreateRequest(
  raw: unknown,
): ChannelInlineCommentCreateRequest | undefined {
  const obj = asPlainRecord(raw);
  if (!obj) return undefined;
  const delivery = parseDeliveryBodyFields(obj);
  if (!delivery) return undefined;
  const targetMessageId = optionalTrimmedString(obj.targetMessageId, 200);
  if (targetMessageId === null) return undefined;
  const quote = optionalRawString(obj.quote, MAX_INLINE_COMMENT_QUOTE_CHARS * 4);
  if (!quote || !quote.trim()) return undefined;
  const contextBefore = optionalRawString(obj.contextBefore, MAX_INLINE_COMMENT_CONTEXT_CHARS);
  if (contextBefore === null) return undefined;
  const contextAfter = optionalRawString(obj.contextAfter, MAX_INLINE_COMMENT_CONTEXT_CHARS);
  if (contextAfter === null) return undefined;
  return {
    ...(targetMessageId ? { targetMessageId } : {}),
    quote,
    ...(contextBefore ? { contextBefore } : {}),
    ...(contextAfter ? { contextAfter } : {}),
    ...delivery,
  };
}

export function parseChannelInlineCommentReplyRequest(
  raw: unknown,
): ChannelInlineCommentReplyRequest | undefined {
  const obj = asPlainRecord(raw);
  return obj ? parseDeliveryBodyFields(obj) : undefined;
}

export function parseChannelInlineCommentUpdateRequest(
  raw: unknown,
): ChannelInlineCommentUpdateRequest | undefined {
  const obj = asPlainRecord(raw);
  if (!obj) return undefined;
  const status = obj.status;
  if (status !== "open" && status !== "resolving" && status !== "resolved") {
    return undefined;
  }
  const note = optionalTrimmedString(obj.note, MAX_INLINE_COMMENT_BODY_CHARS);
  if (note === null) return undefined;
  const finalForExecutionId = optionalTrimmedString(obj.finalForExecutionId, 200);
  if (finalForExecutionId === null) return undefined;
  return {
    status,
    ...(note ? { note } : {}),
    ...(finalForExecutionId ? { finalForExecutionId } : {}),
  };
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

function candidateMentionName(candidate: CommentResolverCandidate): string {
  return (candidate.label || candidate.agentName).trim();
}

function matchAuthorCandidate(
  message: CommentAuthorMessageLike | null | undefined,
  addressable: readonly CommentResolverCandidate[],
): CommentResolverCandidate | undefined {
  if (!message) return undefined;
  const instanceId = message.senderInstanceId?.trim();
  if (instanceId) {
    const byId = addressable.find((inst) => inst.id && inst.id === instanceId);
    if (byId) return byId;
  }
  if (message.senderKind === "agent" && message.author?.trim()) {
    const authorLower = message.author.trim().toLowerCase();
    return addressable.find((inst) => candidateMentionName(inst).toLowerCase() === authorLower);
  }
  return undefined;
}

function addressableResolverCandidates(
  instances: readonly CommentResolverCandidate[] | undefined,
  excludeInstanceId?: string | null,
): readonly CommentResolverCandidate[] {
  const excluded = excludeInstanceId?.trim() || "";
  return (instances ?? []).filter(
    (inst) =>
      (!excluded || inst.id !== excluded)
      && isAddressableAgentInstance(inst)
      && candidateMentionName(inst).length > 0,
  );
}

function pickBestAddressableResolver(addressable: readonly CommentResolverCandidate[]): string | null {
  if (addressable.length === 0) return null;
  const idleLive = addressable.find((inst) => inst.status === "idle" || inst.status === "online");
  if (idleLive) return candidateMentionName(idleLive);
  const anyLive = addressable.find((inst) => isLiveAgentStatus(inst.status));
  if (anyLive) return candidateMentionName(anyLive);
  return candidateMentionName(addressable[0]!);
}

/**
 * Picks the single addressable Agent Instance in a Channel that should summarize
 * and crystallize a comment thread:
 * 1. Most recent addressable Agent that participated in the comment thread;
 * 2. Addressable Agent that authored the anchored target block;
 * 3. Idle/online live addressable Agent, else any live addressable Agent, else resting;
 * 4. `null` when none is available (caller falls back to `@auto`).
 * Pass `excludeInstanceId` when an Agent initiates crystallization to prefer peer resolvers.
 */
export function selectCommentResolverAgent(input: {
  readonly instances: readonly CommentResolverCandidate[];
  readonly threadMessages?: readonly CommentAuthorMessageLike[];
  readonly targetMessage?: CommentAuthorMessageLike | null;
  readonly excludeInstanceId?: string | null;
}): string | null {
  const addressable = addressableResolverCandidates(input.instances, input.excludeInstanceId);
  if (addressable.length === 0) return null;

  const threadMessages = input.threadMessages ?? [];
  for (let i = threadMessages.length - 1; i >= 0; i -= 1) {
    const matched = matchAuthorCandidate(threadMessages[i], addressable);
    if (matched) return candidateMentionName(matched);
  }

  const targetMatched = matchAuthorCandidate(input.targetMessage, addressable);
  if (targetMatched) return candidateMentionName(targetMatched);

  return pickBestAddressableResolver(addressable);
}

/**
 * Picks the single addressable Agent in a Page discussion or target Channel that
 * should summarize and crystallize conclusions into the Page:
 * idle live first, then busy live, then resting addressable, else `null` (`@auto`).
 */
export function selectPageDiscussionResolver(input: {
  readonly instances?: readonly CommentResolverCandidate[];
  readonly listedAgents?: ReadonlyArray<{ readonly name: string; readonly status?: unknown }>;
  readonly excludeInstanceId?: string | null;
}): string | null {
  const fromInstances = pickBestAddressableResolver(
    addressableResolverCandidates(input.instances, input.excludeInstanceId),
  );
  if (fromInstances) return fromInstances;

  const listed = (input.listedAgents ?? []).filter((agent) => agent.name.trim().length > 0);
  const idleListed = listed.find((agent) => agent.status === "idle" || agent.status === "online");
  if (idleListed) return idleListed.name.trim();
  const liveListed = listed.find((agent) => isLiveAgentStatus(agent.status));
  return liveListed ? liveListed.name.trim() : null;
}

function appendOptionalCrystallizeNote(base: string, note?: string | null): string {
  const trimmed = note?.trim();
  return trimmed ? `${base}\n\n补充说明：${trimmed}` : base;
}

function formatResolverMention(resolverAgentName?: string | null): string {
  const cleaned = resolverAgentName?.trim().replace(/^[@＠]+/u, "") ?? "";
  return cleaned ? `@${cleaned}` : "@auto";
}

function formatQuoteSuffix(rawQuote?: string | null, sanitize = false): string {
  if (!rawQuote) return "";
  const text = sanitize ? sanitizeInlineCommentQuote(rawQuote) : rawQuote.replace(/\s+/gu, " ").trim();
  return text ? `（围绕「${text}」）` : "";
}

/** Formats the in-thread crystallization request for a Channel inline comment. */
export function formatChannelCommentResolveMessage(input: {
  readonly commentMessageId: string;
  readonly targetMessageId?: string;
  readonly quote?: string;
  readonly resolverAgentName?: string | null;
  readonly note?: string | null;
}): string {
  const targetId = input.targetMessageId?.trim();
  const targetPart = targetId ? `原块 \`${targetId}\`` : "原段正文";
  const base = `${formatResolverMention(input.resolverAgentName)} 发起解决：请总结这条评论讨论${formatQuoteSuffix(input.quote, true)}，将结论结晶写入相关页面（如有）并按需更新${targetPart}，并在原评论串 \`${input.commentMessageId.trim()}\` 回复说明改动位置（如有改动可附 \`#doc:<id>\` / \`#section:<slug>\` / \`page:<id>#<section>\` 引用），完成后将评论块 \`${input.commentMessageId.trim()}\` 标记为 \`status: resolved\`。`;
  return appendOptionalCrystallizeNote(base, input.note);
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
  const targetRef = pageReferenceToken(input.pageId, input.blockId || null);
  const threadLines = (input.replies ?? []).map((reply) => `- ${reply.authorLabel}: ${reply.body.trim()}`);
  const header = `${formatResolverMention(input.resolverAgentName)} 发起解决：请结合这条页面原位评论${formatQuoteSuffix(input.quote)}「${input.body.trim()}」将结论结晶写入 ${targetRef}，并在原评论串回复说明改动位置，写完后将该评论标记为已解决（comment: ${input.commentId.trim()}）。`;
  const withReplies = threadLines.length > 0 ? `${header}\n\n原位回复：\n${threadLines.join("\n")}` : header;
  return appendOptionalCrystallizeNote(withReplies, input.note);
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
  const pageRef = pageReferenceToken(input.pageId, input.blockId || null);
  const base = `${formatResolverMention(input.resolverAgentName)} 发起解决：请总结这段讨论${formatQuoteSuffix(input.quote)}，将结论结晶写入 ${pageRef}，写完后标记该讨论已解决（link: ${input.linkId.trim()}）。`;
  return appendOptionalCrystallizeNote(base, input.note);
}

const CRYSTALLIZE_TARGET_RE = /^[\p{L}\p{N}_.:-]+$/u;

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
  if (rawTo === undefined || rawTo.trim() === "") {
    return { ok: true, mode: "auto_delegate", targetIsAutoOrUnaddressed: false };
  }
  const normalized = rawTo.trim().replace(/^[@＠]+/u, "");
  if (!normalized || normalized.length > 120 || !CRYSTALLIZE_TARGET_RE.test(normalized)) {
    return { ok: false, error: "Invalid crystallize target; pass @agent:instance, @auto, or self." };
  }
  if (normalized.toLowerCase() === "self") {
    return { ok: true, mode: "self_crystallize", targetIsAutoOrUnaddressed: false };
  }
  const targetIsAutoOrUnaddressed = normalized.toLowerCase() === "auto"
    || summonMentions(`@${normalized}`).length > 0;
  return {
    ok: true,
    mode: "explicit_target" as Exclude<CommentCrystallizeMode, "auto_delegate" | "self_crystallize">,
    resolverName: normalized,
    targetIsAutoOrUnaddressed,
  };
}

function parseCommonCrystallizeFields(
  obj: Record<string, unknown>,
): ChannelInlineCommentCrystallizeRequest | undefined {
  const to = optionalTrimmedString(obj.to, 128);
  if (to === null) return undefined;
  if (to !== undefined && !classifyCrystallizeTarget(to).ok) return undefined;
  const note = optionalTrimmedString(obj.note, MAX_INLINE_COMMENT_BODY_CHARS);
  if (note === null) return undefined;
  const flags = parseOptionalDeliveryFlags(obj);
  if (!flags) return undefined;
  return {
    ...(to !== undefined ? { to } : {}),
    ...(note !== undefined ? { note } : {}),
    ...flags,
  };
}

function parseCrystallizeBase(
  raw: unknown,
  opts?: { readonly disallowSelf?: boolean; readonly allowChannelId?: boolean },
): PageCommentCrystallizeRequest | undefined {
  if (raw === undefined || raw === null) return {};
  const obj = asPlainRecord(raw);
  if (!obj) return undefined;
  const common = parseCommonCrystallizeFields(obj);
  if (!common) return undefined;
  if (opts?.disallowSelf && common.to) {
    const classified = classifyCrystallizeTarget(common.to);
    if (classified.ok && classified.mode === "self_crystallize") return undefined;
  }
  if (!opts?.allowChannelId) return common;
  const channelId = optionalTrimmedString(obj.channelId, 200);
  if (channelId === null) return undefined;
  return channelId !== undefined ? { ...common, channelId } : common;
}

export function parseChannelInlineCommentCrystallizeRequest(
  raw: unknown,
): ChannelInlineCommentCrystallizeRequest | undefined {
  return parseCrystallizeBase(raw);
}

export function parsePageCommentCrystallizeRequest(
  raw: unknown,
): PageCommentCrystallizeRequest | undefined {
  return parseCrystallizeBase(raw, { allowChannelId: true });
}

export function parsePageDiscussionCrystallizeRequest(
  raw: unknown,
): PageDiscussionCrystallizeRequest | undefined {
  return parseCrystallizeBase(raw, { disallowSelf: true });
}
