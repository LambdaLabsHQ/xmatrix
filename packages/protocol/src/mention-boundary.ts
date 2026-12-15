/**
 * Shared Unicode-aware mention and summon boundary rules.
 *
 * Every parser and renderer (mention addressing, harness capability shouts,
 * Auto/condition summons, launch-condition tails, invocation-span validation,
 * and Rust CLI grammar parity) derives its open/close boundary checks from
 * this single definition so chips, notifications, and Agent launches agree.
 */

/**
 * Scripts written without inter-word spaces (scriptio continua):
 * Chinese (Han), Japanese (Hiragana/Katakana), Thai, Lao, Khmer, and Myanmar.
 *
 * Space-delimited scripts (Latin, Cyrillic, Greek, Arabic, Hebrew, Hangul,
 * Devanagari, etc.) are intentionally excluded so internationalized emails
 * (`müller@x.de`, `иван@x.ru`), SSH remotes (`git@host`), and package versions
 * (`pkg@1.0`) never trigger mentions or summons.
 */
const SPACELESS_SCRIPT_SOURCE =
  "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}\\p{Script=Lao}\\p{Script=Khmer}\\p{Script=Myanmar}";

/**
 * Pause / list / sentence punctuation allowed immediately before `@`.
 *
 * Deliberately excludes ASCII `:` (so `:handoff:@claude` and `user:@host`
 * never open a mention), technical connectors (`. _ - + / \ @ ＠ %`),
 * ellipsis (`…`), and ASCII `?`/`!`.
 */
const MENTION_OPEN_PUNCT_SOURCE = ",;、，。；：！？";

/**
 * Pause / list / sentence punctuation allowed immediately after a mention.
 *
 * Deliberately excludes:
 * - fullwidth `？` and ASCII `?` (preserves natural questions like `要不要叫 @claude？`)
 * - `/` (prevents scoped packages like `@scope/pkg`)
 * - ellipsis `…` (preserves vector `@codex…` rejection)
 * - `.` and ASCII `:` (handled contextually in `isMentionBaseCloseBoundary`)
 */
const MENTION_CLOSE_PUNCT_SOURCE = ",;!、，。；：！";

/** Base opener characters before `@` (excluding Markdown emphasis `*`/`_`). */
export const MENTION_BASE_OPEN_CHAR_SOURCE =
  `\\s\\p{Ps}\\p{Pe}\\p{Pi}\\p{Pf}"'${MENTION_OPEN_PUNCT_SOURCE}${SPACELESS_SCRIPT_SOURCE}`;

/** Base closer characters after a mention (excluding contextual `.` / `:` and Markdown emphasis `*`/`_`). */
const MENTION_BASE_CLOSE_CHAR_SOURCE =
  `\\s\\p{Ps}\\p{Pe}\\p{Pi}\\p{Pf}"'${MENTION_CLOSE_PUNCT_SOURCE}${SPACELESS_SCRIPT_SOURCE}`;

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
  return ch.length > 0 && MENTION_BASE_OPEN_CHAR_RE.test(ch);
}

/** Whether a single Unicode code point is a valid base closer after a mention. */
function isMentionBaseCloseChar(ch: string): boolean {
  // Keep ASCII `[` and `{` excluded so retired `@auto[…]` syntax stays prose.
  if (!ch || ch === "[" || ch === "{") return false;
  return MENTION_BASE_CLOSE_CHAR_RE.test(ch);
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
