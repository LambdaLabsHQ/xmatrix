import { commentReplyOrderCmp } from "@xmatrix/core-mbt";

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

function parseDeliveryBodyFields(obj: Record<string, unknown>): ChannelInlineCommentReplyRequest | undefined {
  const body = optionalTrimmedString(obj.body, MAX_INLINE_COMMENT_BODY_CHARS);
  if (!body) return undefined;
  const launch = optionalBoolean(obj.launch);
  if (launch === null) return undefined;
  const wait = optionalBoolean(obj.wait);
  if (wait === null) return undefined;
  const finalForExecutionId = optionalTrimmedString(obj.finalForExecutionId, 200);
  if (finalForExecutionId === null) return undefined;
  return {
    body,
    ...(launch !== undefined ? { launch } : {}),
    ...(wait !== undefined ? { wait } : {}),
    ...(finalForExecutionId ? { finalForExecutionId } : {}),
  };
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
