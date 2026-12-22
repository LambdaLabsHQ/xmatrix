import {
  formatGitHubWorkflowRunFactJson as mbtFormatGitHubWorkflowRunFactJson,
  githubCommitRunBlockMessageId as mbtGitHubCommitRunBlockMessageId,
  githubStandaloneRunBlockMessageId as mbtGitHubStandaloneRunBlockMessageId,
  githubWorkflowRunEntryStatusLabel as mbtGitHubWorkflowRunEntryStatusLabel,
  githubWorkflowRunFactOfJson as mbtGitHubWorkflowRunFactOfJson,
  githubWorkflowRunGroupStateLabel as mbtGitHubWorkflowRunGroupStateLabel,
  normalizeGitHubWorkflowRunName as mbtNormalizeGitHubWorkflowRunName,
  parseLegacyGitHubWorkflowRunBodyJson as mbtParseLegacyGitHubWorkflowRunBodyJson,
} from "#mbt/connector_manifests";
import {
  encodeMbtSentinelJson,
  shieldLoneSurrogatesInString,
  unshieldLoneSurrogatesInValue,
} from "./plain-record.js";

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

/** Shorten embedded 40-char commit SHAs in a workflow run name to GitHub's 7-char form. */
export function normalizeGitHubWorkflowRunName(name: string): string {
  return mbtNormalizeGitHubWorkflowRunName(name);
}

/** Deterministic messageId for a commit-grouped workflow/release block in a Channel. */
export function githubCommitRunBlockMessageId(repository: string, commitSha: string, channelId: string): string {
  return mbtGitHubCommitRunBlockMessageId(repository, commitSha, channelId);
}

/** Deterministic messageId for a standalone (commit-independent) workflow run block in a Channel. */
export function githubStandaloneRunBlockMessageId(runId: number, channelId: string): string {
  return mbtGitHubStandaloneRunBlockMessageId(runId, channelId);
}

/** Human-readable status label for a commit/workflow run group. */
export function githubWorkflowRunGroupStateLabel(state: GitHubWorkflowRunGroupState): string {
  return mbtGitHubWorkflowRunGroupStateLabel(state);
}

/** Human-readable status label for a single workflow run entry inside a group. */
export function githubWorkflowRunEntryStatusLabel(
  entry: Pick<GitHubWorkflowRunGroupEntry, "status" | "verdict" | "replacedByRunId">,
): string {
  return mbtGitHubWorkflowRunEntryStatusLabel(entry.status, entry.verdict, entry.replacedByRunId ?? 0);
}

/** Plain-text/markdown body for a followed workflow run or commit-grouped block. */
export function formatGitHubWorkflowRunFact(fact: GitHubWorkflowRunFact): string {
  const formatted = mbtFormatGitHubWorkflowRunFactJson(encodeMbtSentinelJson(fact));
  if (formatted === undefined) {
    throw new Error(`Unhandled GitHub workflow run fact: ${JSON.stringify(fact)}`);
  }
  return unshieldLoneSurrogatesInValue(formatted);
}

/** The workflow run fact a message's metadata carries, or undefined when absent or malformed. */
export function githubWorkflowRunFactOf(metadata: unknown): GitHubWorkflowRunFact | undefined {
  const raw = mbtGitHubWorkflowRunFactOfJson(encodeMbtSentinelJson(metadata));
  return raw !== undefined ? unshieldLoneSurrogatesInValue(JSON.parse(raw) as GitHubWorkflowRunFact) : undefined;
}

/**
 * Bounded legacy decoder for `app:github:run:` messages stored before the Hub
 * began writing `xmatrixGitHubWorkflowRun` metadata.
 */
export function parseLegacyGitHubWorkflowRunBody(body: string): GitHubWorkflowRunFact | undefined {
  const shielded = shieldLoneSurrogatesInString(body);
  const raw = mbtParseLegacyGitHubWorkflowRunBodyJson(shielded.text);
  if (raw === undefined) return undefined;
  const parsed = JSON.parse(raw) as GitHubWorkflowRunFact;
  return shielded.shielded ? unshieldLoneSurrogatesInValue(parsed) : parsed;
}
