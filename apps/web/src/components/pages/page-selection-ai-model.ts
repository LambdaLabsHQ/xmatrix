/**
 * Pure selection-anchored AI transform model for Memory Pages.
 *
 * All edits are previewed before touching the live collaborative Yjs document,
 * tracked via Yjs relative CRDT positions (`sharedPosition` / `anchorPosition`)
 * so concurrent edits never misdirect either Replace or Insert-below onto an
 * identical sibling paragraph, and applied as a single atomic ProseMirror
 * transaction (`sealDocumentCommand`) so undo works cleanly.
 */
import type { DocAiSelectionAction, DocAiTurnRequest } from "@xmatrix/protocol";
import { markdownToPageDoc } from "@xmatrix/protocol/page-document";
import { Slice, type Node as DocNode } from "prosemirror-model";
import { TextSelection, type EditorState, type Transaction } from "prosemirror-state";
import type * as Y from "yjs";
import { anchorPosition, sharedPosition } from "../document/document-relative-passage";
import { sealDocumentCommand } from "../document/document-transaction";
import type { DocumentSelectionAnchor } from "../document/document-selection-toolbar";

export interface PageSelectionAiDraft {
  readonly from: number;
  readonly to: number;
  readonly selectedText: string;
  readonly anchor: DocumentSelectionAnchor;
  /** Yjs CRDT relative positions captured from the live XmlFragment (follows exact item identity across concurrent edits). */
  readonly crdtFrom: unknown;
  readonly crdtTo: unknown;
  /** Snapshot doc reference at capture time (used when no Yjs binding is active). */
  readonly snapshotDoc?: DocNode;
}

export interface PageSelectionAiPreset {
  readonly action: Exclude<DocAiSelectionAction, "custom">;
  readonly labelEn: string;
  readonly labelZh: string;
}

export const PAGE_SELECTION_AI_PRESETS: readonly PageSelectionAiPreset[] = [
  { action: "rewrite", labelEn: "Rewrite", labelZh: "润色改写" },
  { action: "expand", labelEn: "Expand", labelZh: "扩写补充" },
  { action: "summarize", labelEn: "Summarize", labelZh: "精炼总结" },
  { action: "translate", labelEn: "Translate", labelZh: "翻译" },
];

export type PageSelectionAiApplyMode = "replace" | "insert_below";

export type PageSelectionAiApplyResult =
  | { readonly ok: true; readonly tr: Transaction }
  | { readonly ok: false; readonly reason: "empty_result" | "selection_changed" };

const CJK_RE = /[\u3400-\u9fff]/u;

export function defaultTranslateTarget(selectedText: string): string {
  return CJK_RE.test(selectedText) ? "English" : "Simplified Chinese";
}

export function readSelectionPlainText(doc: DocNode, from: number, to: number): string {
  const safeFrom = Math.max(0, Math.min(from, doc.content.size));
  const safeTo = Math.max(safeFrom, Math.min(to, doc.content.size));
  return doc.textBetween(safeFrom, safeTo, "\n", "\n");
}

/**
 * Captures a selection draft with leading/trailing horizontal whitespace
 * trimmed off the range and Yjs relative CRDT anchors attached when a live
 * fragment is bound, so both Replace and Insert-below follow the exact
 * originally selected passage across concurrent edits.
 */
export function captureSelectionAiDraft(
  state: EditorState,
  from: number,
  to: number,
  anchor: DocumentSelectionAnchor,
  fragment?: Y.XmlFragment | null,
): PageSelectionAiDraft | null {
  const doc = state.doc;
  let start = Math.max(0, Math.min(from, doc.content.size));
  let end = Math.max(start, Math.min(to, doc.content.size));
  while (start < end && /^[\t ]$/u.test(doc.textBetween(start, start + 1, "\n", "\n"))) {
    start += 1;
  }
  while (end > start && /^[\t ]$/u.test(doc.textBetween(end - 1, end, "\n", "\n"))) {
    end -= 1;
  }
  const selectedText = readSelectionPlainText(doc, start, end);
  if (!selectedText.trim()) return null;
  const crdtFrom = fragment ? sharedPosition(state, fragment, start) : null;
  const crdtTo = fragment ? sharedPosition(state, fragment, end, true) : null;
  return {
    from: start,
    to: end,
    selectedText,
    anchor,
    crdtFrom,
    crdtTo,
    snapshotDoc: doc,
  };
}

export function buildPageSelectionAiTurnRequest(input: {
  readonly pageId: string | null;
  readonly action: DocAiSelectionAction;
  readonly selectedText: string;
  readonly customPrompt?: string;
  readonly locale: "en" | "zh";
}): DocAiTurnRequest {
  const trimmedCustom = input.customPrompt?.trim() ?? "";
  const targetLocale = input.action === "translate" ? defaultTranslateTarget(input.selectedText) : undefined;
  return {
    prompt: input.action === "custom" ? trimmedCustom : input.action,
    tier: "auto",
    taskKind: "doc_edit",
    containerKind: "page",
    ...(input.pageId ? { pageId: input.pageId } : {}),
    locale: input.locale,
    history: [],
    selectionEdit: {
      action: input.action,
      selectedText: input.selectedText,
      ...(targetLocale ? { targetLocale } : {}),
    },
  };
}

/**
 * Resolves the live ProseMirror range corresponding to `draft`:
 * 1. If Yjs CRDT anchors (`crdtFrom`/`crdtTo`) and `fragment` are available,
 *    resolves exact CRDT item identity and verifies the excerpt text is still
 *    intact (correctly tracks the 2nd of two identical paragraphs when edits
 *    are inserted above it!).
 * 2. Without Yjs anchors: if the document has not changed since capture
 *    (`state.doc === draft.snapshotDoc`), uses the exact captured range; if
 *    the document mutated, NEVER trusts stale numeric offsets (which could hit
 *    an identical sibling paragraph) and ONLY relocates when a single unique
 *    exact match exists across the document.
 */
export function resolveSelectionAiTargetRange(
  state: EditorState,
  draft: Pick<PageSelectionAiDraft, "from" | "to" | "selectedText" | "crdtFrom" | "crdtTo" | "snapshotDoc">,
  fragment?: Y.XmlFragment | null,
): { readonly from: number; readonly to: number } | null {
  const doc = state.doc;
  const needle = draft.selectedText;
  if (!needle) return null;

  if (fragment && draft.crdtFrom !== null && draft.crdtFrom !== undefined && draft.crdtTo !== null && draft.crdtTo !== undefined) {
    const resolvedFrom = anchorPosition(state, fragment, draft.crdtFrom);
    const resolvedTo = anchorPosition(state, fragment, draft.crdtTo);
    if (resolvedFrom === null || resolvedTo === null || resolvedFrom >= resolvedTo) {
      return null;
    }
    return readSelectionPlainText(doc, resolvedFrom, resolvedTo) === needle
      ? { from: resolvedFrom, to: resolvedTo }
      : null;
  }

  if (draft.snapshotDoc && doc === draft.snapshotDoc) {
    if (draft.from >= 0 && draft.to <= doc.content.size && draft.from < draft.to) {
      if (readSelectionPlainText(doc, draft.from, draft.to) === needle) {
        return { from: draft.from, to: draft.to };
      }
    }
    return null;
  }

  // Document mutated without CRDT anchors: relocate ONLY if a single unambiguous match exists.
  const chars: string[] = [];
  const positions: number[] = [];
  let sawTextblock = false;
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      if (sawTextblock) {
        chars.push("\n");
        positions.push(-1);
      }
      sawTextblock = true;
      node.descendants((child, childOffset) => {
        if (child.isText && child.text) {
          const base = pos + 1 + childOffset;
          for (let i = 0; i < child.text.length; i += 1) {
            chars.push(child.text[i]!);
            positions.push(base + i);
          }
        }
      });
      return false;
    }
    return true;
  });

  const flat = chars.join("");
  const firstIdx = flat.indexOf(needle);
  if (firstIdx === -1) return null;
  // Refuse ambiguous relocation if the exact excerpt appears more than once.
  if (flat.indexOf(needle, firstIdx + 1) !== -1) return null;

  const startPos = positions[firstIdx];
  const endPos = positions[firstIdx + needle.length - 1];
  if (startPos === undefined || endPos === undefined || startPos < 0 || endPos < 0) return null;
  const relocated = { from: startPos, to: endPos + 1 };
  return readSelectionPlainText(doc, relocated.from, relocated.to) === needle ? relocated : null;
}

export function applySelectionAiResult(
  state: EditorState,
  draft: Pick<PageSelectionAiDraft, "from" | "to" | "selectedText" | "crdtFrom" | "crdtTo" | "snapshotDoc">,
  resultMarkdown: string,
  mode: PageSelectionAiApplyMode,
  fragment?: Y.XmlFragment | null,
): PageSelectionAiApplyResult {
  const trimmed = resultMarkdown.trim();
  if (!trimmed) return { ok: false, reason: "empty_result" };

  const parsed = state.schema.nodeFromJSON(markdownToPageDoc(trimmed).toJSON());
  if (parsed.childCount === 0) return { ok: false, reason: "empty_result" };

  const target = resolveSelectionAiTargetRange(state, draft, fragment);
  if (!target) return { ok: false, reason: "selection_changed" };

  if (mode === "insert_below") {
    const $to = state.doc.resolve(target.to);
    const insertPos = $to.depth >= 1
      ? Math.min($to.after(1), state.doc.content.size)
      : state.doc.content.size;
    let tr = state.tr.replace(insertPos, insertPos, parsed.slice(0));
    const caretPos = Math.min(insertPos + parsed.content.size, tr.doc.content.size);
    tr = tr.setSelection(TextSelection.near(tr.doc.resolve(caretPos), -1));
    return { ok: true, tr: sealDocumentCommand(tr) };
  }

  const $from = state.doc.resolve(target.from);
  const $to = state.doc.resolve(target.to);
  const inlineParagraphReplace =
    $from.sameParent($to)
    && $from.parent.isTextblock
    && !$from.parent.type.spec.code
    && parsed.childCount === 1
    && parsed.firstChild?.type.name === "paragraph";

  let tr = inlineParagraphReplace
    ? state.tr.replaceRange(target.from, target.to, new Slice(parsed.firstChild!.content, 0, 0))
    : state.tr.replaceRange(target.from, target.to, parsed.slice(0));
  const afterPos = Math.max(0, Math.min(tr.mapping.map(target.to, 1), tr.doc.content.size));
  tr = tr.setSelection(TextSelection.near(tr.doc.resolve(afterPos), -1));
  return { ok: true, tr: sealDocumentCommand(tr) };
}
