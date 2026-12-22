/**
 * The single `@agent:new|once[!][:<workspace>]` and
 * `@agent:<n>:handoff:@<successor>` mention grammar.
 *
 * Composer completion and the Hub's authoritative parse must accept exactly the
 * same text. When each side kept its own copy they drifted: the composer never
 * recognised `:once` or the `!` parallel override, and a mention written inside
 * brackets parsed on the Hub while the composer treated it as ordinary text.
 * Every surface that reads or writes this grammar imports from here.
 */
import {
  agentInvocationTailLength as mbtAgentInvocationTailLength,
  githubRepositoryReference as mbtGithubRepositoryReference,
  isAbsoluteLocalPath as mbtIsAbsoluteLocalPath,
  isAutoHandoffSuccessor as mbtIsAutoHandoffSuccessor,
  parseHandoffInstanceTarget as mbtParseHandoffInstanceTarget,
  repoSummonReference as mbtRepoSummonReference,
} from "#mbt/authority_mentions";
import { interactionMentionScanner, matchInteractionGrammar } from "./message-interaction-grammar.js";
import { agentPresetForLauncher } from "./agent-presets.js";
import { MENTION_BASE_OPEN_CHAR_SOURCE } from "./mention-boundary.js";

/** Raw fragment so surfaces that embed the name in a larger pattern share this definition. */
export const AGENT_NAME_SOURCE = "[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}";
export const AGENT_NAME_PATTERN = new RegExp(`^${AGENT_NAME_SOURCE}$`, "u");

/** A mention opens at the start of a message or after a shared open boundary (or emphasis delimiter validated by AST). */
const MENTION_OPEN = `(?:^|[${MENTION_BASE_OPEN_CHAR_SOURCE}*_])`;
/** Lazy so the shortest name that still reaches a start action wins. */
const MENTION_TARGET = "[^\\s\\]})]+?";
const CREATE_ACTION = ":(?:new|once)!?";
/**
 * Whitespace, a closing bracket, Markdown emphasis `*`, or full-width sentence
 * punctuation closes a mention. ASCII sentence separators stay out: they occur
 * inside Windows paths and dotted names.
 */
const MENTION_TERMINATOR = "\\s\\]})*，。！？；、）】》」』";
/** A quoted tail carries a path containing whitespace; a doubled quote is one literal quote. */
const WORKSPACE_TAIL = `(?::(?:"(?:[^"]|"")*"|[^${MENTION_TERMINATOR}]+))?`;
/** A mention closes at end of message or before whitespace, a bracket, or sentence punctuation. */
const MENTION_CLOSE = `(?=[${MENTION_TERMINATOR}]|$)`;

/** Preserve complete lifecycle tails, including quoted paths and dotted names. */
export function agentInvocationTailLength(tail: string): number | undefined {
  const length = mbtAgentInvocationTailLength(tail);
  return length >= 0 ? length : undefined;
}

/**
 * Fresh global scanner over a whole message body, capturing the `@`-less target.
 * Returns a new RegExp per call because `lastIndex` on a shared `/g` instance
 * makes repeated scans of different bodies skip matches.
 */
export function createInstanceMentionScanner(): RegExp {
  return new RegExp(
    `${MENTION_OPEN}[@＠](${MENTION_TARGET}${CREATE_ACTION}${WORKSPACE_TAIL})${MENTION_CLOSE}`,
    "giu",
  );
}

export function rebornInstanceMentionScanner(): RegExp {
  return interactionMentionScanner("lifecycle.reborn.v1");
}

/** Existing-instance addresses; selecting them for status reads performs no action. */
export function existingInstanceMentionScanner(): RegExp {
  return new RegExp(`${MENTION_OPEN}[@＠](${AGENT_NAME_SOURCE}:[1-9]\\d*)(?![\\w-])`, "giu");
}

/** Bare `@codex` is an abstract capability shout; trailing ASCII `?` is syntactic
 * sugar for `reuse:idle`. Instance ordinals and `:new`/`:once`/`:reborn`/`:handoff`
 * keep their existing grammar. */
export function parseHarnessCapabilityMentions(body: string): Array<{
  harness: string; start: number; end: number; text: string; reuse?: "idle";
}> {
  const mentions: Array<{ harness: string; start: number; end: number; text: string; reuse?: "idle" }> = [];
  for (const { start, end, arguments: args } of matchInteractionGrammar("launch.address.v1", body)) {
    const preset = agentPresetForLauncher(args.name!);
    if (!preset) continue;
    mentions.push({
      harness: preset.id,
      start,
      end,
      text: body.slice(start, end),
      ...(args.reuse ? { reuse: "idle" as const } : {}),
    });
  }
  return mentions;
}

/**
 * `@agent:new:<path>` is machine-routed, so only an absolute path can identify
 * the registered directory together with that machine. Relative paths and
 * home-directory shorthand depend on daemon process state and are not summon
 * identities.
 */
/** @testonly */
export function isAbsoluteLocalPath(value: string): boolean {
  return mbtIsAbsoluteLocalPath(value);
}

/**
 * The canonical reference a repo summon carries, normalised from a git remote or
 * from what a human typed after `:new:`. Both directions must agree, so this is
 * the only definition:
 * - never emits credentials, query, or fragment into channel-visible text
 * - GitHub remotes collapse to `owner/repo` (the daemon reads that as GitHub)
 * - non-GitHub remotes keep a sanitized cloneable HTTPS/SSH URL
 * - bare `owner/repo` is accepted as typed
 * - local filesystem references and unparseable values yield no repo reference
 *
 * The daemon canonicalises further when it keys its repo pool, so alternate
 * spellings of one repository still resolve to a single local clone.
 */
export function repoSummonReference(value: string): string | undefined {
  return mbtRepoSummonReference(value);
}

/**
 * The GitHub repository a reference names, in the one spelling GitHub's API
 * uses. `repoSummonReference` normalizes every GitHub remote to bare
 * `owner/repo` and leaves every other code host carrying its scheme or host, so
 * a two-segment result is exactly the GitHub case.
 *
 * This is the only place that decides "is this a GitHub repository reference":
 * the Space's launch targets, the machine's repository-token mint, and the
 * composer all read the same answer.
 */
export function githubRepositoryReference(
  value: string,
): { owner: string; repo: string } | undefined {
  const ref = mbtGithubRepositoryReference(value);
  return ref ? { owner: ref.owner, repo: ref.repo } : undefined;
}

export interface ParsedHandoffInstanceMention {
  /** Original `@`-less target text including `:<ordinal>:handoff:@<successor>`. */
  target: string;
  sourceAgentName: string;
  channelInstanceId: number;
  successorName: string;
}

/** `handoff:@auto`: xMatrix picks the successor, on any machine. */
export function isAutoHandoffSuccessor(value: string): boolean {
  return mbtIsAutoHandoffSuccessor(value);
}

/**
 * Parse `@<existing>:<n>:handoff:@<successor>` from the `@`-less target.
 * Incomplete forms (`:handoff` with no successor) and destination ordinals
 * return null so Hub and the composer reject the same spellings.
 */
export function parseHandoffInstanceTarget(raw: string): ParsedHandoffInstanceMention | null {
  const parsed = mbtParseHandoffInstanceTarget(raw);
  return parsed
    ? {
        target: parsed.target,
        sourceAgentName: parsed.sourceAgentName,
        channelInstanceId: parsed.channelInstanceId,
        successorName: parsed.successorName,
      }
    : null;
}

/**
 * Fresh global scanner over a whole message body, capturing the `@`-less
 * handoff target. A new RegExp per call so `lastIndex` cannot skip bodies.
 */
export function handoffInstanceMentionScanner(): RegExp {
  return interactionMentionScanner("lifecycle.handoff.v1");
}

/**
 * A handoff mention ending at the caret. Capture group 1 is the source
 * ordinal, group 2 is the successor text typed so far (without a leading `@`).
 * The successor group is `""` for a trailing `:handoff:` or `:handoff:@`.
 */
export const HANDOFF_INSTANCE_MENTION_AT_CARET_RE = new RegExp(
  `[@＠]${MENTION_TARGET}:([1-9]\\d*):handoff:(?:[@＠]([^\\s\\]})]*))?$`,
  "u",
);
