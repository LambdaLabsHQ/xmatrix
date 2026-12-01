import { appCommand, findAppConnection } from "./apps";
import { githubConnectionInstallationFor, listGitHubWorkflowRuns, readGitHubWorkflowRun, type GitHubWorkflowRunListed } from "./app-connectors";
import { record, text, type GitHubRepositoryFeature } from "./github-subscription-domain";
import type { Env } from "./types";

/*
 * A conversation follows one GitHub Actions workflow run, as it follows a pull
 * request it opened (github-pull-request-subscription.ts): the run's verdict
 * comes back as one message when it completes, and the relation ends then. An
 * Agent that started a release train or a dispatched workflow ends its turn
 * instead of polling GitHub (`gh run watch` asks every three seconds, and
 * every Agent on every machine spends one owner's REST quota), and is woken
 * by the verdict.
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

/** How a message names a run: its title, with a commit in it cut to seven characters, its number and its link. */
function runLabel(run: { name: string; number: string; url: string }): string {
  // A run name often carries its commit (`Release train from 5a840e2bf4…`): seven characters name it, as GitHub does.
  const name = (run.name || "Workflow run").replace(/\b([0-9a-f]{7})[0-9a-f]{33}\b/gu, "$1");
  return `[${name}${run.number ? ` #${run.number}` : ""}](${run.url})`;
}

const verdictWord = (conclusion: string) =>
  conclusion === "success" ? "passed" : conclusion === "failure" ? "failed" : conclusion || "completed";

/**
 * The verdict a followed run posts once it completes; nothing before. A run that is re-run completes again
 * and says so again: each attempt is its own verdict. `cancelled` marks a run that may have been replaced
 * (github-workflow-run-subscription's successor).
 */
export function githubWorkflowRunEventMessage(input: {
  event: string;
  payload: Record<string, unknown>;
  repository: { owner: string; repo: string; url: string };
}): { body: string; completed: true; cancelled: boolean; label: string } | undefined {
  if (input.event !== "workflow_run" || input.payload.action !== "completed") return undefined;
  const run = record(input.payload.workflow_run);
  const conclusion = text(run.conclusion) || "completed";
  const label = runLabel({ name: text(run.display_title) || text(run.name), number: text(run.run_number),
    url: text(run.html_url) || `${input.repository.url}/actions/runs/${text(run.id)}` });
  const ref = `${input.repository.owner}/${input.repository.repo}`;
  return { body: `Workflow run ${label} in ${ref} ${verdictWord(conclusion)}.`, completed: true,
    cancelled: conclusion === "cancelled", label };
}

/**
 * The run that took a cancelled one's place: the first later run of the same workflow on the same branch that
 * was not cancelled itself. A newer run in a concurrency group cancels the older one (a release train that a
 * newer train replaces does); whoever followed the old run wants the verdict of the one that went on instead.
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

/** What a followed run that was cancelled says when another run took its place, and how that one stands. */
export function githubWorkflowRunHandoffMessage(input: { label: string; repository: string;
  successor: GitHubWorkflowRunListed }): string {
  const next = runLabel({ name: input.successor.name, number: input.successor.runNumber ? String(input.successor.runNumber) : "",
    url: input.successor.url });
  return input.successor.status === "completed"
    ? `Workflow run ${input.label} in ${input.repository} was cancelled; ${next} took its place and ${verdictWord(input.successor.conclusion)}.`
    : `Workflow run ${input.label} in ${input.repository} was cancelled; ${next} took its place, and this conversation follows it now.`;
}

export interface WorkflowRunSubscriptionDependencies {
  findConnection: typeof findAppConnection;
  installationFor: typeof githubConnectionInstallationFor;
  readRun: typeof readGitHubWorkflowRun;
  command: typeof appCommand;
}

/**
 * `xmatrix channel subscribe <run URL>`: an Agent subscribes its conversation
 * to a workflow run, as its owner. A run that already completed is answered
 * with its conclusion and not subscribed; one the Space's GitHub connection
 * does not reach is not subscribed either.
 */
export async function subscribeRunToWorkflowRun(env: Env, input: {
  spaceId: string; channelId: string; ownerUserId: string; commandId: string; url: unknown;
}, dependencies: Partial<WorkflowRunSubscriptionDependencies> = {}): Promise<{
  repository: string; runId: number; subscription: "subscribed" | "completed" | "unreachable";
  conclusion?: string; name?: string; url?: string;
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
  await (dependencies.command ?? appCommand)(env, "put-relation", {
    commandId: `product:github-workflow-run:${input.commandId}`.slice(0, 200),
    connectionId: connection.id, channelId: input.channelId, sourceKind: "workflow_run",
    sourceRef: githubWorkflowRunSourceRef(repository, runId),
    features: WORKFLOW_RUN_SUBSCRIPTION_FEATURES,
    principal: { kind: "user", id: input.ownerUserId },
  });
  return { repository, runId, subscription: "subscribed", ...named };
}
