import { PLAIN_TEXT_MESSAGE_LENGTH } from "./workspace-shell-constants";

const FAST_ROW_NON_PLAIN_CHAR_RE = /[^\p{L}\p{N}\p{M}\p{P}\p{S} ]/u;
const FAST_ROW_MARKDOWN_SYNTAX_RE = /[*_`~[\]!<>&\\|:@＠]|^(?:[/#>\-+=]|\d+[.)](?:\s|$))|(?:^| )#(?!#)(?=[a-zA-Z0-9_-])/u;
const FAST_ROW_WWW_RE = /www\./iu;

/**
 * True iff `body` is a non-empty single-line plain-prose paragraph bounded by
 * `PLAIN_TEXT_MESSAGE_LENGTH` that carries zero Markdown syntax, autolinks,
 * mentions, slash commands, channel tags, entities, or control characters — so
 * `<FastRestingProseMessageRow>` can render `<p>{body}</p>` directly with 100%
 * DOM and semantic equivalence to `FullMessageRow` + `RestingLiveBlockSurface`.
 */
export function isFastPlainSingleLineRowBody(body: string): boolean {
  if (body.length === 0 || body.length > PLAIN_TEXT_MESSAGE_LENGTH) return false;
  if (body.charCodeAt(0) <= 32 || body.charCodeAt(body.length - 1) <= 32) return false;
  if (FAST_ROW_NON_PLAIN_CHAR_RE.test(body)) return false;
  if (FAST_ROW_MARKDOWN_SYNTAX_RE.test(body)) return false;
  return !FAST_ROW_WWW_RE.test(body);
}

const FAST_MARKDOWN_EXCLUDED_TOKEN_RE =
  /[@＠|$]|```|~~~|!\[|<[a-zA-Z/!]|(?:^|[\s([`])(?:channel|page|xmatrix|request|attachment|github-file):|(?:^|\s):(?:stop|reborn|handoff|interrupt)\b|\[Voice\]/iu;
const FAST_MARKDOWN_EXCLUDED_LINE_RE =
  /^\s*(?:\/[a-zA-Z]|>|---|\*\*\*|___|[-*+]\s+\[[ xX]\]|https?:\/\/\S+\s*$)/mu;

/**
 * True when `body` is standard resting Markdown prose (headings, paragraphs,
 * bullet/ordered lists, bold/italic, inline code, and external links) bounded
 * by `PLAIN_TEXT_MESSAGE_LENGTH` that contains zero interactive block syntax
 * (mentions, connector commands, slash commands, fenced code/reduction/Norn
 * blocks, task checkboxes, tables, attributed blockquotes, internal reference
 * chips, or standalone media embeds) — so `<FastRestingProseMessageRow>` can
 * render prewarmed `<RichMessageContent>` directly with 100% DOM parity.
 */
export function isFastRestingMarkdownRowBody(body: string): boolean {
  if (body.length === 0 || body.length > PLAIN_TEXT_MESSAGE_LENGTH) return false;
  if (FAST_MARKDOWN_EXCLUDED_TOKEN_RE.test(body)) return false;
  return !FAST_MARKDOWN_EXCLUDED_LINE_RE.test(body);
}
