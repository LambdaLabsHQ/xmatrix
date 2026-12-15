import grammar from "./message-interaction-grammar.json" with { type: "json" };

// Both the CLI and this parser consume these sets. Script properties also
// include digits, which cannot by themselves open or close a mention.
const { bracketsAndQuotes, scripts, openPunctuation, closePunctuation } = grammar.mentionBoundary;
const COMMON = `\\s${bracketsAndQuotes}${scripts}`;
export const MENTION_BASE_OPEN_CHAR_SOURCE = COMMON + openPunctuation;
export const MENTION_BASE_CLOSE_CHAR_SOURCE = COMMON + closePunctuation;
export const CONDITION_DELIMITER_SOURCE = `\\s*${bracketsAndQuotes}${closePunctuation}？`;
const NUMBER_RE = /^\p{N}$/u;
const MENTION_BASE_OPEN_CHAR_RE = new RegExp(`^[${MENTION_BASE_OPEN_CHAR_SOURCE}]$`, "u");
const MENTION_BASE_CLOSE_CHAR_RE = new RegExp(`^[${MENTION_BASE_CLOSE_CHAR_SOURCE}]$`, "u");
const DOMAIN_OR_IDENTIFIER_CONTINUATION_RE = /^[\p{L}\p{N}_]$/u;
const JS_WHITESPACE_CHAR_RE = /^\s$/u;

/** True when `ch` is a Markdown emphasis/strong delimiter (`*` or `_`). */
export function isMentionBoundaryEmphasisChar(ch: string | undefined): boolean {
  return ch === "*" || ch === "_";
}

/** Full Unicode code point immediately preceding UTF-16 offset `index`. */
export function codePointBefore(text: string, index: number): string {
  if (index <= 0) return "";
  const low = text.charCodeAt(index - 1);
  if (index >= 2 && low >= 0xdc00 && low <= 0xdfff) {
    const high = text.charCodeAt(index - 2);
    if (high >= 0xd800 && high <= 0xdbff) {
      return text.slice(index - 2, index);
    }
  }
  return text.charAt(index - 1);
}

/** Full Unicode code point starting at UTF-16 offset `index`. */
function codePointAtPos(text: string, index: number): string {
  if (index < 0 || index >= text.length) return "";
  const high = text.charCodeAt(index);
  if (index + 1 < text.length && high >= 0xd800 && high <= 0xdbff) {
    const low = text.charCodeAt(index + 1);
    if (low >= 0xdc00 && low <= 0xdfff) {
      return text.slice(index, index + 2);
    }
  }
  return text.charAt(index);
}

/** Walk left over consecutive Markdown emphasis delimiters (`*`/`_`) before `start`. */
function peelLeadingEmphasis(body: string, start: number): number {
  let pos = start;
  while (pos > 0 && isMentionBoundaryEmphasisChar(body[pos - 1])) {
    pos -= 1;
  }
  return pos;
}

/** Walk right over consecutive Markdown emphasis delimiters (`*`/`_`) starting at `end`. */
function peelTrailingEmphasis(body: string, end: number): number {
  let pos = end;
  while (pos < body.length && isMentionBoundaryEmphasisChar(body[pos])) {
    pos += 1;
  }
  return pos;
}

/** Whether a single Unicode code point is a valid base opener before `@`. */
export function isMentionBaseOpenChar(ch: string): boolean {
  return !NUMBER_RE.test(ch) && MENTION_BASE_OPEN_CHAR_RE.test(ch);
}

/** Whether a single Unicode code point is a valid base closer after a mention. */
function isMentionBaseCloseChar(ch: string): boolean {
  // Keep ASCII `[` and `{` excluded so retired `@auto[…]` syntax stays prose.
  if (!ch || ch === "[" || ch === "{") return false;
  return !NUMBER_RE.test(ch) && MENTION_BASE_CLOSE_CHAR_RE.test(ch);
}

/**
 * Pure lexical check for a valid opening position at `@`/`＠` (`start`).
 * Transparently peels leading Markdown emphasis runs (`*`/`_`) and validates
 * the character before them; AST-backed callers (`filterOperationalMentions` /
 * `isOperationalMentionSpan`) additionally confirm those `*`/`_` actually open
 * a `strong` or `emphasis` node.
 */
export function isMentionOpenBoundary(body: string, start: number): boolean {
  if (start <= 0) return true;
  const effectiveStart = peelLeadingEmphasis(body, start);
  if (effectiveStart === 0) return true;
  return isMentionBaseOpenChar(codePointBefore(body, effectiveStart));
}

/**
 * Base close check at `pos` AFTER any closing Markdown emphasis delimiters
 * have already been peeled.
 */
export function isMentionBaseCloseBoundary(body: string, pos: number): boolean {
  if (pos >= body.length) return true;
  const ch = codePointAtPos(body, pos);
  if (ch === ".") {
    // Sentence-ending `.` is valid (`Ask @claude.`, `@claude:7.`), while
    // domain/extension continuations (`用户@claude.com`, `@claude.dev`) are rejected.
    const nextPos = pos + 1;
    if (nextPos >= body.length) return true;
    return !DOMAIN_OR_IDENTIFIER_CONTINUATION_RE.test(codePointAtPos(body, nextPos));
  }
  if (ch === ":") {
    // Fullwidth `：` is in MENTION_BASE_CLOSE_CHAR_RE. ASCII `:` closes only
    // before whitespace or end-of-string (`@codex: please check`), never when
    // introducing an instance ordinal or control/connector tail (`@codex:1`, `@codex:new`).
    const nextPos = pos + 1;
    return nextPos >= body.length || JS_WHITESPACE_CHAR_RE.test(codePointAtPos(body, nextPos));
  }
  return isMentionBaseCloseChar(ch);
}

/**
 * Pure lexical check for a valid closing position immediately after a mention
 * or summon (`end`). Transparently peels trailing Markdown emphasis runs
 * (`*`/`_`) so `**@claude**？` and `**@claude**.com` are still rejected by
 * inspecting the character outside the closing emphasis delimiter.
 */
export function isMentionCloseBoundary(body: string, end: number): boolean {
  const effectiveEnd = peelTrailingEmphasis(body, end);
  return isMentionBaseCloseBoundary(body, effectiveEnd);
}
