import { isPlainRecord } from "./plain-record.js";
import type { WorkingPresenceVerb } from "./working-presence.js";

/** Canonical separator inserted between adjacent storage chunks in the blockless document view. */
export const CHANNEL_DOCUMENT_SEPARATOR = "\n\n";

/**
 * Annotation namespace storing Phase 2 character-range Channel document comments
 * inside `data.message_annotations` (outside `channel_messages`, zero backfill).
 */
export const CHANNEL_DOCUMENT_COMMENT_NAMESPACE = "xmatrix.doc_comment.v1";

export type ChannelDocumentCommentStatus = "open" | "resolving" | "resolved";

export interface ChannelDocumentCommentReply {
  readonly id: string;
  readonly body: string;
  readonly authorLabel: string;
  readonly authorKind: "user" | "agent";
  readonly createdAt: string;
}

interface ChannelDocumentCommentFields {
  readonly quote: string;
  readonly body: string;
  readonly status: ChannelDocumentCommentStatus;
  readonly authorLabel: string;
  readonly authorKind: "user" | "agent";
  readonly createdAt: string;
  readonly resolvedAt?: string;
  readonly resolvedBy?: string;
  readonly replies: readonly ChannelDocumentCommentReply[];
}

export interface ChannelDocumentCommentPayload extends ChannelDocumentCommentFields {
  readonly charStart: number;
  readonly charEnd: number;
}

export interface ChannelDocumentCommentView extends ChannelDocumentCommentFields {
  readonly id: string;
  readonly docStart: number;
  readonly docEnd: number;
}

export interface ChannelDocumentCommentCreateRequest {
  readonly quote?: string;
  readonly docStart?: number;
  readonly docEnd?: number;
  readonly contextBefore?: string;
  readonly contextAfter?: string;
  readonly body: string;
}

export type ChannelDocumentCommentUpdateRequest =
  | { readonly action: "reply"; readonly body: string }
  | { readonly action: "resolving" }
  | { readonly action: "resolve" }
  | { readonly action: "reopen" };

export type ChannelOutlineHeadingLevel = 1 | 2 | 3;

export interface ChannelOutlineEntry {
  readonly level: ChannelOutlineHeadingLevel;
  readonly title: string;
  readonly messageId: string;
  readonly sequence: number;
  readonly position?: string;
  readonly headingIndexInMessage: number;
}

export interface ChannelOutlineResponse {
  readonly channelId: string;
  readonly entries: readonly ChannelOutlineEntry[];
}

export interface ChannelDocumentHeading {
  readonly level: 1 | 2 | 3 | 4 | 5 | 6;
  readonly title: string;
  /** 0-based UTF-16 character offset where this heading starts in the continuous document. */
  readonly docOffset: number;
  /** 0-based UTF-16 character offset where this heading line ends. */
  readonly docEnd: number;
}

export interface ChannelDocumentView {
  readonly channelId: string;
  /** Continuous Markdown text with all internal storage chunk boundaries hidden. */
  readonly text: string;
  /** Total UTF-16 character length of `text`. */
  readonly totalChars: number;
  /** True when older content exists before the current window. */
  readonly hasOlder: boolean;
  /** Legacy sequence cursor kept for rolling compatibility with older CLI builds. */
  readonly beforeCursor?: number;
  /** Canonical Base-62 position key for paging strictly before the earliest row in this window. */
  readonly beforePosition?: string;
  /** Tie-breaker block ID paired with `beforePosition` for `(position, messageId)` paging. */
  readonly beforeMessageId?: string;
  /** Earliest effective Base-62 position covered by this contiguous window. */
  readonly windowStartPosition?: string;
  /** Latest effective Base-62 position covered by this contiguous window. */
  readonly windowEndPosition?: string;
  /** Authoritative channel commit sequence head at the same PostgreSQL read snapshot. */
  readonly historyHeadSequence?: number;
  /** Authoritative channel content revision at the same PostgreSQL read snapshot. */
  readonly contentRevision?: number;
  /** Pure heading-tree outline projected directly from Markdown headings (zero separate storage). */
  readonly outline?: readonly ChannelDocumentHeading[];
}

export type ChannelDocumentPatchRequest =
  | {
      readonly mode: "patch";
      readonly oldText: string;
      readonly newText: string;
      readonly contextBefore?: string;
      readonly contextAfter?: string;
    }
  | {
      readonly mode: "insert_after";
      readonly anchorText: string;
      readonly text: string;
      readonly contextBefore?: string;
      readonly contextAfter?: string;
    }
  | {
      readonly mode: "append";
      readonly text: string;
    };

export interface ChannelDocumentPatchResponse {
  readonly ok: true;
  readonly mode: ChannelDocumentPatchRequest["mode"];
  /** Continuous-document UTF-16 start offset of the applied change. */
  readonly appliedStart: number;
  /** Continuous-document UTF-16 end offset after applying the change. */
  readonly appliedEnd: number;
  /** Resulting window character length. */
  readonly totalChars: number;
  /** Number of underlying storage chunks mutated (1 for single-chunk, >1 for cross-chunk merge). */
  readonly mutatedChunks: number;
}

export interface ChannelDocumentCursorRequest {
  readonly verb?: Extract<WorkingPresenceVerb, "reading" | "editing" | "writing">;
  /** Unique text excerpt in the continuous document to anchor the character cursor on. */
  readonly quote?: string;
  /** Optional 0-based UTF-16 character offset in the current continuous document window. */
  readonly docOffset?: number;
  /** Optional single-line sanitized activity summary. */
  readonly object?: string;
}

const VALID_DOC_CURSOR_VERBS = new Set(["reading", "editing", "writing"]);
const MAX_PATCH_TEXT_CHARS = 200_000;

function parseBoundedText(raw: unknown, maxLen: number, allowEmpty = false): string | undefined {
  if (typeof raw !== "string" || raw.length > maxLen) return undefined;
  if (!allowEmpty && raw.length === 0) return undefined;
  return raw;
}

function parsePatchContext(
  value: Record<string, unknown>,
): { readonly contextBefore?: string; readonly contextAfter?: string } | null {
  const before = value.contextBefore === undefined ? undefined : parseBoundedText(value.contextBefore, 2_000, true);
  const after = value.contextAfter === undefined ? undefined : parseBoundedText(value.contextAfter, 2_000, true);
  if ((value.contextBefore !== undefined && before === undefined) || (value.contextAfter !== undefined && after === undefined)) {
    return null;
  }
  return {
    ...(before !== undefined ? { contextBefore: before } : {}),
    ...(after !== undefined ? { contextAfter: after } : {}),
  };
}

export function parseChannelDocumentPatchRequest(value: unknown): ChannelDocumentPatchRequest | undefined {
  if (!isPlainRecord(value) || typeof value.mode !== "string") return undefined;
  if (value.mode === "patch") {
    const oldText = parseBoundedText(value.oldText, MAX_PATCH_TEXT_CHARS);
    const newText = parseBoundedText(value.newText, MAX_PATCH_TEXT_CHARS, true);
    const ctx = parsePatchContext(value);
    if (oldText === undefined || newText === undefined || !ctx) return undefined;
    return { mode: "patch", oldText, newText, ...ctx };
  }
  if (value.mode === "insert_after") {
    const anchorText = parseBoundedText(value.anchorText, MAX_PATCH_TEXT_CHARS);
    const text = parseBoundedText(value.text, MAX_PATCH_TEXT_CHARS);
    const ctx = parsePatchContext(value);
    if (anchorText === undefined || text === undefined || !ctx) return undefined;
    return { mode: "insert_after", anchorText, text, ...ctx };
  }
  if (value.mode === "append") {
    const text = parseBoundedText(value.text, MAX_PATCH_TEXT_CHARS);
    if (text === undefined || text.trim().length === 0) return undefined;
    return { mode: "append", text };
  }
  return undefined;
}

export function parseChannelDocumentCursorRequest(value: unknown): ChannelDocumentCursorRequest | undefined {
  if (!isPlainRecord(value)) return undefined;
  const verb = value.verb === undefined ? "reading" : value.verb;
  if (typeof verb !== "string" || !VALID_DOC_CURSOR_VERBS.has(verb)) return undefined;
  const quote = value.quote === undefined ? undefined : value.quote;
  if (quote !== undefined && (typeof quote !== "string" || quote.length === 0 || quote.length > 4_000)) {
    return undefined;
  }
  const docOffset = value.docOffset === undefined ? undefined : value.docOffset;
  if (docOffset !== undefined && (typeof docOffset !== "number" || !Number.isSafeInteger(docOffset) || docOffset < 0)) {
    return undefined;
  }
  if (quote === undefined && docOffset === undefined) return undefined;
  const object = value.object === undefined ? undefined : value.object;
  if (object !== undefined && (typeof object !== "string" || object.trim().length === 0 || object.length > 160)) {
    return undefined;
  }
  return {
    verb: verb as "reading" | "editing" | "writing",
    ...(quote !== undefined ? { quote } : {}),
    ...(docOffset !== undefined ? { docOffset } : {}),
    ...(object !== undefined ? { object: object.trim() } : {}),
  };
}

const MAX_DOC_COMMENT_BODY_CHARS = 16_000;
const MAX_DOC_COMMENT_QUOTE_CHARS = 500;
const MAX_DOC_COMMENT_REPLIES = 200;

function parseCommentAuthorKind(raw: unknown): "user" | "agent" {
  return raw === "agent" ? "agent" : "user";
}

function parseCommentReply(raw: unknown): ChannelDocumentCommentReply | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const id = parseBoundedText(raw.id, 128);
  const body = parseBoundedText(raw.body, MAX_DOC_COMMENT_BODY_CHARS);
  const authorLabel = parseBoundedText(raw.authorLabel, 160);
  const createdAt = parseBoundedText(raw.createdAt, 64);
  if (!id || !body || !authorLabel || !createdAt) return undefined;
  return {
    id,
    body,
    authorLabel,
    authorKind: parseCommentAuthorKind(raw.authorKind),
    createdAt,
  };
}

export function parseChannelDocumentCommentPayload(raw: unknown): ChannelDocumentCommentPayload | undefined {
  if (!isPlainRecord(raw)) return undefined;
  if (typeof raw.charStart !== "number" || !Number.isSafeInteger(raw.charStart) || raw.charStart < 0) {
    return undefined;
  }
  if (typeof raw.charEnd !== "number" || !Number.isSafeInteger(raw.charEnd) || raw.charEnd < raw.charStart) {
    return undefined;
  }
  const quote = parseBoundedText(raw.quote, MAX_DOC_COMMENT_QUOTE_CHARS, true);
  const body = parseBoundedText(raw.body, MAX_DOC_COMMENT_BODY_CHARS);
  const authorLabel = parseBoundedText(raw.authorLabel, 160);
  const createdAt = parseBoundedText(raw.createdAt, 64);
  const status = raw.status === "resolved"
    ? "resolved"
    : raw.status === "resolving"
      ? "resolving"
      : raw.status === "open"
        ? "open"
        : undefined;
  if (quote === undefined || !body || !authorLabel || !createdAt || !status) return undefined;
  const resolvedAt = raw.resolvedAt === undefined ? undefined : parseBoundedText(raw.resolvedAt, 64);
  const resolvedBy = raw.resolvedBy === undefined ? undefined : parseBoundedText(raw.resolvedBy, 160);
  const replies: ChannelDocumentCommentReply[] = [];
  if (Array.isArray(raw.replies)) {
    for (const item of raw.replies.slice(0, MAX_DOC_COMMENT_REPLIES)) {
      const parsed = parseCommentReply(item);
      if (parsed) replies.push(parsed);
    }
  }
  return {
    charStart: raw.charStart,
    charEnd: raw.charEnd,
    quote,
    body,
    status,
    authorLabel,
    authorKind: parseCommentAuthorKind(raw.authorKind),
    createdAt,
    ...(resolvedAt ? { resolvedAt } : {}),
    ...(resolvedBy ? { resolvedBy } : {}),
    replies,
  };
}

export function parseChannelDocumentCommentCreateRequest(
  value: unknown,
): ChannelDocumentCommentCreateRequest | undefined {
  if (!isPlainRecord(value)) return undefined;
  const body = parseBoundedText(value.body, MAX_DOC_COMMENT_BODY_CHARS);
  if (!body || !body.trim()) return undefined;
  const quote = value.quote === undefined ? undefined : parseBoundedText(value.quote, MAX_DOC_COMMENT_QUOTE_CHARS);
  if (value.quote !== undefined && !quote) return undefined;
  const docStart = value.docStart === undefined ? undefined : value.docStart;
  const docEnd = value.docEnd === undefined ? undefined : value.docEnd;
  if (docStart !== undefined && (typeof docStart !== "number" || !Number.isSafeInteger(docStart) || docStart < 0)) {
    return undefined;
  }
  if (docEnd !== undefined && (typeof docEnd !== "number" || !Number.isSafeInteger(docEnd) || docEnd < (docStart ?? 0))) {
    return undefined;
  }
  if (quote === undefined && docStart === undefined) return undefined;
  const ctx = parsePatchContext(value);
  if (!ctx) return undefined;
  return {
    ...(quote !== undefined ? { quote } : {}),
    ...(docStart !== undefined ? { docStart } : {}),
    ...(docEnd !== undefined ? { docEnd } : {}),
    ...ctx,
    body: body.trim(),
  };
}

export function parseChannelDocumentCommentUpdateRequest(
  value: unknown,
): ChannelDocumentCommentUpdateRequest | undefined {
  if (!isPlainRecord(value) || typeof value.action !== "string") return undefined;
  if (value.action === "resolve" || value.action === "resolving" || value.action === "reopen") {
    return { action: value.action };
  }
  if (value.action === "reply") {
    const body = parseBoundedText(value.body, MAX_DOC_COMMENT_BODY_CHARS);
    if (!body || !body.trim()) return undefined;
    return { action: "reply", body: body.trim() };
  }
  return undefined;
}

const FENCE_OPEN_RE = /^[ \t]{0,3}(`{3,}|~{3,})/u;
const ATX_HEADING_RE = /^[ \t]{0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*$/u;

/**
 * Projects a live hierarchical outline directly from Markdown ATX headings in
 * continuous document text, skipping fenced code blocks so shell/Python comments
 * never leak into the heading tree. Zero separate storage required.
 */
export function extractChannelDocumentOutline(text: string): ChannelDocumentHeading[] {
  if (!text) return [];
  const headings: ChannelDocumentHeading[] = [];
  let offset = 0;
  let activeFenceChar: string | null = null;
  let activeFenceLen = 0;

  while (offset <= text.length) {
    const newlineIdx = text.indexOf("\n", offset);
    const lineEnd = newlineIdx === -1 ? text.length : newlineIdx;
    const rawLine = text.slice(offset, lineEnd);
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;

    const fenceMatch = FENCE_OPEN_RE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1]!;
      const fenceChar = marker[0]!;
      if (activeFenceChar === null) {
        activeFenceChar = fenceChar;
        activeFenceLen = marker.length;
      } else if (fenceChar === activeFenceChar && marker.length >= activeFenceLen &&
          line.trim().length === marker.length) {
        activeFenceChar = null;
        activeFenceLen = 0;
      }
    } else if (activeFenceChar === null) {
      const headingMatch = ATX_HEADING_RE.exec(line);
      if (headingMatch) {
        const level = headingMatch[1]!.length as 1 | 2 | 3 | 4 | 5 | 6;
        const title = headingMatch[2]!.trim();
        if (title) {
          headings.push({
            level,
            title,
            docOffset: offset,
            docEnd: offset + line.length,
          });
        }
      }
    }

    if (newlineIdx === -1) break;
    offset = newlineIdx + 1;
  }
  return headings;
}

const INLINE_COMMENT_OR_NORN_FENCE_RE = /^[ \t]*```(?:comment|norn)\b/u;

/**
 * Strips common inline Markdown formatting from an ATX heading title so the
 * projected Table of Contents reads like rendered prose while preserving code
 * identifiers (including underscores inside snake_case names).
 */
export function plainOutlineHeadingText(raw: string): string {
  return raw
    .replace(/!\[([^[\]]*)\]\([^()]*\)/gu, "$1")
    .replace(/\[([^[\]]+)\]\([^()]*\)/gu, "$1")
    .replace(/`([^`]+)`/gu, "$1")
    .replace(/\*\*([^*]+)\*\*/gu, "$1")
    .replace(/__([^_]+)__/gu, "$1")
    .replace(/~~([^~]+)~~/gu, "$1")
    .replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,!?:;]|$)/gu, "$1$2")
    .replace(/\s+/gu, " ")
    .trim();
}

/**
 * True when a raw Channel message body + metadata may contribute headings to
 * the projected Table of Contents (skipping empty bodies, inline comment/norn
 * fences, system facts, events, and channel activity rows).
 */
export function isOutlineEligibleChannelBody(
  body: string,
  metadata?: Record<string, unknown> | null,
): boolean {
  if (!body || !body.includes("#")) return false;
  if (INLINE_COMMENT_OR_NORN_FENCE_RE.test(body)) return false;
  if (metadata && isPlainRecord(metadata)) {
    if (metadata.provenance === "system_fact" || metadata.isEvent === true) return false;
    if (isPlainRecord(metadata.channelActivity)) return false;
  }
  return true;
}
