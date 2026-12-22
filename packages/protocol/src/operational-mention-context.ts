import {
  canHaveMarkdownLiteralOrEmphasis,
  extractOperationalContextFromAstJson,
  isOperationalMentionStart as mbtIsOperationalMentionStart,
  literalMentionSourceOffsetsJson,
  mergeLaunchRangesOnlyJson,
  resolveAstCloseBoundaryPos,
  resolveAstOpenBoundaryPos,
} from "#mbt/page_presence_contracts";
import { launchValueRanges } from "./launch-condition-syntax.js";
import { parseMarkdown } from "./markdown.js";
import { decodeString } from "micromark-util-decode-string";
import { AGENT_NAME_SOURCE, createInstanceMentionScanner, existingInstanceMentionScanner, handoffInstanceMentionScanner, rebornInstanceMentionScanner } from "./agent-mention.js";
import {
  codePointBefore,
  isMentionBaseCloseBoundary,
  isMentionBaseOpenChar,
  isMentionBoundaryEmphasisChar,
  isMentionOpenBoundary,
} from "./mention-boundary.js";
import { INTERACTION_CONDITION_FIELDS_SOURCE } from "./message-interaction-grammar.js";

export interface NonOperationalMentionRange { start: number; end: number }

export interface OperationalMentionContext {
  readonly nonOperationalRanges: readonly NonOperationalMentionRange[];
  readonly emphasisOpenEdges: ReadonlyMap<number, number>;
  readonly emphasisCloseEdges: ReadonlyMap<number, number>;
}

interface ParsedContextPayload {
  nonOperationalRanges: NonOperationalMentionRange[];
  emphasisOpenEdges: Array<[number, number]>;
  emphasisCloseEdges: Array<[number, number]>;
}

function hydrateContext(rawJson: string): OperationalMentionContext {
  const parsed = JSON.parse(rawJson) as ParsedContextPayload;
  return {
    nonOperationalRanges: parsed.nonOperationalRanges,
    emphasisOpenEdges: new Map(parsed.emphasisOpenEdges),
    emphasisCloseEdges: new Map(parsed.emphasisCloseEdges),
  };
}

/** Parse the same Markdown/GFM contexts as the message renderer. Offsets refer
 * to the original UTF-16 string; no rewriting of paths or message text occurs.
 * Collects both non-operational literal ranges and transparent `strong` /
 * `emphasis` delimiter edges in a single AST pass.
 */
export function operationalMentionContext(body: string): OperationalMentionContext {
  if (!body) {
    return {
      nonOperationalRanges: [],
      emphasisOpenEdges: new Map(),
      emphasisCloseEdges: new Map(),
    };
  }
  const launchJson = JSON.stringify(launchValueRanges(body));
  if (!canHaveMarkdownLiteralOrEmphasis(body)) {
    return hydrateContext(mergeLaunchRangesOnlyJson(launchJson));
  }
  const root = parseMarkdown(body);
  return hydrateContext(extractOperationalContextFromAstJson(body, JSON.stringify(root), launchJson));
}

export function nonOperationalMentionRanges(body: string): NonOperationalMentionRange[] {
  return [...operationalMentionContext(body).nonOperationalRanges];
}

export function isOperationalMentionStart(start: number, ranges: readonly NonOperationalMentionRange[]): boolean {
  const starts = ranges.map((r) => r.start);
  const ends = ranges.map((r) => r.end);
  return mbtIsOperationalMentionStart(start, starts, ends);
}

function hasValidAstOpenBoundary(
  body: string,
  start: number,
  emphasisOpenEdges: ReadonlyMap<number, number>,
): boolean {
  const keys: number[] = [];
  const vals: number[] = [];
  for (const [k, v] of emphasisOpenEdges) {
    keys.push(k);
    vals.push(v);
  }
  const pos = resolveAstOpenBoundaryPos(body, start, keys, vals);
  if (pos < 0) return false;
  return pos === 0 || isMentionBaseOpenChar(codePointBefore(body, pos));
}

function hasValidAstCloseBoundary(
  body: string,
  end: number,
  emphasisCloseEdges: ReadonlyMap<number, number>,
): boolean {
  const keys: number[] = [];
  const vals: number[] = [];
  for (const [k, v] of emphasisCloseEdges) {
    keys.push(k);
    vals.push(v);
  }
  const pos = resolveAstCloseBoundaryPos(body, end, keys, vals);
  if (pos < 0) return false;
  return isMentionBaseCloseBoundary(body, pos);
}

export function isOperationalMentionSpan(
  body: string,
  start: number,
  end?: number,
  context?: OperationalMentionContext,
): boolean {
  const ctx = context ?? operationalMentionContext(body);
  if (!isOperationalMentionStart(start, ctx.nonOperationalRanges)) return false;
  if (!hasValidAstOpenBoundary(body, start, ctx.emphasisOpenEdges)) return false;
  if (end !== undefined && !hasValidAstCloseBoundary(body, end, ctx.emphasisCloseEdges)) return false;
  return true;
}

export function filterOperationalMentions<T extends { start: number; end?: number }>(
  body: string,
  matches: readonly T[],
  excludedRanges?: readonly NonOperationalMentionRange[],
): T[] {
  if (!matches.length) return [];
  if (!excludedRanges) {
    const context = operationalMentionContext(body);
    return matches.filter((match) => isOperationalMentionSpan(body, match.start, match.end, context));
  }
  let lazyContext: OperationalMentionContext | undefined;
  return matches.filter((match) => {
    if (!isOperationalMentionStart(match.start, excludedRanges)) return false;
    const touchesEmphasis =
      (match.start > 0 && isMentionBoundaryEmphasisChar(body[match.start - 1])) ||
      (match.end !== undefined && match.end < body.length && isMentionBoundaryEmphasisChar(body[match.end]));
    if (touchesEmphasis) {
      lazyContext ??= operationalMentionContext(body);
      return hasValidAstOpenBoundary(body, match.start, lazyContext.emphasisOpenEdges) &&
        (match.end === undefined || hasValidAstCloseBoundary(body, match.end, lazyContext.emphasisCloseEdges));
    }
    if (match.start > 0 && !isMentionBaseOpenChar(codePointBefore(body, match.start))) return false;
    if (match.end !== undefined && !isMentionBaseCloseBoundary(body, match.end)) return false;
    return true;
  });
}

const CONDITION_HANDOFF_SCANNER = new RegExp(
  `[@＠](${AGENT_NAME_SOURCE}:[1-9]\\d{0,15}:handoff:[@＠](?:${INTERACTION_CONDITION_FIELDS_SOURCE}):)`,
  "giu",
);
const OPERATIONAL_INSTANCE_SCANNERS = [
  createInstanceMentionScanner(),
  rebornInstanceMentionScanner(),
  handoffInstanceMentionScanner(),
  existingInstanceMentionScanner(),
] as const;

export function hasOperationalAgentInvocation(body: string): boolean {
  if (!body || (!body.includes("@") && !body.includes("\uff20")) || !body.includes(":")) return false;
  const conditionMatches: Array<{ start: number; end?: number }> = [];
  for (const match of body.matchAll(CONDITION_HANDOFF_SCANNER)) {
    const start = match.index!;
    if (isMentionOpenBoundary(body, start)) conditionMatches.push({ start });
  }
  const candidates: Array<{ start: number; end?: number }> = [];
  for (const scanner of OPERATIONAL_INSTANCE_SCANNERS) {
    for (const match of body.matchAll(scanner)) {
      const start = match.index! + match[0].length - match[1]!.length - 1;
      candidates.push({ start, end: start + match[1]!.length + 1 });
    }
  }
  if (conditionMatches.length > 0) candidates.push(...conditionMatches);
  if (candidates.length === 0) return false;
  return filterOperationalMentions(body, candidates).length > 0;
}

const CHAR_REF_GLOBAL_RE = /&(?:#(?:[xX][0-9a-fA-F]{1,6}|\d{1,7})|[a-zA-Z0-9]{1,31});/gu;

export function literalMentionSourceOffsets(raw: string, rendered: string): Map<number, number> | undefined {
  const refMap: Record<string, string> = {};
  if (raw.includes("&")) {
    for (const m of raw.matchAll(CHAR_REF_GLOBAL_RE)) {
      const token = m[0]!;
      if (!(token in refMap)) refMap[token] = decodeString(token);
    }
  }
  const res = literalMentionSourceOffsetsJson(raw, rendered, JSON.stringify(refMap));
  if (res === undefined) return undefined;
  return new Map(JSON.parse(res) as Array<[number, number]>);
}
