"use client";

/**
 * ⌘F / Ctrl+F inside a desktop Flow finds in that live document using the
 * shared flat `DocumentFindBar`, with a one-click `All history` bridge into
 * left-sidebar deep search scoped to `#this-channel`.
 */
import type { RefObject } from "react";
import { buildFindRanges, DocumentFindBar, type DocumentFindMatches } from "../document/document-find-bar";

const BLOCK = "p, h1, h2, h3, h4, h5, h6, li, td, th, pre, blockquote, figcaption, [data-message-id]";
const SKIP_SELECTOR = "[aria-hidden='true'], button, [data-flow-find-ignore='true'], .app-composer, [data-testid='document-tail-trigger']";

function resolveFlowScroller(scope: HTMLElement | null): HTMLElement | null {
  if (!scope) return null;
  if (scope.classList.contains("app-message-timeline")) return scope;
  return scope.querySelector<HTMLElement>(".app-message-timeline")
    ?? scope.closest<HTMLElement>(".app-message-surface")?.querySelector<HTMLElement>(".app-message-timeline")
    ?? scope;
}

function findInFlow(scope: HTMLElement, query: string): DocumentFindMatches {
  const nodes: Array<{ node: Text; start: number }> = [];
  let text = "";
  let block: Element | null = null;
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement;
    if (!parent || !node.data || parent.closest(SKIP_SELECTOR)) continue;
    const owner = parent.closest(BLOCK) ?? scope;
    if (owner !== block && text) text += "\n";
    block = owner;
    nodes.push({ node, start: text.length });
    text += node.data;
  }
  return buildFindRanges(nodes, text, query);
}

export function FlowFind({
  scope,
  channelId,
  enabled = true,
  onSearchOlder,
}: {
  scope: RefObject<HTMLElement | null>;
  channelId: string | null;
  enabled?: boolean;
  onSearchOlder?: (query: string) => void;
}) {
  return (
    <DocumentFindBar
      scope={scope}
      resolveScroller={resolveFlowScroller}
      findMatches={findInFlow}
      resetKey={channelId}
      enabled={enabled}
      width={430}
      label="Find in flow"
      inputTestId="flow-find-input"
      countTestId="flow-find-count"
      secondaryActionLabel="All history"
      secondaryActionTitle="Search full channel history in sidebar"
      secondaryActionTestId="flow-find-search-older"
      onSecondaryAction={onSearchOlder}
    />
  );
}
