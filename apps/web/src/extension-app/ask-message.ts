import { discussionHead, type DiscussionSource } from "@xmatrix/protocol";
import { appUrl } from "@/lib/site-url";

/**
 * The message a question asked in the box on a page sends. The box holds only
 * the question: the selection on the page is the quote (Daniel 2026-11-23). The
 * message opens with the passage quoted, as the App opens a discussion of a
 * passage, then the question.
 */
export function askMessage(
  passage: { text: string; label: string; href: string },
  question: string,
): { body: string } {
  const source: DiscussionSource = { label: passage.label, href: passage.href };
  return { body: `${discussionHead(passage.text || passage.label, source)}${question}` };
}

/** Accepts only absolute `http:` or `https:` web URLs (matching `sidepanel.js` `capturableUrl`). */
export function safeExternalWebHref(rawHref: unknown): string | null {
  if (typeof rawHref !== "string" || !rawHref) return null;
  try {
    const parsed = new URL(rawHref);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * Validates an `open-tab` URL from the embedded extension frame and returns its
 * normalized same-origin path (`pathname + search + hash`) only when it targets
 * `baseUrl.origin` over `http:`/`https:` without protocol-relative prefixes.
 */
export function safeExtensionAppTabPath(rawHref: unknown, baseUrl: URL = appUrl): string | null {
  if (typeof rawHref !== "string" || !rawHref) return null;
  try {
    const parsed = new URL(rawHref);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.origin !== baseUrl.origin) return null;
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//") || parsed.pathname.startsWith("/\\")) {
      return null;
    }
    const rebuilt = new URL(`${parsed.pathname}${parsed.search}${parsed.hash}`, baseUrl);
    if (rebuilt.origin !== baseUrl.origin) return null;
    return `${rebuilt.pathname}${rebuilt.search}${rebuilt.hash}`;
  } catch {
    return null;
  }
}
