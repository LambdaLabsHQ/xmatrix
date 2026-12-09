import type { PageDocument, PageEditGlimpse, PageEditSegment, PageResultKind } from "@xmatrix/protocol";
import type { MemoryWindowActivity } from "./memory-activity-model";

export interface CompactDiffSegment {
  readonly text: string;
  readonly change?: PageEditSegment["change"];
  readonly elided?: boolean;
  readonly elidedChars?: number;
}

export interface CompactChangedSegmentsOptions {
  readonly minLineChars?: number;
  readonly leadContext?: number;
  readonly tailContext?: number;
  readonly bridgeSide?: number;
  readonly minSavedChars?: number;
}

const DEFAULT_MIN_LINE_CHARS = 96;
const DEFAULT_LEAD_CONTEXT = 24;
const DEFAULT_TAIL_CONTEXT = 24;
const DEFAULT_BRIDGE_SIDE = 16;
const DEFAULT_MIN_SAVED_CHARS = 22;
const FOLD_REMOVED_MIN_CHARS = 120;
const SUMMARY_AWAIT_WINDOW_MS = 45_000;

const ASCII_WORD = /[A-Za-z0-9_]/u;
const ENTITY_REF = /(?:channel|page):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:#[\p{L}\p{N}_-]+)?/giu;

function entityRefSpans(chars: readonly string[]): Array<{ start: number; end: number }> {
  const text = chars.join("");
  if (!text.includes(":")) return [];
  const spans: Array<{ start: number; end: number }> = [];
  for (const match of text.matchAll(ENTITY_REF)) {
    const prefix = text.slice(0, match.index!);
    const start = Array.from(prefix).length;
    const end = start + Array.from(match[0]).length;
    spans.push({ start, end });
  }
  return spans;
}

function sliceLeadingTail(chars: readonly string[], keep: number): { kept: string; elided: number } {
  let start = Math.max(0, chars.length - keep);
  for (const span of entityRefSpans(chars)) {
    if (start > span.start && start < span.end) {
      start = span.end;
      break;
    }
  }
  // Avoid cutting an ASCII identifier/word in half when snapping slightly right stays meaningful.
  if (start > 0 && start < chars.length && ASCII_WORD.test(chars[start - 1]!) && ASCII_WORD.test(chars[start]!)) {
    let forward = start;
    while (forward < chars.length - 6 && ASCII_WORD.test(chars[forward]!)) forward += 1;
    if (forward < chars.length - 6) start = forward;
  }
  return { kept: chars.slice(start).join(""), elided: start };
}

function sliceTrailingHead(chars: readonly string[], keep: number): { kept: string; elided: number } {
  let end = Math.min(chars.length, keep);
  for (const span of entityRefSpans(chars)) {
    if (end > span.start && end < span.end) {
      end = span.start;
      break;
    }
  }
  if (end < chars.length && end > 6 && ASCII_WORD.test(chars[end - 1]!) && ASCII_WORD.test(chars[end]!)) {
    let back = end;
    while (back > 6 && ASCII_WORD.test(chars[back - 1]!)) back -= 1;
    if (back > 6) end = back;
  }
  return { kept: chars.slice(0, end).join(""), elided: chars.length - end };
}

/** Keeps a short bullet topic label (e.g. `当前现状：`) before an elided leading stretch. */
function topicPrefixLength(chars: readonly string[]): number {
  const limit = Math.min(chars.length, 26);
  for (let i = 2; i < limit; i++) {
    if (chars[i] === "：" || chars[i] === ":") return i + 1;
  }
  return 0;
}

/**
 * Compacts long unchanged stretches inside a `kind === "changed"` diff line while preserving
 * surrounding context around every edit. Short lines are returned unchanged.
 */
export function compactChangedSegments(
  segments: readonly PageEditSegment[],
  options: CompactChangedSegmentsOptions = {},
): { readonly segments: readonly CompactDiffSegment[]; readonly elidedChars: number } {
  const minLineChars = options.minLineChars ?? DEFAULT_MIN_LINE_CHARS;
  const leadContext = options.leadContext ?? DEFAULT_LEAD_CONTEXT;
  const tailContext = options.tailContext ?? DEFAULT_TAIL_CONTEXT;
  const bridgeSide = options.bridgeSide ?? DEFAULT_BRIDGE_SIDE;
  const minSavedChars = options.minSavedChars ?? DEFAULT_MIN_SAVED_CHARS;

  let totalChars = 0;
  let firstChange = -1;
  let lastChange = -1;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    totalChars += [...seg.text].length;
    if (seg.change) {
      if (firstChange === -1) firstChange = i;
      lastChange = i;
    }
  }

  if (firstChange === -1 || totalChars < minLineChars) {
    return {
      segments: segments.map((seg) => (seg.change ? { text: seg.text, change: seg.change } : { text: seg.text })),
      elidedChars: 0,
    };
  }

  const out: CompactDiffSegment[] = [];
  let elidedChars = 0;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    if (seg.change) {
      out.push({ text: seg.text, change: seg.change });
      continue;
    }
    const chars = [...seg.text];
    if (i < firstChange) {
      const prefixLen = topicPrefixLength(chars);
      const keepTopic = prefixLen > 0 && chars.length - prefixLen - leadContext >= minSavedChars;
      const bodyChars = keepTopic ? chars.slice(prefixLen) : chars;
      if (bodyChars.length > leadContext + minSavedChars) {
        const tail = sliceLeadingTail(bodyChars, leadContext);
        if (tail.elided >= minSavedChars) {
          if (keepTopic) out.push({ text: chars.slice(0, prefixLen).join("") });
          out.push({ text: "…", elided: true, elidedChars: tail.elided });
          if (tail.kept) out.push({ text: tail.kept });
          elidedChars += tail.elided;
          continue;
        }
      }
      out.push({ text: seg.text });
    } else if (i > lastChange) {
      if (chars.length > tailContext + minSavedChars) {
        const head = sliceTrailingHead(chars, tailContext);
        if (head.elided >= minSavedChars) {
          if (head.kept) out.push({ text: head.kept });
          out.push({ text: "…", elided: true, elidedChars: head.elided });
          elidedChars += head.elided;
          continue;
        }
      }
      out.push({ text: seg.text });
    } else {
      if (chars.length > bridgeSide * 2 + minSavedChars) {
        const head = sliceTrailingHead(chars, bridgeSide);
        const tail = sliceLeadingTail(chars, bridgeSide);
        const middleElided = chars.length - [...head.kept].length - [...tail.kept].length;
        if (middleElided >= minSavedChars) {
          if (head.kept) out.push({ text: head.kept });
          out.push({ text: "…", elided: true, elidedChars: middleElided });
          if (tail.kept) out.push({ text: tail.kept });
          elidedChars += middleElided;
          continue;
        }
      }
      out.push({ text: seg.text });
    }
  }

  return { segments: out, elidedChars };
}

export function glimpsePlainText(segments: readonly PageEditSegment[]): string {
  return segments.map((seg) => seg.text).join("");
}

export function shouldFoldRemovedGlimpse(glimpse: PageEditGlimpse): boolean {
  if (glimpse.kind !== "removed") return false;
  return [...glimpsePlainText(glimpse.segments)].length >= FOLD_REMOVED_MIN_CHARS;
}

export function formatFoldedTextPreview(text: string, maxChars = 40): string {
  const clean = text.replace(/\s+/gu, " ").trim();
  const chars = [...clean];
  if (chars.length <= maxChars) return clean;
  return `${chars.slice(0, maxChars).join("").trimEnd()}…`;
}

export interface MemoryResultKindMeta {
  readonly label: string;
  readonly pillClass: string;
}

export const MEMORY_RESULT_KIND_META: Readonly<Record<PageResultKind, MemoryResultKindMeta>> = {
  shipped: {
    label: "Shipped",
    pillClass: "bg-[oklch(0.62_0.14_148/0.14)] text-[oklch(0.34_0.12_148)]",
  },
  fixed: {
    label: "Fixed",
    pillClass: "bg-[oklch(0.62_0.14_148/0.14)] text-[oklch(0.34_0.12_148)]",
  },
  decided: {
    label: "Decided",
    pillClass: "bg-[color-mix(in_oklch,var(--foreground)_8%,transparent)] text-foreground",
  },
  number: {
    label: "Number",
    pillClass: "bg-[oklch(0.55_0.12_255/0.14)] text-[oklch(0.40_0.11_255)]",
  },
  problem: {
    label: "Problem",
    pillClass: "bg-[oklch(0.58_0.17_24/0.13)] text-[oklch(0.45_0.165_24)]",
  },
};

/**
 * Whether an `"updated"` Memory card should briefly refetch to pick up the asynchronous
 * Hub `page-summary` change result for a freshly committed revision.
 */
export function shouldAwaitRevisionSummary(
  doc: Pick<PageDocument, "headRevision" | "summary" | "revisionInfo"> | null | undefined,
  activity: MemoryWindowActivity,
  nowMs = Date.now(),
): boolean {
  if (activity !== "updated" || !doc) return false;
  if (doc.revisionInfo?.result) return false;
  if ((doc.summary?.revision ?? 0) >= doc.headRevision) return false;
  const createdMs = Date.parse(doc.revisionInfo?.createdAt ?? "");
  if (!Number.isFinite(createdMs)) return false;
  const ageMs = nowMs - createdMs;
  return ageMs >= -5_000 && ageMs < SUMMARY_AWAIT_WINDOW_MS;
}
