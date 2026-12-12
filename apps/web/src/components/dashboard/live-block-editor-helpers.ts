import type { Node as DocNode } from "prosemirror-model";
import { Selection, TextSelection, type EditorState, type Transaction } from "prosemirror-state";
import { trailingAsciiSpaces, trimTrailingNewlines } from "@xmatrix/core-mbt";
import {
  hasIncompleteAgentDeclaration,
  landedCommandProjection,
  mergePageConverging,
  mergePageWords,
} from "@xmatrix/protocol";
import { pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import { isImeKeyDown } from "../../lib/ime-keydown";
import {
  isAgentBinding,
  updateComposerInvocationDraft,
  type ComposerInvocationBinding,
  type ComposerInvocationDraft,
} from "./composer-invocation-bindings";
import type { InlineMentionCandidate } from "./document-block-controls";
import {
  MARKDOWN_CODE_FENCE_CLOSE_RE,
  MARKDOWN_CODE_FENCE_OPEN_RE,
  MARKDOWN_CONTAINER_BLOCK_PREFIX_RE,
  MARKDOWN_HEADING_BLOCK_PREFIX_RE,
} from "./working-cursor-state";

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
/** Calm settle window while focused inside an edited existing block before waking Agents (`blur`/`shortcut` wakes immediately). */
export const LIVE_BLOCK_EDIT_NOTIFY_SETTLE_MS = 3_500;
export const LIVE_BLOCK_BROADCAST_THROTTLE_MS = 16;
/** Coalesce selection-only (arrow-key navigation) live draft broadcasts without delaying typing. */
export const LIVE_BLOCK_SELECTION_BROADCAST_THROTTLE_MS = 100;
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

export interface LiveBlockBlurPolicyInput {
  readonly hasDocumentFocus: boolean;
  readonly hasRelatedTarget: boolean;
  readonly pointerDownOutside: boolean;
  readonly attachmentPickerOpen?: boolean;
}

/**
 * Keeps an active `LiveBlockEditor` mounted in place when blur originates from
 * an OS-level window focus loss (e.g. macOS Dictation, voice-input floating HUD,
 * IME panel, or switching apps) or an in-flight attachment/file picker rather
 * than an in-app click or Tab transfer.
 * Dirty edits still flush in place on OS window blur while the caret stays
 * anchored so returning focus or voice-injected text never falls through to the
 * channel tail.
 */
export function shouldKeepLiveBlockOpenOnBlur(input: LiveBlockBlurPolicyInput): boolean {
  if (input.attachmentPickerOpen) return true;
  return !input.hasDocumentFocus && !input.hasRelatedTarget && !input.pointerDownOutside;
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
  /** True when the live ProseMirror doc differs structurally from the synced Y.Doc (e.g. empty paragraph, hard_break, trailing spaces). */
  readonly hasStructuralLocalDiff?: boolean;
}

export type CrdtAttachReconcileResult =
  | { readonly action: "keep_synced" }
  | { readonly action: "restore_local"; readonly body: string }
  | { readonly action: "merge"; readonly body: string };

/**
 * Reconciles the local ProseMirror document with a newly synced `Y.Doc` on CRDT
 * attach so stale pre-edit or pre-PATCH snapshots never pop back over newly
 * typed or already-committed local text (including pending blank lines,
 * hard breaks, or trailing spaces), while true concurrent remote edits are
 * three-way merged cleanly.
 */
export function reconcileCrdtAttachBody(input: CrdtAttachReconcileInput): CrdtAttachReconcileResult {
  const preSyncTrimmed = input.preSyncMd.trim();
  const syncedTrimmed = input.syncedMd.trim();
  if (syncedTrimmed.length === 0 && preSyncTrimmed.length > 0) {
    return { action: "restore_local", body: input.preSyncMd };
  }
  const hasLocalEdits =
    input.hasLocalHttpCommit
    || (
      input.hasUserDocChange
      && (
        input.preSyncMd !== input.preSyncBaseline
        || input.preSyncMd !== input.initialOpenBody
        || Boolean(input.hasStructuralLocalDiff)
      )
    );
  if (!hasLocalEdits) {
    return { action: "keep_synced" };
  }
  if (preSyncTrimmed === syncedTrimmed) {
    if (input.preSyncMd !== input.syncedMd || input.hasStructuralLocalDiff) {
      return { action: "restore_local", body: input.preSyncMd };
    }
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
  const merged = mergePageConverging(
    `${input.initialOpenBody}\n`,
    `${input.preSyncMd}\n`,
    `${input.syncedMd}\n`,
    "ours",
  );
  return { action: "merge", body: merged.text.replace(/\n$/u, "") };
}

/**
 * Builds a minimal structural ProseMirror replacement transaction between
 * `state.doc` and `targetDoc` using `findDiffStart` / `findDiffEnd`.
 * Preserves untouched Yjs CRDT item identities and peer cursors when
 * reconciling local pre-sync typing into a newly attached `Y.XmlFragment`.
 */
export function minimalDocDiffTransaction(state: EditorState, targetDoc: DocNode): Transaction | null {
  const diffStart = state.doc.content.findDiffStart(targetDoc.content);
  if (diffStart === null) return null;
  const diffEnd = state.doc.content.findDiffEnd(targetDoc.content);
  if (!diffEnd) return null;
  let endA = diffEnd.a;
  let endB = diffEnd.b;
  const overlap = diffStart - Math.min(endA, endB);
  if (overlap > 0) {
    endA += overlap;
    endB += overlap;
  }
  return state.tr.replace(diffStart, endA, targetDoc.slice(diffStart, endB));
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
 *   command was deleted, the block waits for `↵` / `⌘↵`.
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
  if (/(?:^|[\s([{"'“”‘’（）【】《》「」『』、，。；：！？\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}])[@＠]$/u.test(trimmedEnd)) return true;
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

const BLOCKQUOTE_STEP_RE = /^[ \t]*>[ \t]?/u;
const HORIZONTAL_RULE_RE = /^[ \t]*(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})(?:\n|$)/u;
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
    const fenceMatch = MARKDOWN_CODE_FENCE_OPEN_RE.exec(rest);
    if (fenceMatch) {
      r += fenceMatch[0].length;
      break;
    }
    const hrMatch = HORIZONTAL_RULE_RE.exec(rest);
    if (hrMatch) {
      r += hrMatch[0].length;
      continue;
    }
    const headingMatch = MARKDOWN_HEADING_BLOCK_PREFIX_RE.exec(rest);
    if (headingMatch) {
      r += headingMatch[0].length;
      break;
    }
    const containerMatch = MARKDOWN_CONTAINER_BLOCK_PREFIX_RE.exec(rest);
    if (containerMatch) {
      r += containerMatch[0].length;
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
  inlineOnly = false,
  recordPlainToMd?: Int32Array,
): number {
  const sourceLen = mode === "plainToMarkdown" ? plainText.length : markdown.length;
  const destLen = mode === "plainToMarkdown" ? markdown.length : plainText.length;
  const clamped = Math.max(0, Math.min(target, sourceLen));
  if (!recordPlainToMd) {
    if (clamped === 0) {
      return mode === "plainToMarkdown" ? (inlineOnly ? 0 : Math.min(skipLeadingBlockSyntax(markdown), destLen)) : 0;
    }
    if (clamped >= sourceLen) return destLen;
  }

  let r = 0;
  let v = 0;
  let lineStart = !inlineOnly;
  let fenceChar = "";
  let fenceLen = 0;
  let fenceIndent = 0;
  let fenceBlockquoteDepth = 0;
  let lineBlockquoteDepth = 0;
  let lineAfterBqStart = 0;
  let inlineCodeTicks = 0;
  let linkDepth = 0;
  let recordedV = -1;

  const advanceLineBreak = (nextR: number) => {
    lineStart = true;
    lineBlockquoteDepth = 0;
    lineAfterBqStart = nextR;
  };

  const recordAtCurrentV = () => {
    if (!recordPlainToMd || v <= recordedV) return;
    const adjusted = !inlineOnly
      && lineStart
      && fenceLen === 0
      && r < markdown.length
      && plainText.charCodeAt(v) !== 10
      ? r + skipLeadingBlockSyntax(markdown.slice(r))
      : r;
    const value = Math.max(0, Math.min(adjusted, destLen));
    for (let k = recordedV + 1; k <= v && k < recordPlainToMd.length; k += 1) {
      recordPlainToMd[k] = value;
    }
    recordedV = v;
  };

  if (recordPlainToMd) {
    recordPlainToMd[0] = inlineOnly ? 0 : Math.min(skipLeadingBlockSyntax(markdown), destLen);
    recordedV = 0;
  }

  while ((mode === "plainToMarkdown" ? v : r) < clamped && r < markdown.length && v < plainText.length) {
    recordAtCurrentV();
    if (fenceLen > 0) {
      if (!inlineOnly && lineStart) {
        let probe = r;
        for (let q = 0; q < fenceBlockquoteDepth; q += 1) {
          const bq = BLOCKQUOTE_STEP_RE.exec(markdown.slice(probe));
          if (!bq) break;
          probe += bq[0].length;
        }
        const closeMatch = MARKDOWN_CODE_FENCE_CLOSE_RE.exec(markdown.slice(probe));
        if (closeMatch && closeMatch[1]![0] === fenceChar && closeMatch[1]!.length >= fenceLen) {
          const skipEnd = probe + closeMatch[0].length;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          r = skipEnd;
          fenceChar = "";
          fenceLen = 0;
          fenceIndent = 0;
          fenceBlockquoteDepth = 0;
          advanceLineBreak(r);
          continue;
        }
        let stripped = 0;
        while (stripped < fenceIndent && probe < markdown.length && markdown.charCodeAt(probe) === 32) {
          probe += 1;
          stripped += 1;
        }
        if (probe > r) {
          if (mode === "markdownToPlain" && clamped < probe) break;
          r = probe;
        }
        lineStart = false;
        continue;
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
      if (!inlineOnly && lineStart) {
        const rest = markdown.slice(r);
        const fenceMatch = MARKDOWN_CODE_FENCE_OPEN_RE.exec(rest);
        if (fenceMatch) {
          const skipEnd = r + fenceMatch[0].length;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          fenceIndent = Math.max(0, r - lineAfterBqStart) + fenceMatch[1]!.length;
          fenceChar = fenceMatch[2]![0]!;
          fenceLen = fenceMatch[2]!.length;
          fenceBlockquoteDepth = lineBlockquoteDepth;
          r = skipEnd;
          advanceLineBreak(r);
          continue;
        }
        const hrMatch = HORIZONTAL_RULE_RE.exec(rest);
        if (hrMatch) {
          const skipEnd = r + hrMatch[0].length;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          r = skipEnd;
          advanceLineBreak(r);
          continue;
        }
        const headingMatch = MARKDOWN_HEADING_BLOCK_PREFIX_RE.exec(rest);
        if (headingMatch) {
          const skipEnd = r + headingMatch[0].length;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          r = skipEnd;
          lineStart = false;
          continue;
        }
        const containerMatch = MARKDOWN_CONTAINER_BLOCK_PREFIX_RE.exec(rest);
        if (containerMatch) {
          const skipEnd = r + containerMatch[0].length;
          if (mode === "markdownToPlain" && clamped < skipEnd) break;
          r = skipEnd;
          if (containerMatch[0].trimStart().startsWith(">")) {
            lineBlockquoteDepth += 1;
            lineAfterBqStart = r;
          }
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
      if (ch === "\\" && markdown.charAt(r + 1) === "\n") {
        const skipEnd = r + 1;
        if (mode === "markdownToPlain" && clamped < skipEnd) break;
        r = skipEnd;
        lineStart = false;
        continue;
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
      if (mc === 10) advanceLineBreak(r);
      else lineStart = false;
    } else if (
      fenceLen === 0
      && inlineCodeTicks === 0
      && (mc === 42 || mc === 95 || mc === 126)
    ) {
      r += 1;
      lineStart = false;
    } else if ((pc === 10 || pc === 32 || pc === 9) && mc !== pc) {
      v += 1;
    } else {
      r += 1;
      if (mc === 10) advanceLineBreak(r);
      else lineStart = false;
    }
  }
  if (
    mode === "plainToMarkdown"
    && !inlineOnly
    && lineStart
    && fenceLen === 0
    && r < markdown.length
    && plainText.charCodeAt(v) !== 10
  ) {
    r += skipLeadingBlockSyntax(markdown.slice(r));
  }
  if (mode === "markdownToPlain" && r < markdown.length && markdown.charCodeAt(r) !== 10) {
    while (v < plainText.length && plainText.charCodeAt(v) === 10) {
      v += 1;
    }
  }
  const result = mode === "plainToMarkdown" ? r : v;
  const clampedResult = Math.max(0, Math.min(result, destLen));
  if (recordPlainToMd) {
    for (let k = recordedV + 1; k < recordPlainToMd.length; k += 1) {
      recordPlainToMd[k] = k >= plainText.length ? destLen : clampedResult;
    }
  }
  return clampedResult;
}

function buildPlainToMarkdownTable(markdown: string, plainText: string): Int32Array {
  const table = new Int32Array(plainText.length + 1);
  if (plainText.length === 0) {
    table[0] = 0;
    return table;
  }
  walkMarkdownPlainAlignment(markdown, plainText, plainText.length, "plainToMarkdown", false, table);
  table[plainText.length] = markdown.length;
  return table;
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

interface MarkdownTableCellSpan {
  readonly pipeStart: number;
  readonly pipeEnd: number;
  readonly contentStart: number;
  readonly contentEnd: number;
}

interface MarkdownTableRowSpan {
  readonly lineStart: number;
  readonly lineEnd: number;
  readonly cells: readonly MarkdownTableCellSpan[];
}

interface MarkdownTableSpan {
  readonly mdStart: number;
  readonly mdEnd: number;
  readonly delimiterStart: number;
  readonly delimiterEnd: number;
  readonly rows: readonly MarkdownTableRowSpan[];
}

interface DocTableCellSpan {
  readonly node: DocNode;
  readonly contentStart: number;
  readonly contentEnd: number;
}

interface DocTableSpan {
  readonly pmStart: number;
  readonly pmEnd: number;
  readonly rows: readonly (readonly DocTableCellSpan[])[];
}

const TABLE_DELIMITER_LINE_RE = /^[ \t]*(?:>[ \t]*)*\|(?:[ \t]*:?-+?:?[ \t]*\|)+[ \t]*$/u;
const TABLE_ROW_PREFIX_RE = /^[ \t]*(?:>[ \t]*)*\|/u;

function parseMarkdownTableRow(
  markdown: string,
  lineStart: number,
  lineEnd: number,
): MarkdownTableRowSpan | null {
  const line = markdown.slice(lineStart, lineEnd);
  const prefix = TABLE_ROW_PREFIX_RE.exec(line);
  if (!prefix) return null;
  const pipes: number[] = [];
  let inlineTicks = 0;
  for (let i = prefix[0].length - 1; i < line.length; i += 1) {
    const ch = line.charAt(i);
    if (inlineTicks > 0) {
      if (ch === "`") {
        const run = countBackticks(line, i);
        if (run === inlineTicks) {
          inlineTicks = 0;
          i += run - 1;
        }
      }
      continue;
    }
    if (ch === "\\" && i + 1 < line.length) {
      i += 1;
      continue;
    }
    if (ch === "`") {
      const run = countBackticks(line, i);
      if (hasClosingBackticks(line, i + run, run)) {
        inlineTicks = run;
        i += run - 1;
        continue;
      }
    }
    if (ch === "|") {
      pipes.push(lineStart + i);
    }
  }
  if (pipes.length < 2) return null;
  const cells: MarkdownTableCellSpan[] = [];
  for (let c = 0; c < pipes.length - 1; c += 1) {
    const pipeStart = pipes[c]!;
    const pipeEnd = pipes[c + 1]!;
    const raw = markdown.slice(pipeStart + 1, pipeEnd);
    if (raw.trim().length === 0) {
      cells.push({
        pipeStart,
        pipeEnd,
        contentStart: pipeStart + 1,
        contentEnd: pipeStart + 1,
      });
      continue;
    }
    let contentStart = pipeStart + 1;
    let contentEnd = pipeEnd;
    if (markdown.charAt(contentStart) === " ") contentStart += 1;
    if (contentEnd > contentStart && markdown.charAt(contentEnd - 1) === " ") contentEnd -= 1;
    cells.push({ pipeStart, pipeEnd, contentStart, contentEnd });
  }
  return { lineStart, lineEnd, cells };
}

function findMarkdownTableSpans(markdown: string): MarkdownTableSpan[] {
  if (!markdown.includes("|")) return [];
  const lines: Array<{ start: number; end: number }> = [];
  let lineStart = 0;
  for (let i = 0; i <= markdown.length; i += 1) {
    if (i === markdown.length || markdown.charCodeAt(i) === 10) {
      lines.push({ start: lineStart, end: i });
      lineStart = i + 1;
    }
  }
  const tables: MarkdownTableSpan[] = [];
  let activeFence: string | null = null;
  for (let i = 0; i < lines.length; i += 1) {
    const cur = lines[i]!;
    const trimmed = markdown.slice(cur.start, cur.end).trimStart();
    if (activeFence !== null) {
      if (
        trimmed.startsWith(activeFence)
        && new RegExp(`^${activeFence[0]}{${activeFence.length},}[ \\t]*$`, "u").test(trimmed)
      ) {
        activeFence = null;
      }
      continue;
    }
    const fenceOpen = /^(`{3,}|~{3,})/u.exec(trimmed);
    if (fenceOpen) {
      activeFence = fenceOpen[1]!;
      continue;
    }
    const next = lines[i + 1];
    if (!next) continue;
    const nextText = markdown.slice(next.start, next.end);
    if (!TABLE_DELIMITER_LINE_RE.test(nextText)) continue;
    const headerRow = parseMarkdownTableRow(markdown, cur.start, cur.end);
    if (!headerRow) continue;
    const rows: MarkdownTableRowSpan[] = [headerRow];
    let lastLineEnd = next.end;
    let rowIdx = i + 2;
    while (rowIdx < lines.length) {
      const candidate = lines[rowIdx]!;
      const parsed = parseMarkdownTableRow(markdown, candidate.start, candidate.end);
      if (!parsed) break;
      rows.push(parsed);
      lastLineEnd = candidate.end;
      rowIdx += 1;
    }
    tables.push({
      mdStart: cur.start,
      mdEnd: lastLineEnd,
      delimiterStart: next.start,
      delimiterEnd: next.end,
      rows,
    });
    i = rowIdx - 1;
  }
  return tables;
}

function findDocTableSpans(doc: DocNode): DocTableSpan[] {
  const tables: DocTableSpan[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "table") return true;
    const rows: DocTableCellSpan[][] = [];
    let rowPos = pos + 1;
    for (let r = 0; r < node.childCount; r += 1) {
      const rowNode = node.child(r);
      const cells: DocTableCellSpan[] = [];
      let cellPos = rowPos + 1;
      for (let c = 0; c < rowNode.childCount; c += 1) {
        const cellNode = rowNode.child(c);
        cells.push({
          node: cellNode,
          contentStart: cellPos + 1,
          contentEnd: cellPos + 1 + cellNode.content.size,
        });
        cellPos += cellNode.nodeSize;
      }
      rows.push(cells);
      rowPos += rowNode.nodeSize;
    }
    tables.push({ pmStart: pos, pmEnd: pos + node.nodeSize, rows });
    return false;
  });
  return tables;
}

function trimSegmentNewlines(markdown: string, start: number, end: number): { start: number; end: number } {
  let s = start;
  let e = end;
  while (s < e && markdown.charCodeAt(s) === 10) s += 1;
  while (e > s && markdown.charCodeAt(e - 1) === 10) e -= 1;
  return { start: s, end: e };
}

function binarySearchPosInRange(
  doc: DocNode,
  rangeStart: number,
  rangeEnd: number,
  plainTarget: number,
  blockSep: string,
): number {
  let lo = rangeStart;
  let hi = rangeEnd;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    const len = doc.textBetween(rangeStart, mid, blockSep, "\n").length;
    if (len < plainTarget) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(rangeStart, Math.min(lo, rangeEnd));
}

interface TableSpanPair {
  docTable: DocTableSpan;
  mdTable: MarkdownTableSpan;
  prevPmEnd: number;
  prevMdEnd: number;
}

function pairTableSpans(
  docTables: readonly DocTableSpan[],
  mdTables: readonly MarkdownTableSpan[],
): TableSpanPair[] {
  const pairs: TableSpanPair[] = [];
  let prevPmEnd = 0;
  let prevMdEnd = 0;
  for (let i = 0; i < docTables.length; i += 1) {
    const docTable = docTables[i]!;
    const mdTable = mdTables[i]!;
    pairs.push({ docTable, mdTable, prevPmEnd, prevMdEnd });
    prevPmEnd = docTable.pmEnd;
    prevMdEnd = mdTable.mdEnd;
  }
  return pairs;
}

function tailSegmentAfterTables(
  docTables: readonly DocTableSpan[],
  mdTables: readonly MarkdownTableSpan[],
  markdown: string,
): { pmStart: number; mdStart: number; seg: { start: number; end: number } } {
  const pmStart = docTables[docTables.length - 1]?.pmEnd ?? 0;
  const mdStart = mdTables[mdTables.length - 1]?.mdEnd ?? 0;
  return { pmStart, mdStart, seg: trimSegmentNewlines(markdown, mdStart, markdown.length) };
}

function mapDocPosWithTablesToMarkdown(
  doc: DocNode,
  markdown: string,
  docTables: readonly DocTableSpan[],
  mdTables: readonly MarkdownTableSpan[],
  pos: number,
): number {
  const pairs = pairTableSpans(docTables, mdTables);
  for (const { docTable: dt, mdTable: mt, prevPmEnd, prevMdEnd } of pairs) {
    if (pos < dt.pmStart) {
      const seg = trimSegmentNewlines(markdown, prevMdEnd, mt.mdStart);
      if (seg.start >= seg.end) return seg.start;
      const segPlain = doc.textBetween(prevPmEnd, dt.pmStart, "\n\n", "\n");
      const segPlainPos = doc.textBetween(prevPmEnd, pos, "\n\n", "\n").length;
      const segMd = markdown.slice(seg.start, seg.end);
      return seg.start + mapPlainOffsetToMarkdown(segMd, segPlain, segPlainPos);
    }

    if (pos <= dt.pmEnd) {
      for (let r = 0; r < dt.rows.length; r += 1) {
        const dRow = dt.rows[r]!;
        const mRow = mt.rows[r];
        if (!mRow) continue;
        for (let c = 0; c < dRow.length; c += 1) {
          const dCell = dRow[c]!;
          const mCell = mRow.cells[c];
          if (!mCell) continue;
          if (pos <= dCell.contentEnd) {
            const clampedPos = Math.max(dCell.contentStart, Math.min(pos, dCell.contentEnd));
            const cellPlain = dCell.node.textBetween(0, dCell.node.content.size, "\n", "\n");
            const localPlainOffset = dCell.node.textBetween(0, clampedPos - dCell.contentStart, "\n", "\n").length;
            const cellMd = markdown.slice(mCell.contentStart, mCell.contentEnd);
            return mCell.contentStart + walkMarkdownPlainAlignment(cellMd, cellPlain, localPlainOffset, "plainToMarkdown", true);
          }
        }
      }
      return mt.mdEnd;
    }
  }

  const tail = tailSegmentAfterTables(docTables, mdTables, markdown);
  if (tail.seg.start >= tail.seg.end) return Math.min(tail.mdStart, markdown.length);
  const segPlain = doc.textBetween(tail.pmStart, doc.content.size, "\n\n", "\n");
  const segPlainPos = doc.textBetween(tail.pmStart, pos, "\n\n", "\n").length;
  const segMd = markdown.slice(tail.seg.start, tail.seg.end);
  return tail.seg.start + mapPlainOffsetToMarkdown(segMd, segPlain, segPlainPos);
}

function mapMarkdownOffsetWithTablesToDocPos(
  doc: DocNode,
  markdown: string,
  docTables: readonly DocTableSpan[],
  mdTables: readonly MarkdownTableSpan[],
  mdOffset: number,
): number {
  const clampedMd = Math.max(0, Math.min(mdOffset, markdown.length));
  const pairs = pairTableSpans(docTables, mdTables);
  for (const { docTable: dt, mdTable: mt, prevPmEnd, prevMdEnd } of pairs) {
    if (clampedMd < mt.mdStart) {
      const seg = trimSegmentNewlines(markdown, prevMdEnd, mt.mdStart);
      if (seg.start >= seg.end || clampedMd <= seg.start) {
        return TextSelection.near(doc.resolve(Math.min(prevPmEnd, doc.content.size))).from;
      }
      const segPlain = doc.textBetween(prevPmEnd, dt.pmStart, "\n\n", "\n");
      const segMd = markdown.slice(seg.start, seg.end);
      const localTarget = mapMarkdownOffsetToPlain(segMd, segPlain, clampedMd - seg.start);
      const found = binarySearchPosInRange(doc, prevPmEnd, dt.pmStart, localTarget, "\n\n");
      return TextSelection.near(doc.resolve(found)).from;
    }

    if (clampedMd <= mt.mdEnd) {
      if (clampedMd >= mt.delimiterStart && clampedMd <= mt.delimiterEnd) {
        const firstBodyCell = dt.rows[1]?.[0];
        if (firstBodyCell) return firstBodyCell.contentStart;
        const lastHeaderCell = dt.rows[0]?.[dt.rows[0].length - 1];
        if (lastHeaderCell) return lastHeaderCell.contentEnd;
      }
      for (let r = 0; r < mt.rows.length; r += 1) {
        const mRow = mt.rows[r]!;
        const dRow = dt.rows[r];
        if (!dRow || clampedMd > mRow.lineEnd) continue;
        for (let c = 0; c < mRow.cells.length; c += 1) {
          const mCell = mRow.cells[c]!;
          const dCell = dRow[c];
          if (!dCell) continue;
          if (clampedMd <= mCell.pipeEnd) {
            if (dCell.contentStart === dCell.contentEnd || clampedMd <= mCell.contentStart) {
              return dCell.contentStart;
            }
            if (clampedMd >= mCell.contentEnd) {
              return dCell.contentEnd;
            }
            const cellPlain = dCell.node.textBetween(0, dCell.node.content.size, "\n", "\n");
            const cellMd = markdown.slice(mCell.contentStart, mCell.contentEnd);
            const localPlain = walkMarkdownPlainAlignment(cellMd, cellPlain, clampedMd - mCell.contentStart, "markdownToPlain", true);
            return binarySearchPosInRange(doc, dCell.contentStart, dCell.contentEnd, localPlain, "\n");
          }
        }
        const lastCell = dRow[dRow.length - 1];
        if (lastCell) return lastCell.contentEnd;
      }
      const lastRow = dt.rows[dt.rows.length - 1];
      const lastCell = lastRow?.[lastRow.length - 1];
      return lastCell ? lastCell.contentEnd : TextSelection.near(doc.resolve(dt.pmEnd), -1).from;
    }

  }

  const tail = tailSegmentAfterTables(docTables, mdTables, markdown);
  if (tail.seg.start >= tail.seg.end) {
    return Selection.atEnd(doc).to;
  }
  if (clampedMd <= tail.seg.start) {
    return TextSelection.near(doc.resolve(Math.min(tail.pmStart, doc.content.size))).from;
  }
  if (clampedMd >= tail.seg.end) {
    return Selection.atEnd(doc).to;
  }
  const segPlain = doc.textBetween(tail.pmStart, doc.content.size, "\n\n", "\n");
  const segMd = markdown.slice(tail.seg.start, tail.seg.end);
  const localTarget = mapMarkdownOffsetToPlain(segMd, segPlain, clampedMd - tail.seg.start);
  const found = binarySearchPosInRange(doc, tail.pmStart, doc.content.size, localTarget, "\n\n");
  return TextSelection.near(doc.resolve(found)).from;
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
  const docTables = findDocTableSpans(doc);
  if (docTables.length > 0) {
    const mdTables = findMarkdownTableSpans(markdown);
    if (mdTables.length === docTables.length) {
      return mapMarkdownOffsetWithTablesToDocPos(doc, markdown, docTables, mdTables, mdOffset);
    }
  }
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

const editableMarkdownCache = new WeakMap<DocNode, string>();

export function editableMarkdownOf(doc: DocNode): string {
  const cached = editableMarkdownCache.get(doc);
  if (cached !== undefined) return cached;
  const computed = computeEditableMarkdown(doc);
  editableMarkdownCache.set(doc, computed);
  return computed;
}

function computeEditableMarkdown(doc: DocNode): string {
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
    const docTables = findDocTableSpans(doc);
    const mdTables = docTables.length > 0 ? findMarkdownTableSpans(canonical) : [];
    const useTableMap = docTables.length > 0 && mdTables.length === docTables.length;
    const insertions: Array<{ at: number; text: string }> = [];
    doc.descendants((node, pos) => {
      if (node.type.spec.code) return false;
      if (!node.isTextblock) return true;
      const blockPlain = node.textBetween(0, node.content.size, "\n\n", "\n").replace(/\u00A0/gu, " ");
      if (blockPlain.trim().length === 0) return false;
      const trailing = trailingAsciiSpaces(blockPlain);
      if (!trailing) return false;
      const parentName = doc.resolve(pos).parent.type.name;
      const inTableCell = node.type.name === "table_cell"
        || node.type.name === "table_header"
        || parentName === "table_cell"
        || parentName === "table_header";
      let lineEnd: number;
      if (useTableMap) {
        lineEnd = mapDocPosWithTablesToMarkdown(
          doc,
          canonical,
          docTables,
          mdTables,
          pos + 1 + node.content.size - trailing.length,
        );
      } else {
        const plainEnd = doc.textBetween(0, pos + 1 + node.content.size, "\n\n", "\n").length;
        const nonSpacePlainEnd = plainEnd - trailing.length;
        lineEnd = mapPlainOffsetToMarkdown(canonical, fullPlain, nonSpacePlainEnd);
      }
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
 * Trims unchanged Markdown prefix/suffix shared between `markdown.slice(start, oldEnd)`
 * and `insert` before applying a pinned Markdown-space patch via ProseMirror `insertText`.
 *
 * `planStaleSafeCompletionPatch` widens its pin to whitespace boundaries so stale completions
 * match the enclosing token (e.g. `\#` at line start, `- \#`, `> \#`, `## foo \#`, or `**#**`).
 * Unchanged prefix/suffix chars may be Markdown escapes (`\`) or emphasis delimiters (`*`, `**`)
 * absent from ProseMirror text; trimming them keeps those ProseMirror nodes/marks intact
 * instead of inserting literal `\` or `*` characters before the completed reference chip.
 */
export function narrowMarkdownPatchForProseMirror(
  markdown: string,
  patch: { readonly start: number; readonly oldEnd: number; readonly insert: string },
): { readonly start: number; readonly oldEnd: number; readonly insert: string } {
  const safeStart = Math.max(0, Math.min(patch.start, markdown.length));
  const safeOldEnd = Math.max(safeStart, Math.min(patch.oldEnd, markdown.length));
  const oldSlice = markdown.slice(safeStart, safeOldEnd);
  let { start, oldEnd, insert } = minimalTextPatch(oldSlice, patch.insert);
  if (start > 0 && oldSlice.charCodeAt(start - 1) >= 0xd800 && oldSlice.charCodeAt(start - 1) <= 0xdbff) {
    start -= 1;
    insert = oldSlice[start]! + insert;
  }
  if (oldEnd < oldSlice.length && oldSlice.charCodeAt(oldEnd) >= 0xdc00 && oldSlice.charCodeAt(oldEnd) <= 0xdfff) {
    insert += oldSlice[oldEnd]!;
    oldEnd += 1;
  }
  return { start: safeStart + start, oldEnd: safeStart + oldEnd, insert };
}

/**
 * Projects a UTF-16 caret offset from `previous` into `next` across the minimal
 * diff span so edits earlier in the document (e.g. remote CRDT updates in an
 * upper table row during attach) keep the caret anchored in the same cell/span.
 */
export function remapMarkdownOffsetAcrossDiff(
  previous: string,
  next: string,
  offset: number,
): number {
  const clamped = Math.max(0, Math.min(offset, previous.length));
  if (previous === next) return clamped;
  const patch = minimalTextPatch(previous, next);
  if (clamped <= patch.start) return clamped;
  if (clamped >= patch.oldEnd) {
    return Math.max(0, Math.min(next.length, clamped + (patch.insert.length - (patch.oldEnd - patch.start))));
  }
  return Math.max(0, Math.min(next.length, patch.start + patch.insert.length));
}

/**
 * Fast O(lineLen) guard for `LiveBlockEditor` selection changes: returns false
 * whenever the current collapsed caret cannot possibly activate `@`/`＠`, `/`,
 * `#`/`＃`, or `[[`/`【【` completion, letting arrow-key navigation bypass full-doc
 * `markdownCursorOffsetsOf` + `useComposerCompletion().setCursor()` React re-renders.
 */
export function textblockMayActivateCompletion(state: EditorState): boolean {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.isTextblock || $from.parent.type.spec.code) return false;
  const offset = $from.parentOffset;
  if (offset <= 0) return false;
  const before = $from.parent.textBetween(0, offset, undefined, "\uFFFC");
  // Slash command only triggers at offset 0 of the first block in the document.
  if ($from.index(0) === 0 && before.startsWith("/")) return true;
  if (before.includes("@") || before.includes("＠")) return true;
  if (before.includes("[[") || before.includes("【【")) return true;
  if (before.includes("#") || before.includes("＃")) return true;
  return false;
}

/**
 * Serializes a ProseMirror `pageSchema` document to canonical Markdown and maps
 * ProseMirror `{ from, to, head }` selection positions to strictly valid UTF-16
 * offsets obeying `0 <= caretOffset <= markdown.length` and
 * `0 <= selectionStart <= selectionEnd <= markdown.length`.
 */
interface CachedTablePair {
  readonly docTable: DocTableSpan;
  readonly mdTable: MarkdownTableSpan;
  readonly prevPmEnd: number;
  readonly prevMdEnd: number;
  readonly seg: { readonly start: number; readonly end: number };
  readonly segPlain: string;
  readonly segMd: string;
  segPlainToMd: Int32Array | null;
}

interface DocCursorIndex {
  readonly markdown: string;
  readonly fullPlain: string;
  fullPlainToMd: Int32Array | null;
  readonly docTables: readonly DocTableSpan[];
  readonly mdTables: readonly MarkdownTableSpan[];
  readonly tablePairs: readonly CachedTablePair[];
  readonly tableTail: {
    readonly pmStart: number;
    readonly mdStart: number;
    readonly seg: { readonly start: number; readonly end: number };
    readonly segPlain: string;
    readonly segMd: string;
    segPlainToMd: Int32Array | null;
  } | null;
  readonly blockStartPos: Int32Array;
  readonly blockPriorLen: Int32Array;
  readonly blockHasPriorText: Uint8Array;
  readonly blockCount: number;
}

const docCursorIndexCache = new WeakMap<DocNode, DocCursorIndex>();

function getDocCursorIndex(doc: DocNode): DocCursorIndex {
  const cached = docCursorIndexCache.get(doc);
  if (cached) return cached;
  const markdown = editableMarkdownOf(doc);
  const fullPlain = doc.textBetween(0, doc.content.size, "\n\n", "\n");
  const docTables = findDocTableSpans(doc);
  const mdTables = docTables.length > 0 ? findMarkdownTableSpans(markdown) : [];
  let tablePairs: CachedTablePair[] = [];
  let tableTail: DocCursorIndex["tableTail"] = null;
  if (docTables.length > 0 && mdTables.length === docTables.length) {
    tablePairs = pairTableSpans(docTables, mdTables).map(({ docTable, mdTable, prevPmEnd, prevMdEnd }) => {
      const seg = trimSegmentNewlines(markdown, prevMdEnd, mdTable.mdStart);
      const segPlain = seg.start < seg.end ? doc.textBetween(prevPmEnd, docTable.pmStart, "\n\n", "\n") : "";
      const segMd = seg.start < seg.end ? markdown.slice(seg.start, seg.end) : "";
      return { docTable, mdTable, prevPmEnd, prevMdEnd, seg, segPlain, segMd, segPlainToMd: null };
    });
    const tail = tailSegmentAfterTables(docTables, mdTables, markdown);
    tableTail = {
      pmStart: tail.pmStart,
      mdStart: tail.mdStart,
      seg: tail.seg,
      segPlain: tail.seg.start < tail.seg.end ? doc.textBetween(tail.pmStart, doc.content.size, "\n\n", "\n") : "",
      segMd: tail.seg.start < tail.seg.end ? markdown.slice(tail.seg.start, tail.seg.end) : "",
      segPlainToMd: null,
    };
  }
  const blockCount = doc.childCount;
  const blockStartPos = new Int32Array(blockCount);
  const blockPriorLen = new Int32Array(blockCount);
  const blockHasPriorText = new Uint8Array(blockCount);
  let pos = 0;
  let plainLen = 0;
  let hasText = false;
  for (let i = 0; i < blockCount; i += 1) {
    const child = doc.child(i);
    blockStartPos[i] = pos;
    blockPriorLen[i] = plainLen;
    blockHasPriorText[i] = hasText ? 1 : 0;
    const text = child.textBetween(0, child.content.size, "\n\n", "\n");
    if (text.length > 0) {
      if (hasText) plainLen += 2;
      plainLen += text.length;
      hasText = true;
    }
    pos += child.nodeSize;
  }
  const index: DocCursorIndex = {
    markdown,
    fullPlain,
    fullPlainToMd: null,
    docTables,
    mdTables,
    tablePairs,
    tableTail,
    blockStartPos,
    blockPriorLen,
    blockHasPriorText,
    blockCount,
  };
  docCursorIndexCache.set(doc, index);
  return index;
}

function fastPlainOffsetAt(doc: DocNode, index: DocCursorIndex, pos: number): number {
  if (pos <= 0 || index.blockCount === 0) return 0;
  if (pos >= doc.content.size) return index.fullPlain.length;
  // Binary search the top-level block containing `pos`.
  let lo = 0;
  let hi = index.blockCount - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if (index.blockStartPos[mid]! <= pos) lo = mid;
    else hi = mid - 1;
  }
  const blockPos = index.blockStartPos[lo]!;
  const block = doc.child(lo);
  if (pos <= blockPos) return index.blockPriorLen[lo]!;
  const inner = Math.min(pos - blockPos - 1, block.content.size);
  if (inner <= 0) return index.blockPriorLen[lo]!;
  const localText = block.textBetween(0, inner, "\n\n", "\n");
  if (localText.length === 0) return index.blockPriorLen[lo]!;
  return index.blockPriorLen[lo]! + (index.blockHasPriorText[lo] ? 2 : 0) + localText.length;
}

function fastPlainOffsetBetween(doc: DocNode, index: DocCursorIndex, startPos: number, endPos: number): number {
  if (endPos <= startPos) return 0;
  const absStart = fastPlainOffsetAt(doc, index, startPos);
  const absEnd = fastPlainOffsetAt(doc, index, endPos);
  if (absStart === 0) return absEnd;
  return doc.textBetween(startPos, endPos, "\n\n", "\n").length;
}

function mapDocPosWithCachedTablesToMarkdown(
  doc: DocNode,
  index: DocCursorIndex,
  pos: number,
): number {
  const { markdown, tablePairs, tableTail } = index;
  // Binary search first table whose `pmEnd >= pos`.
  let lo = 0;
  let hi = tablePairs.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (tablePairs[mid]!.docTable.pmEnd < pos) lo = mid + 1;
    else hi = mid;
  }
  if (lo < tablePairs.length) {
    const pair = tablePairs[lo]!;
    const { docTable: dt, mdTable: mt, prevPmEnd, seg, segPlain, segMd } = pair;
    if (pos < dt.pmStart) {
      if (seg.start >= seg.end) return seg.start;
      const segPlainPos = fastPlainOffsetBetween(doc, index, prevPmEnd, pos);
      if (!pair.segPlainToMd) pair.segPlainToMd = buildPlainToMarkdownTable(segMd, segPlain);
      const clamped = Math.max(0, Math.min(segPlainPos, segPlain.length));
      return seg.start + pair.segPlainToMd[clamped]!;
    }
    for (let r = 0; r < dt.rows.length; r += 1) {
      const dRow = dt.rows[r]!;
      const mRow = mt.rows[r];
      if (!mRow) continue;
      for (let c = 0; c < dRow.length; c += 1) {
        const dCell = dRow[c]!;
        const mCell = mRow.cells[c];
        if (!mCell) continue;
        if (pos <= dCell.contentEnd) {
          const clampedPos = Math.max(dCell.contentStart, Math.min(pos, dCell.contentEnd));
          const cellPlain = dCell.node.textBetween(0, dCell.node.content.size, "\n", "\n");
          const localPlainOffset = dCell.node.textBetween(0, clampedPos - dCell.contentStart, "\n", "\n").length;
          const cellMd = markdown.slice(mCell.contentStart, mCell.contentEnd);
          return mCell.contentStart + walkMarkdownPlainAlignment(cellMd, cellPlain, localPlainOffset, "plainToMarkdown", true);
        }
      }
    }
    return mt.mdEnd;
  }
  if (!tableTail || tableTail.seg.start >= tableTail.seg.end) {
    return Math.min(tableTail?.mdStart ?? markdown.length, markdown.length);
  }
  const segPlainPos = fastPlainOffsetBetween(doc, index, tableTail.pmStart, pos);
  if (!tableTail.segPlainToMd) tableTail.segPlainToMd = buildPlainToMarkdownTable(tableTail.segMd, tableTail.segPlain);
  const clamped = Math.max(0, Math.min(segPlainPos, tableTail.segPlain.length));
  return tableTail.seg.start + tableTail.segPlainToMd[clamped]!;
}

const cursorOffsetsCacheByDoc = new WeakMap<DocNode, {
  readonly from: number;
  readonly to: number;
  readonly head: number;
  readonly result: MarkdownCursorOffsets;
}>();

export function markdownCursorOffsetsOf(
  doc: DocNode,
  from: number,
  to: number,
  head: number,
): MarkdownCursorOffsets {
  const safeFrom = Math.max(0, Math.min(from, doc.content.size));
  const safeTo = Math.max(safeFrom, Math.min(to, doc.content.size));
  const safeHead = Math.max(0, Math.min(head, doc.content.size));
  const cached = cursorOffsetsCacheByDoc.get(doc);
  if (
    cached &&
    cached.from === safeFrom &&
    cached.to === safeTo &&
    cached.head === safeHead
  ) {
    return cached.result;
  }

  const index = getDocCursorIndex(doc);
  const { markdown, fullPlain } = index;
  let result: MarkdownCursorOffsets;

  if (index.tablePairs.length > 0) {
    const mappedStart = mapDocPosWithCachedTablesToMarkdown(doc, index, safeFrom);
    const mappedEnd = safeTo === safeFrom
      ? mappedStart
      : Math.max(mappedStart, mapDocPosWithCachedTablesToMarkdown(doc, index, safeTo));
    const mappedHead = safeHead === safeFrom
      ? mappedStart
      : safeHead === safeTo
        ? mappedEnd
        : mapDocPosWithCachedTablesToMarkdown(doc, index, safeHead);
    result = {
      markdown,
      caretOffset: Math.max(0, Math.min(mappedHead, markdown.length)),
      selectionStart: Math.max(0, Math.min(mappedStart, markdown.length)),
      selectionEnd: Math.max(Math.min(mappedStart, markdown.length), Math.min(mappedEnd, markdown.length)),
    };
    cursorOffsetsCacheByDoc.set(doc, { from: safeFrom, to: safeTo, head: safeHead, result });
    return result;
  }

  if (!index.fullPlainToMd) index.fullPlainToMd = buildPlainToMarkdownTable(markdown, fullPlain);
  const fullTable = index.fullPlainToMd;
  const plainStart = fastPlainOffsetAt(doc, index, safeFrom);
  const mappedStart = fullTable[Math.max(0, Math.min(plainStart, fullPlain.length))]!;
  const mappedEnd = safeTo === safeFrom
    ? mappedStart
    : Math.max(mappedStart, fullTable[Math.max(0, Math.min(fastPlainOffsetAt(doc, index, safeTo), fullPlain.length))]!);
  const mappedHead = safeHead === safeFrom
    ? mappedStart
    : safeHead === safeTo
      ? mappedEnd
      : fullTable[Math.max(0, Math.min(fastPlainOffsetAt(doc, index, safeHead), fullPlain.length))]!;

  result = {
    markdown,
    caretOffset: Math.max(0, Math.min(mappedHead, markdown.length)),
    selectionStart: Math.max(0, Math.min(mappedStart, markdown.length)),
    selectionEnd: Math.max(Math.min(mappedStart, markdown.length), Math.min(mappedEnd, markdown.length)),
  };
  cursorOffsetsCacheByDoc.set(doc, { from: safeFrom, to: safeTo, head: safeHead, result });
  return result;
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
  const match = /(?:^|[\s([{"'“”‘’（）【】《》「」『』,，;；:：、。！？\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}])[@＠]([^\s@＠()[\]{}.,;:!?/\\]{0,40})$/u.exec(textBefore);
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

export interface ReferenceBindingRewrite {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly reference: string;
}

/**
 * Purely extracts valid non-agent reference rewrites (`#channel` -> `channel:<id>`,
 * `[[page]]` -> `page:<id>`) from `draft` against `markdown`, ordered right-to-left
 * so a single ProseMirror/Yjs transaction can apply them in place without shifting
 * earlier offsets or bypassing CRDT via HTTP `PATCH`.
 */
export function planReferenceBindingRewrites(
  markdown: string,
  draft: ComposerInvocationDraft | undefined,
): {
  readonly rewritesDescending: readonly ReferenceBindingRewrite[];
  readonly canonicalMarkdown: string;
  readonly nextDraft: ComposerInvocationDraft | undefined;
} {
  if (!draft || !markdown) {
    return { rewritesDescending: [], canonicalMarkdown: markdown, nextDraft: draft };
  }
  const aligned = updateComposerInvocationDraft(draft, markdown);
  const matchedRefs: ReferenceBindingRewrite[] = [];
  let cursor = 0;
  let canonical = "";
  const shiftedAgentBindings: ComposerInvocationBinding[] = [];

  for (const binding of aligned.bindings) {
    if (binding.start < cursor || markdown.slice(binding.start, binding.end) !== binding.text) continue;
    canonical += markdown.slice(cursor, binding.start);
    cursor = binding.end;
    if (isAgentBinding(binding)) {
      shiftedAgentBindings.push({
        ...structuredClone(binding),
        start: canonical.length,
        end: canonical.length + binding.text.length,
      });
      canonical += binding.text;
    } else {
      matchedRefs.push({
        start: binding.start,
        end: binding.end,
        text: binding.text,
        reference: binding.reference,
      });
      canonical += binding.reference;
    }
  }
  canonical += markdown.slice(cursor);

  if (matchedRefs.length === 0) {
    return { rewritesDescending: [], canonicalMarkdown: markdown, nextDraft: draft };
  }
  return {
    rewritesDescending: [...matchedRefs].sort((a, b) => b.start - a.start),
    canonicalMarkdown: canonical,
    nextDraft: shiftedAgentBindings.length > 0
      ? { body: canonical, bindings: shiftedAgentBindings }
      : undefined,
  };
}

export {
  hasNonEmptyDocumentSelection,
  isInlineEditBypassTarget,
  shouldIgnoreChannelTailKeydown,
} from "./live-block-dom-helpers";
