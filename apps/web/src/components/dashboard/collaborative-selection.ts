import {
  commentAstRunMapRange,
  commentBlockSlotDecision,
  commentInlineCodeRawSpan,
  readingSelectionPhase,
  selectionNormalizeSpan,
} from "@xmatrix/core-mbt";

/**
 * HAST collaborative selection, reading-focus span selection, and in-flow
 * comment slot injection for Channel prose blocks:
 * - Highlights ONLY when `selectionStart < selectionEnd`.
 * - Zero tag-skipping blacklists: inline `<code>`, fenced `<pre>`, and prose
 *   all stay visible to selection & comment anchoring.
 * - Uses Z3-proved `@xmatrix/core-mbt` primitives for AST run mapping, inline
 *   code backtick stripping, and exact leaf-block comment slot ownership.
 */

export const COLLABORATIVE_SELECTION_ALPHA = 0.22;
/** Softer translucent tint for transient Agent reading ("思考框选") highlights. */
export const READING_SELECTION_ALPHA = 0.15;
/** Subtle translucent tint for unreduced cross-author human co-edit insertions. */
export const COEDIT_TRACE_ALPHA = 0.12;
/** Crisp author-colored underline alpha for unreduced cross-author human co-edit insertions. */
export const COEDIT_TRACE_UNDERLINE_ALPHA = 0.65;
/** Custom HAST element tag injected after non-highlightable leaf blocks (e.g. `<pre>`). */
export const INLINE_COMMENT_SLOT_TAG = "xmatrix-comment-slot";
/** Custom inline HAST element tag injected directly at the end of a highlighted comment span. */
export const INLINE_COMMENT_PIN_TAG = "xmatrix-comment-pin";

/** Warm gold paper tint for text passages with an open inline comment. */
export const REDUCTION_ANCHOR_ALPHA = 0.13;
/** Slightly richer warm gold tint while the passage's comment popover is open. */
export const REDUCTION_ANCHOR_ACTIVE_ALPHA = 0.23;
/** Crisp warm gold underline alpha for open inline comment anchor passages. */
export const REDUCTION_ANCHOR_UNDERLINE_ALPHA = 0.64;
/** Google-Docs warm gold color for open inline comment highlights. */
export const REDUCTION_ANCHOR_COLOR = "#f2b632";
/** Total dwell window (ms) before a transient reading highlight fades out cleanly. */
export const READING_SELECTION_DURATION_MS = 6_000;
/** Smooth fade-out tail (ms) at the end of the reading dwell window. */
export const READING_SELECTION_FADE_MS = 650;

export interface CollaborativeSelectionRange {
  readonly start: number;
  readonly end: number;
  readonly color: string;
  readonly actorId?: string;
  readonly actorKind?: "agent" | "user";
  readonly label?: string;
  readonly kind?: "selection" | "reading" | "coedit" | "anchor";
  /** For `"anchor"` ranges: comment message ID (or `"__draft__"`) attached to this span. */
  readonly commentId?: string;
  /** For `"anchor"` ranges: whether this comment popover is currently open/focused. */
  readonly active?: boolean;
  /** True during the fade-out tail of a transient reading selection. */
  readonly fading?: boolean;
}

export interface NormalizedSelectionOffsets {
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

export interface SelectionHastPosition {
  readonly start?: { readonly offset?: number; readonly line?: number; readonly column?: number };
  readonly end?: { readonly offset?: number; readonly line?: number; readonly column?: number };
}

export interface SelectionHastNode {
  type?: string;
  tagName?: string;
  value?: string;
  position?: SelectionHastPosition;
  properties?: Record<string, unknown>;
  children?: SelectionHastNode[];
}

/**
 * Slices a HAST text node while preserving `position.start/end.offset` when the node maps
 * 1:1 to raw Markdown offsets, keeping downstream `@mention` chip verification intact.
 */
export function sliceHastTextNode<T extends SelectionHastNode>(
  node: T,
  text: string,
  from: number,
  to: number,
): T {
  const value = text.slice(from, to);
  const startOffset = node.position?.start?.offset;
  const endOffset = node.position?.end?.offset;
  if (typeof startOffset === "number" && typeof endOffset === "number" && endOffset - startOffset === text.length) {
    return {
      type: "text",
      value,
      position: {
        start: { ...node.position?.start, offset: startOffset + from },
        end: { ...node.position?.end, offset: startOffset + to },
      },
    } as T;
  }
  return { type: "text", value } as T;
}

/** Converts a collaborator's solid cursor color into a translucent selection fill. */
export function collaborativeSelectionBackground(color: string, alpha = COLLABORATIVE_SELECTION_ALPHA): string {
  const trimmed = color.trim();
  const hex = trimmed.startsWith("#") ? trimmed.slice(1) : "";
  if (hex.length === 3 && /^[0-9a-f]{3}$/iu.test(hex)) {
    const r = Number.parseInt(hex[0]! + hex[0]!, 16);
    const g = Number.parseInt(hex[1]! + hex[1]!, 16);
    const b = Number.parseInt(hex[2]! + hex[2]!, 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (hex.length === 6 && /^[0-9a-f]{6}$/iu.test(hex)) {
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const pct = Math.round(alpha * 100);
  return `color-mix(in srgb, ${trimmed || "#888888"} ${pct}%, transparent)`;
}

export function commentAnchorStyle(color: string, active = false): string {
  const background = collaborativeSelectionBackground(color, active ? REDUCTION_ANCHOR_ACTIVE_ALPHA : REDUCTION_ANCHOR_ALPHA);
  const underline = collaborativeSelectionBackground(color, REDUCTION_ANCHOR_UNDERLINE_ALPHA);
  return `background-color: ${background}; border-bottom: 1px solid ${underline}; border-radius: 2px;`;
}

export function normalizeSelectionRange(
  start: number | undefined,
  end: number | undefined,
  maxLength?: number,
): { readonly start: number; readonly end: number } | null {
  return selectionNormalizeSpan(start, end, maxLength);
}

export function resolveReadingSelectionPhase(
  elapsedMs: number,
  options?: {
    readonly durationMs?: number;
    readonly fadeMs?: number;
    readonly reducedMotion?: boolean;
  },
): "visible" | "fading" | "expired" {
  return readingSelectionPhase(
    elapsedMs,
    options?.durationMs ?? READING_SELECTION_DURATION_MS,
    options?.fadeMs ?? READING_SELECTION_FADE_MS,
    Boolean(options?.reducedMotion),
  );
}

const READING_MAX_CLAUSE_CHARS = 72;

function trimReadingSpan(body: string, rawStart: number, rawEnd: number): { readonly start: number; readonly end: number } | null {
  let start = Math.max(0, rawStart);
  let end = Math.min(body.length, rawEnd);
  while (start < end && /[\s*`_~#>]/u.test(body[start]!)) start += 1;
  while (end > start && /[\s*`_~]/u.test(body[end - 1]!)) end -= 1;
  return start < end ? { start, end } : null;
}

function boundReadingSpan(
  body: string,
  rawStart: number,
  rawEnd: number,
  anchorStart?: number,
  anchorEnd?: number,
): { readonly start: number; readonly end: number } | null {
  const trimmed = trimReadingSpan(body, rawStart, rawEnd);
  if (!trimmed) return null;
  let start = trimmed.start;
  const end = trimmed.end;
  if (end - start <= READING_MAX_CLAUSE_CHARS) return trimmed;
  if (anchorStart !== undefined && anchorEnd !== undefined && anchorEnd - start > READING_MAX_CLAUSE_CHARS) {
    start = Math.max(start, anchorStart - 24);
  }
  const limit = Math.min(end, start + READING_MAX_CLAUSE_CHARS);
  const breakIdx = body.slice(start + 18, limit).search(/[。！？.!?;；]/u);
  const cut = breakIdx >= 0 && (anchorEnd === undefined || start + 18 + breakIdx + 1 >= anchorEnd)
    ? start + 18 + breakIdx + 1
    : limit;
  return trimReadingSpan(body, start, cut);
}

/**
 * Selects a restrained reading focus span (`<= 72` chars) for transient Agent
 * `verb: "reading"` highlighting: explicit protocol range -> `@actor` mention
 * line -> first non-fence prose line.
 */
export function extractReadingFocusRange(
  body: string,
  options?: {
    readonly actorName?: string;
    readonly explicit?: { readonly start: number; readonly end: number } | null;
  },
): { readonly start: number; readonly end: number } | null {
  if (!body || !body.trim()) return null;
  if (options?.explicit) {
    const valid = normalizeSelectionRange(options.explicit.start, options.explicit.end, body.length);
    if (valid) return valid;
  }

  const cleanActor = options?.actorName?.trim().replace(/^@+/, "");
  if (cleanActor) {
    const baseName = cleanActor.split(":")[0];
    const needles = baseName && baseName !== cleanActor ? [`@${cleanActor}`, `@${baseName}`] : [`@${cleanActor}`];
    const lowerBody = body.toLowerCase();
    for (const needle of needles) {
      const idx = lowerBody.indexOf(needle.toLowerCase());
      if (idx < 0) continue;
      const lineStart = body.lastIndexOf("\n", idx) + 1;
      const nextNl = body.indexOf("\n", idx + needle.length);
      const span = boundReadingSpan(body, lineStart, nextNl < 0 ? body.length : nextNl, idx, idx + needle.length);
      if (span) return span;
    }
  }

  let offset = 0;
  let inFence = false;
  for (const line of body.split("\n")) {
    const lineStart = offset;
    const lineEnd = lineStart + line.length;
    offset = lineEnd + 1;
    const trimmed = line.trim();
    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
      inFence = !inFence;
      continue;
    }
    if (inFence || !trimmed || /^\|?[-:\s|]+\|?$/u.test(trimmed)) continue;
    const prefixMatch = /^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+\.\s+)/u.exec(line);
    const span = boundReadingSpan(body, lineStart + (prefixMatch ? prefixMatch[0].length : 0), lineEnd);
    if (span) return span;
  }
  return null;
}

export function extractWorkingPresenceSelection(raw: unknown): NormalizedSelectionOffsets | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const candidate = raw as { selectionStart?: unknown; selectionEnd?: unknown };
  if (typeof candidate.selectionStart !== "number" || typeof candidate.selectionEnd !== "number") {
    return undefined;
  }
  const normalized = normalizeSelectionRange(candidate.selectionStart, candidate.selectionEnd);
  return normalized ? { selectionStart: normalized.start, selectionEnd: normalized.end } : undefined;
}

/** Collects all text across a HAST subtree with zero tag-skipping blacklists. */
export function collectVisibleHastText(node: SelectionHastNode, out: string[] = []): string {
  if (!Array.isArray(node.children)) return "";
  for (const child of node.children) {
    if (child.type === "text" && typeof child.value === "string") {
      out.push(child.value);
    } else {
      collectVisibleHastText(child, out);
    }
  }
  return out.join("");
}

interface VisibleHastRun {
  readonly renderedStart: number;
  readonly renderedEnd: number;
  readonly rawStart?: number;
  readonly rawEnd?: number;
}

function countLeadingBackticks(rawSource: string | undefined, start: number, end: number): number {
  if (!rawSource || start < 0 || end <= start || end > rawSource.length) return 1;
  let ticks = 0;
  while (start + ticks < end && rawSource[start + ticks] === "`") ticks += 1;
  return ticks;
}

function collectVisibleRuns(
  node: SelectionHastNode,
  runs: VisibleHastRun[],
  cursor: { offset: number },
  rawSource?: string,
  inheritedRaw?: { readonly start: number; readonly end: number },
): void {
  if (!Array.isArray(node.children)) return;
  let nextInherited = inheritedRaw;
  if (node.type === "element" && node.tagName === "code") {
    const elStart = node.position?.start?.offset;
    const elEnd = node.position?.end?.offset;
    if (typeof elStart === "number" && typeof elEnd === "number" && elEnd > elStart) {
      const inner = commentInlineCodeRawSpan(elStart, elEnd, countLeadingBackticks(rawSource, elStart, elEnd));
      if (inner.valid) nextInherited = { start: inner.innerStart, end: inner.innerEnd };
    }
  }
  for (const child of node.children) {
    if (child.type === "text" && typeof child.value === "string") {
      const renderedStart = cursor.offset;
      const renderedEnd = renderedStart + child.value.length;
      cursor.offset = renderedEnd;
      const rawStart = child.position?.start?.offset ?? nextInherited?.start;
      const rawEnd = child.position?.end?.offset ?? nextInherited?.end;
      const hasRaw = typeof rawStart === "number" && typeof rawEnd === "number" && rawEnd >= rawStart;
      runs.push({ renderedStart, renderedEnd, ...(hasRaw ? { rawStart, rawEnd } : {}) });
    } else {
      collectVisibleRuns(child, runs, cursor, rawSource, nextInherited);
    }
  }
}

function mapRawRangeFromAstRuns(
  runs: readonly VisibleHastRun[],
  rawStart: number,
  rawEnd: number,
): { readonly start: number; readonly end: number } | null {
  let mappedStart = Number.POSITIVE_INFINITY;
  let mappedEnd = -1;
  for (const run of runs) {
    if (run.rawStart === undefined || run.rawEnd === undefined) continue;
    const mapped = commentAstRunMapRange({
      rawStart,
      rawEnd,
      runRawStart: run.rawStart,
      runRawEnd: run.rawEnd,
      runRenderedStart: run.renderedStart,
      runRenderedEnd: run.renderedEnd,
    });
    if (!mapped.hit) continue;
    mappedStart = Math.min(mappedStart, mapped.start);
    mappedEnd = Math.max(mappedEnd, mapped.end);
  }
  return Number.isFinite(mappedStart) && mappedEnd > mappedStart ? { start: mappedStart, end: mappedEnd } : null;
}

/**
 * Wraps every rendered text slice covered by one or more non-empty collaborator
 * selections or comment anchors in a translucent `<span>` and injects in-flow
 * `<xmatrix-comment-slot>` nodes directly beneath their exact owning blocks.
 */
export function applyCollaborativeSelectionsToHast(
  tree: SelectionHastNode,
  selections: readonly CollaborativeSelectionRange[],
  options?: {
    readonly rawSource?: string;
    readonly mapRawRange?: (
      rawText: string,
      renderedText: string,
      rawStart: number,
      rawEnd: number,
    ) => { readonly start: number; readonly end: number };
  },
): boolean {
  if (selections.length === 0) return false;
  const expectedAnchors: ExpectedCommentAnchor[] = [];
  const seenAnchorIds = new Set<string>();
  for (const selection of selections) {
    if (selection.kind === "anchor" && selection.commentId && !seenAnchorIds.has(selection.commentId)) {
      seenAnchorIds.add(selection.commentId);
      const validRaw = normalizeSelectionRange(selection.start, selection.end);
      expectedAnchors.push({
        id: selection.commentId,
        rawStart: validRaw ? validRaw.start : 0,
        rawEnd: validRaw ? validRaw.end : 0,
      });
    }
  }
  const renderedText = collectVisibleHastText(tree);
  const totalRendered = renderedText.length;
  if (totalRendered === 0) {
    if (expectedAnchors.length > 0) {
      insertInlineCommentSlots(tree, expectedAnchors);
      return true;
    }
    return false;
  }

  const visibleRuns: VisibleHastRun[] = [];
  collectVisibleRuns(tree, visibleRuns, { offset: 0 }, options?.rawSource);
  const hasAstPositions = visibleRuns.some((run) => run.rawStart !== undefined && run.rawEnd !== undefined);

  const mappedRanges: CollaborativeSelectionRange[] = [];
  for (const selection of selections) {
    const validRaw = normalizeSelectionRange(selection.start, selection.end);
    if (!validRaw) continue;
    const astMapped = options?.rawSource && hasAstPositions
      ? mapRawRangeFromAstRuns(visibleRuns, validRaw.start, validRaw.end)
      : null;
    const mapped = astMapped ?? (options?.rawSource && options.mapRawRange
      ? options.mapRawRange(options.rawSource, renderedText, validRaw.start, validRaw.end)
      : validRaw);
    const clamped = normalizeSelectionRange(mapped.start, mapped.end, totalRendered);
    if (!clamped) continue;
    mappedRanges.push({ ...selection, start: clamped.start, end: clamped.end });
  }
  const settledAnchors = expectedAnchors.filter((anchor) => anchor.id !== "__draft__");
  if (mappedRanges.length === 0) {
    if (settledAnchors.length > 0) {
      insertInlineCommentSlots(tree, settledAnchors);
      return true;
    }
    return false;
  }

  let offset = 0;
  let highlighted = false;

  const visit = (node: SelectionHastNode) => {
    if (!Array.isArray(node.children)) return;

    const nextChildren: SelectionHastNode[] = [];
    for (const child of node.children) {
      if (child.type === "text" && typeof child.value === "string") {
        const text = child.value;
        const nodeStart = offset;
        const nodeEnd = offset + text.length;
        offset = nodeEnd;

        const overlapping = mappedRanges.filter((range) => range.start < nodeEnd && range.end > nodeStart);
        if (overlapping.length === 0) {
          nextChildren.push(child);
          continue;
        }

        const cutPoints = new Set<number>([nodeStart, nodeEnd]);
        for (const range of overlapping) {
          if (range.start > nodeStart && range.start < nodeEnd) cutPoints.add(range.start);
          if (range.end > nodeStart && range.end < nodeEnd) cutPoints.add(range.end);
        }
        const sortedCuts = [...cutPoints].sort((a, b) => a - b);

        for (let i = 0; i < sortedCuts.length - 1; i += 1) {
          const segStart = sortedCuts[i]!;
          const segEnd = sortedCuts[i + 1]!;
          if (segEnd <= segStart) continue;
          const localFrom = segStart - nodeStart;
          const localTo = segEnd - nodeStart;
          const covering = overlapping.filter((range) => range.start <= segStart && range.end >= segEnd);
          if (covering.length === 0) {
            nextChildren.push(sliceHastTextNode(child, text, localFrom, localTo));
            continue;
          }
          let wrapped: SelectionHastNode = sliceHastTextNode(child, text, localFrom, localTo);
          for (const range of covering) {
            const isReading = range.kind === "reading";
            const isCoEdit = range.kind === "coedit";
            const isAnchor = range.kind === "anchor";
            const bg = isReading
              ? (range.fading ? "transparent" : collaborativeSelectionBackground(range.color, READING_SELECTION_ALPHA))
              : isCoEdit
                ? collaborativeSelectionBackground(range.color, COEDIT_TRACE_ALPHA)
                : collaborativeSelectionBackground(range.color);
            const style = isReading
              ? `background-color: ${bg}; border-radius: 2px; transition: background-color ${READING_SELECTION_FADE_MS}ms ease-out;`
              : isCoEdit
                ? `background-color: ${bg}; border-bottom: 1.5px solid ${collaborativeSelectionBackground(range.color, COEDIT_TRACE_UNDERLINE_ALPHA)}; border-radius: 2px;`
                : isAnchor
                  ? `${commentAnchorStyle(range.color, range.active)} cursor: pointer;`
                  : `background-color: ${bg}; border-radius: 2px;`;
            wrapped = {
              type: "element",
              tagName: "span",
              properties: {
                className: isCoEdit
                  ? ["app-collaborative-selection", "app-coedit-inline-trace"]
                  : isAnchor
                    ? ["app-collaborative-selection", "app-reduction-anchor"]
                    : ["app-collaborative-selection"],
                dataCollaborativeSelection: "true",
                ...(isReading ? { dataReadingSelection: "true" } : {}),
                ...(isCoEdit ? { dataCoeditTrace: "true" } : {}),
                ...(isAnchor ? { dataReductionAnchor: "true" } : {}),
                ...(isAnchor && range.commentId ? { dataCommentId: range.commentId } : {}),
                ...(isAnchor && range.active ? { dataCommentActive: "true" } : {}),
                dataSelectionColor: range.color,
                ...(range.actorId ? { dataSelectionActorId: range.actorId } : {}),
                ...(range.actorKind ? { dataSelectionActorKind: range.actorKind } : {}),
                ...(range.label ? { dataSelectionLabel: range.label } : {}),
                ...(isCoEdit && range.label ? { title: `Edited by ${range.label}` } : {}),
                ...(isAnchor ? { title: range.label ? `${range.label} 的评论` : "查看评论" } : {}),
                style,
              },
              children: [wrapped],
            };
          }
          highlighted = true;
          nextChildren.push(wrapped);
        }
        continue;
      }

      visit(child);
      nextChildren.push(child);
    }
    node.children = nextChildren;
  };

  visit(tree);
  if (settledAnchors.length > 0) {
    const pinnedIds = injectInlineCommentPins(tree, settledAnchors);
    const unpinnedAnchors = settledAnchors.filter((anchor) => !pinnedIds.has(anchor.id));
    if (unpinnedAnchors.length > 0) {
      insertInlineCommentSlots(tree, unpinnedAnchors);
    }
  }
  return highlighted || expectedAnchors.length > 0;
}

interface ExpectedCommentAnchor {
  readonly id: string;
  readonly rawStart: number;
  readonly rawEnd: number;
}

function makeCommentPinNode(ids: readonly string[]): SelectionHastNode {
  return {
    type: "element",
    tagName: INLINE_COMMENT_PIN_TAG,
    properties: { dataCommentIds: ids.join(",") },
    children: [],
  };
}

/**
 * Injects an inline `<xmatrix-comment-pin>` badge immediately after the last
 * highlighted `<span data-comment-id="...">` for each settled comment so the
 * prose stays unbroken and clicking the highlight or avatar pin opens the
 * anchored popover right beneath the exact selected words.
 */
function injectInlineCommentPins(
  root: SelectionHastNode,
  settledAnchors: readonly ExpectedCommentAnchor[],
): Set<string> {
  const allowed = new Set(settledAnchors.map((anchor) => anchor.id));
  const lastOwner = new Map<string, { parent: SelectionHastNode; target: SelectionHastNode }>();

  const locate = (node: SelectionHastNode) => {
    // MarkdownPre draws `<pre>` via Shiki `dangerouslySetInnerHTML`, so inline
    // pins inside `<pre>` would not render; let `insertInlineCommentSlots`
    // place the compact pin immediately after `<pre>` instead.
    if (node.type === "element" && node.tagName === "pre") return;
    if (!Array.isArray(node.children)) return;
    for (const child of node.children) {
      if (child.type === "element") {
        const id = child.properties?.dataCommentId;
        if (typeof id === "string" && allowed.has(id)) {
          lastOwner.set(id, { parent: node, target: child });
        }
      }
      locate(child);
    }
  };
  locate(root);

  const idsAfterTarget = new Map<SelectionHastNode, string[]>();
  const parentByTarget = new Map<SelectionHastNode, SelectionHastNode>();
  const pinned = new Set<string>();
  for (const anchor of settledAnchors) {
    const found = lastOwner.get(anchor.id);
    if (!found) continue;
    pinned.add(anchor.id);
    const list = idsAfterTarget.get(found.target) ?? [];
    list.push(anchor.id);
    idsAfterTarget.set(found.target, list);
    parentByTarget.set(found.target, found.parent);
  }

  const touchedParents = new Set(parentByTarget.values());
  for (const parent of touchedParents) {
    if (!Array.isArray(parent.children)) continue;
    const nextChildren: SelectionHastNode[] = [];
    for (const child of parent.children) {
      nextChildren.push(child);
      const pinIds = idsAfterTarget.get(child);
      if (pinIds && pinIds.length > 0) {
        nextChildren.push(makeCommentPinNode(pinIds));
      }
    }
    parent.children = nextChildren;
  }
  return pinned;
}

const LEAF_COMMENT_BLOCKS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "pre", "table"]);
const LIST_CONTAINERS = new Set(["ul", "ol"]);

function collectCommentIds(node: SelectionHastNode, out: Set<string>, skipLists: boolean): void {
  if (node.type === "element") {
    if (skipLists && node.tagName && LIST_CONTAINERS.has(node.tagName)) return;
    const id = node.properties?.dataCommentId;
    if (typeof id === "string" && id) out.add(id);
  }
  if (!Array.isArray(node.children)) return;
  for (const child of node.children) collectCommentIds(child, out, skipLists);
}

function makeCommentSlotNode(ids: readonly string[]): SelectionHastNode {
  return {
    type: "element",
    tagName: INLINE_COMMENT_SLOT_TAG,
    properties: { dataCommentIds: ids.join(",") },
    children: [],
  };
}

function nodeRawBounds(node: SelectionHastNode): { readonly hasPos: boolean; readonly start: number; readonly end: number } {
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  if (typeof start === "number" && typeof end === "number" && end > start) {
    return { hasPos: true, start, end };
  }
  return { hasPos: false, start: 0, end: 0 };
}

/**
 * Injects `<xmatrix-comment-slot>` in-flow directly after the exact paragraph,
 * heading, table, code block, or list item containing each comment passage.
 * Uses Z3-proved `commentBlockSlotDecision` (highlighted spans first, then exact
 * AST block position overlap) so comments never spuriously fall to message bottom.
 */
function insertInlineCommentSlots(
  root: SelectionHastNode,
  expectedAnchors: readonly ExpectedCommentAnchor[] = [],
): void {
  const emitted = new Set<string>();

  const claimMatchingAnchors = (
    highlightedIds: ReadonlySet<string>,
    blockNode: SelectionHastNode,
  ): string[] => {
    const bounds = nodeRawBounds(blockNode);
    const fresh: string[] = [];
    for (const anchor of expectedAnchors) {
      if (emitted.has(anchor.id)) continue;
      const decision = commentBlockSlotDecision({
        anchorRawStart: anchor.rawStart,
        anchorRawEnd: anchor.rawEnd,
        blockHasHighlightedSpan: highlightedIds.has(anchor.id),
        blockHasPos: bounds.hasPos,
        blockRawStart: bounds.start,
        blockRawEnd: bounds.end,
      });
      if (!decision.shouldEmit) continue;
      emitted.add(anchor.id);
      fresh.push(anchor.id);
    }
    for (const id of highlightedIds) {
      if (emitted.has(id)) continue;
      emitted.add(id);
      fresh.push(id);
    }
    return fresh;
  };

  const walk = (node: SelectionHastNode): void => {
    if (!Array.isArray(node.children) || node.children.length === 0) return;

    if (node.type === "element" && node.tagName === "li") {
      const nextChildren: SelectionHastNode[] = [];
      let insertedOwnSlot = false;
      const ownIds = new Set<string>();
      for (const child of node.children) {
        if (child.type === "element" && child.tagName && LEAF_COMMENT_BLOCKS.has(child.tagName)) {
          const childIds = new Set<string>();
          collectCommentIds(child, childIds, false);
          nextChildren.push(child);
          const fresh = claimMatchingAnchors(childIds, child);
          if (fresh.length > 0) nextChildren.push(makeCommentSlotNode(fresh));
          continue;
        }
        if (child.type === "element" && child.tagName && LIST_CONTAINERS.has(child.tagName)) {
          if (!insertedOwnSlot) {
            const fresh = claimMatchingAnchors(ownIds, node);
            if (fresh.length > 0) nextChildren.push(makeCommentSlotNode(fresh));
            insertedOwnSlot = true;
          }
          walk(child);
          nextChildren.push(child);
          continue;
        }
        collectCommentIds(child, ownIds, true);
        walk(child);
        nextChildren.push(child);
      }
      if (!insertedOwnSlot) {
        const fresh = claimMatchingAnchors(ownIds, node);
        if (fresh.length > 0) nextChildren.push(makeCommentSlotNode(fresh));
      }
      node.children = nextChildren;
      return;
    }

    const nextChildren: SelectionHastNode[] = [];
    for (const child of node.children) {
      if (child.type === "element" && child.tagName && LEAF_COMMENT_BLOCKS.has(child.tagName)) {
        const childIds = new Set<string>();
        collectCommentIds(child, childIds, false);
        nextChildren.push(child);
        const fresh = claimMatchingAnchors(childIds, child);
        if (fresh.length > 0) nextChildren.push(makeCommentSlotNode(fresh));
        continue;
      }
      walk(child);
      nextChildren.push(child);
    }
    node.children = nextChildren;
  };

  walk(root);
  const missing = expectedAnchors.filter((anchor) => !emitted.has(anchor.id)).map((anchor) => anchor.id);
  if (missing.length > 0 && Array.isArray(root.children)) {
    root.children = [...root.children, makeCommentSlotNode(missing)];
  }
}
