import { trimTrailingNewlines } from "@xmatrix/core-mbt";
import {
  isMentionAddressStart,
  isOperationalMentionStart,
  nonOperationalMentionRanges,
} from "@xmatrix/protocol";
import type { Node as DocNode } from "prosemirror-model";
import { Decoration } from "prosemirror-view";
import {
  buildMessageInteractionRecords,
  type MentionReadMessageScope,
} from "./mention-invocation-scope";
import {
  segmentMessageInteraction,
  type InteractionSegment,
} from "./mention-invocation-state";
import {
  splitMentionSegments,
  withInvocationMentionTargets,
  withWrittenInvocationTargets,
  type MentionReadIndex,
  type MentionReadTarget,
} from "./mention-read-state";

/**
 * Presentation contracts that carry live invocation/command status and therefore
 * portal Read mode's exact `InteractionSegmentView` into `LiveBlockEditor` once
 * landed. Plain mentions get a receipt only once the message has a sequence.
 */
export const LIVE_BLOCK_INVOCATION_REFS = new Set<NonNullable<InteractionSegment<MentionReadTarget>["presentationRef"]>>([
  "launch.v1",
  "handoff.v1",
  "reborn.v1",
  "stop.v1",
  "turn-interrupt.v1",
  "runtime-control.v1",
  "norn-instance.v1",
  "interrupt.v1",
]);

export interface LiveBlockInvocationSpan {
  /** Stable widget identity across live status ticks (`Starting -> Dispatching -> Spawning -> Connecting -> Started`). */
  readonly key: string;
  readonly start: number;
  readonly end: number;
  readonly from: number;
  readonly to: number;
  readonly segment: InteractionSegment<MentionReadTarget>;
}

export interface LiveBlockInvocationPortalTarget {
  mount(element: HTMLElement, spanKey: string): void;
  unmount(element: HTMLElement): void;
}

/**
 * Whether the editor selection has entered a landed invocation span to edit or
 * select its raw Markdown text.
 *
 * A collapsed caret sitting on either boundary (`from` or `to`, notably right
 * at `to` immediately after pressing Enter to land `@agent`) does NOT enter
 * the span so live startup/connection status stays visible immediately.
 * `stepIntoInvocationSpan` steps 1 character inside on `ArrowLeft` from `to`
 * or `ArrowRight` from `from` so keyboard editing reveals the raw text cleanly
 * instead of Chromium jumping past the `contenteditable="false"` chip.
 */
export function selectionEntersInvocationSpan(
  selection: { readonly from: number; readonly to: number },
  from: number,
  to: number,
): boolean {
  if (selection.from !== selection.to) {
    return selection.from < to && selection.to > from;
  }
  return selection.from > from && selection.from < to;
}

/**
 * Steps a collapsed caret 1 character inside an adjacent landed invocation span
 * when pressing `ArrowLeft` from `span.to` or `ArrowRight` from `span.from`,
 * preventing the browser from skipping over the `contenteditable="false"` chip.
 */
export function stepIntoInvocationSpan(
  spans: ReadonlyArray<{ readonly from: number; readonly to: number }>,
  caretPos: number,
  direction: "left" | "right",
): number | null {
  for (const span of spans) {
    if (span.to - span.from <= 1) continue;
    if (direction === "left" && span.to === caretPos) return span.to - 1;
    if (direction === "right" && span.from === caretPos) return span.from + 1;
  }
  return null;
}

/**
 * Finds the landed invocation span immediately adjacent to a collapsed caret
 * for two-step atomic deletion (`Backspace` from `span.to`, `Delete` from `span.from`).
 */
export function adjacentInvocationSpanForDelete<T extends { readonly from: number; readonly to: number }>(
  spans: readonly T[],
  caretPos: number,
  direction: "backward" | "forward",
): T | null {
  for (const span of spans) {
    if (span.to <= span.from) continue;
    if (direction === "backward" && span.to === caretPos) return span;
    if (direction === "forward" && span.from === caretPos) return span;
  }
  return null;
}

/**
 * Computes the cleanest ProseMirror deletion range for atomically removing a
 * landed declaration span `[from, to]`:
 * - If the span is the sole non-whitespace content of its paragraph and sibling
 *   blocks exist, removes the entire paragraph node so no empty blank line remains.
 * - Otherwise trims at most one redundant adjacent space so surrounding prose stays tidy.
 */
export function computeInvocationSpanRemovalRange(
  doc: DocNode,
  from: number,
  to: number,
): { readonly from: number; readonly to: number } {
  const clampedFrom = Math.max(0, Math.min(from, doc.content.size));
  const clampedTo = Math.max(clampedFrom, Math.min(to, doc.content.size));
  const $from = doc.resolve(clampedFrom);
  const $to = doc.resolve(clampedTo);
  if ($from.sameParent($to) && $from.depth >= 1) {
    const parentStart = $from.start($from.depth);
    const parentEnd = $from.end($from.depth);
    const before = doc.textBetween(parentStart, clampedFrom, "\n", "\n");
    const after = doc.textBetween(clampedTo, parentEnd, "\n", "\n");
    if (before.trim().length === 0 && after.trim().length === 0) {
      const nodeBefore = $from.before($from.depth);
      const nodeAfter = $from.after($from.depth);
      const grandParent = $from.node($from.depth - 1);
      if (grandParent && grandParent.childCount > 1 && $from.parent.type.name === "paragraph") {
        return { from: nodeBefore, to: nodeAfter };
      }
      return { from: parentStart, to: parentEnd };
    }
    let removeFrom = clampedFrom;
    let removeTo = clampedTo;
    const charBefore = clampedFrom > parentStart ? doc.textBetween(clampedFrom - 1, clampedFrom) : "";
    const charAfter = clampedTo < parentEnd ? doc.textBetween(clampedTo, clampedTo + 1) : "";
    if (charAfter === " " && (charBefore === "" || charBefore === " ")) {
      removeTo = clampedTo + 1;
    } else if (charBefore === " " && (charAfter === "" || /^[,.;:!?。，；：！？)]$/u.test(charAfter))) {
      removeFrom = clampedFrom - 1;
    }
    return { from: removeFrom, to: removeTo };
  }
  return { from: clampedFrom, to: clampedTo };
}

/**
 * Removes a landed declaration span cleanly from a Markdown message body (used
 * by Read-mode hover `×` deletion with confirmation):
 * - If the declaration is the only non-whitespace content on its line, removes
 *   the line cleanly (collapsing redundant surrounding blank lines).
 * - Otherwise trims at most one redundant adjacent space.
 */
export function removeDeclarationFromMarkdown(body: string, declarationText: string): string {
  const needle = declarationText.trim();
  if (!needle) return body;
  const idx = body.indexOf(needle);
  if (idx < 0) return body;
  const start = idx;
  const end = idx + needle.length;
  const lineStart = body.lastIndexOf("\n", start - 1) + 1;
  const nextNewline = body.indexOf("\n", end);
  const lineEnd = nextNewline < 0 ? body.length : nextNewline;
  const beforeOnLine = body.slice(lineStart, start);
  const afterOnLine = body.slice(end, lineEnd);
  if (beforeOnLine.trim().length === 0 && afterOnLine.trim().length === 0) {
    const before = body.slice(0, lineStart);
    const after = nextNewline < 0 ? "" : body.slice(nextNewline + 1);
    if (!before) return after.replace(/^\n+/u, "");
    if (!after) return trimTrailingNewlines(before);
    return `${before}${after}`;
  }
  let removeFrom = start;
  let removeTo = end;
  const charBefore = start > lineStart ? body[start - 1] : "";
  const charAfter = end < lineEnd ? body[end] : "";
  if (charAfter === " " && (charBefore === "" || charBefore === " ")) {
    removeTo = end + 1;
  } else if (charBefore === " " && (charAfter === "" || /^[,.;:!?。，；：！？)]$/u.test(charAfter))) {
    removeFrom = start - 1;
  }
  return `${body.slice(0, removeFrom)}${body.slice(removeTo)}`;
}

/**
 * Summarizes the live side effect of removing a landed invocation segment so
 * inline confirmation prompts accurately say whether an active instance stops.
 */
export function invocationSpanTargetSummary(
  segment: InteractionSegment<MentionReadTarget>,
): { readonly stopsInstance: boolean; readonly targetLabel: string } {
  const fallbackToken = segment.text.trim().split(/\s+/u)[0] || segment.text.trim() || "@agent";
  if (segment.presentationRef === "launch.v1") {
    if (segment.launch) {
      const name = segment.launch.targetName || fallbackToken.replace(/^[@＠]/u, "");
      const targetLabel = segment.boundOrdinal !== undefined ? `@${name}:${segment.boundOrdinal}` : `@${name}`;
      const runStatus = segment.launch.activity?.runStatus;
      const stoppedOrFailed =
        segment.launch.state === "failed"
        || runStatus === "stopped"
        || runStatus === "exited"
        || runStatus === "failed";
      const stopsInstance = segment.boundOrdinal !== undefined || !stoppedOrFailed;
      return { stopsInstance, targetLabel };
    }
    if (segment.rejection) {
      return { stopsInstance: false, targetLabel: fallbackToken };
    }
    return { stopsInstance: true, targetLabel: fallbackToken };
  }
  if (segment.presentationRef === "reborn.v1" || segment.presentationRef === "handoff.v1") {
    if ("record" in segment && segment.record) {
      const label = `@${segment.record.targetName || segment.record.sourceName}`;
      return { stopsInstance: true, targetLabel: label };
    }
    return { stopsInstance: false, targetLabel: fallbackToken };
  }
  return { stopsInstance: false, targetLabel: fallbackToken };
}

type MentionInteraction = InteractionSegment<MentionReadTarget>;

export function indexMentionInteractions(segments: readonly MentionInteraction[]): ReadonlyMap<number, MentionInteraction> {
  const interactions = new Map<number, MentionInteraction>();
  let offset = 0;
  for (const segment of segments) {
    if (segment.presentationRef !== null) interactions.set(offset, segment);
    offset += segment.text.length;
  }
  return interactions;
}

/** Only complete expressions at literal source positions can own a chip.
 * Both the editor and the renderer decode character references in Markdown. */
export function projectMentionInteractions(
  text: string,
  positions?: ReadonlyMap<number, number>,
  interactions?: ReadonlyMap<number, MentionInteraction>,
): MentionInteraction[] {
  const parts: MentionInteraction[] = [];
  let cursor = 0;
  for (const [start, absolute] of positions ?? []) {
    const segment = interactions?.get(absolute);
    if (!segment || start < cursor || !text.startsWith(segment.text, start)) continue;
    if (start > cursor) parts.push({ presentationRef: null, text: text.slice(cursor, start) });
    parts.push(segment);
    cursor = start + segment.text.length;
  }
  if (cursor < text.length) parts.push({ presentationRef: null, text: text.slice(cursor) });
  return parts;
}

/** Resolve the original Markdown once, before a renderer splits its text
 * into leaves or decodes character references. Read and Edit use the same
 * spans, including which occurrence owns each receipt. */
export function segmentMentionBody(
  text: string,
  scope: MentionReadMessageScope | null,
  mentionIndex?: MentionReadIndex | null,
): InteractionSegment<MentionReadTarget>[] {
  if (!/[@＠]/u.test(text)) return [{ presentationRef: null, text }];
  const original = scope?.sourceBody === text ? scope.literalMentionSource : undefined;
  const source = original?.body ?? text;
  const nonOperationalRanges = scope?.sourceBody === source && scope.nonOperationalRanges
    ? scope.nonOperationalRanges
    : nonOperationalMentionRanges(source);
  const allowed = (start: number) =>
    isMentionAddressStart(source, start) && isOperationalMentionStart(start, nonOperationalRanges);
  const launches = scope?.launches ?? [];
  const resolveMentionIndex = mentionIndex || launches.length > 0
    ? (run: string) =>
        withWrittenInvocationTargets(
          withInvocationMentionTargets(mentionIndex ?? { tokens: [], byToken: new Map() }, launches),
          run,
        )
    : null;
  const records = buildMessageInteractionRecords<MentionReadTarget>(
    { ...scope, sourceBody: source, nonOperationalRanges },
    resolveMentionIndex
      ? { mentions: (run) => splitMentionSegments(run, resolveMentionIndex(run)) }
      : undefined,
  );
  const segments = segmentMessageInteraction<MentionReadTarget>(source, records, allowed);
  return original ? projectMentionInteractions(text, original.offsets, indexMentionInteractions(segments)) : segments;
}

/**
 * Segments operational invocation spans in Markdown text using the exact same
 * `segmentMessageInteraction` + `matchMessageLaunches` pipeline as Read mode
 * (`MentionRichText`). Shared by ProseMirror decoration placement and React
 * portal rendering so widget keys and segments always match 1-to-1.
 */
export function collectLiveBlockInvocationSegments(
  text: string,
  scope: MentionReadMessageScope | null,
  mentionIndex?: MentionReadIndex | null,
): Array<{
  readonly key: string;
  readonly start: number;
  readonly end: number;
  readonly segment: InteractionSegment<MentionReadTarget>;
}> {
  if (!text || !/[@＠]/u.test(text) || !scope) return [];
  const segments = segmentMentionBody(text, scope, mentionIndex);
  const results: Array<{
    readonly key: string;
    readonly start: number;
    readonly end: number;
    readonly segment: InteractionSegment<MentionReadTarget>;
  }> = [];
  let offset = 0;
  for (const segment of segments) {
    const start = offset;
    const end = start + segment.text.length;
    offset = end;
    const isLandedMention = segment.presentationRef === "mention.v1" && (scope.sequence ?? 0) > 0;
    if (
      segment.presentationRef === null
      || (!LIVE_BLOCK_INVOCATION_REFS.has(segment.presentationRef) && !isLandedMention)
    ) {
      continue;
    }
    results.push({
      key: `${start}:${end}:${segment.presentationRef}:${segment.text}`,
      start,
      end,
      segment,
    });
  }
  return results;
}

/**
 * Computes the landed invocation spans inside a `LiveBlockEditor` document
 * using the exact same `segmentMessageInteraction` + `matchMessageLaunches`
 * pipeline as Read mode (`MentionRichText`).
 *
 * Unlanded commands (`editingCommands`) stay in their editable dashed `.app-command-editing`
 * state until committed (Enter). Landed commands render via the shared
 * `InteractionSegmentView` portal unless the user's selection enters them.
 */
export function computeLiveBlockInvocationSpans(input: {
  readonly doc: DocNode;
  readonly text: string;
  readonly posOf: (offset: number) => number;
  readonly scope: MentionReadMessageScope | null;
  readonly mentionIndex?: MentionReadIndex | null;
  readonly editingCommands: ReadonlyArray<{ readonly start: number; readonly end: number }>;
  readonly selection: { readonly from: number; readonly to: number };
  readonly editable: boolean;
}): LiveBlockInvocationSpan[] {
  const { doc, text, posOf, scope, mentionIndex, editingCommands, selection, editable } = input;
  const candidates = collectLiveBlockInvocationSegments(text, scope, mentionIndex);
  if (candidates.length === 0) return [];

  const spans: LiveBlockInvocationSpan[] = [];
  for (const candidate of candidates) {
    const { key, start, end, segment } = candidate;
    if (editingCommands.some((cmd) => cmd.start < end && start < cmd.end)) {
      continue;
    }
    const from = posOf(start);
    const to = posOf(end);
    if (to <= from || from < 0 || to > doc.content.size) continue;
    const $from = doc.resolve(from);
    const $to = doc.resolve(to);
    if (!$from.sameParent($to)) continue;
    const rawSlice = doc.textBetween(from, to, "\n", "\n").replace(/\u00A0/gu, " ");
    if (rawSlice !== segment.text) continue;
    if (editable && selectionEntersInvocationSpan(selection, from, to)) continue;
    spans.push({ key, start, end, from, to, segment });
  }
  return spans;
}

/**
 * Stable signature for the set of active widget slots. Changes only when spans
 * appear, disappear, or move — never when a launch transitions through
 * `Starting -> Dispatching -> Spawning -> Connecting -> Started` — so React
 * portals update live status in place without churning ProseMirror DOM or
 * closing an open invocation popover.
 */
export function liveBlockInvocationSpanSignature(
  spans: ReadonlyArray<{ readonly key: string; readonly from?: number; readonly to?: number }>,
): string {
  return spans.map((span) => (
    span.from !== undefined && span.to !== undefined
      ? `${span.from}:${span.to}:${span.key}`
      : span.key
  )).join("|");
}

/**
 * Builds ProseMirror decorations for landed invocation spans: hides the raw
 * Markdown span with `.page-reference-source` (already styled for
 * `.app-live-block-editor` in `page-document.css`) and portals the shared
 * `InteractionSegmentView` right at `span.to` (`side: -1`) so a caret resting
 * at `span.to` sits cleanly after the visible chip.
 */
export function buildLiveBlockInvocationDecorations(
  spans: readonly LiveBlockInvocationSpan[],
  portals: LiveBlockInvocationPortalTarget,
): Decoration[] {
  if (spans.length === 0) return [];
  const decorations: Decoration[] = [];
  for (const span of spans) {
    decorations.push(Decoration.inline(span.from, span.to, { class: "page-reference-source" }));
    decorations.push(
      Decoration.widget(
        span.to,
        () => {
          const element = document.createElement("span");
          element.className = "live-block-invocation-widget inline";
          element.contentEditable = "false";
          element.dataset.liveInvocationWidget = "true";
          // Opening/clicking the invocation popover leaves the editor's selection
          // outside the raw mention span so ProseMirror does not collapse the chip.
          element.addEventListener("mousedown", (event) => event.preventDefault());
          portals.mount(element, span.key);
          return element;
        },
        {
          side: -1,
          ignoreSelection: true,
          stopEvent: () => true,
          marks: [],
          key: `live-inv:${span.key}`,
          destroy: (node) => {
            if (node instanceof HTMLElement) portals.unmount(node);
          },
        },
      ),
    );
  }
  return decorations;
}
