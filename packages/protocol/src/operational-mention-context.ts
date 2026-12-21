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

const LITERAL_NODES = new Set([
  "code", "inlineCode", "blockquote", "link", "linkReference", "image", "imageReference",
  "definition", "html", "delete", "footnoteDefinition", "footnoteReference",
]);

interface Node {
  type: string;
  value?: string;
  url?: string;
  children?: readonly Node[];
  position?: { start: { offset?: number }; end: { offset?: number } };
}

function plainAutolinkText(node: Node): string | undefined {
  const text = node.children?.length === 1 && node.children[0]?.type === "text" ? node.children[0].value : undefined;
  if (node.type !== "link" || !text || !(
    (/^https?:\/\//iu.test(text) && node.url === text) ||
    (text.startsWith("www.") && node.url === `http://${text}`) || node.url === `mailto:${text}`
  )) return undefined;
  return text;
}

function isHorizontalSpace(ch: string | undefined): boolean {
  return ch === " " || ch === "\t";
}

/** GFM can add unpositioned autolinks inside JSON or multiline paragraphs.
 * Recover offsets only when all of the positioned ancestor's children
 * reconstruct its source verbatim (allowing only CommonMark's stripped
 * horizontal whitespace around line breaks and paragraph ends); a decoded
 * link must never borrow an identical URL from somewhere else. */
function autolinkSourceRanges(body: string, source: Node): NonOperationalMentionRange[] | undefined {
  const start = source.position?.start.offset, end = source.position?.end.offset;
  if (typeof start !== "number" || typeof end !== "number" || !source.children) return undefined;
  const parts = source.children.map(child => child.type === "text" ? child.value : plainAutolinkText(child));
  if (parts.some(part => part === undefined)) return undefined;
  const ranges: NonOperationalMentionRange[] = [];
  let offset = start;
  for (const [index, child] of source.children.entries()) {
    const part = parts[index]!;
    const childStart = offset;
    for (let i = 0; i < part.length; i++) {
      const ch = part[i]!;
      if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && part[i + 1] === "\n") i++;
        while (offset < end && isHorizontalSpace(body[offset])) offset++;
        if (offset >= end) return undefined;
        if (body[offset] === "\r") {
          offset += offset + 1 < end && body[offset + 1] === "\n" ? 2 : 1;
        } else if (body[offset] === "\n") {
          offset += 1;
        } else {
          return undefined;
        }
        while (offset < end && isHorizontalSpace(body[offset])) offset++;
      } else {
        if (offset >= end || body[offset] !== ch) return undefined;
        offset++;
      }
    }
    if (child.type === "link") ranges.push({ start: childStart, end: offset });
  }
  while (offset < end && isHorizontalSpace(body[offset])) offset++;
  return offset === end ? ranges : undefined;
}

function allEmphasisDelimiters(body: string, start: number, end: number): boolean {
  if (end <= start) return false;
  for (let i = start; i < end; i++) {
    if (!isMentionBoundaryEmphasisChar(body[i])) return false;
  }
  return true;
}

const CAN_HAVE_MARKDOWN_LITERAL_OR_EMPHASIS_RE = /^[\s>#]|[\r\n`~<[*_.]|:\/\//u;

/** Parse the same Markdown/GFM contexts as the message renderer. Offsets refer
 * to the original UTF-16 string; no rewriting of paths or message text occurs.
 * Collects both non-operational literal ranges and transparent `strong` /
 * `emphasis` delimiter edges in a single AST pass.
 */
export function operationalMentionContext(body: string): OperationalMentionContext {
  const empty: OperationalMentionContext = {
    nonOperationalRanges: [],
    emphasisOpenEdges: new Map(),
    emphasisCloseEdges: new Map(),
  };
  if (!body) return empty;
  if (!CAN_HAVE_MARKDOWN_LITERAL_OR_EMPHASIS_RE.test(body)) {
    const merged: NonOperationalMentionRange[] = [];
    for (const range of launchValueRanges(body).sort((left, right) => left.start - right.start)) {
      const previous = merged.at(-1);
      if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end);
      else merged.push({ ...range });
    }
    return {
      nonOperationalRanges: merged,
      emphasisOpenEdges: empty.emphasisOpenEdges,
      emphasisCloseEdges: empty.emphasisCloseEdges,
    };
  }
  const root = parseMarkdown(body);
  const ranges: NonOperationalMentionRange[] = [];
  const emphasisOpenEdges = new Map<number, number>();
  const emphasisCloseEdges = new Map<number, number>();
  const recoveredAutolinks = new Set<Node>();
  const pending: { node: Node; source: Node }[] = [{ node: root, source: root }];
  while (pending.length) {
    const { node, source } = pending.pop()!;
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    const positioned = typeof start === "number" && typeof end === "number";
    if (LITERAL_NODES.has(node.type)) {
      if (positioned) ranges.push({ start, end });
      else {
        if (node.type === "link" && source.children?.includes(node)) {
          if (recoveredAutolinks.has(source)) continue;
          const recovered = autolinkSourceRanges(body, source);
          if (recovered) { recoveredAutolinks.add(source); ranges.push(...recovered); continue; }
        }
        // Unmappable or other unpositioned literals still cannot authorize a call.
        return {
          nonOperationalRanges: [{ start: 0, end: body.length }],
          emphasisOpenEdges: new Map(),
          emphasisCloseEdges: new Map(),
        };
      }
    } else {
      if (positioned && (node.type === "strong" || node.type === "emphasis") && node.children?.length) {
        const innerStart = node.children[0]?.position?.start.offset;
        const innerEnd = node.children[node.children.length - 1]?.position?.end.offset;
        if (typeof innerStart === "number" && innerStart > start && allEmphasisDelimiters(body, start, innerStart)) {
          emphasisOpenEdges.set(innerStart, start);
        }
        if (typeof innerEnd === "number" && innerEnd < end && allEmphasisDelimiters(body, innerEnd, end)) {
          emphasisCloseEdges.set(innerEnd, end);
        }
      }
      if (node.children) {
        for (let index = node.children.length - 1; index >= 0; index--) {
          pending.push({ node: node.children[index]!, source: positioned ? node : source });
        }
      }
    }
  }
  for (const range of launchValueRanges(body)) ranges.push(range);
  // Recovered occurrences can overlap positioned literals. Union them so the
  // last-starting range cannot expose the remainder of a longer exclusion.
  const merged: NonOperationalMentionRange[] = [];
  for (const range of ranges.sort((left, right) => left.start - right.start)) {
    const previous = merged.at(-1);
    if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
  }
  return { nonOperationalRanges: merged, emphasisOpenEdges, emphasisCloseEdges };
}

/** Parse the same Markdown/GFM contexts as the message renderer. Offsets refer
 * to the original UTF-16 string; no rewriting of paths or message text occurs.
 * A quoted workspace argument can contain Markdown punctuation, so eligibility
 * is determined at the opening @, not by rewriting the complete match.
 */
export function nonOperationalMentionRanges(body: string): NonOperationalMentionRange[] {
  return [...operationalMentionContext(body).nonOperationalRanges];
}

export function isOperationalMentionStart(start: number, ranges: readonly NonOperationalMentionRange[]): boolean {
  let low = 0, high = ranges.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (ranges[middle]!.start <= start) low = middle + 1;
    else high = middle;
  }
  return low === 0 || start >= ranges[low - 1]!.end;
}

function hasValidAstOpenBoundary(
  body: string,
  start: number,
  emphasisOpenEdges: ReadonlyMap<number, number>,
): boolean {
  if (start <= 0) return true;
  if (!isMentionBoundaryEmphasisChar(body[start - 1])) {
    return isMentionBaseOpenChar(codePointBefore(body, start));
  }
  let pos = start;
  while (pos > 0 && emphasisOpenEdges.has(pos)) {
    pos = emphasisOpenEdges.get(pos)!;
  }
  if (pos === start) return false;
  if (pos > 0 && isMentionBoundaryEmphasisChar(body[pos - 1])) return false;
  return pos === 0 || isMentionBaseOpenChar(codePointBefore(body, pos));
}

function hasValidAstCloseBoundary(
  body: string,
  end: number,
  emphasisCloseEdges: ReadonlyMap<number, number>,
): boolean {
  if (end >= body.length) return true;
  if (!isMentionBoundaryEmphasisChar(body[end])) {
    return isMentionBaseCloseBoundary(body, end);
  }
  let pos = end;
  while (pos < body.length && emphasisCloseEdges.has(pos)) {
    pos = emphasisCloseEdges.get(pos)!;
  }
  if (pos === end) return false;
  if (pos < body.length && isMentionBoundaryEmphasisChar(body[pos])) return false;
  return isMentionBaseCloseBoundary(body, pos);
}

/**
 * Authoritative AST-backed operational check for a mention or summon span.
 * Verifies:
 * 1. `start` is outside non-operational Markdown literals (code, quote, link, delete, etc.).
 * 2. Any leading `*`/`_` before `start` genuinely opens AST `strong`/`emphasis` node(s),
 *    and the character outside them is a valid base opener.
 * 3. When `end` is provided, any trailing `*`/`_` after `end` genuinely closes AST
 *    `strong`/`emphasis` node(s), and the character outside them is a valid base closer
 *    (so `**@claude**？`, `**@claude**.com`, `@claude*`, and `foo_@claude_` are all rejected).
 */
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
    return matches.filter(match => isOperationalMentionSpan(body, match.start, match.end, context));
  }
  let lazyContext: OperationalMentionContext | undefined;
  return matches.filter(match => {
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

/** Map rendered literal @ signs back to the original Markdown text node.
 * Escapes and character references remain text, never invocation delimiters.
 * If a renderer transforms text in an unsupported way, return no guessed map.
 */
export function literalMentionSourceOffsets(raw: string, rendered: string): Map<number, number> | undefined {
  const positions = new Map<number, number>();
  if (!/[@＠]/u.test(rendered)) return positions;
  const reference = /&(?:#(?:[xX][0-9a-fA-F]{1,6}|\d{1,7})|[a-zA-Z0-9]{1,31});/y;
  const pieces: string[] = [];
  let renderedLength = 0;
  for (let index = 0; index < raw.length;) {
    let piece = raw[index]!;
    let length = 1;
    if (piece === "\\" && index + 1 < raw.length && /[!-/:-@[-`{-~]/u.test(raw[index + 1]!)) {
      piece = decodeString(raw.slice(index, index + 2)); length = 2;
    } else if (piece === "&") {
      reference.lastIndex = index;
      const match = reference.exec(raw);
      if (match) { piece = decodeString(match[0]); length = match[0].length; }
    } else if (piece === "\r") {
      piece = "\n"; length = raw[index + 1] === "\n" ? 2 : 1;
    } else if (piece === "\0") {
      piece = "\uFFFD";
    } else if (piece === "@" || piece === "＠") {
      positions.set(renderedLength, index);
    }
    pieces.push(piece); renderedLength += piece.length; index += length;
  }
  return pieces.join("") === rendered ? positions : undefined;
}
