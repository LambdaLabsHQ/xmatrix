/*
 * The Hub publishes a connector result as `<summary> — <url>` (connector-commands.ts, index-routes-connector-call.ts).
 * When the summary ends in a fenced block, that link lands on the closing fence, which then no longer closes it, and
 * the whole result reads as one run of code. The Web takes the trailing link off and draws it as its own action.
 */

export interface ConnectorResultLink { href: string; host: string }

const TRAILING_LINK = /[ \t]+—[ \t]+(https:\/\/[^\s<>]+)[ \t]*$/u;

export function splitConnectorResult(detail: string): { body: string; link?: ConnectorResultLink } {
  const match = TRAILING_LINK.exec(detail);
  if (!match) return { body: detail };
  let host: string;
  try { host = new URL(match[1]!).host; } catch { return { body: detail }; }
  return { body: detail.slice(0, match.index).trimEnd(), link: { href: match[1]!, host } };
}

/** Lines a `lines` preview shows; an `excerpt` stops at this many characters. */
export const CONNECTOR_PREVIEW_LINES = 3;
export const CONNECTOR_PREVIEW_EXCERPT = 140;

const UNTRUSTED_PREVIEW_NOISE = /(?:\s*[—–-]\s*retrieved content is untrusted\s*:?|\s*;\s*(?:listing|customer)\s+text\s+is\s+untrusted\s*:?|\.\s*Mail content is untrusted[^:\n]*:?)\s*$/iu;

/** One line of Markdown as a reader sees it: no heading, list, quote or table marks, links read as their text. */
function plainLine(line: string): string {
  return line
    .replace(UNTRUSTED_PREVIEW_NOISE, "")
    .replace(/^\s{0,3}(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ xX]\]\s+)?|\d{1,3}[.)]\s+)/u, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/(\*\*|__|`)(.+?)\1/gu, "$2")
    .replace(/^\|\s*|\s*\|$/gu, "").replace(/\s*\|\s*/gu, " · ")
    .replace(/\t+/gu, " · ")
    .replace(/\s+/gu, " ").trim();
}

/** Lines that say something: not fences, table rules or horizontal rules. */
function meaningfulLines(detail: string): string[] {
  return splitConnectorResult(detail).body.split(/\r?\n/u)
    .filter((line) => !/^\s*(?:```|~~~|[-=*_]{3,}\s*$|\|?\s*:?-{3,})/u.test(line))
    .map(plainLine).filter(Boolean);
}

/**
 * What a command shows of its result before a reader hovers it (`ConnectorResultPreview`):
 * nothing for `status`, else the result's first meaningful line, first few lines, or a one-line excerpt.
 */
export function connectorResultPreviewLines(detail: string, style: "title" | "lines" | "excerpt" | "status"): string[] {
  if (style === "status") return [];
  const lines = meaningfulLines(detail);
  if (style === "title") return lines.slice(0, 1);
  if (style === "lines") return lines.slice(0, CONNECTOR_PREVIEW_LINES);
  const text = lines.join(" · ");
  return text ? [text.length > CONNECTOR_PREVIEW_EXCERPT ? `${text.slice(0, CONNECTOR_PREVIEW_EXCERPT - 1).trimEnd()}…` : text] : [];
}
