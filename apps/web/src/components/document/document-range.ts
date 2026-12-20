import {
  CHANNEL_DOCUMENT_SEPARATOR,
  type ChannelDocumentView,
  type DirectedDocumentRange,
  type DocumentTransactionRequest,
  type DocumentTransactionSpan,
} from "@xmatrix/protocol";

export interface FlowFragment {
  readonly kind: "flow";
  readonly blockId: string;
  readonly body: string;
  readonly from: number;
  readonly to: number;
}

export interface PageFragment {
  readonly kind: "page";
  readonly pageId: string;
  readonly spaceId: string;
  readonly placementId: string;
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
      : other.kind === "page" && other.spaceId === part.spaceId && other.pageId === part.pageId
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

/** Match each complete selected source against the same server read. Never
 * search by quote or re-interpret a stale offset in a different window. */
export function documentRequest(
  view: ChannelDocumentView,
  selection: DocumentSelection,
  insertText: string,
  opId: string,
): DocumentTransactionRequest | null {
  const { blocks, windowToken, channelId, text } = view;
  if (!blocks || !windowToken || windowToken.totalChars !== text.length
    || windowToken.contentRevision !== view.contentRevision) return null;
  const spans: DocumentTransactionSpan[] = [];
  const { fragments } = selection;
  let previousBlock = -1;
  for (const part of fragments) {
    if (part.from < 0 || part.to < part.from || part.to > part.body.length) return null;
    const expectedText = part.body.slice(part.from, part.to);
    if (part.kind === "page") {
      if (expectedText) spans.push({
        source: { kind: "page", spaceId: part.spaceId, pageId: part.pageId },
        expectedRevision: part.revision, placementId: part.placementId,
        from: part.sourceStart + part.from, to: part.sourceStart + part.to, expectedText,
      });
      previousBlock = -1;
      continue;
    }
    const index = blocks.findIndex(block => block.blockId === part.blockId);
    const block = blocks[index];
    if (!block?.editable || block.hasAttachments || text.slice(block.start, block.end) !== part.body) return null;
    if (block.transclusions?.some(ref => ref.tokenStart < part.to && ref.tokenEnd > part.from)) return null;
    const from = block.start + part.from;
    const to = block.start + part.to;
    const previous = spans.at(-1);
    // Only consume an actual separator. An omitted chip, read-only card or
    // missing piece of history must never be folded into a write.
    if (previousBlock >= 0 && previous?.source.kind === "flow") {
      if (index !== previousBlock + 1) return null;
      if (text.slice(previous.to, from) === CHANNEL_DOCUMENT_SEPARATOR) {
        spans[spans.length - 1] = {
          ...previous, to, expectedText: text.slice(previous.from, to),
          endBlockId: part.blockId, endCharOffset: part.to,
        };
        previousBlock = index;
        continue;
      }
    }
    spans.push({
      source: { kind: "flow", channelId }, expectedRevision: windowToken.contentRevision,
      windowToken, from, to, expectedText,
      startBlockId: part.blockId, startCharOffset: part.from, endBlockId: part.blockId, endCharOffset: part.to,
    });
    previousBlock = index;
  }
  return spans.length && spans.some(span => span.expectedText) ? { opId, spans, insertText } : null;
}
