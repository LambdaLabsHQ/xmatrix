import { listPendingAgentInboxWakes } from "./agent-inbox";
import { recordCommandResult } from "./command-result";
import { deliverTargetedAgentWorkMessage } from "./channel-messages";
import { targetedLiveAttemptFromDelivery, withTargetedDeliveryFallback } from "./document-work-dispatch";
import { publishChannelInvocationsChanged, publishChannelPresenceChanged } from "./channel-live-judgment";
import type { AppConnectorEnv } from "./app-connectors";
import { registrationRepositoryCatalog } from "./registration-repository-catalog";
import { registrationLaunchContextReader, registrationLaunchPreviewContextReader } from "./registration-launch-context";
import { START_INTENT_DECLINED, registrationLaunchChooser } from "./registration-launch-choice";
import { AGENT_INBOX_INSTRUCTIONS, asOpaqueErrorCode, REGISTRATION_PREPARATION_REJECTION_CODES, addressesInstance, digestCanonicalCloneCborV1, existingInstanceMentionScanner, filterOperationalMentions, formatAutoLaunchMention, isAutoSummonCandidateBody, utf8ByteLength } from "@xmatrix/protocol";
import type { RoutingEvaluator } from "./agent-routing-evaluation";
import type { AutoLaunchTags, ChannelStandbyCollaboratorHint, HarnessTooOld, LaunchReusePolicy, MachineAgents, OfflineMachine, QuotaExhausted, QuotaRetryRegistration, SpaceAgentRegistrationKey, SpaceLaunchPreviewResponse, SpaceLaunchPreviewSelection } from "@xmatrix/protocol";
import { connectorMessageWakeTarget } from "./connector-message-delivery";
import {
  clearMachineOfflineRestReason,
  PostgresChannelSpaceDirectory, PostgresRegistrationLaunchRepository, PostgresRegistrationRebornRepository,
  PostgresQuotaRetryRepository,
  PostgresSpacePlacementDirectory, PostgresRuntimeRepository, RegistrationAccessError, type AuthorityDatabase,
  PostgresFirstMessageLaunchChoiceRepository, PostgresMessageAskRepository, PostgresMessageRepository, MACHINE_OFFLINE_REST_REASON,
  type ReusableChannelInstanceMatch, type ReusableInstanceTarget, type ReusableMessageSelection,
} from "@xmatrix/db";
import { postgresProductMessage } from "./postgres-message-authority";
import { dispatchPreparedAgentLaunches } from "./postgres-agent-launch-publish";
import { scheduleAgentRoutingQuotaRefresh } from "./agent-routing-quota-refresh";
import { jevEvaluator, jevPreviewEvaluator, refreshChannelRoutingQuota, runtimePlacement } from "./runtime";
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import { QUOTA_VERIFY_WINDOW_MS, waitAfterQuotaRefusal } from "./quota-waits";
import { createPostgresAuthorityFleet } from "./postgres-authority-fleet";
import type { Env } from "./types";
import { recordAgentLaunchStage, type PostgresObservabilityEnv } from "./postgres-observability";
import type { RegistrationLaunchChooser } from "@xmatrix/db";

/** The Channel's active Space placement owns every registration launch in it. */
async function channelLaunchRepository(input: { database: AuthorityDatabase; directory: AuthorityDatabase;
  commandId: string; channelId: string; env?: AppConnectorEnv }) {
  const route = await new PostgresChannelSpaceDirectory(input.directory).resolve(
    { requestId: input.commandId, operation: "registration.launch.channel" }, input.channelId);
  if (!route) throw new RegistrationAccessError("registration_not_found", 404);
  return spaceLaunchRepository({ ...input, spaceId: route.spaceId });
}

/** A Space's active placement owns read-only launch previews before a Channel exists. */
async function spaceLaunchRepository(input: { database: AuthorityDatabase; directory: AuthorityDatabase;
  commandId: string; spaceId: string; env?: AppConnectorEnv }) {
  const placement = await new PostgresSpacePlacementDirectory(input.directory).resolve(
    { requestId: input.commandId, operation: "registration.launch.placement" }, input.spaceId);
  if (placement.state !== "active" || placement.spaceId !== input.spaceId) {
    throw new RegistrationAccessError("registration_placement_unavailable", 503);
  }
  return { placement, repository: registrationLaunchRepositoryForPlacement(input, placement) };
}

function registrationLaunchRepositoryForPlacement(
  input: { database: AuthorityDatabase; directory: AuthorityDatabase; env?: AppConnectorEnv },
  placement: { spaceId: string; shardId: string; placementEpoch: number },
) {
  return new PostgresRegistrationLaunchRepository(input.database, input.directory, {
    spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    input.env ? registrationRepositoryCatalog(input.env, input.database, placement.spaceId) : undefined);
}

/** Jev for one launch decision, in the Space its Channel is placed in. */
type LaunchEvaluator = (spaceId: string) => RoutingEvaluator;

/**
 * The summon's stages before its Launch is prepared, each recorded as an
 * Agent Launch stage (docs/performance/agent-launch.md): resolving the
 * candidates, reading the Channel context, Jev's decision with its evidence,
 * and preparing the Launch. One selection's stages are recorded; a message
 * that summons more than one records the first resolve and each decision.
 */
function launchStageTiming(env: PostgresObservabilityEnv | undefined, startedAt = Date.now()) {
  const record = (stage: string, durationMs: number, outcome: "ok" | "error" = "ok") => {
    if (env) recordAgentLaunchStage({ env, stage, outcome, durationMs: Math.max(0, durationMs) });
  };
  let decisions = 0, decidedAt: number | undefined, contextMs = 0;
  return {
    context(read: (sourceSequence: number) => Promise<Record<string, unknown>>) {
      return async (sourceSequence: number) => {
        const at = Date.now();
        try { return await read(sourceSequence); }
        finally { contextMs += Date.now() - at; }
      };
    },
    chooser(choose: RegistrationLaunchChooser): RegistrationLaunchChooser {
      return async request => {
        const at = Date.now();
        if (decisions === 0) record("launch_resolve", at - startedAt);
        decisions++;
        contextMs = 0;
        let outcome: "ok" | "error" = "error";
        try {
          const selected = await choose(request);
          outcome = "ok";
          return selected;
        } finally {
          decidedAt = Date.now();
          if (contextMs > 0) record("launch_context", contextMs, outcome);
          record("launch_decision", decidedAt - at - contextMs, outcome);
        }
      };
    },
    prepared(count: number) {
      if (decisions === 1 && count === 1 && decidedAt !== undefined) record("launch_prepare", Date.now() - decidedAt);
    },
  };
}

export async function executeRegistrationLaunchDispatch(input: {
  quotaRetry?: import("@xmatrix/protocol").AgentQuotaRetryAdmission;
  onlySelectionIndex?: number;
  allowedSummonTexts?: readonly string[];
  env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; evaluatorFor?: LaunchEvaluator;
  commandId: string; actorUserId: string; channelId: string; sourceMessageId: string; body: string;
  /** "Start" on one summon its send did not launch. */
  forceMention?: string;
  /** Instance IDs already attempted for reuse on this message (skipped on fallback). */
  excludeReuseInstanceIds?: ReadonlySet<string>;
}) {
  const timing = launchStageTiming(input.env as PostgresObservabilityEnv | undefined);
  const { placement, repository } = await channelLaunchRepository(input);
  const result = await repository.dispatchFromMessage(input, input.evaluatorFor ? timing.chooser(registrationLaunchChooser(
    input.evaluatorFor(placement.spaceId), timing.context(registrationLaunchContextReader({
      ...input, spaceId: placement.spaceId,
    })))) : undefined);
  timing.prepared(result.prepared.length);
  const sourceBodyHash = result.rejected.length ? await digestCanonicalCloneCborV1(input.body) : undefined;
  if (result.rejected.length) {
    await new PostgresRuntimeRepository(input.database).recordRoutingRejections({
      channelId: input.channelId, sourceMessageId: input.sourceMessageId, actorUserId: input.actorUserId,
      ...(sourceBodyHash ? { expectedBodyHash: sourceBodyHash } : {}),
      rejected: result.rejected.map(item => ({ sourceMention: item.sourceMention,
        // Keep the typed domain code so diagnose names the actual cause; only
        // an untyped value collapses to the generic rejection.
        code: REGISTRATION_PREPARATION_REJECTION_CODES.includes(item.code) || /^[a-z][a-z0-9_]{2,79}$/u.test(item.code)
          ? item.code : "registration_launch_rejected",
        ...(item.tooOld ? { tooOld: item.tooOld } : {}),
        ...(item.offline ? { offline: item.offline } : {}), ...(item.machineAgents ? { machineAgents: item.machineAgents } : {}),
        ...(item.quotaExhausted ? { quotaExhausted: item.quotaExhausted } : {}) })),
    });
  }
  // A recorded refusal answers its summon now; accepted launches answer as the coordinator publishes them.
  if (result.rejected.length && input.env) await publishChannelInvocationsChanged(input.env as Env, input.channelId);
  const rejected = [];
  /** Used-up refusals with what they rested on, for a quota retry's own re-check. */
  const quotaRefusals: Array<{ selectionIndex: number; registrations: QuotaRetryRegistration[]; refusedThrough: string }> = [];
  for (const item of result.rejected) {
    const { quotaTargets, quotaRefusedThrough, ...publicItem } = item;
    // A refusal for used-up quota rests on a reading that may already be out
    // of date (a reset, a top-up): it waits for a newer reading, asks for one
    // now, and starts on its own when one clears it within the window.
    const refusedThrough = quotaRefusedThrough ?? new Date().toISOString();
    if (item.code === "registration_quota_exhausted" && quotaTargets?.length) {
      quotaRefusals.push({ selectionIndex: item.selectionIndex, registrations: quotaTargets, refusedThrough });
    }
    const quotaRetryId = !input.quotaRetry && item.code === "registration_quota_exhausted" && quotaTargets?.length
      ? await new PostgresQuotaRetryRepository(input.database, placement).offer({ channelId: input.channelId,
        actorUserId: input.actorUserId, sourceMessageId: input.sourceMessageId, sourceMention: item.sourceMention,
        sourceBodyHash: sourceBodyHash ?? await digestCanonicalCloneCborV1(input.body),
        selectionIndex: item.selectionIndex, registrations: quotaTargets, refusedThrough,
        verifyForMs: QUOTA_VERIFY_WINDOW_MS }) : undefined;
    if (quotaRetryId && quotaTargets?.length && input.env) {
      await waitAfterQuotaRefusal(input.env as Env, { channelId: input.channelId, registrations: quotaTargets,
        refusedThrough, verify: true }).catch((error: unknown) => console.warn("Quota wait after a refusal failed", {
        error: error instanceof Error ? error.message : String(error) }));
    }
    rejected.push({ ...publicItem, ...(quotaRetryId ? { quotaRetryId } : {}) });
  }
  return { ...result, rejected, quotaRefusals, shardId: placement.shardId, channelId: input.channelId };
}

interface RegistrationInputLaunch {
  runId: string; instanceId: string; launchId: string; agentName: string; hostId: string; reused: boolean;
}

/** What any-input launch callers state, whichever side of the relay they are on. */
interface RegistrationInputRequest {
  /** Exclude the stable registration bound to this predecessor Instance. */
  excludeSourceInstanceId?: string;
  /** Exclude environments that just failed to start this work. */
  excludeRegistrations?: readonly SpaceAgentRegistrationKey[];
  commandId: string; actorUserId: string; channelId: string; body: string; runMetadata?: Record<string, unknown>;
  runId?: string; instanceId?: string;
  initialMessageId?: string; presentationMessageId?: string; tags?: AutoLaunchTags;
  /** Capabilities the work needs; those a daemon can prove gate where it runs. */
  requiredCapabilities?: readonly string[];
  /** A handoff predecessor's conversation, handed to the successor's spawn. */
  handoffContext?: Record<string, unknown>;
  /** Opaque P2P E2EE workspace package offer, handed to the successor's spawn. */
  handoffPackage?: Record<string, unknown>;
}

/** Launch from any input. Jev chooses among every authorized registration in
 * the Channel's Space; no source message is required. */
export async function executeRegistrationInputDispatch(input: RegistrationInputRequest & {
  env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; evaluatorFor: LaunchEvaluator;
}) {
  const { placement, repository } = await channelLaunchRepository(input);
  const prepared = await repository.dispatchInput(input, registrationLaunchChooser(input.evaluatorFor(placement.spaceId)));
  return { ...prepared, shardId: placement.shardId, channelId: input.channelId };
}

/** Whether an any-input launch would find a registration, without allocating
 * anything or asking Jev. A replay of a command that already prepared its
 * launch answers with that launch's conditions. */
export async function precheckRegistrationInput(env: Env, input: Omit<RegistrationInputRequest, "runMetadata" | "handoffContext" | "handoffPackage">):
    Promise<{ preparedConditions?: AutoLaunchTags }> {
  const { repository } = await channelLaunchRepository({ ...runtimePlacement(env), commandId: input.commandId,
    channelId: input.channelId });
  return repository.precheckInput(input, registrationLaunchChooser(async () => {
    throw new Error("A launch eligibility precheck never asks Jev");
  }));
}

/** Its author now sees the choice on their new conversation's first message:
 * the window restarts from now, within the hold limit. */
export async function showFirstMessageLaunch(input: { database: AuthorityDatabase; directory: AuthorityDatabase;
  commandId: string; actorUserId: string; channelId: string; messageId: string; body: string }) {
  const { placement } = await channelLaunchRepository(input);
  return new PostgresFirstMessageLaunchChoiceRepository(input.database, {
    spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch,
  }).show({ requestId: input.commandId, channelId: input.channelId, messageId: input.messageId,
    actorUserId: input.actorUserId, body: input.body });
}

/** Read-only composer launch preview: evaluates Jev and joint ranking over the
 * Space's authorized registrations (and optional Channel context) without
 * allocating a Run or recording decision evidence. */
export async function executeSpaceLaunchPreview(input: {
  env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase;
  evaluator?: RoutingEvaluator; commandId: string; actorUserId: string; spaceId: string;
  channelId?: string; body: string; tags?: AutoLaunchTags; askToStart?: boolean;
}): Promise<SpaceLaunchPreviewResponse> {
  if (!input.evaluator) {
    return { spaceId: input.spaceId, decision: "unavailable", code: asOpaqueErrorCode("registration_selection_unconfigured") };
  }
  const { placement, repository } = await spaceLaunchRepository(input);
  let readContext: ((sourceSequence: number) => Promise<Record<string, unknown>>) | undefined;
  if (input.channelId) {
    const route = await new PostgresChannelSpaceDirectory(input.directory).resolve(
      { requestId: input.commandId, operation: "registration.preview.channel" }, input.channelId);
    if (!route || route.spaceId !== placement.spaceId) {
      throw new RegistrationAccessError("registration_not_found", 404);
    }
    const reader = registrationLaunchPreviewContextReader({
      database: input.database, spaceId: placement.spaceId, channelId: input.channelId, actorUserId: input.actorUserId,
    });
    readContext = () => reader();
  }
  try {
    const selection = await repository.previewLaunch({
      actorUserId: input.actorUserId,
      body: input.body,
      ...(input.tags ? { tags: input.tags } : {}),
      ...(input.askToStart ? { askToStart: true } : {}),
      ...(readContext ? { sourceSequence: 1 } : {}),
    }, registrationLaunchChooser(input.evaluator, readContext));
    return { spaceId: placement.spaceId, decision: "summon", selection };
  } catch (error) {
    if (error instanceof RegistrationAccessError) {
      if (error.code === START_INTENT_DECLINED) return { spaceId: placement.spaceId, decision: "conversation" };
      return { spaceId: placement.spaceId, decision: "unavailable", code: asOpaqueErrorCode(error.code) };
    }
    throw error;
  }
}

/** Hub-side composer launch preview entrypoint. */
export function previewSpaceLaunch(env: Env, input: {
  actorUserId: string; spaceId: string; channelId?: string; body: string; tags?: AutoLaunchTags; askToStart?: boolean;
}): Promise<SpaceLaunchPreviewResponse> {
  return executeSpaceLaunchPreview({
    ...runtimePlacement(env),
    evaluator: jevPreviewEvaluator(env, input.spaceId),
    commandId: `launch-preview:${crypto.randomUUID()}`,
    ...input,
  });
}

/** The author's pick for their new conversation's first message, written as
 * its one decision; `harness` absent is "start nothing". */
export async function claimFirstMessageLaunch(input: { database: AuthorityDatabase; directory: AuthorityDatabase;
  commandId: string; actorUserId: string; channelId: string; messageId: string; body: string; harness?: string }) {
  const { placement } = await channelLaunchRepository(input);
  const choices = new PostgresFirstMessageLaunchChoiceRepository(input.database, {
    spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch });
  return choices.claim({ requestId: input.commandId, channelId: input.channelId, messageId: input.messageId,
    by: "author", actorUserId: input.actorUserId, body: input.body, ...(input.harness ? { harness: input.harness } : {}) });
}

/** Positive delivery evidence and explicit author choices use the Channel's
 * placement, beside the first-message decision they share. */
export async function messageAskAction(input: { env: Env; channelId: string; messageId: string;
  actorUserId: string; body: string; harness?: string }): Promise<void> {
  if (input.harness) {
    const { database, directory } = runtimePlacement(input.env);
    const requestId = `message-ask:${crypto.randomUUID()}`;
    const { placement } = await channelLaunchRepository({ database, directory, commandId: requestId, channelId: input.channelId });
    await new PostgresMessageAskRepository(database, { spaceId: placement.spaceId,
      shardId: placement.shardId, placementEpoch: placement.placementEpoch }).claim({ requestId, ...input, harness: input.harness });
  }
  await publishChannelInvocationsChanged(input.env, input.channelId);
}

/** What decided a first message: `harness` absent is "start nothing". */
export type FirstMessageDecision =
  | { claimed: false; refused?: string }
  | { claimed: true; harness?: string; declaration?: string };

// Only availability outcomes from a read-only preview belong here. Other
// conflicts (e.g. an invalid routing selection) still need a fault diagnostic.
const previewUnavailable = new Set([
  "registration_daemon_offline", "registration_not_found", "registration_quota_exhausted",
  "registration_harness_outdated", "registration_harness_unavailable", "registration_harness_refused",
  "registration_machine_not_auto_assigned", "registration_model_unavailable",
]);

/** Formats Jev's chosen registration and parameters into canonical declarative summon syntax. */
export function formatAutoSummonDeclaration(selection: SpaceLaunchPreviewSelection): string {
  const tags: AutoLaunchTags = { harness: selection.harness };
  const machine = selection.machineName || selection.machineId;
  if (machine) tags.machine = machine;
  if (selection.model) tags.model = selection.model;
  if (selection.effort) tags.effort = selection.effort;
  if (selection.repo) tags.repo = selection.repo;
  else if (selection.pwd) tags.pwd = selection.pwd;
  if (selection.parameters && Object.keys(selection.parameters).length > 0) {
    tags.parameters = JSON.stringify(selection.parameters);
  }
  return formatAutoLaunchMention(tags, true);
}

/**
 * Unified declarative auto-summon for live-document Channels:
 * - Guards against half-finished drafts (`isAutoSummonCandidateBody`).
 * - Skips Channels that already have an Agent instance or a prior auto-summon.
 * - Selects a reply immediately with zero countdown window; ordinary conversation
 *   leaves no tombstone so subsequent edits or follow-up blocks can re-evaluate.
 * - Atomically claims the Channel's single auto-summon and returns the full
 *   declarative summon expression (`@<harness> machine:… model:… effort:… repo:…`)
 *   to insert right below the user's block.
 */
export async function executeChannelAutoSummon(input: {
  env?: AppConnectorEnv;
  database: AuthorityDatabase;
  directory: AuthorityDatabase;
  evaluatorFor: LaunchEvaluator;
  commandId: string;
  actorUserId: string;
  channelId: string;
  messageId: string;
  body: string;
  inputVersion?: number;
  preferFastReply?: true;
  preferredCollaborator?: ChannelStandbyCollaboratorHint;
  claimed?: () => Promise<void>;
}): Promise<FirstMessageDecision> {
  if (!isAutoSummonCandidateBody(input.body)) return { claimed: false };
  const preSession = typeof input.database.openSession === "function" ? input.database.openSession() : undefined;
  const preDirSession = input.directory === input.database
    ? preSession
    : typeof input.directory.openSession === "function" ? input.directory.openSession() : undefined;
  const preDb = preSession ?? input.database;
  const preDir = preDirSession ?? input.directory;
  let placement: Awaited<ReturnType<typeof channelLaunchRepository>>["placement"];
  try {
    ({ placement } = await channelLaunchRepository({ database: preDb, directory: preDir, commandId: input.commandId, channelId: input.channelId }));
    const choices = new PostgresFirstMessageLaunchChoiceRepository(preDb, {
      spaceId: placement.spaceId,
      shardId: placement.shardId,
      placementEpoch: placement.placementEpoch,
    });
    const eligible = await choices.isChannelEligibleForAutoSummon({
      requestId: `${input.commandId}:eligible`.slice(0, 200),
      channelId: input.channelId,
    });
    if (!eligible) return { claimed: false };
  } finally {
    await Promise.allSettled([
      preSession?.close(),
      preDirSession && preDirSession !== preSession ? preDirSession.close() : undefined,
    ]);
  }
  const repository = registrationLaunchRepositoryForPlacement(input, placement);
  const choices = new PostgresFirstMessageLaunchChoiceRepository(input.database, {
    spaceId: placement.spaceId,
    shardId: placement.shardId,
    placementEpoch: placement.placementEpoch,
  });
  const reader = registrationLaunchPreviewContextReader({
    database: input.database,
    spaceId: placement.spaceId,
    channelId: input.channelId,
    actorUserId: input.actorUserId,
  });
  const choose = registrationLaunchChooser(input.evaluatorFor(placement.spaceId), () => reader());
  let selection: SpaceLaunchPreviewSelection;
  try {
    selection = await repository.previewLaunch(
      { actorUserId: input.actorUserId, body: input.body, askToStart: true, sourceSequence: 1,
        ...(input.preferFastReply ? { preferFastReply: true } : {}),
        ...(input.preferredCollaborator ? { preferredCollaborator: input.preferredCollaborator } : {}) },
      choose,
    );
  } catch (error) {
    if (error instanceof RegistrationAccessError && error.code === START_INTENT_DECLINED) {
      return { claimed: false };
    }
    if (error instanceof RegistrationAccessError && (error.status === 404 || error.status === 409) &&
      previewUnavailable.has(error.code)) {
      if (input.preferFastReply && error.code === "registration_daemon_offline" && error.offline?.length) {
        const pending = await choices.claimChannelAutoSummon({
          requestId: `${input.commandId}:defer`.slice(0, 200), channelId: input.channelId,
          messageId: input.messageId, actorUserId: input.actorUserId, inputVersion: input.inputVersion ?? 1,
          body: input.body, offline: error.offline,
        });
        if (pending.deferred) await input.claimed?.();
        return { claimed: false, refused: error.code };
      }
      console.warn("First message auto-summon unavailable", { code: error.code });
      return { claimed: false, refused: error.code };
    }
    throw error;
  }
  const declaration = formatAutoSummonDeclaration(selection);
  const { claimed } = await choices.claimChannelAutoSummon({
    declaration,
    inputVersion: input.inputVersion ?? 1,
    body: input.body,
    requestId: `${input.commandId}:claim`.slice(0, 200),
    channelId: input.channelId,
    messageId: input.messageId,
    actorUserId: input.actorUserId,
    harness: selection.harness,
  });
  if (!claimed) return { claimed: false };
  await input.claimed?.();
  return {
    claimed: true,
    harness: selection.harness,
    declaration,
  };
}

/** Extract invocation rejections for resting Instances that were explicitly
 * addressed by `@name:ordinal` in the waking message and refused to wake.
 * Unaddressed messages never carry rejection chips for resting peers. */
export function addressedRestingWakeRejections(
  prompt: string,
  refused: ReadonlyArray<{
    instanceId: string;
    channelInstanceId?: number;
    names?: readonly string[];
    code: string;
    offline?: OfflineMachine[];
    quotaExhausted?: QuotaExhausted;
  }>,
): Array<{
  sourceMention: string;
  targetRef: string;
  code: string;
  offline?: OfflineMachine[];
  quotaExhausted?: QuotaExhausted;
}> {
  if (!prompt || !refused.length) return [];
  const matches = filterOperationalMentions(prompt, [...prompt.matchAll(existingInstanceMentionScanner())]
    .map(match => ({
      start: match.index! + match[0].length - match[1]!.length - 1,
      name: match[1]!.slice(0, match[1]!.lastIndexOf(":")),
      ordinal: match[1]!.slice(match[1]!.lastIndexOf(":") + 1),
      address: match[0].slice(-match[1]!.length - 1),
    })));
  if (!matches.length) return [];
  const recorded: Array<{
    sourceMention: string;
    targetRef: string;
    code: string;
    offline?: OfflineMachine[];
    quotaExhausted?: QuotaExhausted;
  }> = [];
  const seen = new Set<string>();
  for (const mention of matches) {
    if (seen.has(mention.address)) continue;
    const entry = refused.find(item => {
      if (item.channelInstanceId === undefined || String(item.channelInstanceId) !== mention.ordinal) return false;
      const names = item.names?.length ? [...item.names] : [item.instanceId];
      return addressesInstance(mention.address, { names, ordinal: String(item.channelInstanceId) });
    });
    if (!entry) continue;
    seen.add(mention.address);
    recorded.push({
      sourceMention: mention.address,
      targetRef: mention.name,
      code: REGISTRATION_PREPARATION_REJECTION_CODES.includes(entry.code) || /^[a-z][a-z0-9_]{2,79}$/u.test(entry.code)
        ? entry.code : "registration_launch_rejected",
      ...(entry.offline?.length ? { offline: entry.offline } : {}),
      ...(entry.quotaExhausted ? { quotaExhausted: entry.quotaExhausted } : {}),
    });
  }
  return recorded.slice(0, 50);
}

/** Prepares the wake of every resting Instance in a Channel; the Channel's
 * coordinator carries the prepared wakes from there. */
export async function wakeRestingInstances(env: Env, input: {
  commandId: string; channelId: string; sourceMessageId: string; targetInstanceId?: string; prompt: string; sourceEntityVersion?: number;
  actorUserId?: string; excludeInstanceIds?: readonly string[];
}) {
  const placement = runtimePlacement(env);
  const value = await executeRestingInstanceWake({ ...placement, ...input });
  if (value.woken.length > 0) await wakeAgentLaunchCoordinator(env, input.channelId, ["reborn", "launch"]);
  // A model chosen for its wake that has since read as used up was not used:
  // the statement that chose it says so, where its author reads the answer.
  for (const { instanceId, model, resetsAt, sourceMessageId } of value.dropped ?? []) {
    if (!sourceMessageId) continue;
    await recordCommandResult(env, { channelId: input.channelId, messageId: sourceMessageId,
      key: `wake-model-dropped:${instanceId}`.slice(0, 80), entry: { note: {
        text: `It woke on the model it last ran: the provider quota for ${model} is used up until ` +
          `${new Date(Date.parse(resetsAt)).toISOString().slice(0, 16).replace("T", " ")} UTC.` } } })
      .catch((error: unknown) => console.warn("Dropped wake model was not recorded",
        { error: error instanceof Error ? error.message : String(error) }));
  }
  const wakeRejections = input.actorUserId && input.sourceMessageId.length <= 160
    ? addressedRestingWakeRejections(input.prompt, value.refused) : [];
  if (wakeRejections.length > 0 && input.actorUserId) {
    const recorded = await new PostgresRuntimeRepository(placement.database).recordRoutingRejections({
      commandPrefix: "resting-wake-rejections",
      channelId: input.channelId,
      sourceMessageId: input.sourceMessageId,
      actorUserId: input.actorUserId,
      rejected: wakeRejections,
    }).then(() => true).catch((error: unknown) => {
      console.warn("Resting wake rejection was not recorded", {
        channelId: input.channelId,
        sourceMessageId: input.sourceMessageId,
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    });
    if (recorded) await publishChannelInvocationsChanged(env, input.channelId);
  }
  // Its card shows it waking, or waiting for its machine, now rather than at the next read.
  if (value.woken.length > 0 || value.refused.length > 0) {
    await publishChannelPresenceChanged(env, input.channelId,
      [...value.woken, ...value.refused].map((entry) => entry.instanceId));
  }
  return value;
}

/** Page size per shard scan; paginated up to `MACHINE_WAKE_MAX_PAGES` so 101+ Instances never strand. */
const MACHINE_WAKE_LIMIT = 100;
const MACHINE_WAKE_MAX_PAGES = 20;

/**
 * A machine's daemon is back: each resting Instance a message could not wake
 * while it was away (`rest_reason='machine_offline'`) wakes now. Its prompt is
 * the newest message anyone else wrote in its Channel; everything before it
 * since the Instance rested arrives by catch-up (docs/instance-sleep.md §3).
 */
export async function wakeInstancesAwaitingMachine(env: Env, scope: { ownerUserId: string; machineId: string },
  ports: { shards?: readonly { database: AuthorityDatabase }[]; wake?: typeof wakeRestingInstances;
    newest?: typeof newestMessageFor;
    clearOffline?: (database: AuthorityDatabase, item: { channelId: string; instanceId: string }) => Promise<unknown> } = {}): Promise<number> {
  const shards = ports.shards ?? createPostgresAuthorityFleet(env, { applicationName: "xmatrix-hub-machine-reconnect",
    statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000 }).physicalShards;
  const wake = ports.wake ?? wakeRestingInstances, newest = ports.newest ?? newestMessageFor;
  const clearOffline = ports.clearOffline ?? (ports.shards
    ? undefined
    : (database: AuthorityDatabase, item: { channelId: string; instanceId: string }) =>
        clearMachineOfflineRestReason(database, {
          requestId: `machine-reconnect-clear:${item.instanceId}:${crypto.randomUUID()}`.slice(0, 200),
          channelId: item.channelId,
          instanceId: item.instanceId,
        }));
  const waiting: Array<{ database: AuthorityDatabase; channelId: string; instanceId: string; ownerUserId: string; awaitingMessageId?: string }> = [];
  for (const { database } of shards) {
    let cursor: { channelId: string; instanceId: string } | undefined;
    for (let pageIndex = 0; pageIndex < MACHINE_WAKE_MAX_PAGES; pageIndex += 1) {
      const currentCursor = cursor;
      const rows = await database.transaction({ requestId: `machine-reconnect-instances:${crypto.randomUUID()}`,
        operation: "registration.machine.waiting-instances", statement: "single_read" }, tx => tx.query<{ channel_id: string; instance_id: string;
          awaiting_message_id?: string | null }>({
        name: currentCursor ? "machine_waiting_instances_v3_paged" : "machine_waiting_instances_v2",
        text: currentCursor
          ? `SELECT i.channel_id,i.instance_id,NULLIF(r.metadata_json->>'wakeAwaitingMessageId','') AS awaiting_message_id
              FROM data.instances i
              JOIN data.run_agent_registrations b ON b.run_id=i.run_id
              LEFT JOIN data.runs r ON r.run_id=i.run_id
              WHERE i.rest_state IN ('sleeping','interrupted') AND i.rest_reason=$3
                AND b.owner_user_id=$1 AND b.machine_id=$2
                AND (i.channel_id, i.instance_id) > ($4, $5)
              ORDER BY i.channel_id ASC, i.instance_id ASC
              LIMIT ${MACHINE_WAKE_LIMIT}`
          : `SELECT i.channel_id,i.instance_id,NULLIF(r.metadata_json->>'wakeAwaitingMessageId','') AS awaiting_message_id
              FROM data.instances i
              JOIN data.run_agent_registrations b ON b.run_id=i.run_id
              LEFT JOIN data.runs r ON r.run_id=i.run_id
              WHERE i.rest_state IN ('sleeping','interrupted') AND i.rest_reason=$3
                AND b.owner_user_id=$1 AND b.machine_id=$2
              ORDER BY i.channel_id ASC, i.instance_id ASC
              LIMIT ${MACHINE_WAKE_LIMIT}`,
        values: currentCursor
          ? [scope.ownerUserId, scope.machineId, MACHINE_OFFLINE_REST_REASON, currentCursor.channelId, currentCursor.instanceId]
          : [scope.ownerUserId, scope.machineId, MACHINE_OFFLINE_REST_REASON],
        maxRows: MACHINE_WAKE_LIMIT }));
      for (const row of rows) waiting.push({ database, channelId: String(row.channel_id), instanceId: String(row.instance_id),
        ownerUserId: scope.ownerUserId,
        ...(typeof row.awaiting_message_id === "string" && row.awaiting_message_id
          ? { awaitingMessageId: row.awaiting_message_id } : {}) });
      if (rows.length < MACHINE_WAKE_LIMIT) break;
      const last = rows[rows.length - 1]!;
      cursor = { channelId: String(last.channel_id), instanceId: String(last.instance_id) };
    }
  }
  const woken = await Promise.allSettled(waiting.map(async ({ database, ...item }) => {
    const prompt = await newest(env, item);
    if (!prompt) {
      if (clearOffline) {
        await clearOffline(database, { channelId: item.channelId, instanceId: item.instanceId }).catch(() => {});
      }
      return;
    }
    await wake(env, { commandId: `machine-wake:${prompt.messageId}:${item.instanceId}`.slice(0, 200),
      channelId: item.channelId, sourceMessageId: prompt.messageId, targetInstanceId: item.instanceId,
      ...(prompt.entityVersion ? { sourceEntityVersion: prompt.entityVersion } : {}), prompt: prompt.body });
  }));
  const failed = woken.find((result): result is PromiseRejectedResult => result.status === "rejected");
  if (failed) throw failed.reason;
  return waiting.length;
}

/** The message a reconnect wakes an Instance with, read as the Instance's owner. */
async function newestMessageFor(env: Env, input: { channelId: string; instanceId: string; ownerUserId: string;
  awaitingMessageId?: string }) {
  const { database, directory } = runtimePlacement(env);
  const commandId = `machine-wake-prompt:${input.instanceId}`.slice(0, 200);
  const { placement } = await channelLaunchRepository({ database, directory, commandId, channelId: input.channelId });
  const repository = new PostgresMessageRepository(database);
  const scope = { requestId: commandId, spaceId: placement.spaceId,
    principal: { kind: "user" as const, id: input.ownerUserId }, channelId: input.channelId };
  // An edited subscription block keeps its original sequence, potentially
  // far behind the most recent conversation.
  if (input.awaitingMessageId?.startsWith(AGENT_INBOX_INSTRUCTIONS.idPrefix)) {
    const pending = await listPendingAgentInboxWakes(env, {
      ...scope, placement, instanceId: input.instanceId, inboxId: input.awaitingMessageId,
    }, { database });
    const entry = pending[0];
    if (!entry) return undefined;
    return { messageId: entry.inboxId, body: entry.body, entityVersion: 1 };
  }
  if (input.awaitingMessageId) {
    const awaited = await repository.history({ ...scope, messageId: input.awaitingMessageId, limit: 1 });
    const prompt = machineWakePrompt(awaited.messages, input);
    if (prompt) return prompt;
  }
  const page = await repository.history({ ...scope, limit: 20 });
  return machineWakePrompt(page.messages, input);
}

/**
 * The message whose wake the machine's absence refused, when it is still
 * there: whoever wrote it, since a Norn request or other work xMatrix writes
 * for the Instance is exactly what it was to wake for (2026-12-01: five Norn
 * requests sent while a daemon restarted for an update woke nothing on its
 * reconnect, and expired). Otherwise the newest message someone other than
 * the Instance wrote; xMatrix's own notices under a person's name wake nobody.
 */
export function machineWakePrompt(rows: readonly Record<string, unknown>[],
  input: { instanceId: string; awaitingMessageId?: string }): { messageId: string; body: string; entityVersion?: number } | undefined {
  const prompt = (candidates: readonly Record<string, unknown>[]) => candidates
    .map(row => {
      const product = postgresProductMessage(row);
      const body = typeof product.body === "string" && product.body
        ? product.body
        : Array.isArray(product.attachments) && product.attachments.length > 0
          ? `[${product.attachments.length} attachment${product.attachments.length === 1 ? "" : "s"}]`
          : "";
      return { messageId: row.messageId, sequence: row.sequence, entityVersion: row.entityVersion, body };
    })
    .filter(message => typeof message.messageId === "string" && message.body.length > 0)
    .sort((a, b) => Number(b.sequence) - Number(a.sequence))
    .map(message => ({ messageId: message.messageId as string, body: message.body,
      ...(Number(message.entityVersion) > 1 ? { entityVersion: Number(message.entityVersion) } : {}) }))[0];
  const live = rows.filter(row => !row.recalledAt && !row.deletedAt);
  const awaited = input.awaitingMessageId
    ? prompt(live.filter(row => row.messageId === input.awaitingMessageId)) : undefined;
  return awaited ?? prompt(live.filter(row => {
    if (row.messageKind !== "xmatrix.message.text") return false;
    if ((row.senderKind === "user" || row.senderKind === "agent") && row.senderId !== input.instanceId) {
      return true;
    }
    if (row.senderKind === "app") {
      const product = postgresProductMessage(row);
      const wakeTarget = connectorMessageWakeTarget({
        from: { kind: "app" },
        metadata: product.metadata,
      });
      return wakeTarget !== false && (!wakeTarget.instanceId || wakeTarget.instanceId === input.instanceId);
    }
    return false;
  }));
}

/** Records what a source Instance's refused turn used up of its provider quota. */
export function holdRegistrationUsageLimit(env: Env, input: {
  commandId: string; actorUserId: string; channelId: string; sourceInstanceId: string; resetsAt?: string;
  quotaScope?: string; quotaScopeReason?: string; usage?: unknown; billingRefusal?: boolean;
  scopedBillingRefusal?: boolean;
}) {
  return executeRegistrationUsageLimitHold({ ...runtimePlacement(env), ...input });
}

/** A reborn of a source Instance as a fresh registration Run of its tuple,
 * on `preferredRuntimeModel` instead of its predecessor's model when given. */
export function prepareRegistrationReborn(env: Env, input: {
  declarationRequestId?: string;
  commandId: string; actorUserId: string; channelId: string; sourceMessageId: string;
  sourceInstanceId: string; sourceMention?: string; prompt: string; quotaRetry?: import("@xmatrix/protocol").AgentQuotaRetryAdmission;
  preferredRuntimeModel?: string;
}) {
  return executeRegistrationRebornPrepare({ ...runtimePlacement(env), ...input });
}

/** What decides the model a stopped Instance can continue on. */
export async function readContinuationModelFacts(env: Env, input: {
  commandId: string; channelId: string; sourceInstanceId: string;
}) {
  return (await placedRebornRepository({ ...runtimePlacement(env), ...input }, "reborn")).continuationModelFacts(input);
}

/** What a `/model` or `/effort` statement to Instance `ordinal` of a Channel meets. */
export async function readSwitchTargetFacts(env: Env, input: { commandId: string; channelId: string; ordinal: number }) {
  return (await placedRebornRepository({ ...runtimePlacement(env), ...input }, "reborn")).switchTargetFacts(input);
}

/** Record the model or effort a resting Instance starts on when it next wakes; undefined when it no longer rests. */
export async function chooseInstanceWakeModel(env: Env, input: { commandId: string; channelId: string; instanceId: string;
  model?: string; effort?: string; sourceMessageId?: string }) {
  try {
    const repository = await placedRebornRepository({ ...runtimePlacement(env), ...input }, "reborn");
    return input.effort !== undefined ? await repository.chooseWakeEffort({ ...input, effort: input.effort })
      : await repository.chooseWakeModel({ ...input, model: input.model ?? "" });
  } catch (error) {
    if (error instanceof RegistrationAccessError && error.code === "instance_not_resting") return undefined;
    throw error;
  }
}

export async function recordActiveInstancePendingSwitch(env: Env, input: {
  commandId: string;
  channelId: string;
  instanceId: string;
  kind: "model" | "effort";
  selected: string;
  sourceMessageId?: string;
  receipt?: {
    switchRequestId: string;
    sourceMessageId: string;
    target: string;
    previousValue?: string;
  };
}): Promise<void> {
  const repository = await placedRebornRepository({ ...runtimePlacement(env), ...input }, "reborn");
  await repository.recordActiveRunPendingChoice(input);
}

export async function consumeActiveInstancePendingSwitch(env: Env, input: {
  commandId: string;
  channelId: string;
  instanceId: string;
  switchRequestId: string;
  kind: "model" | "effort";
  selected: string;
}) {
  const repository = await placedRebornRepository({ ...runtimePlacement(env), ...input }, "reborn");
  return repository.consumeActiveRunPendingSwitchReceipt(input);
}

export async function clearActiveInstancePendingSwitch(env: Env, input: {
  commandId: string;
  channelId: string;
  instanceId: string;
  kind: "model" | "effort";
}): Promise<void> {
  const repository = await placedRebornRepository({ ...runtimePlacement(env), ...input }, "reborn");
  await repository.clearActiveRunPendingChoice(input);
}

/** Jev decides whether a zero-Agent live document asks for an Agent and claims
 * the Channel's single declarative auto-summon with zero countdown delay. */
export function decideNewConversationLaunch(env: Env, input: {
  commandId: string; actorUserId: string; channelId: string; messageId: string; body: string; window: boolean; inputVersion?: number; preferFastReply?: true;
  preferredCollaborator?: ChannelStandbyCollaboratorHint;
}, dependencies?: { evaluator?: typeof jevEvaluator; execute?: typeof executeChannelAutoSummon; placement?: typeof runtimePlacement }) {
  const evaluatorFor = (dependencies?.evaluator ?? jevEvaluator)(env, { feature: "start_intent", actorUserId: input.actorUserId,
    channelId: input.channelId, sourceMessageId: input.messageId, invocationId: input.commandId });
  if (!evaluatorFor) throw new RegistrationAccessError("registration_selection_unconfigured", 503);
  // The request deciding this may end before its summon does (a background
  // budget runs out); the coordinator then finishes it once it is due.
  return (dependencies?.execute ?? executeChannelAutoSummon)({ ...(dependencies?.placement ?? runtimePlacement)(env), env, evaluatorFor,
    commandId: input.commandId, actorUserId: input.actorUserId, channelId: input.channelId,
    messageId: input.messageId, body: input.body,
    inputVersion: input.inputVersion,
    ...(input.preferFastReply ? { preferFastReply: true } : {}),
    ...(input.preferredCollaborator ? { preferredCollaborator: input.preferredCollaborator } : {}),
    claimed: () => wakeAgentLaunchCoordinator(env, input.channelId, ["firstMessageSummon"]).catch(error =>
      console.warn("First message summon handover failed", { channelId: input.channelId, messageId: input.messageId,
        error: error instanceof Error ? error.message : String(error) })) });
}

/** xMatrix's summon of a decided first message finished dispatching. */
export async function markFirstMessageSummoned(env: Env, input: { channelId: string; messageId: string }): Promise<void> {
  const { database, directory } = runtimePlacement(env);
  const commandId = `first-message-summoned:${input.messageId}`.slice(0, 200);
  const { placement } = await channelLaunchRepository({ database, directory, commandId, channelId: input.channelId });
  await new PostgresFirstMessageLaunchChoiceRepository(database, { spaceId: placement.spaceId, shardId: placement.shardId,
    placementEpoch: placement.placementEpoch }).summoned({ requestId: commandId, ...input });
  // A finished dispatch without a receiver releases other publications' Ask
  // actions. Tell connected readers after clearing the pending summon.
  await publishChannelInvocationsChanged(env, input.channelId);
}

/** The body of a Channel's first message, read as its author. */
export async function readFirstMessageBody(env: Env, input: { channelId: string; messageId: string; authorUserId: string; sequence?: number }) {
  const { database, directory } = runtimePlacement(env);
  const commandId = `first-message-body:${input.messageId}`.slice(0, 200);
  const { placement } = await channelLaunchRepository({ database, directory, commandId, channelId: input.channelId });
  const page = await new PostgresMessageRepository(database).history({ requestId: commandId, spaceId: placement.spaceId,
    principal: { kind: "user", id: input.authorUserId }, channelId: input.channelId, beforeSequence: (input.sequence ?? 1) + 1, limit: 1 });
  const message = page.messages.map(postgresProductMessage).find(item => Number(item.sequence) === (input.sequence ?? 1));
  if (message?.messageId !== input.messageId || typeof message.body !== "string") return undefined;
  const from = message.from as { kind?: unknown } | undefined;
  return { body: message.body, authorKind: from?.kind === "agent" ? "agent" as const : "user" as const };
}

/** Hub-side lookup for an existing eligible live or resting Agent Instance in a Channel. */
export async function findReusableChannelInstance(env: Env, input: {
  commandId: string;
  channelId: string;
  actorUserId: string;
  policy: LaunchReusePolicy;
  target?: ReusableInstanceTarget;
  tags?: AutoLaunchTags;
  excludeInstanceIds?: ReadonlySet<string>;
}): Promise<ReusableChannelInstanceMatch | undefined> {
  const { repository } = await channelLaunchRepository({
    ...runtimePlacement(env),
    commandId: input.commandId,
    channelId: input.channelId,
  });
  return repository.findReusableInstance(input);
}

/** Hub-side caller for any-input launches; wakes the daemon after the durable prepare. */
export async function dispatchRegistrationInput(input: RegistrationInputRequest & {
  env: Env;
}): Promise<RegistrationInputLaunch> {
  const { env, ...request } = input;
  const evaluatorFor = jevEvaluator(env, { feature: "input_launch", actorUserId: request.actorUserId,
    channelId: request.channelId, sourceMessageId: request.commandId, invocationId: request.commandId });
  if (!evaluatorFor) throw new RegistrationAccessError("registration_selection_unconfigured", 503);
  const result = await executeRegistrationInputDispatch({ ...runtimePlacement(env), evaluatorFor, ...request }) as
    RegistrationInputLaunch & { shardId?: string };
  // Publish directly to the Machine Daemon when possible, then hand the
  // Channel to its coordinator so durable reconciliation owns the Launch.
  await dispatchPreparedAgentLaunches({
    env,
    channelId: request.channelId, launchIds: [result.launchId],
    ...(typeof result.shardId === "string" ? { shardId: result.shardId } : {}),
  });
  return { runId: result.runId, instanceId: result.instanceId, launchId: result.launchId,
    agentName: result.agentName, hostId: result.hostId, reused: result.reused };
}

/**
 * A Run that failed to start for an `@auto` summon, or for xMatrix's summon of
 * a first message that named nobody, hands the same message to the next-ranked
 * Agent, once: the retry is an any-input launch, which has no retry of its
 * own. The failed environment is excluded; the author's other conditions
 * still bind. One command per failed Run, so a replay recovers the same launch.
 * Undefined when the Run has no such origin or nothing else can take the work.
 */
export async function dispatchStartupFallback(env: Env, input: { channelId: string; runId: string },
  dispatch: typeof dispatchRegistrationInput = dispatchRegistrationInput): Promise<{ agentName: string } | undefined> {
  const { database, directory } = runtimePlacement(env);
  const commandId = `startup-fallback:${input.runId}`.slice(0, 200);
  const { placement, repository } = await channelLaunchRepository({ database, directory, commandId, channelId: input.channelId });
  const origin = await repository.startupFallbackOrigin({ commandId, channelId: input.channelId, runId: input.runId,
    readBody: async (actorUserId, sourceSequence) => {
      const page = await new PostgresMessageRepository(database).history({ requestId: commandId, spaceId: placement.spaceId,
        principal: { kind: "user", id: actorUserId }, channelId: input.channelId, beforeSequence: sourceSequence + 1, limit: 1 });
      const message = page.messages.map(postgresProductMessage).find(item => item.sequence === sourceSequence);
      return typeof message?.body === "string" ? message.body : undefined;
    } });
  if (!origin) return handoffFallback(env, input, commandId, repository, dispatch);
  try {
    const launched = await dispatch({ env, commandId, actorUserId: origin.actorUserId, channelId: input.channelId,
      body: origin.body, tags: origin.tags, excludeRegistrations: [origin.failed],
      // The retry answers the same message and is drawn on its summon, like the launch it replaces.
      initialMessageId: origin.sourceMessageId, presentationMessageId: origin.sourceMessageId,
      runMetadata: { sourceMention: origin.sourceMention } });
    return { agentName: launched.agentName };
  } catch (error) {
    // Nothing else can take the work, or routing could not choose now: the
    // failure notice stands on its own rather than a retry arriving late.
    if (error instanceof RegistrationAccessError) return undefined;
    throw error;
  }
}

/** A handoff's successor that failed to start: the handoff goes to the next
 * Agent, never to one it already tried or back to its source
 * (handoffFallbackOrigin). Undefined when the Run is no handoff's, or nothing
 * else can take it. */
async function handoffFallback(env: Env, input: { channelId: string; runId: string }, commandId: string,
  repository: Awaited<ReturnType<typeof channelLaunchRepository>>["repository"],
  dispatch: typeof dispatchRegistrationInput): Promise<{ agentName: string } | undefined> {
  const origin = await repository.handoffFallbackOrigin({ commandId, channelId: input.channelId, runId: input.runId });
  if (!origin) return undefined;
  try {
    const launched = await dispatch({ env, commandId, actorUserId: origin.actorUserId, channelId: input.channelId,
      body: origin.body, tags: origin.tags, excludeRegistrations: origin.failed,
      excludeSourceInstanceId: origin.sourceInstanceId,
      ...(origin.handoffContext ? { handoffContext: origin.handoffContext } : {}),
      ...(origin.handoffPackage ? { handoffPackage: origin.handoffPackage } : {}),
      ...(origin.presentationMessageId ? { presentationMessageId: origin.presentationMessageId } : {}),
      runMetadata: { handoffSourceInstanceId: origin.sourceInstanceId, handoffFallbackFailed: origin.failed,
        ...(origin.sourceMention ? { sourceMention: origin.sourceMention } : {}) } });
    return { agentName: launched.agentName };
  } catch (error) {
    if (error instanceof RegistrationAccessError) return undefined;
    throw error;
  }
}

/** The reborn/handoff repository placed on the Channel's Space shard. */
async function placedRebornRepository(input: { env?: AppConnectorEnv; database: AuthorityDatabase;
  directory: AuthorityDatabase; commandId: string; channelId: string }, operation: "reborn" | "handoff") {
  const route = await new PostgresChannelSpaceDirectory(input.directory).resolve(
    { requestId: input.commandId, operation: `registration.${operation}.channel` }, input.channelId);
  if (!route) throw new RegistrationAccessError("registration_not_found", 404);
  const placement = await new PostgresSpacePlacementDirectory(input.directory).resolve(
    { requestId: input.commandId, operation: `registration.${operation}.placement` }, route.spaceId);
  if (placement.state !== "active" || placement.spaceId !== route.spaceId) {
    throw new RegistrationAccessError("registration_placement_unavailable", 503);
  }
  return new PostgresRegistrationRebornRepository(input.database, input.directory, {
    spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch,
  });
}

/** Reborn: the successor is a registration Run of the predecessor's tuple. A
 * refusal is a coded `RegistrationAccessError` the caller reports. */
export async function executeRegistrationRebornPrepare(input: {
  declarationRequestId?: string;
  env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; commandId: string; actorUserId: string;
  channelId: string; sourceMessageId: string; sourceInstanceId: string; sourceMention?: string; prompt: string;
  quotaRetry?: import("@xmatrix/protocol").AgentQuotaRetryAdmission; preferredRuntimeModel?: string;
}) {
  return (await placedRebornRepository(input, "reborn")).prepare(input);
}

/** Wake: every resting Instance in the Channel resumes for one committed
 * message through its own reborn (docs/instance-sleep.md §3). */
export async function executeRestingInstanceWake(input: {
  env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; commandId: string;
  channelId: string; sourceMessageId: string; targetInstanceId?: string; prompt?: string; sourceEntityVersion?: number;
  excludeInstanceIds?: readonly string[];
}) {
  return (await placedRebornRepository(input, "reborn")).wakeResting(input);
}

/** A turn of the source Instance was refused for its provider usage limit:
 * what it used up and the reading it was told from are recorded together.
 * Moving its work (a `handoff:@auto`, or a quota retry) is separate. */
export async function executeRegistrationUsageLimitHold(input: {
  env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; commandId: string; actorUserId: string;
  channelId: string; sourceInstanceId: string; resetsAt?: string; quotaScope?: string; quotaScopeReason?: string;
  usage?: unknown; billingRefusal?: boolean; scopedBillingRefusal?: boolean;
}) {
  return (await placedRebornRepository(input, "handoff")).holdUsageLimit(input);
}

interface MessageLaunch {
  env: Env; channelId: string; messageId: string; body: string; actorUserId: string;
  commandId: string; forceMention?: string; allowedSummonTexts?: readonly string[];
  onlySelectionIndex?: number;
  excludeReuseInstanceIds?: ReadonlySet<string>;
}

export interface ResolvedBirthplaceLaunchConditions {
  readonly selectionIndex: number;
  readonly agent: string;
  readonly machine?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly repo?: string;
  readonly pwd?: string;
}

export interface PreparedMessageLaunch {
  readonly launchId: string;
  readonly resolvedConditions?: ResolvedBirthplaceLaunchConditions;
}

interface MessageLaunchResult {
  selectionCount?: number; shardId?: string;
  prepared?: PreparedMessageLaunch[];
  reused?: ReusableMessageSelection[];
  rejected?: MessageLaunchRejection[];
}

/** A summon the dispatch refused, and what it names: a program too old, offline machines,
 * or what a named machine runs. */
export interface MessageLaunchRejection { code: string; sourceMention?: string; tooOld?: HarnessTooOld;
  offline?: OfflineMachine[]; machineAgents?: MachineAgents; quotaExhausted?: QuotaExhausted; quotaRetryId?: string; selectionIndex?: number }

type MessageLaunchDependencies = {
  launch?: (input: MessageLaunch) => Promise<MessageLaunchResult>;
  refreshQuota?: (input: { env: Env; channelId: string; actorUserId: string }) => Promise<unknown>;
  dispatchPrepared?: typeof dispatchPreparedAgentLaunches;
  readReuseEnvelope?: typeof readCommittedMessageForReuse;
  deliverLiveReuse?: typeof deliverTargetedAgentWorkMessage;
  wakeRestingReuse?: typeof wakeRestingInstances;
  recordReuseResult?: typeof recordCommandResult;
};

/** The registration dispatch for one stored message, with Jev when it is configured. */
function launchFromMessage(input: MessageLaunch): Promise<MessageLaunchResult> {
  const { env, messageId, ...launch } = input;
  return executeRegistrationLaunchDispatch({ ...runtimePlacement(env), ...launch, sourceMessageId: messageId,
    evaluatorFor: jevEvaluator(env, { feature: "launch_choice", actorUserId: input.actorUserId,
      channelId: input.channelId, sourceMessageId: messageId, invocationId: input.commandId }) });
}

/** Reads the committed product message envelope once for targeted live reuse delivery. */
async function readCommittedMessageForReuse(env: Env, input: {
  channelId: string;
  messageId: string;
  actorUserId: string;
  commandId: string;
}): Promise<{ sequence: number; from: Record<string, unknown>; sentAt: string } | undefined> {
  const { database, directory } = runtimePlacement(env);
  const { placement } = await channelLaunchRepository({
    database,
    directory,
    commandId: `${input.commandId}:reuse-read`.slice(0, 200),
    channelId: input.channelId,
  });
  const page = await new PostgresMessageRepository(database).history({
    requestId: `${input.commandId}:reuse-read`.slice(0, 200),
    spaceId: placement.spaceId,
    principal: { kind: "user", id: input.actorUserId },
    channelId: input.channelId,
    limit: 25,
  });
  const found = page.messages.map(postgresProductMessage).find(item => item.messageId === input.messageId);
  if (!found || typeof found.sequence !== "number" || !found.from || typeof found.from !== "object") return undefined;
  return {
    sequence: found.sequence,
    from: found.from as Record<string, unknown>,
    sentAt: typeof found.sentAt === "string" ? found.sentAt : new Date().toISOString(),
  };
}

/** One registration dispatch from a stored message, then the daemon wake for
 * whatever it prepared, plus targeted delivery/wake for any reused instances. */
async function dispatchFromMessage(input: MessageLaunch, dependencies: MessageLaunchDependencies) {
  const runLaunch = dependencies.launch ?? launchFromMessage;
  const dispatchPrepared = dependencies.dispatchPrepared ?? dispatchPreparedAgentLaunches;
  const readEnvelope = dependencies.readReuseEnvelope ?? readCommittedMessageForReuse;
  const deliverLive = dependencies.deliverLiveReuse ?? deliverTargetedAgentWorkMessage;
  const wakeResting = dependencies.wakeRestingReuse ?? wakeRestingInstances;
  const recordReuse = dependencies.recordReuseResult ?? recordCommandResult;

  const result = await runLaunch(input);
  const prepared = Array.isArray(result.prepared) ? result.prepared.filter(item => typeof item.launchId === "string") : [];
  const reused = Array.isArray(result.reused) ? result.reused : [];
  const rejected = Array.isArray(result.rejected) ? [...result.rejected] : [];
  if (prepared.length) {
    await dispatchPrepared({
      env: input.env,
      channelId: input.channelId, launchIds: prepared.map(item => item.launchId),
      ...(typeof result.shardId === "string" ? { shardId: result.shardId } : {}),
    });
  }
  const confirmedReused: Array<ReusableMessageSelection & { mode: "live" | "resting" }> = [];
  if (reused.length) {
    let envelope: { sequence: number; from: Record<string, unknown>; sentAt: string } | undefined;
    let envelopeLoaded = false;
    const ensureEnvelope = async () => {
      if (!envelopeLoaded) {
        envelopeLoaded = true;
        envelope = await readEnvelope(input.env, {
          channelId: input.channelId,
          messageId: input.messageId,
          actorUserId: input.actorUserId,
          commandId: input.commandId,
        }).catch(() => undefined);
      }
      return envelope;
    };
    const runReuseDelivery = withTargetedDeliveryFallback<ReusableMessageSelection>({
      allowFreshFallback: false,
      deliverLive: async (entry) => {
        if (entry.mode !== "live") return { status: "socket_absent", receiptVerified: true };
        const committed = await ensureEnvelope();
        if (!committed) return { status: "socket_absent", receiptVerified: true };
        const delivery = await deliverLive(input.env, {
          channelId: input.channelId,
          messageId: input.messageId,
          sequence: committed.sequence,
          body: input.body,
          from: committed.from,
          sentAt: committed.sentAt,
          instanceId: entry.instanceId,
          ownerUserId: entry.ownerUserId,
        });
        return targetedLiveAttemptFromDelivery(entry.instanceId, delivery);
      },
      wakeResting: async (entry) => {
        const wake = await wakeResting(input.env, {
          commandId: `reuse-wake:${input.messageId}:${entry.selectionIndex}:${entry.instanceId}`.slice(0, 200),
          channelId: input.channelId,
          sourceMessageId: input.messageId,
          targetInstanceId: entry.instanceId,
          prompt: input.body,
          actorUserId: input.actorUserId,
        });
        return wake.woken.map((item) => item.instanceId);
      },
    });
    const deliverOrWake = async (entry: ReusableMessageSelection): Promise<"live" | "resting" | undefined> => {
      const outcome = await runReuseDelivery(entry);
      if (outcome.status === "delivered_live") return "live";
      if (outcome.status === "woken_resting") return "resting";
      return undefined;
    };

    const failedSelections: ReusableMessageSelection[] = [];
    const attemptedIds = new Set<string>(input.excludeReuseInstanceIds);
    for (const entry of reused) {
      attemptedIds.add(entry.instanceId);
      const deliveredMode = await deliverOrWake(entry);
      if (deliveredMode) {
        confirmedReused.push({ ...entry, mode: deliveredMode });
      } else {
        failedSelections.push(entry);
      }
    }
    // If a matched instance could neither accept live delivery nor wake (e.g.,
    // resting on an offline machine or stopped mid-race), retry that selection
    // excluding already-tried instances so it can reuse another eligible instance
    // or fall back to a fresh launch.
    if (failedSelections.length > 0 && input.excludeReuseInstanceIds === undefined) {
      for (const failed of failedSelections) {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const fallback = await runLaunch({
            ...input,
            onlySelectionIndex: failed.selectionIndex,
            excludeReuseInstanceIds: new Set(attemptedIds),
          });
          const fallbackPrepared = Array.isArray(fallback.prepared)
            ? fallback.prepared.filter(item => typeof item.launchId === "string")
            : [];
          if (fallbackPrepared.length) {
            prepared.push(...fallbackPrepared);
            await dispatchPrepared({
              env: input.env,
              channelId: input.channelId,
              launchIds: fallbackPrepared.map(item => item.launchId),
              ...(typeof fallback.shardId === "string" ? { shardId: fallback.shardId } : {}),
            });
            break;
          }
          const fallbackReused = Array.isArray(fallback.reused) ? fallback.reused[0] : undefined;
          if (fallbackReused && !attemptedIds.has(fallbackReused.instanceId)) {
            attemptedIds.add(fallbackReused.instanceId);
            const deliveredMode = await deliverOrWake(fallbackReused);
            if (deliveredMode) {
              confirmedReused.push({ ...fallbackReused, mode: deliveredMode });
              break;
            }
            continue;
          }
          if (Array.isArray(fallback.rejected) && fallback.rejected.length) {
            rejected.push(...fallback.rejected);
          }
          break;
        }
      }
    }
    if (confirmedReused.length) {
      await recordReuse(input.env, {
        channelId: input.channelId,
        messageId: input.messageId,
        key: "reuse",
        entry: {
          reusedInstances: confirmedReused.map(entry => ({
            sourceMention: entry.sourceMention,
            instanceId: entry.instanceId,
            agentName: entry.agentName,
            ...(entry.harness ? { harness: entry.harness } : {}),
            channelInstanceId: String(entry.channelInstanceId),
            mode: entry.mode,
          })),
        },
      }).catch((error: unknown) => console.warn("Reused instance result was not recorded", {
        channelId: input.channelId,
        messageId: input.messageId,
        error: error instanceof Error ? error.message : String(error),
      }));
    }
  }
  return { prepared, reused: confirmedReused, selectionCount: Number(result.selectionCount) || 0, rejected };
}

/**
 * Deterministic <=200-byte command/request id for one message: keeps
 * `${prefix}:${messageId}` unchanged while it fits `databaseRequestContext`'s
 * 200-byte bound, and falls back to `${prefix}:sha256:<digest>` for longer
 * message ids so prefix matching (e.g. `registration-launch:%`) and
 * per-message idempotency both hold (XMATRIX-HUB-F6).
 */
export async function boundedMessageCommandId(prefix: string, messageId: string): Promise<string> {
  const direct = `${prefix}:${messageId}`;
  return utf8ByteLength(direct) <= 200 ? direct : `${prefix}:sha256:${await digestCanonicalCloneCborV1(messageId)}`;
}

export async function dispatchRegistrationLaunchesAfterMessage(input: {
  env: Env; channelId: string; messageId: string; body: string; actorUserId: string;
  sourceRevision?: number;
  allowedSummonTexts?: readonly string[];
  scheduleBackground?: (task: Promise<unknown>) => void;
}, dependencies: MessageLaunchDependencies = {},
): Promise<{ selectionCount: number; prepared: PreparedMessageLaunch[]; rejected?: MessageLaunchRejection[] }> {
  const { sourceRevision, ...launchInput } = input;
  const commandKey = sourceRevision !== undefined && sourceRevision > 1
    ? `${input.messageId}:v${sourceRevision}` : input.messageId;
  const result = await dispatchFromMessage({ ...launchInput, commandId: await boundedMessageCommandId("registration-launch", commandKey) }, dependencies);
  if (result.selectionCount > 0) {
    // Jev chose from persisted quota facts; refresh them (including the
    // Space's registrations) after this launch was dispatched, never before
    // it. A reading with headroom also starts this Channel's summons refused
    // for used-up quota.
    scheduleAgentRoutingQuotaRefresh(() => (dependencies.refreshQuota ?? (({ env, ...channel }) =>
      refreshChannelRoutingQuota(env, channel)))({
      env: input.env, channelId: input.channelId, actorUserId: input.actorUserId,
    }), input.scheduleBackground);
  }
  return { selectionCount: result.selectionCount, prepared: result.prepared, rejected: result.rejected };
}

/** "Start": the source message's author starts one summon its send did not
 * launch. Message authority, fences and every other check
 * are the ordinary registration dispatch; only this summon is prepared. */
export async function dispatchRegistrationLaunchAnyway(input: {
  env: Env; channelId: string; messageId: string; body: string; actorUserId: string; sourceMention: string;
}, dependencies: MessageLaunchDependencies = {},
): Promise<{ prepared: Array<{ launchId: string }>; rejected: MessageLaunchRejection[] }> {
  const result = await dispatchFromMessage({ ...input, forceMention: input.sourceMention,
    // One stable command per summon: a repeated press recovers the same launch.
    commandId: `registration-launch-anyway:${input.messageId}:${await digestCanonicalCloneCborV1(input.sourceMention)}`.slice(0, 200),
  }, dependencies);
  return { prepared: result.prepared, rejected: result.rejected };
}
