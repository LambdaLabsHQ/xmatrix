import { isTargetOwnedByEditorDom } from "./editor-foreign-ui";

// A drag starting on the label should select text instead of dragging the URL.
// Internal workspace chips (`channel:`, `page:`, `xmatrix:`) keep pointer cursor.
export const EDITABLE_LINK_CLASS =
  "[&_a[href]:not([download],[href^='xmatrix:'],[href^='channel:'],[href^='page:'])]:[-webkit-user-drag:none] [&_a[href]:not([download],[href^='xmatrix:'],[href^='channel:'],[href^='page:'])]:cursor-text";

const EXTERNAL_DOCUMENT_LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);
const INTERNAL_DOCUMENT_LINK_PROTOCOLS = new Set(["channel:", "page:", "xmatrix:"]);

/** Browser-navigable links keep native new-tab behavior; internal schemes navigate the app. */
export function isExternalDocumentLinkProtocol(protocol: string): boolean {
  return EXTERNAL_DOCUMENT_LINK_PROTOCOLS.has(protocol);
}

/** Internal reference and embed schemes an editable document may follow. */
export function isInternalDocumentLinkProtocol(protocol: string): boolean {
  return INTERNAL_DOCUMENT_LINK_PROTOCOLS.has(protocol);
}

/** Links the app may open from prose; mirrors the Flow click plan's protocol whitelist. */
export function isOpenableDocumentLinkProtocol(protocol: string): boolean {
  return isExternalDocumentLinkProtocol(protocol) || isInternalDocumentLinkProtocol(protocol);
}

/** Internal workspace reference and connector chips open on a plain click across every WYSIWYG surface. */
export function isDirectOpenDocumentLink(
  anchor: Pick<HTMLAnchorElement, "protocol" | "getAttribute">,
): boolean {
  if (isInternalDocumentLinkProtocol(anchor.protocol)) return true;
  const rawHref = anchor.getAttribute("href") ?? "";
  return rawHref.startsWith("channel:") || rawHref.startsWith("page:") || rawHref.startsWith("xmatrix:");
}

/** Preserves raw in-document `#doc:`/`#section:` and internal scheme hrefs before browser URL resolution. */
export function resolveDocumentLinkHref(
  anchor: Pick<HTMLAnchorElement, "href" | "getAttribute">,
): string {
  const rawHref = anchor.getAttribute("href") ?? "";
  if (
    rawHref.startsWith("#")
    || rawHref.startsWith("channel:")
    || rawHref.startsWith("page:")
    || rawHref.startsWith("xmatrix:")
  ) {
    return rawHref;
  }
  return anchor.href;
}

export function isAppleContextMenuCtrlClick(event: { readonly ctrlKey: boolean }): boolean {
  return event.ctrlKey && typeof navigator !== "undefined" && /Mac|iPhone|iPad/iu.test(navigator.platform || navigator.userAgent);
}

/** Native click events retain pointerType even when React exposes a MouseEvent.
 * Keyboard and assistive activation have zero click count. Older touch browsers
 * may only send a compatibility mouse event. */
export function activatesDocumentLink(event: MouseEvent): boolean {
  if (event.button !== 0 || isAppleContextMenuCtrlClick(event)) return false;
  if (event.metaKey || event.ctrlKey || event.detail === 0) return true;
  if ("pointerType" in event && event.pointerType) return event.pointerType !== "mouse";
  return window.matchMedia("(pointer: coarse)").matches;
}

/** Only regular Markdown anchors participate in click-to-edit. Nested cards,
 * history, downloads, and internal reference/connector chips own their own interactions. */
export function isEditableProseLink(target: EventTarget | null): boolean {
  const anchor = target instanceof Element && target.closest<HTMLAnchorElement>("a[data-prose-link]");
  if (!anchor || anchor.closest("[data-inline-edit-bypass], [data-kind='removed']")) return false;
  if (isDirectOpenDocumentLink(anchor)) return false;
  const block = anchor.closest<HTMLElement>("[data-live-block-resting], [data-coeditable-block='true']");
  return Boolean(block && isTargetOwnedByEditorDom(block, anchor));
}

/** Leave modified presses and direct-open internal chip clicks to the click handler.
 * Otherwise ProseMirror places focus or selects the enclosing node on mousedown,
 * swallowing navigation. */
export function reserveLinkPress(view: { dom: HTMLElement }, event: MouseEvent): boolean {
  if (event.button !== 0 || !(event.target instanceof Element)) return false;
  const anchor = event.target.closest<HTMLAnchorElement>("a[href]");
  if (!anchor || !isTargetOwnedByEditorDom(view.dom, anchor)) return false;
  return Boolean(event.metaKey || event.ctrlKey || isDirectOpenDocumentLink(anchor));
}

/** Outside contenteditable, Chromium refuses to start a native text selection
 * inside a link even with dragging disabled. Suppress the link only for the
 * default mousedown action. Never change the live editor or serialized text. */
export function startLinkSelection(event: PointerEvent): void {
  if (event.pointerType !== "mouse" || event.button !== 0 || event.metaKey || event.ctrlKey) return;
  const anchor = event.target instanceof Element && event.target.closest<HTMLAnchorElement>("a[href]");
  if (!anchor || anchor.isContentEditable) return;
  const href = anchor.getAttribute("href");
  if (!href || anchor.hasAttribute("download") || isDirectOpenDocumentLink(anchor)) return;
  anchor.removeAttribute("href");
  requestAnimationFrame(() => {
    if (!anchor.hasAttribute("href")) anchor.setAttribute("href", href);
  });
}
