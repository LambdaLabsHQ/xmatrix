/**
 * Shared DOM builder and ProseMirror NodeView + marker-hiding plugin for GFM
 * Callouts (`> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]`).
 *
 * Uses the exact same `parseCalloutMarker` and Tailwind utility constants from
 * `callout-model.ts` as Read mode (`DocumentCalloutCard` in `callout-card.tsx`)
 * and Static/Public pages (`page-document-render.ts`) for 0px Read <-> Edit parity.
 */
import type { Node as DocNode } from "prosemirror-model";
import { PluginKey, type Plugin } from "prosemirror-state";
import { Decoration, DecorationSet, type NodeView } from "prosemirror-view";
import {
  createCachedSelectionDecorationPlugin,
  type CachedSelectionDecorationState,
  type SelectionRange,
} from "./cached-selection-decoration";
import {
  CALLOUT_BODY_CLASS,
  CALLOUT_CARD_BASE_CLASS,
  CALLOUT_CARD_TONE_CLASS,
  CALLOUT_HEADER_BASE_CLASS,
  CALLOUT_HEADER_TONE_CLASS,
  parseCalloutMarker,
  type CalloutKind,
  type ParsedCalloutPrefix,
} from "./callout-model";
import { createQuoteCopyButton } from "./quote-copy";
import { buildDocumentIconSvg } from "./code-block-frame";

const CALLOUT_ICON_PATHS: Record<CalloutKind, readonly string[]> = {
  note: ["M12 16v-4", "M12 8h.01"],
  tip: [
    "M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5",
    "M9 18h6",
    "M10 22h4",
  ],
  important: ["m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"],
  warning: [
    "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3",
    "M12 9v4",
    "M12 17h.01",
  ],
  caution: [
    "M12 16h.01",
    "M12 8v4",
    "M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z",
  ],
};

export function createCalloutHeaderDom(doc: Document, kind: CalloutKind, label: string): HTMLDivElement {
  const header = doc.createElement("div");
  header.className = `${CALLOUT_HEADER_BASE_CLASS} ${CALLOUT_HEADER_TONE_CLASS[kind]}`;
  header.contentEditable = "false";
  const span = doc.createElement("span");
  span.textContent = label;
  header.append(
    buildDocumentIconSvg(doc, "size-3.5 shrink-0", CALLOUT_ICON_PATHS[kind], kind === "note" ? { circle: { cx: "12", cy: "12", r: "10" } } : undefined),
    span,
  );
  return header;
}

export interface ProseMirrorCalloutMatch {
  readonly parsed: ParsedCalloutPrefix;
  /** Length of the raw `[!KIND]` prefix inside the opening text node. */
  readonly markerTextLen: number;
  /** True when the opening paragraph holds ONLY the marker (plus optional single trailing `<br>`). */
  readonly hideWholeFirstParagraph: boolean;
  /** True when a `hard_break` immediately follows the marker text node and should also be hidden. */
  readonly hideFollowingBreak: boolean;
}

export function detectProseMirrorBlockquoteCallout(node: DocNode): ProseMirrorCalloutMatch | null {
  if (node.type.name !== "blockquote" || node.childCount === 0) return null;
  const firstP = node.firstChild;
  if (!firstP || firstP.type.name !== "paragraph" || firstP.childCount === 0) return null;
  const firstLeaf = firstP.firstChild;
  if (!firstLeaf || !firstLeaf.isText || !firstLeaf.text) return null;
  const parsed = parseCalloutMarker(firstLeaf.text);
  if (!parsed) return null;
  const markerTextLen = firstLeaf.text.length - parsed.remainder.length;
  const secondLeaf = firstP.childCount > 1 ? firstP.child(1) : null;
  const hideFollowingBreak = !parsed.remainder && secondLeaf?.type.name === "hard_break";
  const hideWholeFirstParagraph =
    !parsed.remainder
    && (firstP.childCount === 1 || (hideFollowingBreak && firstP.childCount === 2));
  return {
    parsed,
    markerTextLen,
    hideWholeFirstParagraph,
    hideFollowingBreak,
  };
}

/**
 * Shared ProseMirror NodeView for `blockquote`: ordinary blockquotes keep the copy control
 * outside the editable body, while GFM alert blockquotes (`> [!NOTE]` etc.) render as the
 * exact same `<aside data-callout="...">` + header DOM as Read mode (`DocumentCalloutCard`)
 * and Static/Public pages (`page-document-render.ts`).
 */
export class BlockquoteCalloutView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private calloutKind: CalloutKind | null;
  private readonly headerEl: HTMLElement;

  constructor(private node: DocNode) {
    const match = detectProseMirrorBlockquoteCallout(node);
    this.calloutKind = match?.parsed.kind ?? null;
    if (!match) {
      const bq = document.createElement("blockquote");
      this.headerEl = createQuoteCopyButton(document);
      this.contentDOM = document.createElement("div");
      this.contentDOM.className = "[&>*:first-child]:mt-0 [&>.ProseMirror-widget:first-child+*]:mt-0";
      bq.append(this.headerEl, this.contentDOM);
      this.dom = bq;
      return;
    }
    const aside = document.createElement("aside");
    aside.dataset.callout = match.parsed.kind;
    aside.className = `${CALLOUT_CARD_BASE_CLASS} ${CALLOUT_CARD_TONE_CLASS[match.parsed.kind]}`;
    const header = createCalloutHeaderDom(document, match.parsed.kind, match.parsed.label);
    const body = document.createElement("div");
    body.className = CALLOUT_BODY_CLASS;
    aside.append(header, body);
    this.headerEl = header;
    this.dom = aside;
    this.contentDOM = body;
  }

  update(node: DocNode): boolean {
    if (node.type !== this.node.type) return false;
    const match = detectProseMirrorBlockquoteCallout(node);
    const nextKind = match?.parsed.kind ?? null;
    if (nextKind !== this.calloutKind) return false;
    this.node = node;
    return true;
  }

  stopEvent(event: Event): boolean {
    return this.headerEl.tagName === "BUTTON" && event.target instanceof Node && this.headerEl.contains(event.target);
  }

  ignoreMutation(mutation: { type: string; target: Node }): boolean {
    if (this.headerEl.contains(mutation.target)) {
      return true;
    }
    return mutation.type === "attributes" && mutation.target === this.dom;
  }
}

interface CalloutMarkerSpan {
  readonly pPos: number;
  readonly pEnd: number;
  readonly textStart: number;
  readonly markerEnd: number;
  readonly hideWholeFirstParagraph: boolean;
}

const CALLOUT_MARKER_KEY = new PluginKey<CachedSelectionDecorationState<CalloutMarkerSpan>>("document-callout-markers");

function collectCalloutMarkerSpans(doc: DocNode): readonly CalloutMarkerSpan[] {
  const spans: CalloutMarkerSpan[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "blockquote") return true;
    const match = detectProseMirrorBlockquoteCallout(node);
    if (!match) return true;
    const pPos = pos + 1;
    const firstP = node.firstChild!;
    const textStart = pPos + 1;
    const markerEnd = textStart + match.markerTextLen + (match.hideFollowingBreak ? 1 : 0);
    spans.push({
      pPos,
      pEnd: pPos + firstP.nodeSize,
      textStart,
      markerEnd,
      hideWholeFirstParagraph: match.hideWholeFirstParagraph,
    });
    return true;
  });
  return spans;
}

function isCalloutMarkerTouched(span: CalloutMarkerSpan, selection: SelectionRange): boolean {
  return selection.from <= span.markerEnd && selection.to >= span.textStart;
}

function buildCalloutMarkerDecorationsFromSpans(
  doc: DocNode,
  spans: readonly CalloutMarkerSpan[],
  selection: SelectionRange | null,
): DecorationSet {
  if (spans.length === 0) return DecorationSet.empty;
  const decorations: Decoration[] = [];
  for (let i = 0; i < spans.length; i += 1) {
    const span = spans[i]!;
    if (selection !== null && isCalloutMarkerTouched(span, selection)) {
      continue;
    }
    if (span.hideWholeFirstParagraph) {
      decorations.push(Decoration.node(span.pPos, span.pEnd, { class: "hidden" }));
    } else {
      decorations.push(Decoration.inline(span.textStart, span.markerEnd, { class: "hidden" }));
    }
  }
  return decorations.length > 0 ? DecorationSet.create(doc, decorations) : DecorationSet.empty;
}

/** Hides raw `[!KIND]` callout markers outside the caret so Edit matches Read mode at 0px delta. */
export function calloutMarkerPlugin(): Plugin<CachedSelectionDecorationState<CalloutMarkerSpan>> {
  return createCachedSelectionDecorationPlugin({
    key: CALLOUT_MARKER_KEY,
    collect: collectCalloutMarkerSpans,
    isActive: isCalloutMarkerTouched,
    build: buildCalloutMarkerDecorationsFromSpans,
  });
}
