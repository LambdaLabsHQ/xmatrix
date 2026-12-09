import { replaceMarkdownBracketTargets } from "@xmatrix/core-mbt";
import { summonMentions } from "./agent-invocation-selection.js";
import { withoutDiscussionHeads } from "./discussion-head.js";
import { postgresJsonText, sliceCodeUnitsSafe } from "./field-validation.js";

/**
 * Removes operational summon mentions together with their trailing launch
 * conditions (for example `@antigravity machine:build01 model:gemini-4-neon`
 * or `@auto repo:owner/repo`), preserving line breaks so summaries and
 * automatic conversation names read the human's actual words.
 */
export function stripSummonMentions(body: string): string {
  const spans = summonMentions(body);
  if (spans.length === 0) return body;
  let out = "";
  let cursor = 0;
  for (const span of spans) {
    if (span.start < cursor) continue;
    out += body.slice(cursor, span.start);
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
