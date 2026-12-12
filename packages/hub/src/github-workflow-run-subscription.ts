import {
  normalizeGitHubWorkflowRunName,
  type GitHubWorkflowRunRef,
} from "@xmatrix/protocol";
import { appCommand, findAppConnection } from "./apps";
import { upsertChannelGitHubFact } from "./channel-messages";
import {
  githubConnectionInstallationFor, listGitHubWorkflowRuns, readGitHubWorkflowRun, type GitHubWorkflowRunListed,
} from "./app-connectors";
import {
  commitGroupShaForWorkflowRun,
  mergeGitHubWorkflowRunGroupFact,
  workflowRunBlockMessageId,
  workflowRunGroupBlockMetadata,
} from "./github-fact-block-state";
import {
  githubSubscriptionPlacementFields, record, text, withGitHubSubscriptionAnchor, withGitHubSubscriptionSubscribers,
  type GitHubRepositoryFeature,
} from "./github-subscription-domain";
import type { Env } from "./types";

/*
 * A conversation follows GitHub Actions workflow runs in place: commit-bound
 * runs on the same `head_sha` (release intents, trains, version releases,
 * cancelled & replaced runs) share one commit block, while commit-independent
 * runs each update their own single block. Terminal completion wakes only the
 * explicit subscribing Agent Instance(s); failure also posts a short alert reply.
 */

/** `workflow_run` deliveries are the `status` feature (github-subscription-domain). */
export const WORKFLOW_RUN_SUBSCRIPTION_FEATURES: GitHubRepositoryFeature[] = ["status"];

const WORKFLOW_RUN_URL = /^https:\/\/github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)\/actions\/runs\/(\d{1,20})(?:\/(?:attempts\/\d+|job\/\d+)?)?\/?(?:[?#].*)?$/u;

export class WorkflowRunUrlInvalid extends Error {
  constructor() {
    super("A workflow run is named by its https://github.com/<owner>/<repo>/actions/runs/<id> URL");
  }
}

export function githubWorkflowRunSourceRef(repository: string, runId: number): string {
  return `github:run:${repository}#${runId}`.toLowerCase();
}

/** The repository and run id a workflow run URL names. */
export function parseGitHubWorkflowRunUrl(value: unknown): { owner: string; repo: string; runId: number } {
  const match = WORKFLOW_RUN_URL.exec(typeof value === "string" ? value.trim() : "");
  const runId = Number(match?.[3]);
  if (!match || !Number.isSafeInteger(runId) || runId <= 0) throw new WorkflowRunUrlInvalid();
  return { owner: match[1]!, repo: match[2]!, runId };
}

/** The run a `workflow_run` delivery is about, when it is one. */
export function githubWebhookWorkflowRunId(event: string, payload: Record<string, unknown>): number | undefined {
  if (event !== "workflow_run") return undefined;
  const id = Number(record(payload.workflow_run).id);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

/** Which attempt of its run a `workflow_run` delivery reports: a re-run is the same run, tried again. */
export function githubWebhookWorkflowRunAttempt(payload: Record<string, unknown>): number {
  const attempt = Number(record(payload.workflow_run).run_attempt);
  return Number.isSafeInteger(attempt) && attempt > 0 ? attempt : 1;
}

export function workflowRunVerdictWord(conclusion: string): string {
  return conclusion === "success" ? "passed" : conclusion === "failure" ? "failed" : conclusion || "completed";
}

/** Extract normalized run context from a `workflow_run` webhook payload. */
export function githubWebhookWorkflowRunContext(input: {
  event: string;
  payload: Record<string, unknown>;
  repository: { owner: string; repo: string; url: string };
}): {
  runId: number;
  attempt: number;
  action: string;
  completed: boolean;
  cancelled: boolean;
  conclusion: string;
  verdict: string;
  run: GitHubWorkflowRunRef;
  commitSha?: string;
  startedAt?: string;
} | undefined {
  if (input.event !== "workflow_run") return undefined;
  const run = record(input.payload.workflow_run);
  const runId = Number(run.id);
  if (!Number.isSafeInteger(runId) || runId <= 0) return undefined;
  const action = text(input.payload.action);
  const completed = action === "completed";
  const running = action === "in_progress" || action === "requested";
  if (!completed && !running) return undefined;
  const conclusion = text(run.conclusion) || (completed ? "completed" : "");
  const number = Number(run.run_number);
  const displayTitle = text(run.display_title) || text(run.name);
  const runRef: GitHubWorkflowRunRef = {
    name: normalizeGitHubWorkflowRunName(displayTitle),
    ...(Number.isSafeInteger(number) && number > 0 ? { number } : {}),
    url: text(run.html_url) || `${input.repository.url}/actions/runs/${runId}`,
  };
  const pullRequestNumbers = Array.isArray(run.pull_requests)
    ? run.pull_requests
      .map((item) => Number(record(item).number))
      .filter((num) => Number.isSafeInteger(num) && num > 0)
    : [];
  const defaultBranch = text(record(input.payload.repository).default_branch) || "main";
  const commitSha = commitGroupShaForWorkflowRun({
    headSha: text(run.head_sha),
    headBranch: text(run.head_branch),
    defaultBranch,
    displayTitle,
    event: text(run.event),
    pullRequestNumbers,
  });
  const startedAt = text(run.run_started_at) || text(run.created_at) || undefined;
  return {
    runId,
    attempt: githubWebhookWorkflowRunAttempt(input.payload),
    action,
    completed,
    cancelled: completed && conclusion === "cancelled",
    conclusion,
    verdict: workflowRunVerdictWord(conclusion),
    run: runRef,
    ...(commitSha ? { commitSha } : {}),
    ...(startedAt ? { startedAt } : {}),
  };
}

/**
 * The run that took a cancelled one's place: the first later run of the same workflow on the same branch that
 * was not cancelled itself.
 */
export function githubWorkflowRunSuccessor(runs: readonly GitHubWorkflowRunListed[], cancelledRunId: number):
  GitHubWorkflowRunListed | undefined {
  return runs.filter((run) => run.id > cancelledRunId && !(run.status === "completed" && run.conclusion === "cancelled"))
    .sort((a, b) => a.id - b.id)[0];
}

/** Reads the run that took a cancelled run's place, through the Space's GitHub connection; none when unknown. */
export async function readGitHubWorkflowRunSuccessor(env: Env, input: { spaceId: string; actorUserId: string;
  owner: string; repo: string; payload: Record<string, unknown> }): Promise<GitHubWorkflowRunListed | undefined> {
  const run = record(input.payload.workflow_run);
  const runId = Number(run.id);
  const workflowId = Number(run.workflow_id);
  const branch = text(run.head_branch);
  if (!Number.isSafeInteger(runId) || !Number.isSafeInteger(workflowId) || workflowId <= 0 || !branch) return undefined;
  const connection = await findAppConnection(env, { spaceId: input.spaceId, providerId: "github",
    actorUserId: input.actorUserId });
  if (connection?.status !== "configured") return undefined;
  return githubWorkflowRunSuccessor(await listGitHubWorkflowRuns(env, connection, { owner: input.owner, repo: input.repo },
    { workflowId, branch }), runId);
}

export interface WorkflowRunSubscriptionDependencies {
  findConnection: typeof findAppConnection;
  installationFor: typeof githubConnectionInstallationFor;
  readRun: typeof readGitHubWorkflowRun;
  command: typeof appCommand;
  upsertFact: typeof upsertChannelGitHubFact;
}

/**
 * `xmatrix channel subscribe <run URL>`: an Agent subscribes its conversation
 * to a workflow run, as its owner. Stores `subscriber:<instanceId>` alongside
 * the relation features so terminal completion wakes the subscriber without
 * posting a new block or waking peers.
 */
export async function subscribeRunToWorkflowRun(env: Env, input: {
  spaceId: string;
  channelId: string;
  ownerUserId: string;
  commandId: string;
  url: unknown;
  subscriberInstanceId?: string;
  underMessageId?: string;
  afterMessageId?: string;
}, dependencies: Partial<WorkflowRunSubscriptionDependencies> = {}): Promise<{
  repository: string; runId: number; subscription: "subscribed" | "completed" | "unreachable";
  conclusion?: string; name?: string; url?: string;
  blockMessageId?: string; underMessageId?: string; afterMessageId?: string;
}> {
  const { owner, repo, runId } = parseGitHubWorkflowRunUrl(input.url);
  const repository = `${owner}/${repo}`;
  const unreachable = { repository, runId, subscription: "unreachable" as const };
  const connection = await (dependencies.findConnection ?? findAppConnection)(env, { spaceId: input.spaceId,
    providerId: "github", actorUserId: input.ownerUserId });
  if (!connection || connection.status !== "configured") return unreachable;
  try {
    await (dependencies.installationFor ?? githubConnectionInstallationFor)(env, connection, owner, repo);
  } catch {
    return unreachable;
  }
  const run = await (dependencies.readRun ?? readGitHubWorkflowRun)(env, connection, { owner, repo }, runId)
    .catch(() => undefined);
  if (!run) return unreachable;
  const named = { ...(run.name ? { name: run.name } : {}), ...(run.url ? { url: run.url } : {}) };
  if (run.status === "completed") {
    return { repository, runId, subscription: "completed", conclusion: run.conclusion || "completed", ...named };
  }
  const features = withGitHubSubscriptionAnchor(
    withGitHubSubscriptionSubscribers(WORKFLOW_RUN_SUBSCRIPTION_FEATURES, [input.subscriberInstanceId]),
    { underMessageId: input.underMessageId, afterMessageId: input.afterMessageId },
  );
  await (dependencies.command ?? appCommand)(env, "put-relation", {
    commandId: `product:github-workflow-run:${input.commandId}`.slice(0, 200),
    connectionId: connection.id, channelId: input.channelId, sourceKind: "workflow_run",
    sourceRef: githubWorkflowRunSourceRef(repository, runId),
    features,
    principal: { kind: "user", id: input.ownerUserId },
  });
  const commitSha = commitGroupShaForWorkflowRun({
    headSha: run.headSha,
    headBranch: run.headBranch,
    displayTitle: run.name,
    event: run.event,
    pullRequestNumbers: run.pullRequestNumbers,
  });
  const blockMessageId = workflowRunBlockMessageId({ repository, runId, channelId: input.channelId, commitSha });
  if (dependencies.upsertFact || (env as { RELAY_POSTGRES?: unknown }).RELAY_POSTGRES) {
    await (dependencies.upsertFact ?? upsertChannelGitHubFact)(env, {
      commandId: `product:github-workflow-run-init:${input.commandId}:${input.channelId}`.slice(0, 200),
      channelId: input.channelId,
      messageId: blockMessageId,
      principal: { kind: "user", id: input.ownerUserId },
      ...githubSubscriptionPlacementFields(input),
      merge: (existing) => {
        const merged = mergeGitHubWorkflowRunGroupFact(existing, {
          repository,
          ...(commitSha ? { commitSha } : {}),
          run: {
            runId,
            name: run.name || `Workflow run #${runId}`,
            ...(run.runNumber > 0 ? { number: run.runNumber } : {}),
            url: run.url || `https://github.com/${repository}/actions/runs/${runId}`,
            status: "running",
            ...(run.startedAt ? { startedAt: run.startedAt } : {}),
          },
        });
        return {
          body: merged.body,
          appMetadata: workflowRunGroupBlockMetadata(merged.fact),
          unchanged: merged.unchanged,
          terminal: false,
        };
      },
    }).catch((error: unknown) => {
      console.warn("Initial workflow run fact block creation failed", {
        channelId: input.channelId, repository, runId,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }
  return {
    repository,
    runId,
    subscription: "subscribed",
    blockMessageId,
    ...githubSubscriptionPlacementFields(input),
    ...named,
  };
}
