/**
 * Shared DOM decorators for serialized `pageSchema` HTML used verbatim by both
 * Memory Pages (`page-document-render.ts`) and Flow Resting blocks
 * (`resting-live-block-surface.tsx`), guaranteeing a single physical DOM builder
 * for task cards, GFM callouts, and attributed quotes across Memory and Flow.
 */
import {
  ATTRIBUTED_QUOTE_BODY_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_LINK_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_TITLE_CLASS,
  classifyAttributedQuoteSource,
  isSafeAttributionHref,
  matchAttributionPrefix,
} from "./attributed-quote-model";
import {
  createAttributedQuoteIconDom,
  createAttributedQuoteSuffixDom,
} from "./attributed-quote-dom";
import {
  CALLOUT_CARD_BASE_CLASS,
  CALLOUT_CARD_TONE_CLASS,
  CALLOUT_HEADER_BASE_CLASS,
  CALLOUT_HEADER_TONE_CLASS,
  parseCalloutMarker,
} from "./callout-model";
import {
  TASK_CARD_CLASS,
  TASK_LIST_CLASS,
  TASK_SUBLIST_CLASS,
} from "./task-card-classes";
import { createTaskCardHeaderDom } from "./task-card-dom";
import { resolveTaskHeaderTone, summarizeTaskItems } from "./task-list-model";

export function decorateDocumentTaskLists(target: HTMLElement): void {
  const doc = target.ownerDocument;
  for (const ul of Array.from(target.querySelectorAll("ul"))) {
    if (ul.parentElement?.classList.contains("page-task-card")) continue;
    const directItems = Array.from(ul.children).filter(
      (child): child is HTMLLIElement => child.tagName === "LI",
    );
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

export function decorateDocumentCallouts(target: HTMLElement): void {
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

export function decorateDocumentAttributedQuotes(target: HTMLElement): void {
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
