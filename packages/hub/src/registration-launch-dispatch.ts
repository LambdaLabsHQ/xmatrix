import { inboxWakePrompt, listPendingAgentInboxWakes } from "./agent-inbox";
import { updateAgentProblem } from "./agent-problem-notice";
import { recordCommandResult } from "./command-result";
import { deliverTargetedAgentWorkMessage } from "./channel-messages";
import { targetedLiveAttemptFromDelivery, withTargetedDeliveryFallback } from "./document-work-dispatch";
import { publishChannelInvocationsChanged, publishChannelPresenceChanged } from "./channel-live-judgment";
import type { AppConnectorEnv } from "./app-connectors";
import { registrationRepositoryCatalog } from "./registration-repository-catalog";
import { registrationLaunchContextReader, registrationLaunchPreviewContextReader } from "./registration-launch-context";
import { START_INTENT_DECLINED, registrationLaunchChooser } from "./registration-launch-choice";
import {
  AGENT_INBOX_INSTRUCTIONS, QUESTIONNAIRE_ANSWER_WAKE_KIND, asOpaqueErrorCode, REGISTRATION_PREPARATION_REJECTION_CODES, addressesInstance,
  digestCanonicalCloneCborV1, existingInstanceMentionScanner, filterOperationalMentions, formatAutoLaunchMention, isAutoSummonCandidateBody,
  type AutoLaunchTags, type ChannelStandbyCollaboratorHint, type HarnessTooOld, type LaunchReusePolicy, type MachineAgents,
  type OfflineMachine, type QuotaExhausted, type QuotaRetryRegistration, type SpaceAgentRegistrationKey,
  type SpaceLaunchPreviewResponse, type SpaceLaunchPreviewSelection,
} from "@xmatrix/protocol";
import * as mbt from "#mbt/routes_orchestration";
import type { RoutingEvaluator } from "./agent-routing-evaluation";
import { connectorMessageWakeTarget } from "./connector-message-delivery";
import {
  clearMachineOfflineRestReason, ControlError, PostgresChannelSpaceDirectory, PostgresRegistrationLaunchRepository, PostgresRegistrationRebornRepository,
  PostgresQuotaRetryRepository, PostgresSpacePlacementDirectory, PostgresRuntimeRepository, RegistrationAccessError,
  PostgresFirstMessageLaunchChoiceRepository, PostgresMessageAskRepository, PostgresMessageRepository, MACHINE_OFFLINE_REST_REASON,
  type AuthorityDatabase, type ReusableChannelInstanceMatch, type ReusableInstanceTarget, type ReusableMessageSelection, type RegistrationLaunchChooser,
} from "@xmatrix/db";
import { shieldJson, shieldText, unshieldValue } from "./mbt-json";
import { postgresProductMessage, postgresReadChannelBlockText } from "./postgres-message-authority";
import { extractSummonPhrases, survivingSummonTexts } from "./runtime-transport/channel-message-frame";
import { dispatchPreparedAgentLaunches } from "./postgres-agent-launch-publish";
import { scheduleAgentRoutingQuotaRefresh } from "./agent-routing-quota-refresh";
import { jevEvaluator, jevPreviewEvaluator, refreshChannelRoutingQuota, runtimePlacement } from "./runtime";
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import { QUOTA_VERIFY_WINDOW_MS, waitAfterQuotaRefusal } from "./quota-waits";
import { createPostgresAuthorityFleet } from "./postgres-authority-fleet";
import type { Env } from "./types";
import { recordAgentLaunchStage, type PostgresObservabilityEnv } from "./postgres-observability";

const decodeMbt = <T>(raw: string, shielded: boolean): T => unshieldValue(JSON.parse(raw) as T, shielded);
const placementFields = (p: { spaceId: string; shardId: string; placementEpoch: number }) => ({ spaceId: p.spaceId, shardId: p.shardId, placementEpoch: p.placementEpoch });

async function resolvePlacedChannelSpace(input: { directory: AuthorityDatabase; commandId: string; channelId: string; operationPrefix: string }) {
  const route = await new PostgresChannelSpaceDirectory(input.directory).resolve({ requestId: input.commandId, operation: `${input.operationPrefix}.channel` }, input.channelId);
  if (!route) throw new RegistrationAccessError("registration_not_found", 404);
  const placement = await new PostgresSpacePlacementDirectory(input.directory).resolve({ requestId: input.commandId, operation: `${input.operationPrefix}.placement` }, route.spaceId);
  if (placement.state !== "active" || placement.spaceId !== route.spaceId) throw new RegistrationAccessError("registration_placement_unavailable", 503);
  return placement;
}

async function channelLaunchRepository(input: { database: AuthorityDatabase; directory: AuthorityDatabase; commandId: string; channelId: string; env?: AppConnectorEnv }) {
  const placement = await resolvePlacedChannelSpace({ ...input, operationPrefix: "registration.launch" });
  return { placement, repository: registrationLaunchRepositoryForPlacement(input, placement) };
}

async function spaceLaunchRepository(input: { database: AuthorityDatabase; directory: AuthorityDatabase; commandId: string; spaceId: string; env?: AppConnectorEnv }) {
  const placement = await new PostgresSpacePlacementDirectory(input.directory).resolve({ requestId: input.commandId, operation: "registration.launch.placement" }, input.spaceId);
  if (placement.state !== "active" || placement.spaceId !== input.spaceId) throw new RegistrationAccessError("registration_placement_unavailable", 503);
  return { placement, repository: registrationLaunchRepositoryForPlacement(input, placement) };
}

function registrationLaunchRepositoryForPlacement(
  input: { database: AuthorityDatabase; directory: AuthorityDatabase; env?: AppConnectorEnv },
  placement: { spaceId: string; shardId: string; placementEpoch: number },
) {
  return new PostgresRegistrationLaunchRepository(
    input.database, input.directory, placementFields(placement),
    input.env ? registrationRepositoryCatalog(input.env, input.database, placement.spaceId) : undefined,
  );
}

type LaunchEvaluator = (spaceId: string) => RoutingEvaluator;

function launchStageTiming(env: PostgresObservabilityEnv | undefined, startedAt = Date.now()) {
  const record = (stage: string, durationMs: number, outcome: "ok" | "error" = "ok") => { if (env) recordAgentLaunchStage({ env, stage, outcome, durationMs: Math.max(0, durationMs) }); };
  let decisions = 0, decidedAt: number | undefined, contextMs = 0;
  return {
    context: (read: (seq: number) => Promise<Record<string, unknown>>) => async (seq: number) => {
      const at = Date.now();
      try { return await read(seq); } finally { contextMs += Date.now() - at; }
    },
    chooser: (choose: RegistrationLaunchChooser): RegistrationLaunchChooser => async (req) => {
      const at = Date.now();
      if (decisions === 0) record("launch_resolve", at - startedAt);
      decisions++; contextMs = 0;
      let outcome: "ok" | "error" = "error";
      try { const selected = await choose(req); outcome = "ok"; return selected; } finally {
        decidedAt = Date.now();
        if (contextMs > 0) record("launch_context", contextMs, outcome);
        record("launch_decision", decidedAt - at - contextMs, outcome);
      }
    },
    prepared: (count: number) => { if (decisions === 1 && count === 1 && decidedAt !== undefined) record("launch_prepare", Date.now() - decidedAt); },
  };
}

export async function executeRegistrationLaunchDispatch(input: {
  quotaRetry?: import("@xmatrix/protocol").AgentQuotaRetryAdmission; onlySelectionIndex?: number; allowedSummonTexts?: readonly string[];
  env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; evaluatorFor?: LaunchEvaluator;
  commandId: string; actorUserId: string; channelId: string; sourceMessageId: string; body: string;
  forceMention?: string; excludeReuseInstanceIds?: ReadonlySet<string>;
}) {
  const timing = launchStageTiming(input.env as PostgresObservabilityEnv | undefined);
  const { placement, repository } = await channelLaunchRepository(input);
  const result = await repository.dispatchFromMessage(input, input.evaluatorFor
    ? timing.chooser(registrationLaunchChooser(input.evaluatorFor(placement.spaceId), timing.context(registrationLaunchContextReader({ ...input, spaceId: placement.spaceId }))))
    : undefined);
  timing.prepared(result.prepared.length);
  const staleRejected = result.rejected.filter((item) => isStaleSourceCode(item.code));
  const reportableRejected = staleRejected.length ? result.rejected.filter((item) => !isStaleSourceCode(item.code)) : result.rejected;
  const sourceBodyHash = reportableRejected.length ? await digestCanonicalCloneCborV1(input.body) : undefined;
  const sRej = shieldJson(reportableRejected);
  const planned = decodeMbt<{
    recordRejected: Array<{ sourceMention: string; code: string; tooOld?: HarnessTooOld; offline?: OfflineMachine[]; machineAgents?: MachineAgents; quotaExhausted?: QuotaExhausted }>;
    publicItems: Array<Record<string, unknown>>;
    quotaRefusals: Array<{ selectionIndex: number; registrations: QuotaRetryRegistration[]; refusedThrough: string }>;
    quotaOffers: Array<{ itemIndex: number; selectionIndex: number; sourceMention: string; registrations: QuotaRetryRegistration[]; refusedThrough: string }>;
  }>(mbt.planDispatchRejectionsJson(sRej.json, JSON.stringify(REGISTRATION_PREPARATION_REJECTION_CODES), Boolean(input.quotaRetry), new Date().toISOString()), sRej.shielded);

  if (planned.recordRejected.length) {
    await new PostgresRuntimeRepository(input.database).recordRoutingRejections({
      channelId: input.channelId, sourceMessageId: input.sourceMessageId, actorUserId: input.actorUserId,
      ...(sourceBodyHash ? { expectedBodyHash: sourceBodyHash } : {}), rejected: planned.recordRejected,
    });
    if (input.env) await publishChannelInvocationsChanged(input.env as Env, input.channelId);
  }
  const rejected = planned.publicItems.map((i) => ({ ...i })) as Array<Record<string, unknown>>;
  for (const offer of planned.quotaOffers) {
    const quotaRetryId = await new PostgresQuotaRetryRepository(input.database, placement).offer({
      channelId: input.channelId, actorUserId: input.actorUserId, sourceMessageId: input.sourceMessageId,
      sourceMention: offer.sourceMention, sourceBodyHash: sourceBodyHash ?? await digestCanonicalCloneCborV1(input.body),
      selectionIndex: offer.selectionIndex, registrations: offer.registrations, refusedThrough: offer.refusedThrough, verifyForMs: QUOTA_VERIFY_WINDOW_MS,
    });
    if (quotaRetryId) {
      rejected[offer.itemIndex] = { ...rejected[offer.itemIndex]!, quotaRetryId };
      if (input.env) {
        await waitAfterQuotaRefusal(input.env as Env, { channelId: input.channelId, registrations: offer.registrations, refusedThrough: offer.refusedThrough, verify: true })
          .catch((e: unknown) => console.warn("Quota wait after a refusal failed", { error: e instanceof Error ? e.message : String(e) }));
      }
    }
  }
  const allRejected = staleRejected.length ? [...rejected, ...staleRejected] : rejected;
  return { ...result, rejected: allRejected as unknown as typeof result.rejected & Array<{ quotaRetryId?: string }>, quotaRefusals: planned.quotaRefusals, shardId: placement.shardId, channelId: input.channelId };
}

interface RegistrationInputLaunch {
  runId: string;
  instanceId: string;
  launchId: string;
  agentName: string;
  hostId: string;
  harness?: string;
  machineName?: string;
  reused: boolean;
}
interface RegistrationInputRequest {
  excludeSourceInstanceId?: string; excludeRegistrations?: readonly SpaceAgentRegistrationKey[]; commandId: string; actorUserId: string; channelId: string; body: string;
  runMetadata?: Record<string, unknown>; runId?: string; instanceId?: string; initialMessageId?: string; presentationMessageId?: string;
  tags?: AutoLaunchTags; requiredCapabilities?: readonly string[]; handoffContext?: Record<string, unknown>; handoffPackage?: Record<string, unknown>;
}

export async function executeRegistrationInputDispatch(input: RegistrationInputRequest & { env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; evaluatorFor: LaunchEvaluator }) {
  const { placement, repository } = await channelLaunchRepository(input);
  return { ...await repository.dispatchInput(input, registrationLaunchChooser(input.evaluatorFor(placement.spaceId))), shardId: placement.shardId, channelId: input.channelId };
}

export async function precheckRegistrationInput(env: Env, input: Omit<RegistrationInputRequest, "runMetadata" | "handoffContext" | "handoffPackage">): Promise<{ preparedConditions?: AutoLaunchTags }> {
  const { repository } = await channelLaunchRepository({ ...runtimePlacement(env), commandId: input.commandId, channelId: input.channelId });
  return repository.precheckInput(input, registrationLaunchChooser(async () => { throw new Error("A launch eligibility precheck never asks Jev"); }));
}

export async function showFirstMessageLaunch(input: { database: AuthorityDatabase; directory: AuthorityDatabase; commandId: string; actorUserId: string; channelId: string; messageId: string; body: string }) {
  const { placement } = await channelLaunchRepository(input);
  return new PostgresFirstMessageLaunchChoiceRepository(input.database, placementFields(placement))
    .show({ requestId: input.commandId, channelId: input.channelId, messageId: input.messageId, actorUserId: input.actorUserId, body: input.body });
}

export async function executeSpaceLaunchPreview(input: {
  env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; evaluator?: RoutingEvaluator;
  commandId: string; actorUserId: string; spaceId: string; channelId?: string; body: string; tags?: AutoLaunchTags; askToStart?: boolean;
}): Promise<SpaceLaunchPreviewResponse> {
  if (!input.evaluator) return { spaceId: input.spaceId, decision: "unavailable", code: asOpaqueErrorCode("registration_selection_unconfigured") };
  const { placement, repository } = await spaceLaunchRepository(input);
  let readContext: ((seq: number) => Promise<Record<string, unknown>>) | undefined;
  if (input.channelId) {
    const route = await new PostgresChannelSpaceDirectory(input.directory).resolve({ requestId: input.commandId, operation: "registration.preview.channel" }, input.channelId);
    if (!route || route.spaceId !== placement.spaceId) throw new RegistrationAccessError("registration_not_found", 404);
    const reader = registrationLaunchPreviewContextReader({ database: input.database, spaceId: placement.spaceId, channelId: input.channelId, actorUserId: input.actorUserId });
    readContext = () => reader();
  }
  try {
    const selection = await repository.previewLaunch(
      { actorUserId: input.actorUserId, body: input.body, ...(input.tags ? { tags: input.tags } : {}), ...(input.askToStart ? { askToStart: true } : {}), ...(readContext ? { sourceSequence: 1 } : {}) },
      registrationLaunchChooser(input.evaluator, readContext),
    );
    return { spaceId: placement.spaceId, decision: "summon", selection };
  } catch (error) {
    if (error instanceof RegistrationAccessError) {
      return error.code === START_INTENT_DECLINED
        ? { spaceId: placement.spaceId, decision: "conversation" }
        : { spaceId: placement.spaceId, decision: "unavailable", code: asOpaqueErrorCode(error.code) };
    }
    throw error;
  }
}

export function previewSpaceLaunch(env: Env, input: { actorUserId: string; spaceId: string; channelId?: string; body: string; tags?: AutoLaunchTags; askToStart?: boolean }): Promise<SpaceLaunchPreviewResponse> {
  return executeSpaceLaunchPreview({ ...runtimePlacement(env), evaluator: jevPreviewEvaluator(env, input.spaceId), commandId: `launch-preview:${crypto.randomUUID()}`, ...input });
}

export async function claimFirstMessageLaunch(input: { database: AuthorityDatabase; directory: AuthorityDatabase; commandId: string; actorUserId: string; channelId: string; messageId: string; body: string; harness?: string }) {
  const { placement } = await channelLaunchRepository(input);
  return new PostgresFirstMessageLaunchChoiceRepository(input.database, placementFields(placement))
    .claim({ requestId: input.commandId, channelId: input.channelId, messageId: input.messageId, by: "author", actorUserId: input.actorUserId, body: input.body, ...(input.harness ? { harness: input.harness } : {}) });
}

export async function messageAskAction(input: { env: Env; channelId: string; messageId: string; actorUserId: string; body: string; harness?: string }): Promise<void> {
  if (input.harness) {
    const { database, directory } = runtimePlacement(input.env), requestId = `message-ask:${crypto.randomUUID()}`;
    const { placement } = await channelLaunchRepository({ database, directory, commandId: requestId, channelId: input.channelId });
    await new PostgresMessageAskRepository(database, placementFields(placement)).claim({ requestId, ...input, harness: input.harness });
  }
  await publishChannelInvocationsChanged(input.env, input.channelId);
}

export type FirstMessageDecision = { claimed: false; refused?: string } | { claimed: true; harness?: string; declaration?: string };

export function formatAutoSummonDeclaration(selection: SpaceLaunchPreviewSelection): string {
  const sSel = shieldJson(selection);
  return formatAutoLaunchMention(decodeMbt<AutoLaunchTags>(mbt.buildAutoSummonTagsJson(sSel.json), sSel.shielded), true);
}

export async function executeChannelAutoSummon(input: {
  env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; evaluatorFor: LaunchEvaluator;
  commandId: string; actorUserId: string; channelId: string; messageId: string; body: string; inputVersion?: number;
  preferFastReply?: true; preferredCollaborator?: ChannelStandbyCollaboratorHint; claimed?: () => Promise<void>;
}): Promise<FirstMessageDecision> {
  if (!isAutoSummonCandidateBody(input.body)) return { claimed: false };
  const preSession = typeof input.database.openSession === "function" ? input.database.openSession() : undefined;
  const preDirSession = input.directory === input.database ? preSession : typeof input.directory.openSession === "function" ? input.directory.openSession() : undefined;
  let placement: Awaited<ReturnType<typeof channelLaunchRepository>>["placement"];
  try {
    ({ placement } = await channelLaunchRepository({ database: preSession ?? input.database, directory: preDirSession ?? input.directory, commandId: input.commandId, channelId: input.channelId }));
    const eligible = await new PostgresFirstMessageLaunchChoiceRepository(preSession ?? input.database, placementFields(placement))
      .isChannelEligibleForAutoSummon({ requestId: `${input.commandId}:eligible`.slice(0, 200), channelId: input.channelId });
    if (!eligible) return { claimed: false };
  } finally {
    await Promise.allSettled([preSession?.close(), preDirSession && preDirSession !== preSession ? preDirSession.close() : undefined]);
  }
  const repository = registrationLaunchRepositoryForPlacement(input, placement);
  const choices = new PostgresFirstMessageLaunchChoiceRepository(input.database, placementFields(placement));
  const reader = registrationLaunchPreviewContextReader({ database: input.database, spaceId: placement.spaceId, channelId: input.channelId, actorUserId: input.actorUserId });
  let selection: SpaceLaunchPreviewSelection;
  try {
    selection = await repository.previewLaunch({
      actorUserId: input.actorUserId, body: input.body, askToStart: true, sourceSequence: 1,
      ...(input.preferFastReply ? { preferFastReply: true } : {}), ...(input.preferredCollaborator ? { preferredCollaborator: input.preferredCollaborator } : {}),
    }, registrationLaunchChooser(input.evaluatorFor(placement.spaceId), () => reader()));
  } catch (error) {
    if (error instanceof RegistrationAccessError) {
      const outcome = mbt.classifyAutoSummonPreviewError(error.code, error.status, Boolean(input.preferFastReply), Boolean(error.offline?.length));
      if (outcome === "declined") return { claimed: false };
      if (outcome === "defer_offline" && error.offline?.length) {
        const pending = await choices.claimChannelAutoSummon({
          requestId: `${input.commandId}:defer`.slice(0, 200), channelId: input.channelId, messageId: input.messageId,
          actorUserId: input.actorUserId, inputVersion: input.inputVersion ?? 1, body: input.body, offline: error.offline,
        });
        if (pending.deferred) await input.claimed?.();
        return { claimed: false, refused: error.code };
      }
      if (outcome === "unavailable") { console.warn("Opening block auto-summon unavailable", { code: error.code }); return { claimed: false, refused: error.code }; }
    }
    throw error;
  }
  const declaration = formatAutoSummonDeclaration(selection);
  const { claimed } = await choices.claimChannelAutoSummon({
    declaration, inputVersion: input.inputVersion ?? 1, body: input.body, requestId: `${input.commandId}:claim`.slice(0, 200),
    channelId: input.channelId, messageId: input.messageId, actorUserId: input.actorUserId, harness: selection.harness,
  });
  if (!claimed) return { claimed: false };
  await input.claimed?.();
  return { claimed: true, harness: selection.harness, declaration };
}

export function addressedRestingWakeRejections(
  prompt: string,
  refused: ReadonlyArray<{ instanceId: string; channelInstanceId?: number; names?: readonly string[]; code: string; offline?: OfflineMachine[]; quotaExhausted?: QuotaExhausted }>,
): Array<{ sourceMention: string; targetRef: string; code: string; offline?: OfflineMachine[]; quotaExhausted?: QuotaExhausted }> {
  if (!prompt || !refused.length) return [];
  const matches = filterOperationalMentions(prompt, [...prompt.matchAll(existingInstanceMentionScanner())].map((m) => ({
    start: m.index! + m[0].length - m[1]!.length - 1, name: m[1]!.slice(0, m[1]!.lastIndexOf(":")),
    ordinal: m[1]!.slice(m[1]!.lastIndexOf(":") + 1), address: m[0].slice(-m[1]!.length - 1),
  })));
  if (!matches.length) return [];
  const matchedPairs = matches.flatMap((mention) => {
    const entry = refused.find((i) => i.channelInstanceId !== undefined && String(i.channelInstanceId) === mention.ordinal &&
      addressesInstance(mention.address, { names: i.names?.length ? [...i.names] : [i.instanceId], ordinal: String(i.channelInstanceId) }));
    return entry ? [{ address: mention.address, targetRef: mention.name, code: entry.code, ...(entry.offline ? { offline: entry.offline } : {}), ...(entry.quotaExhausted ? { quotaExhausted: entry.quotaExhausted } : {}) }] : [];
  });
  const sPairs = shieldJson(matchedPairs);
  return decodeMbt(mbt.planAddressedRestingWakeRejectionsJson(sPairs.json, JSON.stringify(REGISTRATION_PREPARATION_REJECTION_CODES)), sPairs.shielded);
}

export async function wakeRestingInstances(env: Env, input: {
  commandId: string; channelId: string; sourceMessageId: string; targetInstanceId?: string; prompt: string;
  sourceEntityVersion?: number; actorUserId?: string; excludeInstanceIds?: readonly string[];
}) {
  const placement = runtimePlacement(env);
  const value = await executeRestingInstanceWake({ ...placement, ...input });
  if (value.woken.length > 0) await wakeAgentLaunchCoordinator(env, input.channelId, ["reborn", "launch"]);
  for (const { instanceId, model, resetsAt, sourceMessageId } of value.dropped ?? []) {
    if (!sourceMessageId) continue;
    const note = JSON.parse(mbt.buildDroppedWakeModelNoteJson(instanceId, model, Date.parse(resetsAt))) as { key: string; text: string };
    await recordCommandResult(env, { channelId: input.channelId, messageId: sourceMessageId, key: note.key, entry: { note: { text: note.text } } })
      .catch((e: unknown) => console.warn("Dropped wake model was not recorded", { error: e instanceof Error ? e.message : String(e) }));
  }
  const wakeRejections = input.actorUserId && input.sourceMessageId.length <= 160 ? addressedRestingWakeRejections(input.prompt, value.refused) : [];
  if (wakeRejections.length > 0 && input.actorUserId) {
    const recorded = await new PostgresRuntimeRepository(placement.database).recordRoutingRejections({
      commandPrefix: "resting-wake-rejections", channelId: input.channelId, sourceMessageId: input.sourceMessageId, actorUserId: input.actorUserId, rejected: wakeRejections,
    }).then(() => true).catch((e: unknown) => { console.warn("Resting wake rejection was not recorded", { channelId: input.channelId, sourceMessageId: input.sourceMessageId, error: e instanceof Error ? e.message : String(e) }); return false; });
    if (recorded) await publishChannelInvocationsChanged(env, input.channelId);
  }
  if (value.woken.length > 0 || value.refused.length > 0) {
    await publishChannelPresenceChanged(env, input.channelId, [...value.woken, ...value.refused].map((e) => e.instanceId));
  }
  return value;
}

const MACHINE_WAKE_LIMIT = 100, MACHINE_WAKE_MAX_PAGES = 20;

export async function wakeInstancesAwaitingMachine(
  env: Env, scope: { ownerUserId: string; machineId: string },
  ports: { shards?: readonly { database: AuthorityDatabase }[]; wake?: typeof wakeRestingInstances; newest?: typeof newestMessageFor; clearOffline?: (database: AuthorityDatabase, item: { channelId: string; instanceId: string }) => Promise<unknown> } = {},
): Promise<number> {
  const shards = ports.shards ?? createPostgresAuthorityFleet(env, { applicationName: "xmatrix-hub-machine-reconnect", statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000 }).physicalShards;
  const wake = ports.wake ?? wakeRestingInstances, newest = ports.newest ?? newestMessageFor;
  const clearOffline = ports.clearOffline ?? (ports.shards ? undefined : (db: AuthorityDatabase, item: { channelId: string; instanceId: string }) =>
    clearMachineOfflineRestReason(db, { requestId: `machine-reconnect-clear:${item.instanceId}:${crypto.randomUUID()}`.slice(0, 200), ...item }));
  const waiting: Array<{ database: AuthorityDatabase; channelId: string; instanceId: string; ownerUserId: string; awaitingMessageId?: string }> = [];
  for (const { database } of shards) {
    let cursor: { channelId: string; instanceId: string } | undefined;
    for (let pageIndex = 0; pageIndex < MACHINE_WAKE_MAX_PAGES; pageIndex += 1) {
      const cur = cursor;
      const rows = await database.transaction(
        { requestId: `machine-reconnect-instances:${crypto.randomUUID()}`, operation: "registration.machine.waiting-instances", statement: "single_read" },
        (tx) => tx.query<{ channel_id: string; instance_id: string; awaiting_message_id?: string | null }>({
          name: cur ? "machine_waiting_instances_v3_paged" : "machine_waiting_instances_v2",
          text: `SELECT i.channel_id,i.instance_id,NULLIF(r.metadata_json->>'wakeAwaitingMessageId','') AS awaiting_message_id FROM data.instances i JOIN data.run_agent_registrations b ON b.run_id=i.run_id LEFT JOIN data.runs r ON r.run_id=i.run_id WHERE i.rest_state IN ('sleeping','interrupted') AND i.rest_reason=$3 AND b.owner_user_id=$1 AND b.machine_id=$2${cur ? " AND (i.channel_id, i.instance_id) > ($4, $5)" : ""} ORDER BY i.channel_id ASC, i.instance_id ASC LIMIT ${MACHINE_WAKE_LIMIT}`,
          values: cur ? [scope.ownerUserId, scope.machineId, MACHINE_OFFLINE_REST_REASON, cur.channelId, cur.instanceId] : [scope.ownerUserId, scope.machineId, MACHINE_OFFLINE_REST_REASON],
          maxRows: MACHINE_WAKE_LIMIT,
        }),
      );
      const sRows = shieldJson(rows);
      const parsed = decodeMbt<{ items: Array<{ channelId: string; instanceId: string; ownerUserId: string; awaitingMessageId?: string }>; hasMore: boolean; nextCursor?: { channelId: string; instanceId: string } }>(
        mbt.extractWaitingInstancesPageJson(sRows.json, scope.ownerUserId, MACHINE_WAKE_LIMIT), sRows.shielded,
      );
      for (const item of parsed.items) waiting.push({ database, ...item });
      if (!parsed.hasMore) break;
      cursor = parsed.nextCursor;
    }
  }
  const woken = await Promise.allSettled(waiting.map(async ({ database, ...item }) => {
    const prompt = await newest(env, item);
    if (!prompt) { if (clearOffline) await clearOffline(database, { channelId: item.channelId, instanceId: item.instanceId }).catch(() => {}); return; }
    await wake(env, { commandId: `machine-wake:${prompt.messageId}:${item.instanceId}`.slice(0, 200), channelId: item.channelId, sourceMessageId: prompt.messageId, targetInstanceId: item.instanceId, ...(prompt.entityVersion ? { sourceEntityVersion: prompt.entityVersion } : {}), prompt: prompt.body });
  }));
  const failed = woken.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failed) throw failed.reason;
  return waiting.length;
}

async function newestMessageFor(env: Env, input: { channelId: string; instanceId: string; ownerUserId: string; awaitingMessageId?: string }) {
  const { database, directory } = runtimePlacement(env), commandId = `machine-wake-prompt:${input.instanceId}`.slice(0, 200);
  const { placement } = await channelLaunchRepository({ database, directory, commandId, channelId: input.channelId });
  const repository = new PostgresMessageRepository(database);
  const scope = { requestId: commandId, spaceId: placement.spaceId, principal: { kind: "user" as const, id: input.ownerUserId }, channelId: input.channelId };
  if (input.awaitingMessageId?.startsWith(AGENT_INBOX_INSTRUCTIONS.idPrefix) ||
      input.awaitingMessageId?.startsWith(`${QUESTIONNAIRE_ANSWER_WAKE_KIND}:`)) {
    const entry = (await listPendingAgentInboxWakes(env, { ...scope, placement, instanceId: input.instanceId, inboxId: input.awaitingMessageId }, { database }))[0];
    return entry ? { messageId: entry.inboxId, body: inboxWakePrompt(entry), entityVersion: 1 } : undefined;
  }
  if (input.awaitingMessageId) {
    const prompt = machineWakePrompt((await repository.history({ ...scope, messageId: input.awaitingMessageId, limit: 1 })).messages, input);
    if (prompt) return prompt;
  }
  return machineWakePrompt((await repository.history({ ...scope, limit: 20 })).messages, input);
}

export function machineWakePrompt(rows: readonly Record<string, unknown>[], input: { instanceId: string; awaitingMessageId?: string }): { messageId: string; body: string; entityVersion?: number } | undefined {
  const projected = rows.map((row) => {
    const isLive = !row.recalledAt && !row.deletedAt, product = isLive ? postgresProductMessage(row) : undefined;
    const wakeTarget = isLive && row.senderKind === "app" ? connectorMessageWakeTarget({ from: { kind: "app" }, metadata: product?.metadata }) : false;
    return {
      isLive, messageId: row.messageId, messageKind: row.messageKind, senderKind: row.senderKind, senderId: row.senderId,
      sequence: Number(row.sequence) || 0, entityVersion: Number(row.entityVersion) || 1,
      body: typeof product?.body === "string" ? product.body : "",
      attachmentCount: Array.isArray(product?.attachments) ? product.attachments.length : 0,
      appWakeEligible: wakeTarget !== false && (!wakeTarget.instanceId || wakeTarget.instanceId === input.instanceId),
    };
  });
  const sRows = shieldJson(projected);
  const raw = mbt.selectMachineWakePromptJson(sRows.json, input.instanceId, input.awaitingMessageId ?? "");
  return raw === undefined ? undefined : decodeMbt(raw, sRows.shielded);
}

export const holdRegistrationUsageLimit = (env: Env, input: { commandId: string; actorUserId: string; channelId: string; sourceInstanceId: string; resetsAt?: string; quotaScope?: string; quotaScopeReason?: string; usage?: unknown; billingRefusal?: boolean; scopedBillingRefusal?: boolean }) =>
  executeRegistrationUsageLimitHold({ ...runtimePlacement(env), ...input });

export const prepareRegistrationReborn = (env: Env, input: { declarationRequestId?: string; commandId: string; actorUserId: string; channelId: string; sourceMessageId: string; sourceInstanceId: string; sourceMention?: string; prompt: string; quotaRetry?: import("@xmatrix/protocol").AgentQuotaRetryAdmission; preferredRuntimeModel?: string }) =>
  executeRegistrationRebornPrepare({ ...runtimePlacement(env), ...input });

export async function readContinuationModelFacts(env: Env, input: { commandId: string; channelId: string; sourceInstanceId: string }) {
  return (await placedRebornRepository({ ...runtimePlacement(env), ...input }, "reborn")).continuationModelFacts(input);
}

export async function readSwitchTargetFacts(env: Env, input: { commandId: string; channelId: string; ordinal: number }) {
  return (await placedRebornRepository({ ...runtimePlacement(env), ...input }, "reborn")).switchTargetFacts(input);
}

export async function chooseInstanceWakeModel(env: Env, input: { commandId: string; channelId: string; instanceId: string; model?: string; effort?: string; sourceMessageId?: string }) {
  try {
    const repo = await placedRebornRepository({ ...runtimePlacement(env), ...input }, "reborn");
    return input.effort !== undefined ? await repo.chooseWakeEffort({ ...input, effort: input.effort }) : await repo.chooseWakeModel({ ...input, model: input.model ?? "" });
  } catch (e) { if (e instanceof RegistrationAccessError && e.code === "instance_not_resting") return undefined; throw e; }
}

export async function recordActiveInstancePendingSwitch(env: Env, input: { commandId: string; channelId: string; instanceId: string; kind: "model" | "effort"; selected: string; sourceMessageId?: string; receipt?: { switchRequestId: string; sourceMessageId: string; target: string; previousValue?: string } }): Promise<void> {
  await (await placedRebornRepository({ ...runtimePlacement(env), ...input }, "reborn")).recordActiveRunPendingChoice(input);
}

export async function consumeActiveInstancePendingSwitch(env: Env, input: { commandId: string; channelId: string; instanceId: string; switchRequestId: string; kind: "model" | "effort"; selected: string }) {
  return (await placedRebornRepository({ ...runtimePlacement(env), ...input }, "reborn")).consumeActiveRunPendingSwitchReceipt(input);
}

export async function clearActiveInstancePendingSwitch(env: Env, input: { commandId: string; channelId: string; instanceId: string; kind: "model" | "effort" }): Promise<void> {
  await (await placedRebornRepository({ ...runtimePlacement(env), ...input }, "reborn")).clearActiveRunPendingChoice(input);
}

export function decideNewConversationLaunch(
  env: Env,
  input: { commandId: string; actorUserId: string; channelId: string; messageId: string; body: string; window: boolean; inputVersion?: number; preferFastReply?: true; preferredCollaborator?: ChannelStandbyCollaboratorHint },
  dependencies?: { evaluator?: typeof jevEvaluator; execute?: typeof executeChannelAutoSummon; placement?: typeof runtimePlacement },
) {
  const evaluatorFor = (dependencies?.evaluator ?? jevEvaluator)(env, { feature: "start_intent", actorUserId: input.actorUserId, channelId: input.channelId, sourceMessageId: input.messageId, invocationId: input.commandId });
  if (!evaluatorFor) throw new RegistrationAccessError("registration_selection_unconfigured", 503);
  return (dependencies?.execute ?? executeChannelAutoSummon)({
    ...(dependencies?.placement ?? runtimePlacement)(env), env, evaluatorFor, commandId: input.commandId, actorUserId: input.actorUserId,
    channelId: input.channelId, messageId: input.messageId, body: input.body, inputVersion: input.inputVersion,
    ...(input.preferFastReply ? { preferFastReply: true } : {}), ...(input.preferredCollaborator ? { preferredCollaborator: input.preferredCollaborator } : {}),
    claimed: () => wakeAgentLaunchCoordinator(env, input.channelId, ["firstMessageSummon"]).catch((e) => console.warn("Opening block summon handover failed", { channelId: input.channelId, messageId: input.messageId, error: e instanceof Error ? e.message : String(e) })),
  });
}

export async function markFirstMessageSummoned(env: Env, input: { channelId: string; messageId: string }): Promise<void> {
  const { database, directory } = runtimePlacement(env), commandId = `first-message-summoned:${input.messageId}`.slice(0, 200);
  const { placement } = await channelLaunchRepository({ database, directory, commandId, channelId: input.channelId });
  await new PostgresFirstMessageLaunchChoiceRepository(database, placementFields(placement)).summoned({ requestId: commandId, ...input });
  await publishChannelInvocationsChanged(env, input.channelId);
}

export async function readFirstMessageBody(env: Env, input: { channelId: string; messageId: string; authorUserId: string; sequence?: number }) {
  const { database, directory } = runtimePlacement(env), commandId = `first-message-body:${input.messageId}`.slice(0, 200), targetSeq = input.sequence ?? 1;
  const { placement } = await channelLaunchRepository({ database, directory, commandId, channelId: input.channelId });
  const page = await new PostgresMessageRepository(database).history({ requestId: commandId, spaceId: placement.spaceId, principal: { kind: "user", id: input.authorUserId }, channelId: input.channelId, beforeSequence: targetSeq + 1, limit: 1 });
  const sMsgs = shieldJson(page.messages.map(postgresProductMessage));
  const raw = mbt.extractFirstMessageBodyJson(sMsgs.json, input.messageId, targetSeq);
  return raw === undefined ? undefined : decodeMbt<{ body: string; authorKind: "agent" | "user" }>(raw, sMsgs.shielded);
}

export async function findReusableChannelInstance(env: Env, input: {
  commandId: string; channelId: string; actorUserId: string; policy: LaunchReusePolicy; target?: ReusableInstanceTarget; tags?: AutoLaunchTags; excludeInstanceIds?: ReadonlySet<string>;
}): Promise<ReusableChannelInstanceMatch | undefined> {
  return (await channelLaunchRepository({ ...runtimePlacement(env), commandId: input.commandId, channelId: input.channelId })).repository.findReusableInstance(input);
}

export async function dispatchRegistrationInput(input: RegistrationInputRequest & { env: Env }): Promise<RegistrationInputLaunch> {
  const { env, ...request } = input;
  const evaluatorFor = jevEvaluator(env, { feature: "input_launch", actorUserId: request.actorUserId, channelId: request.channelId, sourceMessageId: request.commandId, invocationId: request.commandId });
  if (!evaluatorFor) throw new RegistrationAccessError("registration_selection_unconfigured", 503);
  const result = await executeRegistrationInputDispatch({ ...runtimePlacement(env), env, evaluatorFor, ...request }) as RegistrationInputLaunch & { shardId?: string };
  await dispatchPreparedAgentLaunches({ env, channelId: request.channelId, launchIds: [result.launchId], ...(typeof result.shardId === "string" ? { shardId: result.shardId } : {}) });
  return {
    runId: result.runId,
    instanceId: result.instanceId,
    launchId: result.launchId,
    agentName: result.agentName,
    hostId: result.hostId,
    ...(result.harness ? { harness: result.harness } : {}),
    ...(result.machineName ? { machineName: result.machineName } : {}),
    reused: result.reused,
  };
}

async function tryFallbackDispatch(dispatch: typeof dispatchRegistrationInput, request: RegistrationInputRequest & { env: Env }): Promise<RegistrationInputLaunch | undefined> {
  try { return await dispatch(request); } catch (e) {
    if (e instanceof RegistrationAccessError) return undefined;
    throw e;
  }
}

export async function dispatchStartupFallback(env: Env, input: { channelId: string; runId: string }, dispatch: typeof dispatchRegistrationInput = dispatchRegistrationInput): Promise<{ agentName: string } | undefined> {
  const { database, directory } = runtimePlacement(env), commandId = `startup-fallback:${input.runId}`.slice(0, 200);
  const { placement, repository } = await channelLaunchRepository({ database, directory, commandId, channelId: input.channelId });
  const origin = await repository.startupFallbackOrigin({
    commandId, channelId: input.channelId, runId: input.runId,
    readBody: async (actorUserId, sourceSequence) => {
      const page = await new PostgresMessageRepository(database).history({ requestId: commandId, spaceId: placement.spaceId, principal: { kind: "user", id: actorUserId }, channelId: input.channelId, beforeSequence: sourceSequence + 1, limit: 1 });
      const msg = page.messages.map(postgresProductMessage).find((i) => i.sequence === sourceSequence);
      return typeof msg?.body === "string" ? msg.body : undefined;
    },
  });
  if (origin) {
    const launched = await tryFallbackDispatch(dispatch, {
      env, commandId, actorUserId: origin.actorUserId, channelId: input.channelId, body: origin.body, tags: origin.tags,
      excludeRegistrations: [origin.failed], initialMessageId: origin.sourceMessageId, presentationMessageId: origin.sourceMessageId, runMetadata: { sourceMention: origin.sourceMention },
    });
    return launched ? { agentName: launched.agentName } : undefined;
  }
  const handoff = await repository.handoffFallbackOrigin({ commandId, channelId: input.channelId, runId: input.runId });
  if (!handoff) return undefined;
  const launched = await tryFallbackDispatch(dispatch, {
    env, commandId, actorUserId: handoff.actorUserId, channelId: input.channelId, body: handoff.body, tags: handoff.tags,
    excludeRegistrations: handoff.failed, excludeSourceInstanceId: handoff.sourceInstanceId,
    ...(handoff.handoffContext ? { handoffContext: handoff.handoffContext } : {}), ...(handoff.handoffPackage ? { handoffPackage: handoff.handoffPackage } : {}),
    ...(handoff.presentationMessageId ? { presentationMessageId: handoff.presentationMessageId } : {}),
    runMetadata: {
      handoffSourceInstanceId: handoff.sourceInstanceId,
      handoffFallbackFailed: handoff.failed,
      ...(handoff.usageLimitFailureMessageId ? { usageLimitFailureMessageId: handoff.usageLimitFailureMessageId } : {}),
      ...(handoff.sourceMention ? { sourceMention: handoff.sourceMention } : {}),
    },
  });
  if (launched && handoff.usageLimitFailureMessageId) {
    await updateAgentProblem(env, { channelId: input.channelId, messageId: handoff.usageLimitFailureMessageId }, {
      handoff: {
        status: "handed_off",
        mode: "auto",
        ...(handoff.sourceMention ? { source: handoff.sourceMention } : {}),
        successorName: launched.agentName,
        ...(launched.harness ? { successorHarness: launched.harness } : {}),
        ...(launched.instanceId ? { successorInstanceId: launched.instanceId } : {}),
        ...(launched.machineName ? { successorMachine: launched.machineName } : {}),
        at: new Date().toISOString(),
      },
    }).catch(() => undefined);
  }
  return launched ? { agentName: launched.agentName } : undefined;
}

async function placedRebornRepository(input: { env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; commandId: string; channelId: string }, operation: "reborn" | "handoff") {
  const placement = await resolvePlacedChannelSpace({ ...input, operationPrefix: `registration.${operation}` });
  return new PostgresRegistrationRebornRepository(input.database, input.directory, placementFields(placement));
}

export async function executeRegistrationRebornPrepare(input: { declarationRequestId?: string; env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; commandId: string; actorUserId: string; channelId: string; sourceMessageId: string; sourceInstanceId: string; sourceMention?: string; prompt: string; quotaRetry?: import("@xmatrix/protocol").AgentQuotaRetryAdmission; preferredRuntimeModel?: string }) {
  return (await placedRebornRepository(input, "reborn")).prepare(input);
}

export async function executeRestingInstanceWake(input: { env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; commandId: string; channelId: string; sourceMessageId: string; targetInstanceId?: string; prompt?: string; sourceEntityVersion?: number; excludeInstanceIds?: readonly string[] }) {
  return (await placedRebornRepository(input, "reborn")).wakeResting(input);
}

export async function executeRegistrationUsageLimitHold(input: { env?: AppConnectorEnv; database: AuthorityDatabase; directory: AuthorityDatabase; commandId: string; actorUserId: string; channelId: string; sourceInstanceId: string; resetsAt?: string; quotaScope?: string; quotaScopeReason?: string; usage?: unknown; billingRefusal?: boolean; scopedBillingRefusal?: boolean }) {
  return (await placedRebornRepository(input, "handoff")).holdUsageLimit(input);
}

interface MessageLaunch { env: Env; channelId: string; messageId: string; body: string; actorUserId: string; commandId: string; forceMention?: string; allowedSummonTexts?: readonly string[]; onlySelectionIndex?: number; excludeReuseInstanceIds?: ReadonlySet<string>; }
export interface ResolvedBirthplaceLaunchConditions { readonly selectionIndex: number; readonly agent: string; readonly machine?: string; readonly model?: string; readonly effort?: string; readonly repo?: string; readonly pwd?: string; }
export interface PreparedMessageLaunch { readonly launchId: string; readonly resolvedConditions?: ResolvedBirthplaceLaunchConditions; }
interface MessageLaunchResult { selectionCount?: number; shardId?: string; prepared?: PreparedMessageLaunch[]; reused?: ReusableMessageSelection[]; rejected?: MessageLaunchRejection[]; }
export interface MessageLaunchRejection { code: string; sourceMention?: string; tooOld?: HarnessTooOld; offline?: OfflineMachine[]; machineAgents?: MachineAgents; quotaExhausted?: QuotaExhausted; quotaRetryId?: string; selectionIndex?: number; }
const MAX_STALE_SOURCE_LAUNCH_RETRIES = 2;
export const isStaleSourceLaunchCode = (code: string): boolean => code === "invocation_selection_stale" || code === "registration_source_changed";
const isStaleSourceCode = isStaleSourceLaunchCode;

type MessageLaunchDependencies = {
  launch?: (input: MessageLaunch) => Promise<MessageLaunchResult>; refreshQuota?: (input: { env: Env; channelId: string; actorUserId: string }) => Promise<unknown>;
  dispatchPrepared?: typeof dispatchPreparedAgentLaunches; readReuseEnvelope?: typeof readCommittedMessageForReuse;
  deliverLiveReuse?: typeof deliverTargetedAgentWorkMessage; wakeRestingReuse?: typeof wakeRestingInstances; recordReuseResult?: typeof recordCommandResult;
  readLatestMessage?: (env: Env, input: { channelId: string; messageId: string; actorUserId: string }) => Promise<{ body: string; entityVersion: number } | null>;
};

export async function readLatestCommittedMessage(
  env: Env, input: { channelId: string; messageId: string; actorUserId: string },
): Promise<{ body: string; entityVersion: number } | null> {
  try {
    const block = await postgresReadChannelBlockText(env, {
      channelId: input.channelId, blockId: input.messageId, principal: { kind: "user", id: input.actorUserId },
    });
    return { body: block.body, entityVersion: block.entityVersion };
  } catch (error) {
    if (error instanceof ControlError && error.status < 500) return null;
    throw error;
  }
}

function launchFromMessage(input: MessageLaunch): Promise<MessageLaunchResult> {
  const { env, messageId, ...launch } = input;
  return executeRegistrationLaunchDispatch({
    ...runtimePlacement(env), ...launch, sourceMessageId: messageId,
    evaluatorFor: jevEvaluator(env, { feature: "launch_choice", actorUserId: input.actorUserId, channelId: input.channelId, sourceMessageId: messageId, invocationId: input.commandId }),
  });
}

async function readCommittedMessageForReuse(env: Env, input: { channelId: string; messageId: string; actorUserId: string; commandId: string }): Promise<{ sequence: number; from: Record<string, unknown>; sentAt: string } | undefined> {
  const { database, directory } = runtimePlacement(env), rid = `${input.commandId}:reuse-read`.slice(0, 200);
  const { placement } = await channelLaunchRepository({ database, directory, commandId: rid, channelId: input.channelId });
  const page = await new PostgresMessageRepository(database).history({ requestId: rid, spaceId: placement.spaceId, principal: { kind: "user", id: input.actorUserId }, channelId: input.channelId, limit: 25 });
  const sMsgs = shieldJson(page.messages.map(postgresProductMessage));
  const raw = mbt.extractReuseEnvelopeJson(sMsgs.json, input.messageId, new Date().toISOString());
  return raw === undefined ? undefined : decodeMbt(raw, sMsgs.shielded);
}

async function dispatchFromMessage(input: MessageLaunch, dependencies: MessageLaunchDependencies) {
  const runLaunch = dependencies.launch ?? launchFromMessage, dispatchPrepared = dependencies.dispatchPrepared ?? dispatchPreparedAgentLaunches;
  const readEnvelope = dependencies.readReuseEnvelope ?? readCommittedMessageForReuse, deliverLive = dependencies.deliverLiveReuse ?? deliverTargetedAgentWorkMessage;
  const wakeResting = dependencies.wakeRestingReuse ?? wakeRestingInstances, recordReuse = dependencies.recordReuseResult ?? recordCommandResult;

  const result = await runLaunch(input);
  const prepared = Array.isArray(result.prepared) ? result.prepared.filter((i) => typeof i.launchId === "string") : [];
  const reused = Array.isArray(result.reused) ? result.reused : [], rejected = Array.isArray(result.rejected) ? [...result.rejected] : [];
  if (prepared.length) await dispatchPrepared({ env: input.env, channelId: input.channelId, launchIds: prepared.map((i) => i.launchId), ...(typeof result.shardId === "string" ? { shardId: result.shardId } : {}) });

  const confirmedReused: Array<ReusableMessageSelection & { mode: "live" | "resting" }> = [];
  if (reused.length) {
    let envelope: { sequence: number; from: Record<string, unknown>; sentAt: string } | undefined, envelopeLoaded = false;
    const ensureEnvelope = async () => {
      if (!envelopeLoaded) { envelopeLoaded = true; envelope = await readEnvelope(input.env, { channelId: input.channelId, messageId: input.messageId, actorUserId: input.actorUserId, commandId: input.commandId }).catch(() => undefined); }
      return envelope;
    };
    const runReuseDelivery = withTargetedDeliveryFallback<ReusableMessageSelection>({
      allowFreshFallback: false,
      deliverLive: async (entry) => {
        if (entry.mode !== "live") return { status: "socket_absent", receiptVerified: true };
        const committed = await ensureEnvelope();
        if (!committed) return { status: "socket_absent", receiptVerified: true };
        return targetedLiveAttemptFromDelivery(entry.instanceId, await deliverLive(input.env, {
          channelId: input.channelId, messageId: input.messageId, sequence: committed.sequence, body: input.body,
          from: committed.from, sentAt: committed.sentAt, instanceId: entry.instanceId, ownerUserId: entry.ownerUserId,
        }));
      },
      wakeResting: async (entry) => (await wakeResting(input.env, {
        commandId: `reuse-wake:${input.messageId}:${entry.selectionIndex}:${entry.instanceId}`.slice(0, 200),
        channelId: input.channelId, sourceMessageId: input.messageId, targetInstanceId: entry.instanceId, prompt: input.body, actorUserId: input.actorUserId,
      })).woken.map((i) => i.instanceId),
    });
    const deliverOrWake = async (entry: ReusableMessageSelection): Promise<"live" | "resting" | undefined> => {
      const o = await runReuseDelivery(entry);
      return o.status === "delivered_live" ? "live" : o.status === "woken_resting" ? "resting" : undefined;
    };

    const failedSelections: ReusableMessageSelection[] = [], attemptedIds = new Set<string>(input.excludeReuseInstanceIds);
    for (const entry of reused) {
      attemptedIds.add(entry.instanceId);
      const mode = await deliverOrWake(entry);
      if (mode) confirmedReused.push({ ...entry, mode }); else failedSelections.push(entry);
    }
    if (failedSelections.length > 0 && input.excludeReuseInstanceIds === undefined) {
      for (const failed of failedSelections) {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const sFb = shieldJson(await runLaunch({ ...input, onlySelectionIndex: failed.selectionIndex, excludeReuseInstanceIds: new Set(attemptedIds) }));
          const step = decodeMbt<{ action: "prepared" | "try_reuse" | "rejected" | "stop"; prepared?: PreparedMessageLaunch[]; shardId?: string; entry?: ReusableMessageSelection; rejected?: MessageLaunchRejection[] }>(
            mbt.planReuseFallbackStepJson(sFb.json, JSON.stringify([...attemptedIds])), sFb.shielded,
          );
          if (step.action === "prepared" && step.prepared?.length) {
            prepared.push(...step.prepared);
            await dispatchPrepared({ env: input.env, channelId: input.channelId, launchIds: step.prepared.map((i) => i.launchId), ...(step.shardId ? { shardId: step.shardId } : {}) });
            break;
          }
          if (step.action === "try_reuse" && step.entry) {
            attemptedIds.add(step.entry.instanceId);
            const mode = await deliverOrWake(step.entry);
            if (mode) { confirmedReused.push({ ...step.entry, mode }); break; }
            continue;
          }
          if (step.action === "rejected" && step.rejected?.length) rejected.push(...step.rejected);
          break;
        }
      }
    }
    if (confirmedReused.length) {
      const sConf = shieldJson(confirmedReused);
      const entry = decodeMbt<{ reusedInstances: Array<{ sourceMention: string; instanceId: string; agentName: string; harness?: string; channelInstanceId: string; mode: "live" | "resting" }> }>(
        mbt.buildReuseResultEntryJson(sConf.json), sConf.shielded,
      );
      await recordReuse(input.env, { channelId: input.channelId, messageId: input.messageId, key: "reuse", entry })
        .catch((e: unknown) => console.warn("Reused instance result was not recorded", { channelId: input.channelId, messageId: input.messageId, error: e instanceof Error ? e.message : String(e) }));
    }
  }
  return { prepared, reused: confirmedReused, selectionCount: Number(result.selectionCount) || 0, rejected };
}

export async function boundedMessageCommandId(prefix: string, messageId: string): Promise<string> {
  return !mbt.needsHashedMessageCommandId(shieldText(prefix).text, shieldText(messageId).text)
    ? `${prefix}:${messageId}` : `${prefix}:sha256:${await digestCanonicalCloneCborV1(messageId)}`;
}

export async function dispatchRegistrationLaunchesAfterMessage(
  input: { env: Env; channelId: string; messageId: string; body: string; actorUserId: string; sourceRevision?: number; allowedSummonTexts?: readonly string[]; scheduleBackground?: (task: Promise<unknown>) => void },
  dependencies: MessageLaunchDependencies = {},
): Promise<{ selectionCount: number; prepared: PreparedMessageLaunch[]; rejected?: MessageLaunchRejection[] }> {
  const readLatest = dependencies.readLatestMessage ?? (dependencies.launch ? undefined : readLatestCommittedMessage);
  const { sourceRevision: initialRevision, ...baseInput } = input;
  let currentBody = input.body;
  let currentRevision = initialRevision;
  let currentAllowed = input.allowedSummonTexts;
  let selectionCount = 0;
  const prepared: PreparedMessageLaunch[] = [];
  const rejected: MessageLaunchRejection[] = [];

  for (let attempt = 0; ; attempt += 1) {
    const commandKey = mbt.buildLaunchCommandKey(input.messageId, currentRevision !== undefined, currentRevision ?? 0);
    const commandId = await boundedMessageCommandId("registration-launch", commandKey);
    let staleSummons: string[] | undefined;
    let staleError: unknown;
    try {
      const result = await dispatchFromMessage({
        ...baseInput,
        body: currentBody,
        ...(currentAllowed !== undefined ? { allowedSummonTexts: currentAllowed } : {}),
        commandId,
      }, dependencies);
      selectionCount = Math.max(selectionCount, result.selectionCount);
      prepared.push(...result.prepared);
      const staleItems: MessageLaunchRejection[] = [];
      for (const item of result.rejected) {
        if (isStaleSourceCode(item.code)) staleItems.push(item);
        else rejected.push(item);
      }
      if (!staleItems.length) break;
      staleSummons = staleItems.map((item) => item.sourceMention).filter((text): text is string => typeof text === "string" && text.length > 0);
      if (!staleSummons.length) break;
    } catch (error) {
      if (!(error instanceof ControlError && isStaleSourceCode(error.code))) throw error;
      staleError = error;
      staleSummons = currentAllowed !== undefined ? [...currentAllowed] : extractSummonPhrases(currentBody);
    }

    if (!readLatest || attempt >= MAX_STALE_SOURCE_LAUNCH_RETRIES || !staleSummons.length) {
      if (staleError !== undefined) throw staleError;
      break;
    }
    const latest = await readLatest(input.env, { channelId: input.channelId, messageId: input.messageId, actorUserId: input.actorUserId }).catch(() => null);
    const advanced = latest !== null && (latest.body !== currentBody || latest.entityVersion > (currentRevision ?? 1));
    if (!advanced) {
      if (staleError !== undefined) throw staleError;
      break;
    }
    const surviving = survivingSummonTexts(staleSummons, extractSummonPhrases(latest.body));
    if (!surviving.length) break;
    currentBody = latest.body;
    currentRevision = latest.entityVersion;
    currentAllowed = surviving;
  }

  if (selectionCount > 0) {
    scheduleAgentRoutingQuotaRefresh(() => (dependencies.refreshQuota ?? (({ env, ...ch }) => refreshChannelRoutingQuota(env, ch)))({ env: input.env, channelId: input.channelId, actorUserId: input.actorUserId }), input.scheduleBackground);
  }
  return { selectionCount, prepared, rejected };
}

export async function dispatchRegistrationLaunchForSummon(
  input: {
    env: Env;
    channelId: string;
    messageId: string;
    body: string;
    actorUserId: string;
    summonId: string;
    selectionIndex: number;
    sourceRevision: number;
    scheduleBackground?: (task: Promise<unknown>) => void;
  },
  dependencies: MessageLaunchDependencies = {},
): Promise<{
  selectionCount: number;
  prepared: PreparedMessageLaunch[];
  reused: Array<ReusableMessageSelection & { mode: "live" | "resting" }>;
  rejected: MessageLaunchRejection[];
}> {
  const commandId = await boundedMessageCommandId("registration-launch-summon", `${input.summonId}:v${input.sourceRevision}`);
  const result = await dispatchFromMessage({
    env: input.env,
    channelId: input.channelId,
    messageId: input.messageId,
    body: input.body,
    actorUserId: input.actorUserId,
    onlySelectionIndex: input.selectionIndex,
    commandId,
  }, dependencies);
  if (result.selectionCount > 0) {
    scheduleAgentRoutingQuotaRefresh(
      () => (dependencies.refreshQuota ?? (({ env, ...ch }) => refreshChannelRoutingQuota(env, ch)))({
        env: input.env, channelId: input.channelId, actorUserId: input.actorUserId,
      }),
      input.scheduleBackground,
    );
  }
  return result;
}

export async function dispatchRegistrationLaunchAnyway(
  input: { env: Env; channelId: string; messageId: string; body: string; actorUserId: string; sourceMention: string },
  dependencies: MessageLaunchDependencies = {},
): Promise<{ prepared: Array<{ launchId: string }>; rejected: MessageLaunchRejection[] }> {
  const result = await dispatchFromMessage({
    ...input, forceMention: input.sourceMention,
    commandId: `registration-launch-anyway:${input.messageId}:${await digestCanonicalCloneCborV1(input.sourceMention)}`.slice(0, 200),
  }, dependencies);
  return { prepared: result.prepared, rejected: result.rejected };
}
