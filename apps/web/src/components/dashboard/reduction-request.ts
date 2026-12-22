import {
  commentMountKeySource,
  commentPickNearestOccurrence,
  commentTimelineHostingDecision,
  replaceMarkdownBracketTargets,
  resolveCommentAnchorSpan,
} from "@xmatrix/core-mbt";
import {
  compareInlineCommentReplyEntries,
  MAX_INLINE_COMMENT_QUOTE_CHARS,
  parseInlineCommentBlock,
  reanchorCommentSpan,
  sanitizeInlineCommentQuote,
} from "@xmatrix/protocol";
import { markdownToPageDocSources } from "@xmatrix/protocol/page-document";

export type ReductionRequestStatus = "open" | "resolving" | "resolved";

export interface AnchorTextRange {
  readonly start: number;
  readonly end: number;
}

export interface ParsedReductionRequest {
  readonly detached?: boolean;
  readonly exactRange?: boolean;
  readonly targetMessageId: string;
  readonly quote: string;
  readonly range?: AnchorTextRange;
  readonly status: ReductionRequestStatus;
  readonly content: string;
}

export interface ReductionAnchorReference {
  readonly detached?: boolean;
  readonly exactRange?: boolean;
  readonly commentMessageId: string;
  readonly stableKey?: string;
  readonly quote: string;
  readonly range?: AnchorTextRange;
  readonly author?: string;
}

export interface CommentDraftAnchor {
  readonly detached?: boolean;
  readonly projectSelection?: (body: string) => CommentDraftAnchor | null;
  readonly documentSources?: import("../document/document-range").DocumentSelection;
  readonly blockId: string;
  readonly quote: string;
  readonly range: AnchorTextRange;
  readonly documentRange: import("@xmatrix/protocol").DirectedDocumentRange;
}

export const MAX_REDUCTION_QUOTE_CHARS = MAX_INLINE_COMMENT_QUOTE_CHARS;

export function blockCommentDraft(
  blockId: string,
  markdown: string,
  { quote, range }: Pick<CommentDraftAnchor, "quote" | "range">,
): CommentDraftAnchor {
  return {
    blockId, quote, range,
    documentRange: {
      anchor: { blockId, charOffset: range.start },
      focus: { blockId, charOffset: range.end },
      quote: markdown.slice(range.start, range.end),
    },
  };
}

export function parseReductionRequestBlock(body: string | undefined): ParsedReductionRequest | null {
  return parseInlineCommentBlock(body);
}

export function commentBodyForPreview(body: string): string {
  return parseReductionRequestBlock(body)?.content ?? body;
}

export function formatPromotedCommentOpeningMessage(input: {
  readonly quote?: string;
  readonly sourceChannelId: string;
  readonly sourceChannelName?: string | null;
  readonly sourceMessageUrl?: string | null;
  readonly entries: ReadonlyArray<{ readonly author: string; readonly body: string }>;
}): string {
  const lines: string[] = [];
  const cleanQuote = input.quote ? sanitizeInlineCommentQuote(input.quote) : "";
  if (cleanQuote) lines.push(`> ${cleanQuote}`, "");
  const channelRef = `channel:${input.sourceChannelId.trim()}`;
  const label = input.sourceChannelName?.trim() ? `${input.sourceChannelName.trim()}（${channelRef}）` : channelRef;
  lines.push(input.sourceMessageUrl?.trim() ? `出处：[${label}](${input.sourceMessageUrl.trim()})` : `出处：${label}`);
  const entries = input.entries
    .map(({ author, body }) => {
      const text = body.trim();
      if (!text) return "";
      const who = author.trim();
      return who ? `- **${who}**：${text}` : `- ${text}`;
    })
    .filter(Boolean);
  if (entries.length > 0) lines.push("", ...entries);
  return lines.join("\n");
}

/** Projects rendered ProseMirror text onto raw Markdown UTF-16 spans via the shared parser. */
export function visibleSourceIndex(body: string): { readonly normalized: string; readonly starts: number[]; readonly ends: number[] } {
  const { doc, sources, ends: srcEnds } = markdownToPageDocSources(body);
  const starts: number[] = [], ends: number[] = [];
  let normalized = "", lastEnd = 0;
  const pushSpace = (at: number) => {
    if (normalized && !normalized.endsWith(" ")) { normalized += " "; starts.push(at); ends.push(at + 1); }
  };
  doc.descendants((node, pos) => {
    if (node.isTextblock) { if (normalized) pushSpace(lastEnd); return true; }
    if (!node.isInline) return true;
    if (!node.isText) {
      pushSpace(sources[pos]! >= 0 ? sources[pos]! : lastEnd);
      if (srcEnds[pos]! >= 0) lastEnd = srcEnds[pos]!;
      return false;
    }
    const text = node.text ?? "";
    for (let i = 0; i < text.length; i += 1) {
      const start = sources[pos + i]! >= 0 ? sources[pos + i]! : lastEnd;
      const end = srcEnds[pos + i]! >= 0 ? srcEnds[pos + i]! : start + 1;
      lastEnd = end;
      if (/\s/u.test(text[i]!)) pushSpace(start);
      else { normalized += text[i]!; starts.push(start); ends.push(end); }
    }
    return false;
  });
  return { normalized, starts, ends };
}

function matchQuoteRanges(body: string, quote: string, minNeedleLength = 2): AnchorTextRange[] {
  const plain = replaceMarkdownBracketTargets(quote, { isImage: false, allowEmptyLabel: false, replace: (label) => label });
  const needle = plain.length === 1 ? plain.trim() : plain.replace(/…$/u, "").replace(/[*`~]+/gu, "").replace(/\s+/gu, " ").trim();
  if (needle.length < minNeedleLength) return [];
  const { normalized, starts, ends } = visibleSourceIndex(body);
  const collect = (haystack: string): AnchorTextRange[] => {
    const out: AnchorTextRange[] = [];
    for (let i = haystack.indexOf(needle); i >= 0; i = haystack.indexOf(needle, i + 1)) {
      out.push({ start: starts[i]!, end: ends[i + needle.length - 1]! });
    }
    return out;
  };
  const direct = collect(normalized);
  return direct.length > 0 ? direct : needle.includes("'") && body.includes("`") ? collect(normalized.replaceAll("`", "'")) : [];
}

export function editorQuoteRange(body: string, quote: string, bounds: AnchorTextRange): AnchorTextRange | null {
  const source = body.slice(bounds.start, bounds.end);
  if (source === quote) return bounds;
  const [match] = matchQuoteRanges(source, quote, 1);
  return match ? { start: bounds.start + match.start, end: bounds.start + match.end } : null;
}

export function tableCellCommentAnchor(body: string, quote: string, cell: AnchorTextRange) {
  const range = editorQuoteRange(body, quote, cell);
  return range ? { quote, range } : { quote: body.slice(cell.start, cell.end), range: cell };
}

function verifiedRangeInBody(body: string, quote: string, range?: AnchorTextRange): AnchorTextRange | null {
  if (!range || range.start < 0 || range.end > body.length || range.end <= range.start) return null;
  const slice = body.slice(range.start, range.end);
  if (slice === quote) return range;
  const truncated = quote.trimEnd().endsWith("…");
  return matchQuoteRanges(slice, quote, 1).some((m) => m.start === 0 && (m.end === slice.length || (truncated && m.end > 0)))
    ? range : null;
}

export function findAnchorQuoteRange(body: string, quote: string, range?: AnchorTextRange): AnchorTextRange | null {
  const verified = verifiedRangeInBody(body, quote, range);
  if (verified) return verified;
  const matches = matchQuoteRanges(body, quote);
  if (matches.length === 1) return matches[0]!;
  if (matches.length > 1 && range) {
    return matches.reduce((best, cand) => (commentPickNearestOccurrence(range.start, best.start, cand.start) ? cand : best));
  }
  return null;
}

function reanchorFromPrevious(
  previousBody: string,
  nextBody: string,
  quote: string,
  range?: AnchorTextRange,
): { readonly status: "moved"; readonly range: AnchorTextRange } | { readonly status: "deleted" } | null {
  if (previousBody === nextBody) return null;
  const res = reanchorCommentSpan({ previousBody, nextBody, range, quote, resolveRangeInBody: findAnchorQuoteRange });
  if ((res.status === "preserved" || res.status === "updated") && res.range) return { status: "moved", range: res.range };
  return res.status === "deleted" ? { status: "deleted" } : null;
}

export function resolveLiveCommentAnchorRange(input: {
  readonly exactRange?: boolean;
  readonly body: string;
  readonly quote: string;
  readonly range?: AnchorTextRange;
  readonly previousBody?: string;
  readonly previousRange?: AnchorTextRange;
}): AnchorTextRange | null {
  if (input.exactRange) {
    return input.range && input.body.slice(input.range.start, input.range.end) === input.quote ? input.range : null;
  }
  const verified = verifiedRangeInBody(input.body, input.quote, input.range);
  if (verified) return verified;
  if (input.previousBody !== undefined && input.previousBody !== input.body) {
    const moved = reanchorFromPrevious(input.previousBody, input.body, input.quote, input.previousRange ?? input.range);
    if (moved?.status === "moved") return moved.range;
    if (moved?.status === "deleted") return null;
  }
  return findAnchorQuoteRange(input.body, input.quote, input.range);
}

export interface TrackedCommentAnchorState {
  readonly signature: string;
  readonly baseBody: string;
  readonly baseRange: AnchorTextRange | null;
}

export function advanceTrackedCommentAnchorRange(
  tracker: Map<string, TrackedCommentAnchorState>,
  input: {
    readonly id: string;
    readonly body: string;
    readonly quote: string;
    readonly range?: AnchorTextRange;
    readonly previousBody?: string;
  },
): AnchorTextRange | null {
  const signature = `${input.quote}\u0000${input.range?.start ?? ""}:${input.range?.end ?? ""}`;
  const verified = verifiedRangeInBody(input.body, input.quote, input.range);
  if (verified) {
    tracker.set(input.id, { signature, baseBody: input.body, baseRange: verified });
    return verified;
  }
  const tracked = tracker.get(input.id);
  const valid = tracked?.signature === signature ? tracked : null;
  if (!valid) tracker.delete(input.id);
  if (valid) {
    if (valid.baseBody === input.body) return valid.baseRange;
    if (!valid.baseRange) return null;
  }
  const prevBody = valid ? valid.baseBody : input.previousBody;
  const prevRange = valid ? valid.baseRange ?? undefined : input.range;
  if (prevBody !== undefined && prevBody !== input.body) {
    const moved = reanchorFromPrevious(prevBody, input.body, input.quote, prevRange);
    if (moved?.status === "moved") {
      tracker.set(input.id, { signature, baseBody: input.body, baseRange: moved.range });
      return moved.range;
    }
    if (moved?.status === "deleted") {
      tracker.set(input.id, { signature, baseBody: input.body, baseRange: null });
      return null;
    }
  }
  const direct = findAnchorQuoteRange(input.body, input.quote, input.range);
  if (direct) tracker.set(input.id, { signature, baseBody: input.body, baseRange: direct });
  return direct;
}

export function selectedAnchorQuoteRange(
  body: string,
  quote: string,
  passageStart: number,
  passageEnd: number,
  textBeforeSelection: string,
): AnchorTextRange | null {
  const savedQuote = sanitizeInlineCommentQuote(quote);
  const start = Math.max(0, Math.min(body.length, passageStart));
  const end = passageEnd < 0 ? body.length : Math.max(start, Math.min(body.length, passageEnd));
  const occurrence = matchQuoteRanges(textBeforeSelection, savedQuote, 1).length;
  const passageMatches = matchQuoteRanges(body.slice(start, end), savedQuote, 1);
  const fullMatches = passageMatches.length === 0 ? matchQuoteRanges(body, savedQuote, 1) : [];
  const choice = resolveCommentAnchorSpan(passageMatches.length, fullMatches.length, occurrence);
  if (choice.sourceKind === "passage") {
    const m = passageMatches[choice.matchIndex]!;
    return { start: start + m.start, end: start + m.end };
  }
  return choice.sourceKind === "full_body" ? fullMatches[choice.matchIndex]! : null;
}

export interface SelectionPopoverPlacement {
  readonly mode: "floating" | "mobile-dock";
  readonly left?: number;
  readonly top?: number;
  readonly placeBelow?: boolean;
  readonly bottomOffsetPx?: number;
}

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
    const bottomInset = Math.max(0, Math.round(input.viewportHeight - ((input.visualViewportOffsetTop ?? 0) + (input.visualViewportHeight ?? input.viewportHeight))));
    return { mode: "mobile-dock", bottomOffsetPx: bottomInset + 16 };
  }
  const margin = 24;
  const anchorX = input.pointer?.x ?? input.focusRect?.right ?? (input.rect.left + input.rect.width);
  const anchorTop = input.pointer?.y ?? input.focusRect?.top ?? input.rect.top;
  const anchorBottom = input.pointer?.y ?? input.focusRect?.bottom ?? input.rect.bottom;
  const placeBelow = anchorTop < 56;
  return {
    mode: "floating",
    left: Math.max(margin, Math.min(Math.max(margin, input.viewportWidth - margin), anchorX + 14)),
    top: placeBelow ? Math.min(input.viewportHeight - 40, anchorBottom + 12) : anchorTop - 10,
    placeBelow,
  };
}

export interface CommentTimelineLike {
  readonly id?: string;
  readonly messageId?: string;
  readonly clientMessageId?: string;
  readonly sequence?: number;
  readonly parentMessageId?: string;
  readonly afterMessageId?: string;
  readonly body: string;
  readonly author?: string;
  readonly sentAt?: string;
  readonly recalledAt?: string;
  readonly writing?: boolean;
  readonly sendStatus?: "pending" | "unconfirmed" | "failed";
  readonly sendError?: string;
  readonly annotations?: readonly Record<string, unknown>[];
}

export function commentItemIdentity(item: Pick<CommentTimelineLike, "id" | "messageId" | "clientMessageId">): string | null {
  return item.messageId?.trim() || (item.clientMessageId?.trim() ? `client:${item.clientMessageId.trim()}` : "") || item.id?.trim() || null;
}

export function commentThreadMountKey(item: Pick<CommentTimelineLike, "id" | "messageId" | "clientMessageId">): string {
  const clientId = item.clientMessageId?.trim(), itemId = item.id?.trim(), messageId = item.messageId?.trim();
  const src = commentMountKeySource({ hasClientId: Boolean(clientId), hasItemId: Boolean(itemId), hasServerMessageId: Boolean(messageId) });
  return src === "client_id" && clientId ? `client:${clientId}` : src === "item_id" && itemId ? itemId : src === "message_id" && messageId ? messageId : "";
}

export function isHostedCommentItem(item: Pick<CommentTimelineLike, "id" | "messageId" | "clientMessageId">, hosted: ReadonlySet<string>): boolean {
  if (hosted.size === 0) return false;
  return Boolean((item.messageId && hosted.has(item.messageId)) || (item.id && hosted.has(item.id)) || (item.clientMessageId && hosted.has(`client:${item.clientMessageId}`)));
}

export function compareCommentReplyOrder(
  a: Pick<CommentTimelineLike, "id" | "messageId" | "clientMessageId" | "sequence" | "sentAt" | "writing">,
  b: Pick<CommentTimelineLike, "id" | "messageId" | "clientMessageId" | "sequence" | "sentAt" | "writing">,
): number {
  return compareInlineCommentReplyEntries(
    { id: commentItemIdentity(a) ?? "", sequence: a.sequence, sentAt: a.sentAt, writing: a.writing },
    { id: commentItemIdentity(b) ?? "", sequence: b.sequence, sentAt: b.sentAt, writing: b.writing },
  );
}

export interface InlineCommentThread<T extends CommentTimelineLike = CommentTimelineLike> {
  readonly id: string;
  readonly blockId: string;
  readonly quote: string;
  readonly startCharOffset?: number;
  readonly endBlockId?: string;
  readonly endCharOffset?: number;
  readonly legacy?: true;
  readonly sourceSpans?: readonly import("@xmatrix/protocol").CrossSourceCommentSpan[];
  readonly annotationVersion?: number;
  readonly parsed: Omit<ParsedReductionRequest, "targetMessageId">;
  readonly root: T;
  readonly replies: readonly T[];
}

export interface InlineCommentCollection<T extends CommentTimelineLike = CommentTimelineLike> {
  readonly threadsByTarget: ReadonlyMap<string, readonly InlineCommentThread<T>[]>;
  readonly threadById: ReadonlyMap<string, InlineCommentThread<T>>;
  readonly hostedMessageIds: ReadonlySet<string>;
}

function itemLookupKeys(item: Pick<CommentTimelineLike, "id" | "messageId" | "clientMessageId">, includeRawClient = false): string[] {
  const keys: string[] = [];
  const canonical = commentItemIdentity(item);
  if (canonical) keys.push(canonical);
  if (item.messageId) keys.push(item.messageId);
  if (item.id) keys.push(item.id);
  if (item.clientMessageId) {
    keys.push(`client:${item.clientMessageId}`);
    if (includeRawClient) keys.push(item.clientMessageId);
  }
  return keys;
}

export function collectInlineCommentThreads<T extends CommentTimelineLike>(messages: readonly T[]): InlineCommentCollection<T> {
  const liveById = new Set<string>();
  const nodeByKey = new Map<string, T>();
  const parsedByCommentId = new Map<string, { readonly message: T; readonly parsed: ParsedReductionRequest }>();
  const ownerMemo = new Map<string, string | null>();
  const repliesByCommentId = new Map<string, T[]>();

  for (const m of messages) {
    for (const k of itemLookupKeys(m, true)) nodeByKey.set(k, m);
    if (m.recalledAt) continue;
    if (m.messageId) liveById.add(m.messageId);
    const id = commentItemIdentity(m);
    const parsed = id ? parseReductionRequestBlock(m.body) : null;
    if (id && parsed) {
      parsedByCommentId.set(id, { message: m, parsed });
      repliesByCommentId.set(id, []);
      for (const k of itemLookupKeys(m, true)) ownerMemo.set(k, id);
    }
  }

  const resolveOwner = (key: string | undefined, visiting: Set<string>): string | null => {
    if (!key) return null;
    if (ownerMemo.has(key)) return ownerMemo.get(key) ?? null;
    if (visiting.has(key)) return null;
    const node = nodeByKey.get(key);
    if (!node) return null;
    visiting.add(key);
    const owner = resolveOwner(node.parentMessageId, visiting) ?? resolveOwner(node.afterMessageId, visiting);
    visiting.delete(key);
    for (const k of itemLookupKeys(node, true)) ownerMemo.set(k, owner);
    return owner;
  };

  for (const m of messages) {
    if (m.recalledAt) continue;
    const key = commentItemIdentity(m);
    if (!key || parsedByCommentId.has(key)) continue;
    const visiting = new Set([key]);
    const owner = resolveOwner(m.parentMessageId, visiting) ?? resolveOwner(m.afterMessageId, visiting);
    for (const k of itemLookupKeys(m, true)) ownerMemo.set(k, owner);
    if (owner) repliesByCommentId.get(owner)?.push(m);
  }

  const threadsByTarget = new Map<string, InlineCommentThread<T>[]>();
  const threadById = new Map<string, InlineCommentThread<T>>();
  const hostedMessageIds = new Set<string>();
  const hostItem = (item: T) => { for (const k of itemLookupKeys(item)) hostedMessageIds.add(k); };

  for (const [commentId, { message, parsed }] of parsedByCommentId) {
    const replies = [...(repliesByCommentId.get(commentId) ?? [])].sort(compareCommentReplyOrder);
    const decision = commentTimelineHostingDecision({
      isRecalled: Boolean(message.recalledAt),
      hasStableId: Boolean(commentId),
      hasServerMessageId: Boolean(message.messageId),
      isCommentRoot: true,
      isResolved: parsed.status === "resolved",
      hasTargetAnchor: liveById.has(parsed.targetMessageId),
      isHostedReply: false,
    });
    if (decision.filterFromMainTimeline && !decision.renderInInlineSlot) {
      hostedMessageIds.add(commentId);
      hostItem(message);
      replies.forEach(hostItem);
      continue;
    }
    const thread: InlineCommentThread<T> = { id: commentId, blockId: parsed.targetMessageId, quote: parsed.quote, legacy: true, parsed, root: message, replies };
    threadById.set(commentId, thread);
    if (!decision.renderInInlineSlot) {
      replies.forEach(hostItem);
      continue;
    }
    const list = threadsByTarget.get(parsed.targetMessageId) ?? [];
    list.push(thread);
    threadsByTarget.set(parsed.targetMessageId, list);
    if (decision.filterFromMainTimeline) {
      hostedMessageIds.add(commentId);
      hostItem(message);
      replies.forEach(hostItem);
    }
  }
  return { threadsByTarget, threadById, hostedMessageIds };
}
