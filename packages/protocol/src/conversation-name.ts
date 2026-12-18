import { replaceMarkdownBracketTargets } from "@xmatrix/core-mbt";
import { parseLaunchConditions } from "./agent-auto-mention.js";
import { summonMentions } from "./agent-invocation-selection.js";
import { withoutDiscussionHeads } from "./discussion-head.js";
import { postgresJsonText, sliceCodeUnitsSafe } from "./field-validation.js";
import { isOperationalMentionStart, nonOperationalMentionRanges } from "./operational-mention-context.js";

const INSTANCE_MENTION_RE = /(?:^|[\s([{<])([@＠][a-zA-Z][a-zA-Z0-9_-]{0,79}:[1-9]\d*)(?=[\s\]})]|$)/gu;

/**
 * Removes operational summon mentions (including addressed Agent instances such as
 * `@antigravity:1`) together with their trailing launch conditions (for example
 * `@antigravity machine:build01 model:gemini-4-neon` or `@auto repo:owner/repo`),
 * preserving line breaks so summaries, automatic conversation names, and page
 * attachment read the human's actual words.
 */
export function stripSummonMentions(body: string): string {
  const spans: Array<{ start: number; end: number }> = summonMentions(body)
    .map(({ start, end }) => ({ start, end }));
  if (body.includes(":") && (body.includes("@") || body.includes("＠"))) {
    let ranges: ReturnType<typeof nonOperationalMentionRanges> | undefined;
    for (const match of body.matchAll(INSTANCE_MENTION_RE)) {
      const token = match[1]!;
      const start = (match.index ?? 0) + match[0].length - token.length;
      if (!isOperationalMentionStart(start, ranges ??= nonOperationalMentionRanges(body))) continue;
      const end = parseLaunchConditions(body, start + token.length).end;
      spans.push({ start, end });
    }
  }
  if (spans.length === 0) return body;
  spans.sort((left, right) => left.start - right.start || right.end - left.end);
  let out = "";
  let cursor = 0;
  for (const span of spans) {
    if (span.end <= cursor) continue;
    if (span.start > cursor) out += body.slice(cursor, span.start);
    cursor = span.end;
  }
  return out + body.slice(cursor);
}

/**
 * Replaces Markdown image embeds (`![alt](url)`) with a single space in O(n)
 * time via the Z3-verified MoonBit scanner, avoiding polynomial regex
 * backtracking on repeated unclosed `![` or `![](` sequences.
 */
export function stripMarkdownImages(text: string): string {
  return replaceMarkdownBracketTargets(text, {
    isImage: true,
    allowEmptyLabel: true,
    replace: () => " ",
  });
}

/**
 * Replaces Markdown links (`[label](url)`) with their visible label in O(n)
 * time via the Z3-verified MoonBit scanner, avoiding polynomial regex
 * backtracking on repeated unclosed `[` or `[(` sequences.
 */
export function unwrapMarkdownLinks(text: string): string {
  return replaceMarkdownBracketTargets(text, {
    isImage: false,
    allowEmptyLabel: false,
    replace: (label) => label,
  });
}

/**
 * A conversation's name until xMatrix names it from what it is about: the
 * first line of what its first message says, without addresses or markup. A
 * discussion's first message says what was written besides the passages it
 * quotes, so a passage never names it.
 */
export function automaticConversationName(body: string): string {
  const said = withoutDiscussionHeads(body) || body;
  const withoutSummons = stripSummonMentions(said);
  const line = postgresJsonText(withoutSummons.split("\n").map((value) => stripMarkdownImages(value)
    .replace(/\\$/u, "")
    .replace(/[@＠][^\s]+/gu, "")
    .replace(/[`*_#>[\]()]/gu, "")
    .replace(/\s+/gu, " ")
    .trim()).find(Boolean) ?? "");
  if (line.length <= 60) return line || "New conversation";
  const cut = sliceCodeUnitsSafe(line, 60);
  const space = cut.lastIndexOf(" ");
  return `${space > 30 ? cut.slice(0, space) : cut}…`;
}
