"use client";

/**
 * ⌘F / Ctrl+F on a Memory page finds in that page using the shared flat
 * `DocumentFindBar`, highlighting matches in-place across `.page-document`.
 */
import type { RefObject } from "react";
import { buildFindRanges, DocumentFindBar, type DocumentFindMatches } from "../document/document-find-bar";
import { DOCUMENT_MOUNT_SELECTOR } from "../document/document-prose-dom";

const BLOCK = "p, h1, h2, h3, h4, h5, h6, li, td, th, pre, blockquote, figcaption";

function findInPage(scope: HTMLElement, query: string): DocumentFindMatches {
  const nodes: Array<{ node: Text; start: number }> = [];
  let text = "";
  let block: Element | null = null;
  for (const root of Array.from(scope.querySelectorAll<HTMLElement>(".page-document"))) {
    if (root.getClientRects().length === 0 || root.closest(DOCUMENT_MOUNT_SELECTOR)) continue;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const parent = node.parentElement;
      if (!parent || !node.data || parent.closest(`[aria-hidden='true'], ${DOCUMENT_MOUNT_SELECTOR}`)) continue;
      const owner = parent.closest(BLOCK) ?? root;
      if (owner !== block && text) text += "\n";
      block = owner;
      nodes.push({ node, start: text.length });
      text += node.data;
    }
    block = null;
  }
  return buildFindRanges(nodes, text, query);
}

export function PageFind({ scope }: { scope: RefObject<HTMLElement | null> }) {
  return (
    <DocumentFindBar
      scope={scope}
      resolveScroller={(el) => el}
      findMatches={findInPage}
      width={360}
      label="Find in page"
      inputTestId="page-find-input"
      countTestId="page-find-count"
    />
  );
}
