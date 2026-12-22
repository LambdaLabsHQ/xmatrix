import {
  CHANNEL_DOCUMENT_SEPARATOR,
  type ChannelDocumentView,
  type ChannelDocumentCommentCreateRequest,
  type CrossSourceCommentSpan,
  type DirectedDocumentRange,
  type DocumentEndpoint,
  type DocumentTransactionRequest,
  type DocumentTransactionSpan,
} from "@xmatrix/protocol";

export interface FlowFragment {
  readonly kind: "flow";
  readonly removeAttachmentIds?: readonly string[];
  readonly blockId: string;
  readonly body: string;
  readonly from: number;
  readonly to: number;
}

export interface PageFragment {
  readonly kind: "page";
  readonly readOnly?: boolean;
  readonly pageId: string;
  readonly spaceId: string;
  readonly placementId: string;
  readonly section?: string;
  readonly occurrence?: number;
  readonly hostBlockId: string;
  readonly hostBody: string;
  readonly revision: number;
  readonly sourceStart: number;
  readonly body: string;
  readonly from: number;
  readonly to: number;
}

export type DocumentFragmentRange = FlowFragment | PageFragment;
export interface DocumentSelection {
  readonly fragments: readonly DocumentFragmentRange[];
  readonly backwards: boolean;
}

/** Join adjacent paragraphs by editing their separator. Unselected prose stays
 * in its source and is never re-sent as replacement text. */
export function paragraphJoin(
  first: { blockId: string; body: string },
  last: { blockId: string; body: string },
): { selection: DocumentSelection; insertText: string } {
  const rightEmpty = !last.body.trim();
  const leftEnd = rightEmpty ? first.body.length : first.body.trimEnd().length;
  const rightStart = rightEmpty ? last.body.length : 0;
  return {
    selection: {
      fragments: [
        { kind: "flow", ...first, from: leftEnd, to: first.body.length },
        { kind: "flow", ...last, from: 0, to: rightStart },
      ],
      backwards: false,
    },
    insertText: leftEnd && !rightEmpty ? "\n" : "",
  };
}

export function sameDocumentSelection(a: DocumentSelection, b: DocumentSelection) {
  return a.backwards === b.backwards && a.fragments.length === b.fragments.length && a.fragments.every((part, i) => {
    const other = b.fragments[i]!;
    if (part.from !== other.from || part.to !== other.to || part.body !== other.body) return false;
    return part.kind === "flow"
      ? other.kind === "flow" && other.blockId === part.blockId
        && JSON.stringify(part.removeAttachmentIds) === JSON.stringify(other.removeAttachmentIds)
      : other.kind === "page" && other.spaceId === part.spaceId && other.pageId === part.pageId
        && other.section === part.section && other.occurrence === part.occurrence
        && other.hostBlockId === part.hostBlockId && other.hostBody === part.hostBody
        && other.revision === part.revision && other.placementId === part.placementId && other.sourceStart === part.sourceStart;
  });
}

export function selectedText({ fragments }: DocumentSelection): string {
  return fragments.map(part => part.body.slice(part.from, part.to)).join(CHANNEL_DOCUMENT_SEPARATOR);
}

export function directedRange(selection: DocumentSelection): DirectedDocumentRange | null {
  const { fragments, backwards } = selection;
  const first = fragments[0];
  const last = fragments.at(-1);
  if (!first || !last || first.kind !== "flow" || last.kind !== "flow" || fragments.some(f => f.kind !== "flow")) return null;
  const start = { blockId: first.blockId, charOffset: first.from };
  const end = { blockId: last.blockId, charOffset: last.to };
  const quote = selectedText(selection);
  return { anchor: backwards ? end : start, focus: backwards ? start : end, quote };
}

function windowMatches(view: ChannelDocumentView) {
  const { blocks, windowToken, text } = view;
  return !!blocks?.length && !!windowToken && windowToken.totalChars === text.length && view.totalChars === text.length
    && windowToken.firstBlockId === blocks[0]?.blockId && windowToken.lastBlockId === blocks.at(-1)?.blockId
    && windowToken.contentRevision === view.contentRevision;
}

/** Check both ends again after the author has finished writing a comment. */
export function pinDocumentRange(view: ChannelDocumentView, range: DirectedDocumentRange): DirectedDocumentRange | null {
  if (!windowMatches(view) || !range.quote) return null;
  const position = ({ blockId, charOffset }: DocumentEndpoint) => {
    const block = view.blocks?.find(item => item.blockId === blockId);
    if (!block || charOffset === undefined || !Number.isSafeInteger(charOffset)
      || charOffset < 0 || charOffset > block.end - block.start) return null;
    return block.start + charOffset;
  };
  const anchor = position(range.anchor);
  const focus = position(range.focus);
  if (anchor === null || focus === null || view.text.slice(Math.min(anchor, focus), Math.max(anchor, focus)) !== range.quote) return null;
  return { ...range, windowToken: view.windowToken };
}

/** Match each complete selected source against the same server read. Never
 * search by quote or re-interpret a stale offset in a different window. */
function matchSpans(
  view: ChannelDocumentView,
  selection: DocumentSelection,
  editing: boolean,
): DocumentTransactionSpan[] | null {
  const { blocks, windowToken, channelId, text } = view;
  if (!blocks || !windowToken || !windowMatches(view)) return null;
  const spans: DocumentTransactionSpan[] = [];
  const { fragments } = selection;
  const positions = new Map(blocks.map((block, index) => [block.blockId, index]));
  if (positions.size !== blocks.length) return null;
  let previousBlock = -1;
  for (const part of fragments) {
    if (!Number.isSafeInteger(part.from) || !Number.isSafeInteger(part.to)
      || part.from < 0 || part.to < part.from || part.to > part.body.length) return null;
    const hostId = part.kind === "page" ? part.hostBlockId : part.blockId;
    const index = positions.get(hostId);
    if (index === undefined || (previousBlock >= 0 && index !== previousBlock && index !== previousBlock + 1)) return null;
    const block = blocks[index]!;
    const hostBody = part.kind === "page" ? part.hostBody : part.body;
    if (block.start < 0 || block.end > text.length || block.end - block.start !== hostBody.length
      || text.slice(block.start, block.end) !== hostBody) return null;
    const expectedText = part.body.slice(part.from, part.to);
    if (part.kind === "page") {
      // Pin the placement too. A Page can remain unchanged while its
      // reference was removed or replaced in the containing document.
      const placement = block.transclusions?.filter(ref =>
        ref.pageId === part.pageId && ref.sectionSlug === part.section)[part.occurrence ?? 0];
      if (!placement || (editing && part.readOnly) || !Number.isSafeInteger(part.sourceStart) || part.sourceStart < 0) return null;
      if (expectedText) spans.push({
        source: { kind: "page", spaceId: part.spaceId, pageId: part.pageId },
        expectedRevision: part.revision, placementId: part.placementId,
        placement: { windowToken, blockId: hostId, tokenStart: placement.tokenStart },
        from: part.sourceStart + part.from, to: part.sourceStart + part.to, expectedText,
      });
      previousBlock = index;
      continue;
    }
    const files = block.attachments;
    const removed = part.removeAttachmentIds ?? [];
    if (editing && (!block.editable || (block.hasAttachments && !files?.length)
      || removed.some(id => !files?.some(file => file.id === id)))) return null;
    if (block.transclusions?.some(ref => ref.tokenStart < part.to && ref.tokenEnd > part.from)) return null;
    const from = block.start + part.from;
    const to = block.start + part.to;
    const previous = spans.at(-1);
    // Only consume an actual separator. An omitted chip, read-only card or
    // missing piece of history must never be folded into a write.
    if (previousBlock >= 0 && previous?.source.kind === "flow" && index !== previousBlock) {
      if (index !== previousBlock + 1) return null;
      if (text.slice(previous.to, from) === CHANNEL_DOCUMENT_SEPARATOR) {
        spans[spans.length - 1] = {
          ...previous, to, expectedText: text.slice(previous.from, to),
          ...(removed.length ? { removeAttachmentIds: [...previous.removeAttachmentIds ?? [], ...removed] } : {}),
          endBlockId: part.blockId, endCharOffset: part.to,
        };
        previousBlock = index;
        continue;
      }
    }
    spans.push({
      source: { kind: "flow", channelId }, expectedRevision: windowToken.contentRevision,
      windowToken, from, to, expectedText,
      ...(removed.length ? { removeAttachmentIds: removed } : {}),
      startBlockId: part.blockId, startCharOffset: part.from, endBlockId: part.blockId, endCharOffset: part.to,
    });
    previousBlock = index;
  }
  return spans.length && spans.some(span => span.expectedText || span.removeAttachmentIds?.length) ? spans : null;
}

export function documentRequest(
  view: ChannelDocumentView, selection: DocumentSelection, insertText: string, opId: string,
): DocumentTransactionRequest | null {
  const spans = matchSpans(view, selection, true);
  return spans ? { opId, spans, insertText } : null;
}

/** For a transclusion the host only places the composer. Its offsets must
 * never be sent in place of the selected source's revision and coordinates. */
export function commentAnchor(selection: DocumentSelection): DirectedDocumentRange | null {
  if (!selection.fragments.some(part => part.kind === "page")) return directedRange(selection);
  const first = selection.fragments[0]!;
  const last = selection.fragments.at(-1)!;
  const start = first.kind === "flow" ? { blockId: first.blockId, charOffset: first.from } : { blockId: first.hostBlockId };
  const end = last.kind === "flow" ? { blockId: last.blockId, charOffset: last.to } : { blockId: last.hostBlockId };
  return { anchor: selection.backwards ? end : start, focus: selection.backwards ? start : end, quote: selectedText(selection) };
}

export function pinSourceComment(
  view: ChannelDocumentView, selection: DocumentSelection, body: string,
): ChannelDocumentCommentCreateRequest | null {
  const spans = matchSpans(view, selection, false);
  if (spans?.some(span => span.source.kind === "page")) {
    const sourceSpans = spans.filter(span => span.expectedText).map(span => ({
      source: span.source, expectedRevision: span.expectedRevision, quote: span.expectedText,
      startCharOffset: span.startCharOffset ?? span.from, endCharOffset: span.endCharOffset ?? span.to,
      ...(span.placement
        ? { placement: { blockId: span.placement.blockId, tokenStart: span.placement.tokenStart } }
        : { startBlockId: span.startBlockId, endBlockId: span.endBlockId }),
    }));
    return { body, windowToken: view.windowToken, sourceSpans };
  }
  if (!selection.fragments.some(part => part.kind === "page")) return null;
  const sourceSpans = selection.fragments.flatMap<CrossSourceCommentSpan>((part) => {
    const quote = part.body.slice(part.from, part.to);
    if (!quote) return [];
    if (part.kind === "page") {
      const block = view.blocks?.find(item => item.blockId === part.hostBlockId);
      const placement = block?.transclusions?.filter(ref =>
        ref.pageId === part.pageId && ref.sectionSlug === part.section)[part.occurrence ?? 0]
        ?? block?.transclusions?.find(ref => ref.pageId === part.pageId);
      return [{
        source: { kind: "page" as const, spaceId: part.spaceId, pageId: part.pageId },
        expectedRevision: part.revision, quote,
        startCharOffset: part.sourceStart + part.from, endCharOffset: part.sourceStart + part.to,
        placement: { blockId: part.hostBlockId, tokenStart: placement?.tokenStart ?? 0 },
        ...(!placement ? { passage: { kind: "detached" as const } } : {}),
      }];
    }
    return [{
      source: { kind: "flow" as const, channelId: view.channelId },
      expectedRevision: view.contentRevision ?? 0, quote,
      startBlockId: part.blockId, startCharOffset: part.from,
      endBlockId: part.blockId, endCharOffset: part.to,
    }];
  });
  return sourceSpans.some(span => span.source.kind === "page")
    ? { body, ...(view.windowToken ? { windowToken: view.windowToken } : {}), sourceSpans }
    : null;
}
