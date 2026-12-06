import type { Node as DocNode } from "prosemirror-model";
import { Selection, TextSelection, type EditorState, type Transaction } from "prosemirror-state";
import { trailingAsciiSpaces, trimTrailingNewlines } from "@xmatrix/core-mbt";
import {
  hasIncompleteAgentDeclaration,
  landedCommandProjection,
  mergePagePreservingConflicts,
  mergePageWords,
} from "@xmatrix/protocol";
import { pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import { isImeKeyDown } from "../../lib/ime-keydown";
import type { InlineMentionCandidate } from "./document-block-controls";

/** True when the caret sits inside a code block or inline code mark where `@` / `/` completion must stay closed. */
export function isLiveBlockCodeSelection(state: EditorState): boolean {
  const { $from } = state.selection;
  if (!$from.parent.isTextblock || $from.parent.type.spec.code) return true;
  const codeMark = pageSchema.marks.code;
  if (!codeMark) return false;
  return Boolean(
    state.storedMarks?.some((mark) => mark.type === codeMark)
    || $from.marks().some((mark) => mark.type === codeMark),
  );
}

export const LIVE_BLOCK_AUTOCOMMIT_MS = 450;
export const LIVE_BLOCK_AUTO_SUMMON_SETTLE_MS = 1_500;
export const LIVE_BLOCK_BROADCAST_THROTTLE_MS = 16;
export const LIVE_BLOCK_KEEPALIVE_MS = 10_000;
export const LIVE_BLOCK_CRDT_ATTACH_QUIET_MS = 120;
export const LIVE_BLOCK_CRDT_SYNC_WAIT_MS = 2_000;
/** Post-`compositionend` settle window so ProseMirror finishes reading committed IME text before any flush or decoration refresh. */
export const LIVE_BLOCK_IME_SETTLE_MS = 60;

/** True when a `beforeinput`/`input` event carries active IME composition text (even if `compositionstart` fired before the editor mounted). */
export function isLiveBlockImeInputEvent(input: {
  readonly inputType?: string | null;
  readonly isComposing?: boolean;
}): boolean {
  return Boolean(input.isComposing)
    || input.inputType === "insertCompositionText"
    || input.inputType === "deleteCompositionText";
}

/** True when a `keydown` belongs to an active or starting IME sequence (`isComposing`, `key === "Process"`, or WebKit `keyCode === 229`). */
export function isLiveBlockImeKeyEvent(input: {
  readonly isComposing?: boolean;
  readonly key?: string;
  readonly keyCode?: number;
}): boolean {
  return isImeKeyDown(input) || input.key === "Process";
}

/** True while an IME composition is active or settling and no auto-commit, blur flush, or live draft broadcast may persist intermediate pinyin. */
export function shouldDeferLiveBlockCommit(input: {
  readonly composing: boolean;
  readonly viewComposing: boolean;
  readonly settling: boolean;
}): boolean {
  return input.composing || input.viewComposing || input.settling;
}

export type CrdtAttachDecision =
  | { readonly action: "defer"; readonly reason: "composing" | "committing" | "awaiting_http_sync" }
  | { readonly action: "defer"; readonly reason: "quiet_window"; readonly waitMs: number }
  | { readonly action: "attach" };

export interface CrdtAttachCheckInput {
  readonly composing: boolean;
  readonly committing: boolean;
  readonly lastUserInputAt: number;
  readonly now: number;
  readonly quietMs: number;
  readonly hasLocalHttpCommit: boolean;
  readonly preHttpCommitServerBody: string;
  readonly lastConfirmedServerBody: string;
  readonly syncedMd: string;
  readonly hasReceivedPostCommitSync: boolean;
}

/**
 * Decides whether a newly synced per-block `Y.Doc` is safe to attach to the live
 * ProseMirror editor. Deferring during active IME composition, in-flight HTTP
 * commits, or while the `Y.Doc` still holds a pre-PATCH baseline prevents
 * clobbering uncommitted/just-committed text or racing a stale `baseBody`.
 */
export function decideCrdtAttach(input: CrdtAttachCheckInput): CrdtAttachDecision {
  if (input.composing) return { action: "defer", reason: "composing" };
  if (input.committing) return { action: "defer", reason: "committing" };
  if (
    input.hasLocalHttpCommit
    && !input.hasReceivedPostCommitSync
    && input.syncedMd.trim() !== input.lastConfirmedServerBody.trim()
  ) {
    return { action: "defer", reason: "awaiting_http_sync" };
  }
  const sinceInput = input.now - input.lastUserInputAt;
  if (input.lastUserInputAt > 0 && sinceInput < input.quietMs) {
    return { action: "defer", reason: "quiet_window", waitMs: input.quietMs - sinceInput + 16 };
  }
  return { action: "attach" };
}

export interface CrdtAttachReconcileInput {
  readonly initialOpenBody: string;
  readonly preSyncBaseline: string;
  readonly preHttpCommitServerBody: string;
  readonly preSyncMd: string;
  readonly syncedMd: string;
  readonly hasUserDocChange: boolean;
  readonly hasLocalHttpCommit: boolean;
}

export type CrdtAttachReconcileResult =
  | { readonly action: "keep_synced" }
  | { readonly action: "restore_local"; readonly body: string }
  | { readonly action: "merge"; readonly body: string };

/**
 * Reconciles the local ProseMirror document with a newly synced `Y.Doc` on CRDT
 * attach so stale pre-edit or pre-PATCH snapshots never pop back over newly
 * typed or already-committed local text, while true concurrent remote edits are
 * three-way merged cleanly.
 */
export function reconcileCrdtAttachBody(input: CrdtAttachReconcileInput): CrdtAttachReconcileResult {
  const preSyncTrimmed = input.preSyncMd.trim();
  const syncedTrimmed = input.syncedMd.trim();
  const hasLocalEdits =
    input.hasLocalHttpCommit
    || (
      input.hasUserDocChange
      && (input.preSyncMd !== input.preSyncBaseline || input.preSyncMd !== input.initialOpenBody)
    );
  if (!hasLocalEdits || preSyncTrimmed === syncedTrimmed) {
    return { action: "keep_synced" };
  }
  const isStaleSynced =
    syncedTrimmed === input.initialOpenBody.trim()
    || syncedTrimmed === input.preSyncBaseline.trim()
    || syncedTrimmed === input.preHttpCommitServerBody.trim();
  if (isStaleSynced) {
    return { action: "restore_local", body: input.preSyncMd };
  }
  const wordMerge = mergePageWords(`${input.initialOpenBody}\n`, `${input.preSyncMd}\n`, `${input.syncedMd}\n`);
  if (wordMerge.ok) {
    return { action: "merge", body: wordMerge.text.replace(/\n$/u, "") };
  }
  const merged = mergePagePreservingConflicts(
    `${input.initialOpenBody}\n`,
    `${input.preSyncMd}\n`,
    `${input.syncedMd}\n`,
    "collaborator",
  );
  return { action: "merge", body: merged.text.replace(/\n$/u, "") };
}

/**
 * Returns true when a ProseMirror transaction only updates non-content
 * decorations/metadata (such as `yCursorPlugin` remote reading/cursor awareness
 * updates) and must be deferred while an IME composition is active so mutating
 * widget decorations inside `contenteditable` never aborts CJK composition.
 */
export function isDeferrableImeDecorationTransaction(
  transaction: Pick<Transaction, "docChanged" | "selectionSet" | "storedMarksSet">,
  isComposing: boolean,
): boolean {
  return isComposing
    && !transaction.docChanged
    && !transaction.selectionSet
    && !transaction.storedMarksSet;
}

/**
 * What a pause may land of the block, or `null` when it must wait:
 * - a bare or unfinished trigger (`@`, `#`, `[[`, `/`) waits as a whole;
 * - otherwise every command that has not landed (a summon, handoff,
 *   connector command, ` ```norn ` or ` ```collaborators ` block) is held back
 *   in place while the prose around it lands (`landedCommandProjection`);
 * - when what would land still holds a half-written command, or a landed
 *   command was deleted, the block waits for `↵` / `⌘↵` / `blur`.
 * A fresh `insert` has landed nothing, so its baseline is empty.
 */
export function liveBlockPauseLanding(
  mode: "edit" | "insert",
  baselineMarkdown: string,
  currentMarkdown: string,
): string | null {
  if (isBareLiveTrigger(currentMarkdown)) return null;
  const landing = landedCommandProjection(mode === "edit" ? baselineMarkdown : "", currentMarkdown);
  if (landing === null || hasIncompleteAgentDeclaration(landing)) return null;
  return landing;
}

/**
 * Pure auto-commit gate for `LiveBlockEditor`: true when a pause has nothing
 * to land, because the block waits (`liveBlockPauseLanding` is `null`) or
 * because only commands changed and they are held in place. Prose edits,
 * including the words after a command being edited, keep landing live.
 */
export function shouldBufferLiveBlockAutoCommit(
  mode: "edit" | "insert",
  baselineMarkdown: string,
  currentMarkdown: string,
): boolean {
  const landing = liveBlockPauseLanding(mode, baselineMarkdown, currentMarkdown);
  if (landing === null) return true;
  return landing.trim() === (mode === "edit" ? baselineMarkdown : "").trim();
}

function isBareLiveTrigger(markdown: string): boolean {
  if (/(?:^|[^A-Za-z0-9_&/#＃:])[#＃]$/u.test(markdown)) return true;
  const trimmedEnd = markdown.trimEnd();
  if (!trimmedEnd) return false;
  if (/(?:^|\s)[@＠]$/u.test(trimmedEnd)) return true;
  if (/(?:^|\s)(?:\[\[|【【)$/u.test(trimmedEnd)) return true;
  return /(?:^|\n)[ \t]*\/$/u.test(trimmedEnd);
}

/**
 * The editor surface `dispatchTransaction` updates. A destroyed ProseMirror
 * view still exposes `state`, but `updateState` reads the document view that
 * `destroy()` already cleared.
 */
export interface LiveBlockEditorSurface {
  readonly isDestroyed: boolean;
  readonly state: EditorState;
  updateState(state: EditorState): void;
}

/**
 * Applies one transaction, or does nothing when the editor is already gone.
 *
 * y-prosemirror flushes cursor awareness with `setTimeout(0)`. Its binding
 * never sets `isDestroyed` (it only clears `prosemirrorView`), so that timer
 * still dispatches after unmount. Updating a destroyed view throws because
 * the document view is already null. The page editor ignores these
 * transactions; a live view still applies and updates as before.
 */
export function applyLiveBlockTransaction(
  view: LiveBlockEditorSurface,
  transaction: Transaction,
): { readonly before: EditorState; readonly next: EditorState } | null {
  if (view.isDestroyed) return null;
  const before = view.state;
  const next = before.apply(transaction);
  view.updateState(next);
  return { before, next };
}

export interface MarkdownCursorOffsets {
  readonly markdown: string;
  readonly caretOffset: number;
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

export interface ActiveMentionQuery {
  /** ProseMirror document position where `@` starts. */
  readonly from: number;
  /** ProseMirror document position of the caret. */
  readonly to: number;
  /** Query text immediately after `@`. */
  readonly query: string;
}

const LINE_BLOCK_PREFIX_RE = /^[ \t]{0,3}(?:(?:>[ \t]*)+|#{1,6}[ \t]+|(?:[-*+]|\d+[.)])[ \t]+\[[ xX]\][ \t]+|(?:[-*+]|\d+[.)])[ \t]+)/u;
const CODE_FENCE_OPEN_RE = /^[ \t]{0,3}(`{3,}|~{3,})[^\n]*(?:\n|$)/u;
const HORIZONTAL_RULE_RE = /^[ \t]{0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})(?:\n|$)/u;
const BACKSLASH_ESCAPE_RE = /^\\[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/u;

function scanBalancedDelim(text: string, openIndex: number, openChar: string, closeChar: string): number {
  if (text.charAt(openIndex) !== openChar) return -1;
  let depth = 0;
  for (let i = openIndex; i < text.length; i += 1) {
    const ch = text.charAt(i);
    if (ch === "\\" && i + 1 < text.length) {
      i += 1;
      continue;
    }
    if (ch === "\n") return -1;
    if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function countBackticks(text: string, start: number): number {
  let n = 0;
  while (start + n < text.length && text.charCodeAt(start + n) === 96) n += 1;
  return n;
}

function hasClosingBackticks(text: string, afterOpen: number, ticks: number): boolean {
  const boundary = text.indexOf("\n\n", afterOpen);
  const limit = boundary < 0 ? text.length : boundary;
  for (let i = afterOpen; i < limit; i += 1) {
    if (text.charCodeAt(i) !== 96) continue;
    const run = countBackticks(text, i);
    if (run === ticks) return true;
    i += run - 1;
  }
  return false;
}

function skipLeadingBlockSyntax(markdown: string): number {
  let r = 0;
  while (r < markdown.length) {
    const rest = markdown.slice(r);
    const fenceMatch = CODE_FENCE_OPEN_RE.exec(rest);
    if (fenceMatch) {
      r += fenceMatch[0].length;
      break;
    }
    const hrMatch = HORIZONTAL_RULE_RE.exec(rest);
    if (hrMatch) {
      r += hrMatch[0].length;
      continue;
    }
    const prefixMatch = LINE_BLOCK_PREFIX_RE.exec(rest);
    if (prefixMatch) {
      r += prefixMatch[0].length;
      continue;
    }
    break;
  }
  return r;
}

function walkMarkdownPlainAlignment(
  markdown: string,
  plainText: string,
  target: number,
  mode: "plainToMarkdown" | "markdownToPlain",
): number {
  const sourceLen = mode === "plainToMarkdown" ? plainText.length : markdown.length;
  const destLen = mode === "plainToMarkdown" ? markdown.length : plainText.length;
  const clamped = Math.max(0, Math.min(target, sourceLen));
  if (clamped === 0) {
    return mode === "plainToMarkdown" ? Math.min(skipLeadingBlockSyntax(markdown), destLen) : 0;
  }
  if (clamped >= sourceLen) return destLen;

  let r = 0;
  let v = 0;
  let lineStart = true;
  let fenceChar = "";
  let fenceLen = 0;
  let inlineCodeTicks = 0;
  let linkDepth = 0;

  while ((mode === "plainToMarkdown" ? v : r) < clamped && r < markdown.length && v < plainText.length) {
    if (fenceLen > 0) {
      if (lineStart) {
        const rest = markdown.slice(r);
        const closeMatch = /^[ \t]{0,3}(`{3,}|~{3,})[ \t]*(?:\n|$)/u.exec(rest);
        if (closeMatch && closeMatch[1]![0] === fenceChar && closeMatch[1]!.length >= fenceLen) {
          const skipEnd = r + closeMatch[0].length;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          r = skipEnd;
          fenceChar = "";
          fenceLen = 0;
          lineStart = true;
          continue;
        }
      }
    } else if (inlineCodeTicks > 0) {
      if (markdown.charCodeAt(r) === 96) {
        const run = countBackticks(markdown, r);
        if (run === inlineCodeTicks) {
          const skipEnd = r + run;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          r = skipEnd;
          inlineCodeTicks = 0;
          lineStart = false;
          continue;
        }
      }
    } else {
      if (lineStart) {
        const rest = markdown.slice(r);
        const fenceMatch = CODE_FENCE_OPEN_RE.exec(rest);
        if (fenceMatch) {
          const skipEnd = r + fenceMatch[0].length;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          r = skipEnd;
          fenceChar = fenceMatch[1]![0]!;
          fenceLen = fenceMatch[1]!.length;
          lineStart = true;
          continue;
        }
        const hrMatch = HORIZONTAL_RULE_RE.exec(rest);
        if (hrMatch) {
          const skipEnd = r + hrMatch[0].length;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          r = skipEnd;
          lineStart = true;
          continue;
        }
        const prefixMatch = LINE_BLOCK_PREFIX_RE.exec(rest);
        if (prefixMatch) {
          const skipEnd = r + prefixMatch[0].length;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          r = skipEnd;
          continue;
        }
      }

      const ch = markdown.charAt(r);
      if (ch === "!" && markdown.charAt(r + 1) === "[") {
        const closeBracket = scanBalancedDelim(markdown, r + 1, "[", "]");
        const closeParen = closeBracket > 0 ? scanBalancedDelim(markdown, closeBracket + 1, "(", ")") : -1;
        if (closeParen > 0) {
          const skipEnd = closeParen + 1;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          r = skipEnd;
          if (v < plainText.length && plainText.charCodeAt(v) === 10) v += 1;
          lineStart = false;
          continue;
        }
      }
      if (ch === "[") {
        const closeBracket = scanBalancedDelim(markdown, r, "[", "]");
        const closeParen = closeBracket > 0 ? scanBalancedDelim(markdown, closeBracket + 1, "(", ")") : -1;
        if (closeParen > 0) {
          r += 1;
          linkDepth += 1;
          lineStart = false;
          continue;
        }
      }
      if (linkDepth > 0 && ch === "]" && markdown.charAt(r + 1) === "(") {
        const closeParen = scanBalancedDelim(markdown, r + 1, "(", ")");
        if (closeParen > 0) {
          const skipEnd = closeParen + 1;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          r = skipEnd;
          linkDepth -= 1;
          lineStart = false;
          continue;
        }
      }
      if (ch === "`") {
        const run = countBackticks(markdown, r);
        if (hasClosingBackticks(markdown, r + run, run)) {
          const skipEnd = r + run;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          r = skipEnd;
          inlineCodeTicks = run;
          lineStart = false;
          continue;
        }
      }
      if (ch === "\\" && BACKSLASH_ESCAPE_RE.test(markdown.slice(r, r + 2))) {
        r += 1;
        lineStart = false;
        if (mode === "markdownToPlain" && r >= clamped) break;
      }
    }

    const mc = markdown.charCodeAt(r);
    const rawPc = plainText.charCodeAt(v);
    const pc = rawPc === 160 ? 32 : rawPc;
    if (mc === pc) {
      r += 1;
      v += 1;
      lineStart = mc === 10;
    } else if ((pc === 10 || pc === 32 || pc === 9) && mc !== pc) {
      v += 1;
    } else {
      r += 1;
      lineStart = mc === 10;
    }
  }
  const result = mode === "plainToMarkdown" ? r : v;
  return Math.max(0, Math.min(result, destLen));
}

/**
 * Maps a character offset in `plainText` (extracted from ProseMirror) onto the
 * corresponding UTF-16 offset in `markdown` by aligning matching characters forward
 * while skipping Markdown syntax tokens (`#`, `*`, `_`, `` ` ``, `[`, etc.).
 */
export function mapPlainOffsetToMarkdown(
  markdown: string,
  plainText: string,
  plainOffset: number,
): number {
  return walkMarkdownPlainAlignment(markdown, plainText, plainOffset, "plainToMarkdown");
}

/**
 * Dual of `mapPlainOffsetToMarkdown`: maps a UTF-16 offset in canonical
 * `markdown` onto the corresponding offset in `plainText`.
 */
export function mapMarkdownOffsetToPlain(
  markdown: string,
  plainText: string,
  mdOffset: number,
): number {
  return walkMarkdownPlainAlignment(markdown, plainText, mdOffset, "markdownToPlain");
}

/**
 * Maps a UTF-16 offset in canonical Markdown back to the nearest valid
 * ProseMirror text cursor position inside `doc`.
 */
export function proseMirrorPosOfMarkdownOffset(
  doc: DocNode,
  mdOffset: number,
  markdownOverride?: string,
): number {
  const markdown = markdownOverride ?? editableMarkdownOf(doc);
  const fullPlain = doc.textBetween(0, doc.content.size, "\n\n", "\n");
  const plainTarget = mapMarkdownOffsetToPlain(markdown, fullPlain, mdOffset);
  if (plainTarget <= 0) return Selection.atStart(doc).from;
  if (plainTarget >= fullPlain.length) return Selection.atEnd(doc).to;

  let lo = 0;
  let hi = doc.content.size;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    const len = doc.textBetween(0, mid, "\n\n", "\n").length;
    if (len < plainTarget) lo = mid + 1;
    else hi = mid;
  }
  return TextSelection.near(doc.resolve(Math.min(lo, doc.content.size))).from;
}

/**
 * Extracts canonical Markdown from a ProseMirror `pageSchema` document while
 * preserving trailing horizontal spaces on the last textblock so completion
 * triggers (e.g. `@codex ` -> launch conditions) and live caret offsets never
 * lose a just-typed trailing space to CommonMark paragraph trimming.
 */
function normalizeEditableMarkdown(markdown: string): string {
  return markdown
    .replace(/\u00A0/gu, " ")
    .replace(/\\\[\\\[/gu, "[[")
    .replace(/!\\\[([^\]]+)\]\((attachment:[^)]+)\)/gu, "![$1]($2)");
}

export function editableMarkdownOf(doc: DocNode): string {
  const canonical = normalizeEditableMarkdown(trimTrailingNewlines(pageDocToMarkdown(doc)));
  const fullPlain = doc.textBetween(0, doc.content.size, "\n\n", "\n").replace(/\u00A0/gu, " ");
  let result = canonical;
  if (canonical.length === 0) {
    result = trailingAsciiSpaces(fullPlain);
  } else {
    // Restore trailing horizontal spaces on every non-code textblock (paragraphs,
    // list items, headings, blockquotes, table cells) that CommonMark trims during
    // serialization so typing `@agent ` or `model:opus ` at the end of any line
    // keeps completion and caret offsets aligned instead of trapping Enter.
    const insertions: Array<{ at: number; text: string }> = [];
    doc.descendants((node, pos) => {
      if (node.type.spec.code) return false;
      if (!node.isTextblock) return true;
      const blockPlain = node.textBetween(0, node.content.size, "\n\n", "\n").replace(/\u00A0/gu, " ");
      if (blockPlain.trim().length === 0) return false;
      const trailing = trailingAsciiSpaces(blockPlain);
      if (!trailing) return false;
      const plainEnd = doc.textBetween(0, pos + 1 + node.content.size, "\n\n", "\n").length;
      const nonSpacePlainEnd = plainEnd - trailing.length;
      let lineEnd = mapPlainOffsetToMarkdown(canonical, fullPlain, nonSpacePlainEnd);
      const parentName = doc.resolve(pos).parent.type.name;
      const inTableCell = node.type.name === "table_cell"
        || node.type.name === "table_header"
        || parentName === "table_cell"
        || parentName === "table_header";
      while (
        lineEnd < canonical.length
        && canonical[lineEnd] !== "\n"
        && (!inTableCell || canonical[lineEnd] !== "|")
      ) {
        lineEnd += 1;
      }
      if (inTableCell) {
        while (lineEnd > 0 && canonical[lineEnd - 1] === " ") lineEnd -= 1;
        insertions.push({ at: lineEnd, text: trailing });
        return false;
      }
      let existing = 0;
      while (existing < lineEnd && (canonical[lineEnd - 1 - existing] === " " || canonical[lineEnd - 1 - existing] === "\t")) {
        existing += 1;
      }
      if (trailing.length > existing) {
        insertions.push({ at: lineEnd, text: trailing.slice(existing) });
      }
      return false;
    });
    for (let index = insertions.length - 1; index >= 0; index -= 1) {
      const insertion = insertions[index]!;
      result = `${result.slice(0, insertion.at)}${insertion.text}${result.slice(insertion.at)}`;
    }
  }
  if (
    result.length > 0 &&
    doc.childCount > 1 &&
    doc.lastChild?.type.name === "paragraph" &&
    doc.lastChild.content.size === 0
  ) {
    return `${result}\n\n`;
  }
  return result;
}

/**
 * Computes the minimal `(start, oldEnd, insert)` UTF-16 slice needed to turn
 * `previous` into `next`.
 */
export function minimalTextPatch(
  previous: string,
  next: string,
): { readonly start: number; readonly oldEnd: number; readonly insert: string } {
  let start = 0;
  const maxPrefix = Math.min(previous.length, next.length);
  while (start < maxPrefix && previous.charCodeAt(start) === next.charCodeAt(start)) {
    start += 1;
  }
  let oldEnd = previous.length;
  let newEnd = next.length;
  while (oldEnd > start && newEnd > start && previous.charCodeAt(oldEnd - 1) === next.charCodeAt(newEnd - 1)) {
    oldEnd -= 1;
    newEnd -= 1;
  }
  return { start, oldEnd, insert: next.slice(start, newEnd) };
}

/**
 * Serializes a ProseMirror `pageSchema` document to canonical Markdown and maps
 * ProseMirror `{ from, to, head }` selection positions to strictly valid UTF-16
 * offsets obeying `0 <= caretOffset <= markdown.length` and
 * `0 <= selectionStart <= selectionEnd <= markdown.length`.
 */
export function markdownCursorOffsetsOf(
  doc: DocNode,
  from: number,
  to: number,
  head: number,
): MarkdownCursorOffsets {
  const markdown = editableMarkdownOf(doc);
  const fullPlain = doc.textBetween(0, doc.content.size, "\n\n", "\n");
  const safeFrom = Math.max(0, Math.min(from, doc.content.size));
  const safeTo = Math.max(safeFrom, Math.min(to, doc.content.size));
  const safeHead = Math.max(0, Math.min(head, doc.content.size));

  const plainStart = doc.textBetween(0, safeFrom, "\n\n", "\n").length;
  const plainEnd = doc.textBetween(0, safeTo, "\n\n", "\n").length;
  const plainHead = doc.textBetween(0, safeHead, "\n\n", "\n").length;

  const mappedStart = mapPlainOffsetToMarkdown(markdown, fullPlain, plainStart);
  const mappedEnd = Math.max(mappedStart, mapPlainOffsetToMarkdown(markdown, fullPlain, plainEnd));
  const mappedHead = mapPlainOffsetToMarkdown(markdown, fullPlain, plainHead);

  return {
    markdown,
    caretOffset: Math.max(0, Math.min(mappedHead, markdown.length)),
    selectionStart: Math.max(0, Math.min(mappedStart, markdown.length)),
    selectionEnd: Math.max(Math.min(mappedStart, markdown.length), Math.min(mappedEnd, markdown.length)),
  };
}

/**
 * Detects an active `@query` mention trigger immediately before the caret inside a
 * ProseMirror textblock (excluding code blocks and email addresses).
 */
export function detectActiveMentionQuery(doc: DocNode, pos: number): ActiveMentionQuery | null {
  if (pos < 1 || pos > doc.content.size) return null;
  const $pos = doc.resolve(pos);
  if (!$pos.parent.isTextblock || $pos.parent.type.spec.code) return null;
  const blockStart = $pos.start();
  const textBefore = doc.textBetween(blockStart, pos, "\n", "\uFFFC");
  const match = /(?:^|[\s(（[【「『,，;；:：])@([^\s@()[\]{}.,;:!?/\\]{0,40})$/u.exec(textBefore);
  if (!match) return null;
  const query = match[1] ?? "";
  const from = pos - query.length - 1;
  if (from < blockStart) return null;
  return { from, to: pos, query };
}

/** Filters and ranks Channel mention candidates for a given `@query`. */
export function filterMentionCandidates(
  candidates: readonly InlineMentionCandidate[],
  query: string,
  limit = 8,
): readonly InlineMentionCandidate[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return candidates.slice(0, limit);
  const exactPrefix: InlineMentionCandidate[] = [];
  const substring: InlineMentionCandidate[] = [];
  for (const item of candidates) {
    const token = item.token.toLowerCase();
    const label = item.label.toLowerCase();
    if (token.startsWith(needle) || label.startsWith(needle)) {
      exactPrefix.push(item);
    } else if (token.includes(needle) || label.includes(needle)) {
      substring.push(item);
    }
  }
  return [...exactPrefix, ...substring].slice(0, limit);
}

export {
  hasNonEmptyDocumentSelection,
  isInlineEditBypassTarget,
} from "./live-block-dom-helpers";
