import { EVENT_CARD_METADATA_KEY, genericConnectorEventCard, GITHUB_PULL_REQUEST_FACT_METADATA_KEY, legacyConnectorEventCard, plainRecord } from "@xmatrix/protocol";
import { githubCommitCheckVerdict, githubRepositoryDelegated, type GitHubCommitCheckVerdict } from "./app-connectors";
import { upsertChannelGitHubFact } from "./channel-messages";
import { connectorFactMessageId } from "./connectors/event-ingress";
import { ServiceUnavailable } from "./error-contract";
import { resolveGitHubSubscriptionRoutes } from "./github-subscription-route-directory";
import {
  githubSubscriptionBlockMessageId,
  githubSubscriptionBlockToken,
  mergeGitHubPullRequestStatusFact,
  mergeGitHubWorkflowRunGroupFact,
  pullRequestStatusBlockKey,
  pullRequestStatusBlockMetadata,
  workflowRunBlockMessageId,
  workflowRunConclusionStatus,
  workflowRunGroupBlockMetadata,
} from "./github-fact-block-state";
import {
  githubIssueSourceRef,
  githubIssueSubscriptionCurrent,
  githubPullRequestClosed,
  githubPullRequestEventByAuthor,
  githubPullRequestEventMessage,
  githubPullRequestPendingReviewUpdate,
  githubPullRequestRunningCiSha,
  githubPullRequestRunningCiStartedAt,
  githubSettledCheckSuiteSha,
  githubWebhookIssueNumbers,
  reportPullRequestSubscriptionFailure,
} from "./github-pull-request-subscription";
import {
  githubWebhookWorkflowRunContext,
  githubWebhookWorkflowRunId,
  githubWorkflowRunSourceRef,
  readGitHubWorkflowRunSuccessor,
  WORKFLOW_RUN_SUBSCRIPTION_FEATURES,
  workflowRunVerdictWord,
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
  githubSubscriptionAnchor,
  githubSubscriptionExceptions,
  githubSubscriptionSubscribers,
  githubRepositoryIsPublic,
  githubRepositoryWebhookEvent,
  githubWebhookRepositoryIdentity,
  text,
  withGitHubSubscriptionAnchor,
  withGitHubSubscriptionSubscribers,
  type GitHubSubscriptionPlacement,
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
        (GITHUB_ACCESS_ANSWER.test(errorText(error)) ? console.warn : console.error)(
          "GitHub check verdict failed", { delivery, error: errorText(error) });
        return undefined;
      }
    }
  }
  throw new ServiceUnavailable("github_check_verdict_unavailable",
    "GitHub could not be read; the delivery will be retried");
}

async function wakeRestingSubscribers(input: {
  env: Env;
  wake: typeof wakeRestingInstances;
  channelId: string;
  sourceMessageId: string;
  prompt: string;
  subscriberInstanceIds: readonly string[];
  wokenLiveInstanceIds: readonly string[];
  terminal: boolean;
  alertedFailure: boolean;
}): Promise<void> {
  if (!input.terminal && !input.alertedFailure) return;
  const logFailure = (error: unknown) => {
    console.error("Resting Instance wake failed", {
      channelId: input.channelId,
      messageId: input.sourceMessageId,
      error: error instanceof Error ? error.message : String(error),
    });
  };
  if (input.subscriberInstanceIds.length > 0) {
    const live = new Set(input.wokenLiveInstanceIds);
    for (const instanceId of input.subscriberInstanceIds) {
      if (live.has(instanceId)) continue;
      await input.wake(input.env, {
        commandId: `resting-wake:${input.sourceMessageId}:${instanceId}`.slice(0, 200),
        channelId: input.channelId,
        sourceMessageId: input.sourceMessageId,
        targetInstanceId: instanceId,
        prompt: input.prompt,
      }).catch(logFailure);
    }
    return;
  }
  // Legacy relations created before subscriber instance tracking keep waking on terminal/failure events.
  await input.wake(input.env, {
    commandId: `resting-wake:${input.sourceMessageId}`.slice(0, 200),
    channelId: input.channelId,
    sourceMessageId: input.sourceMessageId,
    prompt: input.prompt,
  }).catch(logFailure);
}

export interface ProductGitHubWebhookDependencies {
  resolveRoutes: typeof resolveGitHubSubscriptionRoutes;
  append: typeof dispatchProductMessageAppend;
  upsertFact: typeof upsertChannelGitHubFact;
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
 * repository now.
 */
export async function githubSpaceRepositoryDelegated(env: Env, input: { spaceId: string; actorUserId: string;
  installationId: string; owner: string; repo: string; readScope?: "code-scanning" }): Promise<boolean> {
  const connection = await findAppConnection(env, { spaceId: input.spaceId, providerId: "github",
    actorUserId: input.actorUserId });
  return connection?.status === "configured" &&
    await githubRepositoryDelegated(env, connection, input.installationId, input.owner, input.repo, input.readScope);
}

async function isInvalidReplyTargetResponse(response: Response): Promise<boolean> {
  if (response.ok || response.status !== 400) return false;
  const payload = typeof response.clone === "function"
    ? await response.clone().json().catch(() => undefined) as { code?: unknown } | undefined
    : undefined;
  return payload?.code === "invalid_reply_target";
}

async function appendGitHubMessageAndWake(input: {
  env: Env;
  append: ProductGitHubWebhookDependencies["append"];
  wake: ProductGitHubWebhookDependencies["wake"];
  channelId: string;
  messageId: string;
  commandId: string;
  body: string;
  principal: { kind: "user"; id: string };
  upsertFact?: boolean;
  residual?: Record<string, unknown>;
}): Promise<number> {
  let response = await input.append(input.env, input.channelId, {
    commandId: input.commandId,
    messageId: input.messageId,
    channelId: input.channelId,
    body: input.body,
    principal: input.principal,
    appAuthorId: "github",
    ...(input.upsertFact ? { upsertFact: true } : {}),
    ...(input.residual ? { residual: input.residual } : {}),
  });
  if (input.residual?.replyToMessageId && await isInvalidReplyTargetResponse(response)) {
    const { replyToMessageId: _dropped, ...restResidual } = input.residual;
    response = await input.append(input.env, input.channelId, {
      commandId: `${input.commandId}:no-reply`.slice(0, 200),
      messageId: input.messageId,
      channelId: input.channelId,
      body: input.body,
      principal: input.principal,
      appAuthorId: "github",
      ...(input.upsertFact ? { upsertFact: true } : {}),
      ...(Object.keys(restResidual).length > 0 ? { residual: restResidual } : {}),
    });
  }
  if (!response.ok) return 0;
  const payload = typeof response.clone === "function"
    ? await response.clone().json().catch(() => undefined) as { mode?: unknown } | undefined
    : undefined;
  if (payload?.mode === "unchanged") return 1;
  await input.wake(input.env, {
    commandId: `resting-wake:${input.messageId}`.slice(0, 200),
    channelId: input.channelId,
    sourceMessageId: input.messageId,
    prompt: input.body,
  }).catch((error: unknown) => {
    console.error("Resting Instance wake failed", {
      channelId: input.channelId,
      messageId: input.messageId,
      error: error instanceof Error ? error.message : String(error),
    });
  });
  return 1;
}

async function notifyFailureAlertAndWakeSubscribers(input: {
  env: Env;
  append: ProductGitHubWebhookDependencies["append"];
  wake: ProductGitHubWebhookDependencies["wake"];
  channelId: string;
  principal: { kind: "user"; id: string };
  blockMessageId: string;
  alertKey: string;
  subscribers: string[];
  outcome: {
    body: string;
    terminal?: boolean;
    shouldAlertFailure?: boolean;
    failureAlertBody?: string;
  };
  wokenLiveInstanceIds: string[];
}): Promise<void> {
  let alertMessageId: string | undefined;
  if (input.outcome.shouldAlertFailure && input.outcome.failureAlertBody) {
    alertMessageId = `app:github:alert:${input.alertKey}:${input.channelId}`.slice(0, 200);
    const alertCard = legacyConnectorEventCard("app:github", input.outcome.failureAlertBody)
      ?? genericConnectorEventCard({
        providerId: "github",
        providerLabel: "GitHub",
        feature: "failed",
        title: input.outcome.failureAlertBody.split("\n", 1)[0] ?? "GitHub check failed",
      });
    const alertCommandId = `product:github-alert:${input.alertKey}:${input.channelId}`.slice(0, 200);
    const alertAppMetadata = { [EVENT_CARD_METADATA_KEY]: { ...alertCard, tone: "bad" } };
    const alertBase = {
      messageId: alertMessageId,
      channelId: input.channelId,
      body: input.outcome.failureAlertBody,
      principal: input.principal,
      appAuthorId: "github",
      // Deliver failure alert as work ONLY to subscribing live Instances (peers
      // receive context); legacy pre-rollout relations with no recorded
      // subscribers omit this field to preserve wake-all compatibility.
      ...(input.subscribers.length > 0 ? { wakeSubscriberInstanceIds: input.subscribers } : {}),
    };
    const alertResponse = await input.append(input.env, input.channelId, {
      ...alertBase,
      commandId: alertCommandId,
      residual: {
        replyToMessageId: input.blockMessageId,
        appMetadata: alertAppMetadata,
      },
    });
    if (await isInvalidReplyTargetResponse(alertResponse)) {
      await input.append(input.env, input.channelId, {
        ...alertBase,
        commandId: `${alertCommandId}:no-reply`.slice(0, 200),
        residual: { appMetadata: alertAppMetadata },
      });
    }
  }
  await wakeRestingSubscribers({
    env: input.env,
    wake: input.wake,
    channelId: input.channelId,
    sourceMessageId: alertMessageId ?? input.blockMessageId,
    prompt: input.outcome.failureAlertBody ?? input.outcome.body,
    subscriberInstanceIds: input.subscribers,
    wokenLiveInstanceIds: input.wokenLiveInstanceIds,
    terminal: Boolean(input.outcome.terminal),
    alertedFailure: Boolean(alertMessageId),
  });
}

function upsertPullRequestStatusBlock(input: {
  env: Env;
  upsertFact: ProductGitHubWebhookDependencies["upsertFact"];
  commandId: string;
  channelId: string;
  messageId: string;
  principal: { kind: "user"; id: string };
  subscriberInstanceIds?: string[];
  placement?: GitHubSubscriptionPlacement;
  update: Parameters<typeof mergeGitHubPullRequestStatusFact>[1];
  allowTerminal?: boolean;
}) {
  return input.upsertFact(input.env, {
    commandId: input.commandId,
    channelId: input.channelId,
    messageId: input.messageId,
    principal: input.principal,
    ...(input.subscriberInstanceIds ? { subscriberInstanceIds: input.subscriberInstanceIds } : {}),
    ...(input.placement?.underMessageId ? { underMessageId: input.placement.underMessageId } : {}),
    ...(input.placement?.afterMessageId ? { afterMessageId: input.placement.afterMessageId } : {}),
    merge: (existing) => {
      const merged = mergeGitHubPullRequestStatusFact(existing, input.update);
      return {
        body: merged.body,
        appMetadata: pullRequestStatusBlockMetadata(merged.fact),
        unchanged: merged.unchanged,
        terminal: input.allowTerminal === false ? false : merged.terminal,
        shouldAlertFailure: merged.shouldAlertFailure,
        ...(merged.failureAlertBody ? { failureAlertBody: merged.failureAlertBody } : {}),
      };
    },
  });
}

/**
 * Route one GitHub delivery to the Channels subscribed to its repository, PR,
 * or workflow run. PR and commit/workflow-run lifecycles edit one deterministic
 * block per PR / commit in place; terminal transitions wake ONLY explicitly
 * subscribing Agent Instances (live via targeted `work`, resting via
 * `targetInstanceId`), while CI/release failures also append one short alert
 * reply block (deduped per SHA / run attempt).
 */
export async function dispatchProductGitHubWebhook(input: {
  env: Env;
  event: string;
  delivery: string;
  payload: Record<string, unknown>;
}, dependencies: Partial<ProductGitHubWebhookDependencies> = {}): Promise<{ ok: true; delivered: number }> {
  const resolveRoutes = dependencies.resolveRoutes ?? resolveGitHubSubscriptionRoutes;
  const append = dependencies.append ?? dispatchProductMessageAppend;
  const upsertFact = dependencies.upsertFact ?? upsertChannelGitHubFact;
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
  const repositoryEvent = githubRepositoryWebhookEvent(input.event, input.payload, repository);
  /* Each pull request must still have this head; share reads across its routes. */
  const settledSha = githubSettledCheckSuiteSha(input.event, input.payload);
  const runningCiSha = githubPullRequestRunningCiSha(input.event, input.payload);
  const runningCiStartedAt = githubPullRequestRunningCiStartedAt(input.event, input.payload);
  const pendingReviewUpdate = githubPullRequestPendingReviewUpdate(input.event, input.payload);
  const verdicts = new Map<number, Promise<GitHubCommitCheckVerdict | undefined>>();
  const closed = githubPullRequestClosed(input.event, input.payload);
  let delivered = 0;
  for (let offset = 0; offset < routes.length; offset += 8) {
    const batch = routes.slice(offset, offset + 8);
    const results = await Promise.all(batch.map(async (route): Promise<number> => {
      const principal = { kind: "user" as const, id: route.authorityRootUserId };
      if (route.sourceKind === "workflow_run") {
        if (route.sourceRef !== runSourceRef) return 0;
        const ctx = githubWebhookWorkflowRunContext({ event: input.event, payload: input.payload, repository });
        if (!ctx) return 0;
        try {
          if (!await githubContentAllowedInChannel(exposure, { repositoryPublic, channelId: route.channelId,
            userId: route.authorityRootUserId })) return 0;
          const subscribers = githubSubscriptionSubscribers(route.features);
          const anchorPlacement = githubSubscriptionAnchor(route.features);
          const overrideBlockMessageId = githubSubscriptionBlockMessageId(route.features);
          const blockMessageId = workflowRunBlockMessageId({
            repository: repositoryName,
            runId: ctx.runId,
            channelId: route.channelId,
            commitSha: ctx.commitSha,
            overrideBlockMessageId,
          });
          let successorEntry: {
            runId: number;
            name: string;
            number?: number;
            url: string;
            status: "running" | "passed" | "failed" | "cancelled";
            verdict?: string;
            startedAt?: string;
          } | undefined;
          if (ctx.cancelled) {
            const successor = await successorOf(input.env, { spaceId: route.spaceId, actorUserId: route.authorityRootUserId,
              owner: repository.owner, repo: repository.repo, payload: input.payload }).catch((error: unknown) => {
              console.warn("Workflow run successor unread", { channelId: route.channelId, error: errorText(error) });
              return undefined;
            });
            if (successor) {
              const successorCompleted = successor.status === "completed";
              const successorVerdict = successorCompleted ? workflowRunVerdictWord(successor.conclusion) : undefined;
              successorEntry = {
                runId: successor.id,
                name: successor.name,
                ...(successor.runNumber > 0 ? { number: successor.runNumber } : {}),
                url: successor.url || `https://github.com/${repositoryName}/actions/runs/${successor.id}`,
                status: successorCompleted ? workflowRunConclusionStatus(successor.conclusion) : "running",
                ...(successorVerdict ? { verdict: successorVerdict } : {}),
                ...(successor.startedAt ? { startedAt: successor.startedAt } : {}),
              };
              if (!successorCompleted) {
                const carriedFeatures = withGitHubSubscriptionAnchor(
                  withGitHubSubscriptionSubscribers(WORKFLOW_RUN_SUBSCRIPTION_FEATURES, subscribers),
                  anchorPlacement,
                );
                const blockTag = !ctx.commitSha ? githubSubscriptionBlockToken(blockMessageId) : undefined;
                await command(input.env, "put-relation", {
                  commandId: `product:github-workflow-run:successor:${successor.id}:${route.channelId}`.slice(0, 200),
                  connectionId: route.connectionId, channelId: route.channelId, sourceKind: "workflow_run",
                  sourceRef: githubWorkflowRunSourceRef(repositoryName, successor.id),
                  features: blockTag ? [...carriedFeatures, blockTag] : carriedFeatures,
                  principal,
                });
              }
            }
          }
          const upsertResult = await upsertFact(input.env, {
            commandId: `product:github-webhook:run:${ctx.runId}:a${ctx.attempt}:${ctx.action}:${input.delivery}:${route.channelId}`.slice(0, 200),
            channelId: route.channelId,
            messageId: blockMessageId,
            principal,
            subscriberInstanceIds: subscribers,
            ...(anchorPlacement?.underMessageId ? { underMessageId: anchorPlacement.underMessageId } : {}),
            ...(anchorPlacement?.afterMessageId ? { afterMessageId: anchorPlacement.afterMessageId } : {}),
            merge: (existing) => {
              const merged = mergeGitHubWorkflowRunGroupFact(existing, {
                repository: repositoryName,
                ...(ctx.commitSha ? { commitSha: ctx.commitSha } : {}),
                run: {
                  runId: ctx.runId,
                  attempt: ctx.attempt,
                  name: ctx.run.name,
                  ...(ctx.run.number ? { number: ctx.run.number } : {}),
                  url: ctx.run.url,
                  status: ctx.completed ? workflowRunConclusionStatus(ctx.conclusion) : "running",
                  ...(ctx.completed ? { verdict: ctx.verdict } : {}),
                  ...(ctx.startedAt ? { startedAt: ctx.startedAt } : {}),
                },
                ...(successorEntry ? { successor: successorEntry } : {}),
              });
              return {
                body: merged.body,
                appMetadata: workflowRunGroupBlockMetadata(merged.fact),
                unchanged: merged.unchanged,
                terminal: merged.terminal,
                shouldAlertFailure: merged.shouldAlertFailure,
                ...(merged.failureAlertBody ? { failureAlertBody: merged.failureAlertBody } : {}),
              };
            },
          });
          await notifyFailureAlertAndWakeSubscribers({
            env: input.env,
            append,
            wake,
            channelId: route.channelId,
            principal,
            blockMessageId,
            alertKey: `run:${ctx.runId}:a${ctx.attempt}`,
            subscribers,
            outcome: upsertResult.outcome,
            wokenLiveInstanceIds: upsertResult.wokenLiveInstanceIds,
          });
          return 1;
        } finally {
          if (ctx.completed) {
            await command(input.env, "remove-relation", {
              commandId: `product:github-workflow-run:${input.delivery}:${route.channelId}:remove`.slice(0, 200),
              relationId: route.relationId, principal,
            }).catch((error: unknown) => {
              reportPullRequestSubscriptionFailure("workflow_end", error);
            });
          }
        }
      }

      const number = route.sourceKind === "issue" ? issues.get(route.sourceRef) : undefined;
      if (route.sourceKind === "issue" &&
          (number === undefined || !githubIssueSubscriptionCurrent(input.event, input.payload, route.createdAt))) return 0;
      /* A repository subscription may leave out an account's issues, pull requests and actions. */
      if (route.sourceKind === "repository" &&
          githubDeliveryExcepted(input.payload, githubSubscriptionExceptions(route.features))) return 0;

      const appendDelivery = (body: string, residual?: Record<string, unknown>) =>
        appendGitHubMessageAndWake({
          env: input.env,
          append,
          wake,
          channelId: route.channelId,
          messageId: `app:github:${input.delivery}:${route.channelId}`.slice(0, 200),
          commandId: `product:github-webhook:${input.delivery}:${route.channelId}`.slice(0, 200),
          body,
          principal,
          ...(residual ? { residual } : {}),
        });

      if (route.sourceKind === "repository") {
        if (!repositoryEvent) return 0;
        if (!await githubContentAllowedInChannel(exposure, { repositoryPublic, channelId: route.channelId,
          userId: route.authorityRootUserId })) return 0;
        const appMetadata: Record<string, unknown> = {
          [EVENT_CARD_METADATA_KEY]: repositoryEvent.card,
          ...(repositoryEvent.factKey ? {
            xmatrixFactKey: repositoryEvent.factKey,
            xmatrixFactEventId: `github:${input.delivery}`,
            ...(repositoryEvent.factRank !== undefined ? { xmatrixFactRank: repositoryEvent.factRank } : {}),
          } : {}),
        };
        if (repositoryEvent.factKey) {
          return appendGitHubMessageAndWake({
            env: input.env,
            append,
            wake,
            channelId: route.channelId,
            messageId: connectorFactMessageId("github", repositoryEvent.factKey, route.channelId),
            commandId: `product:github-webhook:${input.delivery}:${route.channelId}`.slice(0, 200),
            body: repositoryEvent.body,
            principal,
            upsertFact: true,
            residual: { appMetadata },
          });
        }
        return appendDelivery(repositoryEvent.body, { appMetadata });
      }

      // PR subscription (`route.sourceKind === "issue"`, `number !== undefined`)
      if (settledSha && !verdicts.has(number!)) {
        const pullNumber = number!;
        verdicts.set(pullNumber, readSettledCheckVerdict(
          () => checkVerdict(input.env, installationId, repository.owner, repository.repo, settledSha, pullNumber),
          input.delivery));
      }
      const verdict = await verdicts.get(number!);
      const subject = record(input.event.startsWith("pull_request") ? input.payload.pull_request : input.payload.issue);
      const prTitle = text(subject.title);
      const prUrl = text(subject.html_url) || `${repository.url}/pull/${number!}`;
      const blockMessageId = pullRequestStatusBlockKey(repositoryName, number!, route.channelId);
      const subscribers = githubSubscriptionSubscribers(route.features);
      const prAnchorPlacement = githubSubscriptionAnchor(route.features);
      const prBase = { repository: repositoryName, number: number!, url: prUrl, ...(prTitle ? { title: prTitle } : {}) };
      const upsertPr = (
        commandId: string,
        update: Parameters<typeof mergeGitHubPullRequestStatusFact>[1],
        options: { subscriberInstanceIds?: string[]; allowTerminal?: boolean } = {},
      ) => upsertPullRequestStatusBlock({
        env: input.env,
        upsertFact,
        commandId: commandId.slice(0, 200),
        channelId: route.channelId,
        messageId: blockMessageId,
        principal,
        ...(prAnchorPlacement ? { placement: prAnchorPlacement } : {}),
        update,
        ...options,
      });
      const wakePrBlockSubscribers = (upsertResult: Awaited<ReturnType<typeof upsertPr>>) =>
        wakeRestingSubscribers({
          env: input.env,
          wake,
          channelId: route.channelId,
          sourceMessageId: blockMessageId,
          prompt: upsertResult.outcome.body,
          subscriberInstanceIds: subscribers,
          wokenLiveInstanceIds: upsertResult.wokenLiveInstanceIds,
          terminal: true,
          alertedFailure: false,
        });
      /* A closed pull request ends its subscription, said or not. */
      const end = closed
        ? () => command(input.env, "remove-relation", {
          commandId: `product:github-pull-request:${input.delivery}:${route.channelId}:remove`.slice(0, 200),
          relationId: route.relationId, principal,
        }).catch((error: unknown) => {
          reportPullRequestSubscriptionFailure("pull_end", error);
        })
        : undefined;

      try {
        if (!await githubContentAllowedInChannel(exposure, { repositoryPublic, channelId: route.channelId,
          userId: route.authorityRootUserId })) return 0;

        // 1. CI started running (`check_suite` requested/rerequested or `pull_request` synchronize) -> silent in-place edit.
        if (runningCiSha) {
          await upsertPr(
            `product:github-pr:ci-run:${runningCiSha.slice(0, 7)}:${number!}:${input.delivery}:${route.channelId}`,
            {
              ...prBase,
              kind: "ci_running",
              sha: runningCiSha,
              ...(runningCiStartedAt ? { startedAt: runningCiStartedAt } : {}),
            },
            { allowTerminal: false },
          );
          return 1;
        }

        // 2. Settled CI verdict -> in-place edit + targeted subscriber wake + short alert reply on failure (deduped by SHA).
        if (settledSha && verdict && verdict.state !== "pending") {
          const sha7 = settledSha.slice(0, 7);
          const shown = verdict.failed.slice(0, 10);
          const hidden = Math.max(0, verdict.failed.length - shown.length);
          const upsertResult = await upsertPr(
            `product:github-pr:ci:${sha7}:${number!}:${verdict.settledAt}:${route.channelId}`,
            {
              ...prBase,
              kind: "ci_settled",
              sha: sha7,
              verdict: verdict.state === "passed" ? "passed" : "failed",
              failed: shown,
              more: hidden,
              settledAt: verdict.settledAt,
            },
            { subscriberInstanceIds: subscribers },
          );
          await notifyFailureAlertAndWakeSubscribers({
            env: input.env,
            append,
            wake,
            channelId: route.channelId,
            principal,
            blockMessageId,
            alertKey: `ci:${sha7}:${number!}`,
            subscribers,
            outcome: upsertResult.outcome,
            wokenLiveInstanceIds: upsertResult.wokenLiveInstanceIds,
          });
          return 1;
        }

        // 3. PR merged or closed -> always update block in place; wake subscribers only when someone else acted.
        if (closed) {
          const own = githubPullRequestEventByAuthor(input.event, input.payload);
          const actorRaw = text(record(input.payload.sender).login);
          const actor = actorRaw && !actorRaw.endsWith("[bot]") ? actorRaw : undefined;
          const mergeCommitSha = text(subject.merge_commit_sha) || undefined;
          const upsertResult = await upsertPr(
            `product:github-pr:closed:${number!}:${input.delivery}:${route.channelId}`,
            {
              ...prBase,
              kind: "closed",
              merged: subject.merged === true,
              ...(actor ? { actor } : {}),
              ...(mergeCommitSha ? { mergeCommitSha } : {}),
            },
            { subscriberInstanceIds: own ? [] : subscribers, allowTerminal: !own },
          );
          if (!own) {
            await wakePrBlockSubscribers(upsertResult);
          }
          return 1;
        }

        // 4. Reviews, inline comments & thread resolution: maintain structured pending reviews
        // directly on the PR fact block in place, waking only explicit subscribers on blocking/approval transitions.
        if (pendingReviewUpdate) {
          const upsertResult = await upsertPr(
            `product:github-pr:review:${number!}:${input.delivery}:${route.channelId}`,
            { ...prBase, ...pendingReviewUpdate },
            { subscriberInstanceIds: subscribers },
          );
          if (upsertResult.outcome.terminal) {
            await wakePrBlockSubscribers(upsertResult);
          }
        }
        const said = githubPullRequestEventMessage({
          event: input.event, payload: input.payload, repository, number: number!,
          ...(verdict ? { verdict } : {}),
        });
        // Skip empty-body standalone review messages when the PR fact block already recorded the transition.
        if (!said?.body || (pendingReviewUpdate && said.fact?.event === "reviewed" && !said.fact.words.trim())) {
          return pendingReviewUpdate ? 1 : 0;
        }
        return appendDelivery(said.body, {
          replyToMessageId: blockMessageId,
          ...(said.fact ? { appMetadata: { [GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: said.fact } } : {}),
        });
      } finally {
        await end?.();
      }
    }));
    delivered += results.reduce((sum, value) => sum + value, 0);
  }
  return { ok: true, delivered };
}
