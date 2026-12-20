import {
  commentMountKeySource,
  commentPickNearestOccurrence,
  commentReplyPlacementDecision,
  commentTimelineHostingDecision,
  findMarkdownLinkSpans,
  replaceMarkdownBracketTargets,
  resolveCommentAnchorSpan,
} from "@xmatrix/core-mbt";
import {
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
  compareInlineCommentReplyEntries,
  formatChannelCommentResolveMessage as formatChannelCommentResolveMessageProtocol,
  formatInlineCommentBlock,
  MAX_INLINE_COMMENT_QUOTE_CHARS,
  parseChannelDocumentCommentPayload,
  parseInlineCommentBlock,
  reanchorCommentSpan,
  sanitizeInlineCommentQuote,
  selectCommentResolverAgent as selectCommentResolverAgentProtocol,
  withInlineCommentStatus,
  type CommentAuthorMessageLike,
  type CommentResolverCandidate,
} from "@xmatrix/protocol";

/**
 * Pure domain helpers for document-embedded Reduction Requests ("批注 / 归约请求").
 *
 * A reduction request is stored as a regular Channel message block anchored to a
 * target passage via a leading fenced `comment` header:
 *
 * ```comment
 * target: <targetMessageId>
 * quote: <single-line selected passage>
 * status: open | resolving | resolved   (omitted when open)
 * ```
 * <comment / discussion markdown>
 *
 * Because it lives in ordinary block content:
 * - No new thread/channel table or Hub migration is needed.
 * - Live Agents in the same Channel immediately read the target block ID, exact
 *   quoted passage, and question without losing context.
 * - Resolution is AI-driven: a person initiates resolution (`status: resolving`),
 *   waking/summoning an Agent to summarize the thread and crystallize conclusions
 *   into the relevant Page (and/or target passage), after which the Agent marks
 *   the comment `status: resolved` while full history stays in `data.block_revisions`.
 */

export type ReductionRequestStatus = "open" | "resolving" | "resolved";

export interface ParsedReductionRequest {
  readonly targetMessageId: string;
  readonly quote: string;
  readonly range?: AnchorTextRange;
  readonly status: ReductionRequestStatus;
  readonly content: string;
}

export interface ReductionAnchorReference {
  readonly commentMessageId: string;
  /** Stable DOM/React key across pending (`client:<uuid>`) -> confirmed (`messageId`) transitions. */
  readonly stableKey?: string;
  readonly quote: string;
  readonly range?: AnchorTextRange;
  readonly author?: string;
}

export interface CommentDraftAnchor {
  readonly documentSources?: import("../document/document-range").DocumentSelection;
  readonly documentRange?: import("@xmatrix/protocol").DirectedDocumentRange;
  readonly targetMessageId: string;
  readonly quote: string;
  readonly range: AnchorTextRange;
  /** Pre-allocated clientMessageId once submitted so `__draft__` hands off atomically to the optimistic hosted thread. */
  readonly pendingClientMessageId?: string;
}

export interface AnchorTextRange {
  readonly start: number;
  readonly end: number;
}

export const MAX_REDUCTION_QUOTE_CHARS = MAX_INLINE_COMMENT_QUOTE_CHARS;

function sanitizeQuoteLine(raw: string): string {
  return sanitizeInlineCommentQuote(raw);
}

/**
 * Parses a block body starting with a ` ```comment ` header into a typed
 * Reduction Request descriptor, or returns `null` for ordinary blocks.
 */
export function parseReductionRequestBlock(body: string | undefined): ParsedReductionRequest | null {
  return parseInlineCommentBlock(body);
}

/** Strips the leading ` ```comment ` metadata header for list previews and search results. */
export function commentBodyForPreview(body: string): string {
  const parsed = parseReductionRequestBlock(body);
  return parsed ? parsed.content : body;
}

/**
 * Formats a Reduction Request block body with canonical ` ```comment ` header.
 */
export function formatReductionRequestBlock(input: {
  readonly targetMessageId: string;
  readonly quote?: string;
  readonly range?: AnchorTextRange;
  readonly status?: ReductionRequestStatus;
  readonly content: string;
}): string {
  return formatInlineCommentBlock(input);
}

function withReductionRequestStatus(rawBody: string, status: ReductionRequestStatus): string {
  return withInlineCommentStatus(rawBody, status);
}

/**
 * Marks a comment block as resolving (`status: resolving`) when a person
 * initiates resolution so an Agent can summarize and crystallize it before
 * marking `status: resolved`.
 */
export function markReductionRequestResolving(rawBody: string): string {
  return withReductionRequestStatus(rawBody, "resolving");
}

/**
 * Marks a comment block as resolved (`status: resolved`) while keeping its
 * anchor and discussion content intact for history.
 */
export function markReductionRequestResolved(rawBody: string): string {
  return withReductionRequestStatus(rawBody, "resolved");
}

export type { CommentAuthorMessageLike, CommentResolverCandidate };

/**
 * Picks the single addressable Agent Instance in the Channel that should summarize
 * and crystallize a comment thread when a person initiates resolution (SSOT in `@xmatrix/protocol`).
 */
export const selectCommentResolverAgent = selectCommentResolverAgentProtocol;

/**
 * Formats the in-thread resolution request sent when a person clicks Resolve on
 * a Channel inline comment, handing summarization and crystallization to AI (SSOT in `@xmatrix/protocol`).
 */
export const formatChannelCommentResolveMessage = formatChannelCommentResolveMessageProtocol;

/**
 * Formats the opening message of a newly promoted Channel ("拆出频道 / Turn into Channel")
 * carrying the quoted passage, source back-link, and the inline comment thread entries.
 */
export function formatPromotedCommentOpeningMessage(input: {
  readonly quote?: string;
  readonly sourceChannelId: string;
  readonly sourceChannelName?: string | null;
  readonly sourceMessageUrl?: string | null;
  readonly entries: ReadonlyArray<{ readonly author: string; readonly body: string }>;
}): string {
  const lines: string[] = [];
  const cleanQuote = input.quote ? sanitizeQuoteLine(input.quote) : "";
  if (cleanQuote) {
    lines.push(`> ${cleanQuote}`);
    lines.push("");
  }
  const channelRef = `channel:${input.sourceChannelId.trim()}`;
  const sourceLabel = input.sourceChannelName?.trim()
    ? `${input.sourceChannelName.trim()}（${channelRef}）`
    : channelRef;
  lines.push(
    input.sourceMessageUrl?.trim()
      ? `出处：[${sourceLabel}](${input.sourceMessageUrl.trim()})`
      : `出处：${sourceLabel}`,
  );
  const formattedEntries = input.entries
    .map((entry) => {
      const body = entry.body.trim();
      if (!body) return "";
      const author = entry.author.trim();
      return author ? `**${author}**：${body}` : body;
    })
    .filter(Boolean);
  if (formattedEntries.length > 0) {
    lines.push("");
    lines.push(...formattedEntries.map((line) => `- ${line}`));
  }
  return lines.join("\n");
}

/**
 * Coordinates initiating AI-driven resolution for a Channel inline comment:
 * transitions the root block to `status: resolving` and posts the in-thread
 * crystallization trigger addressing the chosen Agent (or `@auto`).
 * If posting the trigger fails or returns `null`, rolls the root block back
 * to its previous body so the thread does not remain stuck in `resolving`.
 */
export async function initiateChannelCommentResolve<T extends CommentTimelineLike & CommentAuthorMessageLike>(input: {
  readonly thread: InlineCommentThread<T>;
  readonly instances: readonly CommentResolverCandidate[];
  readonly targetMessage?: CommentAuthorMessageLike | null;
  readonly editRoot: (
    root: T,
    nextBody: string,
    baseBody?: string,
  ) => Promise<void> | void;
  readonly postReply?: (
    placement: { readonly anchorId: string; readonly placement: "under" | "after" },
    replyBody: string,
  ) => Promise<string | null | void>;
}): Promise<void> {
  const previousBody = input.thread.root.body;
  const nextBody = markReductionRequestResolving(previousBody);
  const replyPlacement = placementForCommentReply(input.thread);
  if (input.postReply && replyPlacement) {
    const resolverAgentName = selectCommentResolverAgent({
      instances: input.instances,
      threadMessages: [input.thread.root, ...input.thread.replies],
      targetMessage: input.targetMessage,
    });
    await input.editRoot(input.thread.root, nextBody, previousBody);
    try {
      const sentId = await input.postReply(
        replyPlacement,
        formatChannelCommentResolveMessage({
          commentMessageId: input.thread.id,
          targetMessageId: input.thread.targetMessageId,
          quote: input.thread.quote,
          resolverAgentName,
        }),
      );
      if (sentId === null) {
        throw new Error("Couldn't send the resolve request to the conversation.");
      }
    } catch (error) {
      await Promise.resolve(input.editRoot(input.thread.root, previousBody, nextBody)).catch(() => undefined);
      throw error;
    }
    return;
  }
  await input.editRoot(input.thread.root, nextBody, previousBody);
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
 * Chooses the exact server placement for appending a reply to an inline comment
 * thread (backed by Z3-proved `commentReplyPlacementDecision`):
 * - When one or more confirmed replies exist, places `after` the chronologically
 *   latest confirmed reply so sequential replies never invert ahead of earlier ones
 *   in PostgreSQL `order=position` (which inserts `after:child` immediately after
 *   `child`, pushing older siblings right).
 * - When no confirmed reply exists yet, anchors to `thread.root` (`under` for a
 *   top-level comment root, `after` for a child comment root).
 */
export function placementForCommentReply<T extends CommentTimelineLike>(
  thread: Pick<InlineCommentThread<T>, "root" | "replies">,
): { readonly anchorId: string; readonly placement: "under" | "after" } | null {
  const rootId = thread.root.messageId?.trim();
  if (!rootId) return null;
  const confirmedReplies = thread.replies
    .filter((reply) => Boolean(reply.messageId?.trim()) && !reply.writing)
    .sort(compareCommentReplyOrder);
  const decision = commentReplyPlacementDecision({
    rootHasParent: Boolean(thread.root.parentMessageId),
    confirmedReplyCount: confirmedReplies.length,
  });
  if (decision.anchorKind === "last_confirmed_reply") {
    const lastId = confirmedReplies[confirmedReplies.length - 1]?.messageId?.trim();
    if (lastId) return { anchorId: lastId, placement: decision.placement };
  }
  return { anchorId: rootId, placement: decision.placement };
}

const ASCII_MARKDOWN_ESCAPE_RE = /^[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]$/u;
const MARKDOWN_FENCE_LINE_RE = /^[ \t]*(```+|~~~+)/u;
const MARKDOWN_TABLE_SEP_LINE_RE = /^[ \t]*(?:\|(?:[ \t]*:?-{1,}:?[ \t]*\|)+|(?::?-{1,}:?[ \t]*\|)+[ \t]*:?-{1,}:?[ \t]*\|?)[ \t]*$/u;
const MARKDOWN_BLOCK_PREFIX_RE = /^[ \t]*(?:(?:>[ \t]*)+)?(?:(?:#{1,6}[ \t]+)|(?:(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?))?/u;
const WORD_CHAR_RE = /[\p{L}\p{N}]/u;

interface BodyLineMeta {
  readonly start: number;
  readonly end: number;
  readonly inFence: boolean;
  readonly isTableRow: boolean;
  readonly isTableSeparator: boolean;
}

function classifyMarkdownBodyLines(body: string): BodyLineMeta[] {
  const rawLines: Array<{ readonly start: number; readonly end: number; readonly text: string; readonly inFence: boolean; readonly isSep: boolean; readonly hasPipe: boolean }> = [];
  let fenceChar = "";
  let fenceLen = 0;
  let pos = 0;
  while (pos <= body.length) {
    const nl = body.indexOf("\n", pos);
    const lineEnd = nl < 0 ? body.length : nl;
    const text = body.slice(pos, lineEnd).replace(/\r$/u, "");
    const fenceMatch = MARKDOWN_FENCE_LINE_RE.exec(text);
    let inFence = fenceLen > 0;
    if (fenceMatch) {
      const marker = fenceMatch[1]!;
      if (fenceLen === 0) {
        fenceChar = marker[0]!;
        fenceLen = marker.length;
        inFence = true;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && text.slice(fenceMatch[0].length).trim() === "") {
        fenceChar = "";
        fenceLen = 0;
        inFence = true;
      }
    }
    const isSep = !inFence && MARKDOWN_TABLE_SEP_LINE_RE.test(text);
    const hasPipe = !inFence && text.includes("|");
    rawLines.push({ start: pos, end: lineEnd, text, inFence, isSep, hasPipe });
    if (nl < 0) break;
    pos = nl + 1;
  }

  const isTable = Array.from({ length: rawLines.length }, () => false);
  for (let idx = 0; idx < rawLines.length; idx += 1) {
    if (!rawLines[idx]!.isSep) continue;
    isTable[idx] = true;
    for (let up = idx - 1; up >= 0 && rawLines[up]!.hasPipe; up -= 1) isTable[up] = true;
    for (let dn = idx + 1; dn < rawLines.length && rawLines[dn]!.hasPipe; dn += 1) isTable[dn] = true;
  }

  return rawLines.map((line, idx) => ({
    start: line.start,
    end: line.end,
    inFence: line.inFence,
    isTableRow: isTable[idx]!,
    isTableSeparator: line.isSep,
  }));
}

function scanNormalizedMarkdownBody(
  body: string,
  options: { readonly stripDelimiterUnderscores: boolean; readonly backtickAsApostrophe: boolean },
): { readonly normalized: string; readonly rawOffsets: number[] } {
  const linkSpans = findMarkdownLinkSpans(body);
  const lines = classifyMarkdownBodyLines(body);
  let linkIdx = 0;
  let lineIdx = 0;
  const rawOffsets: number[] = [];
  let normalized = "";
  let inlineCodeTickLen = 0;

  const pushSpace = (rawPos: number) => {
    if (normalized.length > 0 && !normalized.endsWith(" ")) {
      normalized += " ";
      rawOffsets.push(rawPos);
    }
  };

  // Preserve an offset for every UTF-16 unit, including emoji, combining marks,
  // Markdown links `[label](url)`, backslash escapes, list/blockquote/heading
  // prefixes, and GFM table cells.
  for (let i = 0; i < body.length; i += 1) {
    while (lineIdx + 1 < lines.length && i > lines[lineIdx]!.end) lineIdx += 1;
    const line = lines[lineIdx]!;

    if (i === line.start) {
      if (line.isTableSeparator) {
        pushSpace(i);
        i = line.end;
        continue;
      }
      if (!line.inFence && inlineCodeTickLen === 0) {
        const lineText = body.slice(line.start, line.end);
        const prefixMatch = MARKDOWN_BLOCK_PREFIX_RE.exec(lineText);
        if (prefixMatch && prefixMatch[0].length > 0) {
          pushSpace(i);
          i = line.start + prefixMatch[0].length - 1;
          continue;
        }
      }
    }

    while (linkIdx < linkSpans.length && i >= linkSpans[linkIdx]!.spanEnd) linkIdx += 1;
    const activeLink = !line.inFence && inlineCodeTickLen === 0 && linkIdx < linkSpans.length
      ? linkSpans[linkIdx]!
      : null;
    if (activeLink) {
      if (i === activeLink.spanStart) continue;
      if (i >= activeLink.labelEnd && i < activeLink.spanEnd) {
        i = activeLink.spanEnd - 1;
        continue;
      }
    }

    const ch = body[i]!;
    if (ch === "`") {
      let ticks = 1;
      while (i + ticks < body.length && body[i + ticks] === "`") ticks += 1;
      if (options.backtickAsApostrophe) {
        normalized += "'";
        rawOffsets.push(i);
      } else if (!line.inFence) {
        if (inlineCodeTickLen === 0) inlineCodeTickLen = ticks;
        else if (inlineCodeTickLen === ticks) inlineCodeTickLen = 0;
      }
      i += ticks - 1;
      continue;
    }

    if (!line.inFence && inlineCodeTickLen === 0) {
      if (ch === "\\" && i + 1 < body.length && ASCII_MARKDOWN_ESCAPE_RE.test(body[i + 1]!)) {
        normalized += body[i + 1]!;
        rawOffsets.push(i + 1);
        i += 1;
        continue;
      }
      if (ch === "*" || ch === "~") continue;
      if (
        options.stripDelimiterUnderscores
        && ch === "_"
        && !(WORD_CHAR_RE.test(body[i - 1] ?? "") && WORD_CHAR_RE.test(body[i + 1] ?? ""))
      ) {
        continue;
      }
      if (line.isTableRow && ch === "|") {
        pushSpace(i);
        continue;
      }
    } else if (ch === "*" || ch === "~") {
      continue;
    }

    if (/\s/u.test(ch)) {
      if (ch === "\n") inlineCodeTickLen = 0;
      if (!normalized.endsWith(" ")) {
        normalized += " ";
        rawOffsets.push(i);
      }
      continue;
    }

    normalized += ch;
    rawOffsets.push(i);
  }

  return { normalized, rawOffsets };
}

function collectMatchesInNormalized(
  normalized: string,
  rawOffsets: readonly number[],
  needle: string,
): AnchorTextRange[] {
  const ranges: AnchorTextRange[] = [];
  for (let index = normalized.indexOf(needle); index >= 0; index = normalized.indexOf(needle, index + 1)) {
    ranges.push({ start: rawOffsets[index]!, end: rawOffsets[index + needle.length - 1]! + 1 });
  }
  return ranges;
}

function matchQuoteRanges(body: string, quote: string, minNeedleLength = 2): AnchorTextRange[] {
  const plainQuote = replaceMarkdownBracketTargets(quote, {
    isImage: false,
    allowEmptyLabel: false,
    replace: (label) => label,
  });
  const needle = plainQuote.length === 1
    ? plainQuote.trim()
    : plainQuote.replace(/…$/u, "").replace(/[*`~]+/gu, "").replace(/\s+/gu, " ").trim();
  if (needle.length < minNeedleLength) return [];

  const strict = scanNormalizedMarkdownBody(body, {
    stripDelimiterUnderscores: false,
    backtickAsApostrophe: false,
  });
  const strictMatches = collectMatchesInNormalized(strict.normalized, strict.rawOffsets, needle);
  if (strictMatches.length > 0) return strictMatches;

  if (body.includes("_")) {
    const underscoreRelaxed = scanNormalizedMarkdownBody(body, {
      stripDelimiterUnderscores: true,
      backtickAsApostrophe: false,
    });
    const underscoreMatches = collectMatchesInNormalized(
      underscoreRelaxed.normalized,
      underscoreRelaxed.rawOffsets,
      needle,
    );
    if (underscoreMatches.length > 0) return underscoreMatches;
  }

  if (needle.includes("'") && body.includes("`")) {
    const backtickRelaxed = scanNormalizedMarkdownBody(body, {
      stripDelimiterUnderscores: true,
      backtickAsApostrophe: true,
    });
    const backtickMatches = collectMatchesInNormalized(
      backtickRelaxed.normalized,
      backtickRelaxed.rawOffsets,
      needle,
    );
    if (backtickMatches.length > 0) return backtickMatches;
  }

  return [];
}

/** A fresh editor selection can include a block prefix or mark delimiters.
 * Resolve inside its own bounds before considering other occurrences. */
export function editorQuoteRange(body: string, quote: string, bounds: AnchorTextRange): AnchorTextRange | null {
  const source = body.slice(bounds.start, bounds.end);
  if (source === quote) return bounds;
  const [match] = matchQuoteRanges(source, quote, 1);
  if (!match) return null;
  return { start: bounds.start + match.start, end: bounds.start + match.end };
}

/** Whole-cell comments must stay in the cell even when its markup cannot be matched. */
export function tableCellCommentAnchor(body: string, quote: string, cell: AnchorTextRange) {
  const range = editorQuoteRange(body, quote, cell);
  return range ? { quote, range } : { quote: body.slice(cell.start, cell.end), range: cell };
}

/**
 * Locates the exact Markdown `[start, end)` range for a comment anchor:
 * 1. Validates the persisted `range` first (exact disambiguation for repeated text);
 * 2. When edits shift offsets, relocates uniquely or picks the nearest match to `range.start`.
 */
export function findAnchorQuoteRange(
  body: string,
  quote: string,
  range?: AnchorTextRange,
): AnchorTextRange | null {
  if (range && range.start >= 0 && range.end <= body.length && range.end > range.start) {
    const slice = body.slice(range.start, range.end);
    if (slice === quote) return range;
    const matches = matchQuoteRanges(slice, quote, 1);
    const truncated = quote.trimEnd().endsWith("…");
    if (
      matches.some(
        (match) => match.start === 0 && (match.end === slice.length || (truncated && match.end > 0)),
      )
    ) {
      return range;
    }
  }
  const matches = matchQuoteRanges(body, quote);
  if (matches.length === 1) return matches[0]!;
  if (matches.length > 1 && range) {
    let best = matches[0]!;
    for (let i = 1; i < matches.length; i += 1) {
      const candidate = matches[i]!;
      if (commentPickNearestOccurrence(range.start, best.start, candidate.start)) {
        best = candidate;
      }
    }
    return best;
  }
  return null;
}

/**
 * Resolves a comment anchor against `body`, falling back to the Z3-verified
 * `reanchorCommentSpan` transform when `previousBody` is known (e.g., during
 * live editing or the transit window of an edit broadcast before the updated
 * comment anchor arrives).
 */
export function resolveLiveCommentAnchorRange(input: {
  readonly body: string;
  readonly quote: string;
  readonly range?: AnchorTextRange;
  readonly previousBody?: string;
  readonly previousRange?: AnchorTextRange;
}): AnchorTextRange | null {
  const direct = findAnchorQuoteRange(input.body, input.quote, input.range);
  if (direct) return direct;
  if (input.previousBody !== undefined && input.previousBody !== input.body) {
    const reanchored = reanchorCommentSpan({
      previousBody: input.previousBody,
      nextBody: input.body,
      range: input.previousRange ?? input.range,
      quote: input.quote,
      resolveRangeInBody: findAnchorQuoteRange,
    });
    if ((reanchored.status === "preserved" || reanchored.status === "updated") && reanchored.range) {
      return reanchored.range;
    }
  }
  return null;
}

export interface TrackedCommentAnchorState {
  readonly signature: string;
  readonly baseBody: string;
  readonly baseRange: AnchorTextRange | null;
}

/**
 * Advances a rolling live-editor anchor tracker across sequential document
 * edits using the same Z3-verified `reanchorCommentSpan` algorithm as Hub.
 * Exact matches (e.g., after server anchor sync or Ctrl+Z undo) immediately
 * re-snap the baseline; complete deletions with zero replacement cleanly
 * record `baseRange: null` so the comment falls back to block/section end.
 */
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
  const direct = findAnchorQuoteRange(input.body, input.quote, input.range);
  if (direct) {
    tracker.set(input.id, { signature, baseBody: input.body, baseRange: direct });
    return direct;
  }
  const tracked = tracker.get(input.id);
  if (!tracked || tracked.signature !== signature) {
    tracker.delete(input.id);
    if (input.previousBody !== undefined && input.previousBody !== input.body) {
      const seeded = reanchorCommentSpan({
        previousBody: input.previousBody,
        nextBody: input.body,
        range: input.range,
        quote: input.quote,
        resolveRangeInBody: findAnchorQuoteRange,
      });
      if ((seeded.status === "preserved" || seeded.status === "updated") && seeded.range) {
        tracker.set(input.id, { signature, baseBody: input.body, baseRange: seeded.range });
        return seeded.range;
      }
      if (seeded.status === "deleted") {
        tracker.set(input.id, { signature, baseBody: input.body, baseRange: null });
      }
    }
    return null;
  }
  if (tracked.baseBody === input.body) {
    return tracked.baseRange;
  }
  if (!tracked.baseRange) {
    return null;
  }
  const reanchored = reanchorCommentSpan({
    previousBody: tracked.baseBody,
    nextBody: input.body,
    range: tracked.baseRange,
    quote: input.quote,
    resolveRangeInBody: findAnchorQuoteRange,
  });
  if ((reanchored.status === "preserved" || reanchored.status === "updated") && reanchored.range) {
    tracker.set(input.id, { signature, baseBody: input.body, baseRange: reanchored.range });
    return reanchored.range;
  }
  if (reanchored.status === "deleted") {
    tracker.set(input.id, { signature, baseBody: input.body, baseRange: null });
  }
  return null;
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
  const start = Math.max(0, Math.min(body.length, passageStart));
  const end = passageEnd < 0 ? body.length : Math.max(start, Math.min(body.length, passageEnd));
  // An explicit selection supplies the occurrence even for one character.
  // Keep the longer minimum when relocating a stale unscoped quote.
  const occurrence = matchQuoteRanges(textBeforeSelection, savedQuote, 1).length;
  const passageMatches = matchQuoteRanges(body.slice(start, end), savedQuote, 1);
  const fullMatches = passageMatches.length === 0 ? matchQuoteRanges(body, savedQuote, 1) : [];
  const choice = resolveCommentAnchorSpan(passageMatches.length, fullMatches.length, occurrence);
  if (choice.sourceKind === "passage") {
    const match = passageMatches[choice.matchIndex]!;
    return { start: start + match.start, end: start + match.end };
  }
  if (choice.sourceKind === "full_body") {
    return fullMatches[choice.matchIndex]!;
  }
  return null;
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

/**
 * Returns the canonical identifier for a comment/reply timeline item, falling back
 * to its stable optimistic client identity (`client:<clientMessageId>` or `id`)
 * before the server assigns `messageId` so pending comments never escape inline hosting.
 */
export function commentItemIdentity(
  item: Pick<CommentTimelineLike, "id" | "messageId" | "clientMessageId">,
): string | null {
  const messageId = item.messageId?.trim();
  if (messageId) return messageId;
  const clientId = item.clientMessageId?.trim();
  if (clientId) return `client:${clientId}`;
  const itemId = item.id?.trim();
  return itemId || null;
}

/**
 * Returns the stable mount/portal key for a comment thread backed by Z3-proved
 * `commentMountKeySource`: prefers `client:<clientMessageId>` so React &
 * ProseMirror reuse the exact same DOM node across optimistic pending -> persisted
 * confirmed transitions with zero unmount/remount flicker.
 */
export function commentThreadMountKey(
  item: Pick<CommentTimelineLike, "id" | "messageId" | "clientMessageId">,
): string {
  const clientId = item.clientMessageId?.trim();
  const itemId = item.id?.trim();
  const messageId = item.messageId?.trim();
  const source = commentMountKeySource({
    hasClientId: Boolean(clientId),
    hasItemId: Boolean(itemId),
    hasServerMessageId: Boolean(messageId),
  });
  if (source === "client_id" && clientId) return `client:${clientId}`;
  if (source === "item_id" && itemId) return itemId;
  if (source === "message_id" && messageId) return messageId;
  return "";
}

/**
 * Checks whether a timeline item (confirmed, streaming `writing`, or optimistic
 * `pending`) is hosted inside an inline comment slot and must be filtered out of
 * the main timeline.
 */
export function isHostedCommentItem(
  item: Pick<CommentTimelineLike, "id" | "messageId" | "clientMessageId">,
  hostedMessageIds: ReadonlySet<string>,
): boolean {
  if (hostedMessageIds.size === 0) return false;
  if (item.messageId && hostedMessageIds.has(item.messageId)) return true;
  if (item.id && hostedMessageIds.has(item.id)) return true;
  if (item.clientMessageId && hostedMessageIds.has(`client:${item.clientMessageId}`)) return true;
  return false;
}

/**
 * Canonical chronological total-order comparator for replies inside an inline
 * comment thread, backed by Z3-proved `commentReplyOrderCmp`:
 * - Confirmed replies (`sequence > 0`) strictly precede unsequenced pending or
 *   live-streaming (`writing`) replies, eliminating order jumps across send/commit
 *   even under browser/server clock skew.
 * - Confirmed replies sort by monotonic server `sequence` ascending, making the
 *   thread immune to fractional `position` inversion when replies share `afterMessageId`.
 */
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
  readonly targetMessageId: string;
  readonly quote: string;
  /** Optional Phase 2 character-range span stored outside `channel_messages` in `data.message_annotations`. */
  readonly charStart?: number;
  readonly charEnd?: number;
  readonly endBlockId?: string;
  readonly endCharOffset?: number;
  readonly source?: "annotation" | "message";
  readonly sourceSpans?: readonly import("@xmatrix/protocol").CrossSourceCommentSpan[];
  readonly annotationVersion?: number;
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
  const nodeByKey = new Map<string, T>();
  const registerNodeKeys = <V>(map: Map<string, V>, message: T, value: V) => {
    const canonical = commentItemIdentity(message);
    if (canonical) map.set(canonical, value);
    if (message.messageId) map.set(message.messageId, value);
    if (message.id) map.set(message.id, value);
    if (message.clientMessageId) {
      map.set(`client:${message.clientMessageId}`, value);
      map.set(message.clientMessageId, value);
    }
  };
  for (const message of messages) {
    registerNodeKeys(nodeByKey, message, message);
    if (!message.recalledAt && message.messageId) byId.set(message.messageId, message);
  }

  const parsedByCommentId = new Map<string, { readonly message: T; readonly parsed: ParsedReductionRequest }>();
  for (const message of messages) {
    if (message.recalledAt) continue;
    const commentId = commentItemIdentity(message);
    if (!commentId) continue;
    const parsed = parseReductionRequestBlock(message.body);
    if (parsed) parsedByCommentId.set(commentId, { message, parsed });
  }

  // Assign non-comment replies (confirmed, live streaming `writing`, and optimistic `pending`)
  // to their owning comment root via cycle-safe transitive resolution over `parentMessageId`
  // and `afterMessageId`. Order-independent so out-of-order position keys or recalled
  // intermediate replies never drop downstream replies.
  const ownerMemo = new Map<string, string | null>();
  const repliesByCommentId = new Map<string, T[]>();
  for (const [commentId, { message }] of parsedByCommentId.entries()) {
    registerNodeKeys(ownerMemo, message, commentId);
    repliesByCommentId.set(commentId, []);
  }

  const resolveOwnerByKey = (key: string | undefined, visiting: Set<string>): string | null => {
    if (!key) return null;
    if (ownerMemo.has(key)) return ownerMemo.get(key) ?? null;
    if (visiting.has(key)) return null;
    const node = nodeByKey.get(key);
    if (!node) return null;
    visiting.add(key);
    const parentOwner = resolveOwnerByKey(node.parentMessageId, visiting);
    const owner = parentOwner ?? resolveOwnerByKey(node.afterMessageId, visiting);
    visiting.delete(key);
    registerNodeKeys(ownerMemo, node, owner);
    return owner;
  };

  for (const message of messages) {
    if (message.recalledAt) continue;
    const itemKey = commentItemIdentity(message);
    if (!itemKey || parsedByCommentId.has(itemKey)) continue;
    const visiting = new Set<string>([itemKey]);
    const owner = resolveOwnerByKey(message.parentMessageId, visiting)
      ?? resolveOwnerByKey(message.afterMessageId, visiting);
    registerNodeKeys(ownerMemo, message, owner);
    if (!owner) continue;
    repliesByCommentId.get(owner)?.push(message);
  }

  const threadsByTarget = new Map<string, InlineCommentThread<T>[]>();
  const threadById = new Map<string, InlineCommentThread<T>>();
  const hostedMessageIds = new Set<string>();
  const pushTargetThread = (targetId: string, thread: InlineCommentThread<T>) => {
    const list = threadsByTarget.get(targetId) ?? [];
    list.push(thread);
    threadsByTarget.set(targetId, list);
  };
  const addHostedItemKeys = (item: T) => {
    const itemKey = commentItemIdentity(item);
    if (itemKey) hostedMessageIds.add(itemKey);
    if (item.messageId) hostedMessageIds.add(item.messageId);
    if (item.id) hostedMessageIds.add(item.id);
    if (item.clientMessageId) hostedMessageIds.add(`client:${item.clientMessageId}`);
  };
  const markHosted = (commentId: string, root: T, replies: readonly T[]) => {
    hostedMessageIds.add(commentId);
    addHostedItemKeys(root);
    for (const reply of replies) addHostedItemKeys(reply);
  };

  // Phase 2: project character-range document comments stored outside `channel_messages`
  // inside `message.annotations` (`xmatrix.doc_comment.v1`).
  for (const target of messages) {
    if (target.recalledAt || !target.messageId || !Array.isArray(target.annotations)) continue;
    for (const raw of target.annotations) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      if (raw.namespace !== CHANNEL_DOCUMENT_COMMENT_NAMESPACE) continue;
      const annotationId = typeof raw.id === "string" ? raw.id.trim() : "";
      if (!annotationId || threadById.has(annotationId)) continue;
      const payload = parseChannelDocumentCommentPayload(raw.payload);
      if (!payload || payload.status === "resolved") continue;
      const slicedQuote = payload.charEnd > payload.charStart
        ? target.body.slice(Math.min(payload.charStart, target.body.length), Math.min(payload.charEnd, target.body.length)).trim()
        : "";
      const quote = payload.quote || slicedQuote || "（原文已修改）";
      if (!payload.body.trim() && !payload.quote && !slicedQuote) continue;
      const annotationRange = payload.charEnd > payload.charStart
        ? { start: payload.charStart, end: payload.charEnd }
        : undefined;
      const thread: InlineCommentThread<T> = {
        id: annotationId,
        targetMessageId: target.messageId,
        quote,
        charStart: payload.charStart,
        charEnd: payload.charEnd,
        ...(payload.endChunkId && payload.endCharOffset !== undefined
          ? { endBlockId: payload.endChunkId, endCharOffset: payload.endCharOffset }
          : {}),
        source: "annotation",
        ...(payload.sourceSpans ? { sourceSpans: payload.sourceSpans } : {}),
        ...(typeof raw.version === "number" ? { annotationVersion: raw.version } : {}),
        parsed: {
          targetMessageId: target.messageId,
          quote,
          ...(annotationRange ? { range: annotationRange } : {}),
          status: payload.status,
          content: payload.body,
        },
        root: {
          messageId: annotationId,
          body: payload.body,
          author: payload.authorLabel,
          face: payload.authorKind === "agent"
            ? { kind: "agent", name: payload.authorLabel, harness: payload.authorLabel.split(":")[0]?.toLowerCase() }
            : { kind: "user", id: payload.authorLabel, name: payload.authorLabel },
          sentAt: payload.createdAt,
        } as unknown as T,
        replies: payload.replies.map((reply) => ({
          messageId: reply.id,
          body: reply.body,
          author: reply.authorLabel,
          face: reply.authorKind === "agent"
            ? { kind: "agent", name: reply.authorLabel, harness: reply.authorLabel.split(":")[0]?.toLowerCase() }
            : { kind: "user", id: reply.authorLabel, name: reply.authorLabel },
          sentAt: reply.createdAt,
        }) as unknown as T),
      };
      threadById.set(annotationId, thread);
      pushTargetThread(target.messageId, thread);
    }
  }

  for (const [commentId, { message, parsed }] of parsedByCommentId.entries()) {
    const replies = [...(repliesByCommentId.get(commentId) ?? [])].sort(compareCommentReplyOrder);
    const targetPresent = Boolean(byId.get(parsed.targetMessageId));
    const decision = commentTimelineHostingDecision({
      isRecalled: Boolean(message.recalledAt),
      hasStableId: Boolean(commentId),
      hasServerMessageId: Boolean(message.messageId),
      isCommentRoot: true,
      isResolved: parsed.status === "resolved",
      hasTargetAnchor: targetPresent,
      isHostedReply: false,
    });
    if (decision.filterFromMainTimeline && !decision.renderInInlineSlot) {
      markHosted(commentId, message, replies);
      continue;
    }

    const thread: InlineCommentThread<T> = {
      id: commentId,
      targetMessageId: parsed.targetMessageId,
      quote: parsed.quote,
      source: "message",
      parsed,
      root: message,
      replies,
    };
    threadById.set(commentId, thread);
    if (!decision.renderInInlineSlot) {
      // Root stays visible in the timeline when its target block is outside the
      // loaded window; host its replies inside the same unified comment card so
      // replies never duplicate as standalone rows below it.
      for (const reply of replies) addHostedItemKeys(reply);
      continue;
    }

    pushTargetThread(parsed.targetMessageId, thread);
    if (decision.filterFromMainTimeline) {
      markHosted(commentId, message, replies);
    }
  }

  return { threadsByTarget, threadById, hostedMessageIds };
}
