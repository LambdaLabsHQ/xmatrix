import {
  listPageNornRunNamesFromBlocksJson,
  measurePageWriteBudgetFromSizesJson,
  normalizePageMarkdownLf,
  pageProseLengthInRangeFromBlocksJson,
  splitPageMarkdownToBlocksJson,
} from "#mbt/page_presence_contracts";
import { trimOuterChar } from "@xmatrix/core-mbt";
import { parseMarkdown } from "./markdown.js";
import { pageBlocks, pageSection } from "./page-markdown.js";
import { nornFactsBlock, nornLibBlock, nornRunBlock } from "./pages.js";

/**
 * Phase 3a pure Page Markdown `split -> reassemble` blockizer
 * (design page `bdc4bf6c` r32 §2.4 / §3).
 */

export type PageBlockNornKind = "run" | "lib" | "facts";

export interface PageMarkdownBlock {
  index: number;
  nodeType: string;
  body: string;
  depth: number;
  headingSlug: string | null;
  sectionSlug: string;
  nornKind: PageBlockNornKind | null;
  nornName: string | null;
  start: number;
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

function splitPageMarkdownRawJson(normalized: string): string {
  if (!normalized.trim()) return "[]";
  const root = parseMarkdown(normalized) as { children?: PositionedMdastNode[] };
  const children = (root.children ?? []).map((node) => {
    const norn = classifyNornCodeNode(node);
    return {
      type: node.type ?? "unknown",
      depth: node.depth,
      start: node.position?.start?.offset,
      end: node.position?.end?.offset,
      ...(norn.nornKind ? { nornKind: norn.nornKind, nornName: norn.nornName } : {}),
    };
  });
  const sections = pageBlocks(normalized);
  return splitPageMarkdownToBlocksJson(
    normalized,
    JSON.stringify(children),
    JSON.stringify(sections),
  );
}

/**
 * Split a Page's Markdown into ordered top-level blocks.
 */
export function splitPageMarkdownToBlocks(markdown: string): PageMarkdownBlock[] {
  const normalized = normalizePageMarkdownLf(markdown);
  return JSON.parse(splitPageMarkdownRawJson(normalized)) as PageMarkdownBlock[];
}

/**
 * Reassemble a Page's Markdown purely from ordered block bodies (zero hidden
 * separator metadata). Empty block lists reassemble to `""`.
 */
export function reassemblePageMarkdownFromBlocks(
  blocks: readonly Pick<PageMarkdownBlock, "body">[],
): string {
  const bodies = blocks
    .map((block) => trimOuterChar(normalizePageMarkdownLf(block.body), "\n"))
    .filter((body) => body.trim().length > 0);
  if (bodies.length === 0) return "";
  return `${bodies.join("\n\n")}\n`;
}

/** Unique names of top-level `norn run` fences still present in Page Markdown. */
export function listPageNornRunNames(markdown: string): string[] {
  const normalized = normalizePageMarkdownLf(markdown);
  return listPageNornRunNamesFromBlocksJson(splitPageMarkdownRawJson(normalized));
}

/**
 * Removes top-level `norn run` fences whose names are in `names`.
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
  const normalized = normalizePageMarkdownLf(markdown);
  return pageProseLengthInRangeFromBlocksJson(
    splitPageMarkdownRawJson(normalized),
    normalized.length,
    start,
    end,
  );
}

export interface PageSectionProseSize {
  readonly id: string;
  readonly title: string;
  readonly chars: number;
}

export function pageSectionProseSizes(markdown: string): PageSectionProseSize[] {
  const normalized = normalizePageMarkdownLf(markdown);
  const blocks = pageBlocks(normalized);
  const nonH1Depths = blocks.filter((block) => block.depth >= 2).map((block) => block.depth);
  if (nonH1Depths.length === 0) return [];
  const targetDepth = nonH1Depths.includes(2) ? 2 : Math.min(...nonH1Depths);
  const splitJson = splitPageMarkdownRawJson(normalized);
  const out: PageSectionProseSize[] = [];
  for (const block of blocks) {
    if (block.depth !== targetDepth) continue;
    const section = pageSection(normalized, block.id);
    if (!section) continue;
    out.push({
      id: block.id,
      title: block.title,
      chars: pageProseLengthInRangeFromBlocksJson(splitJson, normalized.length, section.start, section.end),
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
  return JSON.parse(
    measurePageWriteBudgetFromSizesJson(
      pageProseLengthInRange(before),
      pageProseLengthInRange(after),
      JSON.stringify(pageSectionProseSizes(before)),
      JSON.stringify(pageSectionProseSizes(after)),
    ),
  ) as PageWriteBudgetMeasurement;
}
