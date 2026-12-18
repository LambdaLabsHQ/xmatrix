import { trimTrailingChar } from "@xmatrix/core-mbt";
import { agentPresetForLauncher } from "./agent-presets.js";
import { CONDITION_DELIMITER_SOURCE, isMentionOpenBoundary } from "./mention-boundary.js";
import { INTERACTION_CONDITION_FIELDS_SOURCE, MESSAGE_INTERACTION_LIMITS, matchInteractionGrammar } from "./message-interaction-grammar.js";

/**
 * The break between conditions. One class, shared by every check below.
 *
 * A second, narrower space list is how a field stops being a condition: the
 * parser ends the mention, and the reader then draws that field as prose.
 * Horizontal spaces count, including the ones an IME inserts that still look
 * like a space. A newline does not: message prose may start on the next line.
 */
export const CONDITION_BREAK = "[\\t\\p{Zs}]";
export const CONDITION_FIELDS = INTERACTION_CONDITION_FIELDS_SOURCE;
const QUOTED_DOUBLE = '"(?:[^"\\\\]|""|\\\\"|\\\\)*"';
const QUOTED_SINGLE = "'(?:[^'\\\\]|\\\\'|\\\\)*'";
const CONDITION = new RegExp(
  `^${CONDITION_BREAK}+(${CONDITION_FIELDS}):(${QUOTED_DOUBLE}|${QUOTED_SINGLE}|[^${CONDITION_DELIMITER_SOURCE}]+)`, "u");

/** `@machine:Laptop`: a condition written as the summon's first word. */
const CONDITION_SUMMON = new RegExp(`[@＠](?=(?:${CONDITION_FIELDS}):)`, "gu");
export const BOUND_DECLARATION_HEAD_RE = /^[@＠]([A-Za-z0-9][A-Za-z0-9._-]{0,63}):([1-9]\d{0,8})/u;

export function launchHeads(body: string) {
  if (!body || (!body.includes("@") && !body.includes("\uff20"))) return [];
  return [
    ...matchInteractionGrammar("launch.address.v1", body).map(match => ({
      start: match.start,
      end: match.end,
      name: match.arguments.name!,
      reuseSugar: Boolean(match.arguments.reuse),
    })),
    ...(body.length > MESSAGE_INTERACTION_LIMITS.bodyLength ? [] : [...body.matchAll(CONDITION_SUMMON)]
      .map(match => ({ start: match.index!, end: match.index!, name: undefined, reuseSugar: false }))
      .filter(candidate => isMentionOpenBoundary(body, candidate.start))),
  ].sort((left, right) => left.start - right.start);
}

/** Keep source positions identical in validation and in the Markdown exclusion map. */
export function* launchConditionWords(body: string, from: number, mentionStart?: number) {
  const openedByUnderscore = mentionStart !== undefined && body[mentionStart - 1] === "_";
  let end = from;
  // Condition-first syntax treats the leading @ as one space without
  // changing the source used for Markdown offsets or later conditions.
  const initial = from === mentionStart ? ` ${body.slice(from + 1)}` : body.slice(from);
  for (let match = CONDITION.exec(initial); match; match = CONDITION.exec(body.slice(end))) {
    const key = match[1]!;
    let rawValue = match[2]!;
    const start = end + match[0].length - key.length - rawValue.length - 1;
    let itemEnd = end + match[0].length;
    if (openedByUnderscore && rawValue.endsWith("_")) {
      // The single AST pass below verifies that the suffix really closes
      // emphasis. Interior underscores remain part of the condition.
      const trimmed = trimTrailingChar(rawValue, "_");
      if (trimmed.length) {
        itemEnd -= rawValue.length - trimmed.length;
        rawValue = trimmed;
      }
    }
    end = itemEnd;
    yield { key, rawValue, start, itemEnd };
  }
}

/** Quote contents belong to the enclosing declaration even if it fails
 * validation. Resolve this before addressing, retired-command checks and
 * selection derivation so those readers all skip the same value ranges. */
export function launchValueRanges(body: string): Array<{ start: number; end: number }> {
  if (!body.includes(":") || !/[@＠][\s\S]*[@＠]/u.test(body)) return [];
  const heads: Array<{ start: number; end: number }> = launchHeads(body).filter(head =>
    !head.name || head.name.toLowerCase() === "auto" || agentPresetForLauncher(head.name));
  for (const match of body.matchAll(/[@＠]/gu)) {
    const start = match.index!;
    const bound = BOUND_DECLARATION_HEAD_RE.exec(body.slice(start));
    if (bound && isMentionOpenBoundary(body, start)) {
      heads.push({ start, end: start + bound[0].length });
    }
  }
  const ranges: Array<{ start: number; end: number }> = [];
  let consumed = 0;
  for (const head of heads.sort((a, b) => a.start - b.start)) {
    if (head.start < consumed) continue;
    for (const { itemEnd, rawValue } of launchConditionWords(body, head.end, head.start)) {
      consumed = itemEnd;
      if (/[@＠]/u.test(rawValue)) ranges.push({ start: itemEnd - rawValue.length, end: itemEnd });
    }
  }
  return ranges;
}
