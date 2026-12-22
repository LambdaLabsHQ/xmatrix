import {
  csCollectSplittableHostAnchorEndsJson,
  csCollectVisibleHastTextJson,
  csCommentAnchorStyle,
  csEmitInlineCommentSlotsJson,
  csExtractReadingFocusRange,
  csExtractRunsAndCodeSpansJson,
  csNormalizeRawOffsetForLf,
  csSelectionBackground,
  csSliceHastTextNodeJson,
  csWrapSelectionsAndCollectHostsJson,
} from "#mbt/memory_selection";
import {
  commentAstRunMapRange,
  commentBlockSlotDecision,
  commentHostOwnershipStep,
  commentInlineCodeRawSpan,
  commentVisualLineSlotPos,
  readingSelectionPhase,
  selectionNormalizeSpan,
} from "@xmatrix/core-mbt";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "@xmatrix/protocol";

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
  const slicedJson = csSliceHastTextNodeJson(encodeMbtSentinelJson(node), text, from, to);
  return unshieldLoneSurrogatesInValue(JSON.parse(slicedJson) as T);
}

/** Converts a collaborator's solid cursor color into a translucent selection fill. */
export function collaborativeSelectionBackground(color: string, alpha = COLLABORATIVE_SELECTION_ALPHA): string {
  return csSelectionBackground(color, alpha);
}

export function commentAnchorStyle(color: string, active = false): string {
  return csCommentAnchorStyle(color, active);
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
  const found = csExtractReadingFocusRange(body, options?.actorName ?? "");
  return found ? { start: found.start, end: found.end } : null;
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
  const collected = unshieldLoneSurrogatesInValue(
    csCollectVisibleHastTextJson(encodeMbtSentinelJson(node)),
  );
  if (collected) out.push(collected);
  return out.join("");
}

interface ExtractedRunData {
  readonly renderedText: string;
  readonly codeElems: ReadonlyArray<{
    readonly id: number;
    readonly elStart: number;
    readonly elEnd: number;
    readonly ticks: number;
  }>;
  readonly runs: ReadonlyArray<{
    readonly renderedStart: number;
    readonly renderedEnd: number;
    readonly hasOwnPos: boolean;
    readonly ownStart: number;
    readonly ownEnd: number;
    readonly codeElemId: number;
    readonly hasInheritedRaw: boolean;
    readonly inheritedStart: number;
    readonly inheritedEnd: number;
  }>;
}

interface ExtractedHost {
  readonly index: number;
  readonly highlightedIds: readonly string[];
  readonly hasPos: boolean;
  readonly start: number;
  readonly end: number;
}

interface SplittableHostInfo {
  readonly hostIndex: number;
  readonly totalLen: number;
  readonly anchorEnds: Readonly<Record<string, number>>;
}

interface ExpectedCommentAnchor {
  readonly id: string;
  readonly rawStart: number;
  readonly rawEnd: number;
}

function mapRawRangeFromAstRuns(
  runs: ReadonlyArray<{
    readonly renderedStart: number;
    readonly renderedEnd: number;
    readonly rawStart?: number;
    readonly rawEnd?: number;
  }>,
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

function resolveCommentOwnersByHost(
  hosts: readonly ExtractedHost[],
  expectedAnchors: readonly ExpectedCommentAnchor[],
): { readonly idsByHost: Record<string, string[]>; readonly unownedIds: string[] } {
  const idsByHost: Record<string, string[]> = {};
  const unownedIds: string[] = [];
  const assign = (hostIndex: number, id: string) => {
    const key = String(hostIndex);
    const list = idsByHost[key];
    if (list) list.push(id);
    else idsByHost[key] = [id];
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
        blockHasHighlightedSpan: host.highlightedIds.includes(anchor.id),
        blockHasPos: host.hasPos,
        blockRawStart: host.start,
        blockRawEnd: host.end,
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
          start: csNormalizeRawOffsetForLf(rawSourceInput, range.start),
          end: csNormalizeRawOffsetForLf(rawSourceInput, range.end),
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

  const initialTreeJson = encodeMbtSentinelJson(tree);
  const extracted = unshieldLoneSurrogatesInValue(
    JSON.parse(csExtractRunsAndCodeSpansJson(initialTreeJson, normalizedRawSource)) as ExtractedRunData,
  );
  const renderedText = extracted.renderedText;
  const totalRendered = renderedText.length;

  const codeInnerSpans = new Map<number, { readonly start: number; readonly end: number }>();
  for (const elem of extracted.codeElems) {
    const inner = commentInlineCodeRawSpan(elem.elStart, elem.elEnd, elem.ticks);
    if (inner.valid) {
      codeInnerSpans.set(elem.id, { start: inner.innerStart, end: inner.innerEnd });
    }
  }

  const visibleRuns = extracted.runs.map((run) => {
    const codeSpan = run.codeElemId >= 0 ? codeInnerSpans.get(run.codeElemId) : undefined;
    const inheritedStart = codeSpan ? codeSpan.start : run.hasInheritedRaw ? run.inheritedStart : undefined;
    const inheritedEnd = codeSpan ? codeSpan.end : run.hasInheritedRaw ? run.inheritedEnd : undefined;
    const rawStart = run.hasOwnPos ? run.ownStart : inheritedStart;
    const rawEnd = run.hasOwnPos ? run.ownEnd : inheritedEnd;
    const hasRaw = rawStart !== undefined && rawEnd !== undefined && rawEnd >= rawStart;
    return {
      renderedStart: run.renderedStart,
      renderedEnd: run.renderedEnd,
      ...(hasRaw ? { rawStart, rawEnd } : {}),
    };
  });
  const hasAstPositions = visibleRuns.some((run) => run.rawStart !== undefined && run.rawEnd !== undefined);

  const mappedRanges: CollaborativeSelectionRange[] = [];
  if (totalRendered > 0) {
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
  }

  if (mappedRanges.length === 0 && expectedAnchors.length === 0) {
    return false;
  }

  const wrapRes = csWrapSelectionsAndCollectHostsJson(
    initialTreeJson,
    encodeMbtSentinelJson(mappedRanges),
  );
  let finalTreeJson = wrapRes.treeJson;

  if (expectedAnchors.length > 0) {
    const hosts = unshieldLoneSurrogatesInValue(JSON.parse(wrapRes.hostsJson) as ExtractedHost[]);
    const { idsByHost, unownedIds } = resolveCommentOwnersByHost(hosts, expectedAnchors);
    const idsByHostJson = encodeMbtSentinelJson(idsByHost);
    const splitPlans: Record<string, { splitBuckets: Record<string, string[]>; afterIds: string[] }> = {};

    if (options?.visualLineBreaks && options.visualLineBreaks.size > 0) {
      const splittable = unshieldLoneSurrogatesInValue(
        JSON.parse(csCollectSplittableHostAnchorEndsJson(finalTreeJson, idsByHostJson)) as SplittableHostInfo[],
      );
      for (const info of splittable) {
        const fresh = idsByHost[String(info.hostIndex)] ?? [];
        const splitBuckets: Record<string, string[]> = {};
        const afterIds: string[] = [];
        for (const id of fresh) {
          const measuredLineEnd = options.visualLineBreaks.get(id);
          const anchorEnd = info.anchorEnds[id];
          const decision = commentVisualLineSlotPos({
            canSplitBlock: measuredLineEnd !== undefined && anchorEnd !== undefined,
            anchorEndPos: anchorEnd ?? 0,
            lineEndPos: measuredLineEnd ?? info.totalLen,
            blockEndPos: info.totalLen,
            blockAfterPos: info.totalLen,
          });
          if (decision.splitInline) {
            const key = String(decision.slotPos);
            const list = splitBuckets[key];
            if (list) list.push(id);
            else splitBuckets[key] = [id];
          } else {
            afterIds.push(id);
          }
        }
        splitPlans[String(info.hostIndex)] = { splitBuckets, afterIds };
      }
    }

    finalTreeJson = csEmitInlineCommentSlotsJson(
      finalTreeJson,
      idsByHostJson,
      encodeMbtSentinelJson(unownedIds),
      encodeMbtSentinelJson(splitPlans),
    );
  }

  const updatedTree = unshieldLoneSurrogatesInValue(JSON.parse(finalTreeJson) as SelectionHastNode);
  if (Array.isArray(updatedTree.children)) {
    tree.children = updatedTree.children;
  }
  return wrapRes.highlighted || expectedAnchors.length > 0;
}
