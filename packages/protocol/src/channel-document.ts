import { isPlainRecord } from "./plain-record.js";
import type { WorkingPresenceVerb } from "./working-presence.js";

/** Canonical separator inserted between adjacent storage chunks in the blockless document view. */
export const CHANNEL_DOCUMENT_SEPARATOR = "\n\n";

export interface ChannelDocumentView {
  readonly channelId: string;
  /** Continuous Markdown text with all internal storage chunk boundaries hidden. */
  readonly text: string;
  /** Total UTF-16 character length of `text`. */
  readonly totalChars: number;
  /** True when older content exists before the current window. */
  readonly hasOlder: boolean;
  /** Opaque cursor token for paging earlier text without exposing message IDs. */
  readonly beforeCursor?: number;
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
