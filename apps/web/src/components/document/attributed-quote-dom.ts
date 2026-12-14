/**
 * Shared DOM helpers and ProseMirror decoration plugin for attributed quotes
 * (`> passage\n\n— [label](href)`).
 *
 * Uses the exact same utility class constants and source classification from
 * `attributed-quote-model.ts` as Read mode (`page-doc-react-renderer.tsx`) and
 * Static/Public Pages (`page-document-render.ts`) for 0px Read <-> Edit parity.
 */
import type { Node as DocNode } from "prosemirror-model";
import { PluginKey, type Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import {
  createCachedSelectionDecorationPlugin,
  type CachedSelectionDecorationState,
  type SelectionRange,
} from "./cached-selection-decoration";
import {
  ATTRIBUTED_QUOTE_BODY_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_ARROW_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_EDITING_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_HOST_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_ICON_CLASS,
  classifyAttributedQuoteSource,
  isSafeAttributionHref,
  matchAttributionPrefix,
  type AttributedQuoteSource,
  type AttributedQuoteSourceKind,
} from "./attributed-quote-model";
import { detectProseMirrorBlockquoteCallout } from "./callout-dom";
import { buildDocumentIconSvg } from "./code-block-frame";

const ATTRIBUTION_ICON_PATHS: Record<AttributedQuoteSourceKind, readonly string[]> = {
  web: [
    "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20",
    "M2 12h20",
  ],
  page: [
    "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z",
    "M14 2v4a2 2 0 0 0 2 2h4",
    "M10 9H8",
    "M16 13H8",
    "M16 17H8",
  ],
  channel: [
    "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
  ],
  link: [
    "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71",
    "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71",
  ],
};

const ARROW_UP_RIGHT_PATHS = ["M7 7h10v10", "M7 17 17 7"] as const;

export function createAttributedQuoteIconDom(
  doc: Document,
  kind: AttributedQuoteSourceKind,
): HTMLElement | SVGSVGElement {
  return buildDocumentIconSvg(
    doc,
    ATTRIBUTED_QUOTE_SOURCE_ICON_CLASS,
    ATTRIBUTION_ICON_PATHS[kind],
    kind === "web" ? { circle: { cx: "12", cy: "12", r: "10" } } : undefined,
  );
}

export function createAttributedQuoteSuffixDom(
  doc: Document,
  source: AttributedQuoteSource,
): HTMLSpanElement | null {
  if (source.kind !== "web") return null;
  const wrap = doc.createElement("span");
  wrap.className = ATTRIBUTED_QUOTE_SOURCE_HOST_CLASS;
  wrap.contentEditable = "false";
  wrap.setAttribute("aria-hidden", "true");
  if (source.showHost && source.host) {
    const dot = doc.createElement("span");
    dot.textContent = "·";
    const host = doc.createElement("span");
    host.textContent = source.host;
    wrap.append(dot, host);
  }
  wrap.append(
    buildDocumentIconSvg(doc, ATTRIBUTED_QUOTE_SOURCE_ARROW_CLASS, ARROW_UP_RIGHT_PATHS),
  );
  return wrap;
}

export interface ProseMirrorAttributionParagraphMatch {
  readonly source: AttributedQuoteSource;
  /** UTF-16 length of the leading `"— "` prefix in the paragraph's opening text node. */
  readonly prefixLen: number;
  /** Document offset where the link text starts (immediately after `"— "`). */
  readonly linkStart: number;
  /** Document offset where the link text ends. */
  readonly linkEnd: number;
}

export function detectProseMirrorAttributionParagraph(
  pNode: DocNode,
  pPos: number,
): ProseMirrorAttributionParagraphMatch | null {
  if (pNode.type.name !== "paragraph" || pNode.childCount < 2) return null;
  const first = pNode.child(0);
  if (!first.isText || !first.text || first.marks.length > 0) return null;
  const prefixLen = matchAttributionPrefix(first.text);
  if (prefixLen === null) return null;

  let href: string | null = null;
  let label = "";
  let offset = pPos + 1 + first.nodeSize;
  const linkStart = offset;
  let linkEnd = offset;
  let seenTrailingWhitespace = false;

  for (let i = 1; i < pNode.childCount; i += 1) {
    const child = pNode.child(i);
    if (!child.isText) return null;
    const text = child.text ?? "";
    const linkMark = child.marks.find((mark) => mark.type.name === "link");
    if (linkMark && !seenTrailingWhitespace) {
      const markHref = typeof linkMark.attrs?.href === "string" ? linkMark.attrs.href : "";
      if (!isSafeAttributionHref(markHref)) return null;
      if (href === null) href = markHref;
      else if (href !== markHref) return null;
      label += text;
      offset += child.nodeSize;
      linkEnd = offset;
      continue;
    }
    if (href !== null && child.marks.length === 0 && !text.trim()) {
      seenTrailingWhitespace = true;
      offset += child.nodeSize;
      continue;
    }
    return null;
  }

  if (!href || !label.trim()) return null;
  return {
    source: classifyAttributedQuoteSource(href, label),
    prefixLen,
    linkStart,
    linkEnd,
  };
}

interface AttributedQuoteEntry {
  readonly quoteFrom: number;
  readonly quoteTo: number;
  readonly sourceFrom: number;
  readonly sourceTo: number;
  readonly match: ProseMirrorAttributionParagraphMatch;
}

const ATTRIBUTED_QUOTE_KEY = new PluginKey<CachedSelectionDecorationState<AttributedQuoteEntry>>("document-attributed-quotes");

function collectAttributedQuoteEntriesInContainer(
  container: DocNode,
  containerStart: number,
  entries: AttributedQuoteEntry[],
): void {
  let childOffset = containerStart;
  for (let i = 0; i < container.childCount; i += 1) {
    const node = container.child(i);
    const nodePos = childOffset;
    childOffset += node.nodeSize;

    if (
      node.type.name === "blockquote"
      && !detectProseMirrorBlockquoteCallout(node)
      && i + 1 < container.childCount
    ) {
      const next = container.child(i + 1);
      const nextPos = childOffset;
      const match = detectProseMirrorAttributionParagraph(next, nextPos);
      if (match) {
        entries.push({
          quoteFrom: nodePos,
          quoteTo: nodePos + node.nodeSize,
          sourceFrom: nextPos,
          sourceTo: nextPos + next.nodeSize,
          match,
        });
        // Advance past the matched attribution paragraph.
        childOffset += next.nodeSize;
        i += 1;
        continue;
      }
    }

    if (node.isBlock && !node.isTextblock && node.childCount > 0) {
      collectAttributedQuoteEntriesInContainer(node, nodePos + 1, entries);
    }
  }
}

function collectAttributedQuoteEntries(doc: DocNode): readonly AttributedQuoteEntry[] {
  const entries: AttributedQuoteEntry[] = [];
  collectAttributedQuoteEntriesInContainer(doc, 0, entries);
  return entries;
}

function isAttributedQuoteSourceSelected(entry: AttributedQuoteEntry, selection: SelectionRange): boolean {
  return selection.from >= entry.sourceFrom && selection.to <= entry.sourceTo;
}

function buildAttributedQuoteDecorationsFromEntries(
  doc: DocNode,
  entries: readonly AttributedQuoteEntry[],
  selection: SelectionRange | null,
): DecorationSet {
  if (entries.length === 0) return DecorationSet.empty;
  const decorations: Decoration[] = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]!;
    const { quoteFrom, quoteTo, sourceFrom, sourceTo, match } = entry;
    decorations.push(
      Decoration.node(quoteFrom, quoteTo, {
        class: ATTRIBUTED_QUOTE_BODY_CLASS,
        "data-attributed-quote": "body",
      }),
    );
    const caretInsideSource = selection !== null && isAttributedQuoteSourceSelected(entry, selection);

    if (caretInsideSource) {
      decorations.push(
        Decoration.node(sourceFrom, sourceTo, {
          class: ATTRIBUTED_QUOTE_SOURCE_EDITING_CLASS,
          "data-attributed-quote": "source",
          "data-attributed-quote-kind": match.source.kind,
          "data-attributed-quote-editing": "true",
        }),
      );
    } else {
      decorations.push(
        Decoration.node(sourceFrom, sourceTo, {
          class: ATTRIBUTED_QUOTE_SOURCE_CLASS,
          "data-attributed-quote": "source",
          "data-attributed-quote-kind": match.source.kind,
        }),
      );
      decorations.push(
        Decoration.inline(sourceFrom + 1, sourceFrom + 1 + match.prefixLen, {
          class: "hidden",
        }),
      );
      decorations.push(
        Decoration.widget(
          match.linkStart,
          (view) => {
            const doc = view.dom.ownerDocument;
            const wrap = doc.createElement("span");
            wrap.contentEditable = "false";
            wrap.setAttribute("aria-hidden", "true");
            wrap.className = "inline-flex align-baseline";
            wrap.append(createAttributedQuoteIconDom(doc, match.source.kind));
            return wrap;
          },
          { side: -1, ignoreSelection: true, key: `aq-icon:${sourceFrom}:${match.source.kind}` },
        ),
      );
      if (match.source.kind === "web") {
        decorations.push(
          Decoration.widget(
            match.linkEnd,
            (view) => createAttributedQuoteSuffixDom(view.dom.ownerDocument, match.source)!,
            { side: 1, ignoreSelection: true, key: `aq-suffix:${sourceFrom}:${match.source.host ?? ""}` },
          ),
        );
      }
    }
  }
  return decorations.length > 0 ? DecorationSet.create(doc, decorations) : DecorationSet.empty;
}

/**
 * Fuses `> quote` + `— [label](href)` pairs into the exact same borderless
 * warm-paper slip as Read mode (`page-doc-react-renderer.tsx`), revealing raw
 * `"— "` editing only when the caret enters the attribution paragraph.
 */
export function attributedQuotePlugin(): Plugin<CachedSelectionDecorationState<AttributedQuoteEntry>> {
  return createCachedSelectionDecorationPlugin({
    key: ATTRIBUTED_QUOTE_KEY,
    collect: collectAttributedQuoteEntries,
    isActive: isAttributedQuoteSourceSelected,
    build: buildAttributedQuoteDecorationsFromEntries,
  });
}
