import {
  commentAstRunMapRange,
  commentBlockSlotDecision,
  commentHostOwnershipStep,
  commentInlineCodeRawSpan,
  commentVisualLineSlotPos,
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
/** Custom HAST element tag injected directly beneath a highlighted block for always-visible in-flow comments. */
export const INLINE_COMMENT_SLOT_TAG = "xmatrix-comment-slot";

/** Warm gold paper tint for text passages with an open inline comment. */
export const REDUCTION_ANCHOR_ALPHA = 0.13;
/** Slightly richer warm gold tint while composing a comment on the passage. */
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
  /** For a paragraph with comments, only the final fragment or slot carries the
   * original paragraph for its embeds. Earlier fragments defer them with null. */
  paragraphEnd?: SelectionHastNode | null;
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
  if (node.type === "element" && node.tagName === "pre") {
    const elStart = node.position?.start?.offset;
    const elEnd = node.position?.end?.offset;
    if (rawSource && typeof elStart === "number" && typeof elEnd === "number" && elEnd > elStart) {
      const codeText = collectVisibleHastText(node);
      if (codeText.length > 0) {
        const idx = rawSource.indexOf(codeText, elStart);
        if (idx >= elStart && idx + codeText.length <= elEnd) {
          nextInherited = { start: idx, end: idx + codeText.length };
        } else {
          nextInherited = { start: elStart, end: elEnd };
        }
      }
    }
  } else if (node.type === "element" && node.tagName === "code") {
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

function normalizeRawOffsetForLf(raw: string, offset: number): number {
  const clamped = Math.max(0, Math.min(raw.length, offset));
  let crlfCount = 0;
  for (let i = 0; i < clamped; i += 1) {
    if (raw.charCodeAt(i) === 13 && raw.charCodeAt(i + 1) === 10) crlfCount += 1;
  }
  return clamped - crlfCount;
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
    /** Optional measured block-local visual line-end offsets keyed by commentId. */
    readonly visualLineBreaks?: ReadonlyMap<string, number>;
  },
): boolean {
  if (selections.length === 0) return false;
  const rawSourceInput = options?.rawSource;
  const hasCrlf = Boolean(rawSourceInput && rawSourceInput.includes("\r"));
  const normalizedRawSource = hasCrlf && rawSourceInput ? rawSourceInput.replace(/\r\n?/gu, "\n") : rawSourceInput;
  const mapRawToLf = (range: { readonly start: number; readonly end: number }) =>
    hasCrlf && rawSourceInput
      ? {
          start: normalizeRawOffsetForLf(rawSourceInput, range.start),
          end: normalizeRawOffsetForLf(rawSourceInput, range.end),
        }
      : range;

  const expectedAnchors: ExpectedCommentAnchor[] = [];
  const seenAnchorIds = new Set<string>();
  for (const selection of selections) {
    if (selection.kind === "anchor" && selection.commentId && !seenAnchorIds.has(selection.commentId)) {
      seenAnchorIds.add(selection.commentId);
      const validRaw = normalizeSelectionRange(selection.start, selection.end);
      const lfRaw = validRaw ? mapRawToLf(validRaw) : null;
      expectedAnchors.push({
        id: selection.commentId,
        rawStart: lfRaw ? lfRaw.start : 0,
        rawEnd: lfRaw ? lfRaw.end : 0,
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
  collectVisibleRuns(tree, visibleRuns, { offset: 0 }, normalizedRawSource);
  const hasAstPositions = visibleRuns.some((run) => run.rawStart !== undefined && run.rawEnd !== undefined);

  const mappedRanges: CollaborativeSelectionRange[] = [];
  for (const selection of selections) {
    const validRaw = normalizeSelectionRange(selection.start, selection.end);
    if (!validRaw) continue;
    const lfRaw = mapRawToLf(validRaw);
    const astMapped = normalizedRawSource && hasAstPositions
      ? mapRawRangeFromAstRuns(visibleRuns, lfRaw.start, lfRaw.end)
      : null;
    const mapped = astMapped ?? (normalizedRawSource && options?.mapRawRange
      ? options.mapRawRange(normalizedRawSource, renderedText, lfRaw.start, lfRaw.end)
      : lfRaw);
    const clamped = normalizeSelectionRange(mapped.start, mapped.end, totalRendered);
    if (!clamped) continue;
    mappedRanges.push({ ...selection, start: clamped.start, end: clamped.end });
  }
  if (mappedRanges.length === 0) {
    if (expectedAnchors.length > 0) {
      insertInlineCommentSlots(tree, expectedAnchors);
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
                  ? commentAnchorStyle(range.color, range.active)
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
                ...(isAnchor && range.label ? { title: `${range.label} 的评论` } : {}),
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
  if (expectedAnchors.length > 0) {
    insertInlineCommentSlots(tree, expectedAnchors, options?.visualLineBreaks);
  }
  return highlighted || expectedAnchors.length > 0;
}

interface ExpectedCommentAnchor {
  readonly id: string;
  readonly rawStart: number;
  readonly rawEnd: number;
}

const LEAF_COMMENT_BLOCKS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "pre", "tr"]);
const CONTAINER_COMMENT_BLOCKS = new Set(["ul", "ol", "blockquote", "div", "section", "details"]);

function collectCommentIds(node: SelectionHastNode, out: Set<string>, skipContainers: boolean): void {
  if (node.type === "element") {
    if (skipContainers && node.tagName && CONTAINER_COMMENT_BLOCKS.has(node.tagName)) return;
    const id = node.properties?.dataCommentId;
    if (typeof id === "string" && id) out.add(id);
  }
  if (!Array.isArray(node.children)) return;
  for (const child of node.children) collectCommentIds(child, out, skipContainers);
}

function collectAnchorEndOffsets(
  node: SelectionHastNode,
  cursor: { offset: number },
  out: Map<string, number>,
  skipContainers: boolean,
): void {
  if (node.type === "text" && typeof node.value === "string") {
    cursor.offset += node.value.length;
    return;
  }
  if (node.type === "element" && skipContainers && node.tagName && CONTAINER_COMMENT_BLOCKS.has(node.tagName)) {
    return;
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      collectAnchorEndOffsets(child, cursor, out, skipContainers);
    }
  }
  if (node.type === "element") {
    const id = node.properties?.dataCommentId;
    if (typeof id === "string" && id) {
      out.set(id, cursor.offset);
    }
  }
}

function hastVisibleLength(node: SelectionHastNode): number {
  if (node.type === "text" && typeof node.value === "string") return node.value.length;
  if (!Array.isArray(node.children)) return 0;
  let total = 0;
  for (const child of node.children) total += hastVisibleLength(child);
  return total;
}

function splitHastNodesAtOffset(
  nodes: readonly SelectionHastNode[],
  cutOffset: number,
): { readonly left: SelectionHastNode[]; readonly right: SelectionHastNode[] } {
  const left: SelectionHastNode[] = [];
  const right: SelectionHastNode[] = [];
  let offset = 0;

  for (const node of nodes) {
    const len = hastVisibleLength(node);
    if (len === 0) {
      if (offset === cutOffset && node.type === "element" && node.tagName === "br") {
        // The visual line split itself breaks the line here; dropping a boundary
        // `<br>` prevents a stray blank line directly above the comment card.
        continue;
      }
      if (offset <= cutOffset) left.push(node);
      else right.push(node);
      continue;
    }
    const end = offset + len;
    if (end <= cutOffset) {
      left.push(node);
    } else if (offset >= cutOffset) {
      right.push(node);
    } else if (node.type === "text" && typeof node.value === "string") {
      const localCut = cutOffset - offset;
      left.push(sliceHastTextNode(node, node.value, 0, localCut));
      right.push(sliceHastTextNode(node, node.value, localCut, node.value.length));
    } else if (Array.isArray(node.children)) {
      const split = splitHastNodesAtOffset(node.children, cutOffset - offset);
      if (split.left.length > 0) {
        left.push({
          ...node,
          properties: node.properties ? { ...node.properties } : undefined,
          children: split.left,
        });
      }
      if (split.right.length > 0) {
        right.push({
          ...node,
          properties: node.properties ? { ...node.properties } : undefined,
          children: split.right,
        });
      }
    } else {
      left.push(node);
    }
    offset = end;
  }

  return { left, right };
}

function splitHastNodesAtOffsets(
  nodes: readonly SelectionHastNode[],
  sortedOffsets: readonly number[],
): SelectionHastNode[][] {
  const segments: SelectionHastNode[][] = [];
  let remaining: readonly SelectionHastNode[] = nodes;
  let consumed = 0;
  for (const offset of sortedOffsets) {
    const localCut = Math.max(0, offset - consumed);
    const { left, right } = splitHastNodesAtOffset(remaining, localCut);
    segments.push(left);
    remaining = right;
    consumed = offset;
  }
  segments.push([...remaining]);
  return segments;
}

function countHastRowColumns(row: SelectionHastNode): number {
  if (!Array.isArray(row.children)) return 0;
  let cols = 0;
  for (const cell of row.children) {
    if (cell.type !== "element" || (cell.tagName !== "th" && cell.tagName !== "td")) continue;
    const raw = Number(cell.properties?.colSpan ?? cell.properties?.colspan ?? 1);
    cols += Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 1;
  }
  return cols;
}

function countHastTableColumns(table: SelectionHastNode): number {
  let maxCols = 0;
  const walk = (node: SelectionHastNode): void => {
    if (!Array.isArray(node.children)) return;
    for (const child of node.children) {
      if (child.type !== "element") continue;
      if (child.tagName === "tr") {
        const cols = countHastRowColumns(child);
        if (cols > maxCols) maxCols = cols;
      } else if (child.tagName === "thead" || child.tagName === "tbody" || child.tagName === "tfoot") {
        walk(child);
      }
    }
  };
  walk(table);
  return Math.max(1, maxCols);
}

function makeCommentSlotNode(ids: readonly string[], tableRowColSpan?: number): SelectionHastNode {
  return {
    type: "element",
    tagName: INLINE_COMMENT_SLOT_TAG,
    properties: {
      dataCommentIds: ids.join(","),
      ...(tableRowColSpan && tableRowColSpan > 0 ? { dataTableRowColspan: String(tableRowColSpan) } : {}),
    },
    children: [],
  };
}

interface RawBounds {
  readonly hasPos: boolean;
  readonly start: number;
  readonly end: number;
}

function nodeRawBounds(node: SelectionHastNode): RawBounds {
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  if (typeof start === "number" && typeof end === "number" && end > start) {
    return { hasPos: true, start, end };
  }
  return { hasPos: false, start: 0, end: 0 };
}

function isNonWhitespaceInlineNode(node: SelectionHastNode): boolean {
  if (node.type === "text") {
    return typeof node.value === "string" && node.value.trim().length > 0;
  }
  return true;
}

/**
 * Computes raw Markdown bounds strictly from a tight `<li>`'s own inline nodes,
 * never from the enclosing `<li>` (whose AST span covers nested `<ul>`/`<ol>`
 * and child blocks).
 */
function tightInlineRawBounds(inlineNodes: readonly SelectionHastNode[]): RawBounds {
  let minStart = Number.POSITIVE_INFINITY;
  let maxEnd = -1;
  const visit = (node: SelectionHastNode): void => {
    if (!isNonWhitespaceInlineNode(node)) return;
    const own = nodeRawBounds(node);
    if (own.hasPos) {
      minStart = Math.min(minStart, own.start);
      maxEnd = Math.max(maxEnd, own.end);
      return;
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) visit(child);
    }
  };
  for (const node of inlineNodes) visit(node);
  if (Number.isFinite(minStart) && maxEnd > minStart) {
    return { hasPos: true, start: minStart, end: maxEnd };
  }
  return { hasPos: false, start: 0, end: 0 };
}

interface AtomicSlotHost {
  readonly index: number;
  readonly highlightedIds: ReadonlySet<string>;
  readonly bounds: RawBounds;
}

function resolveCommentOwnersByHost(
  hosts: readonly AtomicSlotHost[],
  expectedAnchors: readonly ExpectedCommentAnchor[],
): { readonly idsByHost: ReadonlyMap<number, string[]>; readonly unownedIds: readonly string[] } {
  const idsByHost = new Map<number, string[]>();
  const unownedIds: string[] = [];
  const assign = (hostIndex: number, id: string) => {
    const list = idsByHost.get(hostIndex);
    if (list) list.push(id);
    else idsByHost.set(hostIndex, [id]);
  };

  const assigned = new Set<string>();
  for (const anchor of expectedAnchors) {
    if (assigned.has(anchor.id)) continue;
    assigned.add(anchor.id);
    let bestTier: 0 | 1 | 2 = 0;
    let bestIndex = -1;
    for (const host of hosts) {
      const slotDecision = commentBlockSlotDecision({
        anchorRawStart: anchor.rawStart,
        anchorRawEnd: anchor.rawEnd,
        blockHasHighlightedSpan: host.highlightedIds.has(anchor.id),
        blockHasPos: host.bounds.hasPos,
        blockRawStart: host.bounds.start,
        blockRawEnd: host.bounds.end,
      });
      const next = commentHostOwnershipStep({
        bestTier,
        bestIndex,
        candHasHighlight: slotDecision.reason === "highlight",
        candHasRawOverlap: slotDecision.reason === "ast_block_overlap",
        candIndex: host.index,
      });
      bestTier = next.tier;
      bestIndex = next.hostIndex;
    }
    if (bestTier > 0 && bestIndex >= 0) {
      assign(bestIndex, anchor.id);
    } else {
      unownedIds.push(anchor.id);
    }
  }

  // Also honor any pre-highlighted `<span data-comment-id>` not listed in expectedAnchors,
  // anchoring to its final highlighted host in document order.
  const extraLastHost = new Map<string, number>();
  for (const host of hosts) {
    for (const id of host.highlightedIds) {
      if (!assigned.has(id)) extraLastHost.set(id, host.index);
    }
  }
  for (const [id, hostIndex] of extraLastHost) {
    assign(hostIndex, id);
  }

  return { idsByHost, unownedIds };
}

/**
 * Injects `<xmatrix-comment-slot>` in-flow directly after the exact visual
 * line (when `visualLineBreaks` marks a mid-paragraph/mid-item wrap) or leaf
 * block owning each comment passage.
 *
 * Uses two-phase global leaf-host ownership (`commentBlockSlotDecision` +
 * `commentHostOwnershipStep` + `commentVisualLineSlotPos`):
 * - Phase 1 enumerates every atomic leaf host (leaf blocks and tight `<li>`
 *   inline segments bounded strictly by their own inline children, never by an
 *   enclosing `<li>` covering nested lists) and resolves one global owner per
 *   comment where highlighted spans strictly dominate raw-overlap fallbacks and
 *   multi-block highlights anchor to their final block.
 * - Phase 2 emits each comment slot solely at its resolved owner host.
 */
function insertInlineCommentSlots(
  root: SelectionHastNode,
  expectedAnchors: readonly ExpectedCommentAnchor[] = [],
  visualLineBreaks?: ReadonlyMap<string, number>,
): void {
  const walkSlotTree = (
    node: SelectionHastNode,
    handlers: {
      readonly onTightLiSegment: (
        inlineNodes: readonly SelectionHastNode[],
        ownIds: ReadonlySet<string>,
        hasVisible: boolean,
        target: SelectionHastNode[] | null,
      ) => void;
      readonly onLeafBlock: (
        child: SelectionHastNode,
        target: SelectionHastNode[] | null,
        tableColSpan?: number,
      ) => void;
    },
    mutate: boolean,
    enclosingTableColSpan?: number,
  ): void => {
    if (!Array.isArray(node.children) || node.children.length === 0) return;
    const nextTableColSpan =
      node.type === "element" && node.tagName === "table"
        ? countHastTableColumns(node)
        : enclosingTableColSpan;
    const nextChildren = mutate ? ([] as SelectionHastNode[]) : null;

    if (node.type === "element" && node.tagName === "li") {
      let ownIds = new Set<string>();
      let ownInlineBuffer: SelectionHastNode[] = [];

      const flushOwnInline = () => {
        if (ownInlineBuffer.length === 0) return;
        const hasVisible = ownIds.size > 0 || ownInlineBuffer.some(isNonWhitespaceInlineNode);
        handlers.onTightLiSegment(ownInlineBuffer, ownIds, hasVisible, nextChildren);
        ownIds = new Set<string>();
        ownInlineBuffer = [];
      };

      for (const child of node.children) {
        if (child.type === "element" && child.tagName && LEAF_COMMENT_BLOCKS.has(child.tagName)) {
          flushOwnInline();
          handlers.onLeafBlock(child, nextChildren, nextTableColSpan);
          continue;
        }
        if (child.type === "element" && child.tagName && CONTAINER_COMMENT_BLOCKS.has(child.tagName)) {
          flushOwnInline();
          walkSlotTree(child, handlers, mutate, nextTableColSpan);
          nextChildren?.push(child);
          continue;
        }
        if (child.type === "element" && child.tagName === "table") {
          flushOwnInline();
          walkSlotTree(child, handlers, mutate, countHastTableColumns(child));
          nextChildren?.push(child);
          continue;
        }
        collectCommentIds(child, ownIds, true);
        ownInlineBuffer.push(child);
      }
      flushOwnInline();
      if (nextChildren) node.children = nextChildren;
      return;
    }

    for (const child of node.children) {
      if (child.type === "element" && child.tagName && LEAF_COMMENT_BLOCKS.has(child.tagName)) {
        handlers.onLeafBlock(child, nextChildren, nextTableColSpan);
        continue;
      }
      walkSlotTree(child, handlers, mutate, nextTableColSpan);
      nextChildren?.push(child);
    }
    if (nextChildren) node.children = nextChildren;
  };

  const hosts: AtomicSlotHost[] = [];
  walkSlotTree(
    root,
    {
      onTightLiSegment: (inlineNodes, ownIds, hasVisible) => {
        if (!hasVisible) return;
        hosts.push({
          index: hosts.length,
          highlightedIds: ownIds,
          bounds: tightInlineRawBounds(inlineNodes),
        });
      },
      onLeafBlock: (child) => {
        const childIds = new Set<string>();
        collectCommentIds(child, childIds, false);
        const ownBounds = nodeRawBounds(child);
        const bounds =
          ownBounds.hasPos || child.tagName !== "tr"
            ? ownBounds
            : tightInlineRawBounds(child.children ?? []);
        hosts.push({
          index: hosts.length,
          highlightedIds: childIds,
          bounds,
        });
      },
    },
    false,
  );
  const { idsByHost, unownedIds } = resolveCommentOwnersByHost(hosts, expectedAnchors);

  let splitGroupSeq = 0;
  let hostCursor = 0;
  const takeHostIds = (): readonly string[] => idsByHost.get(hostCursor++) ?? [];

  const partitionVisualLineSlots = (
    fresh: readonly string[],
    anchorEnds: ReadonlyMap<string, number>,
    totalLen: number,
  ): {
    readonly splitBuckets: ReadonlyMap<number, string[]>;
    readonly sortedOffsets: readonly number[];
    readonly afterIds: readonly string[];
  } => {
    const splitBuckets = new Map<number, string[]>();
    const afterIds: string[] = [];
    for (const id of fresh) {
      const measuredLineEnd = visualLineBreaks?.get(id);
      const anchorEnd = anchorEnds.get(id);
      const decision = commentVisualLineSlotPos({
        canSplitBlock: measuredLineEnd !== undefined && anchorEnd !== undefined,
        anchorEndPos: anchorEnd ?? 0,
        lineEndPos: measuredLineEnd ?? totalLen,
        blockEndPos: totalLen,
        blockAfterPos: totalLen,
      });
      if (decision.splitInline) {
        const list = splitBuckets.get(decision.slotPos);
        if (list) list.push(id);
        else splitBuckets.set(decision.slotPos, [id]);
      } else {
        afterIds.push(id);
      }
    }
    const sortedOffsets = [...splitBuckets.keys()].sort((a, b) => a - b);
    return { splitBuckets, sortedOffsets, afterIds };
  };

  const emitSplitSegments = (
    nodes: readonly SelectionHastNode[],
    splitBuckets: ReadonlyMap<number, string[]>,
    sortedOffsets: readonly number[],
    afterIds: readonly string[],
    target: SelectionHastNode[],
    emitSegment: (segmentChildren: SelectionHastNode[], index: number) => void,
  ): void => {
    const segments = splitHastNodesAtOffsets(nodes, sortedOffsets);
    for (let i = 0; i < segments.length; i += 1) {
      emitSegment(segments[i]!, i);
      if (i < sortedOffsets.length) {
        target.push(makeCommentSlotNode(splitBuckets.get(sortedOffsets[i]!)!));
      }
    }
    if (afterIds.length > 0) {
      target.push(makeCommentSlotNode(afterIds));
    }
  };

  const emitBlockWithSlots = (
    blockNode: SelectionHastNode,
    fresh: readonly string[],
    target: SelectionHastNode[],
    tableColSpan?: number,
  ): void => {
    if (fresh.length === 0) {
      target.push(blockNode);
      return;
    }
    const rowColSpan =
      blockNode.type === "element" && blockNode.tagName === "tr"
        ? Math.max(1, tableColSpan ?? countHastRowColumns(blockNode))
        : undefined;
    const canSplitParagraph =
      blockNode.type === "element"
      && blockNode.tagName === "p"
      && Array.isArray(blockNode.children)
      && Boolean(visualLineBreaks && visualLineBreaks.size > 0);
    if (!canSplitParagraph) {
      target.push(blockNode);
      target.push(makeCommentSlotNode(fresh, rowColSpan));
      return;
    }

    const cursor = { offset: 0 };
    const anchorEnds = new Map<string, number>();
    collectAnchorEndOffsets(blockNode, cursor, anchorEnds, false);
    const { splitBuckets, sortedOffsets, afterIds } = partitionVisualLineSlots(fresh, anchorEnds, cursor.offset);

    if (sortedOffsets.length === 0) {
      target.push(blockNode);
      if (afterIds.length > 0) target.push(makeCommentSlotNode(afterIds));
      return;
    }

    const groupId = `g${splitGroupSeq++}`;
    emitSplitSegments(blockNode.children!, splitBuckets, sortedOffsets, afterIds, target, (segmentChildren, i) => {
      if (segmentChildren.length === 0) return;
      target.push({
        ...blockNode,
        properties: {
          ...blockNode.properties,
          dataCommentSplitGroup: groupId,
          dataCommentSplitPart: i === 0 ? "first" : "cont",
        },
        children: segmentChildren,
      });
    });
  };

  const emitTightListInlineWithSlots = (
    inlineNodes: readonly SelectionHastNode[],
    fresh: readonly string[],
    target: SelectionHastNode[],
  ): void => {
    if (fresh.length === 0) {
      target.push(...inlineNodes);
      return;
    }
    if (!visualLineBreaks || visualLineBreaks.size === 0 || inlineNodes.length === 0) {
      target.push(...inlineNodes);
      target.push(makeCommentSlotNode(fresh));
      return;
    }

    const cursor = { offset: 0 };
    const anchorEnds = new Map<string, number>();
    for (const inlineNode of inlineNodes) {
      collectAnchorEndOffsets(inlineNode, cursor, anchorEnds, true);
    }
    const { splitBuckets, sortedOffsets, afterIds } = partitionVisualLineSlots(fresh, anchorEnds, cursor.offset);

    if (sortedOffsets.length === 0) {
      target.push(...inlineNodes);
      if (afterIds.length > 0) target.push(makeCommentSlotNode(afterIds));
      return;
    }

    emitSplitSegments(inlineNodes, splitBuckets, sortedOffsets, afterIds, target, (segmentChildren) => {
      target.push(...segmentChildren);
    });
  };

  walkSlotTree(
    root,
    {
      onTightLiSegment: (inlineNodes, _ownIds, hasVisible, target) => {
        if (!target) return;
        if (hasVisible) {
          emitTightListInlineWithSlots(inlineNodes, takeHostIds(), target);
        } else {
          target.push(...inlineNodes);
        }
      },
      onLeafBlock: (child, target, tableColSpan) => {
        if (!target) return;
        const ids = takeHostIds();
        if (child.tagName === "p" && ids.length > 0) {
          // Keep the logical paragraph boundary after every visual line and
          // its comments, including a slot on the last (or only) line.
          emitBlockWithSlots({ ...child, paragraphEnd: null }, ids, target, tableColSpan);
          target[target.length - 1]!.paragraphEnd = child;
        } else {
          emitBlockWithSlots(child, ids, target, tableColSpan);
        }
      },
    },
    true,
  );
  if (unownedIds.length > 0 && Array.isArray(root.children)) {
    root.children = [...root.children, makeCommentSlotNode(unownedIds)];
  }
}
