import type {
  PageDiffJsonNode,
  PageDocument,
  PageResultKind,
  PageRichDiffEntry,
} from "@xmatrix/protocol";
import type { MemoryWindowActivity } from "./memory-activity-model";

export interface CompactRichDiffOptions {
  readonly minLineChars?: number;
  readonly leadContext?: number;
  readonly tailContext?: number;
  readonly bridgeSide?: number;
  readonly minSavedChars?: number;
}

const DEFAULT_MIN_LINE_CHARS = 120;
const DEFAULT_LEAD_CONTEXT = 28;
const DEFAULT_TAIL_CONTEXT = 28;
const DEFAULT_BRIDGE_SIDE = 18;
const DEFAULT_MIN_SAVED_CHARS = 26;
const FOLD_REMOVED_MIN_CHARS = 120;
const SUMMARY_AWAIT_WINDOW_MS = 45_000;

const ASCII_WORD = /[A-Za-z0-9_]/u;
const ENTITY_REF = /(?:channel|page):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:#[\p{L}\p{N}_-]+)?/giu;
const TEXTBLOCK_TYPES = new Set(["paragraph", "heading", "table_cell", "table_header"]);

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

function isChangedInline(node: PageDiffJsonNode): boolean {
  return Boolean(node.marks?.some((mark) => mark.type === "inserted" || mark.type === "deleted"));
}

function isAtomicInline(node: PageDiffJsonNode): boolean {
  if (node.type !== "text") return true;
  return Boolean(node.marks?.some((mark) => mark.type === "code" || mark.type === "link"));
}

function inlineNodeCharLength(node: PageDiffJsonNode): number {
  if (node.type === "text") return [...(node.text ?? "")].length;
  if (node.type === "markdown_inline") return [...(typeof node.attrs?.source === "string" ? node.attrs.source : "")].length;
  return 1;
}

function inlineNodesCharLength(nodes: readonly PageDiffJsonNode[]): number {
  let total = 0;
  for (const node of nodes) total += inlineNodeCharLength(node);
  return total;
}

/** Keeps the first `limit` characters from a sequence of rich inline nodes without splitting atomic code/link nodes. */
function takeInlinePrefix(
  nodes: readonly PageDiffJsonNode[],
  limit: number,
  allowExactTopicBreak = false,
): { readonly kept: PageDiffJsonNode[]; readonly consumed: number } {
  const kept: PageDiffJsonNode[] = [];
  let remaining = limit;
  let consumed = 0;
  for (const node of nodes) {
    if (remaining <= 0) break;
    const len = inlineNodeCharLength(node);
    if (len <= remaining) {
      kept.push(node);
      remaining -= len;
      consumed += len;
      continue;
    }
    if (node.type === "text" && (!isAtomicInline(node) || allowExactTopicBreak)) {
      const chars = [...(node.text ?? "")];
      const sliced = allowExactTopicBreak
        ? { kept: chars.slice(0, remaining).join("") }
        : sliceTrailingHead(chars, remaining);
      if (sliced.kept) {
        kept.push({ ...node, text: sliced.kept });
        consumed += [...sliced.kept].length;
      }
      break;
    }
    // Atomic inline (code/link): keep whole if close to budget, otherwise stop before it.
    if (consumed === 0 && len <= remaining + 12) {
      kept.push(node);
      consumed += len;
    }
    break;
  }
  return { kept, consumed };
}

/** Keeps the last `limit` characters from a sequence of rich inline nodes without splitting atomic code/link nodes. */
function takeInlineSuffix(
  nodes: readonly PageDiffJsonNode[],
  limit: number,
): { readonly kept: PageDiffJsonNode[]; readonly consumed: number } {
  const rev: PageDiffJsonNode[] = [];
  let remaining = limit;
  let consumed = 0;
  for (let i = nodes.length - 1; i >= 0; i--) {
    if (remaining <= 0) break;
    const node = nodes[i]!;
    const len = inlineNodeCharLength(node);
    if (len <= remaining) {
      rev.push(node);
      remaining -= len;
      consumed += len;
      continue;
    }
    if (node.type === "text" && !isAtomicInline(node)) {
      const chars = [...(node.text ?? "")];
      const sliced = sliceLeadingTail(chars, remaining);
      if (sliced.kept) {
        rev.push({ ...node, text: sliced.kept });
        consumed += [...sliced.kept].length;
      }
      break;
    }
    if (consumed === 0 && len <= remaining + 12) {
      rev.push(node);
      consumed += len;
    }
    break;
  }
  rev.reverse();
  return { kept: rev, consumed };
}

/** Finds a short topic label length (up to first `：` / `:`) across rich inline nodes. */
function topicPrefixLengthInNodes(nodes: readonly PageDiffJsonNode[]): number {
  let offset = 0;
  for (const node of nodes) {
    if (offset >= 28) return 0;
    if (node.type !== "text") {
      offset += inlineNodeCharLength(node);
      continue;
    }
    const chars = [...(node.text ?? "")];
    for (let i = 0; i < chars.length && offset + i < 28; i++) {
      if (offset + i >= 2 && (chars[i] === "：" || chars[i] === ":")) {
        return offset + i + 1;
      }
    }
    offset += chars.length;
  }
  return 0;
}

function compactInlineContent(
  nodes: readonly PageDiffJsonNode[],
  opts: Required<CompactRichDiffOptions>,
): { readonly content: PageDiffJsonNode[]; readonly elidedChars: number } {
  let totalChars = 0;
  let hasChanged = false;
  for (const node of nodes) {
    totalChars += inlineNodeCharLength(node);
    if (isChangedInline(node)) hasChanged = true;
  }
  if (!hasChanged || totalChars < opts.minLineChars) {
    return { content: [...nodes], elidedChars: 0 };
  }

  // Group contiguous runs of unchanged vs changed inline nodes.
  type Run = { readonly changed: boolean; readonly nodes: PageDiffJsonNode[] };
  const runs: Run[] = [];
  for (const node of nodes) {
    const changed = isChangedInline(node);
    const last = runs.at(-1);
    if (last && last.changed === changed) last.nodes.push(node);
    else runs.push({ changed, nodes: [node] });
  }

  const firstChangedRun = runs.findIndex((run) => run.changed);
  let lastChangedRun = -1;
  for (let i = runs.length - 1; i >= 0; i--) {
    if (runs[i]!.changed) {
      lastChangedRun = i;
      break;
    }
  }

  const out: PageDiffJsonNode[] = [];
  let elidedChars = 0;

  for (let i = 0; i < runs.length; i++) {
    const run = runs[i]!;
    if (run.changed) {
      out.push(...run.nodes);
      continue;
    }
    const runLen = inlineNodesCharLength(run.nodes);

    if (i < firstChangedRun) {
      const topicLen = topicPrefixLengthInNodes(run.nodes);
      const keepTopic = topicLen > 0 && runLen - topicLen - opts.leadContext >= opts.minSavedChars;
      if (keepTopic) {
        const topic = takeInlinePrefix(run.nodes, topicLen, true);
        const tail = takeInlineSuffix(run.nodes, opts.leadContext);
        const saved = runLen - topic.consumed - tail.consumed;
        if (saved >= opts.minSavedChars) {
          out.push(...topic.kept, { type: "diff_elided", attrs: { chars: saved } }, ...tail.kept);
          elidedChars += saved;
          continue;
        }
      } else if (runLen > opts.leadContext + opts.minSavedChars) {
        const tail = takeInlineSuffix(run.nodes, opts.leadContext);
        const saved = runLen - tail.consumed;
        if (saved >= opts.minSavedChars) {
          out.push({ type: "diff_elided", attrs: { chars: saved } }, ...tail.kept);
          elidedChars += saved;
          continue;
        }
      }
      out.push(...run.nodes);
    } else if (i > lastChangedRun) {
      if (runLen > opts.tailContext + opts.minSavedChars) {
        const head = takeInlinePrefix(run.nodes, opts.tailContext);
        const saved = runLen - head.consumed;
        if (saved >= opts.minSavedChars) {
          out.push(...head.kept, { type: "diff_elided", attrs: { chars: saved } });
          elidedChars += saved;
          continue;
        }
      }
      out.push(...run.nodes);
    } else {
      if (runLen > opts.bridgeSide * 2 + opts.minSavedChars) {
        const head = takeInlinePrefix(run.nodes, opts.bridgeSide);
        const tail = takeInlineSuffix(run.nodes, opts.bridgeSide);
        const saved = runLen - head.consumed - tail.consumed;
        if (saved >= opts.minSavedChars) {
          out.push(...head.kept, { type: "diff_elided", attrs: { chars: saved } }, ...tail.kept);
          elidedChars += saved;
          continue;
        }
      }
      out.push(...run.nodes);
    }
  }

  return { content: out, elidedChars };
}

/**
 * Compacts long unchanged stretches inside edited rich-text diff blocks while preserving all
 * inline formatting (`strong`, `em`, `code`, `link`, `strike`) and never slicing through inline
 * code, links, or `page:`/`channel:` references.
 */
export function compactRichDiffDoc(
  doc: PageDiffJsonNode,
  options: CompactRichDiffOptions = {},
): { readonly doc: PageDiffJsonNode; readonly elidedChars: number } {
  const opts: Required<CompactRichDiffOptions> = {
    minLineChars: options.minLineChars ?? DEFAULT_MIN_LINE_CHARS,
    leadContext: options.leadContext ?? DEFAULT_LEAD_CONTEXT,
    tailContext: options.tailContext ?? DEFAULT_TAIL_CONTEXT,
    bridgeSide: options.bridgeSide ?? DEFAULT_BRIDGE_SIDE,
    minSavedChars: options.minSavedChars ?? DEFAULT_MIN_SAVED_CHARS,
  };
  let totalElided = 0;
  const walk = (node: PageDiffJsonNode): PageDiffJsonNode => {
    if (!node.content?.length) return node;
    if (TEXTBLOCK_TYPES.has(node.type)) {
      const compacted = compactInlineContent(node.content, opts);
      totalElided += compacted.elidedChars;
      return compacted.elidedChars > 0 ? { ...node, content: compacted.content } : node;
    }
    let changed = false;
    const nextContent = node.content.map((child) => {
      const next = walk(child);
      if (next !== child) changed = true;
      return next;
    });
    return changed ? { ...node, content: nextContent } : node;
  };
  const nextDoc = walk(doc);
  return { doc: nextDoc, elidedChars: totalElided };
}

function firstPreviewInlineNodes(node: PageDiffJsonNode): PageDiffJsonNode[] | null {
  if (TEXTBLOCK_TYPES.has(node.type) && node.content?.length) {
    return node.content;
  }
  if (node.type === "code_block") {
    const raw = (node.content ?? []).map((child) => child.text ?? "").join("");
    const firstLine = raw.split("\n").map((line) => line.trim()).find(Boolean) ?? "";
    return firstLine ? [{ type: "text", text: firstLine, marks: [{ type: "code" }] }] : null;
  }
  if (node.type === "table") {
    const rows = node.content ?? [];
    const targetRow = rows.find((row, idx) => idx > 0 && row.content?.some((cell) => Boolean(cell.attrs?.change) || cell.content?.some(isChangedInline)))
      ?? rows[0];
    if (!targetRow?.content?.length) return null;
    const joined: PageDiffJsonNode[] = [];
    targetRow.content.forEach((cell, idx) => {
      if (!cell.content?.length) return;
      if (joined.length > 0 && idx > 0) joined.push({ type: "text", text: " · " });
      joined.push(...cell.content);
    });
    return joined.length ? joined : null;
  }
  for (const child of node.content ?? []) {
    const found = firstPreviewInlineNodes(child);
    if (found) return found;
  }
  return null;
}

/**
 * Produces a single-paragraph rich inline preview clipped to the first change (preserving bold,
 * inline code, links, `<ins>`, and `<del>`) for folded `PageEditCard` rows.
 */
export function clipRichDiffPreviewDoc(doc: PageDiffJsonNode, leadChars = 28): PageDiffJsonNode {
  const raw = firstPreviewInlineNodes(doc) ?? [];
  if (raw.length === 0) return { type: "doc", content: [{ type: "paragraph", content: [] }] };
  const firstChangeIdx = raw.findIndex(isChangedInline);
  if (firstChangeIdx <= 0) {
    return { type: "doc", content: [{ type: "paragraph", content: raw }] };
  }
  const leading = raw.slice(0, firstChangeIdx);
  const leadingLen = inlineNodesCharLength(leading);
  if (leadingLen <= leadChars) {
    return { type: "doc", content: [{ type: "paragraph", content: raw }] };
  }
  const tail = takeInlineSuffix(leading, leadChars);
  return {
    type: "doc",
    content: [{
      type: "paragraph",
      content: [{ type: "text", text: "…" }, ...tail.kept, ...raw.slice(firstChangeIdx)],
    }],
  };
}

export function shouldFoldRemovedRichDiff(entry: Pick<PageRichDiffEntry, "kind" | "plainText">): boolean {
  if (entry.kind !== "removed") return false;
  return [...entry.plainText].length >= FOLD_REMOVED_MIN_CHARS;
}

export function formatFoldedTextPreview(text: string, maxChars = 40): string {
  const clean = text.replace(/\s+/gu, " ").trim();
  const chars = [...clean];
  if (chars.length <= maxChars) return clean;
  return `${chars.slice(0, maxChars).join("").trimEnd()}…`;
}

interface MemoryResultKindMeta {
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
