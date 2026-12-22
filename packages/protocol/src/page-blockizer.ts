import { trimOuterChar } from "@xmatrix/core-mbt";
import { parseMarkdown } from "./markdown.js";
import { pageBlocks, pageSection } from "./page-markdown.js";
import { nornFactsBlock, nornLibBlock, nornRunBlock } from "./pages.js";

/**
 * Phase 3a pure Page Markdown `split -> reassemble` blockizer
 * (design page `bdc4bf6c` r32 §2.4 / §3).
 *
 * Splits a Page's Markdown into ordered top-level Markdown AST blocks so each
 * block can be stored as one `data.messages` row (`container_kind = 'page'`)
 * placed in `data.container_blocks`, and reassembles purely from ordered block
 * bodies without hidden inter-block metadata.
 */

export type PageBlockNornKind = "run" | "lib" | "facts";

export interface PageMarkdownBlock {
  /** 0-based order within the page. */
  index: number;
  /** Top-level mdast node type (`heading`, `paragraph`, `code`, `table`, `list`, `blockquote`, `thematicBreak`, `html`, `definition`, `footnoteDefinition`, or `raw`). */
  nodeType: string;
  /** Exact Markdown source slice of this top-level block (LF-normalized). */
  body: string;
  /** Heading depth 1..6 when this block is an ATX/Setext heading; 0 otherwise. */
  depth: number;
  /** Exact heading slug matching `pageBlocks`/`page_links.block_id` when this block is a heading; null otherwise. */
  headingSlug: string | null;
  /** Enclosing section heading slug ('' before the first heading), matching `pageBlockAt`. */
  sectionSlug: string;
  /** Present when this block is a top-level `norn run` / `norn lib` / `norn facts` fenced block. */
  nornKind: PageBlockNornKind | null;
  /** Program/library/fact-type identifier when `nornKind` is non-null. */
  nornName: string | null;
  /** Character start offset in LF-normalized input. */
  start: number;
  /** Character end offset in LF-normalized input. */
  end: number;
}

interface PositionedMdastNode {
  type?: string;
  depth?: number;
  lang?: string | null;
  meta?: string | null;
  position?: {
    start?: { offset?: number };
    end?: { offset?: number };
  };
}

function classifyNornCodeNode(node: PositionedMdastNode): {
  nornKind: PageBlockNornKind | null;
  nornName: string | null;
} {
  if (node.type !== "code") return { nornKind: null, nornName: null };
  const info = [node.lang, node.meta].filter(Boolean).join(" ");
  if (!info) return { nornKind: null, nornName: null };
  const run = nornRunBlock(info);
  if (run) return { nornKind: "run", nornName: run.name };
  const lib = nornLibBlock(info);
  if (lib) return { nornKind: "lib", nornName: lib.name };
  const facts = nornFactsBlock(info);
  if (facts) return { nornKind: "facts", nornName: facts.typeName };
  return { nornKind: null, nornName: null };
}

/**
 * Split a Page's Markdown into ordered top-level blocks.
 *
 * - Never splits inside fenced code blocks (including Norn blocks), tables,
 *   lists, or blockquotes.
 * - Preserves every non-whitespace byte (any uncovered gap becomes a verbatim
 *   `raw` block).
 * - Aligns heading slugs and enclosing section slugs with `pageBlocks(markdown)`.
 */
export function splitPageMarkdownToBlocks(markdown: string): PageMarkdownBlock[] {
  const normalized = markdown.replace(/\r\n?/gu, "\n");
  if (!normalized.trim()) return [];

  const root = parseMarkdown(normalized) as { children?: PositionedMdastNode[] };
  const children = root.children ?? [];
  const sections = pageBlocks(normalized);

  const headingByOffset = new Map<number, { id: string; depth: number }>();
  for (const section of sections) {
    if (section.depth > 0) {
      headingByOffset.set(section.start, { id: section.id, depth: section.depth });
    }
  }

  const enclosingSectionSlug = (offset: number): string => {
    let slug = "";
    for (const section of sections) {
      if (section.start <= offset) slug = section.id;
      else break;
    }
    return slug;
  };

  const blocks: PageMarkdownBlock[] = [];
  let cursor = 0;

  const pushRawGap = (from: number, to: number): void => {
    if (to <= from) return;
    const raw = normalized.slice(from, to);
    const trimmed = trimOuterChar(raw, "\n");
    if (!trimmed.trim()) return;
    const leadTrim = raw.length - raw.replace(/^\n+/gu, "").length;
    const start = from + leadTrim;
    const end = start + trimmed.length;
    blocks.push({
      index: blocks.length,
      nodeType: "raw",
      body: trimmed,
      depth: 0,
      headingSlug: null,
      sectionSlug: enclosingSectionSlug(start),
      nornKind: null,
      nornName: null,
      start,
      end,
    });
  };

  for (const node of children) {
    const start = node.position?.start?.offset;
    const end = node.position?.end?.offset;
    if (typeof start !== "number" || typeof end !== "number" || end < start) continue;

    if (start > cursor) pushRawGap(cursor, start);

    const body = normalized.slice(start, end);
    const matchedHeading = headingByOffset.get(start);
    const depth = node.type === "heading" ? (matchedHeading?.depth ?? node.depth ?? 1) : 0;
    const headingSlug = matchedHeading?.id ?? null;
    const { nornKind, nornName } = classifyNornCodeNode(node);

    blocks.push({
      index: blocks.length,
      nodeType: node.type ?? "unknown",
      body,
      depth,
      headingSlug,
      sectionSlug: headingSlug ?? enclosingSectionSlug(start),
      nornKind,
      nornName,
      start,
      end,
    });
    cursor = Math.max(cursor, end);
  }

  if (cursor < normalized.length) pushRawGap(cursor, normalized.length);
  return blocks;
}

/**
 * Reassemble a Page's Markdown purely from ordered block bodies (zero hidden
 * separator metadata). Empty block lists reassemble to `""`.
 */
export function reassemblePageMarkdownFromBlocks(
  blocks: readonly Pick<PageMarkdownBlock, "body">[],
): string {
  const bodies = blocks
    .map((block) => trimOuterChar(block.body.replace(/\r\n?/gu, "\n"), "\n"))
    .filter((body) => body.trim().length > 0);
  if (bodies.length === 0) return "";
  return `${bodies.join("\n\n")}\n`;
}

/** Unique names of top-level `norn run` fences still present in Page Markdown. */
export function listPageNornRunNames(markdown: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const block of splitPageMarkdownToBlocks(markdown)) {
    if (block.nornKind !== "run" || !block.nornName || seen.has(block.nornName)) continue;
    seen.add(block.nornName);
    names.push(block.nornName);
  }
  return names;
}

/**
 * Removes top-level `norn run` fences whose names are in `names`.
 * Used to strip spent one-shot programs from Memory after they complete or fail.
 * Running routines must not be passed in; callers re-verify program state first.
 */
export function removePageNornRunBlocks(
  markdown: string,
  names: ReadonlySet<string>,
): string {
  if (names.size === 0) return markdown;
  const blocks = splitPageMarkdownToBlocks(markdown);
  const kept = blocks.filter(
    (block) => !(block.nornKind === "run" && block.nornName && names.has(block.nornName)),
  );
  if (kept.length === blocks.length) return markdown;
  return reassemblePageMarkdownFromBlocks(kept);
}

/** Hard / soft Memory write budgets (prose chars with Norn fences excluded). */
export const PAGE_WRITE_BUDGET = {
  sectionHard: 15_000,
  sectionSoft: 8_000,
  pageHard: 32_000,
  pageSoft: 20_000,
  pageSignificantGrowth: 1_000,
} as const;

/** Prose character length in `[start, end)` excluding top-level Norn fences. */
export function pageProseLengthInRange(markdown: string, start = 0, end = markdown.length): number {
  const normalized = markdown.replace(/\r\n?/gu, "\n");
  const lo = Math.max(0, start);
  const hi = Math.min(normalized.length, end);
  if (hi <= lo) return 0;
  let total = 0;
  for (const block of splitPageMarkdownToBlocks(normalized)) {
    if (block.nornKind !== null) continue;
    const from = Math.max(block.start, lo);
    const to = Math.min(block.end, hi);
    if (to > from) total += to - from;
  }
  return total;
}

export interface PageSectionProseSize {
  readonly id: string;
  readonly title: string;
  readonly chars: number;
}

/**
 * Section prose sizes (Norn fences excluded).
 * Checks depth-2 (`##`) sections when present; for pages that skip `##` and
 * structure directly under shallower non-H1 headings (for example `#` + `###`),
 * checks the shallowest non-H1 heading depth so non-H2 pages cannot bypass
 * `PAGE_WRITE_BUDGET.sectionHard`. H1 (`#`) is still governed by `pageHard`.
 */
export function pageSectionProseSizes(markdown: string): PageSectionProseSize[] {
  const normalized = markdown.replace(/\r\n?/gu, "\n");
  const blocks = pageBlocks(normalized);
  const nonH1Depths = blocks.filter((block) => block.depth >= 2).map((block) => block.depth);
  if (nonH1Depths.length === 0) return [];
  const targetDepth = nonH1Depths.includes(2) ? 2 : Math.min(...nonH1Depths);
  const out: PageSectionProseSize[] = [];
  for (const block of blocks) {
    if (block.depth !== targetDepth) continue;
    const section = pageSection(normalized, block.id);
    if (!section) continue;
    out.push({
      id: block.id,
      title: block.title,
      chars: pageProseLengthInRange(normalized, section.start, section.end),
    });
  }
  return out;
}

export interface PageWriteBudgetMeasurement {
  readonly beforePageChars: number;
  readonly afterPageChars: number;
  readonly pageNetGrew: boolean;
  readonly pageAfterOverHard: boolean;
  readonly pageGrowthSignificant: boolean;
  readonly sectionHardGrowth: boolean;
  readonly softWarn: boolean;
  readonly hardSection?: { readonly id: string; readonly title: string; readonly before: number; readonly after: number };
  readonly softSections: readonly { readonly id: string; readonly title: string; readonly chars: number }[];
}

/** Compare before/after prose sizes for the agent write-budget gate. */
export function measurePageWriteBudget(before: string, after: string): PageWriteBudgetMeasurement {
  const beforePageChars = pageProseLengthInRange(before);
  const afterPageChars = pageProseLengthInRange(after);
  const pageNetGrew = afterPageChars > beforePageChars;
  const pageDelta = afterPageChars - beforePageChars;
  const beforeSections = new Map(pageSectionProseSizes(before).map((s) => [s.id, s]));
  const afterSections = pageSectionProseSizes(after);
  let sectionHardGrowth = false;
  let hardSection: PageWriteBudgetMeasurement["hardSection"];
  const softSections: { id: string; title: string; chars: number }[] = [];
  for (const section of afterSections) {
    const prior = beforeSections.get(section.id)?.chars ?? 0;
    const grew = section.chars > prior;
    if (grew && section.chars > PAGE_WRITE_BUDGET.sectionHard) {
      sectionHardGrowth = true;
      if (!hardSection || section.chars > hardSection.after) {
        hardSection = { id: section.id, title: section.title, before: prior, after: section.chars };
      }
    }
    if (grew && section.chars > PAGE_WRITE_BUDGET.sectionSoft) {
      softSections.push({ id: section.id, title: section.title, chars: section.chars });
    }
  }
  const pageAfterOverHard = afterPageChars > PAGE_WRITE_BUDGET.pageHard;
  const pageGrowthSignificant = pageDelta >= PAGE_WRITE_BUDGET.pageSignificantGrowth
    || softSections.some((s) => s.chars > PAGE_WRITE_BUDGET.sectionSoft);
  const softWarn = (pageNetGrew && afterPageChars > PAGE_WRITE_BUDGET.pageSoft)
    || softSections.length > 0;
  return {
    beforePageChars,
    afterPageChars,
    pageNetGrew,
    pageAfterOverHard,
    pageGrowthSignificant,
    sectionHardGrowth,
    softWarn,
    ...(hardSection ? { hardSection } : {}),
    softSections,
  };
}
