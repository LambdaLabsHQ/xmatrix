/**
 * Pure detection, source classification, and shared Editorial Paper Quote Slip
 * utility classes for attributed blockquotes (`discussionHead` Markdown):
 *
 *   > Quoted passage from a webpage, Memory page, or Flow
 *
 *   — [Source title](https://example.com/...)
 *
 * Zero React / DOM imports so it can be shared verbatim across:
 *   - Streaming Markdown chunking (`streaming-markdown-blocks.ts`)
 *   - Flow Read (`page-doc-react-renderer.tsx`)
 *   - Flow / Memory Edit (`attributed-quote-dom.ts` + `document-editor-plugins.ts`)
 *   - Static / Public Pages (`page-document-render.ts`)
 *   - Message row `browserPage` deduplication (`workspace-message-row.tsx`)
 *   - Node unit tests (`attributed-quote-model.test.cjs`)
 *
 * Strictly follows xMatrix's flat warm-paper slip language (aligned with
 * AskCard, ProblemCard, TaskPlanCard, DocumentCalloutCard, and blockquote):
 * 10px rounded borderless warm-paper slip, zero drop shadow, zero left vertical
 * highlight rail, inset hairline caption divider, and quiet single-line source
 * attribution with ZERO new global CSS rules.
 */
import { discussionHeadsIn, parseShareShortLink } from "@xmatrix/protocol";
import { parseCalloutMarker } from "./callout-model";

export type AttributedQuoteSourceKind = "web" | "page" | "channel" | "link";

export interface AttributedQuoteSource {
  readonly label: string;
  readonly href: string;
  readonly kind: AttributedQuoteSourceKind;
  readonly host: string | null;
  readonly showHost: boolean;
  readonly tooltip: string;
}

export interface MinimalHastNode {
  readonly type?: string;
  readonly tagName?: string;
  readonly value?: string;
  readonly properties?: Record<string, unknown>;
  readonly children?: readonly MinimalHastNode[];
}

export interface ExtractedHastAttributedQuote<TNode extends MinimalHastNode = MinimalHastNode> {
  readonly source: AttributedQuoteSource;
  readonly linkNode: TNode;
  readonly trailingCursorNodes: readonly TNode[];
}

const ATTRIBUTION_LINE_RE = /^—[ \t]+\[((?:[^\]\\\n]|\\.)+)\]\((<[^<>\n]+>|[^\s()<>]+)\)[ \t]*$/u;
const ATTRIBUTION_PREFIX_RE = /^—[ \t]+$/u;
const SAFE_ATTRIBUTION_HREF_RE = /^(?:https?:\/\/|\/(?!\/))/iu;
const INTERNAL_XMATRIX_HOSTS = new Set([
  "xmatrix.page",
  "www.xmatrix.page",
  "beta.xmatrix.page",
  "xmatrix.sh",
  "www.xmatrix.sh",
  "beta.xmatrix.sh",
  "localhost",
  "127.0.0.1",
]);
const PAGE_PATH_RE = /\/pages\?(?:[^#]*&)?page=(?!overview(?:&|$|#))/u;
const CHANNEL_PATH_RE = /^\/(?:app\/[^/]+\/channels\/[^/?#]+|c\/[^/?#]+)/u;

/**
 * Top half (`<blockquote>`) of an attributed quote slip.
 * Uses `[&.app-attributed-quote-body]` (specificity 0,2,0) so it cleanly
 * overrides `[&_blockquote]` (0,1,1) in `DOCUMENT_PROSE_ELEMENT_CLASS` and
 * `.page-document blockquote` (0,1,1) without adding any global CSS rule.
 */
export const ATTRIBUTED_QUOTE_BODY_CLASS =
  "app-paper-card app-attributed-quote-body [&.app-attributed-quote-body]:rounded-t-[10px]! [&.app-attributed-quote-body]:rounded-b-none! [&.app-attributed-quote-body]:border-0! [&.app-attributed-quote-body]:shadow-none! [&.app-attributed-quote-body]:[box-shadow:none]! [&.app-attributed-quote-body]:bg-[color-mix(in_oklch,var(--foreground)_3.5%,var(--app-panel-paper,oklch(0.976_0.005_85)))]! [&.app-attributed-quote-body]:px-4! [&.app-attributed-quote-body]:pt-3! [&.app-attributed-quote-body]:pb-2.5! [&.app-attributed-quote-body]:text-[0.94em]! [&.app-attributed-quote-body]:leading-[1.6]! [&.app-attributed-quote-body]:text-[color-mix(in_oklch,var(--foreground)_84%,transparent)]!";

/**
 * Bottom half (`<p>`) of an attributed quote slip when rendered as a quiet
 * single-line paper caption (Read mode, Static Pages, and Edit mode while the
 * caret is outside the attribution paragraph).
 *
 * Uses an inset `before:` 1px hairline aligned to the 16px text inset rather
 * than outer borders or box-shadows so the slip stays flat, borderless, and
 * shadowless.
 */
export const ATTRIBUTED_QUOTE_SOURCE_CLASS =
  "app-paper-card app-attributed-quote-source relative [&.app-attributed-quote-source]:mt-0! [&.app-attributed-quote-source]:mb-0! min-w-0 max-w-full flex items-center gap-1.5 rounded-t-none! rounded-b-[10px]! border-0! shadow-none! [&.app-attributed-quote-source]:[box-shadow:none]! bg-[color-mix(in_oklch,var(--foreground)_3.5%,var(--app-panel-paper,oklch(0.976_0.005_85)))]! px-4 py-2 text-[12px] leading-[1.45] whitespace-normal! text-[var(--app-panel-ink-muted,var(--muted-foreground))] before:content-[''] before:pointer-events-none before:absolute before:top-0 before:inset-x-4 before:h-px before:bg-[color-mix(in_oklch,var(--foreground)_6%,transparent)] [&.app-attributed-quote-source>a:not(.app-attributed-quote-link)]:min-w-0 [&.app-attributed-quote-source>a:not(.app-attributed-quote-link)]:truncate [&.app-attributed-quote-source>a:not(.app-attributed-quote-link)]:font-medium [&.app-attributed-quote-source>a:not(.app-attributed-quote-link)]:no-underline! [&.app-attributed-quote-source>a:not(.app-attributed-quote-link)]:text-[color-mix(in_oklch,var(--foreground)_68%,transparent)]! [&.app-attributed-quote-source>a:not(.app-attributed-quote-link)]:hover:text-foreground! [&.app-attributed-quote-source>a:not(.app-attributed-quote-link)]:hover:underline! [&.app-attributed-quote-source>a:not(.app-attributed-quote-link)]:underline-offset-2 [&.app-attributed-quote-source>a:not(.app-attributed-quote-link)]:transition-colors";

/**
 * Edit-mode variant applied ONLY while the caret is actively inside the
 * attribution paragraph so the user can see and edit the full `— [title](href)`
 * line without horizontal overflow clipping their cursor.
 */
export const ATTRIBUTED_QUOTE_SOURCE_EDITING_CLASS =
  "app-paper-card app-attributed-quote-source relative [&.app-attributed-quote-source]:mt-0! [&.app-attributed-quote-source]:mb-0! min-w-0 max-w-full rounded-t-none! rounded-b-[10px]! border-0! shadow-none! [&.app-attributed-quote-source]:[box-shadow:none]! bg-[color-mix(in_oklch,var(--foreground)_3.5%,var(--app-panel-paper,oklch(0.976_0.005_85)))]! px-4 py-2 text-[12px] leading-[1.45] whitespace-pre-wrap text-[var(--app-panel-ink-muted,var(--muted-foreground))] before:content-[''] before:pointer-events-none before:absolute before:top-0 before:inset-x-4 before:h-px before:bg-[color-mix(in_oklch,var(--foreground)_6%,transparent)] [&.app-attributed-quote-source_a]:font-medium [&.app-attributed-quote-source_a]:no-underline! [&.app-attributed-quote-source_a]:text-[color-mix(in_oklch,var(--foreground)_72%,transparent)]! [&.app-attributed-quote-source_a]:hover:text-foreground! [&.app-attributed-quote-source_a]:hover:underline! [&.app-attributed-quote-source_a]:underline-offset-2";

/** Full-row clickable anchor inside Read mode's source caption. */
export const ATTRIBUTED_QUOTE_SOURCE_LINK_CLASS =
  "app-attributed-quote-link group/quote-source inline-flex min-w-0 max-w-full items-center gap-1.5 font-normal! [&.app-attributed-quote-link]:no-underline! [&.app-attributed-quote-link]:hover:no-underline! [&.app-attributed-quote-link]:text-[color-mix(in_oklch,var(--foreground)_68%,transparent)]! [&.app-attributed-quote-link]:hover:text-foreground! transition-colors";

export const ATTRIBUTED_QUOTE_SOURCE_ICON_CLASS =
  "size-3.5 shrink-0 opacity-65 transition-opacity group-hover/quote-source:opacity-90";

export const ATTRIBUTED_QUOTE_SOURCE_TITLE_CLASS =
  "min-w-0 truncate font-medium group-hover/quote-source:underline underline-offset-2";

export const ATTRIBUTED_QUOTE_SOURCE_HOST_CLASS =
  "inline-flex shrink-0 items-center gap-1 text-[11.5px] font-normal text-[var(--app-panel-ink-faint,var(--muted-foreground))] opacity-80 select-none";

export const ATTRIBUTED_QUOTE_SOURCE_ARROW_CLASS =
  "size-3 shrink-0 opacity-55 transition-opacity group-hover/quote-source:opacity-90";

/** True when a single Markdown line matches `— [label](href)` attribution syntax. */
export function isAttributionMarkdownLine(line: string): boolean {
  return ATTRIBUTION_LINE_RE.test(line);
}

/** Matches a leading `"— "` em-dash attribution prefix and returns its UTF-16 length. */
export function matchAttributionPrefix(text: string): number | null {
  if (!text) return null;
  return ATTRIBUTION_PREFIX_RE.test(text) ? text.length : null;
}

/** True when `href` is a safe web or app-relative URL suitable for a quote source link. */
export function isSafeAttributionHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed || !SAFE_ATTRIBUTION_HREF_RE.test(trimmed)) return false;
  if (trimmed.startsWith("/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/** Classifies an attribution source URL and builds clean display metadata. */
export function classifyAttributedQuoteSource(href: string, rawLabel: string): AttributedQuoteSource {
  const trimmedHref = href.trim();
  const label = rawLabel.replace(/\s+/gu, " ").trim() || trimmedHref;
  const tooltip = label && label !== trimmedHref ? `${label}\n${trimmedHref}` : trimmedHref;

  const isRelative = trimmedHref.startsWith("/");
  let parsed: URL | null = null;
  try {
    parsed = isRelative ? new URL(trimmedHref, "https://xmatrix.page") : new URL(trimmedHref);
  } catch {
    parsed = null;
  }

  const isInternalHost = isRelative || (parsed !== null && INTERNAL_XMATRIX_HOSTS.has(parsed.hostname.toLowerCase()));
  if (isInternalHost && parsed) {
    const pathWithQuery = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    const shortLink = parseShareShortLink(trimmedHref, { base: "https://xmatrix.page" });
    if (shortLink?.kind === "page" || PAGE_PATH_RE.test(pathWithQuery)) {
      return { label, href: trimmedHref, kind: "page", host: null, showHost: false, tooltip };
    }
    if (shortLink?.kind === "channel" || CHANNEL_PATH_RE.test(parsed.pathname)) {
      return { label, href: trimmedHref, kind: "channel", host: null, showHost: false, tooltip };
    }
  }

  if (parsed && (parsed.protocol === "https:" || parsed.protocol === "http:") && !isRelative) {
    const host = parsed.host.replace(/^www\./iu, "");
    const showHost = Boolean(host) && label.toLowerCase() !== host.toLowerCase();
    return { label, href: trimmedHref, kind: "web", host: host || null, showHost, tooltip };
  }

  return { label, href: trimmedHref, kind: "link", host: null, showHost: false, tooltip };
}

function hastPlainText(node: MinimalHastNode): string {
  if (node.type === "text") return node.value ?? "";
  if (!node.children?.length) return "";
  let out = "";
  for (const child of node.children) out += hastPlainText(child);
  return out;
}

function isCalloutHastBlockquote(node: MinimalHastNode): boolean {
  const firstP = node.children?.[0];
  if (!firstP || firstP.type !== "element" || firstP.tagName !== "p") return false;
  const firstLeaf = firstP.children?.[0];
  if (!firstLeaf || firstLeaf.type !== "text" || typeof firstLeaf.value !== "string") return false;
  return parseCalloutMarker(firstLeaf.value) !== null;
}

/**
 * Inspects an adjacent `(blockquote, paragraph)` HAST sibling pair for an
 * attributed quote (`> passage\n\n— [label](href)`). Returns `null` for GFM
 * callouts or ordinary paragraphs that are not pure attribution lines.
 */
export function extractAttributedQuoteFromHastPair<TNode extends MinimalHastNode>(
  bqNode: TNode | undefined,
  pNode: TNode | undefined,
  cursorTagName = "xmatrix-cursor",
): ExtractedHastAttributedQuote<TNode> | null {
  if (!bqNode || bqNode.type !== "element" || bqNode.tagName !== "blockquote") return null;
  if (isCalloutHastBlockquote(bqNode)) return null;
  if (!pNode || pNode.type !== "element" || pNode.tagName !== "p") return null;
  if (pNode.properties?.dataPictureRow === "true") return null;
  const children = pNode.children;
  if (!children || children.length < 2) return null;

  const first = children[0];
  const second = children[1];
  if (!first || first.type !== "text" || matchAttributionPrefix(first.value ?? "") === null) {
    return null;
  }
  if (!second || second.type !== "element" || second.tagName !== "a") {
    return null;
  }
  const href = typeof second.properties?.href === "string" ? second.properties.href : "";
  if (!isSafeAttributionHref(href)) return null;

  const trailingCursorNodes: TNode[] = [];
  for (let i = 2; i < children.length; i += 1) {
    const tail = children[i]!;
    if (tail.type === "text" && !(tail.value ?? "").trim()) continue;
    if (tail.type === "element" && tail.tagName === cursorTagName) {
      trailingCursorNodes.push(tail as TNode);
      continue;
    }
    return null;
  }

  const label = hastPlainText(second).replace(/\s+/gu, " ").trim();
  if (!label) return null;

  return {
    source: classifyAttributedQuoteSource(href, label),
    linkNode: second as TNode,
    trailingCursorNodes,
  };
}

function normalizeUrlForComparison(href: string): string {
  const trimmed = href.trim();
  try {
    return new URL(trimmed).toString();
  } catch {
    return trimmed;
  }
}

/**
 * True when `body` already contains an attributed quote (`discussionHead`)
 * pointing to `href`, so the message row can avoid rendering a duplicate
 * `message-browser-page` footer for the exact same webpage.
 */
export function hasAttributedQuoteForHref(body: string, href: string): boolean {
  if (!body || !href) return false;
  const target = normalizeUrlForComparison(href);
  for (const head of discussionHeadsIn(body)) {
    if (normalizeUrlForComparison(head.href) === target) {
      return true;
    }
  }
  return false;
}
