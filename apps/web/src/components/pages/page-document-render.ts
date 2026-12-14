import { tableScrollWrapperTabIndex } from "@xmatrix/core-mbt";
import { markdownToPageDoc, pageDiffSchema, pageDocBlocks, pageSchema, type PageDocHunk } from "@xmatrix/protocol/page-document";
import { DOMSerializer, type Node as DocNode, type Schema } from "prosemirror-model";
import { MESSAGE_TABLE_CLASS_NAME, MESSAGE_TABLE_SCROLL_CLASS_NAME } from "@/components/dashboard/live-block-node-views";
import {
  resolveTaskHeaderTone,
  summarizeTaskItems,
} from "@/components/document/task-list-model";
import {
  ATTRIBUTED_QUOTE_BODY_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_LINK_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_TITLE_CLASS,
  classifyAttributedQuoteSource,
  isSafeAttributionHref,
  matchAttributionPrefix,
} from "@/components/document/attributed-quote-model";
import {
  createAttributedQuoteIconDom,
  createAttributedQuoteSuffixDom,
} from "@/components/document/attributed-quote-dom";
import {
  CALLOUT_CARD_BASE_CLASS,
  CALLOUT_CARD_TONE_CLASS,
  CALLOUT_HEADER_BASE_CLASS,
  CALLOUT_HEADER_TONE_CLASS,
  parseCalloutMarker,
} from "@/components/document/callout-model";
import {
  TASK_CARD_CLASS,
  TASK_LIST_CLASS,
  TASK_SUBLIST_CLASS,
} from "@/components/document/task-card-classes";
import { createTaskCardHeaderDom } from "@/components/document/task-card-dom";
import { renderDrawnMermaidBlocks } from "@/components/document/mermaid-renderer";
import { pageMediaElement, type PageMediaUrl } from "./page-media";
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

function decorateStaticTaskLists(target: HTMLElement): void {
  const doc = target.ownerDocument;
  const lists = Array.from(target.querySelectorAll("ul"));
  for (const ul of lists) {
    if (ul.parentElement?.classList.contains("page-task-card")) continue;
    const directItems = Array.from(ul.children).filter((child): child is HTMLLIElement => child.tagName === "LI");
    const states = directItems.map((li) => {
      if (!li.classList.contains("page-task")) return null;
      return li.dataset.checked === "true" ? true : li.dataset.checked === "false" ? false : null;
    });
    const nested = Boolean(ul.parentElement?.closest("li"));
    const summary = summarizeTaskItems(states, { nested });
    if (!summary.isTaskList) continue;
    if (nested) {
      ul.className = TASK_SUBLIST_CLASS;
      continue;
    }
    const tone = resolveTaskHeaderTone(summary);
    const card = doc.createElement("div");
    card.className = TASK_CARD_CLASS;
    card.dataset.taskCard = "true";
    card.dataset.taskTone = tone;
    if (summary.showHeader) {
      card.append(createTaskCardHeaderDom(doc, summary).header);
    }
    ul.className = TASK_LIST_CLASS;
    ul.parentNode?.insertBefore(card, ul);
    card.append(ul);
  }
}

function decorateStaticCallouts(target: HTMLElement): void {
  const doc = target.ownerDocument;
  for (const bq of Array.from(target.querySelectorAll("blockquote"))) {
    const firstP = bq.firstElementChild;
    if (!firstP || firstP.tagName !== "P") continue;
    const firstNode = firstP.firstChild;
    if (!firstNode || firstNode.nodeType !== 3) continue;
    const parsed = parseCalloutMarker(firstNode.textContent ?? "");
    if (!parsed) continue;
    if (parsed.remainder) {
      firstNode.textContent = parsed.remainder;
    } else {
      firstNode.remove();
      if (firstP.firstChild instanceof HTMLElement && firstP.firstChild.tagName === "BR") {
        firstP.firstChild.remove();
      }
      if (!firstP.firstChild) firstP.remove();
    }
    const aside = doc.createElement("aside");
    aside.dataset.callout = parsed.kind;
    aside.className = `${CALLOUT_CARD_BASE_CLASS} ${CALLOUT_CARD_TONE_CLASS[parsed.kind]}`;
    const header = doc.createElement("div");
    header.className = `${CALLOUT_HEADER_BASE_CLASS} ${CALLOUT_HEADER_TONE_CLASS[parsed.kind]}`;
    header.textContent = parsed.label;
    const body = doc.createElement("div");
    body.className = "[&>*:first-child]:mt-0";
    while (bq.firstChild) body.append(bq.firstChild);
    aside.append(header, body);
    bq.replaceWith(aside);
  }
}

function decorateStaticAttributedQuotes(target: HTMLElement): void {
  const doc = target.ownerDocument;
  for (const bq of Array.from(target.querySelectorAll("blockquote"))) {
    const next = bq.nextElementSibling;
    if (!next || next.tagName !== "P") continue;
    const nodes = Array.from(next.childNodes);
    if (nodes.length < 2) continue;
    const first = nodes[0];
    const second = nodes[1];
    if (!first || first.nodeType !== 3 || matchAttributionPrefix(first.textContent ?? "") === null) continue;
    if (!second || !(second instanceof HTMLAnchorElement)) continue;
    const href = second.getAttribute("href") ?? "";
    if (!isSafeAttributionHref(href)) continue;
    let extraContent = false;
    for (let i = 2; i < nodes.length; i += 1) {
      const tail = nodes[i]!;
      if (tail.nodeType === 3 && !(tail.textContent ?? "").trim()) continue;
      extraContent = true;
      break;
    }
    if (extraContent) continue;
    const label = (second.textContent ?? "").replace(/\s+/gu, " ").trim();
    if (!label) continue;

    const source = classifyAttributedQuoteSource(href, label);
    bq.dataset.attributedQuote = "body";
    bq.className = bq.className ? `${bq.className} ${ATTRIBUTED_QUOTE_BODY_CLASS}` : ATTRIBUTED_QUOTE_BODY_CLASS;
    (next as HTMLElement).dataset.attributedQuote = "source";
    (next as HTMLElement).dataset.attributedQuoteKind = source.kind;
    next.className = ATTRIBUTED_QUOTE_SOURCE_CLASS;

    const anchor = doc.createElement("a");
    anchor.href = source.href;
    anchor.title = source.tooltip;
    anchor.target = "_blank";
    anchor.rel = "noreferrer";
    anchor.className = ATTRIBUTED_QUOTE_SOURCE_LINK_CLASS;
    anchor.append(createAttributedQuoteIconDom(doc, source.kind));

    const titleSpan = doc.createElement("span");
    titleSpan.className = ATTRIBUTED_QUOTE_SOURCE_TITLE_CLASS;
    while (second.firstChild) titleSpan.append(second.firstChild);
    anchor.append(titleSpan);

    const suffix = createAttributedQuoteSuffixDom(doc, source);
    if (suffix) anchor.append(suffix);

    next.replaceChildren(anchor);
  }
}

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
  if (!options?.compactTasks) {
    decorateStaticTaskLists(target);
    decorateStaticCallouts(target);
    decorateStaticAttributedQuotes(target);
  }
  markShortCells(target);
  if (options?.deferCodeHighlight && typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => {
      if (!target.isConnected) return;
      renderDrawnMermaidBlocks(target);
      highlightDrawnCode(target);
    });
  } else {
    renderDrawnMermaidBlocks(target);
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
