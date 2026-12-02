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

export interface CollaborativeSelectionRange {
  readonly start: number;
  readonly end: number;
  readonly color: string;
  readonly actorId?: string;
  readonly actorKind?: "agent" | "user";
  readonly label?: string;
}

export interface NormalizedSelectionOffsets {
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

export interface SelectionHastNode {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: SelectionHastNode[];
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
          const slice = text.slice(segStart - nodeStart, segEnd - nodeStart);
          const covering = overlapping.filter((range) => range.start <= segStart && range.end >= segEnd);
          if (covering.length === 0) {
            nextChildren.push({ type: "text", value: slice });
            continue;
          }
          // Layer translucent spans cleanly when multiple collaborators overlap; top-most wins metadata.
          let wrapped: SelectionHastNode = { type: "text", value: slice };
          for (const range of covering) {
            wrapped = {
              type: "element",
              tagName: "span",
              properties: {
                className: ["app-collaborative-selection"],
                dataCollaborativeSelection: "true",
                dataSelectionColor: range.color,
                ...(range.actorId ? { dataSelectionActorId: range.actorId } : {}),
                ...(range.actorKind ? { dataSelectionActorKind: range.actorKind } : {}),
                ...(range.label ? { dataSelectionLabel: range.label } : {}),
                style: `background-color: ${collaborativeSelectionBackground(range.color)}; border-radius: 2px;`,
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
