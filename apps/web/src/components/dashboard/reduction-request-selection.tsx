"use client";

import type { RefObject } from "react";
import { readSelectionTriggerDecision } from "@xmatrix/core-mbt";

import { FloatingSelectionActionPopover } from "./floating-selection-action-popover";
import { MESSAGE_BODY_ATTRIBUTE } from "./selection-discussion";

export interface SelectedPassageAnchor {
  readonly targetMessageId: string;
  readonly quote: string;
  readonly passageStart: number;
  readonly passageEnd: number;
  readonly textBeforeSelection: string;
}

function isExcludedSelectionNode(node: Node | null): boolean {
  if (!node) return false;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!el) return false;
  return Boolean(el.closest("textarea, input, .ProseMirror, [data-reduction-request-card]"));
}

function messageBodyHost(node: Node | null): HTMLElement | null {
  if (!node || isExcludedSelectionNode(node)) return null;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!el) return null;
  return el.closest<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`);
}

function resolveSelectionBodyHost(range: Range, container: HTMLElement): HTMLElement | null {
  const startHost = messageBodyHost(range.startContainer);
  const endHost = messageBodyHost(range.endContainer);
  if (startHost && endHost) {
    return startHost === endHost && container.contains(startHost) ? startHost : null;
  }
  const single = startHost ?? endHost;
  if (!single || !container.contains(single)) return null;
  const other = startHost ? range.endContainer : range.startContainer;
  if (isExcludedSelectionNode(other)) return null;
  const otherEl = other.nodeType === Node.ELEMENT_NODE ? (other as Element) : other.parentElement;
  if (!otherEl || !otherEl.contains(single)) return null;
  return single;
}

function extractRawFaithfulText(root: ParentNode): string {
  for (const embedded of root.querySelectorAll("[data-inline-comment-slot], [data-page-cursor]")) {
    embedded.remove();
  }
  for (const rawEl of root.querySelectorAll<HTMLElement>("[data-comment-raw-text]")) {
    const raw = rawEl.dataset.commentRawText;
    if (raw) rawEl.textContent = raw;
  }
  return root.textContent ?? "";
}

function resolveRawFaithfulSelectionQuote(range: Range, fallbackQuote: string): string {
  const startRaw = (range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement)
    ?.closest<HTMLElement>("[data-comment-raw-text]");
  const endRaw = (range.endContainer instanceof Element ? range.endContainer : range.endContainer.parentElement)
    ?.closest<HTMLElement>("[data-comment-raw-text]");
  if (startRaw && startRaw === endRaw && startRaw.dataset.commentRawText) {
    return startRaw.dataset.commentRawText;
  }
  const selectedFragment = range.cloneContents();
  if (!selectedFragment.querySelector("[data-comment-raw-text]")) {
    return fallbackQuote;
  }
  return extractRawFaithfulText(selectedFragment).trim() || fallbackQuote;
}

/**
 * Selection-driven solid monochrome comment trigger for Channel read-only passage selections.
 */
export function ReductionRequestSelectionPopover({
  containerRef,
  enabled,
  onStartAnnotation,
}: {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly enabled: boolean;
  readonly onStartAnnotation: (anchor: SelectedPassageAnchor) => void;
}) {
  return (
    <FloatingSelectionActionPopover<SelectedPassageAnchor>
      containerRef={containerRef}
      enabled={enabled}
      popoverTestId="reduction-selection-popover"
      action={{
        label: "Comment",
        ariaLabel: "评论",
        title: "评论",
        dataAction: "start-reduction-request",
      }}
      quoteOf={(anchor) => anchor.quote}
      readSelection={({ container, range, quote, rect }) => {
        const inExcludedNode =
          isExcludedSelectionNode(range.startContainer) || isExcludedSelectionNode(range.endContainer);
        const host = inExcludedNode ? null : resolveSelectionBodyHost(range, container);
        const targetMessageId = host?.getAttribute(MESSAGE_BODY_ATTRIBUTE)?.trim() ?? "";

        const passageOf = (node: Node) =>
          (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("[data-comment-passage]");
        const startPassage = host ? passageOf(range.startContainer) : null;
        const endPassage = host ? passageOf(range.endContainer) : null;
        const hasPassages = Boolean(
          host && startPassage && endPassage && host.contains(startPassage) && host.contains(endPassage),
        );
        const parsedStart = hasPassages ? Number(startPassage!.dataset.commentPassage?.split(":")[0]) : -1;
        const parsedEnd = hasPassages ? Number(endPassage!.dataset.commentPassage?.split(":")[1]) : -1;
        const decision = readSelectionTriggerDecision({
          enabled,
          inExcludedNode,
          sameHost: Boolean(host && targetMessageId),
          quoteLen: quote.length,
          hasRect: Boolean(host && targetMessageId && rect),
          hasPassageAttrs: hasPassages,
          rawPassageStart: Number.isSafeInteger(parsedStart) ? parsedStart : -1,
          rawPassageEnd: Number.isSafeInteger(parsedEnd) ? parsedEnd : -1,
        });
        if (!decision.shouldShow || !host || !targetMessageId) return null;

        const prefixScope = decision.usePassageScope && startPassage ? startPassage : host;
        let splitGroupPrefix = "";
        const splitGroup = decision.usePassageScope ? startPassage?.dataset.commentSplitGroup : undefined;
        if (splitGroup && startPassage?.parentElement) {
          for (const sibling of Array.from(startPassage.parentElement.children)) {
            if (sibling === startPassage) break;
            if (sibling instanceof HTMLElement && sibling.dataset.commentSplitGroup === splitGroup) {
              splitGroupPrefix += extractRawFaithfulText(sibling.cloneNode(true) as HTMLElement);
            }
          }
        }
        const prefix = document.createRange();
        prefix.selectNodeContents(prefixScope);
        prefix.setEnd(range.startContainer, range.startOffset);
        return {
          targetMessageId,
          quote: resolveRawFaithfulSelectionQuote(range, quote),
          passageStart: decision.passageStart,
          passageEnd: decision.passageEnd,
          textBeforeSelection: splitGroupPrefix + extractRawFaithfulText(prefix.cloneContents()),
        };
      }}
      onActivate={onStartAnnotation}
    />
  );
}
