import { copyTextToClipboard } from "../dashboard/workspace-shell-formatters";
import { buildDocumentIconSvg, CHECK_ICON_PATHS, COPY_ICON_PATHS } from "./code-block-frame";
import { DOCUMENT_MOUNT_SELECTOR } from "./document-prose-dom";

// Float just the first lines around the control so long quotes keep their full width.
export const QUOTE_COPY_CLASS =
  "group/quote-copy relative float-right -mt-1! -mr-2 ml-1 inline-flex size-9 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.07] hover:text-foreground select-none [&+*]:mt-0!";
export const QUOTE_COPY_ICON = "size-4 group-data-copied/quote-copy:hidden";
export const QUOTE_CHECK_ICON = "hidden size-4 text-[var(--code-ink-string)] group-data-copied/quote-copy:block";

function quoteText(quote: HTMLElement): string {
  const copy = quote.cloneNode(true) as HTMLElement;
  for (const ui of copy.querySelectorAll(`${DOCUMENT_MOUNT_SELECTOR}, button[data-inline-edit-bypass], .ProseMirror-trailingBreak`)) ui.remove();
  for (const card of copy.querySelectorAll(".message-code-block")) {
    const pre = card.querySelector("pre");
    if (pre) card.replaceWith(pre);
  }
  for (const block of copy.querySelectorAll("p, h1, h2, h3, h4, h5, h6, pre, br")) {
    if (block.getAttribute("data-comment-split-part") !== "cont") {
      block.before(block.tagName === "BR" ? "\n" : "\n\n");
    }
  }
  return (copy.textContent ?? "").trim();
}

export async function copyQuote(button: HTMLButtonElement): Promise<void> {
  const quote = button.closest("blockquote");
  if (!quote) return;
  const text = quoteText(quote);
  if (!text) return;
  delete button.dataset.copied;
  try {
    await copyTextToClipboard(text);
    button.dataset.copied = "true";
    button.title = "Copied quote";
  } catch {
    button.title = "Could not copy quote";
  }
  button.setAttribute("aria-label", button.title);
  window.setTimeout(() => {
    delete button.dataset.copied;
    button.title = "Copy quote";
    button.setAttribute("aria-label", button.title);
  }, 1400);
}

export function createQuoteCopyButton(doc: Document): HTMLButtonElement {
  const button = doc.createElement("button");
  button.type = "button";
  button.className = QUOTE_COPY_CLASS;
  button.contentEditable = "false";
  button.dataset.inlineEditBypass = "true";
  button.dataset.quoteCopy = "true";
  button.title = "Copy quote";
  button.setAttribute("aria-label", button.title);
  button.append(
    buildDocumentIconSvg(doc, QUOTE_COPY_ICON, COPY_ICON_PATHS),
    buildDocumentIconSvg(doc, QUOTE_CHECK_ICON, CHECK_ICON_PATHS),
  );
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    void copyQuote(button);
  });
  return button;
}

export function decorateQuoteCopyButtons(target: HTMLElement): void {
  for (const quote of target.querySelectorAll("blockquote")) {
    quote.prepend(createQuoteCopyButton(target.ownerDocument));
  }
}
