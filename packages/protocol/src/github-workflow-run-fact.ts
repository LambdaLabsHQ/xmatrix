import { boundedGitHubFactMessageId, isoFactTimestamp, nonEmptyFactString } from "./github-fact-common.js";

/**
 * A fact GitHub reported about a followed workflow run or a commit's grouped
 * release/workflow runs (updated in place as each stage completes, cancels, or
 * is replaced by a successor). Only the Hub writes `xmatrix*` metadata.
 */

export const GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY = "xmatrixGitHubWorkflowRun";

export interface GitHubWorkflowRunRef {
  name: string;
  number?: number;
  url: string;
}

export type GitHubWorkflowRunGroupState = "running" | "passed" | "failed" | "cancelled";
export type GitHubWorkflowRunEntryStatus = "running" | "passed" | "failed" | "cancelled" | "handed_off";

export interface GitHubWorkflowRunGroupEntry {
  runId: number;
  attempt?: number;
  name: string;
  number?: number;
  url: string;
  status: GitHubWorkflowRunEntryStatus;
  verdict?: string;
  replacedByRunId?: number;
  /** ISO-8601 UTC timestamp when this run attempt started (GitHub `run_started_at ?? created_at`). */
  startedAt?: string;
}

export type GitHubWorkflowRunGroupFact = {
  kind: "group";
  /** `owner/name`. */
  repository: string;
  /** 7-char commit SHA when aggregating runs for a commit; absent for standalone commit-independent runs. */
  commitSha?: string;
  state: GitHubWorkflowRunGroupState;
  runs: GitHubWorkflowRunGroupEntry[];
  /** Last failed `runId:attempt` that already posted a failure alert reply block. */
  lastAlertedFailureKey?: string;
};

export type GitHubWorkflowRunFact =
  | GitHubWorkflowRunGroupFact
  | ({
      /** `owner/name`. */
      repository: string;
      run: GitHubWorkflowRunRef;
    } & (
      | { kind: "completed"; verdict: string }
      | { kind: "handed_off"; replacedBy: GitHubWorkflowRunRef }
      | { kind: "replaced_and_completed"; replacedBy: GitHubWorkflowRunRef; verdict: string }
    ));

const GITHUB_URL = /^https:\/\/github\.com\//u;
/** A commit in a run's name: seven characters name it, as GitHub does. */
const FULL_SHA = /\b([0-9a-f]{7})[0-9a-f]{33}\b/gu;
const HEX_SHA = /^[0-9a-f]{7,40}$/iu;

const VALID_GROUP_STATES = new Set<GitHubWorkflowRunGroupState>(["running", "passed", "failed", "cancelled"]);
const VALID_ENTRY_STATUSES = new Set<GitHubWorkflowRunEntryStatus>([
  "running", "passed", "failed", "cancelled", "handed_off",
]);

const WORKFLOW_RUN_LINK = String.raw`\[(.+?)(?: #(\d+))?\]\((https:\/\/github\.com\/[^)\s]+)\)`;
const LEGACY_COMPLETED_BODY = new RegExp(`^Workflow run ${WORKFLOW_RUN_LINK} in (\\S+) ([\\w-]+)\\.$`, "u");
const LEGACY_HANDOFF_BODY = new RegExp(
  `^Workflow run ${WORKFLOW_RUN_LINK} in (\\S+) was cancelled; ${WORKFLOW_RUN_LINK} took its place(?:, and this conversation follows it now| and ([\\w-]+))\\.$`,
  "u",
);

function exhaustive(value: never): never {
  throw new Error(`Unhandled GitHub workflow run fact: ${JSON.stringify(value)}`);
}

/** Shorten embedded 40-char commit SHAs in a workflow run name to GitHub's 7-char form. */
export function normalizeGitHubWorkflowRunName(name: string): string {
  return (name.trim() || "Workflow run").replace(FULL_SHA, "$1");
}

/** Deterministic messageId for a commit-grouped workflow/release block in a Channel. */
export function githubCommitRunBlockMessageId(repository: string, commitSha: string, channelId: string): string {
  const sha = commitSha.trim().toLowerCase().slice(0, 7);
  return boundedGitHubFactMessageId("app:github:commit:", repository, `@${sha}:${channelId.trim()}`);
}

/** Deterministic messageId for a standalone (commit-independent) workflow run block in a Channel. */
export function githubStandaloneRunBlockMessageId(runId: number, channelId: string): string {
  return `app:github:run:${runId}:${channelId.trim()}`.slice(0, 200);
}

function runLabel(run: GitHubWorkflowRunRef): string {
  const name = normalizeGitHubWorkflowRunName(run.name);
  return `[${name}${run.number ? ` #${run.number}` : ""}](${run.url})`;
}

/** Human-readable status label for a commit/workflow run group. */
export function githubWorkflowRunGroupStateLabel(state: GitHubWorkflowRunGroupState): string {
  switch (state) {
    case "running":
      return "运行中";
    case "passed":
      return "已通过";
    case "failed":
      return "失败";
    case "cancelled":
      return "已取消";
  }
}

function workflowRunFailureVerdictLabel(verdict: string | undefined): string {
  if (!verdict || verdict === "failed") return "失败";
  switch (verdict) {
    case "timed_out":
      return "失败（超时）";
    case "action_required":
      return "失败（需要处理）";
    case "startup_failure":
      return "启动失败";
    case "stale":
      return "失败（已过期）";
    default:
      return `失败（${verdict}）`;
  }
}

/** Human-readable status label for a single workflow run entry inside a group. */
export function githubWorkflowRunEntryStatusLabel(
  entry: Pick<GitHubWorkflowRunGroupEntry, "status" | "verdict" | "replacedByRunId">,
): string {
  switch (entry.status) {
    case "running":
      return "运行中";
    case "passed":
      return "通过";
    case "failed":
      return workflowRunFailureVerdictLabel(entry.verdict);
    case "cancelled":
      return "已取消";
    case "handed_off":
      return entry.replacedByRunId ? `已取消（由 #${entry.replacedByRunId} 接替）` : "已取消（已接替）";
  }
}

/** Plain-text/markdown body for a followed workflow run or commit-grouped block. */
export function formatGitHubWorkflowRunFact(fact: GitHubWorkflowRunFact): string {
  if (fact.kind === "group") {
    const stateLabel = githubWorkflowRunGroupStateLabel(fact.state);
    if (fact.commitSha) {
      const head = `Commit \`${fact.commitSha.slice(0, 7)}\`（${fact.repository}）· ${stateLabel}`;
      const lines = fact.runs.map((entry) => `- ${runLabel(entry)} · ${githubWorkflowRunEntryStatusLabel(entry)}`);
      return lines.length > 0 ? `${head}\n${lines.join("\n")}` : head;
    }
    const primary = fact.runs[fact.runs.length - 1];
    const head = primary
      ? `${runLabel(primary)}（${fact.repository}）· ${stateLabel}`
      : `工作流（${fact.repository}）· ${stateLabel}`;
    if (fact.runs.length <= 1) return head;
    const lines = fact.runs.map((entry) => `- ${runLabel(entry)} · ${githubWorkflowRunEntryStatusLabel(entry)}`);
    return `${head}\n${lines.join("\n")}`;
  }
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
  const name = nonEmptyFactString(record.name);
  const url = nonEmptyFactString(record.url);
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

function parseGroupEntry(value: unknown): GitHubWorkflowRunGroupEntry | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const runId = record.runId;
  const ref = parseWorkflowRunRefObject(record);
  const status = record.status;
  if (typeof runId !== "number" || !Number.isSafeInteger(runId) || runId <= 0 || !ref ||
      typeof status !== "string" || !VALID_ENTRY_STATUSES.has(status as GitHubWorkflowRunEntryStatus)) {
    return undefined;
  }
  const attempt = typeof record.attempt === "number" && Number.isSafeInteger(record.attempt) && record.attempt > 0
    ? record.attempt : undefined;
  const verdict = nonEmptyFactString(record.verdict);
  const replacedByRunId = typeof record.replacedByRunId === "number" &&
    Number.isSafeInteger(record.replacedByRunId) && record.replacedByRunId > 0
    ? record.replacedByRunId : undefined;
  const startedAt = isoFactTimestamp(record.startedAt);
  return {
    runId,
    ...(attempt ? { attempt } : {}),
    ...ref,
    status: status as GitHubWorkflowRunEntryStatus,
    ...(verdict ? { verdict } : {}),
    ...(replacedByRunId ? { replacedByRunId } : {}),
    ...(startedAt ? { startedAt } : {}),
  };
}

/** The workflow run fact a message's metadata carries, or undefined when absent or malformed. */
export function githubWorkflowRunFactOf(metadata: unknown): GitHubWorkflowRunFact | undefined {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return undefined;
  const value = (metadata as Record<string, unknown>)[GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY];
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const fact = value as Record<string, unknown>;
  const repository = nonEmptyFactString(fact.repository);
  if (!repository) return undefined;
  if (fact.kind === "group") {
    const state = fact.state;
    if (typeof state !== "string" || !VALID_GROUP_STATES.has(state as GitHubWorkflowRunGroupState)) {
      return undefined;
    }
    const runs = (Array.isArray(fact.runs) ? fact.runs : [])
      .map(parseGroupEntry)
      .filter((entry): entry is GitHubWorkflowRunGroupEntry => entry !== undefined);
    if (runs.length === 0) return undefined;
    const commitSha = nonEmptyFactString(fact.commitSha);
    const lastAlertedFailureKey = nonEmptyFactString(fact.lastAlertedFailureKey);
    return {
      kind: "group",
      repository,
      ...(commitSha && HEX_SHA.test(commitSha) ? { commitSha: commitSha.toLowerCase().slice(0, 7) } : {}),
      state: state as GitHubWorkflowRunGroupState,
      runs,
      ...(lastAlertedFailureKey ? { lastAlertedFailureKey } : {}),
    };
  }
  const run = parseWorkflowRunRefObject(fact.run);
  if (!run) return undefined;
  if (fact.kind === "completed") {
    const verdict = nonEmptyFactString(fact.verdict);
    return verdict ? { kind: "completed", repository, run, verdict } : undefined;
  }
  const replacedBy = parseWorkflowRunRefObject(fact.replacedBy);
  if (!replacedBy) return undefined;
  if (fact.kind === "handed_off") return { kind: "handed_off", repository, run, replacedBy };
  if (fact.kind === "replaced_and_completed") {
    const verdict = nonEmptyFactString(fact.verdict);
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
