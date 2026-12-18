// What the person picks on a page, as the side panel hands it to the app
// (apps/web src/lib/extension-embed.ts validates the same bounds).

import { isOwnWebAppUrl } from "./own-web-app.js";

const MAX_TEXT = 20_000;
const MAX_LABEL = 300;

/** Only web pages are captured: the browser's and extensions' own pages carry nothing to share. */
export function capturableUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Web pages the extension may attach, quote, bind, or read — excludes xMatrix's own Web App. */
export function askablePageUrl(url) {
  const href = capturableUrl(url);
  return href && !isOwnWebAppUrl(href) ? href : null;
}

function clip(value, max) {
  const text = String(value ?? "").replace(/\r\n?/gu, "\n").trim();
  if (text.length <= max) return text;
  // A cut through an emoji would leave an unpaired surrogate in message metadata.
  return text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/u, "") + "…";
}

/**
 * A passage of a page, or the page itself when nothing is selected, bound for
 * the open conversation (`current`) or a new one (`new`). Null for a page that
 * is not on the web.
 */
export function pagePassage({ text, title, url, target }) {
  const href = askablePageUrl(url);
  if (!href || (target !== "current" && target !== "new")) return null;
  return { text: clip(text, MAX_TEXT), label: pageTitle(title), href, target };
}

/**
 * A page's title as a source label: one line, without the unread counts sites
 * put in front of it ("(3) Inbox", "(99+ 封私信 / 1 条消息) 首页 - 知乎").
 */
export function pageTitle(title) {
  if (typeof title !== "string") return "";
  const line = title.replace(/\s+/gu, " ").trim();
  const bare = line.replace(/^(?:\(\s*\d[^()]{0,40}\)\s*)+/u, "");
  // Whole-page questions and tab updates use this directly, without pagePassage.
  return clip(bare || line, MAX_LABEL);
}

/** A discussion is named by its passage until its first message names it (apps/web selection-discussion.ts). */
export function discussionTitle(quote) {
  const line = quote.trim().replace(/\s+/gu, " ");
  return `“${line.length > 60 ? `${line.slice(0, 59)}…` : line}”`;
}
