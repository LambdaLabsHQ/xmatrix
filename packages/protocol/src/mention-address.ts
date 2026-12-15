/**
 * The one scanner that decides which `@` in a message addresses whom.
 *
 * There used to be two: one in the Hub, deciding who gets an attention row,
 * and one in the web client, deciding which text becomes a mention chip. They
 * were written to agree and did not. The web rule required the character after
 * a name to come from a fixed punctuation set, so `@codex的输出` was a mention
 * to the Hub -- which notified codex -- and ordinary text to the client, which
 * rendered no chip. A reader got a notification for a mention they could not
 * see in the message.
 *
 * That is not a bug either copy could be "fixed" into agreement, because
 * agreement was never checkable: two loops over two token tables with two
 * boundary rules drift again on the next edit. So the grammar lives here once
 * and both sides call it.
 *
 * What this scanner does NOT decide is who a token belongs to. It reports the
 * spans and the token each one matched; mapping a token to a person or an
 * agent is the caller's, because only the Hub can see a Space's membership and
 * only the client knows what it is allowed to render.
 */

import { agentInvocationTailLength } from "./agent-mention.js";
import { isMentionCloseBoundary, isMentionOpenBoundary } from "./mention-boundary.js";

const MENTION_CONTROL_TAIL = /^(?::(?:[1-9]\d*|[A-Za-z0-9/@-]+(?:_[A-Za-z0-9/@-]+)*))+/u;

/** Names that address every member of a Channel rather than one. */
export const MENTION_BROADCAST_NAMES: readonly string[] = ["everyone", "channel", "all", "here"];

export interface MentionAddressMatch {
  /** Index of the `@` itself. */
  start: number;
  /** Index just past the mention, control tail included. */
  end: number;
  /** The matched token, already canonical (trimmed, lowercased). */
  token: string;
}

/** Validate an opening position in the original, undecoded message. */
export function isMentionAddressStart(body: string, index: number): boolean {
  return (body[index] === "@" || body[index] === "＠") && isMentionOpenBoundary(body, index);
}

/** The single canonical form a token is compared in. */
export function canonicalMentionToken(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Tokens ordered so the longest wins.
 *
 * Without this `@codex-mba` resolves to `codex`, because a shorter registered
 * name is a prefix of some longer one someone will eventually register.
 * Duplicates collapse, so a caller may pass the same token from several
 * sources without changing the result.
 */
export function mentionAddressTokens(names: Iterable<string>): string[] {
  const tokens = new Set<string>();
  for (const name of names) {
    const token = canonicalMentionToken(name || "");
    if (token) tokens.add(token);
  }
  return [...tokens].sort((left, right) => right.length - left.length);
}

function mentionAddressCloseOk(body: string, end: number): boolean {
  if (isMentionCloseBoundary(body, end)) return true;
  // Allow a single ASCII `?` right after a human/address mention (`Hey @Daniel?`)
  // or reuse sugar (`@claude?`), while keeping fullwidth `？` (`要不要叫 @claude？`)
  // and `??` rejected.
  return body[end] === "?" && isMentionCloseBoundary(body, end + 1);
}

/**
 * A name has to end where the mention ends, or `@codexfoo` addresses codex.
 *
 * Identifier characters (`[a-zA-Z0-9-]`) always continue the name. Underscore
 * closes only when peeling trailing emphasis reaches a valid close boundary
 * (`_@codex_` vs `@codex_v2`). Control tails (`:1`, `:new`, `:handoff:...`)
 * are validated once consumed.
 */
function nameEndsHere(body: string, nameEnd: number, rawRest: string, name: string): boolean {
  if (rawRest.length < name.length) return false;
  if (rawRest.slice(0, name.length).toLowerCase() !== name) return false;
  const after = rawRest.slice(name.length);
  if (!after) return true;
  const next = after[0]!;
  if (/[a-zA-Z0-9-]/u.test(next)) return false;
  if (next === ":") {
    if (agentInvocationTailLength(after) !== undefined || MENTION_CONTROL_TAIL.test(after)) {
      return true;
    }
  }
  return mentionAddressCloseOk(body, nameEnd);
}

/**
 * Every mention in the body, in order, longest token first at each position.
 *
 * `tokens` must come from {@link mentionAddressTokens}; passing an unsorted
 * list quietly reintroduces the prefix bug this ordering exists to prevent.
 */
export function scanMentionAddresses(
  body: string,
  tokens: readonly string[],
): MentionAddressMatch[] {
  if (!body || tokens.length === 0) return [];
  const matches: MentionAddressMatch[] = [];

  for (let index = 0; index < body.length; index += 1) {
    const character = body[index];
    if (character !== "@" && character !== "＠") continue;
    if (!isMentionOpenBoundary(body, index)) continue;

    // Slice the original string before lowercasing so characters whose lowercase
    // form changes UTF-16 length (e.g. `İ` -> `i\u0307`) never shift offsets.
    const rawRest = body.slice(index + 1);
    const token = tokens.find((candidate) => nameEndsHere(body, index + 1 + candidate.length, rawRest, candidate));
    if (!token) continue;

    const suffix = rawRest.slice(token.length);
    const tailLength = agentInvocationTailLength(suffix) ?? MENTION_CONTROL_TAIL.exec(suffix)?.[0].length ?? 0;
    const end = index + 1 + token.length + tailLength;
    if (!mentionAddressCloseOk(body, end)) continue;
    matches.push({ start: index, end, token });
    // Resume past this mention so a control tail cannot be rescanned as one.
    index = end - 1;
  }

  return matches;
}
