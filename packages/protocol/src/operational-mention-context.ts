import { parseMarkdown } from "./markdown.js";
import { decodeString } from "micromark-util-decode-string";
import { AGENT_NAME_SOURCE, createInstanceMentionScanner, existingInstanceMentionScanner, handoffInstanceMentionScanner, rebornInstanceMentionScanner } from "./agent-mention.js";
import { INTERACTION_CONDITION_FIELDS_SOURCE } from "./message-interaction-grammar.js";

export interface NonOperationalMentionRange { start: number; end: number }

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

/** Parse the same Markdown/GFM contexts as the message renderer. Offsets refer
 * to the original UTF-16 string; no rewriting of paths or message text occurs.
 * A quoted workspace argument can contain Markdown punctuation, so eligibility
 * is determined at the opening @, not by rewriting the complete match.
 */
export function nonOperationalMentionRanges(body: string): NonOperationalMentionRange[] {
  if (!body) return [];
  const root = parseMarkdown(body);
  const ranges: NonOperationalMentionRange[] = [];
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
        return [{ start: 0, end: body.length }];
      }
    } else if (node.children) {
      for (let index = node.children.length - 1; index >= 0; index--) {
        pending.push({ node: node.children[index]!, source: positioned ? node : source });
      }
    }
  }
  // Recovered occurrences can overlap positioned literals. Union them so the
  // last-starting range cannot expose the remainder of a longer exclusion.
  const merged: NonOperationalMentionRange[] = [];
  for (const range of ranges.sort((left, right) => left.start - right.start)) {
    const previous = merged.at(-1);
    if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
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

export function filterOperationalMentions<T extends { start: number }>(
  body: string,
  matches: readonly T[],
  excludedRanges?: readonly NonOperationalMentionRange[],
): T[] {
  if (!matches.length) return [];
  const ranges = excludedRanges ?? nonOperationalMentionRanges(body);
  return matches.filter(match => isOperationalMentionStart(match.start, ranges));
}

export function hasOperationalAgentInvocation(body: string): boolean {
  const conditionHandoff = new RegExp(
    `(?:^|[\\s([{])[@＠](${AGENT_NAME_SOURCE}:[1-9]\\d{0,15}:handoff:[@＠](?:${INTERACTION_CONDITION_FIELDS_SOURCE}):)`,
    "giu",
  );
  const candidates = [createInstanceMentionScanner(), rebornInstanceMentionScanner(), handoffInstanceMentionScanner(), conditionHandoff, existingInstanceMentionScanner()]
    .flatMap(scanner => [...body.matchAll(scanner)].map(match => ({
      start: match.index! + match[0].length - match[1]!.length - 1,
    })));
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
