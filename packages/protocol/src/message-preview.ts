import { withoutDiscussionHeads } from "./discussion-head.js";
import { postgresJsonText, sliceCodeUnitsSafe } from "./field-validation.js";

export type PreviewMark = "text" | "strong" | "em" | "code" | "strike";

export interface PreviewSegment {
  mark: PreviewMark;
  text: string;
}

const MAX_PREVIEW_CODE_UNITS = 240;
const ESCAPED = new Set(["\\", "`", "*", "_", "{", "}", "[", "]", "(", ")", "#", "+", "-", ".", "!", "~"]);
const LEADING_MULTILINE_COMMENT_RE = /^```comment[ \t]*\r?\n[\s\S]*?\r?\n```(?:[ \t]*\r?\n|$)/u;
const LEADING_FLATTENED_COMMENT_RE = /^```comment[ \t]+target:[ \t]+\S[\s\S]*?```(?:[ \t]+|$)/u;
const THEMATIC_BREAK_RE = /^[ \t]*(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/u;
const TABLE_SEP_CELL_RE = /^:?-{3,}:?$/u;
const FENCE_OPEN_RE = /^[ \t]*(`{3,}|~{3,})([^\n]*)$/u;
const TASK_LIST_RE = /^[-*+][ \t]+\[([ xX])\][ \t]+/u;
const BULLET_LIST_RE = /^[-*+][ \t]+/u;
const BLOCKQUOTE_PREFIX_RE = /^(?:>[ \t]?)+/u;
const ALERT_TAG_RE = /^\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]+/iu;
const AUTOLINK_RE = /^<(https?:\/\/[^\s<>]+)>/u;
const FENCE_LANG_RE = /^[a-zA-Z0-9_+#.-]*[ \t]+/u;

function isAsciiBlank(char: string | undefined): boolean {
  return char === " " || char === "\t";
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const withoutLead = trimmed.startsWith("|") ? trimmed.slice(1) : trimmed;
  const withoutOuter = withoutLead.endsWith("|") ? withoutLead.slice(0, -1) : withoutLead;
  const cells = withoutOuter.split("|");
  return cells.length >= 2 && cells.every((cell) => TABLE_SEP_CELL_RE.test(cell.trim()));
}

function extractAtxHeading(line: string): string | null {
  let hashes = 0;
  while (hashes < line.length && line[hashes] === "#") hashes += 1;
  if (hashes === 0 || hashes > 6) return null;
  if (hashes >= line.length || !isAsciiBlank(line[hashes])) return null;
  let content = line.slice(hashes + 1).trim();
  if (!content) return null;
  let end = content.length;
  while (end > 0 && content[end - 1] === "#") end -= 1;
  if (end < content.length && end > 0 && isAsciiBlank(content[end - 1])) {
    content = content.slice(0, end).trimEnd();
  }
  return content || null;
}

function findFlattenedHeadingBreak(body: string): number {
  for (let i = 1; i < body.length; i += 1) {
    if (!isAsciiBlank(body[i - 1])) continue;
    const ch = body[i];
    if (ch === "#") {
      let end = i;
      while (end < body.length && body[end] === "#") end += 1;
      const count = end - i;
      if (count >= 2 && count <= 6 && isAsciiBlank(body[end])) return i;
      i = end - 1;
    } else if (ch === "`") {
      let end = i;
      while (end < body.length && body[end] === "`") end += 1;
      if (end - i >= 3) return i;
      i = end - 1;
    }
  }
  return -1;
}

/** Strips a leading ` ```comment ` metadata header from multiline or flattened previews. */
export function stripCommentHeaderForPreview(body: string): string {
  if (!body.startsWith("```comment")) return body;
  const multi = LEADING_MULTILINE_COMMENT_RE.exec(body);
  if (multi) return body.slice(multi[0].length).replace(/^\r?\n+/u, "");
  const flat = LEADING_FLATTENED_COMMENT_RE.exec(body);
  if (flat) return body.slice(flat[0].length).trimStart();
  return body;
}

/**
 * Normalizes a full Markdown message body into a compact, balanced one-line
 * rich-text preview (max 240 code units) shared by Hub storage and live clients.
 */
export function compactMessageBodyPreview(
  body: string,
  label: (text: string) => string = (text) => text,
): string {
  const withoutHead = withoutDiscussionHeads(body) || body;
  const withoutComment = stripCommentHeaderForPreview(withoutHead);
  // Labels go in before the cut, so a cut never lands inside a locator.
  const labeled = label(withoutComment);
  const normalized = postgresJsonText(normalizeMarkdownToPreviewLine(labeled));
  return truncatePreviewBalanced(normalized, MAX_PREVIEW_CODE_UNITS);
}

type PreviewBlock =
  | { readonly kind: "code"; readonly text: string }
  | { readonly kind: "line"; readonly text: string }
  | { readonly kind: "blank" };

function scanPreviewBlocks(source: string, allowSingleLineFence: boolean): { blocks: PreviewBlock[]; singleLine: boolean } {
  const rawLines = source.split("\n");
  const singleLine = rawLines.length === 1;
  const blocks: PreviewBlock[] = [];
  let inFenceChar: "`" | "~" | null = null;
  let inFenceLen = 0;
  let fenceLines: string[] = [];

  const flushFence = () => {
    const code = fenceLines.map((line) => line.trim()).filter(Boolean).join(" ").replace(/\s+/gu, " ").trim();
    fenceLines = [];
    inFenceChar = null;
    inFenceLen = 0;
    if (code) blocks.push({ kind: "code", text: code });
  };

  for (let i = 0; i < rawLines.length; i += 1) {
    const rawLine = rawLines[i]?.replace(/\r$/u, "") ?? "";
    if (inFenceChar) {
      const closeMatch = FENCE_OPEN_RE.exec(rawLine);
      if (closeMatch && closeMatch[1]?.[0] === inFenceChar && closeMatch[1].length >= inFenceLen && !closeMatch[2]?.trim()) {
        flushFence();
      } else {
        fenceLines.push(rawLine);
      }
      continue;
    }

    if (!singleLine || allowSingleLineFence) {
      const openFence = FENCE_OPEN_RE.exec(rawLine);
      if (openFence && !openFence[2]?.includes("`")) {
        inFenceChar = openFence[1]?.[0] === "~" ? "~" : "`";
        inFenceLen = openFence[1]?.length ?? 3;
        fenceLines = [];
        continue;
      }
    }

    if (!rawLine.trim()) {
      if (i < rawLines.length - 1) blocks.push({ kind: "blank" });
      continue;
    }
    if (THEMATIC_BREAK_RE.test(rawLine) || isTableSeparatorLine(rawLine)) continue;
    blocks.push({ kind: "line", text: rawLine });
  }

  if (inFenceChar) flushFence();
  return { blocks, singleLine };
}

/**
 * Parses single-line or multi-line preview Markdown (including legacy flattened
 * catalog previews) into safe rich-text segments without emitting raw HTML.
 */
export function inlinePreviewSegments(source: string): PreviewSegment[] {
  const cleaned = stripCommentHeaderForPreview(source);
  if (!cleaned) return [];
  const { blocks, singleLine } = scanPreviewBlocks(cleaned, false);
  const segments: PreviewSegment[] = [];
  let emittedLine = false;

  const appendLineBreak = () => {
    if (emittedLine) segments.push({ mark: "text", text: "\n" });
    emittedLine = true;
  };

  for (const block of blocks) {
    if (block.kind === "blank") {
      if (emittedLine) segments.push({ mark: "text", text: "\n" });
      continue;
    }
    if (block.kind === "code") {
      appendLineBreak();
      segments.push({ mark: "code", text: block.text });
      continue;
    }
    const lineSegments = parsePreviewLine(block.text, singleLine);
    if (lineSegments.length === 0) continue;
    appendLineBreak();
    segments.push(...lineSegments);
  }

  return mergeSegments(segments);
}

/** Strips Markdown syntax into clean plain text (used by push notifications and search hits). */
export function plainPreviewText(source: string): string {
  return inlinePreviewSegments(source)
    .map((segment) => segment.text)
    .join("")
    .replace(/\s+/gu, " ")
    .trim();
}

function normalizeMarkdownToPreviewLine(source: string): string {
  const { blocks } = scanPreviewBlocks(source, true);
  const parts: string[] = [];
  for (const block of blocks) {
    if (block.kind === "blank") continue;
    if (block.kind === "code") {
      parts.push(wrapInlineCode(block.text));
      continue;
    }
    const normalized = normalizeSingleLine(block.text.trim());
    if (normalized) parts.push(normalized);
  }
  return parts.join(" ").replace(/[ \t]+/gu, " ").trim();
}

function normalizeSingleLine(line: string): string {
  let text = line;
  if (BLOCKQUOTE_PREFIX_RE.test(text)) {
    text = text.replace(BLOCKQUOTE_PREFIX_RE, "").trim();
    text = text.replace(ALERT_TAG_RE, "").trim();
    if (!text || THEMATIC_BREAK_RE.test(text) || isTableSeparatorLine(text)) return "";
  }

  const heading = extractAtxHeading(text);
  if (heading) {
    const inner = stripConflictingStrongDelimiters(heading).replace(/\s+/gu, " ").trim();
    return inner ? `**${inner}**` : "";
  }

  const task = TASK_LIST_RE.exec(text);
  if (task) {
    const marker = task[1]?.toLowerCase() === "x" ? "☑" : "☐";
    const rest = text.slice(task[0].length).replace(/\s+/gu, " ").trim();
    return rest ? `${marker} ${rest}` : "";
  }

  const bullet = BULLET_LIST_RE.exec(text);
  if (bullet) {
    const rest = text.slice(bullet[0].length).replace(/\s+/gu, " ").trim();
    return rest ? `• ${rest}` : "";
  }

  const tableCells = extractTableCells(text);
  if (tableCells) return tableCells;

  return text.replace(/\s+/gu, " ").trim();
}

function parsePreviewLine(rawLine: string, singleLine: boolean): PreviewSegment[] {
  let line = rawLine;
  const trimmedStart = line.trimStart();
  if (trimmedStart.startsWith(">")) {
    line = trimmedStart.replace(BLOCKQUOTE_PREFIX_RE, "").replace(ALERT_TAG_RE, "");
    if (!line.trim() || THEMATIC_BREAK_RE.test(line) || isTableSeparatorLine(line)) return [];
  }

  if (singleLine && line.trimStart().startsWith("```")) {
    const trimmed = line.trimStart();
    const fence = readFlattenedFence(trimmed, 0);
    if (fence) {
      const rest = trimmed.slice(fence.end).trimStart();
      return rest
        ? [{ mark: "code", text: fence.text }, { mark: "text", text: " " }, ...parseInline(rest, "text")]
        : [{ mark: "code", text: fence.text }];
    }
  }

  const headingBody = extractAtxHeading(line.trimStart());
  if (headingBody) {
    if (singleLine) {
      const breakIndex = findFlattenedHeadingBreak(headingBody);
      if (breakIndex > 0) {
        const headPart = headingBody.slice(0, breakIndex).trimEnd();
        const restPart = headingBody.slice(breakIndex).trimStart();
        return [
          ...parseInline(headPart, "strong"),
          { mark: "text", text: " " },
          ...parsePreviewLine(restPart, true),
        ];
      }
    }
    return parseInline(headingBody, "strong");
  }

  const task = TASK_LIST_RE.exec(line.trimStart());
  if (task) {
    const marker = task[1]?.toLowerCase() === "x" ? "☑ " : "☐ ";
    return [{ mark: "text", text: marker }, ...parseInline(line.trimStart().slice(task[0].length), "text")];
  }

  const bullet = BULLET_LIST_RE.exec(line.trimStart());
  if (bullet) {
    return [{ mark: "text", text: "• " }, ...parseInline(line.trimStart().slice(bullet[0].length), "text")];
  }

  const tableCells = extractTableCells(line);
  if (tableCells) return parseInline(tableCells, "text");

  return parseInline(line, "text");
}

function extractTableCells(line: string): string | null {
  const trimmed = line.trim();
  if (trimmed.length < 3 || !trimmed.startsWith("|") || !trimmed.endsWith("|")) return null;
  const rawCells = trimmed
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim())
    .filter((cell) => cell.length > 0 && !TABLE_SEP_CELL_RE.test(cell));
  return rawCells.length > 0 ? rawCells.join(" · ") : null;
}

function parseInline(source: string, baseMark: PreviewMark): PreviewSegment[] {
  const segments: PreviewSegment[] = [];
  let textStart = 0;
  let index = 0;

  const pushText = (end: number) => {
    if (end > textStart) segments.push({ mark: baseMark, text: source.slice(textStart, end) });
  };

  while (index < source.length) {
    const escaped = escapedChar(source, index);
    if (escaped) {
      pushText(index);
      segments.push({ mark: baseMark, text: escaped });
      index += 2;
      textStart = index;
      continue;
    }

    // Legacy flattened catalog previews can contain mid-line ATX headings (` ## `) or code fences.
    const midHeadingEnd = readMidLineHeadingMarker(source, index);
    if (midHeadingEnd > index) {
      pushText(index);
      index = midHeadingEnd;
      textStart = index;
      continue;
    }

    const token = readToken(source, index);
    if (!token) {
      index += 1;
      continue;
    }
    pushText(index);
    if (token.mark === "link") {
      segments.push(...parseInline(token.text, baseMark));
    } else if (token.mark === "image") {
      segments.push(...(token.text.trim() ? parseInline(token.text, baseMark) : [{ mark: baseMark, text: "[Image]" }]));
    } else if (token.mark === "autolink") {
      segments.push({ mark: baseMark, text: token.text });
    } else if (token.mark === "code") {
      segments.push({ mark: "code", text: token.text });
    } else {
      const nextMark = baseMark === "strong" && token.mark === "strong" ? "strong" : token.mark;
      segments.push(...parseInline(token.text, nextMark));
    }
    index = token.end;
    textStart = index;
  }
  pushText(source.length);
  return mergeSegments(segments);
}

interface Token {
  mark: PreviewMark | "link" | "image" | "autolink";
  text: string;
  end: number;
}

function escapedChar(source: string, index: number): string | null {
  if (source[index] !== "\\" || index + 1 >= source.length) return null;
  const next = source[index + 1] ?? "";
  return ESCAPED.has(next) ? next : null;
}

function readMidLineHeadingMarker(source: string, index: number): number {
  if (source[index] !== "#" || index === 0 || !/\s/u.test(source[index - 1] ?? "")) return index;
  let cursor = index;
  while (cursor < source.length && source[cursor] === "#") cursor += 1;
  const hashCount = cursor - index;
  if (hashCount < 2 || hashCount > 6) return index;
  if (source[cursor] !== " " && source[cursor] !== "\t") return index;
  while (cursor < source.length && (source[cursor] === " " || source[cursor] === "\t")) cursor += 1;
  return cursor;
}

function readToken(source: string, index: number): Token | null {
  return readCode(source, index)
    ?? readWrapped(source, index, "***", "strong")
    ?? readWrapped(source, index, "**", "strong")
    ?? readWrapped(source, index, "___", "strong")
    ?? readWrapped(source, index, "__", "strong")
    ?? readWrapped(source, index, "~~", "strike")
    ?? readMedia(source, index)
    ?? readAutolink(source, index)
    ?? readEmphasis(source, index);
}

function readCode(source: string, index: number): Token | null {
  if (source[index] !== "`") return null;
  let tickEnd = index;
  while (tickEnd < source.length && source[tickEnd] === "`") tickEnd += 1;
  const tickCount = tickEnd - index;
  // Triple-backtick fences in flattened previews (` ```ts code ``` `).
  if (tickCount >= 3) {
    const fence = readFlattenedFence(source, index);
    if (fence) return fence;
  }
  const delimiter = "`".repeat(tickCount);
  let cursor = tickEnd;
  while (cursor < source.length) {
    const close = source.indexOf(delimiter, cursor);
    if (close < 0) return null;
    if (source[close - 1] === "`" || source[close + tickCount] === "`") {
      cursor = close + 1;
      continue;
    }
    const raw = source.slice(tickEnd, close);
    if (raw.includes("\n")) return null;
    const text = tickCount > 1 && raw.startsWith(" ") && raw.endsWith(" ") && raw.trim().length > 0
      ? raw.slice(1, -1)
      : raw;
    if (!text) return null;
    return { mark: "code", text, end: close + tickCount };
  }
  return null;
}

/** A paired delimiter whose content has no leading or trailing whitespace. */
function readWrapped(source: string, index: number, delimiter: string, mark: PreviewMark): Token | null {
  if (!source.startsWith(delimiter, index)) return null;
  const contentStart = index + delimiter.length;
  const lineEnd = lineBoundary(source, contentStart);
  let cursor = contentStart;
  while (cursor < lineEnd) {
    const close = source.indexOf(delimiter, cursor);
    if (close < 0 || close >= lineEnd) return null;
    const text = source.slice(contentStart, close);
    if (text.length > 0 && !edgeWhitespace(text)) {
      return { mark, text, end: close + delimiter.length };
    }
    cursor = close + delimiter.length;
  }
  return null;
}

function readMedia(source: string, index: number): Token | null {
  const image = source[index] === "!";
  const start = image ? index + 1 : index;
  if (source[start] !== "[") return null;
  const labelEnd = source.indexOf("]", start + 1);
  if (labelEnd < 0) return null;
  if (source[labelEnd + 1] !== "(") return null;
  const urlEnd = source.indexOf(")", labelEnd + 2);
  if (urlEnd < 0) return null;
  const text = source.slice(start + 1, labelEnd);
  const url = source.slice(labelEnd + 2, urlEnd);
  if (text.includes("\n") || url.includes("\n")) return null;
  if (!image && !text.trim()) return null;
  if (image && !url.trim()) return null;
  return { mark: image ? "image" : "link", text, end: urlEnd + 1 };
}

function readAutolink(source: string, index: number): Token | null {
  if (source[index] !== "<") return null;
  const match = AUTOLINK_RE.exec(source.slice(index));
  if (!match) return null;
  return { mark: "autolink", text: match[1]!, end: index + match[0].length };
}

function readEmphasis(source: string, index: number): Token | null {
  const marker = source[index];
  if (marker !== "*" && marker !== "_") return null;
  if (marker === "_" && wordChar(source[index - 1])) return null;
  if (source[index + 1] === marker) return null;
  const lineEnd = lineBoundary(source, index + 1);
  for (let cursor = index + 1; cursor < lineEnd; cursor += 1) {
    if (source[cursor] !== marker || source[cursor + 1] === marker || source[cursor - 1] === marker) continue;
    if (marker === "_" && wordChar(source[cursor + 1])) continue;
    const text = source.slice(index + 1, cursor);
    if (text.length > 0 && !edgeWhitespace(text)) return { mark: "em", text, end: cursor + 1 };
  }
  return null;
}

function stripConflictingStrongDelimiters(text: string): string {
  let out = "";
  let index = 0;
  while (index < text.length) {
    const code = readCode(text, index);
    if (code) {
      out += text.slice(index, code.end);
      index = code.end;
      continue;
    }
    if (text.startsWith("**", index) || text.startsWith("__", index)) {
      index += 2;
      continue;
    }
    out += text[index];
    index += 1;
  }
  return out;
}

function wrapInlineCode(code: string): string {
  let longest = 0;
  let current = 0;
  for (let i = 0; i < code.length; i += 1) {
    if (code[i] === "`") {
      current += 1;
      if (current > longest) longest = current;
    } else {
      current = 0;
    }
  }
  const fence = "`".repeat(longest + 1);
  const needsSpace = code.startsWith("`") || code.endsWith("`");
  return needsSpace ? `${fence} ${code} ${fence}` : `${fence}${code}${fence}`;
}

function readFlattenedFence(source: string, index: number): Token | null {
  let tickEnd = index;
  while (tickEnd < source.length && source[tickEnd] === "`") tickEnd += 1;
  const tickCount = tickEnd - index;
  if (tickCount < 3) return null;
  const langMatch = FENCE_LANG_RE.exec(source.slice(tickEnd));
  if (!langMatch) return null;
  const contentStart = tickEnd + langMatch[0].length;
  const fence = "`".repeat(tickCount);
  const close = source.indexOf(fence, contentStart);
  if (close >= 0) {
    const text = source.slice(contentStart, close).trim();
    return text ? { mark: "code", text, end: close + tickCount } : null;
  }
  const text = source.slice(contentStart).trim();
  return text ? { mark: "code", text, end: source.length } : null;
}

function truncatePreviewBalanced(normalized: string, maxLength: number): string {
  if (normalized.length <= maxLength) return normalized;
  const open = findUnclosedInlineDelimiter(normalized, maxLength - 3);
  if (!open) return `${sliceCodeUnitsSafe(normalized, maxLength - 3)}...`;
  const budget = maxLength - 3 - open.delim.length;
  if (budget <= open.start + open.delim.length) {
    return `${sliceCodeUnitsSafe(normalized, open.start).trimEnd()}...`;
  }
  const cut = sliceCodeUnitsSafe(normalized, budget).trimEnd();
  return `${cut}...${open.delim}`;
}

function findUnclosedInlineDelimiter(source: string, limit: number): { start: number; delim: string } | null {
  let index = 0;
  while (index < limit && index < source.length) {
    if (source[index] === "\\" && index + 1 < source.length) {
      index += 2;
      continue;
    }
    const token = readToken(source, index);
    if (token) {
      if (token.end <= limit) {
        index = token.end;
        continue;
      }
      if (source.startsWith("**", index)) return { start: index, delim: "**" };
      if (source.startsWith("__", index)) return { start: index, delim: "__" };
      if (source.startsWith("~~", index)) return { start: index, delim: "~~" };
      if (source[index] === "`") {
        let tickEnd = index;
        while (tickEnd < source.length && source[tickEnd] === "`") tickEnd += 1;
        return { start: index, delim: "`".repeat(tickEnd - index) };
      }
      return null;
    }
    index += 1;
  }
  return null;
}

function lineBoundary(source: string, from: number): number {
  const newline = source.indexOf("\n", from);
  return newline < 0 ? source.length : newline;
}

function edgeWhitespace(text: string): boolean {
  return /^\s/u.test(text) || /\s$/u.test(text);
}

function wordChar(char: string | undefined): boolean {
  return Boolean(char && /[\p{L}\p{N}_]/u.test(char));
}

function mergeSegments(segments: PreviewSegment[]): PreviewSegment[] {
  const merged: PreviewSegment[] = [];
  for (const segment of segments) {
    if (!segment.text) continue;
    const previous = merged[merged.length - 1];
    if (previous?.mark === segment.mark) previous.text += segment.text;
    else merged.push({ ...segment });
  }
  return merged;
}
