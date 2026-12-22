import { publishDocumentCommentsChanged } from "./channel-live-judgment";
import {
  MessageAuthorityError,
  PostgresNornProgramRepository,
  XMATRIX_SYSTEM_AUTHOR_ID,
  type AuthorityDatabase,
  type DatabaseTransaction,
  type MessageLiveRouting,
  type PostgresMessagePlacement,
  type ResolvedMessageWorkTarget,
} from "@xmatrix/db";
import {
  addressesInstance,
  CHANNEL_ACTIVITY_MESSAGE_KIND,
  CHANNEL_ACTIVITY_PROVENANCE,
  CHANNEL_QUIET_MESSAGE_KIND,
  channelInstanceAddress,
  computeEditCursorSpan,
  diffBirthplaceSummonDelta,
  hasBirthplaceDeclarationCandidates,
  isChannelResidentInstance,
  isNonDocumentRuntimeRecord,
  messagePublicationEvidence,
  parseConnectorInvocation,
  parseMessageInteraction,
  plainRecord,
  SYSTEM_ANNOTATION_AUTHOR,
  type BirthplaceLiveInstance,
  type BlockEvaluationTraceRecord,
  type CommandResultInterrupt,
  type ObservabilityEvent,
} from "@xmatrix/protocol";
import { dispatchRegistrationLaunchesAfterMessage, type MessageLaunchRejection } from "./registration-launch-dispatch";
import { blockWorkFields, wakeRestingAgentsForBlockChange, type BlockWorkAudience } from "./unified-block-wake";
import { planDocumentWork as planDocumentWorkPolicy, type DocumentWorkAudienceMode } from "./document-work-dispatch";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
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
  notifyLiveChannelDocumentSessionExternalSync,
  submitLiveChannelBlockExternalEdit,
  syncLiveChannelBlockEdit,
  syncLiveChannelBlockMeta,
} from "./channel-block-session-sync";
import { postBillingNotice } from "./billing-notice";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { channelCatalogAttention } from "./space-reads";
import { runtimeRepository } from "./runtime-repository";
import {
  deliverToAudience,
  RUNTIME_CHANNEL_MESSAGE_URL,
  RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL,
  runtimeJsonRequest,
  type RuntimeAudience,
  type RuntimeLiveDeliverySelf,
} from "./runtime-transport/runtime-principal-delivery";
import { channelAttentionUpdatedEvent, channelMemberReadEvent } from "./product-channel-read-fanout";
import { sealMessageAttachments } from "./postgres-content-authority";
import { shareLinkOrigins } from "./deployment-origins";
import { messagePushNotifications, pageTitles, pushConfig, pushDevices, pushToPeople } from "./push/notify";
import {
  evictCachedMessageRoute,
  postgresBlockHistory,
  postgresBlockUndo,
  postgresListChannelEvaluationTraces,
  postgresMessageAcknowledge,
  postgresMessageAnnotations,
  postgresMessageAppend,
  postgresMessageEditedSince,
  postgresMessageErrorResponse,
  postgresMessageHistory,
  postgresMessageLiveAgentPresence,
  postgresMessageLiveAudience,
  postgresMessageLiveDeliveryRouting,
  postgresMessageLiveRecipientUserIds,
  postgresMessageMove,
  postgresMessageMoves,
  postgresMessageMutation,
  postgresMessageOutline,
  postgresMessageRepairSenderSnapshots,
  postgresMessageRoute,
  postgresMessageUpdateAppFact,
  postgresMessageUpdateSystemNotice,
  postgresMessageUpdateWorkActivity,
  postgresSettleChannelEvaluationTracesForInstance,
  postgresUpsertChannelEvaluationTrace,
  staleChannelRoute,
  withPostgresMessageRequestScope,
  type ChannelEvaluationTraceUpsertInput,
} from "./postgres-message-authority";

export type ChannelMessageResult = { ok: true; payload: Record<string, unknown> } | { ok: false; response: Response };
export type ChannelMessageCommand =
  | "edit-message" | "recall-message" | "delete-message" | "message-reaction"
  | "message-annotation" | "document-comment-annotation" | "message-attachment" | "message-rich-reply-app-metadata";
export type EditRestingWakePlan = BlockWorkAudience;
export type CommittedMessageWorkTarget = Exclude<ResolvedMessageWorkTarget, { mode: "bypass" }>;
type LiveRouting = MessageLiveRouting & { workTarget?: CommittedMessageWorkTarget };
type ScopeArg = Parameters<typeof postgresMessageLiveAudience>[2];
type IdlestInstanceSortable = { id: string; status: string; channelInstanceId?: string; lastSeenAt?: string; connectedAt?: string };
export type EditNotifyInstanceCandidate = IdlestInstanceSortable & {
  agentName: string; channelInstanceId: string; label: string; rest?: string;
  offlineReason?: string; registrationPresentation?: { displayName?: string };
};
export interface CommittedEditPostCommit {
  channelId: string; messageId: string; entityVersion: number; previousBody: string; body: string;
  actorUserId: string; editedAt: string; launchRejections: MessageLaunchRejection[]; wokenInstanceCount: number;
}
export interface GitHubFactUpsertOutcome {
  body: string; appMetadata: Record<string, unknown>; unchanged?: boolean; terminal?: boolean;
}

const committedEditPostCommits = new WeakMap<object, CommittedEditPostCommit>();
const committedEditCursorSpans = new WeakMap<object, { readonly charOffset: number; readonly charEnd: number }>();
const committedRouting = new WeakMap<object, LiveRouting>();
const committedWorkTargets = new WeakMap<object, CommittedMessageWorkTarget>();
const trimStr = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export const committedEditPostCommit = (receipt: Record<string, unknown>) => committedEditPostCommits.get(receipt);
export const committedEditCursorSpan = (receipt: Record<string, unknown>) => committedEditCursorSpans.get(receipt);
export const committedWorkTarget = (committed: Record<string, unknown>) => committedWorkTargets.get(committed);
export function committedLiveRouting(committed: Record<string, unknown>): LiveRouting | undefined {
  return committed.containerKind !== undefined && committed.containerKind !== "channel" ? undefined : committedRouting.get(committed);
}

export async function channelMessageResult(work: () => Promise<Record<string, unknown>>): Promise<ChannelMessageResult> {
  try { return { ok: true, payload: await work() }; }
  catch (error) { return { ok: false, response: postgresMessageErrorResponse(error) }; }
}

export async function channelMessageResponse(work: () => Promise<Record<string, unknown>>, status = 200): Promise<Response> {
  const result = await channelMessageResult(work);
  return result.ok ? Response.json(result.payload, { status, headers: { "cache-control": "private, no-store" } }) : result.response;
}

export function repairAgentSenderSnapshots(env: Env, input: Record<string, unknown>) {
  return withPostgresMessageRequestScope(env, (scope) => postgresMessageRepairSenderSnapshots(env, input, scope));
}

function contentAuthorityFromReceipt(receipt: Record<string, unknown>): { protocolVersion: 1; contentRevision: number } | undefined {
  const rev = receipt.contentRevision;
  return typeof rev === "number" && Number.isSafeInteger(rev) && rev >= 0 ? { protocolVersion: 1, contentRevision: rev } : undefined;
}

function stripFrameCollections(raw: Record<string, unknown>): Record<string, unknown> {
  const { attachments: _a, reactions: _r, annotations: _an, thread: _t, ...message } = raw;
  return message;
}

async function audienceRouting(env: Env, channelId: string, scope: ScopeArg): Promise<LiveRouting> {
  const audience = await postgresMessageLiveAudience(env, channelId, scope);
  return { recipientUserIds: audience.recipientUserIds, recipientNotifications: [], instanceOwnerUserIds: audience.instanceOwnerUserIds };
}

async function broadcastMessageUpdateFrames(
  env: Env, channelId: string, messages: Record<string, unknown>[], label: string, scope: ScopeArg,
  wakeSubscriberInstanceIds?: readonly string[],
  options?: {
    wakeAllLiveAgents?: boolean; attentionTargetInstanceIds?: readonly string[]; fallbackWakeOnZeroWork?: boolean;
    contentAuthority?: { protocolVersion: 1; contentRevision: number }; precomputedRouting?: LiveRouting;
  },
): Promise<string[]> {
  if (messages.length === 0) return [];
  try {
    const finalRouting = options?.precomputedRouting ?? await audienceRouting(env, channelId, scope);
    const woken = new Set<string>();
    const wakeAll = options?.wakeAllLiveAgents === true;
    for (let idx = 0; idx < messages.length; idx += 1) {
      const delivery = await deliverChannelMessage(env, {
        ...stripFrameCollections(messages[idx]!),
        deliveryKind: "update",
        ...(idx === messages.length - 1 && options?.contentAuthority ? { contentAuthority: options.contentAuthority } : {}),
        ...(wakeAll ? { wakeAllLiveAgents: true } : wakeSubscriberInstanceIds?.length ? { wakeSubscriberInstanceIds } : {}),
        ...(options?.attentionTargetInstanceIds !== undefined ? { attentionTargetInstanceIds: options.attentionTargetInstanceIds } : {}),
      }, finalRouting, undefined, { fallbackWakeOnZeroWork: options?.fallbackWakeOnZeroWork === true, scope });
      for (const id of delivery.wokenInstanceIds) woken.add(id);
    }
    return [...woken];
  } catch (error) {
    console.warn(`${label} live update failed`, { channelId, error: error instanceof Error ? error.message : String(error) });
    return [];
  }
}

function editNotifyTimestampMs(value?: string): number {
  const parsed = typeof value === "string" && value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
}

function selectIdlestLiveInstance<T extends IdlestInstanceSortable>(live: readonly T[]): T | null {
  if (live.length === 0) return null;
  return [...live].sort((a, b) => {
    const tierDiff = (a.status === "idle" || a.status === "online" ? 0 : 1) - (b.status === "idle" || b.status === "online" ? 0 : 1);
    if (tierDiff !== 0) return tierDiff;
    const seenDiff = editNotifyTimestampMs(a.lastSeenAt) - editNotifyTimestampMs(b.lastSeenAt);
    if (seenDiff !== 0) return seenDiff;
    const connDiff = editNotifyTimestampMs(a.connectedAt) - editNotifyTimestampMs(b.connectedAt);
    if (connDiff !== 0) return connDiff;
    const [cidA, cidB] = [a.channelInstanceId ?? "", b.channelInstanceId ?? ""];
    const [numA, numB] = [Number(cidA), Number(cidB)];
    const ordDiff = Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB ? numA - numB : cidA.localeCompare(cidB);
    return ordDiff !== 0 ? ordDiff : a.id.localeCompare(b.id);
  })[0] ?? null;
}

type EditMentionScope = ReturnType<typeof effectiveEditMentionScope>;

function editWorkAudience(
  scope: EditMentionScope | undefined, instances: readonly EditNotifyInstanceCandidate[], liveAudience: DocumentWorkAudienceMode,
): BlockWorkAudience {
  if (!scope || liveAudience === "none") return { mode: "none" };
  if (liveAudience === "all_eligible") return { mode: "all" };
  const ids = instances.filter((r) => addressesInstance(scope.body, channelInstanceAddress(r))).map((r) => r.id);
  return ids.length ? { mode: "targets", instanceIds: [...new Set(ids)] } : { mode: "none" };
}

function liveEditTargets(audience: BlockWorkAudience, instances: readonly EditNotifyInstanceCandidate[], exclude?: string) {
  if (audience.mode === "none") return [];
  const targets = audience.mode === "targets" ? new Set(audience.instanceIds) : undefined;
  return [...new Set(
    instances
      .filter((r) => r.id !== exclude && r.status !== "offline" && !r.offlineReason?.trim() && (!targets || targets.has(r.id)))
      .map((r) => r.id),
  )];
}

export function selectRestingWakePlanFromScope(
  instanceRecords: readonly EditNotifyInstanceCandidate[],
  scope: {
    readonly hasBroadcast: boolean; readonly hasExact: boolean;
    readonly hasNewInstanceSummon: boolean; readonly matchesRecord: (r: EditNotifyInstanceCandidate) => boolean;
  },
): EditRestingWakePlan {
  if (scope.hasBroadcast || (!scope.hasExact && !scope.hasNewInstanceSummon)) return { mode: "all" };
  const instanceIds = instanceRecords
    .filter((r) => r.status === "offline" && (r.rest === "sleeping" || r.rest === "interrupted") && scope.matchesRecord(r))
    .map((r) => r.id);
  return instanceIds.length ? { mode: "targets", instanceIds } : { mode: "none" };
}

export function allowsRestingWake(body: string): boolean {
  const i = parseMessageInteraction(body);
  return !i.refused && !i.stop && !i.interrupt && !i.blockRevision && !i.controls.length
    && !i.collaborators.wholeMessage && !i.reborn.length && !i.handoff.length;
}

export function planDocumentWork(
  scope: EditMentionScope | undefined,
  instances: readonly EditNotifyInstanceCandidate[],
  options: {
    body: string; explicitOnly?: boolean; excludeInstanceId?: string;
    surface?: "channel_edit" | "channel_comment"; actorKind?: "user" | "agent";
    isCrystallize?: boolean; crossSourceRestricted?: boolean;
  },
) {
  const policy = planDocumentWorkPolicy({
    surface: options.surface ?? "channel_edit",
    actorKind: options.actorKind ?? (options.explicitOnly ? "agent" : "user"),
    isCrystallize: options.isCrystallize,
    isLifecycleControl: !allowsRestingWake(options.body),
    hasBroadcast: scope?.hasBroadcast === true,
    hasExactTarget: scope?.hasExact === true,
    hasNewSummon: false,
    crossSourceRestricted: options.crossSourceRestricted,
  });
  const audience = editWorkAudience(scope, instances, policy.liveAudience);
  const targets = audience.mode === "targets" ? new Set(audience.instanceIds) : undefined;
  const liveIds = liveEditTargets(audience, instances, options.excludeInstanceId);
  const resting: BlockWorkAudience = audience.mode === "none" || policy.restingAudience === "none"
    ? { mode: "none" }
    : selectRestingWakePlanFromScope(instances, {
        hasBroadcast: scope?.hasBroadcast === true, hasExact: !!targets, hasNewInstanceSummon: false,
        matchesRecord: (r) => targets?.has(r.id) === true,
      });
  return {
    policy, audience, resting, liveIds,
    live: { wakeAllLiveAgents: audience.mode === "all", ...(!scope?.hasBroadcast ? { attentionTargetInstanceIds: targets ? liveIds : [] } : {}) },
  };
}

export async function deliverDocumentWork(
  env: Env,
  event: { channelId: string; messageId: string; entityVersion: number; body: string; actorUserId?: string },
  plan: ReturnType<typeof planDocumentWork>,
  publish: (live: typeof plan.live, targets: readonly string[]) => Promise<string[]>,
): Promise<string[]> {
  const live = await publish(plan.live, plan.live.wakeAllLiveAgents ? [] : plan.liveIds).catch((error: unknown) => {
    console.warn("Document live delivery failed", {
      channelId: event.channelId, messageId: event.messageId, error: error instanceof Error ? error.name : "unknown",
    });
    return [];
  });
  if (plan.resting.mode === "none" || !event.messageId) return live;
  const resumed = await wakeRestingAgentsForBlockChange(env, { ...event, plan: plan.resting, wokenLiveInstanceIds: live });
  return [...new Set([...live, ...resumed])];
}

function createLazyPresence(env: Env, channelId: string, scope: ScopeArg, initial?: Awaited<ReturnType<typeof resolveEditPresence>>) {
  let presence = initial;
  let pending: Promise<typeof presence> | null = null;
  return () => {
    if (presence !== undefined) return Promise.resolve(presence);
    pending ??= resolveEditPresence(env, channelId, scope).then((resolved) => (presence = resolved));
    return pending;
  };
}

async function resolveEditPresence(env: Env, channelId: string, scope: ScopeArg) {
  return postgresMessageLiveAgentPresence(env, channelId, scope).catch(() => undefined);
}

async function dispatchEditAddedSummons(
  env: Env,
  input: {
    readonly channelId: string; readonly messageId: string; readonly entityVersion: number;
    readonly prevBody: string; readonly editedBody: string; readonly actorUserId: string;
    readonly newSummons: readonly string[]; readonly ensurePresence: () => Promise<Awaited<ReturnType<typeof resolveEditPresence>>>;
  },
): Promise<MessageLaunchRejection[]> {
  let launchableSummons: readonly string[] = input.newSummons;
  if (hasBirthplaceDeclarationCandidates(input.prevBody)) {
    const born = await runtimeRepository(env).listBirthplaceInstances({
      requestId: `edit-birthplace-check:${input.messageId}:${input.entityVersion}`.slice(0, 200),
      channelId: input.channelId, sourceMessageId: input.messageId,
    }).catch(() => []);
    if (born.length > 0) {
      const liveById = new Map(
        ((await input.ensurePresence())?.instanceRecords ?? []).filter(isChannelResidentInstance).map((r) => [r.id, r] as const),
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
        const { modifiedSummonTexts } = diffBirthplaceSummonDelta(input.prevBody, input.editedBody, liveBorn);
        if (modifiedSummonTexts.length > 0) {
          const modifiedCounts = new Map<string, number>();
          for (const text of modifiedSummonTexts) {
            const key = text.trim().toLowerCase();
            if (key) modifiedCounts.set(key, (modifiedCounts.get(key) ?? 0) + 1);
          }
          launchableSummons = input.newSummons.filter((summonText) => {
            const key = summonText.trim().toLowerCase();
            const skip = modifiedCounts.get(key) ?? 0;
            if (skip > 0) {
              modifiedCounts.set(key, skip - 1);
              return false;
            }
            return true;
          });
        }
      }
    }
  }
  if (launchableSummons.length === 0) return [];
  const dispatched = await dispatchRegistrationLaunchesAfterMessage({
    env, channelId: input.channelId, messageId: input.messageId, body: input.editedBody,
    actorUserId: input.actorUserId, sourceRevision: input.entityVersion, allowedSummonTexts: [...launchableSummons],
  }).catch((error: unknown) => {
    captureServerErrorDiagnostic("edit_message.agent_launch_dispatch", error, { channelId: input.channelId, messageId: input.messageId });
    return undefined;
  });
  return dispatched?.rejected ? [...dispatched.rejected] : [];
}

async function maybeFanoutEditedChannelBlock(
  env: Env, fanoutSpaceId: unknown, message: Record<string, unknown>, tombstone?: "recalled" | "deleted", fallbackAt?: unknown,
): Promise<void> {
  if (!mayBlockPlacementsBeEnabled(env) || typeof fanoutSpaceId !== "string") return;
  if (typeof message.messageId !== "string" || typeof message.entityVersion !== "number") return;
  const updatedAt = typeof message.editedAt === "string" ? message.editedAt
    : typeof fallbackAt === "string" ? fallbackAt : new Date().toISOString();
  await fanoutBlockUpdatedToNonHomeContainers(env, {
    spaceId: fanoutSpaceId, blockId: message.messageId, entityVersion: message.entityVersion,
    ...(!tombstone && typeof message.body === "string" ? { body: message.body } : {}),
    ...(tombstone ? { tombstone } : {}), updatedAt,
  }).catch(() => undefined);
}

async function finalizeEditedBlocks(
  env: Env,
  input: {
    readonly channelId: string;
    readonly fanoutSpaceId: unknown;
    readonly edits: readonly { message: Record<string, unknown>; previousBody: string; aboutPrevBody?: string; allowPostCommit: boolean }[];
    readonly tombstones?: readonly Record<string, unknown>[];
    readonly committedAt?: unknown;
    readonly actorUserId?: string;
    readonly wokenCountFor: (messageId: string) => number;
    readonly ensurePresence: () => Promise<Awaited<ReturnType<typeof resolveEditPresence>>>;
    readonly skipLaunchDispatch?: boolean;
    readonly skipYjsSync?: boolean;
    readonly aboutOpName: string;
  },
): Promise<CommittedEditPostCommit[]> {
  const postTasks: Promise<unknown>[] = [];
  const editPostCommits: CommittedEditPostCommit[] = [];
  let aboutKind: "first_message_edit" | "edit" | undefined;
  let aboutMessageId: string | undefined;

  for (const { message, previousBody, aboutPrevBody, allowPostCommit } of input.edits) {
    postTasks.push(maybeFanoutEditedChannelBlock(env, input.fanoutSpaceId, message));
    if (!input.skipYjsSync) postTasks.push(syncEditedChannelBlockToYjs(env, input.channelId, message, input.actorUserId));
    const seq = typeof message.sequence === "number" ? message.sequence : undefined;
    const body = typeof message.body === "string" ? message.body : "";
    if (isSubstantiveChannelEdit({ previousBody: aboutPrevBody ?? previousBody, nextBody: body, sequence: seq })) {
      aboutKind = seq === 1 ? "first_message_edit" : (aboutKind ?? "edit");
      aboutMessageId ??= typeof message.messageId === "string" ? message.messageId : undefined;
    }
    if (allowPostCommit && input.actorUserId && typeof message.messageId === "string") {
      const entityVersion = typeof message.entityVersion === "number" ? message.entityVersion : 1;
      const newSummons = addedSummonTexts(previousBody, body);
      const entry: CommittedEditPostCommit = {
        channelId: input.channelId, messageId: message.messageId, entityVersion, previousBody, body,
        actorUserId: input.actorUserId,
        editedAt: typeof message.editedAt === "string" ? message.editedAt : new Date().toISOString(),
        launchRejections: [], wokenInstanceCount: input.wokenCountFor(message.messageId),
      };
      editPostCommits.push(entry);
      if (!input.skipLaunchDispatch && newSummons.length > 0) {
        postTasks.push(dispatchEditAddedSummons(env, {
          channelId: input.channelId, messageId: message.messageId, entityVersion,
          prevBody: previousBody, editedBody: body, actorUserId: input.actorUserId, newSummons, ensurePresence: input.ensurePresence,
        }).then((rejected) => { if (rejected.length > 0) entry.launchRejections.push(...rejected); }));
      }
    }
  }
  if (aboutKind) {
    postTasks.push(scheduleChannelAbout(env, {
      channelId: input.channelId,
      ...(typeof input.fanoutSpaceId === "string" && input.fanoutSpaceId ? { spaceId: input.fanoutSpaceId } : {}),
      event: { kind: aboutKind },
    }).catch((error: unknown) => {
      captureServerErrorDiagnostic(input.aboutOpName, error, {
        channelId: input.channelId, ...(aboutMessageId ? { messageId: aboutMessageId } : {}),
      });
    }));
  }
  for (const tombstone of input.tombstones ?? []) {
    postTasks.push(maybeFanoutEditedChannelBlock(env, input.fanoutSpaceId, tombstone, "recalled", input.committedAt));
    if (typeof tombstone.messageId === "string") {
      postTasks.push(closeLiveChannelBlockSession(env, { channelId: input.channelId, blockId: tombstone.messageId, reason: "recalled" }));
    }
  }
  if (input.edits.length > 0 || (input.tombstones?.length ?? 0) > 0) {
    postTasks.push(notifyLiveChannelDocumentSessionExternalSync(env, input.channelId));
  }
  if (postTasks.length > 0) await Promise.all(postTasks);
  return editPostCommits;
}

async function runBgOrAwait(scheduleBackground: ((task: Promise<unknown>) => void) | undefined, task: Promise<unknown>): Promise<void> {
  if (scheduleBackground) scheduleBackground(task);
  else await task;
}

export async function channelMessageCommand(
  env: Env, channelId: string, family: ChannelMessageCommand, input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const isTombstoneCommand = family === "delete-message" || family === "recall-message";
  const editWriteRoute = family === "edit-message"
    ? blockSessionWriteRoute({
        hasLiveEditors: Boolean(env.RELAY_PAGE_SESSION), skipYjsSync: input.skipYjsSync === true,
        isTombstone: isTombstoneCommand, hasExpectedVersion: input.expectedEntityVersion !== undefined,
      })
    : "direct_pg";
  const shouldRouteEditThroughDo = editWriteRoute === "route_through_do"
    || (input.expectedEntityVersion !== undefined && input.skipYjsSync !== true && Boolean(env.RELAY_PAGE_SESSION));
  if (family === "edit-message" && typeof input.messageId === "string" && typeof input.body === "string" && shouldRouteEditThroughDo) {
    const actorSnapshot = plainRecord(input.actorSnapshot);
    const principal = plainRecord(input.principal);
    const authorLabel = trimStr(actorSnapshot?.label) || trimStr(actorSnapshot?.agentName) || "external";
    const authorId = principal?.kind === "user" && typeof principal.id === "string" && principal.id ? principal.id : undefined;
    const routed = await submitLiveChannelBlockExternalEdit(env, {
      channelId, blockId: input.messageId, authorLabel, ...(authorId ? { authorId } : {}), command: input,
    });
    if (routed.handled) {
      if ("error" in routed) {
        throw new MessageAuthorityError(
          routed.error.code, routed.error.status, routed.error.message, routed.error.retryable === true,
          typeof routed.error.detail === "string" ? routed.error.detail : undefined, routed.error.details,
        );
      }
      const nextBody = typeof routed.receipt.body === "string" ? routed.receipt.body : input.body;
      const routedPrevBody = typeof input.diffPreviousBody === "string" ? input.diffPreviousBody
        : typeof input.baseBody === "string" ? input.baseBody : undefined;
      committedEditCursorSpans.set(routed.receipt, computeEditCursorSpan(routedPrevBody, nextBody));
      return routed.receipt;
    }
  }
  return withPostgresMessageRequestScope(env, async (scope) => {
    const command = family === "message-attachment" && input.action !== "remove"
      ? { ...input, sealedAttachments: await sealAttachments(env, channelId, input) } : input;
    const result = await postgresMessageMutation(env, family, command, scope);
    const {
      tombstoneMessage, editedMessage, reanchoredCommentMessages, movedComments,
      fanoutSpaceId, previousBody, editRouting, liveRouting, ...receipt
    } = result;

    const edited = family === "edit-message" ? plainRecord(editedMessage) : undefined;
    if (edited) {
      const editMentionScope = editRouting as EditMentionScope | undefined;
      const principal = plainRecord(input.principal);
      const actorUserId = principal?.kind === "user" && typeof principal.id === "string" ? principal.id : undefined;
      const editingAgentInstanceId = principal?.kind === "agent" ? trimStr(plainRecord(edited.editedBy)?.instanceId) : undefined;
      const editedBody = typeof edited.body === "string" ? edited.body : "";
      const storedPrevBody = typeof previousBody === "string" ? previousBody : "";
      const prevBody = typeof edited.previousBody === "string" ? edited.previousBody : storedPrevBody;
      const initialPresence = editMentionScope?.hasExact && !editMentionScope.hasBroadcast ? await resolveEditPresence(env, channelId, scope) : undefined;
      const ensurePresence = createLazyPresence(env, channelId, scope, initialPresence);
      const plan = planDocumentWork(editMentionScope, initialPresence?.instanceRecords ?? [], { body: editedBody, excludeInstanceId: editingAgentInstanceId });
      const precomputedRouting = isLiveRouting(liveRouting) ? liveRouting : undefined;
      const contentAuthority = contentAuthorityFromReceipt(receipt);
      const wokenInstanceIds = await deliverDocumentWork(env, {
        channelId, messageId: typeof edited.messageId === "string" ? edited.messageId : "",
        entityVersion: Number(edited.entityVersion), body: editedBody, actorUserId,
      }, plan, (live, targets) => broadcastMessageUpdateFrames(env, channelId, [edited], "Message edit", scope, targets, {
        ...live, contentAuthority, ...(precomputedRouting ? { precomputedRouting } : {}),
      }));
      if (movedComments) await publishDocumentCommentsChanged(env, channelId);
      if (Array.isArray(reanchoredCommentMessages) && reanchoredCommentMessages.length > 0) {
        await broadcastMessageUpdateFrames(
          env, channelId, reanchoredCommentMessages as Record<string, unknown>[], "Inline comment reanchor", scope, [],
          { wakeAllLiveAgents: false, attentionTargetInstanceIds: [], contentAuthority, ...(precomputedRouting ? { precomputedRouting } : {}) },
        );
      }
      const [postCommit] = await finalizeEditedBlocks(env, {
        channelId, fanoutSpaceId, actorUserId, ensurePresence,
        edits: [{ message: edited, previousBody: prevBody, aboutPrevBody: storedPrevBody, allowPostCommit: Boolean(editMentionScope) }],
        wokenCountFor: () => wokenInstanceIds.length,
        skipLaunchDispatch: input.skipLaunchDispatch === true,
        skipYjsSync: input.skipYjsSync === true,
        aboutOpName: "edit_message.channel_about_schedule",
      });
      const editReceipt = editMentionScope ? { ...receipt, body: editedBody, wokenInstanceIds } : { ...receipt, body: editedBody };
      committedEditCursorSpans.set(editReceipt, computeEditCursorSpan(prevBody, editedBody));
      if (postCommit) committedEditPostCommits.set(editReceipt, postCommit);
      return editReceipt;
    }

    if (isTombstoneCommand) {
      const tombstone = plainRecord(tombstoneMessage);
      if (!tombstone) throw new Error("PostgreSQL tombstone delivery evidence is unavailable");
      const contentAuthority = contentAuthorityFromReceipt(receipt);
      await deliverChannelMessage(env, { ...tombstone, deliveryKind: "update", ...(contentAuthority ? { contentAuthority } : {}) },
        await audienceRouting(env, channelId, scope));
      const reason = family === "delete-message" ? "deleted" : "recalled";
      await maybeFanoutEditedChannelBlock(env, fanoutSpaceId, tombstone, reason, receipt.committedAt);
      if (typeof tombstone.messageId === "string" && input.skipYjsSync !== true) {
        await closeLiveChannelBlockSession(env, { channelId, blockId: tombstone.messageId, reason });
      }
      await notifyLiveChannelDocumentSessionExternalSync(env, channelId);
    }

    if (
      (family === "message-attachment" || family === "message-reaction" || family === "message-annotation"
        || family === "document-comment-annotation" || family === "message-rich-reply-app-metadata")
      && typeof receipt.messageId === "string" && input.skipYjsSync !== true
    ) {
      await syncLiveChannelBlockMeta(env, {
        channelId, blockId: receipt.messageId,
        ...(typeof receipt.entityVersion === "number" ? { entityVersion: receipt.entityVersion } : {}),
        ...(family === "message-attachment" && Array.isArray(receipt.attachments) ? { hasAttachments: receipt.attachments.length > 0 } : {}),
      });
    }
    return receipt;
  });
}

function syncEditedChannelBlockToYjs(env: Env, channelId: string, edited: Record<string, unknown>, actorUserId?: string): Promise<void> {
  if (typeof edited.messageId !== "string" || typeof edited.entityVersion !== "number" || typeof edited.body !== "string") {
    return Promise.resolve();
  }
  const editedBy = plainRecord(edited.editedBy);
  const from = plainRecord(edited.from);
  const authorLabel = (typeof editedBy?.label === "string" && editedBy.label)
    || (typeof from?.label === "string" && from.label)
    || (typeof from?.agentName === "string" && from.agentName) || "external";
  const authorId = actorUserId
    || (typeof editedBy?.userId === "string" && editedBy.userId)
    || (typeof from?.userId === "string" && from.userId) || undefined;
  return syncLiveChannelBlockEdit(env, {
    channelId, blockId: edited.messageId, entityVersion: edited.entityVersion, body: edited.body, authorLabel,
    ...(authorId ? { authorId } : {}),
    ...(Array.isArray(edited.attachments) ? { hasAttachments: edited.attachments.length > 0 } : {}),
  });
}

export async function deliverDocumentPatchBatchSideEffects(
  env: Env, channelId: string, result: Record<string, unknown>, principal: AuthorityPrincipal, scope: ScopeArg,
  options?: { readonly skipLaunchDispatch?: boolean },
): Promise<{
  readonly receipt: Record<string, unknown>;
  readonly editedMessages: { message: Record<string, unknown>; previousBody: string }[];
  readonly tombstoneMessages: Record<string, unknown>[];
  readonly wokenInstanceIds: string[];
  readonly editPostCommits: CommittedEditPostCommit[];
}> {
  const { editedMessages, tombstoneMessages, reanchoredCommentMessages, fanoutSpaceId, liveRouting, ...receipt } = result;
  const edits = Array.isArray(editedMessages) ? editedMessages as { message: Record<string, unknown>; previousBody: string }[] : [];
  const tombstones = Array.isArray(tombstoneMessages) ? tombstoneMessages as Record<string, unknown>[] : [];
  const reanchoredComments = Array.isArray(reanchoredCommentMessages) ? reanchoredCommentMessages as Record<string, unknown>[] : [];
  const actorUserId = principal.kind === "user" ? principal.id : undefined;
  const precomputedRouting = isLiveRouting(liveRouting) ? liveRouting : undefined;
  const updates = [
    ...edits.map(({ message, previousBody }) => {
      const changed = typeof message.body === "string" && message.body !== previousBody;
      return { message: changed ? { ...message, previousBody } : message, routing: changed ? effectiveEditMentionScope(message, previousBody) : undefined };
    }),
    ...[...tombstones, ...reanchoredComments].map((message) => ({ message, routing: undefined })),
  ];
  const initialPresence = updates.some(({ routing }) => routing?.hasExact && !routing.hasBroadcast)
    ? await resolveEditPresence(env, channelId, scope) : undefined;
  const ensurePresence = createLazyPresence(env, channelId, scope, initialPresence);
  const wokenByMessageId = new Map<string, Set<string>>();
  const allWoken = new Set<string>();
  for (const [idx, { message, routing }] of updates.entries()) {
    const body = typeof message.body === "string" ? message.body : "";
    const plan = planDocumentWork(routing, initialPresence?.instanceRecords ?? [], { body });
    const delivered = await deliverDocumentWork(env, {
      channelId, messageId: typeof message.messageId === "string" ? message.messageId : "",
      entityVersion: Number(message.entityVersion), body, actorUserId,
    }, plan, (live, targets) => broadcastMessageUpdateFrames(env, channelId, [message], "Document patch", scope, targets, {
      ...live,
      ...(idx === updates.length - 1 ? { contentAuthority: contentAuthorityFromReceipt(receipt) } : {}),
      ...(precomputedRouting ? { precomputedRouting } : {}),
    }));
    if (typeof message.messageId === "string" && delivered.length > 0) {
      let bucket = wokenByMessageId.get(message.messageId);
      if (!bucket) wokenByMessageId.set(message.messageId, (bucket = new Set()));
      for (const id of delivered) { bucket.add(id); allWoken.add(id); }
    }
  }
  const editPostCommits = await finalizeEditedBlocks(env, {
    channelId, fanoutSpaceId, actorUserId, ensurePresence, tombstones, committedAt: receipt.committedAt,
    edits: edits.map(({ message, previousBody }) => ({
      message, previousBody, allowPostCommit: typeof message.body === "string" && message.body !== previousBody,
    })),
    wokenCountFor: (id) => wokenByMessageId.get(id)?.size ?? 0,
    skipLaunchDispatch: options?.skipLaunchDispatch === true,
    aboutOpName: "document_patch.channel_about_schedule",
  });
  return { receipt, editedMessages: edits, tombstoneMessages: tombstones, wokenInstanceIds: [...allWoken], editPostCommits };
}

export async function channelMessageMove(
  env: Env, channelId: string, kind: "move-message" | "revert-message-move", input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  return withPostgresMessageRequestScope(env, async (scope) => {
    const { movedMessage, movedChildren, ...receipt } = await postgresMessageMove(env, kind, input, scope);
    const updates = [
      ...(plainRecord(movedMessage) ? [plainRecord(movedMessage)!] : []),
      ...(Array.isArray(movedChildren) ? movedChildren.map(plainRecord).filter((c): c is Record<string, unknown> => Boolean(c)) : []),
    ];
    await Promise.all([
      broadcastMessageUpdateFrames(env, channelId, updates, "Message move", scope, undefined, { contentAuthority: contentAuthorityFromReceipt(receipt) }),
      ...updates.map((m) => typeof m.messageId === "string" && typeof m.entityVersion === "number"
        ? syncLiveChannelBlockMeta(env, { channelId, blockId: m.messageId, entityVersion: m.entityVersion }) : Promise.resolve()),
      notifyLiveChannelDocumentSessionExternalSync(env, channelId),
    ]);
    return { ...receipt, ...(movedMessage ? { message: movedMessage } : {}) };
  });
}

export const channelMessageMoves = (env: Env, input: Parameters<typeof postgresMessageMoves>[1]) =>
  withPostgresMessageRequestScope(env, (scope) => postgresMessageMoves(env, input, scope));

export const channelBlockHistory = (env: Env, input: Parameters<typeof postgresBlockHistory>[1]) =>
  withPostgresMessageRequestScope(env, (scope) => postgresBlockHistory(env, input, scope));

export async function channelBlockUndo(env: Env, channelId: string, input: Parameters<typeof postgresBlockUndo>[1]): Promise<Record<string, unknown>> {
  return withPostgresMessageRequestScope(env, async (scope) => {
    const { restoredMessage, fanoutSpaceId, ...receipt } = await postgresBlockUndo(env, input, scope);
    const restored = plainRecord(restoredMessage);
    if (restored) {
      await Promise.all([
        broadcastMessageUpdateFrames(env, channelId, [restored], "Block undo", scope, undefined, { contentAuthority: contentAuthorityFromReceipt(receipt) }),
        maybeFanoutEditedChannelBlock(env, fanoutSpaceId, restored),
        syncEditedChannelBlockToYjs(env, channelId, restored, undefined),
        notifyLiveChannelDocumentSessionExternalSync(env, channelId),
      ]);
    }
    return { ...receipt, ...(restored ? { message: restored } : {}) };
  });
}

function updateAndDeliverRelayMessage(
  env: Env, channelId: string, label: string, scheduleBackground: ((task: Promise<unknown>) => void) | undefined,
  run: (scope: ScopeArg) => Promise<Record<string, unknown> | null>,
): Promise<Record<string, unknown> | null> {
  return withPostgresMessageRequestScope(env, async (scope) => {
    const result = await run(scope);
    if (!result) return null;
    const { editedMessage, ...receipt } = result;
    const edited = plainRecord(editedMessage);
    if (edited) {
      try {
        const recipientUserIds = await postgresMessageLiveRecipientUserIds(env, channelId, scope);
        const contentAuthority = contentAuthorityFromReceipt(receipt);
        const broadcast = Promise.all([
          deliverChannelMessage(env, {
            ...stripFrameCollections(edited), deliveryKind: "update", ...(contentAuthority ? { contentAuthority } : {}),
          }, { recipientUserIds, recipientNotifications: [], instanceOwnerUserIds: [] }).catch((error: unknown) => {
            console.warn(`${label} live update failed`, { channelId, error: error instanceof Error ? error.message : String(error) });
          }),
          syncEditedChannelBlockToYjs(env, channelId, edited, undefined),
          notifyLiveChannelDocumentSessionExternalSync(env, channelId),
        ]);
        await runBgOrAwait(scheduleBackground, broadcast);
      } catch (error) {
        console.warn(`${label} live audience lookup failed`, { channelId, error: error instanceof Error ? error.message : String(error) });
      }
    }
    return receipt;
  });
}

export function updateChannelWorkActivity(
  env: Env, channelId: string, input: Omit<Parameters<typeof postgresMessageUpdateWorkActivity>[1], "channelId">,
  scheduleBackground?: (task: Promise<unknown>) => void,
) {
  return updateAndDeliverRelayMessage(env, channelId, "Work activity", scheduleBackground,
    (scope) => postgresMessageUpdateWorkActivity(env, { ...input, channelId }, scope));
}

export function updateChannelSystemNotice(
  env: Env, channelId: string, input: Omit<Parameters<typeof postgresMessageUpdateSystemNotice>[1], "channelId">,
  scheduleBackground?: (task: Promise<unknown>) => void,
) {
  return updateAndDeliverRelayMessage(env, channelId, "System notice", scheduleBackground,
    (scope) => postgresMessageUpdateSystemNotice(env, { ...input, channelId }, scope));
}

async function publishChannelEvaluationTraceUpdates(env: Env, channelId: string, traces: readonly BlockEvaluationTraceRecord[]): Promise<void> {
  if (traces.length === 0) return;
  const recipientUserIds = await withPostgresMessageRequestScope(env, (scope) => postgresMessageLiveRecipientUserIds(env, channelId, scope));
  if (recipientUserIds.length === 0) return;
  await Promise.all(traces.map((trace) => {
    const event: ObservabilityEvent = {
      id: crypto.randomUUID(), type: "channel_evaluation_trace_updated", workspaceUserId: SYSTEM_ANNOTATION_AUTHOR,
      channelId, metadata: { trace }, timestamp: trace.updatedAt,
    };
    return deliverToAudience({
      env, label: "Channel evaluation trace", audience: { humans: recipientUserIds },
      request: (share) => runtimeJsonRequest(RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL, { recipientUserIds: [share.owner], event }),
    });
  }));
}

function broadcastEvaluationTraces(
  env: Env, channelId: string, traces: readonly BlockEvaluationTraceRecord[],
  scheduleBackground: ((task: Promise<unknown>) => void) | undefined, warnLabel: string, extra: Record<string, unknown>,
) {
  if (traces.length === 0) return Promise.resolve();
  return runBgOrAwait(scheduleBackground, publishChannelEvaluationTraceUpdates(env, channelId, traces).catch((error: unknown) => {
    console.warn(warnLabel, { channelId, ...extra, error: error instanceof Error ? error.message : String(error) });
  }));
}

export async function upsertChannelEvaluationTrace(
  env: Env, channelId: string, input: Omit<ChannelEvaluationTraceUpsertInput, "channelId">,
  scheduleBackground?: (task: Promise<unknown>) => void,
): Promise<BlockEvaluationTraceRecord> {
  const { trace, settledStale } = await withPostgresMessageRequestScope(
    env, (scope) => postgresUpsertChannelEvaluationTrace(env, { ...input, channelId }, scope),
  );
  await broadcastEvaluationTraces(env, channelId, [...settledStale, trace], scheduleBackground,
    "Channel evaluation trace broadcast failed", { evaluationId: trace.evaluationId });
  return trace;
}

export async function settleChannelEvaluationTracesForInstance(
  env: Env, channelId: string, input: Omit<Parameters<typeof postgresSettleChannelEvaluationTracesForInstance>[1], "channelId">,
  scheduleBackground?: (task: Promise<unknown>) => void,
): Promise<BlockEvaluationTraceRecord[]> {
  const settled = await withPostgresMessageRequestScope(
    env, (scope) => postgresSettleChannelEvaluationTracesForInstance(env, { ...input, channelId }, scope),
  );
  await broadcastEvaluationTraces(env, channelId, settled, scheduleBackground,
    "Settled evaluation trace broadcast failed", { actorInstanceId: input.actorInstanceId });
  return settled;
}

export const channelEvaluationTraces = (env: Env, input: { channelId: string; principal: AuthorityPrincipal; limit?: number }) =>
  withPostgresMessageRequestScope(env, (scope) => postgresListChannelEvaluationTraces(env, input, scope));

const MAX_GITHUB_FACT_UPSERT_ATTEMPTS = 3;

function githubFactAttemptCommandId(commandId: string, attempt: number): string {
  const base = commandId.slice(0, 200);
  if (attempt === 0) return base;
  const suffix = `:r${attempt}`;
  return `${base.slice(0, 200 - suffix.length)}${suffix}`;
}

export async function upsertChannelAppFact<TMerge extends GitHubFactUpsertOutcome>(
  env: Env,
  input: {
    commandId: string; channelId: string; messageId: string; appAuthorId?: string; xmatrixAuthor?: true;
    principal: AuthorityPrincipal; subscriberInstanceIds?: readonly string[]; includeActivityProvenance?: boolean;
    scheduleAbout?: boolean; restingWakePrompt?: string; updateOnly?: boolean; underMessageId?: string; afterMessageId?: string;
    merge: (existingMetadata: Record<string, unknown> | undefined) => TMerge;
  },
): Promise<{
  ok: true; mode: "appended" | "edited" | "unchanged"; messageId: string;
  outcome: TMerge; wokenLiveInstanceIds: string[]; wokenInstanceIds: string[];
}> {
  const { channelId, messageId, appAuthorId, xmatrixAuthor, principal, includeActivityProvenance = true, scheduleAbout = true } = input;
  const authorLogId = xmatrixAuthor ? XMATRIX_SYSTEM_AUTHOR_ID : (appAuthorId ?? "github");
  const subscribers = [...new Set(input.subscriberInstanceIds?.map((id) => id.trim()).filter(Boolean))];
  const workFor = (outcome: TMerge): BlockWorkAudience =>
    !outcome.terminal ? { mode: "none" } : subscribers.length ? { mode: "targets", instanceIds: subscribers } : { mode: "all" };
  const unchangedResult = (outcome: TMerge) => ({
    ok: true as const, mode: "unchanged" as const, messageId, outcome, wokenLiveInstanceIds: [] as string[], wokenInstanceIds: [] as string[],
  });
  const finishFactDelivery = async (
    mode: "edited" | "appended", outcome: TMerge, receipt: Record<string, unknown>, plan: BlockWorkAudience,
    wokenLiveInstanceIds: string[], aboutEvent?: { kind: "edit" | "first_message" | "new_message" },
  ) => {
    const resting = await wakeRestingAgentsForBlockChange(env, {
      channelId, messageId, entityVersion: Number(receipt.entityVersion ?? 1),
      body: input.restingWakePrompt ?? outcome.body, plan, wokenLiveInstanceIds,
    });
    if (scheduleAbout && aboutEvent && (!includeActivityProvenance || Boolean(outcome.terminal))) {
      await scheduleChannelAbout(env, { channelId, event: aboutEvent }).catch(() => undefined);
    }
    return { ok: true as const, mode, messageId, outcome, wokenLiveInstanceIds, wokenInstanceIds: [...new Set([...wokenLiveInstanceIds, ...resting])] };
  };

  return withPostgresMessageRequestScope(env, async (scope) => {
    for (let attempt = 0; attempt < MAX_GITHUB_FACT_UPSERT_ATTEMPTS; attempt += 1) {
      const attemptCommandId = githubFactAttemptCommandId(input.commandId, attempt);
      let updated: Awaited<ReturnType<typeof postgresMessageUpdateAppFact<TMerge>>> = null;
      try {
        updated = await postgresMessageUpdateAppFact(env, {
          commandId: attemptCommandId, channelId, messageId,
          ...(xmatrixAuthor ? { xmatrixAuthor: true as const } : { appAuthorId }), principal, merge: input.merge,
        }, scope);
      } catch (error) {
        if (error instanceof MessageAuthorityError && error.code === "message_version_conflict" && attempt + 1 < MAX_GITHUB_FACT_UPSERT_ATTEMPTS) continue;
        throw error;
      }
      if (updated) {
        if (updated.unchanged) return unchangedResult(updated.outcome);
        const plan = workFor(updated.outcome);
        let wokenLive: string[] = [];
        const edited = plainRecord(updated.editedMessage);
        if (edited) {
          try {
            const contentAuthority = contentAuthorityFromReceipt(updated.receipt);
            const delivery = await deliverChannelMessage(env, {
              ...stripFrameCollections(edited), deliveryKind: "update",
              ...(contentAuthority ? { contentAuthority } : {}), ...blockWorkFields(plan),
            }, await audienceRouting(env, channelId, scope));
            wokenLive = delivery.wokenInstanceIds;
            await Promise.all([syncEditedChannelBlockToYjs(env, channelId, edited, undefined), notifyLiveChannelDocumentSessionExternalSync(env, channelId)]);
          } catch (error) {
            console.warn("App fact block live update failed", {
              appAuthorId: authorLogId, channelId, messageId, error: error instanceof Error ? error.message : String(error),
            });
          }
        }
        return finishFactDelivery("edited", updated.outcome, updated.receipt, plan, wokenLive, { kind: "edit" });
      }

      const outcome = input.merge(undefined);
      if (input.updateOnly) return unchangedResult(outcome);
      const appMetadata = includeActivityProvenance ? { xmatrixProvenance: CHANNEL_ACTIVITY_PROVENANCE, ...outcome.appMetadata } : { ...outcome.appMetadata };
      const underMessageId = trimStr(input.underMessageId);
      const afterMessageId = trimStr(input.afterMessageId);
      const placementFields = { ...(underMessageId ? { underMessageId } : {}), ...(afterMessageId ? { afterMessageId } : {}) };
      const authorFields = xmatrixAuthor ? { xmatrixAuthor: true as const } : { appAuthorId };
      let committed: Record<string, unknown>;
      try {
        committed = await appendChannelMessage(env, channelId, {
          commandId: attemptCommandId, messageId, channelId, body: outcome.body, principal, ...authorFields, ...placementFields,
          residual: { appMetadata, ...(afterMessageId ? { afterMessageId } : {}) },
        });
      } catch (error) {
        if (error instanceof MessageAuthorityError && error.code === "invalid_position_target" && (underMessageId || afterMessageId)) {
          committed = await appendChannelMessage(env, channelId, {
            commandId: `${attemptCommandId}:tail`.slice(0, 200),
            messageId, channelId, body: outcome.body, principal, ...authorFields, residual: { appMetadata },
          });
        } else if (error instanceof MessageAuthorityError && (error.code === "idempotency_conflict" || error.code === "message_exists") && attempt === 0) {
          continue;
        } else {
          throw error;
        }
      }
      if (committed.reused === true) return unchangedResult(outcome);
      const plan = workFor(outcome);
      let wokenLive: string[] = [];
      const snapshot = plainRecord(committed.senderSnapshot);
      const sequence = Number(committed.sequence);
      const validSeq = Number.isSafeInteger(sequence) && sequence >= 1;
      if (snapshot && validSeq) {
        try {
          const delivery = await deliverChannelMessage(env, {
            channelId, messageId, sequence, ...messagePublicationEvidence(committed), body: outcome.body,
            from: productMessageSenderPresentation(snapshot, xmatrixAuthor ? "system" : "app", String(snapshot.identityId ?? authorLogId)),
            sentAt: typeof committed.committedAt === "string" ? committed.committedAt : new Date().toISOString(),
            clientMessageId: messageId,
            ...(typeof committed.position === "string" ? { position: committed.position } : {}),
            ...(typeof committed.afterMessageId === "string" ? { afterMessageId: committed.afterMessageId } : {}),
            metadata: appMetadata, ...blockWorkFields(plan),
          }, await audienceRouting(env, channelId, scope));
          wokenLive = delivery.wokenInstanceIds;
        } catch (error) {
          console.warn("App fact block initial live delivery failed", {
            appAuthorId: authorLogId, channelId, messageId, error: error instanceof Error ? error.message : String(error),
          });
        }
      }
      const aboutEvent = validSeq ? { kind: (sequence === 1 ? "first_message" : "new_message") as "first_message" | "new_message" } : undefined;
      return finishFactDelivery("appended", outcome, committed, plan, wokenLive, aboutEvent);
    }
    throw new MessageAuthorityError("message_version_conflict", 409, "App fact block changed concurrently");
  });
}

export function upsertChannelGitHubFact<TMerge extends GitHubFactUpsertOutcome>(
  env: Env,
  input: {
    commandId: string; channelId: string; messageId: string; principal: AuthorityPrincipal;
    subscriberInstanceIds?: readonly string[]; underMessageId?: string; afterMessageId?: string;
    merge: (existingMetadata: Record<string, unknown> | undefined) => TMerge;
  },
) {
  return upsertChannelAppFact(env, { ...input, appAuthorId: "github", includeActivityProvenance: true });
}

export const channelMessageAnnotations = (
  env: Env,
  input: { channelId: string; namespace?: string; annotationId?: string; messageId?: string; afterCreatedAt?: string; principal: AuthorityPrincipal },
) => withPostgresMessageRequestScope(env, (scope) => postgresMessageAnnotations(env, input, scope));

function bindAppendRouting(committed: Record<string, unknown>, liveRouting: unknown, workTarget: unknown) {
  const committedWork = isCommittedWorkTarget(workTarget) ? workTarget : undefined;
  if (isLiveRouting(liveRouting)) committedRouting.set(committed, committedWork ? { ...liveRouting, workTarget: committedWork } : liveRouting);
  if (committedWork) committedWorkTargets.set(committed, committedWork);
}

export async function appendDocumentSectionInTx(
  env: Env, db: AuthorityDatabase, tx: DatabaseTransaction, placement: PostgresMessagePlacement,
  channelId: string, command: Record<string, unknown>,
) {
  const { spaceId } = placement;
  const database: AuthorityDatabase = {
    cacheMode: "disabled", placementHints: db.placementHints,
    openSession: () => ({ ...database, close: async () => {} }),
    health: (context) => db.health(context),
    transaction: (context, run) => {
      const target = context.placement;
      if (target && (target.spaceId !== spaceId || target.shardId !== placement.shardId || target.placementEpoch !== placement.placementEpoch)) {
        throw new Error("Document placement changed");
      }
      return run(tx);
    },
  };
  const { liveRouting, workTarget, billingNotice, ...committed } = await postgresMessageAppend(env, channelId, command, { database, spaceId, placement });
  bindAppendRouting(committed, liveRouting, workTarget);
  return { committed, afterCommit: () => postBillingNotice(env, channelId, billingNotice) };
}

export async function appendChannelMessage(
  env: Env, channelId: string, command: Record<string, unknown>, httpEvidence?: { agentSendFingerprint?: string },
): Promise<Record<string, unknown>> {
  const { committed, billingNotice, spaceId } = await withPostgresMessageRequestScope(env, async (scope) => {
    const routeRequestId = `message-route:${String(command.commandId || crypto.randomUUID())}`.slice(0, 200);
    const hadCachedRoute = scope?.database?.placementHints?.getChannelRoute(channelId) !== undefined;
    const routedCommand = Array.isArray(command.attachments) && command.attachments.length > 0
      ? { ...command, sealedAttachments: await sealAttachments(env, channelId, command) } : command;
    const runAppend = async (fresh: boolean) => {
      const placement = await postgresMessageRoute(env, channelId, routeRequestId, fresh ? { ...scope, fresh: true } : scope);
      const { liveRouting, workTarget, billingNotice, ...committed } = await postgresMessageAppend(
        env, channelId, routedCommand, { ...scope, spaceId: placement.spaceId, placement, agentSendFingerprint: httpEvidence?.agentSendFingerprint },
      );
      bindAppendRouting(committed, liveRouting, workTarget);
      return { committed, billingNotice, spaceId: placement.spaceId };
    };
    try { return await runAppend(false); }
    catch (error) {
      if (!hadCachedRoute || !staleChannelRoute(error)) throw error;
      evictCachedMessageRoute(env, channelId, scope?.database);
      return await runAppend(true);
    }
  });
  await postBillingNotice(env, channelId, billingNotice);
  if (typeof command.appAuthorId === "string") {
    await armAppResultRetention(env, spaceId, command.appAuthorId).catch((error: unknown) =>
      console.warn("App result retention could not be armed", { error: error instanceof Error ? error.message : String(error) }));
  }
  await notifyLiveChannelDocumentSessionExternalSync(env, channelId);
  return committed;
}

function isCommittedWorkTarget(value: unknown): value is CommittedMessageWorkTarget {
  const rec = plainRecord(value);
  if (!rec) return false;
  if (rec.mode === "none" || rec.mode === "all_live") return rec.targetInstanceId === null;
  return (rec.mode === "live" || rec.mode === "resting") && typeof rec.targetInstanceId === "string" && rec.targetInstanceId.length > 0;
}

function isLiveRouting(value: unknown): value is LiveRouting {
  return Boolean(value && typeof value === "object"
    && Array.isArray((value as LiveRouting).recipientUserIds)
    && Array.isArray((value as LiveRouting).recipientNotifications)
    && Array.isArray((value as LiveRouting).instanceOwnerUserIds));
}

type LiveConnectedCandidate = IdlestInstanceSortable & { ownerUserId: string };
type AgentDeliveryResponseBody = {
  agent?: {
    matched?: unknown; delivered?: unknown; interruptedInstances?: unknown;
    wokenInstanceIds?: unknown; workDeliveredInstanceIds?: unknown; connectedInstances?: unknown;
  };
};

function createLiveDeliverySink() {
  return {
    interrupted: new Map<string, Omit<CommandResultInterrupt, "at">>(),
    woken: new Set<string>(),
    workDelivered: new Set<string>(),
    connected: new Map<string, LiveConnectedCandidate>(),
    validAgentReceipts: 0,
    receiptErrors: 0,
    allConfirmedEmpty: true,
  };
}

function collectDeliveryAgentResponse(
  ownerUserId: string, body: AgentDeliveryResponseBody | null,
  options: { collectWoken: boolean; collectInterrupted: boolean; collectConnected: boolean },
  sink: ReturnType<typeof createLiveDeliverySink>,
): void {
  const agent = body?.agent;
  if (!agent) {
    sink.receiptErrors += 1;
    return;
  }
  if (typeof agent.matched === "number" && typeof agent.delivered === "number") {
    sink.validAgentReceipts += 1;
    if (agent.matched !== 0 || agent.delivered !== 0) sink.allConfirmedEmpty = false;
  } else {
    sink.receiptErrors += 1;
  }
  if (options.collectWoken && Array.isArray(agent.wokenInstanceIds)) {
    for (const id of agent.wokenInstanceIds) { const s = trimStr(id); if (s) sink.woken.add(s); }
  }
  if (Array.isArray(agent.workDeliveredInstanceIds)) {
    for (const id of agent.workDeliveredInstanceIds) { const s = trimStr(id); if (s) sink.workDelivered.add(s); }
  }
  if (options.collectConnected && Array.isArray(agent.connectedInstances)) {
    for (const item of agent.connectedInstances) {
      const rec = plainRecord(item);
      const instanceId = trimStr(rec?.instanceId);
      const status = trimStr(rec?.status);
      if (!instanceId || !status || status === "offline" || sink.connected.has(instanceId)) continue;
      const channelInstanceId = trimStr(rec?.channelInstanceId);
      const lastSeenAt = trimStr(rec?.lastSeenAt);
      const connectedAt = trimStr(rec?.connectedAt);
      sink.connected.set(instanceId, {
        id: instanceId, ownerUserId, status,
        ...(channelInstanceId ? { channelInstanceId } : {}), ...(lastSeenAt ? { lastSeenAt } : {}), ...(connectedAt ? { connectedAt } : {}),
      });
    }
  }
  if (!options.collectInterrupted || !Array.isArray(agent.interruptedInstances)) return;
  for (const item of agent.interruptedInstances) {
    const rec = plainRecord(item);
    const instanceId = trimStr(rec?.instanceId);
    const agentName = trimStr(rec?.agentName);
    const ordinal = trimStr(rec?.channelInstanceId);
    if (!instanceId || !agentName || sink.interrupted.has(instanceId)) continue;
    sink.interrupted.set(instanceId, { instanceId, agentName, ...(ordinal ? { channelInstanceId: ordinal } : {}) });
  }
}

async function openQuestionCardsAskedOfUser(
  env: Env, input: { channelId: string; holderUserId: string; scope?: ScopeArg },
): Promise<Record<string, { requestRef: string; text: string }[]>> {
  const requestId = `norn-open-questions:${input.channelId}:${input.holderUserId}`.slice(0, 160);
  try {
    const db = input.scope?.database ?? createPostgresAuthorityDatabase(env, {
      applicationName: "xmatrix-channel-open-questions", statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
    });
    const route = input.scope?.placement ?? await postgresMessageRoute(env, input.channelId, requestId, { database: db });
    return await new PostgresNornProgramRepository(db, route).openQuestionCardsByAsker({
      requestId, channelId: input.channelId, holderUserId: input.holderUserId,
    });
  } catch { return {}; }
}

function makeDeliveryResponseCollector(
  sink: ReturnType<typeof createLiveDeliverySink>,
  options: { collectWoken: boolean; collectInterrupted: boolean; collectConnected: boolean },
) {
  return async (share: { owner: string; instances: boolean }, response: Response) => {
    if (!share.instances) return;
    if (!response.ok) {
      sink.receiptErrors += 1;
      return;
    }
    collectDeliveryAgentResponse(share.owner, await response.json<AgentDeliveryResponseBody>().catch(() => null), options, sink);
  };
}

async function sendTargetedInstanceWork(
  env: Env,
  input: {
    readonly ownerUserId: string; readonly instanceId: string; readonly payload: Record<string, unknown>;
    readonly sink: ReturnType<typeof createLiveDeliverySink>; readonly collectInterrupted: boolean; readonly self?: RuntimeLiveDeliverySelf;
  },
): Promise<void> {
  await deliverToAudience({
    env, audience: { humans: [], instanceOwners: [input.ownerUserId] }, label: "Channel", ...(input.self ? { self: input.self } : {}),
    request: () => runtimeJsonRequest(RUNTIME_CHANNEL_MESSAGE_URL, {
      ...input.payload, wakeSubscriberInstanceIds: [input.instanceId], wakeOnlyTargetedSubscribers: true, recipientUserIds: [], instances: true,
    }),
    onResponse: makeDeliveryResponseCollector(input.sink, { collectWoken: true, collectInterrupted: input.collectInterrupted, collectConnected: false }),
  });
}

export async function deliverChannelMessage(
  env: Env, payload: Omit<Record<string, unknown>, "recipientUserIds">, routing: LiveRouting,
  self?: RuntimeLiveDeliverySelf, options?: { fallbackWakeOnZeroWork?: boolean; scope?: ScopeArg },
): Promise<{ interruptedInstances: Omit<CommandResultInterrupt, "at">[]; wokenInstanceIds: string[] }> {
  const notifications = new Map(routing.recipientNotifications.flatMap((e) => typeof e.userId === "string" ? [[e.userId, e] as const] : []));
  const rawMetadata = plainRecord(payload.metadata);
  const sanitizedMetadata = stripCallerWorkTargetMetadata(rawMetadata);
  const nonDocumentRuntimeWake = isNonDocumentRuntimeRecord({
    messageId: typeof payload.messageId === "string" ? payload.messageId : undefined,
    body: typeof payload.body === "string" ? payload.body : undefined, metadata: sanitizedMetadata,
  });
  const audience: RuntimeAudience = { humans: nonDocumentRuntimeWake ? [] : routing.recipientUserIds, instanceOwners: routing.instanceOwnerUserIds };
  const stampedMetadata = routing.workTarget
    ? { ...sanitizedMetadata, [WORK_TARGET_INSTANCE_KEY]: workTargetMetadataValue(routing.workTarget) }
    : sanitizedMetadata;
  const deliveredPayload = !routing.workTarget && sanitizedMetadata === rawMetadata ? payload : (() => {
    const next: Record<string, unknown> = { ...payload };
    if (stampedMetadata && Object.keys(stampedMetadata).length > 0) next.metadata = stampedMetadata;
    else delete next.metadata;
    return next;
  })();
  const isUpdate = payload.deliveryKind === "update";
  const collectWoken = payload.wakeAllLiveAgents === true || (Array.isArray(payload.wakeSubscriberInstanceIds) && payload.wakeSubscriberInstanceIds.length > 0);
  const allowFallbackWake = isUpdate ? options?.fallbackWakeOnZeroWork === true : routing.workTarget?.mode === "live";
  const payloadFrom = plainRecord(payload.from);
  const humanSenderId = payloadFrom?.kind === "user" ? (trimStr(payloadFrom.userId) || trimStr(payloadFrom.id) || "") : "";
  const channelIdStr = trimStr(payload.channelId) ?? "";
  const needsOpenQuestions = (!isUpdate || collectWoken || allowFallbackWake) && (audience.instanceOwners?.length ?? 0) > 0
    && Boolean(humanSenderId) && Boolean(channelIdStr) && !payload.recalledAt && !payload.deletedAt;
  const openQuestionsByInstance = needsOpenQuestions
    ? (routing.openQuestionsByInstance !== undefined ? routing.openQuestionsByInstance
      : await openQuestionCardsAskedOfUser(env, { channelId: channelIdStr, holderUserId: humanSenderId, ...(options?.scope ? { scope: options.scope } : {}) }))
    : undefined;
  const hasOpenQuestions = Boolean(openQuestionsByInstance && Object.keys(openQuestionsByInstance).length > 0);
  const sink = createLiveDeliverySink();
  await deliverToAudience({
    env, audience, label: "Channel", ...(self ? { self } : {}),
    request: (share) => {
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
    onResponse: isUpdate && !collectWoken && !allowFallbackWake ? undefined
      : makeDeliveryResponseCollector(sink, { collectWoken, collectInterrupted: !isUpdate, collectConnected: allowFallbackWake }),
  });
  if (allowFallbackWake && (isUpdate ? sink.woken.size === 0 : sink.workDelivered.size === 0) && sink.connected.size > 0) {
    const fallback = selectIdlestLiveInstance([...sink.connected.values()]);
    if (fallback) {
      const { deliveryKind: _ignoredDeliveryKind, ...basePayload } = deliveredPayload;
      await sendTargetedInstanceWork(env, {
        ownerUserId: fallback.ownerUserId, instanceId: fallback.id,
        payload: { ...basePayload, metadata: { ...sanitizedMetadata, [WORK_TARGET_INSTANCE_KEY]: fallback.id } },
        sink, collectInterrupted: !isUpdate, ...(self ? { self } : {}),
      });
    }
  }
  return { interruptedInstances: [...sink.interrupted.values()], wokenInstanceIds: [...sink.woken] };
}

export async function deliverTargetedAgentWorkMessage(
  env: Env,
  input: {
    readonly channelId: string; readonly messageId: string; readonly sequence: number; readonly body: string;
    readonly from: Record<string, unknown>; readonly sentAt: string; readonly instanceId: string;
    readonly ownerUserId: string; readonly metadata?: Record<string, unknown>;
  },
): Promise<{ readonly delivered: boolean; readonly receiptVerified: boolean }> {
  const sink = createLiveDeliverySink();
  await sendTargetedInstanceWork(env, {
    ownerUserId: input.ownerUserId, instanceId: input.instanceId,
    payload: {
      channelId: input.channelId, messageId: input.messageId, sequence: input.sequence, body: input.body,
      from: input.from, sentAt: input.sentAt, clientMessageId: input.messageId,
      metadata: { ...stripCallerWorkTargetMetadata(input.metadata), [WORK_TARGET_INSTANCE_KEY]: input.instanceId },
    },
    sink, collectInterrupted: false,
  });
  const delivered = sink.woken.has(input.instanceId);
  return { delivered, receiptVerified: delivered || (sink.validAgentReceipts > 0 && sink.receiptErrors === 0 && sink.allConfirmedEmpty) };
}

export async function readSpaceAttentionProjection(env: Env, spaceId: string, subjectId: string): Promise<Record<string, unknown>[]> {
  const match = /^(user|agent):(.+)$/u.exec(subjectId);
  if (!match) throw new Error("Space attention principal is invalid");
  const principal = { kind: match[1] === "user" ? "user" as const : "agent" as const, id: match[2]! };
  return (await channelCatalogAttention(env, { spaceId, principal })).map((summary) => ({ channelId: String(summary.channelId), subjectId, summary }));
}

async function sealAttachments(env: Env, channelId: string, command: Record<string, unknown>): Promise<Record<string, unknown>[]> {
  const senderSnapshot = plainRecord(command.senderSnapshot);
  const actorUserId = typeof command.actorUserId === "string" ? command.actorUserId
    : typeof command.authorityRootUserId === "string" ? command.authorityRootUserId
    : typeof senderSnapshot?.userId === "string" ? senderSnapshot.userId : "";
  if (!actorUserId) throw new MessageAuthorityError("invalid_command", 400, "Attachment owner is unavailable");
  return sealMessageAttachments(env, { channelId, messageId: command.messageId, actorUserId, attachments: command.attachments });
}

export const channelMessageHistory = (env: Env, input: Parameters<typeof postgresMessageHistory>[1]) =>
  withPostgresMessageRequestScope(env, (scope) => postgresMessageHistory(env, input, scope));

export const channelEditedMessagesSince = (env: Env, input: Parameters<typeof postgresMessageEditedSince>[1]) =>
  withPostgresMessageRequestScope(env, (scope) => postgresMessageEditedSince(env, input, scope));

export const channelMessageOutline = (env: Env, input: { channelId: string; principal: AuthorityPrincipal; limit?: number }) =>
  withPostgresMessageRequestScope(env, (scope) => postgresMessageOutline(env, input, scope));

export function acknowledgeChannelMessage(env: Env, channelId: string, input: Record<string, unknown>, options?: { spaceId?: string }) {
  return postgresMessageAcknowledge(env, channelId, input, options?.spaceId ? { spaceId: options.spaceId } : undefined);
}

export function selectAgentRunWorkBlockId(messages: readonly unknown[], instanceId: string): string | undefined {
  const target = instanceId.trim();
  if (!target) return undefined;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = plainRecord(messages[i]);
    const messageId = trimStr(msg?.messageId);
    if (!msg || !messageId || msg.recalledAt
      || msg.messageKind === CHANNEL_ACTIVITY_MESSAGE_KIND || msg.messageKind === CHANNEL_QUIET_MESSAGE_KIND) continue;
    const msgInstanceId = trimStr(plainRecord(msg.from)?.instanceId)
      || trimStr(plainRecord(msg.senderSnapshot)?.instanceId)
      || trimStr(msg.senderInstanceId) || "";
    if (msgInstanceId !== target) continue;
    const appMeta = plainRecord(plainRecord(msg.messageResidual)?.appMetadata);
    if (appMeta?.xmatrixConnectorResultVisibility !== undefined
      || appMeta?.xmatrixProvenance === "system_fact" || appMeta?.xmatrixActivity !== undefined) continue;
    const body = typeof msg.body === "string" ? msg.body : "";
    if (!body.trim()) continue;
    const invocation = parseConnectorInvocation(body);
    if (invocation && body.slice(invocation.end).trim().length === 0) continue;
    return messageId;
  }
  return undefined;
}

export async function inferAgentRunWorkBlockId(
  env: Env, input: { channelId: string; instanceId: string; principal: AuthorityPrincipal },
): Promise<string | undefined> {
  if (!input.instanceId.trim()) return undefined;
  try {
    const history = await channelMessageHistory(env, {
      channelId: input.channelId, limit: 16, senderKind: "agent", order: "sequence", principal: input.principal,
    });
    return Array.isArray(history.messages) ? selectAgentRunWorkBlockId(history.messages, input.instanceId) : undefined;
  } catch { return undefined; }
}

export async function publishChannelLiveDelivery(
  env: Env, waitUntil: (task: Promise<unknown>) => void, channelId: string,
  payload: Omit<Record<string, unknown>, "recipientUserIds">, self?: RuntimeLiveDeliverySelf, committedRoutingArg?: LiveRouting,
): Promise<void> {
  if (payload.containerKind !== undefined && payload.containerKind !== "channel") return;
  const routing = committedRoutingArg ?? await withPostgresMessageRequestScope(
    env, (scope) => postgresMessageLiveDeliveryRouting(env, channelId, String(payload.messageId || ""), scope),
  );
  const delivered = deliverChannelMessage(env, payload, routing, self);
  const addressed = isNonDocumentRuntimeRecord({
    messageId: typeof payload.messageId === "string" ? payload.messageId : undefined,
    body: typeof payload.body === "string" ? payload.body : undefined, metadata: plainRecord(payload.metadata),
  }) ? [] : routing.recipientNotifications.flatMap((e) => typeof e.userId === "string" ? [e.userId] : []);
  if (addressed.length > 0 && env.PUSH_CONFIG) {
    waitUntil(Promise.resolve().then(async () => {
      const config = pushConfig(env.PUSH_CONFIG), devices = pushDevices(env);
      const notifications = await messagePushNotifications({
        channelId, payload, userIds: addressed, pages: () => pageTitles(env), allowedOrigins: shareLinkOrigins(env),
      });
      await Promise.all(notifications.map(({ userIds, notification }) => pushToPeople({ config, devices, userIds, notification })));
    }).catch(() => console.error("Push delivery failed")));
  }
  const { interruptedInstances } = await delivered;
  const messageId = trimStr(payload.messageId);
  if (interruptedInstances.length > 0 && messageId && payload.deliveryKind !== "update") {
    await recordCommandResult(env, { channelId, messageId, key: "interrupt", entry: { interrupts: interruptedInstances } }).catch((error: unknown) => {
      console.warn("Interrupt command result recording failed", { channelId, messageId, error: error instanceof Error ? error.message : String(error) });
    });
  }
}

export async function publishChannelMemberRead(
  env: Env,
  input: {
    channelId: string; subjectId: string; readSequence: number; actorUserId: string;
    attention?: import("@xmatrix/protocol").ChannelAttentionSummary;
    freshInkReadState?: import("@xmatrix/protocol").ChannelFreshInkReadState;
    viewerOnly?: boolean;
  },
): Promise<boolean> {
  const recipientUserIds = input.viewerOnly
    ? []
    : (await withPostgresMessageRequestScope(env, (scope) => postgresMessageLiveRecipientUserIds(env, input.channelId, scope)))
      .filter((userId) => userId !== input.actorUserId);
  const readEvent = channelMemberReadEvent(input);
  const attentionEvent = channelAttentionUpdatedEvent(input);
  await deliverToAudience({
    env, label: "Channel observable", audience: { humans: [...recipientUserIds, input.actorUserId] },
    request: (share) => runtimeJsonRequest(RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL, {
      recipientUserIds: [share.owner], event: share.owner === input.actorUserId ? attentionEvent : readEvent,
    }),
  });
  return true;
}

export async function markCardAnswered(env: Env, channelId: string, messageId: string, userId: string, options?: { spaceId?: string }): Promise<void> {
  try {
    const result = await acknowledgeChannelMessage(env, channelId, {
      commandId: `product:acknowledge-message:${channelId}:${userId}:responded:${crypto.randomUUID()}`.slice(0, 200),
      channelId, principal: { kind: "user", id: userId }, sequence: 0, responded: true, respondedMessageId: messageId,
    }, options);
    if (result.responded !== true) return;
    const attention = plainRecord(result.attention) as import("@xmatrix/protocol").ChannelAttentionSummary | undefined;
    await publishChannelMemberRead(env, {
      channelId, subjectId: `user:${userId}`, readSequence: Number(result.ackedSequence), actorUserId: userId,
      ...(attention ? { attention } : {}),
    });
  } catch (error) {
    console.error("Card answered mark failed", { channelId, error: error instanceof Error ? error.message : String(error) });
  }
}

export function scheduleChannelLiveDelivery(
  env: Env, waitUntil: (task: Promise<unknown>) => void, channelId: string,
  payload: Omit<Record<string, unknown>, "recipientUserIds">, committedRoutingArg?: LiveRouting,
): void {
  waitUntil(publishChannelLiveDelivery(env, waitUntil, channelId, payload, undefined, committedRoutingArg).catch((error: unknown) => {
    console.error("Channel family live delivery failed", { channelId, error: error instanceof Error ? error.message : String(error) });
  }));
}
