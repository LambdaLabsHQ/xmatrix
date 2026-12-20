import { tableScrollWrapperTabIndex } from "@xmatrix/core-mbt";
import { markdownToPageDoc, pageDiffSchema, pageDocBlocks, pageSchema, type PageDocHunk } from "@xmatrix/protocol/page-document";
import { DOMSerializer, type Node as DocNode, type Schema } from "prosemirror-model";
import { MESSAGE_TABLE_CLASS_NAME, MESSAGE_TABLE_SCROLL_CLASS_NAME } from "@/components/dashboard/live-block-node-views";
import {
  decorateDocumentAttributedQuotes,
  decorateDocumentCallouts,
  decorateDocumentTaskLists,
} from "@/components/document/static-document-decorators";
import { decorateQuoteCopyButtons } from "../document/quote-copy";
import { renderDrawnMermaidBlocks } from "@/components/document/mermaid-renderer";
import { renderDrawnMathElements } from "@/components/document/math-renderer";
import { pageMediaElement, resolvePageFileDownloadHref, type PageMediaUrl } from "./page-media";
import { drawPageReferences, type PageReferenceTargets } from "./page-reference-chips";
import { markShortCells } from "./page-table-cells";
import { highlightDrawnCode } from "./page-code-highlight";
import { serializeRecentDiffDocument } from "./page-recent-diff";

/**
 * Markdown drawn as the live editor draws a page (pages-live-document.md §4):
 * the same schema, the same list items as the editor's node view and the same
 * root classes. The page's preview and a GitHub file it embeds are drawn so.
 */
function serializerOf(schema: Schema): DOMSerializer {
  return new DOMSerializer({
    ...DOMSerializer.nodesFromSchema(schema),
    // As the editor's list item view draws it: the content in a div, a task's checkbox before it.
    list_item: (node: DocNode) => {
      const change = node.attrs.change ? { "data-change": String(node.attrs.change) } : {};
      return node.attrs.checked === null
        ? ["li", { class: "", "data-checked": "", ...change }, ["div", 0]]
        : ["li", { class: "page-task", "data-checked": String(node.attrs.checked), "data-step-state": node.attrs.checked ? "done" : "pending", ...change },
          ["input", { type: "checkbox", tabindex: "-1", "data-step-state": node.attrs.checked ? "done" : "pending", ...(node.attrs.checked ? { checked: "" } : {}) }], ["div", 0]];
    },
    table: () => {
      const tabIndex = tableScrollWrapperTabIndex(false);
      return [
        "div",
        {
          class: MESSAGE_TABLE_SCROLL_CLASS_NAME,
          ...(tabIndex !== undefined ? { tabindex: String(tabIndex) } : {}),
        },
        ["table", { class: MESSAGE_TABLE_CLASS_NAME }, ["tbody", 0]],
      ];
    },
  }, DOMSerializer.marksFromSchema(schema));
}
const serializer = serializerOf(pageSchema);
let diffSerializer: DOMSerializer | null = null;

/** Draws a document into `target`, each of its top-level blocks one child, as the editor draws a page. */
function draw(
  doc: DocNode,
  by: DOMSerializer,
  target: HTMLElement,
  references?: PageReferenceTargets,
  mediaUrl?: PageMediaUrl,
  options?: {
    readonly deferCodeHighlight?: boolean;
    readonly recentDiff?: { readonly hunks: readonly PageDocHunk[]; readonly current: number };
    readonly compactTasks?: boolean;
  },
) {
  const fragment = options?.recentDiff && options.recentDiff.hunks.length > 0
    ? serializeRecentDiffDocument(doc, options.recentDiff.hunks, options.recentDiff.current, by, target.ownerDocument)
    : by.serializeFragment(doc.content, { document: target.ownerDocument });
  target.replaceChildren(fragment);
  // An empty line holds a line's height in the editor, which gives it a trailing break.
  for (const block of target.querySelectorAll("p, h1, h2, h3, h4, h5, h6")) {
    if (!block.firstChild) block.append(Object.assign(target.ownerDocument.createElement("br"),
      { className: "ProseMirror-trailingBreak" }));
  }
  // A file pasted into the page is drawn as the editor's image view draws it.
  for (const image of target.querySelectorAll("img")) {
    const media = pageMediaElement(image.getAttribute("src") ?? "", image.alt, mediaUrl ? { url: mediaUrl } : undefined);
    if (media) image.replaceWith(media);
  }
  // Downloadable page file attachments (`xmatrix:page-file/<sha256>.<ext>`) resolve to the authenticated file route.
  if (mediaUrl) {
    for (const anchor of target.querySelectorAll("a[href]")) {
      const resolved = resolvePageFileDownloadHref(anchor.getAttribute("href") ?? "", mediaUrl, anchor.textContent);
      if (!resolved) continue;
      anchor.setAttribute("href", resolved.href);
      anchor.setAttribute("download", resolved.filename);
      anchor.setAttribute("rel", "noreferrer");
    }
  }
  if (!options?.compactTasks) {
    decorateDocumentTaskLists(target);
    decorateDocumentCallouts(target);
    decorateDocumentAttributedQuotes(target);
    if (by === serializer) decorateQuoteCopyButtons(target);
  }
  markShortCells(target);
  if (options?.deferCodeHighlight && typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => {
      if (!target.isConnected) return;
      renderDrawnMermaidBlocks(target);
      renderDrawnMathElements(target);
      highlightDrawnCode(target);
    });
  } else {
    renderDrawnMermaidBlocks(target);
    renderDrawnMathElements(target);
    highlightDrawnCode(target);
  }
  if (references) drawPageReferences(target, references);
}

/**
 * Draws what changed between two versions of a page (`pageDocDiff`) into `target`, as a page is drawn:
 * a change is the document's own, so History shows it in the page's own type.
 */
export function renderPageDiff(diff: DocNode, target: HTMLElement, references?: PageReferenceTargets,
  mediaUrl?: PageMediaUrl): void {
  diffSerializer ??= serializerOf(pageDiffSchema());
  draw(diff, diffSerializer, target, references, mediaUrl);
}

/** Draws the markdown into `target`; returns each section's heading by the id the editor gives it. */
export function renderPageDocument(
  markdown: string,
  target: HTMLElement,
  references?: PageReferenceTargets,
  mediaUrl?: PageMediaUrl,
  options?: {
    readonly deferCodeHighlight?: boolean;
    readonly parsedDoc?: DocNode | null;
    readonly recentDiff?: { readonly hunks: readonly PageDocHunk[]; readonly current: number };
    readonly compactTasks?: boolean;
  },
): Map<string, Element> {
  const doc = options?.parsedDoc ?? markdownToPageDoc(markdown);
  draw(doc, serializer, target, references, mediaUrl, options);
  // The document's top-level nodes are the target's children, in order (ignoring injected removed-block diff widgets).
  const docChildren = options?.recentDiff?.hunks.length
    ? Array.from(target.children).filter((child) => !child.classList.contains("page-diff-removed"))
    : target.children;
  const childAt = new Map<number, number>();
  doc.forEach((_node, offset, index) => childAt.set(offset, index));
  const headings = new Map<string, Element>();
  for (const block of pageDocBlocks(doc)) {
    const heading = docChildren[childAt.get(block.pos) ?? -1];
    if (heading) headings.set(block.id, heading);
  }
  return headings;
}
