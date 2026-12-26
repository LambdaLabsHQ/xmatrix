/** Inline UI may share a DOM parent with prose, but contributes no document text. */
export const DOCUMENT_MOUNT_SELECTOR = [
  "[data-inline-comment-slot]", "[data-reduction-request-card]", "[data-flow-embed-slot-key]",
  "[data-testid='flow-paragraph-inline-embeds']", "[data-memory-embed='true']", "[data-github-file]",
  "[data-page-cursor]", "[data-working-cursor-caret]", "[data-working-cursor-flag]", "[data-live-block-collab-cursor]",
].join(", ");

/** Mounted documents, quotes and list items do not add sections to the host outline. */
export function documentOutlineHeadings(root: HTMLElement): NodeListOf<HTMLElement> {
  return root.querySelectorAll<HTMLElement>(
    `:scope :is(h1, h2, h3):not(:scope :is(${DOCUMENT_MOUNT_SELECTOR}, blockquote, li) *)`,
  );
}

/**
 * Read a detached range copy. Keep reference source tokens and join visual
 * continuations of a split paragraph without introducing a word boundary.
 */
export function readProseFragment(
  copy: DocumentFragment | HTMLElement,
  purpose: "offset" | "quote",
): string {
  const excluded = purpose === "offset" ? EXCLUDED_PROSE_OFFSET_SELECTOR : DOCUMENT_MOUNT_SELECTOR;
  for (const node of copy.querySelectorAll(excluded)) node.remove();
  for (const token of copy.querySelectorAll<HTMLElement>("[data-comment-raw-text]")) {
    if (token.dataset.commentRawText) token.textContent = token.dataset.commentRawText;
  }
  if (purpose === "quote") {
    for (const block of copy.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li, td, th, pre, br")) {
      if (block.getAttribute("data-comment-split-part") !== "cont") block.before(" ");
    }
    return (copy.textContent ?? "").replace(/\s+/gu, " ").trim();
  }
  return copy.textContent ?? "";
}

export const EXCLUDED_PROSE_OFFSET_SELECTOR = DOCUMENT_MOUNT_SELECTOR + ", [contenteditable='false']";
