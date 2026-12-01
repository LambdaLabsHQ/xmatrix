import { GITHUB_PULL_REQUEST_FACT_METADATA_KEY, GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY, plainRecord } from "@xmatrix/protocol";
import { githubCommitCheckVerdict, githubRepositoryDelegated, type GitHubCommitCheckVerdict } from "./app-connectors";
import { ServiceUnavailable } from "./error-contract";
import { resolveGitHubSubscriptionRoutes } from "./github-subscription-route-directory";
import {
  githubIssueSourceRef,
  githubIssueSubscriptionCurrent,
  githubPullRequestClosed,
  githubPullRequestEventMessage,
  githubSettledCheckSuiteSha,
  githubWebhookIssueNumbers,
} from "./github-pull-request-subscription";
import {
  githubWebhookWorkflowRunAttempt,
  githubWebhookWorkflowRunId,
  githubWorkflowRunEventMessage,
  githubWorkflowRunHandoffMessage,
  githubWorkflowRunSourceRef,
  readGitHubWorkflowRunSuccessor,
  WORKFLOW_RUN_SUBSCRIPTION_FEATURES,
} from "./github-workflow-run-subscription";
import { wakeRestingInstances } from "./registration-launch-dispatch";
import { dispatchProductMessageAppend } from "./product-message-append";
import type { Env } from "./types";
import { appCommand, findAppConnection } from "./apps";
import {
  channelExposureReader,
  githubContentAllowedInChannel,
  type ChannelExposureReader,
} from "./github-channel-exposure";
import {
  githubDeliveryExcepted,
  githubFeatureForWebhookEvent,
  githubSubscriptionExceptions,
  githubRepositoryIsPublic,
  githubWebhookRepositoryIdentity,
  githubWebhookMessageBody,
} from "./github-subscription-domain";

function record(value: unknown): Record<string, unknown> {
  return plainRecord(value) ?? {};
}

/** GitHub's own outage, the same class a repository-token mint answers as unavailable. */
const GITHUB_API_OUTAGE = /^github_api_(?:429|5\d\d)$/u;

/** A rate limit already arrives as 429 (`fetchGitHubJson`), so a 403 left here is about access. */
const GITHUB_ACCESS_ANSWER = /^github_api_(?:403|404)$/u;

function githubApiOutage(error: unknown): boolean {
  return error instanceof Error && GITHUB_API_OUTAGE.test(error.message);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Read a settled verdict. The read has not posted a message, so a GitHub
 * outage is tried once more. A second outage refuses the delivery: GitHub
 * redelivers it. Acknowledging success would drop the verdict. Any other
 * failure is not replayed.
 */
async function readSettledCheckVerdict(read: () => Promise<GitHubCommitCheckVerdict>,
  delivery: string): Promise<GitHubCommitCheckVerdict | undefined> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await read();
    } catch (error) {
      if (!githubApiOutage(error)) {
        // The installation no longer reaches the repository or pull request
        // (403/404): GitHub's answer about access, which the installation's
        // owner changes, not a Hub fault. Anything else is ours to look at.
        (GITHUB_ACCESS_ANSWER.test(errorText(error)) ? console.warn : console.error)(
          "GitHub check verdict failed", { delivery, error: errorText(error) });
        return undefined;
      }
    }
  }
  throw new ServiceUnavailable("github_check_verdict_unavailable",
    "GitHub could not be read; the delivery will be retried");
}

export interface ProductGitHubWebhookDependencies {
  resolveRoutes: typeof resolveGitHubSubscriptionRoutes;
  append: typeof dispatchProductMessageAppend;
  exposure: ChannelExposureReader;
  checkVerdict: typeof githubCommitCheckVerdict;
  wake: typeof wakeRestingInstances;
  command: typeof appCommand;
  delegated: typeof githubSpaceRepositoryDelegated;
  successor: typeof readGitHubWorkflowRunSuccessor;
}

/**
 * Whether a Space takes this delivery: its GitHub connection links the
 * installation, and the administrator who linked it administers the
 * repository now. A repository added to the installation later, or one its
 * linker no longer administers, reaches no Channel of that Space.
 */
export async function githubSpaceRepositoryDelegated(env: Env, input: { spaceId: string; actorUserId: string;
  installationId: string; owner: string; repo: string; readScope?: "code-scanning" }): Promise<boolean> {
  const connection = await findAppConnection(env, { spaceId: input.spaceId, providerId: "github",
    actorUserId: input.actorUserId });
  return connection?.status === "configured" &&
    await githubRepositoryDelegated(env, connection, input.installationId, input.owner, input.repo, input.readScope);
}

/**
 * Route one GitHub delivery to the Channels subscribed to its repository or to
 * the issue or pull request it is about. A repository subscription posts every
 * event of its features; a pull request's subscription posts what its opener
 * needs to hear (githubPullRequestEventMessage) and ends when it closes. Like
 * any message a live Instance would receive, a post wakes the Channel's
 * resting Instances (docs/instance-sleep.md §3).
 */
export async function dispatchProductGitHubWebhook(input: {
  env: Env;
  event: string;
  delivery: string;
  payload: Record<string, unknown>;
}, dependencies: Partial<ProductGitHubWebhookDependencies> = {}): Promise<{ ok: true; delivered: number }> {
  const resolveRoutes = dependencies.resolveRoutes ?? resolveGitHubSubscriptionRoutes;
  const append = dependencies.append ?? dispatchProductMessageAppend;
  const exposure = dependencies.exposure ?? channelExposureReader(input.env);
  const checkVerdict = dependencies.checkVerdict ?? githubCommitCheckVerdict;
  const wake = dependencies.wake ?? wakeRestingInstances;
  const command = dependencies.command ?? appCommand;
  const delegatedTo = dependencies.delegated ?? githubSpaceRepositoryDelegated;
  const successorOf = dependencies.successor ?? readGitHubWorkflowRunSuccessor;
  const installationValue = record(input.payload.installation).id;
  const installationId = typeof installationValue === "string"
    ? installationValue.trim()
    : typeof installationValue === "number" ? String(installationValue) : "";
  const repository = githubWebhookRepositoryIdentity(input.payload);
  const feature = githubFeatureForWebhookEvent(input.event, input.payload);
  if (!installationId || !repository || !feature) return { ok: true, delivered: 0 };
  /* A private repository's events reach only Channels people outside the
     Space cannot read; unstated privacy counts as private. */
  // Security alerts remain restricted content even for a public repository.
  const repositoryPublic = input.event !== "code_scanning_alert" && githubRepositoryIsPublic(input.payload.repository);
  const repositoryName = `${repository.owner}/${repository.repo}`;
  const issues = new Map(githubWebhookIssueNumbers(input.event, input.payload)
    .map((number) => [githubIssueSourceRef(repositoryName, number), number]));
  const runId = githubWebhookWorkflowRunId(input.event, input.payload);
  const runSourceRef = runId === undefined ? undefined : githubWorkflowRunSourceRef(repositoryName, runId);
  const resolved = await resolveRoutes(input.env, installationId,
    [repository.sourceRef, ...issues.keys(), ...(runSourceRef ? [runSourceRef] : [])], feature);
  const delegated = new Map<string, Promise<boolean>>();
  for (const route of resolved) {
    if (!delegated.has(route.spaceId)) delegated.set(route.spaceId, delegatedTo(input.env, { spaceId: route.spaceId,
      actorUserId: route.authorityRootUserId, installationId, owner: repository.owner, repo: repository.repo,
      ...(feature === "code-scanning" ? { readScope: "code-scanning" as const } : {}) })
      .catch(() => false));
  }
  const routes = [];
  for (const route of resolved) if (await delegated.get(route.spaceId)) routes.push(route);
  const repositoryBody = githubWebhookMessageBody(input.event, input.payload, repository);
  /* Each pull request must still have this head; share reads across its routes. */
  const settledSha = githubSettledCheckSuiteSha(input.event, input.payload);
  const verdicts = new Map<number, Promise<GitHubCommitCheckVerdict | undefined>>();
  const closed = githubPullRequestClosed(input.event, input.payload);
  let delivered = 0;
  for (let offset = 0; offset < routes.length; offset += 8) {
    const batch = routes.slice(offset, offset + 8);
    const results = await Promise.all(batch.map(async (route): Promise<number> => {
      const principal = { kind: "user" as const, id: route.authorityRootUserId };
      /* A followed workflow run says only its verdict, and the verdict ends the relation. A cancelled run that
         another run of its workflow replaced hands the relation to that one, which says its own verdict. */
      if (route.sourceKind === "workflow_run") {
        if (route.sourceRef !== runSourceRef) return 0;
        const said = githubWorkflowRunEventMessage({ event: input.event, payload: input.payload, repository });
        if (!said) return 0;
        try {
          if (!await githubContentAllowedInChannel(exposure, { repositoryPublic, channelId: route.channelId,
            userId: route.authorityRootUserId })) return 0;
          let body = said.body;
          let fact = said.fact;
          if (said.cancelled) {
            const successor = await successorOf(input.env, { spaceId: route.spaceId, actorUserId: route.authorityRootUserId,
              owner: repository.owner, repo: repository.repo, payload: input.payload }).catch((error: unknown) => {
              console.warn("Workflow run successor unread", { channelId: route.channelId, error: errorText(error) });
              return undefined;
            });
            if (successor) {
              const handoff = githubWorkflowRunHandoffMessage({ run: said.run, repository: repositoryName, successor });
              body = handoff.body;
              fact = handoff.fact;
              if (successor.status !== "completed") {
                await command(input.env, "put-relation", {
                  commandId: `product:github-workflow-run:successor:${successor.id}:${route.channelId}`.slice(0, 200),
                  connectionId: route.connectionId, channelId: route.channelId, sourceKind: "workflow_run",
                  sourceRef: githubWorkflowRunSourceRef(repositoryName, successor.id),
                  features: WORKFLOW_RUN_SUBSCRIPTION_FEATURES, principal,
                });
              }
            }
          }
          // Each attempt of a run is its own verdict: a re-run's is a new message, not the first one's again.
          const attempt = githubWebhookWorkflowRunAttempt(input.payload);
          const key = `${runId}:${route.channelId}${attempt > 1 ? `:a${attempt}` : ""}`;
          const messageId = `app:github:run:${key}`.slice(0, 200);
          const response = await append(input.env, route.channelId, {
            commandId: `product:github-webhook:run:${key}`.slice(0, 200),
            messageId, channelId: route.channelId, body, principal, appAuthorId: "github",
            residual: { appMetadata: { [GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: fact } },
          });
          if (!response.ok) return 0;
          await wake(input.env, { commandId: `resting-wake:${messageId}`.slice(0, 200), channelId: route.channelId,
            sourceMessageId: messageId, prompt: body }).catch((error: unknown) => {
            console.error("Resting Instance wake failed", { channelId: route.channelId, messageId,
              error: error instanceof Error ? error.message : String(error) });
          });
          return 1;
        } finally {
          await command(input.env, "remove-relation", {
            commandId: `product:github-workflow-run:${input.delivery}:${route.channelId}:remove`.slice(0, 200),
            relationId: route.relationId, principal,
          }).catch((error: unknown) => {
            console.error("Workflow run subscription end failed", { channelId: route.channelId,
              error: error instanceof Error ? error.message : String(error) });
          });
        }
      }
      const number = route.sourceKind === "issue" ? issues.get(route.sourceRef) : undefined;
      if (route.sourceKind === "issue" &&
          (number === undefined || !githubIssueSubscriptionCurrent(input.event, input.payload, route.createdAt))) return 0;
      /* A repository subscription may leave out an account's issues, pull requests and actions. */
      if (route.sourceKind === "repository" &&
          githubDeliveryExcepted(input.payload, githubSubscriptionExceptions(route.features))) return 0;
      if (settledSha && number !== undefined && !verdicts.has(number)) {
        const pullNumber = number;
        verdicts.set(number, readSettledCheckVerdict(
          () => checkVerdict(input.env, installationId, repository.owner, repository.repo, settledSha, pullNumber),
          input.delivery));
      }
      const verdict = number === undefined ? undefined : await verdicts.get(number);
      const said = number === undefined ? { body: repositoryBody } : githubPullRequestEventMessage({
        event: input.event, payload: input.payload, repository, number,
        ...(verdict ? { verdict } : {}) });
      const body = said?.body;
      const fact = said && "fact" in said ? said.fact : undefined;
      /* A closed pull request ends its subscription, said or not. */
      const end = number !== undefined && closed
        ? () => command(input.env, "remove-relation", {
          commandId: `product:github-pull-request:${input.delivery}:${route.channelId}:remove`.slice(0, 200),
          relationId: route.relationId, principal,
        }).catch((error: unknown) => {
          console.error("Pull request subscription end failed", { channelId: route.channelId,
            error: error instanceof Error ? error.message : String(error) });
        })
        : undefined;
      try {
        if (!body) return 0;
        if (!await githubContentAllowedInChannel(exposure, { repositoryPublic, channelId: route.channelId,
          userId: route.authorityRootUserId })) return 0;
        /* A verdict is one message per settling, whichever suite's delivery reports it. */
        const key = number !== undefined && verdict && verdict.state !== "pending"
          ? `ci:${settledSha}:${number}:${verdict.settledAt}`
          : input.delivery;
        const messageId = `app:github:${key}:${route.channelId}`.slice(0, 200);
        const response = await append(input.env, route.channelId, {
          commandId: `product:github-webhook:${key}:${route.channelId}`.slice(0, 200),
          messageId,
          channelId: route.channelId,
          body,
          principal,
          appAuthorId: "github",
          ...(fact ? { residual: { appMetadata: { [GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: fact } } } : {}),
        });
        if (!response.ok) return 0;
        await wake(input.env, { commandId: `resting-wake:${messageId}`.slice(0, 200), channelId: route.channelId,
          sourceMessageId: messageId, prompt: body }).catch((error: unknown) => {
          console.error("Resting Instance wake failed", { channelId: route.channelId, messageId,
            error: error instanceof Error ? error.message : String(error) });
        });
        return 1;
      } finally {
        await end?.();
      }
    }));
    delivered += results.reduce((sum, value) => sum + value, 0);
  }
  return { ok: true, delivered };
}
