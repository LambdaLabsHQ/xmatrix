import type { Node as DocNode } from "prosemirror-model";
import { Selection, TextSelection, type EditorState, type Transaction } from "prosemirror-state";
import { trailingAsciiSpaces, trimTrailingNewlines } from "@xmatrix/core-mbt";
import {
  hasIncompleteAgentDeclaration,
  isMentionOpenBoundary,
  landedCommandProjection,
  mergePageConverging,
  mergePageWords,
} from "@xmatrix/protocol";
import { markdownToPageDocSources, pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import { updateComposerInvocationDraft, type ComposerInvocationDraft } from "./composer-invocation-bindings";
import type { InlineMentionCandidate } from "./document-block-controls";
import {
  pemDecideCrdtAttach,
  pemIsLiveBlockImeInputEvent,
  pemIsLiveBlockImeKeyEvent,
  pemMinimalTextPatch,
  pemRemapMarkdownOffsetAcrossDiff,
  pemShouldDeferLiveBlockCommit,
  pemShouldKeepLiveBlockOpenOnBlur,
} from "#mbt/page_editor_models";

export const LIVE_BLOCK_BROADCAST_THROTTLE_MS = 16;
export const LIVE_BLOCK_SELECTION_BROADCAST_THROTTLE_MS = 100;
export const LIVE_BLOCK_KEEPALIVE_MS = 10_000;
export const LIVE_BLOCK_CRDT_ATTACH_QUIET_MS = 120;
export const LIVE_BLOCK_CRDT_SYNC_WAIT_MS = 2_000;
export const LIVE_BLOCK_IME_SETTLE_MS = 60;

export function isLiveBlockCodeSelection(state: EditorState): boolean {
  const { $from } = state.selection;
  if (!$from.parent.isTextblock || $from.parent.type.spec.code) return true;
  const codeMark = pageSchema.marks.code;
  return Boolean(codeMark && (state.storedMarks?.some((m) => m.type === codeMark) || $from.marks().some((m) => m.type === codeMark)));
}

export function isLiveBlockImeInputEvent(input: { readonly inputType?: string | null; readonly isComposing?: boolean }): boolean {
  return pemIsLiveBlockImeInputEvent(input.inputType ?? undefined, Boolean(input.isComposing));
}

export function isLiveBlockImeKeyEvent(input: { readonly isComposing?: boolean; readonly key?: string; readonly keyCode?: number }): boolean {
  return pemIsLiveBlockImeKeyEvent(Boolean(input.isComposing), input.key, input.keyCode ?? 0);
}

export function shouldDeferLiveBlockCommit(input: { readonly composing: boolean; readonly viewComposing: boolean; readonly settling: boolean }): boolean {
  return pemShouldDeferLiveBlockCommit(input.composing, input.viewComposing, input.settling);
}

export interface LiveBlockBlurPolicyInput {
  readonly hasDocumentFocus: boolean;
  readonly hasRelatedTarget: boolean;
  readonly pointerDownOutside: boolean;
  readonly attachmentPickerOpen?: boolean;
}

export function shouldKeepLiveBlockOpenOnBlur(input: LiveBlockBlurPolicyInput): boolean {
  return pemShouldKeepLiveBlockOpenOnBlur(
    input.hasDocumentFocus,
    input.hasRelatedTarget,
    input.pointerDownOutside,
    Boolean(input.attachmentPickerOpen),
  );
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

export function decideCrdtAttach(input: CrdtAttachCheckInput): CrdtAttachDecision {
  const decision = pemDecideCrdtAttach(
    input.composing,
    input.committing,
    input.lastUserInputAt,
    input.now,
    input.quietMs,
    input.hasLocalHttpCommit,
    input.lastConfirmedServerBody,
    input.syncedMd,
    input.hasReceivedPostCommitSync,
  );
  if (decision.action === "attach") return { action: "attach" };
  if (decision.reason === "quiet_window") {
    return { action: "defer", reason: "quiet_window", waitMs: decision.waitMs };
  }
  return { action: "defer", reason: decision.reason as "composing" | "committing" | "awaiting_http_sync" };
}

export interface CrdtAttachReconcileInput {
  readonly initialOpenBody: string;
  readonly preSyncBaseline: string;
  readonly preHttpCommitServerBody: string;
  readonly preSyncMd: string;
  readonly syncedMd: string;
  readonly hasUserDocChange: boolean;
  readonly hasLocalHttpCommit: boolean;
  readonly hasLocalSessionEdits?: boolean;
  readonly hasStructuralLocalDiff?: boolean;
}

export type CrdtAttachReconcileResult =
  | { readonly action: "keep_synced" }
  | { readonly action: "restore_local"; readonly body: string }
  | { readonly action: "merge"; readonly body: string };

export function reconcileCrdtAttachBody(input: CrdtAttachReconcileInput): CrdtAttachReconcileResult {
  const preTrim = input.preSyncMd.trim();
  const syncedTrim = input.syncedMd.trim();
  if (!syncedTrim && preTrim) return { action: "restore_local", body: input.preSyncMd };
  const hasLocalEdits = input.hasLocalHttpCommit
    || Boolean(input.hasLocalSessionEdits && (input.preSyncMd !== input.syncedMd || Boolean(input.hasStructuralLocalDiff)))
    || (
      input.hasUserDocChange
      && (input.preSyncMd !== input.preSyncBaseline || input.preSyncMd !== input.initialOpenBody || Boolean(input.hasStructuralLocalDiff))
    );
  if (!hasLocalEdits) return { action: "keep_synced" };
  if (preTrim === syncedTrim) {
    return input.preSyncMd !== input.syncedMd || input.hasStructuralLocalDiff
      ? { action: "restore_local", body: input.preSyncMd }
      : { action: "keep_synced" };
  }
  if (
    syncedTrim === input.initialOpenBody.trim()
    || syncedTrim === input.preSyncBaseline.trim()
    || syncedTrim === input.preHttpCommitServerBody.trim()
  ) {
    return { action: "restore_local", body: input.preSyncMd };
  }
  const baseBody = input.hasLocalHttpCommit && input.preHttpCommitServerBody.trim().length > 0
    ? input.preHttpCommitServerBody
    : input.preSyncBaseline.trim().length > 0 && input.preSyncBaseline.trim() !== preTrim
      ? input.preSyncBaseline
      : input.initialOpenBody;
  const base = `${baseBody}\n`;
  const ours = `${input.preSyncMd}\n`;
  const theirs = `${input.syncedMd}\n`;
  const wordMerge = mergePageWords(base, ours, theirs);
  const merged = wordMerge.ok ? wordMerge.text : mergePageConverging(base, ours, theirs, "ours").text;
  return { action: "merge", body: merged.replace(/\n$/u, "") };
}

export function minimalDocDiffTransaction(state: EditorState, targetDoc: DocNode): Transaction | null {
  const diffStart = state.doc.content.findDiffStart(targetDoc.content);
  const diffEnd = diffStart !== null ? state.doc.content.findDiffEnd(targetDoc.content) : null;
  if (diffStart === null || !diffEnd) return null;
  const overlap = Math.max(0, diffStart - Math.min(diffEnd.a, diffEnd.b));
  return state.tr.replace(diffStart, diffEnd.a + overlap, targetDoc.slice(diffStart, diffEnd.b + overlap));
}

export function isDeferrableImeDecorationTransaction(
  transaction: Pick<Transaction, "docChanged" | "selectionSet" | "storedMarksSet">,
  isComposing: boolean,
): boolean {
  return isComposing && !transaction.docChanged && !transaction.selectionSet && !transaction.storedMarksSet;
}

export function liveBlockPauseLanding(mode: "edit" | "insert", baselineMarkdown: string, currentMarkdown: string): string | null {
  if (isBareLiveTrigger(currentMarkdown)) return null;
  const landing = landedCommandProjection(mode === "edit" ? baselineMarkdown : "", currentMarkdown);
  return landing === null || hasIncompleteAgentDeclaration(landing) ? null : landing;
}

export function shouldBufferLiveBlockAutoCommit(mode: "edit" | "insert", baselineMarkdown: string, currentMarkdown: string): boolean {
  const landing = liveBlockPauseLanding(mode, baselineMarkdown, currentMarkdown);
  return landing === null || landing.trim() === (mode === "edit" ? baselineMarkdown : "").trim();
}

function isBareLiveTrigger(markdown: string): boolean {
  if (/(?:^|[^A-Za-z0-9_&/#＃:])[#＃]$/u.test(markdown)) return true;
  const trimmedEnd = markdown.trimEnd();
  if (!trimmedEnd) return false;
  const last = trimmedEnd[trimmedEnd.length - 1];
  if ((last === "@" || last === "＠") && isMentionOpenBoundary(trimmedEnd, trimmedEnd.length - 1)) return true;
  return /(?:^|\s)(?:\[\[|【【)$/u.test(trimmedEnd) || /(?:^|\n)[ \t]*\/$/u.test(trimmedEnd);
}

export interface MarkdownCursorOffsets {
  readonly markdown: string;
  readonly caretOffset: number;
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

export interface ActiveMentionQuery {
  readonly from: number;
  readonly to: number;
  readonly query: string;
}

const TABLE_DELIM_RE = /^[ \t]*(?:>[ \t]*)*\|(?:[ \t]*:?-+?:?[ \t]*\|)+[ \t]*$/u;
const TABLE_ROW_RE = /^[ \t]*(?:>[ \t]*)*\|/u;

/** Collects raw `pipe + 1` offsets for every cell of GFM tables (only used to place empty cells). */
function tableCellPipeStarts(markdown: string): number[][][] {
  if (!markdown.includes("|")) return [];
  const lines = markdown.split("\n");
  const starts: number[] = [];
  for (let i = 0, off = 0; i < lines.length; i += 1) { starts.push(off); off += lines[i]!.length + 1; }
  const rowPipes = (idx: number): number[] | null => {
    const line = lines[idx]!;
    const prefix = TABLE_ROW_RE.exec(line);
    if (!prefix) return null;
    const pipes: number[] = [];
    for (let i = prefix[0].length - 1, ticks = 0; i < line.length; i += 1) {
      const ch = line[i]!;
      if (ch === "\\" && ticks === 0 && i + 1 < line.length) { i += 1; continue; }
      if (ch === "`") {
        let run = 1;
        while (line[i + run] === "`") run += 1;
        ticks = ticks === 0 ? run : run === ticks ? 0 : ticks;
        i += run - 1;
        continue;
      }
      if (ticks === 0 && ch === "|") pipes.push(starts[idx]! + i + 1);
    }
    return pipes.length >= 2 ? pipes.slice(0, -1) : null;
  };
  const tables: number[][][] = [];
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i]!.trimStart();
    if (fence) { if (trimmed.startsWith(fence) && trimmed.replaceAll(fence[0]!, "").trim() === "") fence = null; continue; }
    const open = /^(`{3,}|~{3,})/u.exec(trimmed);
    if (open) { fence = open[1]!; continue; }
    if (i + 1 >= lines.length || !TABLE_DELIM_RE.test(lines[i + 1]!)) continue;
    const header = rowPipes(i);
    if (!header) continue;
    const rows = [header];
    for (i += 2; i < lines.length; i += 1) {
      const row = rowPipes(i);
      if (!row) { i -= 1; break; }
      rows.push(row);
    }
    tables.push(rows);
  }
  return tables;
}

interface TextblockEntry {
  readonly node: DocNode;
  readonly contentStart: number;
  readonly isTableCell: boolean;
  readonly tableIdx: number;
  readonly rowIdx: number;
  readonly cellIdx: number;
}

function collectTextblocks(doc: DocNode): TextblockEntry[] {
  const blocks: TextblockEntry[] = [];
  let tableIdx = -1, rowIdx = -1, cellIdx = -1;
  const walk = (parent: DocNode, base: number, inCell: boolean) => {
    for (let i = 0, pos = base; i < parent.childCount; i += 1) {
      const child = parent.child(i);
      const name = child.type.name;
      if (name === "table") { tableIdx += 1; rowIdx = -1; walk(child, pos + 1, false); }
      else if (name === "table_row") { rowIdx += 1; cellIdx = -1; walk(child, pos + 1, false); }
      else if (name === "table_cell" || name === "table_header") {
        cellIdx += 1;
        if (child.isTextblock) blocks.push({ node: child, contentStart: pos + 1, isTableCell: true, tableIdx, rowIdx, cellIdx });
        else walk(child, pos + 1, true);
      } else if (child.isTextblock) blocks.push({ node: child, contentStart: pos + 1, isTableCell: inCell, tableIdx, rowIdx, cellIdx });
      else if (!child.isLeaf) walk(child, pos + 1, inCell);
      pos += child.nodeSize;
    }
  };
  walk(doc, 0, false);
  return blocks;
}

interface DocSourceMap {
  readonly markdown: string;
  readonly startAt: Int32Array;
  readonly endAt: Int32Array;
  readonly caretPm: number[];
  readonly caretMd: number[];
}

const docSourceMapCache = new WeakMap<DocNode, DocSourceMap>();

function buildDocSourceMap(doc: DocNode, markdown: string): DocSourceMap {
  const cached = docSourceMapCache.get(doc);
  if (cached && cached.markdown === markdown) return cached;

  const startAt = new Int32Array(doc.content.size + 1).fill(-1);
  const endAt = new Int32Array(doc.content.size + 1).fill(-1);
  const caretPm: number[] = [];
  const caretMd: number[] = [];
  const docBlocks = collectTextblocks(doc);
  const recordSpan = (contentStart: number, len: number, offsetAt: (off: number) => number) => {
    for (let off = 0; off <= len; off += 1) {
      const pm = contentStart + off;
      const md = offsetAt(off);
      if (startAt[pm] < 0) startAt[pm] = md;
      if (endAt[pm] < 0) endAt[pm] = md;
      caretPm.push(pm);
      caretMd.push(md);
    }
  };

  if (markdown.trim().length === 0) {
    for (const b of docBlocks) recordSpan(b.contentStart, b.node.content.size, (off) => Math.min(off, markdown.length));
    const map: DocSourceMap = { markdown, startAt, endAt, caretPm, caretMd };
    docSourceMapCache.set(doc, map);
    return map;
  }

  const parsed = markdownToPageDocSources(markdown);
  const isIncluded = (b: TextblockEntry) => b.isTableCell || b.node.content.size > 0;
  const parsedBlocks = collectTextblocks(parsed.doc).filter(isIncluded);
  const matchedByStart = new Map<number, TextblockEntry>();
  docBlocks.filter(isIncluded).forEach((b, i) => { if (i < parsedBlocks.length) matchedByStart.set(b.contentStart, parsedBlocks[i]!); });
  const pipeStarts = docBlocks.some((b) => b.isTableCell && b.node.content.size === 0) ? tableCellPipeStarts(markdown) : [];

  let lastOffset = 0;
  for (let bi = 0; bi < docBlocks.length; bi += 1) {
    const block = docBlocks[bi]!;
    const pBlock = matchedByStart.get(block.contentStart);
    const docSize = block.node.content.size;
    if (!pBlock) {
      const md = bi === docBlocks.length - 1 ? markdown.length : lastOffset;
      recordSpan(block.contentStart, docSize, () => md);
      continue;
    }
    const pSize = pBlock.node.content.size;
    if (pSize === 0) {
      const rawBase = block.isTableCell ? (pipeStarts[block.tableIdx]?.[block.rowIdx]?.[block.cellIdx] ?? lastOffset) : lastOffset;
      const base = Math.max(0, Math.min(rawBase, markdown.length));
      recordSpan(block.contentStart, docSize, (off) => Math.min(markdown.length, base + off));
      lastOffset = Math.min(markdown.length, base + docSize);
      continue;
    }
    let blockLastEnd = lastOffset;
    for (let off = 0; off < pSize; off += 1) {
      const s = parsed.sources[pBlock.contentStart + off]!;
      const e = parsed.ends[pBlock.contentStart + off]!;
      if (s >= 0) startAt[block.contentStart + off] = s;
      if (e >= 0) { endAt[block.contentStart + off + 1] = e; blockLastEnd = e; }
    }
    let running = startAt[block.contentStart]! >= 0 ? startAt[block.contentStart]! : lastOffset;
    recordSpan(block.contentStart, docSize, (off) => {
      const pm = block.contentStart + off;
      const md = off < pSize
        ? (startAt[pm]! >= 0 ? startAt[pm]! : endAt[pm]! >= 0 ? endAt[pm]! : running)
        : off === pSize
          ? (endAt[pm]! >= 0 ? endAt[pm]! : blockLastEnd)
          : Math.min(markdown.length, blockLastEnd + (off - pSize));
      running = endAt[pm + 1]! >= 0 ? endAt[pm + 1]! : md;
      return md;
    });
    lastOffset = Math.min(markdown.length, blockLastEnd + Math.max(0, docSize - pSize));
  }
  const map: DocSourceMap = { markdown, startAt, endAt, caretPm, caretMd };
  docSourceMapCache.set(doc, map);
  return map;
}

function lowerBound(arr: readonly number[] | Int32Array, target: number): number {
  let lo = 0, hi = arr.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid]! < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function mapPmToMdOffset(map: DocSourceMap, pos: number, edge: "start" | "end" | "caret"): number {
  const { startAt, endAt, caretPm, caretMd, markdown } = map;
  const clamped = Math.max(0, Math.min(pos, startAt.length - 1));
  if (edge === "start" && startAt[clamped]! >= 0) return startAt[clamped]!;
  if (edge === "end" && endAt[clamped]! >= 0) return endAt[clamped]!;
  if (caretPm.length === 0) return 0;
  let idx = lowerBound(caretPm, clamped);
  if (caretPm[idx]! > clamped && idx > 0 && edge === "end") idx -= 1;
  return Math.max(0, Math.min(caretMd[idx]!, markdown.length));
}

export function proseMirrorPosOfMarkdownOffset(doc: DocNode, mdOffset: number, markdownOverride?: string): number {
  const markdown = markdownOverride ?? editableMarkdownOf(doc);
  if (mdOffset <= 0) return Selection.atStart(doc).from;
  if (mdOffset >= markdown.length) return Selection.atEnd(doc).to;
  const { caretPm, caretMd, endAt } = buildDocSourceMap(doc, markdown);
  if (caretPm.length === 0) return Selection.atStart(doc).from;
  let idx = lowerBound(caretMd, mdOffset);
  const pm = caretPm[idx]!;
  const boundaryEnd = endAt[pm]! >= 0 ? endAt[pm]! : caretMd[idx]!;
  if (idx > 0 && mdOffset < boundaryEnd && mdOffset - caretMd[idx - 1]! < boundaryEnd - mdOffset) idx -= 1;
  return TextSelection.near(doc.resolve(Math.min(caretPm[idx]!, doc.content.size))).from;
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
  const canonical = trimTrailingNewlines(pageDocToMarkdown(doc))
    .replace(/\u00A0/gu, " ")
    .replace(/\\\[\\\[/gu, "[[")
    .replace(/!\\\[([^\]]+)\]\((attachment:[^)]+)\)/gu, "![$1]($2)");
  let result = canonical;
  if (!canonical) {
    result = trailingAsciiSpaces(doc.textBetween(0, doc.content.size, "\n\n", "\n").replace(/\u00A0/gu, " "));
  } else {
    const trailingBlocks: Array<{ block: TextblockEntry; trailing: string; idx: number }> = [];
    let nonEmptyIdx = 0;
    for (const block of collectTextblocks(doc)) {
      const idx = nonEmptyIdx;
      if (block.isTableCell || block.node.content.size > 0) nonEmptyIdx += 1;
      if (block.node.type.spec.code) continue;
      const plain = block.node.textBetween(0, block.node.content.size, "\n\n", "\n").replace(/\u00A0/gu, " ");
      const trailing = plain.trim() ? trailingAsciiSpaces(plain) : "";
      if (trailing) trailingBlocks.push({ block, trailing, idx });
    }
    if (trailingBlocks.length > 0) {
      const parsed = markdownToPageDocSources(canonical);
      const parsedBlocks = collectTextblocks(parsed.doc).filter((b) => b.isTableCell || b.node.content.size > 0);
      const insertions: Array<{ at: number; text: string }> = [];
      for (const { block, trailing, idx } of trailingBlocks) {
        const pBlock = parsedBlocks[idx];
        let at = pBlock && pBlock.node.content.size > 0 ? parsed.ends[pBlock.contentStart + pBlock.node.content.size - 1]! : -1;
        if (at < 0) continue;
        while (at < canonical.length && canonical[at] !== "\n" && (!block.isTableCell || canonical[at] !== "|")) at += 1;
        if (block.isTableCell) {
          while (at > 0 && canonical[at - 1] === " ") at -= 1;
          insertions.push({ at, text: trailing });
        } else {
          let existing = 0;
          while (existing < at && (canonical[at - 1 - existing] === " " || canonical[at - 1 - existing] === "\t")) existing += 1;
          if (trailing.length > existing) insertions.push({ at, text: trailing.slice(existing) });
        }
      }
      for (let i = insertions.length - 1; i >= 0; i -= 1) {
        result = `${result.slice(0, insertions[i]!.at)}${insertions[i]!.text}${result.slice(insertions[i]!.at)}`;
      }
    }
  }
  return result && doc.childCount > 1 && doc.lastChild?.type.name === "paragraph" && doc.lastChild.content.size === 0
    ? `${result}\n\n` : result;
}

export function minimalTextPatch(previous: string, next: string): { readonly start: number; readonly oldEnd: number; readonly insert: string } {
  const patch = pemMinimalTextPatch(previous, next);
  return { start: patch.start, oldEnd: patch.oldEnd, insert: patch.insert };
}

export function remapMarkdownOffsetAcrossDiff(previous: string, next: string, offset: number): number {
  return pemRemapMarkdownOffsetAcrossDiff(previous, next, offset);
}

export function textblockMayActivateCompletion(state: EditorState): boolean {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.isTextblock || $from.parent.type.spec.code || $from.parentOffset <= 0) return false;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "\uFFFC");
  return ($from.index(0) === 0 && before.startsWith("/")) || /[@＠#＃]|\[\[|【【/u.test(before);
}

const cursorOffsetsCacheByDoc = new WeakMap<DocNode, { readonly from: number; readonly to: number; readonly head: number; readonly result: MarkdownCursorOffsets }>();

export function markdownCursorOffsetsOf(doc: DocNode, from: number, to: number, head: number): MarkdownCursorOffsets {
  const size = doc.content.size;
  const safeFrom = Math.max(0, Math.min(from, size));
  const safeTo = Math.max(safeFrom, Math.min(to, size));
  const safeHead = Math.max(0, Math.min(head, size));
  const cached = cursorOffsetsCacheByDoc.get(doc);
  if (cached && cached.from === safeFrom && cached.to === safeTo && cached.head === safeHead) return cached.result;
  const markdown = editableMarkdownOf(doc);
  const map = buildDocSourceMap(doc, markdown);
  const start = Math.max(0, Math.min(mapPmToMdOffset(map, safeFrom, "start"), markdown.length));
  const end = safeTo === safeFrom ? start : Math.max(start, Math.min(mapPmToMdOffset(map, safeTo, "end"), markdown.length));
  const caretOffset = safeHead === safeFrom ? start : safeHead === safeTo ? end : Math.max(0, Math.min(mapPmToMdOffset(map, safeHead, "caret"), markdown.length));
  const result: MarkdownCursorOffsets = { markdown, caretOffset, selectionStart: start, selectionEnd: end };
  cursorOffsetsCacheByDoc.set(doc, { from: safeFrom, to: safeTo, head: safeHead, result });
  return result;
}

export function detectActiveMentionQuery(doc: DocNode, pos: number): ActiveMentionQuery | null {
  if (pos < 1 || pos > doc.content.size) return null;
  const $pos = doc.resolve(pos);
  if (!$pos.parent.isTextblock || $pos.parent.type.spec.code) return null;
  const blockStart = $pos.start();
  const textBefore = doc.textBetween(blockStart, pos, "\n", "\uFFFC");
  const match = /[@＠]([^\s@＠*()[\]{}.,;:!?/\\]{0,40})$/u.exec(textBefore);
  if (!match) return null;
  const query = match[1] ?? "";
  const atIndex = textBefore.length - query.length - 1;
  const from = pos - query.length - 1;
  return from >= blockStart && isMentionOpenBoundary(textBefore, atIndex) ? { from, to: pos, query } : null;
}

export function filterMentionCandidates(candidates: readonly InlineMentionCandidate[], query: string, limit = 8): readonly InlineMentionCandidate[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return candidates.slice(0, limit);
  const prefix: InlineMentionCandidate[] = [];
  const sub: InlineMentionCandidate[] = [];
  for (const item of candidates) {
    const token = item.token.toLowerCase(), label = item.label.toLowerCase();
    if (token.startsWith(needle) || label.startsWith(needle)) prefix.push(item);
    else if (token.includes(needle) || label.includes(needle)) sub.push(item);
  }
  return [...prefix, ...sub].slice(0, limit);
}

export interface ReferenceBindingRewrite {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly reference: string;
}

export function planReferenceBindingRewrites(
  markdown: string,
  draft: ComposerInvocationDraft | undefined,
): { readonly rewritesDescending: readonly ReferenceBindingRewrite[]; readonly canonicalMarkdown: string; readonly nextDraft: ComposerInvocationDraft | undefined } {
  if (!draft || !markdown) return { rewritesDescending: [], canonicalMarkdown: markdown, nextDraft: draft };
  const matched: ReferenceBindingRewrite[] = [];
  let cursor = 0, canonical = "";
  for (const b of updateComposerInvocationDraft(draft, markdown).bindings) {
    if (b.start < cursor || markdown.slice(b.start, b.end) !== b.text) continue;
    canonical += `${markdown.slice(cursor, b.start)}${b.reference}`;
    cursor = b.end;
    matched.push({ start: b.start, end: b.end, text: b.text, reference: b.reference });
  }
  if (matched.length === 0) return { rewritesDescending: [], canonicalMarkdown: markdown, nextDraft: draft };
  return {
    rewritesDescending: [...matched].sort((a, b) => b.start - a.start),
    canonicalMarkdown: `${canonical}${markdown.slice(cursor)}`,
    nextDraft: undefined,
  };
}

export { hasNonEmptyDocumentSelection, isInlineEditBypassTarget, shouldIgnoreChannelTailKeydown } from "./live-block-dom-helpers";
