import { writtenBlockCommands } from "@xmatrix/protocol";
import { pageSchema } from "@xmatrix/protocol/page-document";
import type { Node as DocNode } from "prosemirror-model";
import { Selection, TextSelection, type EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { ComposerField } from "@/components/dashboard/composer-editor";
import {
  editableMarkdownOf,
  markdownCursorOffsetsOf,
  minimalTextPatch,
  proseMirrorPosOfMarkdownOffset,
} from "@/components/dashboard/live-block-editor-helpers";
import { planStaleSafeCompletionPatch } from "@/components/dashboard/tcb-editor-pure-reducers";

/**
 * Exact 1:1 plain-text view of the active ProseMirror textblock for inline
 * completion (`@`, `/`, `#`, `[[`). Every inline leaf node (`hard_break`,
 * `image`, `markdown_inline`) has ProseMirror `nodeSize === 1` and maps to
 * exactly one UTF-16 code unit (`\n` for `hard_break`, `\uFFFC` otherwise),
 * so every offset `k` in `text` maps directly to `blockStart + k` in `state.doc`
 * without any Markdown serialization or escape roundtrip.
 */
export interface ActiveTextblockSnapshot {
  readonly blockStart: number;
  readonly text: string;
  readonly start: number;
  readonly end: number;
  readonly isFirstTopLevelBlock: boolean;
}

const inlineLeafChar = (node: DocNode): string => (node.type.name === "hard_break" ? "\n" : "\uFFFC");

export function activeTextblockSnapshot(state: EditorState): ActiveTextblockSnapshot | null {
  if (!state.selection.empty) return null;
  const { $from } = state.selection;
  if (!$from.parent.isTextblock || $from.parent.type.spec.code) return null;
  if (
    state.storedMarks?.some((mark) => mark.type === pageSchema.marks.code)
    || $from.marks().some((mark) => mark.type === pageSchema.marks.code)
  ) {
    return null;
  }
  const blockStart = $from.start();
  const text = $from.parent.textBetween(0, $from.parent.content.size, undefined, inlineLeafChar);
  const start = $from.parentOffset;
  const isFirstTopLevelBlock = $from.depth === 1 && $from.index(0) === 0;
  return { blockStart, text, start, end: start, isFirstTopLevelBlock };
}

export type PlannedTextblockCompletionEdit =
  | { readonly kind: "noop" }
  | { readonly kind: "rejected" }
  | {
      readonly kind: "apply";
      readonly pmFrom: number;
      readonly pmTo: number;
      readonly insert: string;
      readonly targetCaretPos: number | null;
      readonly selectedLocalSpan: { readonly start: number; readonly end: number } | null;
    };

/**
 * Plans a TCB-safe ProseMirror textblock replacement from a completion result
 * directly in textblock coordinates (`blockStart + offset`). Uses
 * `planStaleSafeCompletionPatch` whenever `baseBlockText` is supplied so stale
 * diverged completions never overwrite newly typed prose.
 */
export function planTextblockCompletionEdit(input: {
  readonly snap: ActiveTextblockSnapshot;
  readonly nextBlockText: string;
  readonly nextCursor?: number;
  readonly baseBlockText?: string;
  readonly selectedSpan?: { readonly start: number; readonly end: number; readonly text: string };
}): PlannedTextblockCompletionEdit {
  const { snap, nextBlockText, nextCursor, baseBlockText, selectedSpan } = input;
  const cur = snap.text;
  if (cur === nextBlockText) return { kind: "noop" };
  const patch = baseBlockText !== undefined
    ? planStaleSafeCompletionPatch(cur, baseBlockText, nextBlockText)
    : { ...minimalTextPatch(cur, nextBlockText), allowed: true as const };
  if (!patch.allowed) return { kind: "rejected" };
  const pmFrom = snap.blockStart + patch.start;
  const pmTo = snap.blockStart + patch.oldEnd;
  const exactBase = baseBlockText === undefined || cur === baseBlockText;
  const targetCaretPos = nextCursor !== undefined && exactBase
    ? snap.blockStart + Math.max(0, Math.min(nextCursor, nextBlockText.length))
    : null;
  let selectedLocalSpan: { readonly start: number; readonly end: number } | null = null;
  if (selectedSpan) {
    if (exactBase) {
      selectedLocalSpan = { start: selectedSpan.start, end: selectedSpan.end };
    } else {
      const idx = patch.insert.indexOf(selectedSpan.text);
      if (idx >= 0) {
        selectedLocalSpan = {
          start: patch.start + idx,
          end: patch.start + idx + selectedSpan.text.length,
        };
      }
    }
  }
  return { kind: "apply", pmFrom, pmTo, insert: patch.insert, targetCaretPos, selectedLocalSpan };
}

/**
 * True when the summon at `[summon.start, summon.end)` inside the active
 * ProseMirror textblock is already landed in `landedDraft` (full-block Markdown).
 * Consumes landed command keys in document order across earlier textblocks so
 * a newly typed duplicate summon in a later paragraph stays pending.
 */
export function isTextblockSummonLanded(
  doc: DocNode,
  landedDraft: string | undefined,
  blockStart: number,
  blockText: string,
  summon: { readonly start: number; readonly end: number } | undefined,
): boolean {
  if (!landedDraft || !summon) return false;
  const landed = new Map<string, number>();
  for (const command of writtenBlockCommands(landedDraft)) {
    landed.set(command.key, (landed.get(command.key) ?? 0) + 1);
  }
  if (landed.size === 0) return false;
  doc.nodesBetween(0, Math.max(0, blockStart - 1), (node, pos) => {
    if (!node.isTextblock) return true;
    if (pos + node.nodeSize > blockStart) return false;
    if (node.type.spec.code) return false;
    const text = node.textBetween(0, node.content.size, undefined, inlineLeafChar);
    for (const command of writtenBlockCommands(text)) {
      const remaining = landed.get(command.key) ?? 0;
      if (remaining > 0) landed.set(command.key, remaining - 1);
    }
    return false;
  });
  for (const command of writtenBlockCommands(blockText)) {
    const remaining = landed.get(command.key) ?? 0;
    const isLanded = remaining > 0;
    if (isLanded) landed.set(command.key, remaining - 1);
    if (command.kind === "summon" && command.start <= summon.start && command.end >= summon.end) {
      return isLanded;
    }
  }
  return false;
}

/** Maps a textblock-local `[start, end)` mention span onto the full document's Markdown offsets when exact text matches. */
export function resolveTextblockSelectionMarkdownSpan(
  doc: DocNode,
  fullMarkdown: string,
  blockStart: number,
  localSpan: { readonly start: number; readonly end: number },
  expectedText: string,
): { readonly start: number; readonly end: number } | undefined {
  const pmFrom = blockStart + localSpan.start;
  const pmTo = blockStart + localSpan.end;
  if (pmFrom < 0 || pmTo > doc.content.size || pmFrom > pmTo) return undefined;
  const mapped = markdownCursorOffsetsOf(doc, pmFrom, pmTo, pmTo);
  if (fullMarkdown.slice(mapped.selectionStart, mapped.selectionEnd) !== expectedText) return undefined;
  return { start: mapped.selectionStart, end: mapped.selectionEnd };
}

export interface TextblockCompletionApplyResult {
  readonly blockText: string;
  readonly fullMarkdown: string;
  readonly allowSlash: boolean;
  readonly selectedMdSpan?: { readonly start: number; readonly end: number };
}

function viewFocusControls(view: EditorView): Pick<ComposerField, "element" | "focus" | "blur"> {
  return {
    element: view.dom,
    focus(focusOptions?: FocusOptions) {
      if (view.isDestroyed) return;
      view.dom.focus(focusOptions);
      if (!view.hasFocus()) view.focus();
    },
    blur() {
      if (!view.isDestroyed) view.dom.blur();
    },
  };
}

/** Full-block Markdown `ComposerField` exposed on `view.dom.composerField` for timeline shell focus/read consumers. */
export function createMarkdownBlockComposerField(options: {
  readonly view: EditorView;
  readonly onSelectionSync?: () => void;
  readonly onFocusEndWithoutCompletion?: () => void;
}): ComposerField {
  const { view, onSelectionSync, onFocusEndWithoutCompletion } = options;
  const focusControls = viewFocusControls(view);
  return {
    ...focusControls,
    get value() {
      return view.isDestroyed ? "" : editableMarkdownOf(view.state.doc);
    },
    set value(_next: string) {
      // Unidirectional TCB boundary: whole-body assignment is fail-closed.
    },
    get selectionStart() {
      if (view.isDestroyed) return 0;
      const { from, to, head } = view.state.selection;
      return markdownCursorOffsetsOf(view.state.doc, from, to, head).selectionStart;
    },
    get selectionEnd() {
      if (view.isDestroyed) return 0;
      const { from, to, head } = view.state.selection;
      return markdownCursorOffsetsOf(view.state.doc, from, to, head).selectionEnd;
    },
    get disabled() {
      return false;
    },
    setSelectionRange(start: number, end: number) {
      if (view.isDestroyed) return;
      const md = editableMarkdownOf(view.state.doc);
      const pmStart = proseMirrorPosOfMarkdownOffset(view.state.doc, start, md);
      const pmEnd = start === end ? pmStart : proseMirrorPosOfMarkdownOffset(view.state.doc, end, md);
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pmStart, pmEnd)));
      onSelectionSync?.();
    },
    focusEndWithoutCompletion() {
      if (view.isDestroyed) return;
      const end = Selection.atEnd(view.state.doc);
      if (!view.state.selection.eq(end)) {
        view.dispatch(view.state.tr.setSelection(end).setMeta("liveBlockSync", true));
      }
      onFocusEndWithoutCompletion?.();
      focusControls.focus();
    },
  };
}

/** Lightweight `ComposerField` adapter over the active ProseMirror textblock (zero Markdown roundtrip). */
export function createTextblockCompletionField(options: {
  readonly view: EditorView;
  readonly isDisabled: () => boolean;
  readonly onValueSet?: (next: string) => void;
  readonly onSelectionSync?: (field: ComposerField) => void;
}): ComposerField {
  const { view, isDisabled, onValueSet, onSelectionSync } = options;
  const field: ComposerField = {
    ...viewFocusControls(view),
    get value() {
      return view.isDestroyed ? "" : (activeTextblockSnapshot(view.state)?.text ?? "");
    },
    set value(next: string) {
      onValueSet?.(next);
    },
    get selectionStart() {
      return view.isDestroyed ? 0 : (activeTextblockSnapshot(view.state)?.start ?? 0);
    },
    get selectionEnd() {
      return view.isDestroyed ? 0 : (activeTextblockSnapshot(view.state)?.end ?? 0);
    },
    get disabled() {
      return isDisabled();
    },
    setSelectionRange(start: number, end: number) {
      if (view.isDestroyed) return;
      const snap = activeTextblockSnapshot(view.state);
      if (!snap) return;
      const maxOffset = snap.text.length;
      const from = snap.blockStart + Math.max(0, Math.min(start, maxOffset));
      const to = snap.blockStart + Math.max(0, Math.min(end, maxOffset));
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)));
      onSelectionSync?.(field);
    },
  };
  return field;
}
