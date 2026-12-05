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
  readonly range?: AnchorTextRange;
  readonly content: string;
}

export interface ReductionAnchorReference {
  readonly commentMessageId: string;
  readonly quote: string;
  readonly author?: string;
  readonly range?: AnchorTextRange;
}

export interface AnchorTextRange {
  readonly start: number;
  readonly end: number;
}

export interface CommentDraftAnchor {
  readonly targetMessageId: string;
  readonly quote: string;
  readonly range: AnchorTextRange;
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
  let range: AnchorTextRange | undefined;

  for (const rawLine of headerText.split(/\r?\n/u)) {
    const colon = rawLine.indexOf(":");
    if (colon <= 0) continue;
    const key = rawLine.slice(0, colon).trim().toLowerCase();
    const value = rawLine.slice(colon + 1).trim();
    if (key === "target") targetMessageId = value;
    else if (key === "quote") quote = value;
    else if (key === "range") {
      const offsets = /^(\d+):(\d+)$/u.exec(value);
      const start = Number(offsets?.[1]);
      const end = Number(offsets?.[2]);
      if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && end > start) range = { start, end };
    } else if (key === "status" && (value === "open" || value === "resolved")) status = value;
  }

  if (!targetMessageId) return null;
  const content = body.slice(match[0].length).replace(/^\r?\n+/u, "");
  return {
    targetMessageId,
    quote,
    status,
    ...(range ? { range } : {}),
    content,
  };
}

/** Projects full messages and catalog excerpts to the visible comment text. */
export function commentBodyForPreview(body: string): string {
  const parsed = parseReductionRequestBlock(body);
  if (parsed) return parsed.content || "批注";
  if (!/^```comment\s+target:\s/u.test(body)) return body;
  const closingFence = body.indexOf("```", 3);
  return closingFence < 0 ? "批注" : body.slice(closingFence + 3).trim() || "批注";
}

/**
 * Formats a Reduction Request block body with canonical ` ```comment ` header.
 */
export function formatReductionRequestBlock(input: {
  readonly targetMessageId: string;
  readonly quote?: string;
  readonly status?: ReductionRequestStatus;
  readonly range?: AnchorTextRange;
  readonly content: string;
}): string {
  const target = input.targetMessageId.trim();
  const quote = input.quote ? sanitizeQuoteLine(input.quote) : "";
  const status = input.status ?? "open";
  const headerLines = [`target: ${target}`];
  if (quote) headerLines.push(`quote: ${quote}`);
  if (input.range) headerLines.push(`range: ${input.range.start}:${input.range.end}`);
  if (status === "resolved") headerLines.push("status: resolved");
  const body = input.content.trim();
  const fence = `\`\`\`comment\n${headerLines.join("\n")}\n\`\`\``;
  return body ? `${fence}\n${body}` : fence;
}

/**
 * Marks a comment block as resolved (`status: resolved`) while keeping its
 * anchor and discussion content intact for history.
 */
export function markReductionRequestResolved(rawBody: string): string {
  const parsed = parseReductionRequestBlock(rawBody);
  if (!parsed) return rawBody;
  return formatReductionRequestBlock({
    targetMessageId: parsed.targetMessageId,
    quote: parsed.quote,
    range: parsed.range,
    status: "resolved",
    content: parsed.content,
  });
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

function matchQuoteRanges(body: string, quote: string): AnchorTextRange[] {
  const needle = quote.replace(/…$/u, "").replace(/[*`~]+/gu, "").replace(/\s+/gu, " ").trim();
  if (needle.length < 2) return [];
  const rawOffsets: number[] = [];
  let normalized = "";
  // Preserve an offset for every UTF-16 unit, including emoji and combining marks.
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i]!;
    if (ch === "*" || ch === "`" || ch === "~") continue;
    if (/\s/u.test(ch) && normalized.endsWith(" ")) continue;
    normalized += /\s/u.test(ch) ? " " : ch;
    rawOffsets.push(i);
  }
  const ranges: AnchorTextRange[] = [];
  for (let index = normalized.indexOf(needle); index >= 0; index = normalized.indexOf(needle, index + 1)) {
    ranges.push({ start: rawOffsets[index]!, end: rawOffsets[index + needle.length - 1]! + 1 });
  }
  return ranges;
}

/** A persisted offset identifies repeated quotes. After edits, only a unique quote can relocate. */
export function findAnchorQuoteRange(
  body: string,
  quote: string,
  range?: AnchorTextRange,
): AnchorTextRange | null {
  if (range && range.end <= body.length) {
    const matches = matchQuoteRanges(body.slice(range.start, range.end), quote);
    if (matches.some((match) => match.start === 0 && match.end === range.end - range.start)) return range;
  }
  const matches = matchQuoteRanges(body, quote);
  return matches.length === 1 ? matches[0]! : null;
}

/** Resolves an occurrence within the source passage selected in the browser. */
export function selectedAnchorQuoteRange(
  body: string,
  quote: string,
  passageStart: number,
  passageEnd: number,
  textBeforeSelection: string,
): AnchorTextRange | null {
  const savedQuote = sanitizeQuoteLine(quote);
  const occurrence = matchQuoteRanges(textBeforeSelection, savedQuote).length;
  const match = matchQuoteRanges(body.slice(passageStart, passageEnd), savedQuote)[occurrence];
  return match ? { start: passageStart + match.start, end: passageStart + match.end } : null;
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
  readonly pointer?: { readonly x: number; readonly y: number };
  readonly focusRect?: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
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
  const margin = 24;
  const anchorX = input.pointer
    ? input.pointer.x
    : (input.focusRect ? input.focusRect.right : input.rect.left + input.rect.width);
  const anchorTop = input.pointer
    ? input.pointer.y
    : (input.focusRect ? input.focusRect.top : input.rect.top);
  const anchorBottom = input.pointer
    ? input.pointer.y
    : (input.focusRect ? input.focusRect.bottom : input.rect.bottom);
  const left = Math.max(margin, Math.min(Math.max(margin, input.viewportWidth - margin), anchorX + 14));
  const placeBelow = anchorTop < 56;
  return {
    mode: "floating",
    left,
    top: placeBelow ? Math.min(input.viewportHeight - 40, anchorBottom + 12) : anchorTop - 10,
    placeBelow,
  };
}

export interface CommentTimelineLike {
  readonly messageId?: string;
  readonly parentMessageId?: string;
  readonly afterMessageId?: string;
  readonly body: string;
  readonly author?: string;
  readonly recalledAt?: string;
}

export interface InlineCommentThread<T extends CommentTimelineLike = CommentTimelineLike> {
  readonly id: string;
  readonly targetMessageId: string;
  readonly quote: string;
  readonly parsed: ParsedReductionRequest;
  readonly root: T;
  readonly replies: readonly T[];
}

export interface InlineCommentCollection<T extends CommentTimelineLike = CommentTimelineLike> {
  readonly threadsByTarget: ReadonlyMap<string, readonly InlineCommentThread<T>[]>;
  readonly threadById: ReadonlyMap<string, InlineCommentThread<T>>;
  /**
   * Message IDs rendered inside their anchored passage popover (or hidden because
   * resolved) so they do not clutter the bottom of the message timeline.
   */
  readonly hostedMessageIds: ReadonlySet<string>;
}

/**
 * Groups persisted ` ```comment ` messages and their direct/chained replies into
 * passage-anchored comment threads. Open comments whose target message and quote
 * exist in the live timeline are hosted directly on the highlighted words; resolved
 * comments disappear cleanly from the document flow without leaving leftover cards.
 */
export function collectInlineCommentThreads<T extends CommentTimelineLike>(
  messages: readonly T[],
): InlineCommentCollection<T> {
  const byId = new Map<string, T>();
  for (const message of messages) {
    if (!message.recalledAt && message.messageId) byId.set(message.messageId, message);
  }

  const parsedByCommentId = new Map<string, { readonly message: T; readonly parsed: ParsedReductionRequest }>();
  for (const message of messages) {
    if (message.recalledAt || !message.messageId) continue;
    const parsed = parseReductionRequestBlock(message.body);
    if (parsed) parsedByCommentId.set(message.messageId, { message, parsed });
  }

  // Assign non-comment replies to their owning comment root (following parentMessageId / afterMessageId chains).
  const ownerOfMessage = new Map<string, string>();
  const repliesByCommentId = new Map<string, T[]>();
  for (const commentId of parsedByCommentId.keys()) {
    ownerOfMessage.set(commentId, commentId);
    repliesByCommentId.set(commentId, []);
  }

  for (const message of messages) {
    if (message.recalledAt || !message.messageId) continue;
    if (parsedByCommentId.has(message.messageId)) continue;
    const owner = (message.parentMessageId && ownerOfMessage.get(message.parentMessageId))
      ?? (message.afterMessageId && ownerOfMessage.get(message.afterMessageId));
    if (!owner) continue;
    ownerOfMessage.set(message.messageId, owner);
    repliesByCommentId.get(owner)?.push(message);
  }

  const threadsByTarget = new Map<string, InlineCommentThread<T>[]>();
  const threadById = new Map<string, InlineCommentThread<T>>();
  const hostedMessageIds = new Set<string>();

  for (const [commentId, { message, parsed }] of parsedByCommentId.entries()) {
    const replies = repliesByCommentId.get(commentId) ?? [];
    if (parsed.status === "resolved") {
      hostedMessageIds.add(commentId);
      for (const reply of replies) {
        if (reply.messageId) hostedMessageIds.add(reply.messageId);
      }
      continue;
    }

    const target = byId.get(parsed.targetMessageId);
    const anchoredInTarget = Boolean(
      target && parsed.quote && findAnchorQuoteRange(target.body, parsed.quote, parsed.range),
    );
    const thread: InlineCommentThread<T> = {
      id: commentId,
      targetMessageId: parsed.targetMessageId,
      quote: parsed.quote,
      parsed,
      root: message,
      replies,
    };
    threadById.set(commentId, thread);
    if (!anchoredInTarget) continue;

    const list = threadsByTarget.get(parsed.targetMessageId) ?? [];
    list.push(thread);
    threadsByTarget.set(parsed.targetMessageId, list);
    hostedMessageIds.add(commentId);
    for (const reply of replies) {
      if (reply.messageId) hostedMessageIds.add(reply.messageId);
    }
  }

  return { threadsByTarget, threadById, hostedMessageIds };
}
