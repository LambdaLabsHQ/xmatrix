/**
 * Pure helpers for rendering Google Docs-style remote collaborator text selections
 * on Channel prose blocks and Pages documents:
 * - Highlights ONLY when `selectionStart < selectionEnd` (active range selection).
 * - Uses a ~22% translucent tint of the collaborator's cursor color so foreground
 *   text remains 100% opaque and crisp.
 * - Normal typing / appending (`selectionStart === selectionEnd` or omitted) produces
 *   zero highlight nodes.
 */

export const COLLABORATIVE_SELECTION_ALPHA = 0.22;
/** Softer translucent tint for transient Agent reading ("思考框选") highlights. */
export const READING_SELECTION_ALPHA = 0.15;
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
  /** `"reading"` uses the gentler 15% tint, `data-reading-selection="true"`, and smooth fade-out. */
  readonly kind?: "selection" | "reading";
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
 * 1:1 to raw Markdown offsets, keeping downstream `@mention` chip verification intact
 * across mid-block caret splits and reading/selection wrappers.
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

const SELECTION_SKIP_TAGS = new Set(["pre", "code", "svg", "math"]);

/**
 * Converts a collaborator's solid cursor color into a ~22% translucent selection
 * background fill while leaving foreground text opacity untouched.
 */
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

/**
 * Normalizes a `[start, end)` selection range. Strictly returns `null` unless
 * `start < end` after clamping, ensuring collapsed carets and normal typing emit
 * zero text highlights.
 */
export function normalizeSelectionRange(
  start: number | undefined,
  end: number | undefined,
  maxLength?: number,
): { readonly start: number; readonly end: number } | null {
  if (typeof start !== "number" || typeof end !== "number") return null;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  const floorStart = Math.max(0, Math.floor(start));
  const floorEnd = Math.max(0, Math.floor(end));
  if (floorStart >= floorEnd) return null;
  if (typeof maxLength === "number" && Number.isFinite(maxLength)) {
    const limit = Math.max(0, Math.floor(maxLength));
    const clampedStart = Math.min(floorStart, limit);
    const clampedEnd = Math.min(floorEnd, limit);
    if (clampedStart >= clampedEnd) return null;
    return { start: clampedStart, end: clampedEnd };
  }
  return { start: floorStart, end: floorEnd };
}

/**
 * Resolves the lifecycle phase of a transient reading selection (`visible` -> `fading` -> `expired`)
 * over its `~6s` dwell window. Under reduced motion, skips the fade tail and clears cleanly at expiry.
 */
export function resolveReadingSelectionPhase(
  elapsedMs: number,
  options?: {
    readonly durationMs?: number;
    readonly fadeMs?: number;
    readonly reducedMotion?: boolean;
  },
): "visible" | "fading" | "expired" {
  const durationMs = options?.durationMs ?? READING_SELECTION_DURATION_MS;
  const fadeMs = options?.fadeMs ?? READING_SELECTION_FADE_MS;
  if (elapsedMs < 0 || elapsedMs >= durationMs) return "expired";
  if (!options?.reducedMotion && fadeMs > 0 && elapsedMs >= Math.max(0, durationMs - fadeMs)) {
    return "fading";
  }
  return "visible";
}

const READING_MIN_CLAUSE_CHARS = 18;
const READING_MAX_CLAUSE_CHARS = 72;
const READING_SOFT_BREAK_PATTERN = /[。！？.!?;；\n]/u;
const READING_CLAUSE_BREAK_PATTERN = /[，,：:、—–-]/u;

function trimReadingSpan(text: string, rawStart: number, rawEnd: number): { readonly start: number; readonly end: number } | null {
  let start = Math.max(0, rawStart);
  let end = Math.min(text.length, rawEnd);
  while (start < end && /[\s*`_~#>]/u.test(text[start]!)) start += 1;
  while (end > start && /[\s*`_~]/u.test(text[end - 1]!)) end -= 1;
  return start < end ? { start, end } : null;
}

function findNonCodeProseSpan(body: string): { readonly start: number; readonly end: number } | null {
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
    const contentStart = lineStart + (prefixMatch ? prefixMatch[0].length : 0);
    const span = trimReadingSpan(body, contentStart, lineEnd);
    if (span) return span;
  }
  return null;
}

function clampReadingClause(
  body: string,
  clauseStart: number,
  clauseEnd: number,
  anchorStart?: number,
  anchorEnd?: number,
): { readonly start: number; readonly end: number } | null {
  const trimmed = trimReadingSpan(body, clauseStart, clauseEnd);
  if (!trimmed) return null;
  let { start, end } = trimmed;

  if (end - start <= READING_MAX_CLAUSE_CHARS) {
    // Even within 72 chars, stop at the first complete sentence boundary past 18 chars.
    for (let i = start + READING_MIN_CLAUSE_CHARS; i < end; i += 1) {
      if (READING_SOFT_BREAK_PATTERN.test(body[i]!)) {
        const candidateEnd = i + 1;
        if (anchorEnd === undefined || candidateEnd >= anchorEnd) {
          end = candidateEnd;
          break;
        }
      }
    }
    return trimReadingSpan(body, start, end);
  }

  // If anchored on a mention later in the line, center a crisp <=72 char window around it.
  if (anchorStart !== undefined && anchorEnd !== undefined && anchorEnd - start > READING_MAX_CLAUSE_CHARS) {
    start = Math.max(start, anchorStart - 24);
    while (start > trimmed.start && start < anchorStart && !/[\s，,。！？.!?;；]/u.test(body[start - 1]!)) {
      start += 1;
    }
  }

  const limit = Math.min(end, start + READING_MAX_CLAUSE_CHARS);
  let cut = limit;
  // Prefer a sentence or clause punctuation break between [start + 20, limit].
  let bestPunct = -1;
  for (let i = start + READING_MIN_CLAUSE_CHARS; i < limit; i += 1) {
    const ch = body[i]!;
    if (READING_SOFT_BREAK_PATTERN.test(ch)) {
      if (anchorEnd === undefined || i + 1 >= anchorEnd) {
        bestPunct = i + 1;
        break;
      }
    } else if (READING_CLAUSE_BREAK_PATTERN.test(ch) && (anchorEnd === undefined || i >= anchorEnd)) {
      bestPunct = i;
    }
  }
  if (bestPunct > start) {
    cut = bestPunct;
  } else if (cut < end && /[A-Za-z0-9]/u.test(body[cut - 1]!) && /[A-Za-z0-9]/u.test(body[cut]!)) {
    // Avoid slicing an ASCII word mid-token.
    const prevSpace = body.lastIndexOf(" ", cut);
    if (prevSpace >= start + READING_MIN_CLAUSE_CHARS && (anchorEnd === undefined || prevSpace >= anchorEnd)) {
      cut = prevSpace;
    }
  }
  return trimReadingSpan(body, start, cut);
}

/**
 * Extracts a restrained, human-like reading focus clause (~18–72 chars) from a block's
 * Markdown body for transient Agent `verb: "reading"` highlighting:
 * 1. Uses explicit `selectionStart < selectionEnd` when provided by the protocol.
 * 2. Otherwise prioritizes the sentence/clause containing `@actorName` (or base `@name`).
 * 3. Otherwise highlights the opening natural sentence/phrase (never plastering the whole block).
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
    const needles = baseName && baseName !== cleanActor
      ? [`@${cleanActor}`, `@${baseName}`]
      : [`@${cleanActor}`];
    const lowerBody = body.toLowerCase();
    for (const needle of needles) {
      const idx = lowerBody.indexOf(needle.toLowerCase());
      if (idx < 0) continue;
      const mentionEnd = idx + needle.length;
      let lineStart = body.lastIndexOf("\n", idx) + 1;
      let lineEnd = body.indexOf("\n", mentionEnd);
      if (lineEnd < 0) lineEnd = body.length;
      // Narrow to the sentence containing the mention inside that line.
      for (let i = idx - 1; i >= lineStart; i -= 1) {
        if (READING_SOFT_BREAK_PATTERN.test(body[i]!)) {
          lineStart = i + 1;
          break;
        }
      }
      for (let i = mentionEnd; i < lineEnd; i += 1) {
        if (READING_SOFT_BREAK_PATTERN.test(body[i]!)) {
          lineEnd = i + 1;
          break;
        }
      }
      const mentionSpan = clampReadingClause(body, lineStart, lineEnd, idx, mentionEnd);
      if (mentionSpan) return mentionSpan;
    }
  }

  const prose = findNonCodeProseSpan(body);
  if (!prose) return null;
  return clampReadingClause(body, prose.start, prose.end);
}

/**
 * Extracts valid optional `selectionStart` / `selectionEnd` offsets from a live WS
 * presence or block-draft payload. Returns `undefined` for collapsed or absent ranges.
 */
export function extractWorkingPresenceSelection(raw: unknown): NormalizedSelectionOffsets | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const candidate = raw as { selectionStart?: unknown; selectionEnd?: unknown };
  if (typeof candidate.selectionStart !== "number" || typeof candidate.selectionEnd !== "number") {
    return undefined;
  }
  const normalized = normalizeSelectionRange(candidate.selectionStart, candidate.selectionEnd);
  if (!normalized) return undefined;
  return { selectionStart: normalized.start, selectionEnd: normalized.end };
}

function collectVisibleText(node: SelectionHastNode, out: string[] = []): string {
  if (!Array.isArray(node.children)) return "";
  if (node.type === "element" && node.tagName && SELECTION_SKIP_TAGS.has(node.tagName)) return "";
  for (const child of node.children) {
    if (child.type === "text" && typeof child.value === "string") {
      out.push(child.value);
    } else {
      collectVisibleText(child, out);
    }
  }
  return out.join("");
}

/**
 * Wraps every rendered text slice covered by one or more non-empty remote
 * collaborator selections in a translucent cursor-colored `<span>` while keeping
 * foreground text 100% opaque and leaving unselected or empty ranges untouched.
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
  const renderedText = collectVisibleText(tree);
  const totalRendered = renderedText.length;
  if (totalRendered === 0) return false;

  const mappedRanges: CollaborativeSelectionRange[] = [];
  for (const selection of selections) {
    const validRaw = normalizeSelectionRange(selection.start, selection.end);
    if (!validRaw) continue;
    const mapped = options?.rawSource && options.mapRawRange
      ? options.mapRawRange(options.rawSource, renderedText, validRaw.start, validRaw.end)
      : validRaw;
    const clamped = normalizeSelectionRange(mapped.start, mapped.end, totalRendered);
    if (!clamped) continue;
    mappedRanges.push({
      ...selection,
      start: clamped.start,
      end: clamped.end,
    });
  }
  if (mappedRanges.length === 0) return false;

  let offset = 0;
  let highlighted = false;

  const visit = (node: SelectionHastNode) => {
    if (!Array.isArray(node.children)) return;
    if (node.type === "element" && node.tagName && SELECTION_SKIP_TAGS.has(node.tagName)) return;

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
          // Layer translucent spans cleanly when multiple collaborators overlap; top-most wins metadata.
          let wrapped: SelectionHastNode = sliceHastTextNode(child, text, localFrom, localTo);
          for (const range of covering) {
            const isReading = range.kind === "reading";
            const bg = isReading
              ? (range.fading ? "transparent" : collaborativeSelectionBackground(range.color, READING_SELECTION_ALPHA))
              : collaborativeSelectionBackground(range.color);
            const style = isReading
              ? `background-color: ${bg}; border-radius: 2px; transition: background-color ${READING_SELECTION_FADE_MS}ms ease-out;`
              : `background-color: ${bg}; border-radius: 2px;`;
            wrapped = {
              type: "element",
              tagName: "span",
              properties: {
                className: ["app-collaborative-selection"],
                dataCollaborativeSelection: "true",
                ...(isReading ? { dataReadingSelection: "true" } : {}),
                dataSelectionColor: range.color,
                ...(range.actorId ? { dataSelectionActorId: range.actorId } : {}),
                ...(range.actorKind ? { dataSelectionActorKind: range.actorKind } : {}),
                ...(range.label ? { dataSelectionLabel: range.label } : {}),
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
  return highlighted;
}
