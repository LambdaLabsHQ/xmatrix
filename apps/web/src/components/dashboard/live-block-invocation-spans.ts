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
  matchMessageLaunches,
  segmentMessageInteraction,
  type InteractionSegment,
} from "./mention-invocation-state";
import type { MentionReadTarget } from "./mention-read-state";

/**
 * Presentation contracts that carry live invocation/command status and therefore
 * portal Read mode's exact `InteractionSegmentView` into `LiveBlockEditor` once
 * landed. Plain `@member` mentions (`mention.v1`) remain editable inline spans.
 */
export const LIVE_BLOCK_INVOCATION_REFS = new Set<NonNullable<InteractionSegment<MentionReadTarget>["presentationRef"]>>([
  "launch.v1",
  "handoff.v1",
  "reborn.v1",
  "stop.v1",
  "turn-interrupt.v1",
  "runtime-control.v1",
  "norn-instance.v1",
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
 * Segments operational invocation spans in Markdown text using the exact same
 * `segmentMessageInteraction` + `matchMessageLaunches` pipeline as Read mode
 * (`MentionRichText`). Shared by ProseMirror decoration placement and React
 * portal rendering so widget keys and segments always match 1-to-1.
 */
export function collectLiveBlockInvocationSegments(
  text: string,
  scope: MentionReadMessageScope | null,
): Array<{
  readonly key: string;
  readonly start: number;
  readonly end: number;
  readonly segment: InteractionSegment<MentionReadTarget>;
}> {
  if (!text || !/[@＠]/u.test(text) || !scope) return [];
  const nonOperationalRanges = scope.sourceBody === text && scope.nonOperationalRanges
    ? scope.nonOperationalRanges
    : nonOperationalMentionRanges(text);
  const allowed = (start: number) =>
    isMentionAddressStart(text, start) && isOperationalMentionStart(start, nonOperationalRanges);
  const launches = scope.launches ?? [];
  const rejections = scope.rejections ?? [];
  const launchMatches = launches.length > 0 || rejections.length > 0
    ? matchMessageLaunches(text, launches, rejections, allowed)
    : undefined;
  const records = buildMessageInteractionRecords<MentionReadTarget>(
    { ...scope, sourceBody: text, nonOperationalRanges },
    launchMatches ? { launchMatches, sourceOffset: (start) => start } : {},
  );
  const segments = segmentMessageInteraction<MentionReadTarget>(text, records, allowed);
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
    if (segment.presentationRef === null || !LIVE_BLOCK_INVOCATION_REFS.has(segment.presentationRef)) {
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
  readonly editingCommands: ReadonlyArray<{ readonly start: number; readonly end: number }>;
  readonly selection: { readonly from: number; readonly to: number };
  readonly editable: boolean;
}): LiveBlockInvocationSpan[] {
  const { doc, text, posOf, scope, editingCommands, selection, editable } = input;
  const candidates = collectLiveBlockInvocationSegments(text, scope);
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
