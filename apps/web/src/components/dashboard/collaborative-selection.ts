import {
  commentAstRunMapRange,
  commentBlockSlotDecision,
  commentInlineCodeRawSpan,
  readingSelectionPhase,
  selectionNormalizeSpan,
} from "@xmatrix/core-mbt";
import type { BlockRevisionKind } from "@xmatrix/protocol";

/**
 * Pure helpers for rendering Google Docs-style remote collaborator text selections
 * on Channel prose blocks and Pages documents:
 * - Highlights ONLY when `selectionStart < selectionEnd` (active range selection).
 * - Uses a ~22% translucent tint of the collaborator's cursor color so foreground
 *   text remains 100% opaque and crisp.
 * - Normal typing / appending (`selectionStart === selectionEnd` or omitted) produces
 *   zero highlight nodes.
 */

export const COLLABORATIVE_SELECTION_ALPHA = 0.22;
/** Softer translucent tint for transient Agent reading ("思考框选") highlights. */
export const READING_SELECTION_ALPHA = 0.15;
/** Subtle translucent tint for unreduced cross-author human co-edit insertions. */
export const COEDIT_TRACE_ALPHA = 0.12;
/** Crisp author-colored underline alpha for unreduced cross-author human co-edit insertions. */
export const COEDIT_TRACE_UNDERLINE_ALPHA = 0.65;
/** Custom HAST element tag injected directly beneath a highlighted block for in-flow comments. */
export const INLINE_COMMENT_SLOT_TAG = "xmatrix-comment-slot";

/** Warm gold paper tint for text passages with an open inline comment. */
export const REDUCTION_ANCHOR_ALPHA = 0.13;
/** Slightly richer warm gold tint while the passage's comment popover is open. */
export const REDUCTION_ANCHOR_ACTIVE_ALPHA = 0.23;
/** Crisp warm gold underline alpha for open inline comment anchor passages. */
export const REDUCTION_ANCHOR_UNDERLINE_ALPHA = 0.64;
/** Google-Docs warm gold color for open inline comment highlights. */
export const REDUCTION_ANCHOR_COLOR = "#f2b632";
/** Total dwell window (ms) before a transient reading highlight fades out cleanly. */
export const READING_SELECTION_DURATION_MS = 6_000;
/** Smooth fade-out tail (ms) at the end of the reading dwell window. */
export const READING_SELECTION_FADE_MS = 650;

export interface CollaborativeSelectionRange {
  readonly start: number;
  readonly end: number;
  readonly color: string;
  readonly actorId?: string;
  readonly actorKind?: "agent" | "user";
  readonly label?: string;
  /**
   * - `"reading"`: gentler 15% tint, `data-reading-selection="true"`, and smooth fade-out.
   * - `"coedit"`: subtle 12% author tint + underline for unreduced cross-author human insertions.
   * - `"anchor"`: warm gold highlight marking a passage with an open inline comment.
   */
  readonly kind?: "selection" | "reading" | "coedit" | "anchor";
  /** For `"anchor"` ranges: comment message ID (or `"__draft__"`) attached to this span. */
  readonly commentId?: string;
  /** For `"anchor"` ranges: whether this comment popover is currently open/focused. */
  readonly active?: boolean;
  /** True during the fade-out tail of a transient reading selection. */
  readonly fading?: boolean;
}

export interface CoEditActorIdentity {
  readonly kind?: string;
  readonly userId?: string;
  readonly identityId?: string;
  readonly instanceId?: string;
  readonly label?: string;
  readonly agentName?: string;
}

export interface CoEditBlockAuthorInfo {
  readonly senderKind?: "agent" | "app" | "user" | "system";
  readonly senderId?: string;
  readonly senderInstanceId?: string;
  readonly author?: string;
  readonly editedAt?: string;
  readonly editedBy?: CoEditActorIdentity;
}

function normalizeUserActorId(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  return trimmed.startsWith("user:") ? trimmed.slice("user:".length).trim() : trimmed;
}

function normalizeActorLabel(raw: string | undefined): string {
  return (raw ?? "").trim().toLowerCase();
}

/**
 * True when two `editedBy` descriptors identify the same human collaborator.
 * Used to keep a single pre-edit baseline across consecutive Yjs/save flushes
 * while a human is inserting an inline question or critique into someone else's block.
 */
export function isSameHumanEditor(
  a: CoEditActorIdentity | undefined,
  b: CoEditActorIdentity | undefined,
): boolean {
  if (!a || !b || a.kind !== "user" || b.kind !== "user") return false;
  const idA = normalizeUserActorId(a.userId || a.identityId);
  const idB = normalizeUserActorId(b.userId || b.identityId);
  if (idA && idB) return idA === idB;
  const labelA = normalizeActorLabel(a.label);
  const labelB = normalizeActorLabel(b.label);
  return Boolean(labelA && labelB && labelA === labelB);
}

/**
 * True when a block's latest edit was made by a human (`editedBy.kind === "user"`)
 * who is NOT the original creator of the block (e.g. a human inserting an inline
 * question into an Agent's block or another human's block).
 *
 * Self-edits and Agent crystallization edits return `false` so settled prose stays
 * pure black with zero stray highlighting.
 */
export function isPendingHumanCoEdit(block: CoEditBlockAuthorInfo): boolean {
  if (!block.editedAt || !block.editedBy) return false;
  if (block.editedBy.kind !== "user") return false;
  if (block.senderKind === "agent") return true;
  if (block.senderKind !== "user") return false;
  const senderUserId = normalizeUserActorId(block.senderId);
  const editorUserId = normalizeUserActorId(block.editedBy.userId || block.editedBy.identityId);
  if (senderUserId && editorUserId) return senderUserId !== editorUserId;
  const senderLabel = normalizeActorLabel(block.author);
  const editorLabel = normalizeActorLabel(block.editedBy.label);
  if (senderLabel && editorLabel) return senderLabel !== editorLabel;
  return false;
}

interface TextSpan {
  readonly start: number;
  readonly end: number;
}

interface IndexedLine {
  readonly text: string;
  readonly trimmed: string;
  readonly start: number;
  readonly end: number;
}

function trimNonWhitespaceSpan(source: string, start: number, end: number): TextSpan | null {
  let s = Math.max(0, start);
  let e = Math.min(source.length, end);
  while (s < e && /\s/u.test(source[s]!)) s += 1;
  while (e > s && /\s/u.test(source[e - 1]!)) e -= 1;
  return s < e ? { start: s, end: e } : null;
}

function splitIndexedLines(text: string, baseOffset: number): IndexedLine[] {
  const lines: IndexedLine[] = [];
  let cursor = 0;
  while (cursor <= text.length) {
    const nl = text.indexOf("\n", cursor);
    const end = nl < 0 ? text.length : nl;
    const lineText = text.slice(cursor, end);
    lines.push({
      text: lineText,
      trimmed: lineText.trim(),
      start: baseOffset + cursor,
      end: baseOffset + end,
    });
    if (nl < 0) break;
    cursor = nl + 1;
  }
  return lines;
}

/**
 * Computes UTF-16 surrogate-pair-safe common prefix and suffix lengths between
 * `before` and `after` in O(n) time.
 */
export function commonAffixLengths(
  before: string,
  after: string,
): { readonly prefix: number; readonly suffix: number } {
  const minLen = Math.min(before.length, after.length);
  let prefix = 0;
  while (prefix < minLen && before.charCodeAt(prefix) === after.charCodeAt(prefix)) {
    prefix += 1;
  }
  if (prefix > 0 && prefix < after.length) {
    const code = after.charCodeAt(prefix);
    if (code >= 0xdc00 && code <= 0xdfff) prefix -= 1;
  }

  let suffix = 0;
  const maxSuffix = minLen - prefix;
  while (
    suffix < maxSuffix &&
    before.charCodeAt(before.length - 1 - suffix) === after.charCodeAt(after.length - 1 - suffix)
  ) {
    suffix += 1;
  }
  if (suffix > 0 && after.length - suffix < after.length) {
    const code = after.charCodeAt(after.length - suffix);
    if (code >= 0xdc00 && code <= 0xdfff) suffix -= 1;
  }
  return { prefix, suffix };
}

function inlineInsertedSpan(prevLine: string, currLine: IndexedLine, fullBody: string): TextSpan | null {
  const { prefix, suffix } = commonAffixLengths(prevLine, currLine.text);
  const endInLine = currLine.text.length - suffix;
  if (endInLine <= prefix) return null;
  return trimNonWhitespaceSpan(fullBody, currLine.start + prefix, currLine.start + endInLine);
}

/**
 * Extracts exact raw Markdown `[start, end)` spans newly inserted or modified in
 * `currentBody` relative to `previousBody`, ignoring pure deletions and whitespace-only
 * Markdown canonicalization (such as blank lines added around lists by ProseMirror).
 */
export function extractCoEditInsertedRanges(
  previousBody: string | undefined,
  currentBody: string,
): TextSpan[] {
  if (!previousBody || !currentBody || previousBody === currentBody) return [];
  if (previousBody.trim().length === 0) return [];

  const { prefix, suffix } = commonAffixLengths(previousBody, currentBody);

  const currMidEnd = currentBody.length - suffix;
  const prevMidEnd = previousBody.length - suffix;
  if (currMidEnd <= prefix) return [];

  const prevMid = previousBody.slice(prefix, prevMidEnd);
  const currMid = currentBody.slice(prefix, currMidEnd);

  // Fast path: clean single-point insertion (no removed text in the middle).
  if (prevMid.length === 0) {
    const single = trimNonWhitespaceSpan(currentBody, prefix, currMidEnd);
    return single ? [single] : [];
  }

  const prevLines = splitIndexedLines(prevMid, prefix);
  const currLines = splitIndexedLines(currMid, prefix);

  // Guard quadratic LCS on unusually large full-block rewrites.
  if (prevLines.length * currLines.length > 160_000) {
    const fallback = trimNonWhitespaceSpan(currentBody, prefix, currMidEnd);
    return fallback ? [fallback] : [];
  }

  const prevNonEmpty = prevLines.filter((line) => line.trimmed.length > 0);
  const currNonEmpty = currLines.filter((line) => line.trimmed.length > 0);
  if (currNonEmpty.length === 0) return [];

  const n = prevNonEmpty.length;
  const m = currNonEmpty.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    const row = dp[i]!;
    const nextRow = dp[i + 1]!;
    const prevKey = prevNonEmpty[i]!.trimmed;
    for (let j = m - 1; j >= 0; j -= 1) {
      if (prevKey === currNonEmpty[j]!.trimmed) {
        row[j] = nextRow[j + 1]! + 1;
      } else {
        row[j] = nextRow[j]! >= row[j + 1]! ? nextRow[j]! : row[j + 1]!;
      }
    }
  }

  const anchors: Array<{ readonly prevIdx: number; readonly currIdx: number }> = [];
  let pi = 0;
  let cj = 0;
  while (pi < n && cj < m) {
    if (prevNonEmpty[pi]!.trimmed === currNonEmpty[cj]!.trimmed) {
      anchors.push({ prevIdx: pi, currIdx: cj });
      pi += 1;
      cj += 1;
    } else if (dp[pi + 1]![cj]! >= dp[pi]![cj + 1]!) {
      pi += 1;
    } else {
      cj += 1;
    }
  }
  anchors.push({ prevIdx: n, currIdx: m });

  const spans: TextSpan[] = [];
  let prevCursor = 0;
  let currCursor = 0;
  for (const anchor of anchors) {
    const prevGap = prevNonEmpty.slice(prevCursor, anchor.prevIdx);
    const currGap = currNonEmpty.slice(currCursor, anchor.currIdx);
    prevCursor = anchor.prevIdx + 1;
    currCursor = anchor.currIdx + 1;
    if (currGap.length === 0) continue;

    if (prevGap.length === 0) {
      for (const line of currGap) {
        const span = trimNonWhitespaceSpan(currentBody, line.start, line.end);
        if (span) spans.push(span);
      }
      continue;
    }

    const pairedCount = Math.min(prevGap.length, currGap.length);
    for (let k = 0; k < pairedCount; k += 1) {
      const span = inlineInsertedSpan(prevGap[k]!.text, currGap[k]!, currentBody);
      if (span) spans.push(span);
    }
    for (let k = pairedCount; k < currGap.length; k += 1) {
      const line = currGap[k]!;
      const span = trimNonWhitespaceSpan(currentBody, line.start, line.end);
      if (span) spans.push(span);
    }
  }

  return spans;
}

export interface NormalizedSelectionOffsets {
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

export interface SelectionHastPosition {
  readonly start?: { readonly offset?: number; readonly line?: number; readonly column?: number };
  readonly end?: { readonly offset?: number; readonly line?: number; readonly column?: number };
}

export interface SelectionHastNode {
  type?: string;
  tagName?: string;
  value?: string;
  position?: SelectionHastPosition;
  properties?: Record<string, unknown>;
  children?: SelectionHastNode[];
}

/**
 * Slices a HAST text node while preserving `position.start/end.offset` when the node maps
 * 1:1 to raw Markdown offsets, keeping downstream `@mention` chip verification intact
 * across mid-block caret splits and reading/selection wrappers.
 */
export function sliceHastTextNode<T extends SelectionHastNode>(
  node: T,
  text: string,
  from: number,
  to: number,
): T {
  const value = text.slice(from, to);
  const startOffset = node.position?.start?.offset;
  const endOffset = node.position?.end?.offset;
  if (typeof startOffset === "number" && typeof endOffset === "number" && endOffset - startOffset === text.length) {
    return {
      type: "text",
      value,
      position: {
        start: { ...node.position?.start, offset: startOffset + from },
        end: { ...node.position?.end, offset: startOffset + to },
      },
    } as T;
  }
  return { type: "text", value } as T;
}

// No tag-skipping blacklist: inline `<code>`, fenced `<pre>`, and all rich
// text runs stay visible to collaborative selection & comment anchoring so
// selections anywhere highlight and bind to their exact owning block.

/**
 * Converts a collaborator's solid cursor color into a ~22% translucent selection
 * background fill while leaving foreground text opacity untouched.
 */
export function collaborativeSelectionBackground(color: string, alpha = COLLABORATIVE_SELECTION_ALPHA): string {
  const trimmed = color.trim();
  const hex = trimmed.startsWith("#") ? trimmed.slice(1) : "";
  if (hex.length === 3 && /^[0-9a-f]{3}$/iu.test(hex)) {
    const r = Number.parseInt(hex[0]! + hex[0]!, 16);
    const g = Number.parseInt(hex[1]! + hex[1]!, 16);
    const b = Number.parseInt(hex[2]! + hex[2]!, 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (hex.length === 6 && /^[0-9a-f]{6}$/iu.test(hex)) {
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const pct = Math.round(alpha * 100);
  return `color-mix(in srgb, ${trimmed || "#888888"} ${pct}%, transparent)`;
}

export function commentAnchorStyle(color: string, active = false): string {
  const background = collaborativeSelectionBackground(color, active ? REDUCTION_ANCHOR_ACTIVE_ALPHA : REDUCTION_ANCHOR_ALPHA);
  const underline = collaborativeSelectionBackground(color, REDUCTION_ANCHOR_UNDERLINE_ALPHA);
  return `background-color: ${background}; border-bottom: 1px solid ${underline}; border-radius: 2px;`;
}

/**
 * Normalizes a `[start, end)` selection range. Strictly returns `null` unless
 * `start < end` after clamping, ensuring collapsed carets and normal typing emit
 * zero text highlights.
 */
export function normalizeSelectionRange(
  start: number | undefined,
  end: number | undefined,
  maxLength?: number,
): { readonly start: number; readonly end: number } | null {
  return selectionNormalizeSpan(start, end, maxLength);
}

/**
 * Resolves the lifecycle phase of a transient reading selection (`visible` -> `fading` -> `expired`)
 * over its `~6s` dwell window. Under reduced motion, skips the fade tail and clears cleanly at expiry.
 */
export function resolveReadingSelectionPhase(
  elapsedMs: number,
  options?: {
    readonly durationMs?: number;
    readonly fadeMs?: number;
    readonly reducedMotion?: boolean;
  },
): "visible" | "fading" | "expired" {
  return readingSelectionPhase(
    elapsedMs,
    options?.durationMs ?? READING_SELECTION_DURATION_MS,
    options?.fadeMs ?? READING_SELECTION_FADE_MS,
    Boolean(options?.reducedMotion),
  );
}

const READING_MIN_CLAUSE_CHARS = 18;
const READING_MAX_CLAUSE_CHARS = 72;
const READING_SOFT_BREAK_PATTERN = /[。！？.!?;；\n]/u;
const READING_CLAUSE_BREAK_PATTERN = /[，,：:、—–-]/u;

function trimReadingSpan(text: string, rawStart: number, rawEnd: number): { readonly start: number; readonly end: number } | null {
  let start = Math.max(0, rawStart);
  let end = Math.min(text.length, rawEnd);
  while (start < end && /[\s*`_~#>]/u.test(text[start]!)) start += 1;
  while (end > start && /[\s*`_~]/u.test(text[end - 1]!)) end -= 1;
  return start < end ? { start, end } : null;
}

function findNonCodeProseSpan(body: string): { readonly start: number; readonly end: number } | null {
  let offset = 0;
  let inFence = false;
  for (const line of body.split("\n")) {
    const lineStart = offset;
    const lineEnd = lineStart + line.length;
    offset = lineEnd + 1;
    const trimmed = line.trim();
    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
      inFence = !inFence;
      continue;
    }
    if (inFence || !trimmed || /^\|?[-:\s|]+\|?$/u.test(trimmed)) continue;
    const prefixMatch = /^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+\.\s+)/u.exec(line);
    const contentStart = lineStart + (prefixMatch ? prefixMatch[0].length : 0);
    const span = trimReadingSpan(body, contentStart, lineEnd);
    if (span) return span;
  }
  return null;
}

function clampReadingClause(
  body: string,
  clauseStart: number,
  clauseEnd: number,
  anchorStart?: number,
  anchorEnd?: number,
): { readonly start: number; readonly end: number } | null {
  const trimmed = trimReadingSpan(body, clauseStart, clauseEnd);
  if (!trimmed) return null;
  let { start, end } = trimmed;

  if (end - start <= READING_MAX_CLAUSE_CHARS) {
    // Even within 72 chars, stop at the first complete sentence boundary past 18 chars.
    for (let i = start + READING_MIN_CLAUSE_CHARS; i < end; i += 1) {
      if (READING_SOFT_BREAK_PATTERN.test(body[i]!)) {
        const candidateEnd = i + 1;
        if (anchorEnd === undefined || candidateEnd >= anchorEnd) {
          end = candidateEnd;
          break;
        }
      }
    }
    return trimReadingSpan(body, start, end);
  }

  // If anchored on a mention later in the line, center a crisp <=72 char window around it.
  if (anchorStart !== undefined && anchorEnd !== undefined && anchorEnd - start > READING_MAX_CLAUSE_CHARS) {
    start = Math.max(start, anchorStart - 24);
    while (start > trimmed.start && start < anchorStart && !/[\s，,。！？.!?;；]/u.test(body[start - 1]!)) {
      start += 1;
    }
  }

  const limit = Math.min(end, start + READING_MAX_CLAUSE_CHARS);
  let cut = limit;
  // Prefer a sentence or clause punctuation break between [start + 20, limit].
  let bestPunct = -1;
  for (let i = start + READING_MIN_CLAUSE_CHARS; i < limit; i += 1) {
    const ch = body[i]!;
    if (READING_SOFT_BREAK_PATTERN.test(ch)) {
      if (anchorEnd === undefined || i + 1 >= anchorEnd) {
        bestPunct = i + 1;
        break;
      }
    } else if (READING_CLAUSE_BREAK_PATTERN.test(ch) && (anchorEnd === undefined || i >= anchorEnd)) {
      bestPunct = i;
    }
  }
  if (bestPunct > start) {
    cut = bestPunct;
  } else if (cut < end && /[A-Za-z0-9]/u.test(body[cut - 1]!) && /[A-Za-z0-9]/u.test(body[cut]!)) {
    // Avoid slicing an ASCII word mid-token.
    const prevSpace = body.lastIndexOf(" ", cut);
    if (prevSpace >= start + READING_MIN_CLAUSE_CHARS && (anchorEnd === undefined || prevSpace >= anchorEnd)) {
      cut = prevSpace;
    }
  }
  return trimReadingSpan(body, start, cut);
}

/**
 * Extracts a restrained, human-like reading focus clause (~18–72 chars) from a block's
 * Markdown body for transient Agent `verb: "reading"` highlighting:
 * 1. Uses explicit `selectionStart < selectionEnd` when provided by the protocol.
 * 2. Otherwise prioritizes the sentence/clause containing `@actorName` (or base `@name`).
 * 3. Otherwise highlights the opening natural sentence/phrase (never plastering the whole block).
 */
export function extractReadingFocusRange(
  body: string,
  options?: {
    readonly actorName?: string;
    readonly explicit?: { readonly start: number; readonly end: number } | null;
  },
): { readonly start: number; readonly end: number } | null {
  if (!body || !body.trim()) return null;
  if (options?.explicit) {
    const valid = normalizeSelectionRange(options.explicit.start, options.explicit.end, body.length);
    if (valid) return valid;
  }

  const cleanActor = options?.actorName?.trim().replace(/^@+/, "");
  if (cleanActor) {
    const baseName = cleanActor.split(":")[0];
    const needles = baseName && baseName !== cleanActor
      ? [`@${cleanActor}`, `@${baseName}`]
      : [`@${cleanActor}`];
    const lowerBody = body.toLowerCase();
    for (const needle of needles) {
      const idx = lowerBody.indexOf(needle.toLowerCase());
      if (idx < 0) continue;
      const mentionEnd = idx + needle.length;
      let lineStart = body.lastIndexOf("\n", idx) + 1;
      let lineEnd = body.indexOf("\n", mentionEnd);
      if (lineEnd < 0) lineEnd = body.length;
      // Narrow to the sentence containing the mention inside that line.
      for (let i = idx - 1; i >= lineStart; i -= 1) {
        if (READING_SOFT_BREAK_PATTERN.test(body[i]!)) {
          lineStart = i + 1;
          break;
        }
      }
      for (let i = mentionEnd; i < lineEnd; i += 1) {
        if (READING_SOFT_BREAK_PATTERN.test(body[i]!)) {
          lineEnd = i + 1;
          break;
        }
      }
      const mentionSpan = clampReadingClause(body, lineStart, lineEnd, idx, mentionEnd);
      if (mentionSpan) return mentionSpan;
    }
  }

  const prose = findNonCodeProseSpan(body);
  if (!prose) return null;
  return clampReadingClause(body, prose.start, prose.end);
}

/**
 * Extracts valid optional `selectionStart` / `selectionEnd` offsets from a live WS
 * presence or block-draft payload. Returns `undefined` for collapsed or absent ranges.
 */
export function extractWorkingPresenceSelection(raw: unknown): NormalizedSelectionOffsets | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const candidate = raw as { selectionStart?: unknown; selectionEnd?: unknown };
  if (typeof candidate.selectionStart !== "number" || typeof candidate.selectionEnd !== "number") {
    return undefined;
  }
  const normalized = normalizeSelectionRange(candidate.selectionStart, candidate.selectionEnd);
  if (!normalized) return undefined;
  return { selectionStart: normalized.start, selectionEnd: normalized.end };
}

function collectVisibleText(node: SelectionHastNode, out: string[] = []): string {
  if (!Array.isArray(node.children)) return "";
  for (const child of node.children) {
    if (child.type === "text" && typeof child.value === "string") {
      out.push(child.value);
    } else {
      collectVisibleText(child, out);
    }
  }
  return out.join("");
}

interface VisibleHastRun {
  readonly renderedStart: number;
  readonly renderedEnd: number;
  readonly rawStart?: number;
  readonly rawEnd?: number;
}

function countLeadingBackticks(rawSource: string | undefined, start: number, end: number): number {
  if (!rawSource || start < 0 || end <= start || end > rawSource.length) return 1;
  let ticks = 0;
  while (start + ticks < end && rawSource[start + ticks] === "`") ticks += 1;
  return ticks;
}

function collectVisibleRuns(
  node: SelectionHastNode,
  runs: VisibleHastRun[],
  cursor: { offset: number },
  rawSource?: string,
  inheritedRaw?: { readonly start: number; readonly end: number },
): void {
  if (!Array.isArray(node.children)) return;
  let nextInherited = inheritedRaw;
  if (node.type === "element" && node.tagName === "code") {
    const elStart = node.position?.start?.offset;
    const elEnd = node.position?.end?.offset;
    if (typeof elStart === "number" && typeof elEnd === "number" && elEnd > elStart) {
      const delimiterLen = countLeadingBackticks(rawSource, elStart, elEnd);
      const inner = commentInlineCodeRawSpan(elStart, elEnd, delimiterLen);
      if (inner.valid) nextInherited = { start: inner.innerStart, end: inner.innerEnd };
    }
  }
  for (const child of node.children) {
    if (child.type === "text" && typeof child.value === "string") {
      const len = child.value.length;
      const renderedStart = cursor.offset;
      const renderedEnd = renderedStart + len;
      cursor.offset = renderedEnd;
      const rawStart = child.position?.start?.offset ?? nextInherited?.start;
      const rawEnd = child.position?.end?.offset ?? nextInherited?.end;
      const hasRaw = typeof rawStart === "number" && typeof rawEnd === "number" && rawEnd >= rawStart;
      runs.push({
        renderedStart,
        renderedEnd,
        ...(hasRaw ? { rawStart, rawEnd } : {}),
      });
    } else {
      collectVisibleRuns(child, runs, cursor, rawSource, nextInherited);
    }
  }
}

function mapRawRangeFromAstRuns(
  runs: readonly VisibleHastRun[],
  rawStart: number,
  rawEnd: number,
): { readonly start: number; readonly end: number } | null {
  let mappedStart = Number.POSITIVE_INFINITY;
  let mappedEnd = -1;
  for (const run of runs) {
    if (run.rawStart === undefined || run.rawEnd === undefined) continue;
    const mapped = commentAstRunMapRange({
      rawStart,
      rawEnd,
      runRawStart: run.rawStart,
      runRawEnd: run.rawEnd,
      runRenderedStart: run.renderedStart,
      runRenderedEnd: run.renderedEnd,
    });
    if (!mapped.hit) continue;
    mappedStart = Math.min(mappedStart, mapped.start);
    mappedEnd = Math.max(mappedEnd, mapped.end);
  }
  if (!Number.isFinite(mappedStart) || mappedEnd <= mappedStart) return null;
  return { start: mappedStart, end: mappedEnd };
}

/**
 * Wraps every rendered text slice covered by one or more non-empty remote
 * collaborator selections in a translucent cursor-colored `<span>` while keeping
 * foreground text 100% opaque and leaving unselected or empty ranges untouched.
 */
export function applyCollaborativeSelectionsToHast(
  tree: SelectionHastNode,
  selections: readonly CollaborativeSelectionRange[],
  options?: {
    readonly rawSource?: string;
    readonly mapRawRange?: (
      rawText: string,
      renderedText: string,
      rawStart: number,
      rawEnd: number,
    ) => { readonly start: number; readonly end: number };
  },
): boolean {
  if (selections.length === 0) return false;
  const expectedAnchors: ExpectedCommentAnchor[] = [];
  const seenAnchorIds = new Set<string>();
  for (const selection of selections) {
    if (selection.kind === "anchor" && selection.commentId && !seenAnchorIds.has(selection.commentId)) {
      seenAnchorIds.add(selection.commentId);
      const validRaw = normalizeSelectionRange(selection.start, selection.end);
      expectedAnchors.push({
        id: selection.commentId,
        rawStart: validRaw ? validRaw.start : 0,
        rawEnd: validRaw ? validRaw.end : 0,
      });
    }
  }
  const renderedText = collectVisibleText(tree);
  const totalRendered = renderedText.length;
  if (totalRendered === 0) {
    if (expectedAnchors.length > 0) {
      insertInlineCommentSlots(tree, expectedAnchors);
      return true;
    }
    return false;
  }

  const visibleRuns: VisibleHastRun[] = [];
  collectVisibleRuns(tree, visibleRuns, { offset: 0 }, options?.rawSource);
  const hasAstPositions = visibleRuns.some((run) => run.rawStart !== undefined && run.rawEnd !== undefined);

  const mappedRanges: CollaborativeSelectionRange[] = [];
  for (const selection of selections) {
    const validRaw = normalizeSelectionRange(selection.start, selection.end);
    if (!validRaw) continue;
    const astMapped = options?.rawSource && hasAstPositions
      ? mapRawRangeFromAstRuns(visibleRuns, validRaw.start, validRaw.end)
      : null;
    const mapped = astMapped ?? (options?.rawSource && options.mapRawRange
      ? options.mapRawRange(options.rawSource, renderedText, validRaw.start, validRaw.end)
      : validRaw);
    const clamped = normalizeSelectionRange(mapped.start, mapped.end, totalRendered);
    if (!clamped) continue;
    mappedRanges.push({
      ...selection,
      start: clamped.start,
      end: clamped.end,
    });
  }
  if (mappedRanges.length === 0) {
    if (expectedAnchors.length > 0) {
      insertInlineCommentSlots(tree, expectedAnchors);
      return true;
    }
    return false;
  }

  let offset = 0;
  let highlighted = false;

  const visit = (node: SelectionHastNode) => {
    if (!Array.isArray(node.children)) return;

    const nextChildren: SelectionHastNode[] = [];
    for (const child of node.children) {
      if (child.type === "text" && typeof child.value === "string") {
        const text = child.value;
        const nodeStart = offset;
        const nodeEnd = offset + text.length;
        offset = nodeEnd;

        const overlapping = mappedRanges.filter((range) => range.start < nodeEnd && range.end > nodeStart);
        if (overlapping.length === 0) {
          nextChildren.push(child);
          continue;
        }

        const cutPoints = new Set<number>([nodeStart, nodeEnd]);
        for (const range of overlapping) {
          if (range.start > nodeStart && range.start < nodeEnd) cutPoints.add(range.start);
          if (range.end > nodeStart && range.end < nodeEnd) cutPoints.add(range.end);
        }
        const sortedCuts = [...cutPoints].sort((a, b) => a - b);

        for (let i = 0; i < sortedCuts.length - 1; i += 1) {
          const segStart = sortedCuts[i]!;
          const segEnd = sortedCuts[i + 1]!;
          if (segEnd <= segStart) continue;
          const localFrom = segStart - nodeStart;
          const localTo = segEnd - nodeStart;
          const covering = overlapping.filter((range) => range.start <= segStart && range.end >= segEnd);
          if (covering.length === 0) {
            nextChildren.push(sliceHastTextNode(child, text, localFrom, localTo));
            continue;
          }
          // Layer translucent spans cleanly when multiple collaborators overlap; top-most wins metadata.
          let wrapped: SelectionHastNode = sliceHastTextNode(child, text, localFrom, localTo);
          for (const range of covering) {
            const isReading = range.kind === "reading";
            const isCoEdit = range.kind === "coedit";
            const isAnchor = range.kind === "anchor";
            const bg = isReading
              ? (range.fading ? "transparent" : collaborativeSelectionBackground(range.color, READING_SELECTION_ALPHA))
              : isCoEdit
                ? collaborativeSelectionBackground(range.color, COEDIT_TRACE_ALPHA)
                : collaborativeSelectionBackground(range.color);
            const style = isReading
              ? `background-color: ${bg}; border-radius: 2px; transition: background-color ${READING_SELECTION_FADE_MS}ms ease-out;`
              : isCoEdit
                ? `background-color: ${bg}; border-bottom: 1.5px solid ${collaborativeSelectionBackground(range.color, COEDIT_TRACE_UNDERLINE_ALPHA)}; border-radius: 2px;`
                : isAnchor
                  ? `${commentAnchorStyle(range.color, range.active)} cursor: pointer;`
                  : `background-color: ${bg}; border-radius: 2px;`;
            wrapped = {
              type: "element",
              tagName: "span",
              properties: {
                className: isCoEdit
                  ? ["app-collaborative-selection", "app-coedit-inline-trace"]
                  : isAnchor
                    ? ["app-collaborative-selection", "app-reduction-anchor"]
                    : ["app-collaborative-selection"],
                dataCollaborativeSelection: "true",
                ...(isReading ? { dataReadingSelection: "true" } : {}),
                ...(isCoEdit ? { dataCoeditTrace: "true" } : {}),
                ...(isAnchor ? { dataReductionAnchor: "true" } : {}),
                ...(isAnchor && range.commentId ? { dataCommentId: range.commentId } : {}),
                ...(isAnchor && range.active ? { dataCommentActive: "true" } : {}),
                dataSelectionColor: range.color,
                ...(range.actorId ? { dataSelectionActorId: range.actorId } : {}),
                ...(range.actorKind ? { dataSelectionActorKind: range.actorKind } : {}),
                ...(range.label ? { dataSelectionLabel: range.label } : {}),
                ...(isCoEdit && range.label ? { title: `Edited by ${range.label}` } : {}),
                ...(isAnchor ? { title: range.label ? `${range.label} 的评论` : "查看评论" } : {}),
                style,
              },
              children: [wrapped],
            };
          }
          highlighted = true;
          nextChildren.push(wrapped);
        }
        continue;
      }

      visit(child);
      nextChildren.push(child);
    }
    node.children = nextChildren;
  };

  visit(tree);
  if (expectedAnchors.length > 0) {
    insertInlineCommentSlots(tree, expectedAnchors);
  }
  return highlighted || expectedAnchors.length > 0;
}

interface ExpectedCommentAnchor {
  readonly id: string;
  readonly rawStart: number;
  readonly rawEnd: number;
}

const LEAF_COMMENT_BLOCKS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "pre", "table"]);
const LIST_CONTAINERS = new Set(["ul", "ol"]);

function collectCommentIds(node: SelectionHastNode, out: Set<string>, skipLists: boolean): void {
  if (node.type === "element") {
    if (skipLists && node.tagName && LIST_CONTAINERS.has(node.tagName)) return;
    const id = node.properties?.dataCommentId;
    if (typeof id === "string" && id) out.add(id);
  }
  if (!Array.isArray(node.children)) return;
  for (const child of node.children) collectCommentIds(child, out, skipLists);
}

function makeCommentSlotNode(ids: readonly string[]): SelectionHastNode {
  return {
    type: "element",
    tagName: INLINE_COMMENT_SLOT_TAG,
    properties: {
      dataCommentIds: ids.join(","),
    },
    children: [],
  };
}

function nodeRawBounds(node: SelectionHastNode): { readonly hasPos: boolean; readonly start: number; readonly end: number } {
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  if (typeof start === "number" && typeof end === "number" && end > start) {
    return { hasPos: true, start, end };
  }
  return { hasPos: false, start: 0, end: 0 };
}

/**
 * Injects `<xmatrix-comment-slot>` in-flow directly after the exact paragraph,
 * heading, table, code block, or list item containing each comment passage so
 * comments occupy real document space right where the user selected.
 * Uses Z3-proved `commentBlockSlotDecision` (highlighted spans first, then exact
 * AST block position overlap for `<pre>` / reference chips) so comments never
 * spuriously fall to the bottom of the message.
 */
function insertInlineCommentSlots(
  root: SelectionHastNode,
  expectedAnchors: readonly ExpectedCommentAnchor[] = [],
): void {
  const emitted = new Set<string>();

  const claimMatchingAnchors = (
    highlightedIds: ReadonlySet<string>,
    blockNode: SelectionHastNode,
  ): string[] => {
    const bounds = nodeRawBounds(blockNode);
    const fresh: string[] = [];
    for (const anchor of expectedAnchors) {
      if (emitted.has(anchor.id)) continue;
      const decision = commentBlockSlotDecision({
        anchorRawStart: anchor.rawStart,
        anchorRawEnd: anchor.rawEnd,
        blockHasHighlightedSpan: highlightedIds.has(anchor.id),
        blockHasPos: bounds.hasPos,
        blockRawStart: bounds.start,
        blockRawEnd: bounds.end,
      });
      if (!decision.shouldEmit) continue;
      emitted.add(anchor.id);
      fresh.push(anchor.id);
    }
    // Also claim any highlighted comment id not present in expectedAnchors (defensive).
    for (const id of highlightedIds) {
      if (emitted.has(id)) continue;
      emitted.add(id);
      fresh.push(id);
    }
    return fresh;
  };

  const walk = (node: SelectionHastNode): void => {
    if (!Array.isArray(node.children) || node.children.length === 0) return;

    if (node.type === "element" && node.tagName === "li") {
      // First walk child blocks (e.g. loose-list <p> or nested <ul>/<ol>).
      const nextChildren: SelectionHastNode[] = [];
      let insertedOwnSlot = false;
      const ownIds = new Set<string>();
      for (const child of node.children) {
        if (child.type === "element" && child.tagName && LEAF_COMMENT_BLOCKS.has(child.tagName)) {
          const childIds = new Set<string>();
          collectCommentIds(child, childIds, false);
          nextChildren.push(child);
          const fresh = claimMatchingAnchors(childIds, child);
          if (fresh.length > 0) nextChildren.push(makeCommentSlotNode(fresh));
          continue;
        }
        if (child.type === "element" && child.tagName && LIST_CONTAINERS.has(child.tagName)) {
          if (!insertedOwnSlot) {
            const fresh = claimMatchingAnchors(ownIds, node);
            if (fresh.length > 0) nextChildren.push(makeCommentSlotNode(fresh));
            insertedOwnSlot = true;
          }
          walk(child);
          nextChildren.push(child);
          continue;
        }
        collectCommentIds(child, ownIds, true);
        walk(child);
        nextChildren.push(child);
      }
      if (!insertedOwnSlot) {
        const fresh = claimMatchingAnchors(ownIds, node);
        if (fresh.length > 0) nextChildren.push(makeCommentSlotNode(fresh));
      }
      node.children = nextChildren;
      return;
    }

    const nextChildren: SelectionHastNode[] = [];
    for (const child of node.children) {
      if (child.type === "element" && child.tagName && LEAF_COMMENT_BLOCKS.has(child.tagName)) {
        const childIds = new Set<string>();
        collectCommentIds(child, childIds, false);
        nextChildren.push(child);
        const fresh = claimMatchingAnchors(childIds, child);
        if (fresh.length > 0) nextChildren.push(makeCommentSlotNode(fresh));
        continue;
      }
      walk(child);
      nextChildren.push(child);
    }
    node.children = nextChildren;
  };

  walk(root);
  const missing = expectedAnchors.filter((anchor) => !emitted.has(anchor.id)).map((anchor) => anchor.id);
  if (missing.length > 0 && Array.isArray(root.children)) {
    root.children = [...root.children, makeCommentSlotNode(missing)];
  }
}

export interface ChannelBlockRevisionAuthor {
  kind: "user" | "agent" | "system";
  id: string;
  label?: string;
}

export interface ChannelBlockRevisionEntry {
  revision: number;
  kind: BlockRevisionKind;
  basedOnRevision: number | null;
  authors: readonly ChannelBlockRevisionAuthor[];
  body: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChannelBlockRevisionsPayload {
  blockId: string;
  channelId: string;
  currentVersion: number;
  recalledAt: string | null;
  revisions: readonly ChannelBlockRevisionEntry[];
}

function walkRevisionBaseline(
  sorted: readonly ChannelBlockRevisionEntry[],
  latest: ChannelBlockRevisionEntry,
  shouldStepPast: (prev: ChannelBlockRevisionEntry) => boolean,
): ChannelBlockRevisionEntry | undefined {
  const byRevision = new Map(sorted.map((entry) => [entry.revision, entry]));
  let baseline: ChannelBlockRevisionEntry | undefined;
  let cursor: ChannelBlockRevisionEntry | undefined = latest;
  const visited = new Set<number>();

  while (cursor && !visited.has(cursor.revision)) {
    visited.add(cursor.revision);
    const prev: ChannelBlockRevisionEntry | undefined = cursor.basedOnRevision !== null
      ? byRevision.get(cursor.basedOnRevision)
      : sorted.find((entry) => entry.revision < cursor!.revision);
    if (!prev || prev.body === null) break;
    baseline = prev;
    if (!shouldStepPast(prev)) break;
    cursor = prev;
  }
  return baseline;
}

function revisionAuthoredByHuman(
  entry: ChannelBlockRevisionEntry,
  editor: CoEditActorIdentity,
): boolean {
  if (entry.kind !== "edit" || entry.authors.length === 0) return false;
  return entry.authors.every((author) =>
    isSameHumanEditor(
      { kind: author.kind, userId: author.id, identityId: author.id, label: author.label },
      editor,
    ),
  );
}

/**
 * Resolves the pre-streak baseline body before consecutive edits by `editedBy`
 * from `/revisions`, used to restore unreduced cross-author inline co-edit traces
 * after a page reload.
 */
export function resolveCoEditBaselineBody(
  payload: Pick<ChannelBlockRevisionsPayload, "revisions"> | null | undefined,
  currentBody: string,
  editedBy: CoEditActorIdentity | undefined,
): string | null {
  if (!editedBy || editedBy.kind !== "user") return null;
  if (!payload || !Array.isArray(payload.revisions) || payload.revisions.length === 0) return null;
  const sorted = [...payload.revisions].sort((a, b) => b.revision - a.revision);
  const latest = sorted[0];
  if (!latest || !revisionAuthoredByHuman(latest, editedBy)) return null;

  const baseline = walkRevisionBaseline(sorted, latest, (prev) => revisionAuthoredByHuman(prev, editedBy));

  if (!baseline || baseline.body === null || baseline.body === currentBody) return null;
  return baseline.body;
}
