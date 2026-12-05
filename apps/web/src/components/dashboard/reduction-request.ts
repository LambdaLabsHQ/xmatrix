/**
 * Pure domain helpers for document-embedded Reduction Requests ("批注 / 归约请求").
 *
 * A reduction request is stored as a regular Channel message block anchored to a
 * target passage via a leading fenced `comment` header:
 *
 * ```comment
 * target: <targetMessageId>
 * quote: <single-line selected passage>
 * status: open | resolved   (omitted when open)
 * ```
 * <comment / discussion markdown>
 *
 * Because it lives in ordinary block content:
 * - No new thread/channel table or Hub migration is needed.
 * - Live Agents in the same Channel immediately read the target block ID, exact
 *   quoted passage, and question without losing context.
 * - Resolving into settled prose strips the header via `PATCH /messages/:id`,
 *   turning the card into a pure white-paper prose block in place while keeping
 *   the full prior discussion in `data.block_revisions`.
 */

export type ReductionRequestStatus = "open" | "resolved";

export interface ParsedReductionRequest {
  readonly targetMessageId: string;
  readonly quote: string;
  readonly status: ReductionRequestStatus;
  readonly content: string;
}

export interface ReductionAnchorReference {
  readonly commentMessageId: string;
  readonly quote: string;
  readonly author?: string;
}

export interface AnchorTextRange {
  readonly start: number;
  readonly end: number;
}

export const MAX_REDUCTION_QUOTE_CHARS = 240;

const LEADING_COMMENT_FENCE_RE = /^```comment[ \t]*\r?\n([\s\S]*?)\r?\n```(?:[ \t]*\r?\n|$)/u;

function sanitizeQuoteLine(raw: string): string {
  const collapsed = raw.replace(/\s+/gu, " ").replace(/`+/gu, "'").trim();
  if (collapsed.length <= MAX_REDUCTION_QUOTE_CHARS) return collapsed;
  return `${collapsed.slice(0, MAX_REDUCTION_QUOTE_CHARS - 1).trimEnd()}…`;
}

/**
 * Parses a block body starting with a ` ```comment ` header into a typed
 * Reduction Request descriptor, or returns `null` for ordinary blocks.
 */
export function parseReductionRequestBlock(body: string | undefined): ParsedReductionRequest | null {
  if (!body || !body.startsWith("```comment")) return null;
  const match = LEADING_COMMENT_FENCE_RE.exec(body);
  if (!match) return null;
  const headerText = match[1] ?? "";
  let targetMessageId = "";
  let quote = "";
  let status: ReductionRequestStatus = "open";

  for (const rawLine of headerText.split(/\r?\n/u)) {
    const colon = rawLine.indexOf(":");
    if (colon <= 0) continue;
    const key = rawLine.slice(0, colon).trim().toLowerCase();
    const value = rawLine.slice(colon + 1).trim();
    if (key === "target") targetMessageId = value;
    else if (key === "quote") quote = value;
    else if (key === "status" && (value === "open" || value === "resolved")) status = value;
  }

  if (!targetMessageId) return null;
  const content = body.slice(match[0].length).replace(/^\r?\n+/u, "");
  return {
    targetMessageId,
    quote,
    status,
    content,
  };
}

/**
 * Formats a Reduction Request block body with canonical ` ```comment ` header.
 */
export function formatReductionRequestBlock(input: {
  readonly targetMessageId: string;
  readonly quote?: string;
  readonly status?: ReductionRequestStatus;
  readonly content: string;
}): string {
  const target = input.targetMessageId.trim();
  const quote = input.quote ? sanitizeQuoteLine(input.quote) : "";
  const status = input.status ?? "open";
  const headerLines = [`target: ${target}`];
  if (quote) headerLines.push(`quote: ${quote}`);
  if (status === "resolved") headerLines.push("status: resolved");
  const body = input.content.trim();
  const fence = `\`\`\`comment\n${headerLines.join("\n")}\n\`\`\``;
  return body ? `${fence}\n${body}` : fence;
}

/**
 * Resolves a Reduction Request block in place into settled plain prose by
 * removing any leading ` ```comment ` fence.
 */
export function resolveReductionRequestToProse(conclusionBody: string): string {
  const parsed = parseReductionRequestBlock(conclusionBody);
  return (parsed ? parsed.content : conclusionBody).trim();
}

function withReductionRequestStatus(rawBody: string, status: ReductionRequestStatus): string {
  const parsed = parseReductionRequestBlock(rawBody);
  if (!parsed) return rawBody;
  return formatReductionRequestBlock({
    targetMessageId: parsed.targetMessageId,
    quote: parsed.quote,
    status,
    content: parsed.content,
  });
}

/**
 * Marks a Reduction Request block as resolved (`status: resolved`) while keeping
 * its anchor and discussion content intact for provenance/history inspection.
 */
export function markReductionRequestResolved(rawBody: string): string {
  return withReductionRequestStatus(rawBody, "resolved");
}

/**
 * Re-opens a resolved Reduction Request block (`status: open`).
 */
export function reopenReductionRequest(rawBody: string): string {
  return withReductionRequestStatus(rawBody, "open");
}

/**
 * Chooses the immediate-neighbor placement for a new Reduction Request anchored
 * to `targetMessage`: top-level targets use `under`, child targets use `after`
 * (mirroring runtime placement rule #2744 so the card always sits directly below
 * the selected passage).
 */
export function placementForReductionRequest(targetMessage: {
  readonly messageId?: string;
  readonly parentMessageId?: string;
}): { readonly anchorId: string; readonly placement: "under" | "after" } | null {
  const anchorId = targetMessage.messageId?.trim();
  if (!anchorId) return null;
  return {
    anchorId,
    placement: targetMessage.parentMessageId ? "after" : "under",
  };
}

/**
 * Finds the raw Markdown `[start, end)` range of `quote` inside `targetBody`,
 * tolerating inline Markdown wrappers (`**`, `*`, `` ` ``, `_`, `~~`) and
 * whitespace differences. Returns `null` when the target passage has changed
 * and no longer contains the quoted excerpt.
 */
export function findAnchorQuoteRange(targetBody: string, quote: string): AnchorTextRange | null {
  const cleanQuote = quote.replace(/…$/u, "").trim();
  if (!targetBody || cleanQuote.length < 2) return null;

  const exactIndex = targetBody.indexOf(cleanQuote);
  if (exactIndex >= 0) {
    return { start: exactIndex, end: exactIndex + cleanQuote.length };
  }

  // Strip common Markdown emphasis/code punctuation while tracking raw index mapping.
  const strippedChars: string[] = [];
  const rawOffsets: number[] = [];
  let prevSpace = false;
  for (let i = 0; i < targetBody.length; i += 1) {
    const ch = targetBody[i]!;
    if (ch === "*" || ch === "`" || ch === "~") continue;
    if (/\s/u.test(ch)) {
      if (prevSpace) continue;
      prevSpace = true;
      strippedChars.push(" ");
      rawOffsets.push(i);
      continue;
    }
    prevSpace = false;
    strippedChars.push(ch);
    rawOffsets.push(i);
  }
  const normalizedTarget = strippedChars.join("");
  const normalizedQuote = cleanQuote.replace(/[*`~]+/gu, "").replace(/\s+/gu, " ").trim();
  if (normalizedQuote.length < 2) return null;

  const matchIdx = normalizedTarget.indexOf(normalizedQuote);
  if (matchIdx < 0) return null;
  const startRaw = rawOffsets[matchIdx];
  const endRaw = rawOffsets[matchIdx + normalizedQuote.length - 1];
  if (startRaw === undefined || endRaw === undefined) return null;
  return { start: startRaw, end: endRaw + 1 };
}

/**
 * Groups all active (`status === "open"`) Reduction Requests by `targetMessageId`
 * so target prose blocks can highlight their anchored passages in O(N) time.
 */
export function collectOpenReductionAnchorsByTarget(
  messages: readonly {
    readonly messageId?: string;
    readonly body: string;
    readonly author?: string;
    readonly recalledAt?: string;
  }[],
): ReadonlyMap<string, readonly ReductionAnchorReference[]> {
  const byTarget = new Map<string, ReductionAnchorReference[]>();
  for (const message of messages) {
    if (message.recalledAt || !message.messageId) continue;
    const parsed = parseReductionRequestBlock(message.body);
    if (!parsed || parsed.status !== "open" || !parsed.quote) continue;
    const list = byTarget.get(parsed.targetMessageId) ?? [];
    list.push({
      commentMessageId: message.messageId,
      quote: parsed.quote,
      ...(message.author ? { author: message.author } : {}),
    });
    byTarget.set(parsed.targetMessageId, list);
  }
  return byTarget;
}

export interface SelectionPopoverPlacement {
  readonly mode: "floating" | "mobile-dock";
  readonly left?: number;
  readonly top?: number;
  readonly placeBelow?: boolean;
  readonly bottomOffsetPx?: number;
}

/**
 * Computes where to display the "批注" trigger for an active text selection.
 * - On touch / narrow viewports, docks cleanly above the bottom safe area (and
 *   above any mobile visualViewport offset) so it never collides with iOS/Android's
 *   native Copy/Look Up callout bar floating directly above the selection.
 * - On desktop fine-pointer viewports, floats directly above the selection (or
 *   flips below if the selection sits near the top chrome).
 */
export function computeSelectionPopoverPlacement(input: {
  readonly rect: { readonly left: number; readonly top: number; readonly bottom: number; readonly width: number };
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly coarsePointer: boolean;
  readonly visualViewportHeight?: number;
  readonly visualViewportOffsetTop?: number;
}): SelectionPopoverPlacement {
  if (input.coarsePointer || input.viewportWidth < 768) {
    const vvHeight = input.visualViewportHeight ?? input.viewportHeight;
    const vvTop = input.visualViewportOffsetTop ?? 0;
    const bottomInset = Math.max(0, Math.round(input.viewportHeight - (vvTop + vvHeight)));
    return {
      mode: "mobile-dock",
      bottomOffsetPx: bottomInset + 16,
    };
  }
  const margin = 56;
  const centerX = input.rect.left + input.rect.width / 2;
  const left = Math.max(margin, Math.min(Math.max(margin, input.viewportWidth - margin), centerX));
  const placeBelow = input.rect.top < 64;
  return {
    mode: "floating",
    left,
    top: placeBelow ? Math.min(input.viewportHeight - 44, input.rect.bottom + 8) : input.rect.top - 8,
    placeBelow,
  };
}
