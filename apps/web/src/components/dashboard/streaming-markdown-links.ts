/**
 * Stabilizes incomplete Markdown inline links (`[label](partial-url`) while a
 * Channel block is actively streaming so long URLs never wrap onto an extra
 * line and snap back when the closing `)` arrives.
 *
 * Only invoked when `streaming === true`: once the stream finishes or commits
 * (`streaming === false`), any link that never closed falls back verbatim to
 * the raw source text.
 */

import { STREAMING_PENDING_LINK_HREF } from "./page-doc-hast";

export { STREAMING_PENDING_LINK_HREF };

export interface StabilizedStreamingLinks {
  readonly text: string;
  readonly stabilized: boolean;
}

const FENCE_OPEN_RE = /^[ ]{0,3}(`{3,}|~{3,})(.*)$/;
const LINK_DEST_PREFIX_RE = /^(?:https?:|mailto:|ircs?:|xmpp:|page:|channel:|xmatrix:|attachment:|\/|\.\.?\/|#|\?)/iu;
const ASCII_PUNCT_RE = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;

function isAsciiPunct(ch: string): boolean {
  return ch.length === 1 && ASCII_PUNCT_RE.test(ch);
}

function isClosingFenceLine(line: string, fenceChar: string, fenceLen: number): boolean {
  let i = 0;
  while (i < line.length && i < 3 && line.charCodeAt(i) === 32) i += 1;
  let count = 0;
  while (i + count < line.length && line[i + count] === fenceChar) count += 1;
  if (count < fenceLen) return false;
  for (let j = i + count; j < line.length; j += 1) {
    const code = line.charCodeAt(j);
    if (code !== 32 && code !== 9) return false;
  }
  return true;
}

function findLineEnd(text: string, from: number): number {
  const nl = text.indexOf("\n", from);
  return nl === -1 ? text.length : nl;
}

function countBackticks(text: string, pos: number): number {
  let end = pos;
  while (end < text.length && text.charCodeAt(end) === 96 /* ` */) end += 1;
  return end - pos;
}

/**
 * Finds the end index (exclusive) of a CommonMark inline code span starting at
 * `start` with `tickLen` backticks, or `-1` if unclosed before a blank line/EOF.
 */
function findInlineCodeSpanEnd(text: string, start: number, tickLen: number): number {
  let i = start + tickLen;
  while (i < text.length) {
    const ch = text.charCodeAt(i);
    if (ch === 10 /* \n */) {
      let j = i + 1;
      while (j < text.length && (text.charCodeAt(j) === 32 || text.charCodeAt(j) === 9 || text.charCodeAt(j) === 13)) {
        j += 1;
      }
      if (j < text.length && text.charCodeAt(j) === 10) return -1;
      i += 1;
      continue;
    }
    if (ch === 96 /* ` */) {
      const run = countBackticks(text, i);
      if (run === tickLen) return i + run;
      i += run;
      continue;
    }
    i += 1;
  }
  return -1;
}

function isPrecededByUnescapedBang(text: string, openBracket: number): boolean {
  if (openBracket <= 0 || text.charCodeAt(openBracket - 1) !== 33 /* ! */) return false;
  let slashes = 0;
  for (let i = openBracket - 2; i >= 0 && text.charCodeAt(i) === 92 /* \ */; i -= 1) {
    slashes += 1;
  }
  return slashes % 2 === 0;
}

function findMatchingCloseBracket(text: string, openBracket: number): number {
  let depth = 1;
  let i = openBracket + 1;
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === "\\" && i + 1 < text.length && isAsciiPunct(text[i + 1]!)) {
      i += 2;
      continue;
    }
    if (ch === "`") {
      const run = countBackticks(text, i);
      const spanEnd = findInlineCodeSpanEnd(text, i, run);
      i = spanEnd !== -1 ? spanEnd : i + run;
      continue;
    }
    if (ch === "\n") {
      let j = i + 1;
      while (j < text.length && (text.charCodeAt(j) === 32 || text.charCodeAt(j) === 9 || text.charCodeAt(j) === 13)) {
        j += 1;
      }
      if (j < text.length && text.charCodeAt(j) === 10) return -1;
      i += 1;
      continue;
    }
    if (ch === "[") {
      depth += 1;
    } else if (ch === "]") {
      depth -= 1;
      if (depth === 0) return i;
    }
    i += 1;
  }
  return -1;
}

function looksLikeLinkDestinationPrefix(token: string): boolean {
  if (!token) return false;
  return LINK_DEST_PREFIX_RE.test(token) || token.includes("://") || /^[a-z0-9.-]+\.[a-z]{2,}(?:\/|$)/iu.test(token);
}

function isPlausibleStreamingLinkDestination(rawDest: string, atEndOfText: boolean): boolean {
  if (rawDest.length === 0) return atEndOfText;
  // Angle-bracket destinations (`<https://...>`) may contain spaces per CommonMark §6.3.
  if (rawDest.charCodeAt(0) === 60 /* < */) return true;

  let spaceIdx = -1;
  for (let i = 0; i < rawDest.length; i += 1) {
    const code = rawDest.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return false;
    if (code === 32 || code === 9) {
      spaceIdx = i;
      break;
    }
  }
  if (spaceIdx === -1) {
    return atEndOfText || looksLikeLinkDestinationPrefix(rawDest);
  }
  const urlPart = rawDest.slice(0, spaceIdx);
  if (!looksLikeLinkDestinationPrefix(urlPart)) return false;
  const rest = rawDest.slice(spaceIdx).trimStart();
  // Allow optional CommonMark link title being streamed after the URL (`https://... "Title`).
  return rest.length === 0 || rest[0] === '"' || rest[0] === "'";
}

/**
 * Rewrites any plausible unclosed streaming Markdown link (`[label](partial-url`)
 * reaching end-of-line or end-of-text into `[label](xmatrix-streaming-link:pending)`
 * while leaving fenced code blocks, inline code spans, images, closed links, and
 * non-URL prose untouched.
 */
export function stabilizeStreamingMarkdownLinks(markdown: string): StabilizedStreamingLinks {
  if (!markdown || !markdown.includes("](") || markdown.includes(STREAMING_PENDING_LINK_HREF)) {
    return { text: markdown, stabilized: false };
  }

  let out = "";
  let lastCopy = 0;
  let stabilized = false;
  let fenceChar = "";
  let fenceLen = 0;
  let i = 0;

  while (i < markdown.length) {
    const atLineStart = i === 0 || markdown.charCodeAt(i - 1) === 10 /* \n */;
    if (atLineStart) {
      const lineEnd = findLineEnd(markdown, i);
      const rawLine = lineEnd > i && markdown.charCodeAt(lineEnd - 1) === 13 /* \r */
        ? markdown.slice(i, lineEnd - 1)
        : markdown.slice(i, lineEnd);

      if (fenceChar) {
        if (isClosingFenceLine(rawLine, fenceChar, fenceLen)) {
          fenceChar = "";
          fenceLen = 0;
        }
        i = lineEnd < markdown.length ? lineEnd + 1 : lineEnd;
        continue;
      }

      const fenceMatch = FENCE_OPEN_RE.exec(rawLine);
      if (fenceMatch) {
        const marker = fenceMatch[1]!;
        const info = fenceMatch[2] ?? "";
        if (marker[0] === "~" || !info.includes("`")) {
          fenceChar = marker[0]!;
          fenceLen = marker.length;
          i = lineEnd < markdown.length ? lineEnd + 1 : lineEnd;
          continue;
        }
      }
    }

    const ch = markdown[i]!;
    if (ch === "\\" && i + 1 < markdown.length && isAsciiPunct(markdown[i + 1]!)) {
      i += 2;
      continue;
    }
    if (ch === "`") {
      const run = countBackticks(markdown, i);
      const spanEnd = findInlineCodeSpanEnd(markdown, i, run);
      i = spanEnd !== -1 ? spanEnd : i + run;
      continue;
    }
    if (ch === "[") {
      if (isPrecededByUnescapedBang(markdown, i)) {
        i += 1;
        continue;
      }
      const closeBracket = findMatchingCloseBracket(markdown, i);
      if (closeBracket === -1 || markdown.charCodeAt(closeBracket + 1) !== 40 /* ( */) {
        i += 1;
        continue;
      }
      const destStart = closeBracket + 2;
      let pos = destStart;
      let parenDepth = 1;
      let inAngle = false;
      let quoteChar = "";
      let prevWasSpace = false;

      while (pos < markdown.length) {
        const c = markdown[pos]!;
        if (c === "\n" || c === "\r") break;
        if (c === "\\" && pos + 1 < markdown.length && isAsciiPunct(markdown[pos + 1]!)) {
          pos += 2;
          prevWasSpace = false;
          continue;
        }
        if (pos === destStart && c === "<") {
          inAngle = true;
          pos += 1;
          prevWasSpace = false;
          continue;
        }
        if (inAngle) {
          if (c === ">") inAngle = false;
          pos += 1;
          prevWasSpace = false;
          continue;
        }
        if (quoteChar) {
          if (c === quoteChar) quoteChar = "";
          pos += 1;
          prevWasSpace = false;
          continue;
        }
        if (prevWasSpace && (c === '"' || c === "'")) {
          quoteChar = c;
          pos += 1;
          prevWasSpace = false;
          continue;
        }
        if (c === "(") {
          parenDepth += 1;
        } else if (c === ")") {
          parenDepth -= 1;
          if (parenDepth === 0) break;
        }
        prevWasSpace = c === " " || c === "\t";
        pos += 1;
      }

      if (parenDepth === 0) {
        // Already closed inline link — leave verbatim and keep scanning.
        i = pos + 1;
        continue;
      }

      const label = markdown.slice(i + 1, closeBracket);
      const rawDest = markdown.slice(destStart, pos);
      const atEndOfText = pos === markdown.length;
      if (label.trim().length > 0 && isPlausibleStreamingLinkDestination(rawDest, atEndOfText)) {
        out += markdown.slice(lastCopy, destStart) + STREAMING_PENDING_LINK_HREF + ")";
        lastCopy = pos;
        stabilized = true;
        i = pos;
        continue;
      }

      // Not a plausible streaming link destination: resume after `](` so any later
      // real streaming link on the same line is still stabilized.
      i = destStart;
      continue;
    }

    i += 1;
  }

  if (!stabilized) {
    return { text: markdown, stabilized: false };
  }
  out += markdown.slice(lastCopy);
  return { text: out, stabilized: true };
}
