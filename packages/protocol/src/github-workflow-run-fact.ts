/**
 * A fact GitHub reported about a followed workflow run: its verdict, or the
 * later run of the same workflow that replaced a cancelled one. The Hub writes
 * it beside the message text so clients render every variant exhaustively
 * instead of reverse-engineering prose. Only the Hub writes `xmatrix*` metadata.
 */

export const GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY = "xmatrixGitHubWorkflowRun";

export interface GitHubWorkflowRunRef {
  name: string;
  number?: number;
  url: string;
}

export type GitHubWorkflowRunFact = {
  /** `owner/name`. */
  repository: string;
  run: GitHubWorkflowRunRef;
} & (
  | { kind: "completed"; verdict: string }
  | { kind: "handed_off"; replacedBy: GitHubWorkflowRunRef }
  | { kind: "replaced_and_completed"; replacedBy: GitHubWorkflowRunRef; verdict: string }
);

const GITHUB_URL = /^https:\/\/github\.com\//u;
/** A commit in a run's name: seven characters name it, as GitHub does. */
const FULL_SHA = /\b([0-9a-f]{7})[0-9a-f]{33}\b/gu;

const WORKFLOW_RUN_LINK = String.raw`\[(.+?)(?: #(\d+))?\]\((https:\/\/github\.com\/[^)\s]+)\)`;
const LEGACY_COMPLETED_BODY = new RegExp(`^Workflow run ${WORKFLOW_RUN_LINK} in (\\S+) ([\\w-]+)\\.$`, "u");
const LEGACY_HANDOFF_BODY = new RegExp(
  `^Workflow run ${WORKFLOW_RUN_LINK} in (\\S+) was cancelled; ${WORKFLOW_RUN_LINK} took its place(?:, and this conversation follows it now| and ([\\w-]+))\\.$`,
  "u",
);

function exhaustive(value: never): never {
  throw new Error(`Unhandled GitHub workflow run fact: ${JSON.stringify(value)}`);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

/** Shorten embedded 40-char commit SHAs in a workflow run name to GitHub's 7-char form. */
export function normalizeGitHubWorkflowRunName(name: string): string {
  return (name.trim() || "Workflow run").replace(FULL_SHA, "$1");
}

function runLabel(run: GitHubWorkflowRunRef): string {
  const name = normalizeGitHubWorkflowRunName(run.name);
  return `[${name}${run.number ? ` #${run.number}` : ""}](${run.url})`;
}

/** Plain-text body for a followed workflow run fact, shared by Hub and legacy parsers. */
export function formatGitHubWorkflowRunFact(fact: GitHubWorkflowRunFact): string {
  const lead = `Workflow run ${runLabel(fact.run)} in ${fact.repository}`;
  switch (fact.kind) {
    case "completed":
      return `${lead} ${fact.verdict}.`;
    case "handed_off":
      return `${lead} was cancelled; ${runLabel(fact.replacedBy)} took its place, and this conversation follows it now.`;
    case "replaced_and_completed":
      return `${lead} was cancelled; ${runLabel(fact.replacedBy)} took its place and ${fact.verdict}.`;
    default:
      return exhaustive(fact);
  }
}

function parseWorkflowRunRefObject(value: unknown): GitHubWorkflowRunRef | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const name = nonEmptyString(record.name);
  const url = nonEmptyString(record.url);
  if (!name || !url || !GITHUB_URL.test(url)) return undefined;
  if (record.number !== undefined) {
    if (typeof record.number !== "number" || !Number.isSafeInteger(record.number) || record.number <= 0) {
      return undefined;
    }
  }
  return {
    name: normalizeGitHubWorkflowRunName(name),
    ...(typeof record.number === "number" ? { number: record.number } : {}),
    url,
  };
}

/** The workflow run fact a message's metadata carries, or undefined when absent or malformed. */
export function githubWorkflowRunFactOf(metadata: unknown): GitHubWorkflowRunFact | undefined {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return undefined;
  const value = (metadata as Record<string, unknown>)[GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY];
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const fact = value as Record<string, unknown>;
  const repository = nonEmptyString(fact.repository);
  const run = parseWorkflowRunRefObject(fact.run);
  if (!repository || !run) return undefined;
  if (fact.kind === "completed") {
    const verdict = nonEmptyString(fact.verdict);
    return verdict ? { kind: "completed", repository, run, verdict } : undefined;
  }
  const replacedBy = parseWorkflowRunRefObject(fact.replacedBy);
  if (!replacedBy) return undefined;
  if (fact.kind === "handed_off") return { kind: "handed_off", repository, run, replacedBy };
  if (fact.kind === "replaced_and_completed") {
    const verdict = nonEmptyString(fact.verdict);
    return verdict ? { kind: "replaced_and_completed", repository, run, replacedBy, verdict } : undefined;
  }
  return undefined;
}

function parsedLegacyRunRef(name: string, rawNumber: string | undefined, url: string): GitHubWorkflowRunRef {
  const number = rawNumber ? Number(rawNumber) : undefined;
  return {
    name: normalizeGitHubWorkflowRunName(name),
    ...(number && Number.isSafeInteger(number) && number > 0 ? { number } : {}),
    url,
  };
}

/**
 * Bounded legacy decoder for `app:github:run:` messages stored before the Hub
 * began writing `xmatrixGitHubWorkflowRun` metadata.
 */
export function parseLegacyGitHubWorkflowRunBody(body: string): GitHubWorkflowRunFact | undefined {
  const trimmed = body.trim();
  const completed = LEGACY_COMPLETED_BODY.exec(trimmed);
  if (completed) {
    return {
      kind: "completed",
      repository: completed[4]!,
      run: parsedLegacyRunRef(completed[1]!, completed[2], completed[3]!),
      verdict: completed[5]!,
    };
  }
  const handoff = LEGACY_HANDOFF_BODY.exec(trimmed);
  if (!handoff) return undefined;
  const run = parsedLegacyRunRef(handoff[1]!, handoff[2], handoff[3]!);
  const replacedBy = parsedLegacyRunRef(handoff[5]!, handoff[6], handoff[7]!);
  const repository = handoff[4]!;
  return handoff[8]
    ? { kind: "replaced_and_completed", repository, run, replacedBy, verdict: handoff[8] }
    : { kind: "handed_off", repository, run, replacedBy };
}
