import {
  MessageAuthorityError,
  PostgresNornProgramRepository,
  XMATRIX_SYSTEM_AUTHOR_ID,
  recordEditMutationNotifyFallback,
  setEditMutationNotify,
  type MessageLiveRouting,
  type ResolvedMessageWorkTarget,
} from "@xmatrix/db";
import {
  addressesInstance,
  CHANNEL_ACTIVITY_MESSAGE_KIND,
  CHANNEL_ACTIVITY_PROVENANCE,
  CHANNEL_QUIET_MESSAGE_KIND,
  computeEditCursorSpan,
  diffBirthplaceSummonDelta,
  hasBirthplaceDeclarationCandidates,
  isChannelResidentInstance,
  messagePublicationEvidence,
  parseConnectorInvocation,
  parseMessageInteraction,
  SYSTEM_ANNOTATION_AUTHOR,
  type BirthplaceLiveInstance,
  type BlockEvaluationTraceRecord,
  type CommandResultInterrupt,
  type ObservabilityEvent,
} from "@xmatrix/protocol";
import {
  dispatchRegistrationLaunchesAfterMessage,
  wakeRestingInstances,
  type MessageLaunchRejection,
} from "./registration-launch-dispatch";
import { wakeRestingAgentsForBlockChange } from "./unified-block-wake";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import { evaluateEditWakeGate } from "./edit-wake-gate";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import {
  addedSummonTexts,
  effectiveEditMentionScope,
  stripCallerWorkTargetMetadata,
  WORK_TARGET_INSTANCE_KEY,
  workTargetMetadataValue,
} from "./runtime-transport/channel-message-frame";
export { addedSummonTexts } from "./runtime-transport/channel-message-frame";
import { armAppResultRetention } from "./connectors/result-retention";
import { recordCommandResult } from "./command-result";
import type { AuthorityPrincipal } from "./product-message-command";
import type { Env } from "./types";
import { mayBlockPlacementsBeEnabled } from "./block-placements-flag";
import { isSubstantiveChannelEdit } from "./channel-about-policy";
import { scheduleChannelAbout } from "./channel-about-schedule";
import { fanoutBlockUpdatedToNonHomeContainers } from "./block-placement-fanout";
import { blockSessionWriteRoute } from "@xmatrix/core-mbt";
import {
  closeLiveChannelBlockSession,
  submitLiveChannelBlockExternalEdit,
  syncLiveChannelBlockEdit,
  syncLiveChannelBlockMeta,
} from "./channel-block-session-sync";
import { postBillingNotice } from "./billing-notice";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { channelCatalogAttention } from "./spaces";
import { runtimeRepository } from "./runtime";
import {
  deliverToAudience,
  RUNTIME_CHANNEL_MESSAGE_URL,
  RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL,
  runtimeJsonRequest,
  type RuntimeAudience,
  type RuntimeLiveDeliverySelf,
} from "./runtime-transport/runtime-principal-delivery";
import {
  channelAttentionUpdatedEvent,
  channelMemberReadEvent,
} from "./product-channel-read-fanout";
import { sealMessageAttachments } from "./postgres-content-authority";
import { shareLinkOrigins } from "./deployment-origins";
import { messagePushNotifications, pageTitles, pushConfig, pushDevices, pushToPeople } from "./push/notify";
import {
  postgresApplyDocumentPatchBatch,
  postgresBlockHistory,
  postgresBlockUndo,
  type PostgresDocumentPatchPlannedOperation,
  postgresMessageAcknowledge,
  postgresMessageAnnotations,
  postgresMessageAppend,
  postgresMessageErrorResponse,
  postgresMessageEditedSince,
  postgresMessageHistory,
  postgresMessageOutline,
  postgresMessageLiveAgentPresence,
  postgresMessageLiveAudience,
  postgresMessageLiveDeliveryRouting,
  postgresMessageLiveRecipientUserIds,
  postgresMessageMove,
  postgresMessageMoves,
  postgresMessageMutation,
  postgresMessageRepairSenderSnapshots,
  postgresListChannelEvaluationTraces,
  postgresSettleChannelEvaluationTracesForInstance,
  postgresUpsertChannelEvaluationTrace,
  type ChannelEvaluationTraceUpsertInput,
  postgresMessageRoute,
  postgresMessageUpdateAppFact,
  postgresMessageUpdateSystemNotice,
  postgresMessageUpdateWorkActivity,
  postgresQuestionnaireState,
  postgresSettleQuestionnaire,
  withPostgresMessageRequestScope,
} from "./postgres-message-authority";


/** A message call's answer, or the Response its failure maps to. */
export type ChannelMessageResult = { ok: true; payload: Record<string, unknown> } | { ok: false; response: Response };

/** Run a message call, answering its failure the way message routes always have. */
export async function channelMessageResult(
  work: () => Promise<Record<string, unknown>>,
): Promise<ChannelMessageResult> {
  try {
    return { ok: true, payload: await work() };
  } catch (error) {
    return { ok: false, response: postgresMessageErrorResponse(error) };
  }
}

/** Answer a message call as JSON, or as the Response its failure maps to. */
export async function channelMessageResponse(
  work: () => Promise<Record<string, unknown>>,
  status = 200,
): Promise<Response> {
  const result = await channelMessageResult(work);
  return result.ok
    ? Response.json(result.payload, { status, headers: { "cache-control": "private, no-store" } })
    : result.response;
}

export async function repairAgentSenderSnapshots(
  env: Env,
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  return withPostgresMessageRequestScope(env, (scope) => postgresMessageRepairSenderSnapshots(env, input, scope));
}

export type ChannelMessageCommand =
  | "edit-message"
  | "recall-message"
  | "delete-message"
  | "message-reaction"
  | "message-annotation"
  | "document-comment-annotation"
  | "message-attachment"
  | "message-rich-reply-app-metadata";

function contentAuthorityFromReceipt(
  receipt: Record<string, unknown>,
): { protocolVersion: 1; contentRevision: number } | undefined {
  const revision = receipt.contentRevision;
  return typeof revision === "number" && Number.isSafeInteger(revision) && revision >= 0
    ? { protocolVersion: 1, contentRevision: revision }
    : undefined;
}

async function broadcastMessageUpdateFrames(
  env: Env,
  channelId: string,
  messages: Record<string, unknown>[],
  label: string,
  scope: Parameters<typeof postgresMessageLiveAudience>[2],
  wakeSubscriberInstanceIds?: readonly string[],
  options?: {
    wakeAllLiveAgents?: boolean;
    attentionTargetInstanceIds?: readonly string[];
    fallbackWakeOnZeroWork?: boolean;
    contentAuthority?: { protocolVersion: 1; contentRevision: number };
    precomputedRouting?: LiveRouting;
  },
): Promise<string[]> {
  if (messages.length === 0) return [];
  try {
    const finalRouting: LiveRouting = options?.precomputedRouting ?? await (async () => {
      const audience = await postgresMessageLiveAudience(env, channelId, scope);
      return {
        recipientUserIds: audience.recipientUserIds,
        recipientNotifications: [],
        instanceOwnerUserIds: audience.instanceOwnerUserIds,
      };
    })();
    const woken = new Set<string>();
    const wakeAll = options?.wakeAllLiveAgents === true;
    const contentAuthority = options?.contentAuthority;
    const attentionTargets = options?.attentionTargetInstanceIds;
    for (let idx = 0; idx < messages.length; idx += 1) {
      const raw = messages[idx]!;
      const { attachments: _attachments, reactions: _reactions, annotations: _annotations, thread: _thread,
        ...message } = raw;
      const delivery = await deliverChannelMessage(env, {
        ...message,
        deliveryKind: "update",
        ...(idx === messages.length - 1 && contentAuthority ? { contentAuthority } : {}),
        ...(wakeAll ? { wakeAllLiveAgents: true } : {}),
        ...(!wakeAll && wakeSubscriberInstanceIds && wakeSubscriberInstanceIds.length > 0
          ? { wakeSubscriberInstanceIds }
          : {}),
        ...(attentionTargets !== undefined ? { attentionTargetInstanceIds: attentionTargets } : {}),
      }, finalRouting, undefined, {
        fallbackWakeOnZeroWork: options?.fallbackWakeOnZeroWork === true,
        scope,
      });
      for (const id of delivery.wokenInstanceIds) woken.add(id);
    }
    return [...woken];
  } catch (error) {
    console.warn(`${label} live update failed`, {
      channelId,
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

type IdlestInstanceSortable = {
  id: string;
  status: string;
  channelInstanceId?: string;
  lastSeenAt?: string;
  connectedAt?: string;
};

export type EditNotifyInstanceCandidate = IdlestInstanceSortable & {
  agentName: string;
  channelInstanceId: string;
  label: string;
  rest?: string;
  offlineReason?: string;
  registrationPresentation?: { displayName?: string };
};

function editNotifyTimestampMs(value?: string): number {
  if (typeof value !== "string" || !value) return Number.POSITIVE_INFINITY;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
}

function editNotifyTimestampMsDesc(value?: string): number {
  if (typeof value !== "string" || !value) return Number.NEGATIVE_INFINITY;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
}

function compareEditNotifyInstanceId(a: string, b: string): number {
  const numA = Number(a);
  const numB = Number(b);
  if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) return numA - numB;
  return a.localeCompare(b);
}

/**
 * Picks the single idlest live Instance:
 * 1. Idle (`idle` / `online`) strictly before `busy`;
 * 2. Longest idle first (earliest `lastSeenAt`, then earliest `connectedAt`);
 * 3. Deterministic tie-break by `channelInstanceId`, then `id`.
 */
function selectIdlestLiveInstance<T extends IdlestInstanceSortable>(live: readonly T[]): T | null {
  if (live.length === 0) return null;
  const sorted = [...live].sort((a, b) => {
    const tierA = a.status === "idle" || a.status === "online" ? 0 : 1;
    const tierB = b.status === "idle" || b.status === "online" ? 0 : 1;
    if (tierA !== tierB) return tierA - tierB;
    const seenDiff = editNotifyTimestampMs(a.lastSeenAt) - editNotifyTimestampMs(b.lastSeenAt);
    if (seenDiff !== 0) return seenDiff;
    const connectedDiff = editNotifyTimestampMs(a.connectedAt) - editNotifyTimestampMs(b.connectedAt);
    if (connectedDiff !== 0) return connectedDiff;
    const ordinalDiff = compareEditNotifyInstanceId(a.channelInstanceId ?? "", b.channelInstanceId ?? "");
    if (ordinalDiff !== 0) return ordinalDiff;
    return a.id.localeCompare(b.id);
  });
  return sorted[0] ?? null;
}

function instanceMatchesEditScope(
  scopeBody: string,
  record: EditNotifyInstanceCandidate,
): boolean {
  return addressesInstance(scopeBody, {
    names: [record.agentName, record.registrationPresentation?.displayName],
    ordinal: record.channelInstanceId,
  });
}

function editWakesAllLiveAgents(
  edited: Record<string, unknown>,
  options?: { hasNewInstanceSummon?: boolean; previousBody?: string },
): boolean {
  const scope = effectiveEditMentionScope(edited, options?.previousBody);
  if (scope.hasBroadcast) return true;
  if (scope.hasExact) return false;
  return !options?.hasNewInstanceSummon;
}

/**
 * Selects which live Agent Instances (if any) should wake on a Human's explicit
 * pause-to-commit edit (`notifyAgents: true`):
 * 1. Operational `@all` broadcast wakes every live Instance;
 * 2. Any live Instance explicitly addressed via operational `@mention` in the edited body
 *    (if an offline or unknown `@name:N` is explicitly addressed instead, return `[]` rather than waking another peer);
 * 3. If the edit newly summons a new Instance (`@harness` / `@auto` / launch condition),
 *    return `[]` so the edit launches that new Instance instead of waking unrelated peers;
 * 4. Otherwise (any unmentioned Human edit on any editable block), wake every live Instance in the Channel.
 */
export function selectEditNotifyInstanceIds(
  edited: Record<string, unknown>,
  instanceRecords: readonly EditNotifyInstanceCandidate[],
  options?: { hasNewInstanceSummon?: boolean; previousBody?: string; excludeInstanceId?: string },
): string[] {
  const excluded = options?.excludeInstanceId?.trim() || undefined;
  const live = instanceRecords.filter(
    (record) =>
      record.id !== excluded &&
      record.status !== "offline" &&
      !(typeof record.offlineReason === "string" && record.offlineReason.trim()),
  );
  if (live.length === 0) return [];
  const scope = effectiveEditMentionScope(edited, options?.previousBody);
  if (scope.hasBroadcast) return Array.from(new Set(live.map((record) => record.id)));
  const mentioned = live.filter((record) => instanceMatchesEditScope(scope.body, record)).map((record) => record.id);
  if (mentioned.length > 0) return Array.from(new Set(mentioned));
  if (scope.hasExact || instanceRecords.some((record) => !live.includes(record) && instanceMatchesEditScope(scope.body, record))) {
    return [];
  }
  if (options?.hasNewInstanceSummon) {
    return [];
  }
  return Array.from(new Set(live.map((record) => record.id)));
}

export type EditRestingWakePlan =
  | { mode: "none" }
  | { mode: "all" }
  | { mode: "targets"; instanceIds: string[]; wakeAllTargets: boolean };

export interface CommittedEditPostCommit {
  channelId: string;
  messageId: string;
  entityVersion: number;
  previousBody: string;
  body: string;
  actorUserId: string;
  editedAt: string;
  launchRejections: MessageLaunchRejection[];
  wokenInstanceCount: number;
}

const committedEditPostCommits = new WeakMap<object, CommittedEditPostCommit>();

export function committedEditPostCommit(receipt: Record<string, unknown>): CommittedEditPostCommit | undefined {
  return committedEditPostCommits.get(receipt);
}

const committedEditCursorSpans = new WeakMap<object, { readonly charOffset: number; readonly charEnd: number }>();

export function committedEditCursorSpan(
  receipt: Record<string, unknown>,
): { readonly charOffset: number; readonly charEnd: number } | undefined {
  return committedEditCursorSpans.get(receipt);
}

/**
 * Decides which resting (sleeping/interrupted) Agent Instances should wake on a
 * Human's explicit pause-to-commit edit (`notifyAgents: true`), mirroring the
 * `send-message` resting-wake rules:
 * 1. Operational `@all` broadcast wakes all resting Instances;
 * 2. Explicit `@name:N` addressing resting Instance(s) wakes those exact targets;
 * 3. Explicit `@name:N` addressing a live or unknown Instance wakes no resting peer;
 * 4. Newly introduced `@harness`/`@auto` summons launch instead of waking resting peers;
 * 5. When any live Instance is already in the Channel, unmentioned edits wake live peers only;
 * 6. Otherwise (no live Instances in the Channel), return resting candidates ordered newest-first
 *    so at most one available resting Instance wakes (falling through only on quota exhaustion).
 */
/**
 * Shared resting-instance wake planner for both Channel edits and Page/Memory edits.
 */
export function selectRestingWakePlanFromScope(
  instanceRecords: readonly EditNotifyInstanceCandidate[],
  scope: {
    readonly hasBroadcast: boolean;
    readonly hasExact: boolean;
    readonly hasNewInstanceSummon: boolean;
    readonly matchesRecord: (record: EditNotifyInstanceCandidate) => boolean;
  },
): EditRestingWakePlan {
  const live = instanceRecords.filter(
    (record) => record.status !== "offline" && !(typeof record.offlineReason === "string" && record.offlineReason.trim()),
  );
  const resting = instanceRecords.filter(
    (record) => record.status === "offline" && (record.rest === "sleeping" || record.rest === "interrupted"),
  );
  if (scope.hasBroadcast) {
    return resting.length > 0 || instanceRecords.length === 0 ? { mode: "all" } : { mode: "none" };
  }
  const mentionedResting = Array.from(
    new Set(resting.filter((record) => scope.matchesRecord(record)).map((record) => record.id)),
  );
  if (mentionedResting.length > 0) {
    return { mode: "targets", instanceIds: mentionedResting, wakeAllTargets: true };
  }
  if (scope.hasExact || live.some((record) => scope.matchesRecord(record))) {
    return { mode: "none" };
  }
  if (scope.hasNewInstanceSummon || live.length > 0 || resting.length === 0) {
    return { mode: "none" };
  }
  const orderedResting = [...resting].sort((a, b) => {
    const seenDiff = editNotifyTimestampMsDesc(b.lastSeenAt) - editNotifyTimestampMsDesc(a.lastSeenAt);
    if (seenDiff !== 0) return seenDiff;
    const ordinalDiff = compareEditNotifyInstanceId(b.channelInstanceId ?? "", a.channelInstanceId ?? "");
    if (ordinalDiff !== 0) return ordinalDiff;
    return a.id.localeCompare(b.id);
  });
  return {
    mode: "targets",
    instanceIds: Array.from(new Set(orderedResting.map((record) => record.id))),
    wakeAllTargets: false,
  };
}

export function selectEditRestingWakePlan(
  edited: Record<string, unknown>,
  instanceRecords: readonly EditNotifyInstanceCandidate[],
  options?: { hasNewInstanceSummon?: boolean; previousBody?: string },
): EditRestingWakePlan {
  const body = typeof edited.body === "string" ? edited.body : "";
  const interaction = parseMessageInteraction(body);
  if (
    interaction.refused ||
    interaction.stop ||
    interaction.interrupt ||
    interaction.blockRevision ||
    interaction.controls.length > 0 ||
    interaction.collaborators.wholeMessage ||
    interaction.reborn.length > 0 ||
    interaction.handoff.length > 0
  ) {
    return { mode: "none" };
  }
  const scope = effectiveEditMentionScope(edited, options?.previousBody);
  return selectRestingWakePlanFromScope(instanceRecords, {
    hasBroadcast: scope.hasBroadcast,
    hasExact: scope.hasExact,
    hasNewInstanceSummon: Boolean(options?.hasNewInstanceSummon),
    matchesRecord: (record) => instanceMatchesEditScope(scope.body, record),
  });
}

export async function wakeEditRestingInstances(
  env: Env,
  input: {
    channelId: string;
    messageId: string;
    entityVersion: number;
    body: string;
    actorUserId?: string;
    plan: EditRestingWakePlan;
  },
): Promise<string[]> {
  if (input.plan.mode === "none") return [];
  const wakeKey = `${input.messageId}:v${input.entityVersion}`;
  const woken: string[] = [];
  const runWake = async (targetInstanceId?: string) => {
    const res = await wakeRestingInstances(env, {
      commandId: (targetInstanceId ? `edit-resting-wake:${wakeKey}:${targetInstanceId}` : `edit-resting-wake:${wakeKey}`).slice(0, 200),
      channelId: input.channelId,
      sourceMessageId: input.messageId,
      ...(targetInstanceId ? { targetInstanceId } : {}),
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      prompt: input.body,
      wakeKey,
    }).catch((error: unknown) => {
      console.warn("Edit message resting wake failed", {
        channelId: input.channelId,
        messageId: input.messageId,
        ...(targetInstanceId ? { targetInstanceId } : {}),
        error: error instanceof Error ? error.message : String(error),
      });
      return undefined;
    });
    for (const entry of res?.woken ?? []) woken.push(entry.instanceId);
    return res;
  };
  if (input.plan.mode === "all") {
    await runWake();
    return woken;
  }
  for (const targetInstanceId of input.plan.instanceIds) {
    const res = await runWake(targetInstanceId);
    if (!input.plan.wakeAllTargets) {
      if ((res?.woken?.length ?? 0) > 0) break;
      const onlyQuotaExhausted = (res?.refused?.length ?? 0) > 0
        && res!.refused.every((item) => item.code === "registration_quota_exhausted");
      if (!onlyQuotaExhausted) break;
    }
  }
  return woken;
}

async function resolveEditPresence(
  env: Env,
  channelId: string,
  scope: Parameters<typeof postgresMessageLiveAgentPresence>[2],
) {
  return postgresMessageLiveAgentPresence(env, channelId, scope).catch(() => undefined);
}

async function maybeFanoutEditedChannelBlock(
  env: Env,
  fanoutSpaceId: unknown,
  message: Record<string, unknown>,
  tombstone?: "recalled" | "deleted",
  fallbackAt?: unknown,
): Promise<void> {
  if (!mayBlockPlacementsBeEnabled(env) || typeof fanoutSpaceId !== "string") return;
  if (typeof message.messageId !== "string" || typeof message.entityVersion !== "number") return;
  const updatedAt = typeof message.editedAt === "string"
    ? message.editedAt
    : typeof fallbackAt === "string"
      ? fallbackAt
      : new Date().toISOString();
  await fanoutBlockUpdatedToNonHomeContainers(env, {
    spaceId: fanoutSpaceId,
    blockId: message.messageId,
    entityVersion: message.entityVersion,
    ...(!tombstone && typeof message.body === "string" ? { body: message.body } : {}),
    ...(tombstone ? { tombstone } : {}),
    updatedAt,
  }).catch(() => { /* best-effort read-only view refresh */ });
}

export async function channelMessageCommand(
  env: Env,
  channelId: string,
  family: ChannelMessageCommand,
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const isTombstoneCommand = family === "delete-message" || family === "recall-message";
  if (
    family === "edit-message" &&
    typeof input.messageId === "string" &&
    typeof input.body === "string" &&
    blockSessionWriteRoute({
      hasLiveEditors: Boolean(env.RELAY_PAGE_SESSION),
      skipYjsSync: input.skipYjsSync === true,
      isTombstone: isTombstoneCommand,
      hasExpectedVersion: input.expectedEntityVersion !== undefined,
    }) === "route_through_do"
  ) {
    const actorSnapshot = input.actorSnapshot && typeof input.actorSnapshot === "object" && !Array.isArray(input.actorSnapshot)
      ? input.actorSnapshot as Record<string, unknown>
      : undefined;
    const principal = input.principal && typeof input.principal === "object" && !Array.isArray(input.principal)
      ? input.principal as { kind?: unknown; id?: unknown }
      : undefined;
    const authorLabel =
      (typeof actorSnapshot?.label === "string" && actorSnapshot.label.trim()) ||
      (typeof actorSnapshot?.agentName === "string" && actorSnapshot.agentName.trim()) ||
      "external";
    const authorId =
      principal?.kind === "user" && typeof principal.id === "string" && principal.id
        ? principal.id
        : undefined;
    const routed = await submitLiveChannelBlockExternalEdit(env, {
      channelId,
      blockId: input.messageId,
      authorLabel,
      ...(authorId ? { authorId } : {}),
      command: input,
    });
    if (routed.handled) {
      if ("error" in routed) {
        throw new MessageAuthorityError(
          routed.error.code,
          routed.error.status,
          routed.error.message,
          routed.error.retryable === true,
          typeof routed.error.detail === "string" ? routed.error.detail : undefined,
          routed.error.details,
        );
      }
      const nextBody = typeof routed.receipt.body === "string" ? routed.receipt.body : input.body;
      const routedPrevBody = typeof input.diffPreviousBody === "string"
        ? input.diffPreviousBody
        : typeof input.baseBody === "string"
          ? input.baseBody
          : undefined;
      committedEditCursorSpans.set(routed.receipt, computeEditCursorSpan(routedPrevBody, nextBody));
      return routed.receipt;
    }
  }
  return withPostgresMessageRequestScope(env, async (scope) => {
    const command = family === "message-attachment" && input.action !== "remove"
      ? { ...input, sealedAttachments: await sealAttachments(env, channelId, input) }
      : input;
    const result = await postgresMessageMutation(env, family, command, scope);
    const {
      tombstoneMessage,
      editedMessage,
      reanchoredCommentMessages,
      fanoutSpaceId,
      previousBody,
      liveRouting,
      editNotifyDeferredToJev,
      ...receipt
    } = result;
    if (family === "edit-message" && editedMessage && typeof editedMessage === "object" &&
        !Array.isArray(editedMessage)) {
      // Every edit reaches both the people reading the Channel and its live
      // Agent Instances as a non-interrupting block diff by default. When a
      // Human explicitly commits with `notifyAgents: true` (pause-to-handoff),
      // wake explicitly @mentioned live Instances, launch newly summoned
      // Instances (`@harness` / `@auto` / launch conditions), or wake the
      // edited Agent block's live author / idlest live Instance.
      const edited = editedMessage as Record<string, unknown>;
      const principal = input.principal && typeof input.principal === "object" && !Array.isArray(input.principal)
        ? input.principal as { kind?: unknown; id?: unknown }
        : undefined;
      const actorUserId = principal?.kind === "user" && typeof principal.id === "string" ? principal.id : undefined;
      const editedByRecord = edited.editedBy && typeof edited.editedBy === "object" && !Array.isArray(edited.editedBy)
        ? edited.editedBy as { kind?: unknown; instanceId?: unknown }
        : undefined;
      const editingAgentInstanceId =
        principal?.kind === "agent" && typeof editedByRecord?.instanceId === "string" && editedByRecord.instanceId.trim()
          ? editedByRecord.instanceId.trim()
          : undefined;
      const editedBody = typeof edited.body === "string" ? edited.body : "";
      const storedPrevBody = typeof previousBody === "string" ? previousBody : "";
      // Preserve the caller's last-notified body when a notify-only flush follows
      // an earlier silent save so the waking Agent still receives the true diff.
      const prevBody = storedPrevBody === editedBody && typeof input.diffPreviousBody === "string"
        ? input.diffPreviousBody
        : storedPrevBody;
      const editedBroadcastMessage =
        prevBody.length > 0 && prevBody !== editedBody
          ? { ...edited, previousBody: prevBody }
          : edited;
      const newSummons = input.notifyAgents === true && actorUserId
        ? addedSummonTexts(prevBody, editedBody)
        : [];
      const hasNewInstanceSummon = newSummons.length > 0 || Boolean(input.notifyAgents === true && actorUserId && input.invocationSelections !== undefined);
      const editMentionScope = input.notifyAgents === true
        ? effectiveEditMentionScope(edited, prevBody)
        : undefined;
      const hasExplicitEditAddress =
        hasNewInstanceSummon || Boolean(editMentionScope?.hasBroadcast || editMentionScope?.hasExact);
      const editWakeDecision = input.notifyAgents === true && actorUserId && prevBody.length > 0 && prevBody !== editedBody
        ? await evaluateEditWakeGate({
            env,
            ...(typeof fanoutSpaceId === "string" ? { spaceId: fanoutSpaceId } : {}),
            ownerUserId: actorUserId,
            previousBody: prevBody,
            editedBody,
            hasExplicitMentionOrSummon: hasExplicitEditAddress,
          })
        : { wake: input.notifyAgents === true, reason: "explicit_or_summon" as const };
      const effectiveNotifyAgents = input.notifyAgents === true && editWakeDecision.wake;
      if (
        editNotifyDeferredToJev === true &&
        effectiveNotifyAgents &&
        typeof fanoutSpaceId === "string" &&
        typeof edited.messageId === "string" &&
        typeof edited.entityVersion === "number"
      ) {
        // Persist `notifyAgents: true` BEFORE live broadcast so any Agent that
        // joins right after Jev approves wakes via catch-up (with live/catch-up
        // dedup guaranteeing at most one turn), while any Agent that joined
        // before Jev approved is already connected and receives the live broadcast.
        await promoteDeferredEditMutationNotify({
          env,
          spaceId: fanoutSpaceId,
          channelId,
          messageId: edited.messageId,
          entityVersion: edited.entityVersion,
          database: scope.database,
        });
      }
      // Both Human and Agent unmentioned edits with `notifyAgents: true` use
      // `wakeAllLiveAgents: true` directly without an extra presence DB round-trip;
      // `agent-instance-port.ts` always excludes the editing Agent itself.
      const wakeAllOnEdit =
        effectiveNotifyAgents &&
        editWakesAllLiveAgents(edited, { hasNewInstanceSummon, previousBody: prevBody });
      let presence = effectiveNotifyAgents && !wakeAllOnEdit
        ? await resolveEditPresence(env, channelId, scope)
        : undefined;
      const wakeTargetIds = effectiveNotifyAgents && !wakeAllOnEdit && presence
        ? selectEditNotifyInstanceIds(edited, presence.instanceRecords, {
            hasNewInstanceSummon,
            previousBody: prevBody,
            ...(editingAgentInstanceId ? { excludeInstanceId: editingAgentInstanceId } : {}),
          })
        : [];
      // Pull attention cursor ONLY for operational `@` targets resolved for this edit
      // (`@all` broadcast keeps default recipient matching; unmentioned edits emit `[]`
      // so stale pre-existing `@peer:N` mentions inside edited prose never yank cursors).
      const attentionTargetInstanceIds = !effectiveNotifyAgents
        ? undefined
        : editMentionScope?.hasBroadcast
          ? undefined
          : editMentionScope?.hasExact
            ? wakeTargetIds
            : [];
      const editPrecomputedRouting = isLiveRouting(liveRouting) ? liveRouting : undefined;
      const wokenInstanceIds = await broadcastMessageUpdateFrames(
        env, channelId, [editedBroadcastMessage], "Message edit", scope, wakeTargetIds,
        {
          wakeAllLiveAgents: wakeAllOnEdit,
          ...(attentionTargetInstanceIds !== undefined ? { attentionTargetInstanceIds } : {}),
          contentAuthority: contentAuthorityFromReceipt(receipt),
          ...(editPrecomputedRouting ? { precomputedRouting: editPrecomputedRouting } : {}),
        },
      );
      if (Array.isArray(reanchoredCommentMessages) && reanchoredCommentMessages.length > 0) {
        await broadcastMessageUpdateFrames(
          env,
          channelId,
          reanchoredCommentMessages as Record<string, unknown>[],
          "Inline comment reanchor",
          scope,
          [],
          {
            wakeAllLiveAgents: false,
            attentionTargetInstanceIds: [],
            contentAuthority: contentAuthorityFromReceipt(receipt),
            ...(editPrecomputedRouting ? { precomputedRouting: editPrecomputedRouting } : {}),
          },
        );
      }
      const launchRejections: MessageLaunchRejection[] = [];
      let presencePromise: Promise<typeof presence> | null = null;
      const ensurePresence = () => {
        if (presence !== undefined) return Promise.resolve(presence);
        presencePromise ??= resolveEditPresence(env, channelId, scope).then((resolved) => {
          presence = resolved;
          return resolved;
        });
        return presencePromise;
      };
      const postWakeTasks: Promise<unknown>[] = [];
      if (effectiveNotifyAgents && actorUserId && typeof edited.messageId === "string") {
        const editedMessageId = edited.messageId;
        const entityVersion = typeof edited.entityVersion === "number" ? edited.entityVersion : 1;
        postWakeTasks.push((async () => {
          const resolvedPresence = wokenInstanceIds.length === 0 || Boolean(editMentionScope?.hasBroadcast)
            ? await ensurePresence()
            : presence;
          const restingPlan = resolvedPresence
            ? selectEditRestingWakePlan(edited, resolvedPresence.instanceRecords, { hasNewInstanceSummon, previousBody: prevBody })
            : { mode: "none" as const };
          const restingWokenIds = await wakeEditRestingInstances(env, {
            channelId,
            messageId: editedMessageId,
            entityVersion,
            body: editedBody,
            actorUserId,
            plan: restingPlan,
          });
          for (const id of restingWokenIds) {
            if (!wokenInstanceIds.includes(id)) wokenInstanceIds.push(id);
          }
        })());
      }
      // Only newly added summon texts may stage a launch. `invocationSelections`
      // alone still wakes peers via hasNewInstanceSummon, but re-dispatching every
      // selection at the new entityVersion would create duplicate Runs once the
      // source unique key is revision-scoped (XMATRIX-HUB-FG).
      // Also exclude birthplace summons whose attributes were mutated in place
      // for a live born instance (handled by `reconcileBirthplaceSummonEditDelta`).
      if (input.skipLaunchDispatch !== true && newSummons.length > 0 && actorUserId && typeof edited.messageId === "string") {
        const editedMessageId = edited.messageId;
        const entityVersion = typeof edited.entityVersion === "number" ? edited.entityVersion : 1;
        postWakeTasks.push((async () => {
          let launchableSummons = newSummons;
          if (hasBirthplaceDeclarationCandidates(prevBody)) {
            const born = await runtimeRepository(env).listBirthplaceInstances({
              requestId: `edit-birthplace-check:${editedMessageId}:${entityVersion}`.slice(0, 200),
              channelId,
              sourceMessageId: editedMessageId,
            }).catch(() => []);
            if (born.length > 0) {
              const resolvedPresence = await ensurePresence();
              const liveById = new Map(
                (resolvedPresence?.instanceRecords ?? [])
                  .filter((record) => isChannelResidentInstance(record))
                  .map((record) => [record.id, record] as const),
              );
              const liveBorn: BirthplaceLiveInstance[] = [];
              for (const entry of born) {
                const live = liveById.get(entry.instanceId);
                if (!live || entry.ordinal === undefined) continue;
                liveBorn.push({
                  instanceId: entry.instanceId,
                  ...(entry.selectionIndex !== undefined ? { selectionIndex: entry.selectionIndex } : {}),
                  agent: entry.agentName || live.label || "agent",
                  ordinal: entry.ordinal,
                });
              }
              if (liveBorn.length > 0) {
                const { modifiedSummonTexts } = diffBirthplaceSummonDelta(prevBody, editedBody, liveBorn);
                if (modifiedSummonTexts.length > 0) {
                  const modifiedCounts = new Map<string, number>();
                  for (const text of modifiedSummonTexts) {
                    const key = text.trim().toLowerCase();
                    if (key) modifiedCounts.set(key, (modifiedCounts.get(key) ?? 0) + 1);
                  }
                  launchableSummons = [];
                  for (const summonText of newSummons) {
                    const key = summonText.trim().toLowerCase();
                    const skip = modifiedCounts.get(key) ?? 0;
                    if (skip > 0) {
                      modifiedCounts.set(key, skip - 1);
                    } else {
                      launchableSummons.push(summonText);
                    }
                  }
                }
              }
            }
          }
          if (launchableSummons.length > 0) {
            const dispatched = await dispatchRegistrationLaunchesAfterMessage({
              env,
              channelId,
              messageId: editedMessageId,
              body: editedBody,
              actorUserId,
              sourceRevision: entityVersion,
              allowedSummonTexts: launchableSummons,
            }).catch((error: unknown) => {
              captureServerErrorDiagnostic("edit_message.agent_launch_dispatch", error, {
                channelId,
                messageId: editedMessageId,
              });
              return undefined;
            });
            // Unidirectional document integrity: runtime launch conditions project from
            // invocation/runtime records rather than mutating user-authored message bodies.
            if (dispatched?.rejected?.length) launchRejections.push(...dispatched.rejected);
          }
        })());
      }
      postWakeTasks.push(maybeFanoutEditedChannelBlock(env, fanoutSpaceId, edited));
      const editedSequence = typeof edited.sequence === "number" ? edited.sequence : undefined;
      if (isSubstantiveChannelEdit({ previousBody: storedPrevBody, nextBody: editedBody, sequence: editedSequence })) {
        postWakeTasks.push(
          scheduleChannelAbout(env, {
            channelId,
            ...(typeof fanoutSpaceId === "string" && fanoutSpaceId ? { spaceId: fanoutSpaceId } : {}),
            event: { kind: editedSequence === 1 ? "first_message_edit" : "edit" },
          }).catch((error: unknown) => {
            captureServerErrorDiagnostic("edit_message.channel_about_schedule", error, {
              channelId,
              ...(typeof edited.messageId === "string" ? { messageId: edited.messageId } : {}),
            });
          }),
        );
      }
      if (input.skipYjsSync !== true) {
        postWakeTasks.push(
          syncEditedChannelBlockToYjs(env, channelId, edited, actorUserId, input.notifyAgents === true),
        );
      }
      if (postWakeTasks.length > 0) await Promise.all(postWakeTasks);
      const editCursorSpan = computeEditCursorSpan(prevBody, editedBody);
      if (input.notifyAgents === true) {
        const editReceipt = { ...receipt, body: editedBody, wokenInstanceIds };
        committedEditCursorSpans.set(editReceipt, editCursorSpan);
        if (actorUserId && typeof edited.messageId === "string") {
          committedEditPostCommits.set(editReceipt, {
            channelId,
            messageId: edited.messageId,
            entityVersion: typeof edited.entityVersion === "number" ? edited.entityVersion : 1,
            previousBody: prevBody,
            body: editedBody,
            actorUserId,
            editedAt: typeof edited.editedAt === "string" ? edited.editedAt : new Date().toISOString(),
            launchRejections,
            wokenInstanceCount: wokenInstanceIds.length,
          });
        }
        return editReceipt;
      }
      const editReceipt = { ...receipt, body: editedBody };
      committedEditCursorSpans.set(editReceipt, editCursorSpan);
      return editReceipt;
    }
    if (family === "delete-message" || family === "recall-message") {
      if (!tombstoneMessage || typeof tombstoneMessage !== "object" || Array.isArray(tombstoneMessage)) {
        throw new Error("PostgreSQL tombstone delivery evidence is unavailable");
      }
      const tombstone = tombstoneMessage as Record<string, unknown>;
      const audience = await postgresMessageLiveAudience(env, channelId, scope);
      const contentAuthority = contentAuthorityFromReceipt(receipt);
      await deliverChannelMessage(env, {
        ...tombstone,
        deliveryKind: "update",
        ...(contentAuthority ? { contentAuthority } : {}),
      }, {
        recipientUserIds: audience.recipientUserIds, recipientNotifications: [],
        instanceOwnerUserIds: audience.instanceOwnerUserIds,
      });
      await maybeFanoutEditedChannelBlock(
        env,
        fanoutSpaceId,
        tombstone,
        family === "delete-message" ? "deleted" : "recalled",
        receipt.committedAt,
      );
      if (typeof tombstone.messageId === "string" && input.skipYjsSync !== true) {
        await closeLiveChannelBlockSession(env, {
          channelId,
          blockId: tombstone.messageId,
          reason: family === "delete-message" ? "deleted" : "recalled",
        });
      }
    }
    if (family === "message-attachment" && typeof receipt.messageId === "string" && input.skipYjsSync !== true) {
      await syncLiveChannelBlockMeta(env, {
        channelId,
        blockId: receipt.messageId,
        ...(typeof receipt.entityVersion === "number" ? { entityVersion: receipt.entityVersion } : {}),
        ...(Array.isArray(receipt.attachments) ? { hasAttachments: receipt.attachments.length > 0 } : {}),
      });
    }
    return receipt;
  });
}

function syncEditedChannelBlockToYjs(
  env: Env,
  channelId: string,
  edited: Record<string, unknown>,
  actorUserId?: string,
  notifyAgents?: boolean,
): Promise<void> {
  if (
    typeof edited.messageId !== "string" ||
    typeof edited.entityVersion !== "number" ||
    typeof edited.body !== "string"
  ) {
    return Promise.resolve();
  }
  const editedBy = edited.editedBy && typeof edited.editedBy === "object"
    ? edited.editedBy as Record<string, unknown>
    : undefined;
  const from = edited.from && typeof edited.from === "object"
    ? edited.from as Record<string, unknown>
    : undefined;
  const authorLabel =
    (typeof editedBy?.label === "string" && editedBy.label) ||
    (typeof from?.label === "string" && from.label) ||
    (typeof from?.agentName === "string" && from.agentName) ||
    "external";
  const authorId =
    actorUserId ||
    (typeof editedBy?.userId === "string" && editedBy.userId) ||
    (typeof from?.userId === "string" && from.userId) ||
    undefined;
  return syncLiveChannelBlockEdit(env, {
    channelId,
    blockId: edited.messageId,
    entityVersion: edited.entityVersion,
    body: edited.body,
    authorLabel,
    ...(authorId ? { authorId } : {}),
    ...(typeof notifyAgents === "boolean" ? { notifyAgents } : {}),
    ...(Array.isArray(edited.attachments) ? { hasAttachments: edited.attachments.length > 0 } : {}),
  });
}

export async function applyChannelDocumentPatchBatch(
  env: Env,
  channelId: string,
  input: {
    commandId?: string;
    channelId: string;
    operations: readonly PostgresDocumentPatchPlannedOperation[];
    actorSnapshot?: Record<string, unknown>;
    principal: AuthorityPrincipal;
  },
): Promise<Record<string, unknown>> {
  return withPostgresMessageRequestScope(env, async (scope) => {
    const result = await postgresApplyDocumentPatchBatch(env, input, scope);
    const { editedMessages, tombstoneMessages, reanchoredCommentMessages, fanoutSpaceId, liveRouting, ...receipt } = result;
    const edits = Array.isArray(editedMessages)
      ? editedMessages as { message: Record<string, unknown>; previousBody: string }[]
      : [];
    const tombstones = Array.isArray(tombstoneMessages)
      ? tombstoneMessages as Record<string, unknown>[]
      : [];
    const reanchoredComments = Array.isArray(reanchoredCommentMessages)
      ? reanchoredCommentMessages as Record<string, unknown>[]
      : [];
    const updateFrames: Record<string, unknown>[] = [
      ...edits.map(({ message, previousBody }) => {
        const body = typeof message.body === "string" ? message.body : "";
        return previousBody.length > 0 && previousBody !== body
          ? { ...message, previousBody }
          : message;
      }),
      ...tombstones,
      ...reanchoredComments,
    ];
    const precomputedRouting = isLiveRouting(liveRouting) ? liveRouting : undefined;
    await broadcastMessageUpdateFrames(
      env,
      channelId,
      updateFrames,
      "Document patch",
      scope,
      undefined,
      {
        contentAuthority: contentAuthorityFromReceipt(receipt),
        ...(precomputedRouting ? { precomputedRouting } : {}),
      },
    );
    const actorUserId = input.principal.kind === "user" ? input.principal.id : undefined;
    const postTasks: Promise<unknown>[] = [];
    let substantivePatchEdit: "first_message_edit" | "edit" | undefined;
    for (const { message, previousBody } of edits) {
      postTasks.push(maybeFanoutEditedChannelBlock(env, fanoutSpaceId, message));
      postTasks.push(syncEditedChannelBlockToYjs(env, channelId, message, actorUserId));
      const seq = typeof message.sequence === "number" ? message.sequence : undefined;
      const body = typeof message.body === "string" ? message.body : "";
      if (isSubstantiveChannelEdit({ previousBody, nextBody: body, sequence: seq })) {
        substantivePatchEdit = seq === 1 ? "first_message_edit" : (substantivePatchEdit ?? "edit");
      }
    }
    if (substantivePatchEdit) {
      postTasks.push(
        scheduleChannelAbout(env, {
          channelId,
          ...(typeof fanoutSpaceId === "string" && fanoutSpaceId ? { spaceId: fanoutSpaceId } : {}),
          event: { kind: substantivePatchEdit },
        }).catch((error: unknown) => {
          captureServerErrorDiagnostic("document_patch.channel_about_schedule", error, { channelId });
        }),
      );
    }
    for (const tombstone of tombstones) {
      postTasks.push(maybeFanoutEditedChannelBlock(env, fanoutSpaceId, tombstone, "recalled", receipt.committedAt));
      if (typeof tombstone.messageId === "string") {
        postTasks.push(closeLiveChannelBlockSession(env, {
          channelId,
          blockId: tombstone.messageId,
          reason: "recalled",
        }));
      }
    }
    if (postTasks.length > 0) await Promise.all(postTasks);
    return receipt;
  });
}

export async function channelMessageMove(
  env: Env,
  channelId: string,
  kind: "move-message" | "revert-message-move",
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  return withPostgresMessageRequestScope(env, async (scope) => {
    const result = await postgresMessageMove(env, kind, input, scope);
    const { movedMessage, movedChildren, ...receipt } = result;
    const updates: Record<string, unknown>[] = [];
    if (movedMessage && typeof movedMessage === "object" && !Array.isArray(movedMessage)) {
      updates.push(movedMessage as Record<string, unknown>);
    }
    if (Array.isArray(movedChildren)) {
      for (const child of movedChildren) {
        if (child && typeof child === "object" && !Array.isArray(child)) {
          updates.push(child as Record<string, unknown>);
        }
      }
    }
    await broadcastMessageUpdateFrames(
      env, channelId, updates, "Message move", scope, undefined,
      { contentAuthority: contentAuthorityFromReceipt(receipt) },
    );
    return {
      ...receipt,
      ...(movedMessage ? { message: movedMessage } : {}),
    };
  });
}

export async function channelMessageMoves(
  env: Env,
  input: Parameters<typeof postgresMessageMoves>[1],
): Promise<Record<string, unknown>> {
  return withPostgresMessageRequestScope(env, (scope) => postgresMessageMoves(env, input, scope));
}

export async function channelBlockHistory(
  env: Env,
  input: Parameters<typeof postgresBlockHistory>[1],
): Promise<Awaited<ReturnType<typeof postgresBlockHistory>>> {
  return withPostgresMessageRequestScope(env, (scope) => postgresBlockHistory(env, input, scope));
}

export async function channelBlockUndo(
  env: Env,
  channelId: string,
  input: Parameters<typeof postgresBlockUndo>[1],
): Promise<Record<string, unknown>> {
  return withPostgresMessageRequestScope(env, async (scope) => {
    const result = await postgresBlockUndo(env, input, scope);
    const { restoredMessage, fanoutSpaceId, ...receipt } = result;
    const restored =
      restoredMessage && typeof restoredMessage === "object" && !Array.isArray(restoredMessage)
        ? (restoredMessage as Record<string, unknown>)
        : undefined;
    if (restored) {
      await Promise.all([
        broadcastMessageUpdateFrames(
          env, channelId, [restored], "Block undo", scope, undefined,
          { contentAuthority: contentAuthorityFromReceipt(receipt) },
        ),
        maybeFanoutEditedChannelBlock(env, fanoutSpaceId, restored),
        syncEditedChannelBlockToYjs(env, channelId, restored, undefined, true),
      ]);
    }
    return {
      ...receipt,
      ...(restored ? { message: restored } : {}),
    };
  });
}

async function deliverEditedRelayMessage(
  env: Env,
  channelId: string,
  result: Record<string, unknown>,
  label: string,
  scope: Parameters<typeof postgresMessageLiveRecipientUserIds>[2],
  scheduleBackground?: (task: Promise<unknown>) => void,
): Promise<Record<string, unknown>> {
  const { editedMessage, ...receipt } = result;
  if (editedMessage && typeof editedMessage === "object" && !Array.isArray(editedMessage)) {
    try {
      const recipientUserIds = await postgresMessageLiveRecipientUserIds(env, channelId, scope);
      const { attachments: _attachments, reactions: _reactions, annotations: _annotations, thread: _thread,
        ...message } = editedMessage as Record<string, unknown>;
      const contentAuthority = contentAuthorityFromReceipt(receipt);
      const broadcast = deliverChannelMessage(env, {
        ...message,
        deliveryKind: "update",
        ...(contentAuthority ? { contentAuthority } : {}),
      }, {
        recipientUserIds, recipientNotifications: [], instanceOwnerUserIds: [],
      }).catch((error: unknown) => {
        console.warn(`${label} live update failed`, { channelId,
          error: error instanceof Error ? error.message : String(error) });
      });
      if (scheduleBackground) scheduleBackground(broadcast);
      else await broadcast;
    } catch (error) {
      console.warn(`${label} live audience lookup failed`, { channelId,
        error: error instanceof Error ? error.message : String(error) });
    }
  }
  return receipt;
}

export async function updateChannelWorkActivity(
  env: Env,
  channelId: string,
  input: Omit<Parameters<typeof postgresMessageUpdateWorkActivity>[1], "channelId">,
  scheduleBackground?: (task: Promise<unknown>) => void,
): Promise<Record<string, unknown> | null> {
  return withPostgresMessageRequestScope(env, async (scope) => {
    const result = await postgresMessageUpdateWorkActivity(env, { ...input, channelId }, scope);
    if (!result) return null;
    return deliverEditedRelayMessage(env, channelId, result, "Work activity", scope, scheduleBackground);
  });
}

export async function updateChannelSystemNotice(
  env: Env,
  channelId: string,
  input: Omit<Parameters<typeof postgresMessageUpdateSystemNotice>[1], "channelId">,
  scheduleBackground?: (task: Promise<unknown>) => void,
): Promise<Record<string, unknown> | null> {
  return withPostgresMessageRequestScope(env, async (scope) => {
    const result = await postgresMessageUpdateSystemNotice(env, { ...input, channelId }, scope);
    if (!result) return null;
    return deliverEditedRelayMessage(env, channelId, result, "System notice", scope, scheduleBackground);
  });
}

async function publishChannelEvaluationTraceUpdates(
  env: Env,
  channelId: string,
  traces: readonly BlockEvaluationTraceRecord[],
): Promise<void> {
  if (traces.length === 0) return;
  const recipientUserIds = await withPostgresMessageRequestScope(
    env,
    (scope) => postgresMessageLiveRecipientUserIds(env, channelId, scope),
  );
  if (recipientUserIds.length === 0) return;
  await Promise.all(traces.map((trace) => {
    const event: ObservabilityEvent = {
      id: crypto.randomUUID(),
      type: "channel_evaluation_trace_updated",
      workspaceUserId: SYSTEM_ANNOTATION_AUTHOR,
      channelId,
      metadata: { trace },
      timestamp: trace.updatedAt,
    };
    return deliverToAudience({
      env,
      label: "Channel evaluation trace",
      audience: { humans: recipientUserIds },
      request: (share) => runtimeJsonRequest(RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL, {
        recipientUserIds: [share.owner],
        event,
      }),
    });
  }));
}

export async function upsertChannelEvaluationTrace(
  env: Env,
  channelId: string,
  input: Omit<ChannelEvaluationTraceUpsertInput, "channelId">,
  scheduleBackground?: (task: Promise<unknown>) => void,
): Promise<BlockEvaluationTraceRecord> {
  const { trace, settledStale } = await withPostgresMessageRequestScope(
    env,
    (scope) => postgresUpsertChannelEvaluationTrace(env, { ...input, channelId }, scope),
  );
  const broadcast = publishChannelEvaluationTraceUpdates(env, channelId, [...settledStale, trace]).catch((error: unknown) => {
    console.warn("Channel evaluation trace broadcast failed", {
      channelId,
      evaluationId: trace.evaluationId,
      error: error instanceof Error ? error.message : String(error),
    });
  });
  if (scheduleBackground) scheduleBackground(broadcast);
  else await broadcast;
  return trace;
}

export async function settleChannelEvaluationTracesForInstance(
  env: Env,
  channelId: string,
  input: Omit<Parameters<typeof postgresSettleChannelEvaluationTracesForInstance>[1], "channelId">,
  scheduleBackground?: (task: Promise<unknown>) => void,
): Promise<BlockEvaluationTraceRecord[]> {
  const settled = await withPostgresMessageRequestScope(
    env,
    (scope) => postgresSettleChannelEvaluationTracesForInstance(env, { ...input, channelId }, scope),
  );
  if (settled.length > 0) {
    const broadcast = publishChannelEvaluationTraceUpdates(env, channelId, settled).catch((error: unknown) => {
      console.warn("Settled evaluation trace broadcast failed", {
        channelId,
        actorInstanceId: input.actorInstanceId,
        error: error instanceof Error ? error.message : String(error),
      });
    });
    if (scheduleBackground) scheduleBackground(broadcast);
    else await broadcast;
  }
  return settled;
}

export async function channelEvaluationTraces(
  env: Env,
  input: { channelId: string; principal: AuthorityPrincipal; limit?: number },
): Promise<BlockEvaluationTraceRecord[]> {
  return withPostgresMessageRequestScope(
    env,
    (scope) => postgresListChannelEvaluationTraces(env, input, scope),
  );
}

export interface GitHubFactUpsertOutcome {
  body: string;
  appMetadata: Record<string, unknown>;
  unchanged?: boolean;
  terminal?: boolean;
  shouldAlertFailure?: boolean;
  failureAlertBody?: string;
}

const MAX_GITHUB_FACT_UPSERT_ATTEMPTS = 3;

function githubFactAttemptCommandId(commandId: string, attempt: number): string {
  const base = commandId.slice(0, 200);
  if (attempt === 0) return base;
  const suffix = `:r${attempt}`;
  return `${base.slice(0, 200 - suffix.length)}${suffix}`;
}

/**
 * Upsert a Channel's single in-place app fact block (`app:github:pr:...`,
 * `app:vercel:fact:deployment:...`, `app:sentry:fact:issue:...`,
 * `app:stripe:fact:object:...`, `app:appstoreconnect:fact:commerce:...`).
 * Appends on first sight, edits in place on subsequent state transitions, and
 * pushes live `deliveryKind: "update"` frames without duplicating log rows.
 */
export async function upsertChannelAppFact<TMerge extends GitHubFactUpsertOutcome>(
  env: Env,
  input: {
    commandId: string;
    channelId: string;
    messageId: string;
    appAuthorId?: string;
    xmatrixAuthor?: true;
    principal: AuthorityPrincipal;
    subscriberInstanceIds?: readonly string[];
    includeActivityProvenance?: boolean;
    scheduleAbout?: boolean;
    /** Wake resting Agents automatically when `outcome.terminal` fires (default: `true`). */
    wakeResting?: boolean;
    /** Optional prompt text used when resuming resting Agents (defaults to `outcome.body`). */
    restingWakePrompt?: string;
    underMessageId?: string;
    afterMessageId?: string;
    merge: (existingMetadata: Record<string, unknown> | undefined) => TMerge;
  },
): Promise<{
  ok: true;
  mode: "appended" | "edited" | "unchanged";
  messageId: string;
  outcome: TMerge;
  wokenLiveInstanceIds: string[];
  wokenInstanceIds: string[];
}> {
  const {
    channelId,
    messageId,
    appAuthorId,
    xmatrixAuthor,
    principal,
    includeActivityProvenance = true,
    scheduleAbout = true,
    wakeResting = true,
  } = input;
  const authorLogId = xmatrixAuthor ? XMATRIX_SYSTEM_AUTHOR_ID : (appAuthorId ?? "github");
  const subscribers = input.subscriberInstanceIds?.filter((id) => id.trim().length > 0) ?? [];
  return withPostgresMessageRequestScope(env, async (scope) => {
    for (let attempt = 0; attempt < MAX_GITHUB_FACT_UPSERT_ATTEMPTS; attempt += 1) {
      const attemptCommandId = githubFactAttemptCommandId(input.commandId, attempt);
      let updated: Awaited<ReturnType<typeof postgresMessageUpdateAppFact<TMerge>>> = null;
      try {
        updated = await postgresMessageUpdateAppFact(env, {
          commandId: attemptCommandId,
          channelId,
          messageId,
          ...(xmatrixAuthor ? { xmatrixAuthor: true as const } : { appAuthorId }),
          principal,
          merge: input.merge,
        }, scope);
      } catch (error) {
        if (error instanceof MessageAuthorityError &&
            error.code === "message_version_conflict" &&
            attempt + 1 < MAX_GITHUB_FACT_UPSERT_ATTEMPTS) {
          continue;
        }
        throw error;
      }
      if (updated) {
        if (updated.unchanged) {
          return { ok: true, mode: "unchanged", messageId, outcome: updated.outcome, wokenLiveInstanceIds: [], wokenInstanceIds: [] };
        }
        const shouldWakeHere = Boolean(updated.outcome.terminal) && !updated.outcome.shouldAlertFailure;
        const wakeSubscribers = shouldWakeHere ? subscribers : [];
        const wakeAllLiveAgents = shouldWakeHere && subscribers.length === 0;
        let wokenLiveInstanceIds: string[] = [];
        if (updated.editedMessage && typeof updated.editedMessage === "object" && !Array.isArray(updated.editedMessage)) {
          try {
            const audience = await postgresMessageLiveAudience(env, channelId, scope);
            const { attachments: _attachments, reactions: _reactions, annotations: _annotations, thread: _thread,
              ...message } = updated.editedMessage;
            const contentAuthority = contentAuthorityFromReceipt(updated.receipt);
            const delivery = await deliverChannelMessage(env, {
              ...message,
              deliveryKind: "update",
              ...(contentAuthority ? { contentAuthority } : {}),
              ...(wakeSubscribers.length > 0 ? { wakeSubscriberInstanceIds: wakeSubscribers } : {}),
              ...(wakeAllLiveAgents ? { wakeAllLiveAgents: true } : {}),
            }, {
              recipientUserIds: audience.recipientUserIds,
              recipientNotifications: [],
              instanceOwnerUserIds: audience.instanceOwnerUserIds,
            });
            wokenLiveInstanceIds = delivery.wokenInstanceIds;
          } catch (error) {
            console.warn("App fact block live update failed", {
              appAuthorId: authorLogId, channelId, messageId, error: error instanceof Error ? error.message : String(error),
            });
          }
        }
        const wokenRestingIds = shouldWakeHere && wakeResting
          ? await wakeRestingAgentsForBlockChange(env, {
              channelId,
              messageId,
              commandId: attemptCommandId,
              wakeKey: `${messageId}:${attemptCommandId}`,
              prompt: input.restingWakePrompt ?? updated.outcome.body,
              subscriberInstanceIds: subscribers,
              wokenLiveInstanceIds,
            })
          : [];
        const wokenInstanceIds = [...new Set([...wokenLiveInstanceIds, ...wokenRestingIds])];
        if (scheduleAbout && (!includeActivityProvenance || Boolean(updated.outcome.terminal))) {
          await scheduleChannelAbout(env, { channelId, event: { kind: "edit" } }).catch(() => undefined);
        }
        return { ok: true, mode: "edited", messageId, outcome: updated.outcome, wokenLiveInstanceIds, wokenInstanceIds };
      }

      const outcome = input.merge(undefined);
      const appMetadata = includeActivityProvenance
        ? { xmatrixProvenance: CHANNEL_ACTIVITY_PROVENANCE, ...outcome.appMetadata }
        : { ...outcome.appMetadata };
      const placementFields = {
        ...(typeof input.underMessageId === "string" && input.underMessageId.trim()
          ? { underMessageId: input.underMessageId.trim() }
          : {}),
        ...(typeof input.afterMessageId === "string" && input.afterMessageId.trim()
          ? { afterMessageId: input.afterMessageId.trim() }
          : {}),
      };
      const authorFields = xmatrixAuthor
        ? { xmatrixAuthor: true as const }
        : { appAuthorId };
      let committed: Record<string, unknown>;
      try {
        committed = await appendChannelMessage(env, channelId, {
          commandId: attemptCommandId,
          messageId,
          channelId,
          body: outcome.body,
          principal,
          ...authorFields,
          ...placementFields,
          residual: {
            appMetadata,
            ...(placementFields.afterMessageId ? { afterMessageId: placementFields.afterMessageId } : {}),
          },
        });
      } catch (error) {
        if (error instanceof MessageAuthorityError &&
            error.code === "invalid_position_target" &&
            (placementFields.underMessageId || placementFields.afterMessageId)) {
          committed = await appendChannelMessage(env, channelId, {
            commandId: `${attemptCommandId}:tail`.slice(0, 200),
            messageId,
            channelId,
            body: outcome.body,
            principal,
            ...authorFields,
            residual: { appMetadata },
          });
        } else if (error instanceof MessageAuthorityError &&
            (error.code === "idempotency_conflict" || error.code === "message_exists") &&
            attempt === 0) {
          continue;
        } else {
          throw error;
        }
      }
      const shouldWakeInitial = Boolean(outcome.terminal) && !outcome.shouldAlertFailure;
      const wakeTargetFields = !shouldWakeInitial
        ? { wakeSubscriberInstanceIds: [] as string[] }
        : subscribers.length > 0
          ? { wakeSubscriberInstanceIds: subscribers }
          : {};
      let wokenLiveInstanceIds: string[] = [];
      const snapshot = committed.senderSnapshot && typeof committed.senderSnapshot === "object" &&
        !Array.isArray(committed.senderSnapshot)
        ? committed.senderSnapshot as Record<string, unknown>
        : undefined;
      const sequence = Number(committed.sequence);
      if (snapshot && Number.isSafeInteger(sequence) && sequence >= 1) {
        try {
          const audience = await postgresMessageLiveAudience(env, channelId, scope);
          const delivery = await deliverChannelMessage(env, {
            channelId,
            messageId,
            sequence,
            ...messagePublicationEvidence(committed),
            body: outcome.body,
            from: productMessageSenderPresentation(
              snapshot,
              xmatrixAuthor ? "system" : "app",
              String(snapshot.identityId ?? authorLogId),
            ),
            sentAt: typeof committed.committedAt === "string" ? committed.committedAt : new Date().toISOString(),
            clientMessageId: messageId,
            ...(typeof committed.position === "string" ? { position: committed.position } : {}),
            ...(typeof committed.afterMessageId === "string" ? { afterMessageId: committed.afterMessageId } : {}),
            metadata: appMetadata,
            ...wakeTargetFields,
          }, {
            recipientUserIds: audience.recipientUserIds,
            recipientNotifications: [],
            instanceOwnerUserIds: audience.instanceOwnerUserIds,
          });
          wokenLiveInstanceIds = delivery.wokenInstanceIds;
        } catch (error) {
          console.warn("App fact block initial live delivery failed", {
            appAuthorId: authorLogId, channelId, messageId, error: error instanceof Error ? error.message : String(error),
          });
        }
      }
      const wokenRestingIds = shouldWakeInitial && wakeResting
        ? await wakeRestingAgentsForBlockChange(env, {
            channelId,
            messageId,
            commandId: attemptCommandId,
            wakeKey: `${messageId}:${attemptCommandId}`,
            prompt: input.restingWakePrompt ?? outcome.body,
            subscriberInstanceIds: subscribers,
            wokenLiveInstanceIds,
          })
        : [];
      const wokenInstanceIds = [...new Set([...wokenLiveInstanceIds, ...wokenRestingIds])];
      if (scheduleAbout && committed.reused !== true && (!includeActivityProvenance || Boolean(outcome.terminal)) &&
          Number.isSafeInteger(sequence) && sequence >= 1) {
        await scheduleChannelAbout(env, {
          channelId,
          event: { kind: sequence === 1 ? "first_message" : "new_message" },
        }).catch(() => undefined);
      }
      return { ok: true, mode: "appended", messageId, outcome, wokenLiveInstanceIds, wokenInstanceIds };
    }
    throw new MessageAuthorityError("message_version_conflict", 409, "App fact block changed concurrently");
  });
}

/** Upsert a Channel's single in-place GitHub fact block (`app:github:pr:...` / `commit:` / `run:`). */
export async function upsertChannelGitHubFact<TMerge extends GitHubFactUpsertOutcome>(
  env: Env,
  input: {
    commandId: string;
    channelId: string;
    messageId: string;
    principal: AuthorityPrincipal;
    subscriberInstanceIds?: readonly string[];
    wakeResting?: boolean;
    underMessageId?: string;
    afterMessageId?: string;
    merge: (existingMetadata: Record<string, unknown> | undefined) => TMerge;
  },
) {
  return upsertChannelAppFact(env, {
    ...input,
    appAuthorId: "github",
    includeActivityProvenance: true,
    wakeResting: input.wakeResting ?? false,
  });
}

export async function channelMessageAnnotations(
  env: Env,
  input: {
    channelId: string;
    namespace?: string;
    messageId?: string;
    afterCreatedAt?: string;
    principal: AuthorityPrincipal;
  },
): Promise<Record<string, unknown>> {
  return withPostgresMessageRequestScope(env, (scope) => postgresMessageAnnotations(env, input, scope));
}

/** A questionnaire card's settled state as `principal` may read it; undefined while open. */
export async function questionnaireCardState(
  env: Env,
  input: { channelId: string; messageId: string; principal: AuthorityPrincipal },
) {
  return withPostgresMessageRequestScope(env, (scope) => postgresQuestionnaireState(env, input, scope));
}

/** Settle a questionnaire card once, as answered or withdrawn. */
export async function settleQuestionnaireCard(
  env: Env,
  input: Parameters<typeof postgresSettleQuestionnaire>[1],
) {
  return postgresSettleQuestionnaire(env, input);
}

export async function appendChannelMessage(
  env: Env,
  channelId: string,
  command: Record<string, unknown>,
  httpEvidence?: { agentSendFingerprint?: string },
): Promise<Record<string, unknown>> {
  const { committed, billingNotice, spaceId } = await withPostgresMessageRequestScope(env, async (scope) => {
    const placement = await postgresMessageRoute(
      env,
      channelId,
      `message-route:${String(command.commandId || crypto.randomUUID())}`.slice(0, 200),
      scope,
    );
    const { spaceId } = placement;
    const routedCommand = Array.isArray(command.attachments) && command.attachments.length > 0
      ? { ...command, sealedAttachments: await sealAttachments(env, channelId, command) }
      : command;
    const { liveRouting, workTarget, billingNotice, ...committed } = await postgresMessageAppend(
      env, channelId, routedCommand, { ...scope, spaceId, placement,
        agentSendFingerprint: httpEvidence?.agentSendFingerprint },
    );
    const committedWork = isCommittedWorkTarget(workTarget) ? workTarget : undefined;
    if (isLiveRouting(liveRouting)) {
      committedRouting.set(committed, committedWork ? { ...liveRouting, workTarget: committedWork } : liveRouting);
    }
    if (committedWork) committedWorkTargets.set(committed, committedWork);
    return { committed, billingNotice, spaceId };
  });
  await postBillingNotice(env, channelId, billingNotice);
  // A provider whose terms bound its results' storage: the Space's retention clock deletes this one when due.
  if (typeof command.appAuthorId === "string") {
    await armAppResultRetention(env, spaceId, command.appAuthorId).catch((error: unknown) =>
      console.warn("App result retention could not be armed", { error: error instanceof Error ? error.message : String(error) }));
  }
  return committed;
}

export type CommittedMessageWorkTarget = Exclude<ResolvedMessageWorkTarget, { mode: "bypass" }>;

type LiveRouting = MessageLiveRouting & {
  workTarget?: CommittedMessageWorkTarget;
};

/* Who a just-committed message reaches, as its append read it in the same
   transaction. Kept beside the receipt, never in it: the receipt goes back to
   the sender, the recipients do not. */
const committedRouting = new WeakMap<object, LiveRouting>();
const committedWorkTargets = new WeakMap<object, CommittedMessageWorkTarget>();

function isCommittedWorkTarget(value: unknown): value is CommittedMessageWorkTarget {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (record.mode === "none" || record.mode === "all_live") return record.targetInstanceId === null;
  return (record.mode === "live" || record.mode === "resting") &&
    typeof record.targetInstanceId === "string" && record.targetInstanceId.length > 0;
}

/** The single-Agent work target decided when `committed` was appended, when applicable. */
export function committedWorkTarget(committed: Record<string, unknown>): CommittedMessageWorkTarget | undefined {
  return committedWorkTargets.get(committed);
}

function isLiveRouting(value: unknown): value is LiveRouting {
  return Boolean(value && typeof value === "object" &&
    Array.isArray((value as LiveRouting).recipientUserIds) &&
    Array.isArray((value as LiveRouting).recipientNotifications) &&
    Array.isArray((value as LiveRouting).instanceOwnerUserIds));
}

/**
 * One committed message (or its tombstone) to everyone it reaches: each
 * reader in their own cell, and the Channel's Agent Instances in their
 * owners' cells. Every cell gets one request saying which of the two it
 * serves, so an Instance receives the message once however many people read
 * the Channel.
 */
type LiveConnectedCandidate = IdlestInstanceSortable & {
  ownerUserId: string;
};

type AgentDeliveryResponseBody = {
  agent?: {
    interruptedInstances?: unknown;
    wokenInstanceIds?: unknown;
    workDeliveredInstanceIds?: unknown;
    connectedInstances?: unknown;
  };
};

function collectDeliveryAgentResponse(
  ownerUserId: string,
  body: AgentDeliveryResponseBody | null,
  options: {
    collectWoken: boolean;
    collectInterrupted: boolean;
    collectConnected: boolean;
  },
  sink: {
    woken: Set<string>;
    workDelivered: Set<string>;
    interrupted: Map<string, Omit<CommandResultInterrupt, "at">>;
    connected: Map<string, LiveConnectedCandidate>;
  },
): void {
  const agent = body?.agent;
  if (!agent) return;
  if (options.collectWoken && Array.isArray(agent.wokenInstanceIds)) {
    for (const id of agent.wokenInstanceIds) {
      if (typeof id === "string" && id.trim()) sink.woken.add(id.trim());
    }
  }
  if (Array.isArray(agent.workDeliveredInstanceIds)) {
    for (const id of agent.workDeliveredInstanceIds) {
      if (typeof id === "string" && id.trim()) sink.workDelivered.add(id.trim());
    }
  }
  if (options.collectConnected && Array.isArray(agent.connectedInstances)) {
    for (const item of agent.connectedInstances) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const instanceId = typeof record.instanceId === "string" ? record.instanceId.trim() : "";
      const status = typeof record.status === "string" ? record.status.trim() : "";
      if (!instanceId || !status || status === "offline" || sink.connected.has(instanceId)) continue;
      const channelInstanceId = typeof record.channelInstanceId === "string" ? record.channelInstanceId.trim() : undefined;
      const lastSeenAt = typeof record.lastSeenAt === "string" ? record.lastSeenAt.trim() : undefined;
      const connectedAt = typeof record.connectedAt === "string" ? record.connectedAt.trim() : undefined;
      sink.connected.set(instanceId, {
        id: instanceId,
        ownerUserId,
        status,
        ...(channelInstanceId ? { channelInstanceId } : {}),
        ...(lastSeenAt ? { lastSeenAt } : {}),
        ...(connectedAt ? { connectedAt } : {}),
      });
    }
  }
  if (!options.collectInterrupted || !Array.isArray(agent.interruptedInstances)) return;
  for (const item of agent.interruptedInstances) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const instanceId = typeof record.instanceId === "string" ? record.instanceId.trim() : "";
    const agentName = typeof record.agentName === "string" ? record.agentName.trim() : "";
    const ordinal = typeof record.channelInstanceId === "string" ? record.channelInstanceId.trim() : "";
    if (!instanceId || !agentName || sink.interrupted.has(instanceId)) continue;
    sink.interrupted.set(instanceId, {
      instanceId,
      agentName,
      ...(ordinal ? { channelInstanceId: ordinal } : {}),
    });
  }
}

async function openQuestionCardsAskedOfUser(
  env: Env,
  input: {
    channelId: string;
    holderUserId: string;
    scope?: Parameters<typeof postgresMessageLiveAudience>[2];
  },
): Promise<Record<string, { requestRef: string; text: string }[]>> {
  const requestId = `norn-open-questions:${input.channelId}:${input.holderUserId}`.slice(0, 160);
  try {
    const db = input.scope?.database ?? createPostgresAuthorityDatabase(env, {
      applicationName: "xmatrix-channel-open-questions",
      statementTimeoutMs: 2_000,
      transactionTimeoutMs: 4_000,
      lockTimeoutMs: 1_000,
    });
    const route = input.scope?.placement ?? await postgresMessageRoute(env, input.channelId, requestId, { database: db });
    return await new PostgresNornProgramRepository(db, route).openQuestionCardsByAsker({
      requestId,
      channelId: input.channelId,
      holderUserId: input.holderUserId,
    });
  } catch {
    return {};
  }
}

export async function deliverChannelMessage(
  env: Env,
  payload: Omit<Record<string, unknown>, "recipientUserIds">,
  routing: LiveRouting,
  self?: RuntimeLiveDeliverySelf,
  options?: {
    fallbackWakeOnZeroWork?: boolean;
    scope?: Parameters<typeof postgresMessageLiveAudience>[2];
  },
): Promise<{ interruptedInstances: Omit<CommandResultInterrupt, "at">[]; wokenInstanceIds: string[] }> {
  const notifications = new Map(routing.recipientNotifications.flatMap((entry) =>
    typeof entry.userId === "string" ? [[entry.userId, entry] as const] : []));
  const audience: RuntimeAudience = {
    humans: routing.recipientUserIds,
    instanceOwners: routing.instanceOwnerUserIds,
  };
  const rawMetadata = payload.metadata && typeof payload.metadata === "object" && !Array.isArray(payload.metadata)
    ? payload.metadata as Record<string, unknown>
    : undefined;
  const sanitizedMetadata = stripCallerWorkTargetMetadata(rawMetadata);
  const stampedMetadata = routing.workTarget
    ? {
        ...sanitizedMetadata,
        [WORK_TARGET_INSTANCE_KEY]: workTargetMetadataValue(routing.workTarget),
      }
    : sanitizedMetadata;
  const deliveredPayload = (() => {
    if (!routing.workTarget && sanitizedMetadata === rawMetadata) return payload;
    const next: Record<string, unknown> = { ...payload };
    if (stampedMetadata && Object.keys(stampedMetadata).length > 0) next.metadata = stampedMetadata;
    else delete next.metadata;
    return next;
  })();
  const isUpdate = payload.deliveryKind === "update";
  const collectWoken =
    payload.wakeAllLiveAgents === true ||
    (Array.isArray(payload.wakeSubscriberInstanceIds) && payload.wakeSubscriberInstanceIds.length > 0);
  const allowFallbackWake = isUpdate
    ? options?.fallbackWakeOnZeroWork === true
    : routing.workTarget?.mode === "live";
  // When a human posts or edits prose in a Channel with live Agents that will wake,
  // attach any open question cards each asking Instance has waiting on that human.
  // Prefer the zero-RTT snapshot already fetched inside the commit transaction.
  const payloadFrom = payload.from && typeof payload.from === "object" && !Array.isArray(payload.from)
    ? payload.from as Record<string, unknown>
    : undefined;
  const humanSenderId = payloadFrom?.kind === "user"
    ? (typeof payloadFrom.userId === "string" && payloadFrom.userId.trim()
      ? payloadFrom.userId.trim()
      : typeof payloadFrom.id === "string" ? payloadFrom.id.trim() : "")
    : "";
  const channelIdStr = typeof payload.channelId === "string" ? payload.channelId.trim() : "";
  const needsOpenQuestions =
    (!isUpdate || collectWoken || allowFallbackWake) &&
    (audience.instanceOwners?.length ?? 0) > 0 &&
    Boolean(humanSenderId) &&
    Boolean(channelIdStr) &&
    !payload.recalledAt &&
    !payload.deletedAt;
  const openQuestionsByInstance = needsOpenQuestions
    ? (routing.openQuestionsByInstance !== undefined
        ? routing.openQuestionsByInstance
        : await openQuestionCardsAskedOfUser(env, {
            channelId: channelIdStr,
            holderUserId: humanSenderId,
            ...(options?.scope ? { scope: options.scope } : {}),
          }))
    : undefined;
  const hasOpenQuestions = Boolean(openQuestionsByInstance && Object.keys(openQuestionsByInstance).length > 0);
  const sink = createLiveDeliverySink();
  await deliverToAudience({
    env, audience, label: "Channel", ...(self ? { self } : {}),
    request: (share) => {
      // A notification is named only for a reader it is for: a tombstone carries none.
      const notification = share.human ? notifications.get(share.owner) : undefined;
      return runtimeJsonRequest(RUNTIME_CHANNEL_MESSAGE_URL, {
        ...deliveredPayload,
        ...(hasOpenQuestions && share.instances ? { openQuestionsByInstance } : {}),
        ...(allowFallbackWake ? { reportLiveDeliveryInventory: true } : {}),
        recipientUserIds: share.human ? [share.owner] : [],
        ...(notification ? { recipientNotifications: [notification] } : {}),
        instances: share.instances,
      });
    },
    onResponse: isUpdate && !collectWoken && !allowFallbackWake
      ? undefined
      : makeDeliveryResponseCollector(sink, { collectWoken, collectInterrupted: !isUpdate, collectConnected: allowFallbackWake }),
  });
  const zeroWorkDelivered = isUpdate ? sink.woken.size === 0 : sink.workDelivered.size === 0;
  if (allowFallbackWake && zeroWorkDelivered && sink.connected.size > 0) {
    const fallback = selectIdlestLiveInstance([...sink.connected.values()]);
    if (fallback) {
      const { deliveryKind: _ignoredDeliveryKind, ...basePayload } = deliveredPayload;
      await sendTargetedInstanceWork(env, {
        ownerUserId: fallback.ownerUserId,
        instanceId: fallback.id,
        payload: {
          ...basePayload,
          metadata: { ...sanitizedMetadata, [WORK_TARGET_INSTANCE_KEY]: fallback.id },
        },
        sink,
        collectInterrupted: !isUpdate,
        ...(self ? { self } : {}),
      });
    }
  }
  return { interruptedInstances: [...sink.interrupted.values()], wokenInstanceIds: [...sink.woken] };
}

function createLiveDeliverySink() {
  return {
    interrupted: new Map<string, Omit<CommandResultInterrupt, "at">>(),
    woken: new Set<string>(),
    workDelivered: new Set<string>(),
    connected: new Map<string, LiveConnectedCandidate>(),
  };
}

function makeDeliveryResponseCollector(
  sink: ReturnType<typeof createLiveDeliverySink>,
  options: { collectWoken: boolean; collectInterrupted: boolean; collectConnected: boolean },
) {
  return async (share: { owner: string; instances: boolean }, response: Response) => {
    if (!share.instances) return;
    const body = await response.json<AgentDeliveryResponseBody>().catch(() => null);
    collectDeliveryAgentResponse(share.owner, body, options, sink);
  };
}

async function sendTargetedInstanceWork(
  env: Env,
  input: {
    readonly ownerUserId: string;
    readonly instanceId: string;
    readonly payload: Record<string, unknown>;
    readonly sink: ReturnType<typeof createLiveDeliverySink>;
    readonly collectInterrupted: boolean;
    readonly self?: RuntimeLiveDeliverySelf;
  },
): Promise<void> {
  await deliverToAudience({
    env,
    audience: { humans: [], instanceOwners: [input.ownerUserId] },
    label: "Channel",
    ...(input.self ? { self: input.self } : {}),
    request: () => runtimeJsonRequest(RUNTIME_CHANNEL_MESSAGE_URL, {
      ...input.payload,
      wakeSubscriberInstanceIds: [input.instanceId],
      wakeOnlyTargetedSubscribers: true,
      recipientUserIds: [],
      instances: true,
    }),
    onResponse: makeDeliveryResponseCollector(input.sink, {
      collectWoken: true,
      collectInterrupted: input.collectInterrupted,
      collectConnected: false,
    }),
  });
}

/**
 * Delivers one committed message (or scoped prompt anchored to it) as `work`
 * strictly to a single live Agent Instance without waking any peer sockets or
 * notifying human viewers. Returns whether the targeted socket accepted work.
 */
export async function deliverTargetedAgentWorkMessage(
  env: Env,
  input: {
    readonly channelId: string;
    readonly messageId: string;
    readonly sequence: number;
    readonly body: string;
    readonly from: Record<string, unknown>;
    readonly sentAt: string;
    readonly instanceId: string;
    readonly ownerUserId: string;
    readonly metadata?: Record<string, unknown>;
  },
): Promise<{ readonly delivered: boolean }> {
  const sink = createLiveDeliverySink();
  const baseMetadata = stripCallerWorkTargetMetadata(input.metadata);
  await sendTargetedInstanceWork(env, {
    ownerUserId: input.ownerUserId,
    instanceId: input.instanceId,
    payload: {
      channelId: input.channelId,
      messageId: input.messageId,
      sequence: input.sequence,
      body: input.body,
      from: input.from,
      sentAt: input.sentAt,
      clientMessageId: input.messageId,
      metadata: { ...baseMetadata, [WORK_TARGET_INSTANCE_KEY]: input.instanceId },
    },
    sink,
    collectInterrupted: false,
  });
  return { delivered: sink.workDelivered.has(input.instanceId) };
}

/** The live routing the append of `committed` read, when this request made it; a replay has none. */
export function committedLiveRouting(committed: Record<string, unknown>): LiveRouting | undefined {
  if (committed.containerKind !== undefined && committed.containerKind !== "channel") return undefined;
  return committedRouting.get(committed);
}

/**
 * What waits on `subjectId` across the Space, one row for each Channel they
 * may read that has any. One narrow read answers for the whole Space, however
 * many Channels it holds.
 */
export async function readSpaceAttentionProjection(
  env: Env,
  spaceId: string,
  subjectId: string,
): Promise<Record<string, unknown>[]> {
  const match = /^(user|agent):(.+)$/u.exec(subjectId);
  if (!match) throw new Error("Space attention principal is invalid");
  const principal = { kind: match[1] === "user" ? "user" as const : "agent" as const, id: match[2]! };
  const summaries = await channelCatalogAttention(env, { spaceId, principal });
  return summaries.map((summary) => ({ channelId: String(summary.channelId), subjectId, summary }));
}

async function sealAttachments(
  env: Env,
  channelId: string,
  command: Record<string, unknown>,
): Promise<Record<string, unknown>[]> {
  const senderSnapshot = command.senderSnapshot;
  const actorUserId = typeof command.actorUserId === "string"
    ? command.actorUserId
    : typeof command.authorityRootUserId === "string"
      ? command.authorityRootUserId
      : senderSnapshot && typeof senderSnapshot === "object" && !Array.isArray(senderSnapshot) &&
          typeof (senderSnapshot as Record<string, unknown>).userId === "string"
        ? String((senderSnapshot as Record<string, unknown>).userId)
        : "";
  if (!actorUserId) throw new MessageAuthorityError("invalid_command", 400, "Attachment owner is unavailable");
  return sealMessageAttachments(env, {
    channelId,
    messageId: command.messageId,
    actorUserId,
    attachments: command.attachments,
  });
}

export async function channelMessageHistory(
  env: Env,
  input: {
    channelId: string;
    messageId?: string;
    before?: string;
    beforeSequence?: number;
    afterSequence?: number;
    order?: "sequence" | "position";
    beforePosition?: string;
    beforeMessageId?: string;
    afterPosition?: string;
    afterMessageId?: string;
    limit?: number;
    expandFoldedTo?: number;
    senderKind?: "user" | "agent" | "app";
    principal: AuthorityPrincipal;
  },
): Promise<Record<string, unknown>> {
  return withPostgresMessageRequestScope(env, (scope) => postgresMessageHistory(env, input, scope));
}

const PROMOTE_EDIT_NOTIFY_BACKOFF_MS = [100, 300] as const;

export async function promoteDeferredEditMutationNotify(input: {
  env: Env;
  spaceId: string;
  channelId: string;
  messageId: string;
  entityVersion: number;
  database?: Parameters<typeof setEditMutationNotify>[0];
  write?: typeof setEditMutationNotify;
  writeFallback?: typeof recordEditMutationNotifyFallback;
  sleep?: (ms: number) => Promise<void>;
  reportDiagnostic?: typeof captureServerErrorDiagnostic;
}): Promise<boolean> {
  const write = input.write ?? setEditMutationNotify;
  const writeFallback = input.writeFallback ?? recordEditMutationNotifyFallback;
  const sleep = input.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const report = input.reportDiagnostic ?? captureServerErrorDiagnostic;
  const maxAttempts = PROMOTE_EDIT_NOTIFY_BACKOFF_MS.length + 1;
  const resolveDb = () => input.database ?? createPostgresAuthorityDatabase(input.env, {
    applicationName: "xmatrix-edit-promote-notify",
    statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000,
    lockTimeoutMs: 2_000,
  });
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      await write(resolveDb(), {
        requestId: `edit-promote-notify:${input.messageId}:${input.entityVersion}:a${attempt}`.slice(0, 200),
        spaceId: input.spaceId,
        channelId: input.channelId,
        messageId: input.messageId,
        entityVersion: input.entityVersion,
        notifyAgents: true,
      });
      return true;
    } catch (error) {
      lastError = error;
      if (attempt < PROMOTE_EDIT_NOTIFY_BACKOFF_MS.length) {
        await sleep(PROMOTE_EDIT_NOTIFY_BACKOFF_MS[attempt]!);
      }
    }
  }
  // Inline `UPDATE data.message_mutations` exhausted retries (e.g. row-lock contention).
  // Persist a lock-free durable promotion record in `data.outbox` so `readChannelEditedMessagesSince`
  // still recovers the wake for joining Agents without losing the notification.
  try {
    await writeFallback(resolveDb(), {
      requestId: `edit-promote-fallback:${input.messageId}:${input.entityVersion}`.slice(0, 200),
      spaceId: input.spaceId,
      channelId: input.channelId,
      messageId: input.messageId,
      entityVersion: input.entityVersion,
    });
    return true;
  } catch (fallbackError) {
    report("edit_message.promote_notify_failed", fallbackError, {
      channelId: input.channelId,
      messageId: input.messageId,
      entityVersion: input.entityVersion,
      attempts: maxAttempts,
      primaryError: lastError instanceof Error ? lastError.message : String(lastError),
    });
    return false;
  }
}

export async function channelEditedMessagesSince(
  env: Env,
  input: Parameters<typeof postgresMessageEditedSince>[1],
): ReturnType<typeof postgresMessageEditedSince> {
  return withPostgresMessageRequestScope(env, (scope) => postgresMessageEditedSince(env, input, scope));
}

function recordObject(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

/**
 * Pure selector picking the newest non-recalled prose work block authored by `instanceId`
 * from a chronological (oldest-first) Channel history slice. Ignores channel activities,
 * system facts, read-only connector traces, and pure standalone `@provider:action` commands.
 */
export function selectAgentRunWorkBlockId(
  messages: readonly unknown[],
  instanceId: string,
): string | undefined {
  const targetInstanceId = instanceId.trim();
  if (!targetInstanceId) return undefined;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = recordObject(messages[i]);
    if (!msg) continue;
    const messageId = typeof msg.messageId === "string" ? msg.messageId.trim() : "";
    if (!messageId || msg.recalledAt) continue;
    if (msg.messageKind === CHANNEL_ACTIVITY_MESSAGE_KIND || msg.messageKind === CHANNEL_QUIET_MESSAGE_KIND) continue;
    const from = recordObject(msg.from);
    const senderSnapshot = recordObject(msg.senderSnapshot);
    const msgInstanceId =
      (typeof from?.instanceId === "string" && from.instanceId.trim())
      || (typeof senderSnapshot?.instanceId === "string" && senderSnapshot.instanceId.trim())
      || (typeof msg.senderInstanceId === "string" && msg.senderInstanceId.trim())
      || "";
    if (msgInstanceId !== targetInstanceId) continue;
    const residual = recordObject(msg.messageResidual);
    const appMetadata = recordObject(residual?.appMetadata);
    if (appMetadata?.xmatrixConnectorResultVisibility !== undefined) continue;
    if (appMetadata?.xmatrixProvenance === "system_fact" || appMetadata?.xmatrixActivity !== undefined) continue;
    const body = typeof msg.body === "string" ? msg.body : "";
    if (!body.trim()) continue;
    const invocation = parseConnectorInvocation(body);
    if (invocation && body.slice(invocation.end).trim().length === 0) continue;
    return messageId;
  }
  return undefined;
}

/**
 * Best-effort server-side fallback resolving an Agent Run's latest active prose work block
 * in `channelId` when a subscription or recorded connector read omits an explicit anchor.
 */
export async function inferAgentRunWorkBlockId(
  env: Env,
  input: {
    channelId: string;
    instanceId: string;
    principal: AuthorityPrincipal;
  },
): Promise<string | undefined> {
  if (!input.instanceId.trim()) return undefined;
  try {
    const history = await channelMessageHistory(env, {
      channelId: input.channelId,
      limit: 16,
      senderKind: "agent",
      order: "sequence",
      principal: input.principal,
    });
    return Array.isArray(history.messages)
      ? selectAgentRunWorkBlockId(history.messages, input.instanceId)
      : undefined;
  } catch {
    return undefined;
  }
}

export async function channelMessageOutline(
  env: Env,
  input: {
    channelId: string;
    principal: AuthorityPrincipal;
    limit?: number;
  },
) {
  return withPostgresMessageRequestScope(env, (scope) => postgresMessageOutline(env, input, scope));
}

export async function acknowledgeChannelMessage(
  env: Env,
  channelId: string,
  input: Record<string, unknown>,
  options?: { spaceId?: string },
): Promise<Record<string, unknown>> {
  return postgresMessageAcknowledge(env, channelId, input, options?.spaceId ? { spaceId: options.spaceId } : undefined);
}

export async function publishChannelLiveDelivery(
  env: Env,
  waitUntil: (task: Promise<unknown>) => void,
  channelId: string,
  payload: Omit<Record<string, unknown>, "recipientUserIds">,
  self?: RuntimeLiveDeliverySelf,
  committedRouting?: LiveRouting,
): Promise<void> {
  // Phase 3 container_kind isolation: non-channel blocks (e.g. page blocks)
  // never enter real-time Channel delivery or push notification fanout.
  if (payload.containerKind !== undefined && payload.containerKind !== "channel") return;
  // The append read who it reaches as it committed; only a replay reads it again.
  const routing = committedRouting ?? await withPostgresMessageRequestScope(
    env,
    (scope) => postgresMessageLiveDeliveryRouting(
      env, channelId, String(payload.messageId || ""), scope,
    ),
  );
  const delivered = deliverChannelMessage(env, payload, routing, self);
  // The people this message is addressed to are also reached where no client
  // of theirs is open, whether or not one of their cells could be reached.
  const addressed = routing.recipientNotifications.flatMap((entry) => typeof entry.userId === "string" ? [entry.userId] : []);
  if (addressed.length > 0 && env.PUSH_CONFIG) waitUntil(Promise.resolve().then(async () => {
    const config = pushConfig(env.PUSH_CONFIG), devices = pushDevices(env);
    const notifications = await messagePushNotifications({ channelId, payload, userIds: addressed,
      pages: () => pageTitles(env), allowedOrigins: shareLinkOrigins(env) });
    await Promise.all(notifications.map(({ userIds, notification }) =>
      pushToPeople({ config, devices, userIds, notification })));
  }).catch(() => {
    // Configuration and storage errors can also contain credentials or private
    // query data. Keep the batch diagnostic independent of foreign error text.
    console.error("Push delivery failed");
  }));
  const { interruptedInstances } = await delivered;
  const messageId = typeof payload.messageId === "string" ? payload.messageId.trim() : "";
  if (interruptedInstances.length > 0 && messageId && payload.deliveryKind !== "update") {
    try {
      await recordCommandResult(env, {
        channelId,
        messageId,
        key: "interrupt",
        entry: { interrupts: interruptedInstances },
      });
    } catch (error) {
      console.warn("Interrupt command result recording failed", {
        channelId, messageId, error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

export async function publishChannelMemberRead(
  env: Env,
  input: {
    channelId: string;
    subjectId: string;
    readSequence: number;
    actorUserId: string;
    attention?: import("@xmatrix/protocol").ChannelAttentionSummary;
    freshInkReadState?: import("@xmatrix/protocol").ChannelFreshInkReadState;
    /** When true, only notify the reader's own devices (e.g., Fresh Ink mark-seen without cursor sequence change). */
    viewerOnly?: boolean;
  },
): Promise<boolean> {

  const recipientUserIds = input.viewerOnly
    ? []
    : (await withPostgresMessageRequestScope(
        env,
        (scope) => postgresMessageLiveRecipientUserIds(env, input.channelId, scope),
      )).filter((userId) => userId !== input.actorUserId);
  const readEvent = channelMemberReadEvent(input);
  const attentionEvent = channelAttentionUpdatedEvent(input);
  // The reader is told what now waits on them; everyone else, where they have read to.
  await deliverToAudience({
    env, label: "Channel observable", audience: { humans: [...recipientUserIds, input.actorUserId] },
    request: (share) => runtimeJsonRequest(RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL, {
      recipientUserIds: [share.owner],
      event: share.owner === input.actorUserId ? attentionEvent : readEvent,
    }),
  });
  return true;
}

/**
 * A person decided a card (approved a secret, decided an access request):
 * that answers the wait that card declared on them, and only that one. Their
 * read position does not move. Best effort: the decision already stands, and
 * Done remains.
 */
export async function markCardAnswered(
  env: Env,
  channelId: string,
  messageId: string,
  userId: string,
  options?: { spaceId?: string },
): Promise<void> {
  try {
    const result = await acknowledgeChannelMessage(env, channelId, {
      commandId: `product:acknowledge-message:${channelId}:${userId}:responded:${crypto.randomUUID()}`.slice(0, 200),
      channelId, principal: { kind: "user", id: userId }, sequence: 0, responded: true, respondedMessageId: messageId,
    }, options);
    if (result.responded !== true) return;
    const attention = result.attention && typeof result.attention === "object" && !Array.isArray(result.attention)
      ? result.attention as import("@xmatrix/protocol").ChannelAttentionSummary : undefined;
    await publishChannelMemberRead(env, {
      channelId, subjectId: `user:${userId}`, readSequence: Number(result.ackedSequence), actorUserId: userId,
      ...(attention ? { attention } : {}),
    });
  } catch (error) {
    console.error("Card answered mark failed", {
      channelId, error: error instanceof Error ? error.message : String(error),
    });
  }
}

export function scheduleChannelLiveDelivery(
  env: Env,
  waitUntil: (task: Promise<unknown>) => void,
  channelId: string,
  payload: Omit<Record<string, unknown>, "recipientUserIds">,
  committedRouting?: LiveRouting,
): void {
  const task = publishChannelLiveDelivery(env, waitUntil, channelId, payload, undefined, committedRouting).catch((error: unknown) => {
    console.error("Channel family live delivery failed", {
      channelId,
      error: error instanceof Error ? error.message : String(error),
    });
  });
  waitUntil(task);
}
