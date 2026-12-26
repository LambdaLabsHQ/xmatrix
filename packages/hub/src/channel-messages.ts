import * as mbt from "#mbt/message_authority";
import { shieldJson, shieldText, unshieldValue } from "./mbt-json";
import { publishDocumentCommentsChanged } from "./channel-live-judgment";
import {
  ControlError, MessageAuthorityError, PostgresNornProgramRepository, XMATRIX_SYSTEM_AUTHOR_ID,
  type AuthorityDatabase, type DatabaseTransaction, type MessageLiveRouting,
  type PostgresMessagePlacement, type ResolvedMessageWorkTarget,
} from "@xmatrix/db";
import {
  addressesInstance, channelInstanceAddress, computeEditCursorSpan, diffBirthplaceSummonDelta,
  hasBirthplaceDeclarationCandidates, isChannelResidentInstance, isNonDocumentRuntimeRecord,
  messagePublicationEvidence, parseConnectorInvocation, parseMessageInteraction, plainRecord,
  summonMentions, SYSTEM_ANNOTATION_AUTHOR, type BirthplaceLiveInstance, type BlockEvaluationTraceRecord,
  type CommandResultInterrupt, type ObservabilityEvent,
} from "@xmatrix/protocol";
import { dispatchRegistrationLaunchesAfterMessage, type MessageLaunchRejection } from "./registration-launch-dispatch";
import { reconcileMessageSummonsAfterEdit } from "./message-summon-reconcile";
import { blockWorkFields, wakeRestingAgentsForBlockChange, type BlockWorkAudience } from "./unified-block-wake";
import { planDocumentWork as planDocumentWorkPolicy } from "./document-work-dispatch";
import { captureServerErrorDiagnostic } from "./server-error-diagnostic";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import {
  addedSummonTexts, effectiveEditMentionScope, stripCallerWorkTargetMetadata, workTargetMetadataValue,
} from "./runtime-transport/channel-message-frame";
export { addedSummonTexts } from "./runtime-transport/channel-message-frame";
import { armAppResultRetention } from "./connectors/result-retention";
import { recordCommandResult } from "./command-result";
import type { AuthorityPrincipal } from "./product-message-command";
import type { Env } from "./types";
import { mayBlockPlacementsBeEnabled } from "./block-placements-flag";
import { syncAutomaticNameByFirstMessageEdit } from "./channel-about";
import { isSubstantiveChannelEdit } from "./channel-about-policy";
import { scheduleChannelAbout } from "./channel-about-schedule";
import { fanoutBlockUpdatedToNonHomeContainers } from "./block-placement-fanout";
import { blockSessionWriteRoute } from "@xmatrix/core-mbt";
import {
  closeLiveChannelBlockSession, notifyLiveChannelDocumentSessionExternalSync,
  submitLiveChannelBlockExternalEdit, syncLiveChannelBlockEdit, syncLiveChannelBlockMeta,
} from "./channel-block-session-sync";
import { postBillingNotice } from "./billing-notice";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { channelCatalogAttention } from "./space-reads";
import { runtimeRepository } from "./runtime-repository";
import {
  deliverToAudience, RUNTIME_CHANNEL_MESSAGE_URL, RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL,
  runtimeJsonRequest, type RuntimeAudience, type RuntimeLiveDeliverySelf,
} from "./runtime-transport/runtime-principal-delivery";
import { channelAttentionUpdatedEvent, channelMemberReadEvent } from "./product-channel-read-fanout";
import { sealMessageAttachments } from "./postgres-content-authority";
import { shareLinkOrigins } from "./deployment-origins";
import { messagePushNotifications, pageTitles, pushConfig, pushDevices, pushToPeople } from "./push/notify";
import {
  evictCachedMessageRoute, postgresBlockHistory, postgresBlockUndo, postgresListChannelEvaluationTraces,
  postgresMessageAcknowledge, postgresMessageAnnotations, postgresMessageAppend, postgresMessageEditedSince,
  postgresMessageErrorResponse, postgresMessageHistory, postgresMessageLiveAgentPresence, postgresMessageLiveAudience,
  postgresMessageLiveDeliveryRouting, postgresMessageLiveRecipientUserIds, postgresMessageMove, postgresMessageMoves,
  postgresMessageMutation, postgresMessageOutline, postgresMessageRepairSenderSnapshots, postgresMessageRoute,
  postgresMessageUpdateAppFact, postgresMessageUpdateSystemNotice, postgresMessageUpdateWorkActivity,
  postgresSettleChannelEvaluationTracesForInstance, postgresUpsertChannelEvaluationTrace, staleChannelRoute,
  withPostgresMessageRequestScope, type ChannelEvaluationTraceUpsertInput,
} from "./postgres-message-authority";

const parseShielded = <T>(raw: string, shielded: boolean): T => unshieldValue(JSON.parse(raw) as T, shielded);

export type ChannelMessageResult = { ok: true; payload: Record<string, unknown> } | { ok: false; response: Response };

export async function channelMessageResult(work: () => Promise<Record<string, unknown>>): Promise<ChannelMessageResult> {
  try { return { ok: true, payload: await work() }; } catch (error) { return { ok: false, response: postgresMessageErrorResponse(error) }; }
}

export async function channelMessageResponse(work: () => Promise<Record<string, unknown>>, status = 200): Promise<Response> {
  const result = await channelMessageResult(work);
  return result.ok ? Response.json(result.payload, { status, headers: { "cache-control": "private, no-store" } }) : result.response;
}

export async function repairAgentSenderSnapshots(env: Env, input: Record<string, unknown>): Promise<Record<string, unknown>> {
  return withPostgresMessageRequestScope(env, (scope) => postgresMessageRepairSenderSnapshots(env, input, scope));
}

export type ChannelMessageCommand =
  | "edit-message" | "recall-message" | "delete-message" | "message-reaction"
  | "message-annotation" | "document-comment-annotation" | "message-attachment" | "message-rich-reply-app-metadata";

function contentAuthorityFromReceipt(receipt: Record<string, unknown>): { protocolVersion: 1; contentRevision: number } | undefined {
  return (JSON.parse(mbt.extractContentAuthorityJson(shieldJson(receipt).json)) as { protocolVersion: 1; contentRevision: number } | null) ?? undefined;
}

async function broadcastMessageUpdateFrames(
  env: Env, channelId: string, messages: Record<string, unknown>[], label: string,
  scope: Parameters<typeof postgresMessageLiveAudience>[2] | undefined, wakeSubscriberInstanceIds?: readonly string[],
  options?: {
    wakeAllLiveAgents?: boolean; attentionTargetInstanceIds?: readonly string[]; fallbackWakeOnZeroWork?: boolean;
    contentAuthority?: { protocolVersion: 1; contentRevision: number }; precomputedRouting?: LiveRouting;
  },
): Promise<string[]> {
  if (messages.length === 0) return [];
  try {
    const finalRouting: LiveRouting = options?.precomputedRouting ?? await (async () => {
      const a = scope
        ? await postgresMessageLiveAudience(env, channelId, scope)
        : await withPostgresMessageRequestScope(env, (readScope) => postgresMessageLiveAudience(env, channelId, readScope));
      return { recipientUserIds: a.recipientUserIds, recipientNotifications: [], instanceOwnerUserIds: a.instanceOwnerUserIds };
    })();
    const sm = shieldJson(messages);
    const frames = parseShielded<Record<string, unknown>[]>(
      mbt.planBroadcastUpdateFramesJson(
        sm.json, options?.wakeAllLiveAgents === true, wakeSubscriberInstanceIds ?? [],
        options?.attentionTargetInstanceIds !== undefined, options?.attentionTargetInstanceIds ?? [],
        options?.contentAuthority ? JSON.stringify(options.contentAuthority) : "",
      ),
      sm.shielded,
    );
    const woken = new Set<string>();
    for (const frame of frames) {
      const delivery = await deliverChannelMessage(env, frame, finalRouting, undefined, {
        fallbackWakeOnZeroWork: options?.fallbackWakeOnZeroWork === true,
      });
      for (const id of delivery.wokenInstanceIds) woken.add(id);
    }
    return [...woken];
  } catch (error) {
    console.warn(`${label} live update failed`, { channelId, error: error instanceof Error ? error.message : String(error) });
    return [];
  }
}

type IdlestInstanceSortable = { id: string; status: string; channelInstanceId?: string; lastSeenAt?: string; connectedAt?: string };
export type EditNotifyInstanceCandidate = IdlestInstanceSortable & {
  agentName: string; channelInstanceId: string; label: string; rest?: string;
  offlineReason?: string; registrationPresentation?: { displayName?: string };
};
type EditMentionScope = ReturnType<typeof effectiveEditMentionScope>;
export type EditRestingWakePlan = BlockWorkAudience;
export interface CommittedEditPostCommit {
  channelId: string; messageId: string; entityVersion: number; previousBody: string; body: string;
  actorUserId: string; editedAt: string; launchRejections: MessageLaunchRejection[]; wokenInstanceCount: number;
}

const committedEditPostCommits = new WeakMap<object, CommittedEditPostCommit>();
export const committedEditPostCommit = (receipt: Record<string, unknown>): CommittedEditPostCommit | undefined => committedEditPostCommits.get(receipt);
const committedEditCursorSpans = new WeakMap<object, { readonly charOffset: number; readonly charEnd: number }>();
export const committedEditCursorSpan = (receipt: Record<string, unknown>): { readonly charOffset: number; readonly charEnd: number } | undefined =>
  committedEditCursorSpans.get(receipt);

export function selectRestingWakePlanFromScope(
  instanceRecords: readonly EditNotifyInstanceCandidate[],
  scope: { readonly hasBroadcast: boolean; readonly hasExact: boolean; readonly hasNewInstanceSummon: boolean; readonly matchesRecord: (record: EditNotifyInstanceCandidate) => boolean },
): EditRestingWakePlan {
  const matchedIds = scope.hasBroadcast || (!scope.hasExact && !scope.hasNewInstanceSummon)
    ? [] : instanceRecords.filter((r) => scope.matchesRecord(r)).map((r) => r.id);
  const si = shieldJson(instanceRecords);
  return parseShielded(mbt.selectRestingWakePlanJson(si.json, scope.hasBroadcast, scope.hasExact, scope.hasNewInstanceSummon, matchedIds), si.shielded);
}

export function allowsRestingWake(body: string): boolean {
  const i = parseMessageInteraction(body);
  return !i.refused && !i.stop && !i.interrupt && !i.blockRevision && !i.controls.length &&
    !i.collaborators.wholeMessage && !i.reborn.length && !i.handoff.length;
}

export function planDocumentWork(
  scope: EditMentionScope | undefined, instances: readonly EditNotifyInstanceCandidate[],
  options: {
    body: string; explicitOnly?: boolean; excludeInstanceId?: string; surface?: "channel_edit" | "channel_comment";
    actorKind?: "user" | "agent"; isCrystallize?: boolean; crossSourceRestricted?: boolean; hasNewSummon?: boolean;
  },
) {
  const policy = planDocumentWorkPolicy({
    surface: options.surface ?? "channel_edit", actorKind: options.actorKind ?? (options.explicitOnly ? "agent" : "user"),
    isCrystallize: options.isCrystallize, isLifecycleControl: !allowsRestingWake(options.body),
    hasBroadcast: scope?.hasBroadcast === true, hasExactTarget: scope?.hasExact === true,
    hasNewSummon: options.hasNewSummon === true, crossSourceRestricted: options.crossSourceRestricted,
  });
  const matchedIds = scope && policy.liveAudience !== "none" && policy.liveAudience !== "all_eligible"
    ? instances.filter((r) => addressesInstance(scope.body, channelInstanceAddress(r))).map((r) => r.id) : [];
  const si = shieldJson(instances);
  const planned = parseShielded<{
    audience: BlockWorkAudience; resting: BlockWorkAudience; liveIds: string[];
    live: { wakeAllLiveAgents: boolean; attentionTargetInstanceIds?: string[] };
  }>(
    mbt.planDocumentWorkJson(
      Boolean(scope), scope?.hasBroadcast === true, policy.liveAudience, policy.restingAudience,
      options.excludeInstanceId, si.json, matchedIds,
    ),
    si.shielded,
  );
  return { policy, ...planned };
}

export async function deliverDocumentWork(
  env: Env,
  event: { channelId: string; messageId: string; entityVersion: number; body: string; actorUserId?: string },
  plan: ReturnType<typeof planDocumentWork>,
  publish: (live: typeof plan.live, targets: readonly string[]) => Promise<string[]>,
): Promise<string[]> {
  const live = await publish(plan.live, plan.live.wakeAllLiveAgents ? [] : plan.liveIds).catch((error: unknown) => {
    console.warn("Document live delivery failed", { channelId: event.channelId, messageId: event.messageId, error: error instanceof Error ? error.name : "unknown" });
    return [];
  });
  if (plan.resting.mode === "none" || !event.messageId) return live;
  const resumed = await wakeRestingAgentsForBlockChange(env, { ...event, plan: plan.resting, wokenLiveInstanceIds: live });
  return [...new Set([...live, ...resumed])];
}

async function dispatchEditAddedSummons(
  env: Env,
  input: {
    readonly channelId: string; readonly messageId: string; readonly entityVersion: number;
    readonly prevBody: string; readonly editedBody: string; readonly actorUserId: string;
    readonly newSummons: readonly string[]; readonly ensurePresence: () => Promise<Awaited<ReturnType<typeof resolveEditPresence>>>;
  },
): Promise<MessageLaunchRejection[]> {
  const durableRejected = await reconcileMessageSummonsAfterEdit(env, {
    channelId: input.channelId,
    messageId: input.messageId,
  }).catch((error: unknown) => {
    captureServerErrorDiagnostic("edit_message.durable_summon_reconcile", error, { channelId: input.channelId, messageId: input.messageId });
    return null;
  });
  if (durableRejected !== null) return durableRejected;
  if (input.newSummons.length === 0) return [];
  let launchableSummons: readonly string[] = input.newSummons;
  if (hasBirthplaceDeclarationCandidates(input.prevBody)) {
    const born = await runtimeRepository(env).listBirthplaceInstances({
      requestId: mbt.buildBoundedRequestId(`edit-birthplace-check:${input.messageId}`, String(input.entityVersion), 200),
      channelId: input.channelId, sourceMessageId: input.messageId,
    }).catch(() => []);
    if (born.length > 0) {
      const resolvedPresence = await input.ensurePresence();
      const liveById = new Map((resolvedPresence?.instanceRecords ?? []).filter(isChannelResidentInstance).map((r) => [r.id, r] as const));
      const liveBorn: BirthplaceLiveInstance[] = [];
      for (const entry of born) {
        const live = liveById.get(entry.instanceId);
        if (!live || entry.ordinal === undefined) continue;
        liveBorn.push({
          instanceId: entry.instanceId, ...(entry.selectionIndex !== undefined ? { selectionIndex: entry.selectionIndex } : {}),
          agent: entry.agentName || live.label || "agent", ordinal: entry.ordinal,
        });
      }
      if (liveBorn.length > 0) {
        const { modifiedSummonTexts } = diffBirthplaceSummonDelta(input.prevBody, input.editedBody, liveBorn);
        if (modifiedSummonTexts.length > 0) launchableSummons = mbt.filterLaunchableEditSummons(input.newSummons, modifiedSummonTexts);
      }
    }
  }
  if (launchableSummons.length === 0) return [];
  const dispatched = await dispatchRegistrationLaunchesAfterMessage({
    env, channelId: input.channelId, messageId: input.messageId, body: input.editedBody,
    actorUserId: input.actorUserId, sourceRevision: input.entityVersion, allowedSummonTexts: [...launchableSummons],
  }).catch((error: unknown) => {
    if (error instanceof ControlError && (error.code === "invocation_selection_stale" || error.code === "invocation_source_unavailable")) {
      console.warn("Edit-added registration launch dispatch skipped because invocation source changed", { channelId: input.channelId, messageId: input.messageId, code: error.code });
      return undefined;
    }
    captureServerErrorDiagnostic("edit_message.agent_launch_dispatch", error, { channelId: input.channelId, messageId: input.messageId });
    return undefined;
  });
  return dispatched?.rejected ? [...dispatched.rejected] : [];
}

const resolveEditPresence = (env: Env, channelId: string, scope: Parameters<typeof postgresMessageLiveAgentPresence>[2]) =>
  postgresMessageLiveAgentPresence(env, channelId, scope).catch(() => undefined);

async function maybeFanoutEditedChannelBlock(
  env: Env, fanoutSpaceId: unknown, message: Record<string, unknown>, tombstone?: "recalled" | "deleted", fallbackAt?: unknown,
): Promise<void> {
  const sm = shieldJson(message);
  const payload = parseShielded<{ spaceId: string; blockId: string; entityVersion: number; body?: string; tombstone?: "recalled" | "deleted"; updatedAt: string } | null>(
    mbt.planBlockPlacementFanoutJson(
      mayBlockPlacementsBeEnabled(env), typeof fanoutSpaceId === "string" ? fanoutSpaceId : undefined,
      sm.json, tombstone, typeof fallbackAt === "string" ? fallbackAt : undefined, new Date().toISOString(),
    ),
    sm.shielded,
  );
  if (payload) await fanoutBlockUpdatedToNonHomeContainers(env, payload).catch(() => {});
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
  const routeDecision = JSON.parse(mbt.planExternalEditRouteDecisionJson(
    family, typeof input.messageId === "string", typeof input.body === "string", editWriteRoute,
    input.expectedEntityVersion !== undefined, input.skipYjsSync === true, Boolean(env.RELAY_PAGE_SESSION),
    typeof input.diffPreviousBody === "string" ? input.diffPreviousBody : undefined,
    typeof input.baseBody === "string" ? input.baseBody : undefined,
  )) as { shouldRoute: boolean; routedPrevBody?: string };
  if (routeDecision.shouldRoute) {
    const si = shieldJson(input);
    const routeCtx = parseShielded<{ authorLabel: string; authorId?: string }>(mbt.extractExternalEditRouteContextJson(si.json), si.shielded);
    const routed = await submitLiveChannelBlockExternalEdit(env, {
      channelId, blockId: input.messageId as string, authorLabel: routeCtx.authorLabel,
      ...(routeCtx.authorId ? { authorId: routeCtx.authorId } : {}), command: input,
    });
    if (routed.handled) {
      if ("error" in routed) {
        throw new MessageAuthorityError(
          routed.error.code, routed.error.status, routed.error.message, routed.error.retryable === true,
          typeof routed.error.detail === "string" ? routed.error.detail : undefined, routed.error.details,
        );
      }
      committedEditCursorSpans.set(routed.receipt, computeEditCursorSpan(routeDecision.routedPrevBody, typeof routed.receipt.body === "string" ? routed.receipt.body : (input.body as string)));
      return routed.receipt;
    }
  }
  const command = family === "message-attachment" && input.action !== "remove"
    ? { ...input, sealedAttachments: await sealAttachments(env, channelId, input) } : input;
  const committed = await withPostgresMessageRequestScope(env, async (scope) => {
    const result = await postgresMessageMutation(env, family, command, scope);
    const { tombstoneMessage, editedMessage, reanchoredCommentMessages, movedComments, fanoutSpaceId, previousBody, editRouting, liveRouting, ...receipt } = result;
    const edited = plainRecord(editedMessage);
    if (family === "edit-message" && edited) {
      const editMentionScope = editRouting as EditMentionScope | undefined;
      const storedPrevBody = typeof previousBody === "string" ? previousBody : "";
      const si = shieldJson(input), se = shieldJson(edited), spb = shieldText(storedPrevBody);
      const ctx = parseShielded<{
        actorUserId?: string; editingAgentInstanceId?: string; editedBody: string; prevBody: string;
        editedMessageId: string; entityVersion: number; editedSequence?: number;
        shouldComputeAddedSummons: boolean; shouldResolvePresence: boolean; skipLaunchDispatch: boolean; skipYjsSync: boolean;
      }>(
        mbt.planChannelEditCommandContextJson(
          si.json, se.json, spb.text, Boolean(editMentionScope),
          editMentionScope?.hasExact === true, editMentionScope?.hasBroadcast === true,
        ),
        si.shielded || se.shielded || spb.shielded,
      );
      const presence = ctx.shouldResolvePresence ? await resolveEditPresence(env, channelId, scope) : undefined;
      let editPrecomputedRouting = isLiveRouting(liveRouting) ? liveRouting : undefined;
      if (!editPrecomputedRouting) {
        const audience = await postgresMessageLiveAudience(env, channelId, scope).catch(() => undefined);
        if (audience) editPrecomputedRouting = { recipientUserIds: audience.recipientUserIds, recipientNotifications: [], instanceOwnerUserIds: audience.instanceOwnerUserIds };
      }
      return {
        kind: "edit" as const, receipt, edited, reanchoredCommentMessages, movedComments, fanoutSpaceId,
        storedPrevBody, editMentionScope, ctx, presence, editPrecomputedRouting,
      };
    }
    if (isTombstoneCommand) {
      const tombstone = plainRecord(tombstoneMessage);
      if (!tombstone) throw new Error("PostgreSQL tombstone delivery evidence is unavailable");
      const audience = await postgresMessageLiveAudience(env, channelId, scope);
      return { kind: "tombstone" as const, receipt, tombstone, fanoutSpaceId, audience };
    }
    return { kind: "other" as const, receipt };
  });

  if (committed.kind === "edit") {
    const { receipt, edited, reanchoredCommentMessages, movedComments, fanoutSpaceId, storedPrevBody, editMentionScope, ctx, editPrecomputedRouting } = committed;
    let presence = committed.presence;
    const newSummons = ctx.shouldComputeAddedSummons ? addedSummonTexts(ctx.prevBody, ctx.editedBody) : [];
    const plan = planDocumentWork(editMentionScope, presence?.instanceRecords ?? [], { body: ctx.editedBody, excludeInstanceId: ctx.editingAgentInstanceId });
    const wokenInstanceIds = await deliverDocumentWork(
      env, { channelId, messageId: ctx.editedMessageId, entityVersion: Number(edited.entityVersion), body: ctx.editedBody, actorUserId: ctx.actorUserId },
      plan,
      (live, targets) => broadcastMessageUpdateFrames(env, channelId, [edited], "Message edit", undefined, targets, {
        ...live, contentAuthority: contentAuthorityFromReceipt(receipt), ...(editPrecomputedRouting ? { precomputedRouting: editPrecomputedRouting } : {}),
      }),
    );
    if (movedComments) await publishDocumentCommentsChanged(env, channelId);
    if (Array.isArray(reanchoredCommentMessages) && reanchoredCommentMessages.length > 0) {
      await broadcastMessageUpdateFrames(env, channelId, reanchoredCommentMessages as Record<string, unknown>[], "Inline comment reanchor", undefined, [], {
        wakeAllLiveAgents: false, attentionTargetInstanceIds: [], contentAuthority: contentAuthorityFromReceipt(receipt),
        ...(editPrecomputedRouting ? { precomputedRouting: editPrecomputedRouting } : {}),
      });
    }
    const launchRejections: MessageLaunchRejection[] = [];
    let presencePromise: Promise<typeof presence> | null = null;
    const ensurePresence = () => presence !== undefined
      ? Promise.resolve(presence)
      : (presencePromise ??= withPostgresMessageRequestScope(env, (readScope) => resolveEditPresence(env, channelId, readScope)).then((r) => (presence = r)));
    const postWakeTasks: Promise<unknown>[] = [maybeFanoutEditedChannelBlock(env, fanoutSpaceId, edited), notifyLiveChannelDocumentSessionExternalSync(env, channelId)];
    if (!ctx.skipLaunchDispatch && ctx.actorUserId && ctx.editedMessageId && (newSummons.length > 0 || summonMentions(ctx.editedBody).length > 0 || input.invocationSelections !== undefined)) {
      postWakeTasks.push(
        dispatchEditAddedSummons(env, {
          channelId, messageId: ctx.editedMessageId, entityVersion: ctx.entityVersion,
          prevBody: ctx.prevBody, editedBody: ctx.editedBody, actorUserId: ctx.actorUserId, newSummons, ensurePresence,
        }).then((rejected) => { if (rejected.length > 0) launchRejections.push(...rejected); }),
      );
    }
    if (ctx.editedSequence === 1 && ctx.actorUserId && ctx.editedMessageId) {
      postWakeTasks.push(syncAutomaticNameByFirstMessageEdit(env, {
        channelId,
        ...(typeof fanoutSpaceId === "string" && fanoutSpaceId ? { spaceId: fanoutSpaceId } : {}),
        messageId: ctx.editedMessageId,
        entityVersion: ctx.entityVersion,
        previousBody: storedPrevBody,
        body: ctx.editedBody,
        actorUserId: ctx.actorUserId,
      }).catch((error: unknown) => {
        captureServerErrorDiagnostic("edit_message.first_message_name_sync", error, { channelId, messageId: ctx.editedMessageId });
      }));
    }
    if (isSubstantiveChannelEdit({ previousBody: storedPrevBody, nextBody: ctx.editedBody, sequence: ctx.editedSequence })) {
      postWakeTasks.push(scheduleChannelAbout(env, {
        channelId, ...(typeof fanoutSpaceId === "string" && fanoutSpaceId ? { spaceId: fanoutSpaceId } : {}),
        event: { kind: ctx.editedSequence === 1 ? "first_message_edit" : "edit" },
      }).catch((error: unknown) => {
        captureServerErrorDiagnostic("edit_message.channel_about_schedule", error, { channelId, ...(ctx.editedMessageId ? { messageId: ctx.editedMessageId } : {}) });
      }));
    }
    if (!ctx.skipYjsSync) postWakeTasks.push(syncEditedChannelBlockToYjs(env, channelId, edited, ctx.actorUserId));
    await Promise.all(postWakeTasks);
    const editReceipt = editMentionScope ? { ...receipt, body: ctx.editedBody, wokenInstanceIds } : { ...receipt, body: ctx.editedBody };
    committedEditCursorSpans.set(editReceipt, computeEditCursorSpan(ctx.prevBody, ctx.editedBody));
    if (editMentionScope && ctx.actorUserId && ctx.editedMessageId) {
      committedEditPostCommits.set(editReceipt, {
        channelId, messageId: ctx.editedMessageId, entityVersion: ctx.entityVersion, previousBody: ctx.prevBody,
        body: ctx.editedBody, actorUserId: ctx.actorUserId, editedAt: typeof edited.editedAt === "string" ? edited.editedAt : new Date().toISOString(),
        launchRejections, wokenInstanceCount: wokenInstanceIds.length,
      });
    }
    return editReceipt;
  }
  const { receipt } = committed;
  if (committed.kind === "tombstone") {
    const { tombstone, fanoutSpaceId, audience } = committed;
    const contentAuthority = contentAuthorityFromReceipt(receipt);
    const reason = family === "delete-message" ? "deleted" : "recalled";
    await deliverChannelMessage(
      env, { ...tombstone, deliveryKind: "update", ...(contentAuthority ? { contentAuthority } : {}) },
      { recipientUserIds: audience.recipientUserIds, recipientNotifications: [], instanceOwnerUserIds: audience.instanceOwnerUserIds },
    );
    await maybeFanoutEditedChannelBlock(env, fanoutSpaceId, tombstone, reason, receipt.committedAt);
    if (typeof tombstone.messageId === "string" && input.skipYjsSync !== true) {
      await closeLiveChannelBlockSession(env, { channelId, blockId: tombstone.messageId, reason });
    }
    await notifyLiveChannelDocumentSessionExternalSync(env, channelId);
  }
  const metaSync = JSON.parse(mbt.planChannelCommandMetaSyncJson(family, shieldJson(receipt).json, input.skipYjsSync === true)) as {
    shouldSync: boolean; blockId?: string; entityVersion?: number; hasAttachments?: boolean;
  };
  if (metaSync.shouldSync && metaSync.blockId) {
    await syncLiveChannelBlockMeta(env, {
      channelId, blockId: metaSync.blockId,
      ...(metaSync.entityVersion !== undefined ? { entityVersion: metaSync.entityVersion } : {}),
      ...(metaSync.hasAttachments !== undefined ? { hasAttachments: metaSync.hasAttachments } : {}),
    });
  }
  return receipt;
}

function syncEditedChannelBlockToYjs(env: Env, channelId: string, edited: Record<string, unknown>, actorUserId?: string): Promise<void> {
  const se = shieldJson(edited);
  const ctx = parseShielded<{ blockId: string; entityVersion: number; body: string; authorLabel: string; authorId?: string; hasAttachments?: boolean } | null>(
    mbt.extractYjsEditSyncContextJson(se.json, actorUserId), se.shielded,
  );
  return ctx ? syncLiveChannelBlockEdit(env, { channelId, ...ctx }) : Promise.resolve();
}

export async function deliverDocumentPatchBatchSideEffects(
  env: Env, channelId: string, result: Record<string, unknown>, principal: AuthorityPrincipal,
  scope?: Parameters<typeof resolveEditPresence>[2], options?: { readonly skipLaunchDispatch?: boolean; readonly skipDocumentExternalSync?: boolean },
): Promise<{
  readonly receipt: Record<string, unknown>; readonly editedMessages: { message: Record<string, unknown>; previousBody: string }[];
  readonly tombstoneMessages: Record<string, unknown>[]; readonly wokenInstanceIds: string[]; readonly editPostCommits: CommittedEditPostCommit[];
}> {
  const { editedMessages, tombstoneMessages, reanchoredCommentMessages, fanoutSpaceId, liveRouting, ...receipt } = result;
  const edits = Array.isArray(editedMessages) ? (editedMessages as { message: Record<string, unknown>; previousBody: string }[]) : [];
  const tombstones = Array.isArray(tombstoneMessages) ? (tombstoneMessages as Record<string, unknown>[]) : [];
  const reanchoredComments = Array.isArray(reanchoredCommentMessages) ? (reanchoredCommentMessages as Record<string, unknown>[]) : [];
  const actorUserId = principal.kind === "user" ? principal.id : undefined;
  let precomputedRouting = isLiveRouting(liveRouting) ? liveRouting : undefined;
  const updates = [
    ...edits.map(({ message, previousBody }) => {
      const changed = typeof message.body === "string" && message.body !== previousBody;
      return { message: changed ? { ...message, previousBody } : message, routing: changed ? effectiveEditMentionScope(message, previousBody) : undefined };
    }),
    ...[...tombstones, ...reanchoredComments].map((message) => ({ message, routing: undefined })),
  ];
  const needsPresence = updates.some(({ routing }) => routing?.hasExact && !routing.hasBroadcast);
  const needsAudience = !precomputedRouting && updates.length > 0;
  let presence: Awaited<ReturnType<typeof resolveEditPresence>> | undefined;
  if (needsPresence || needsAudience) {
    const readWithScope = async (readScope: Parameters<typeof resolveEditPresence>[2]) => {
      if (needsPresence) presence = await resolveEditPresence(env, channelId, readScope);
      if (needsAudience) {
        const audience = await postgresMessageLiveAudience(env, channelId, readScope).catch(() => undefined);
        if (audience) precomputedRouting = { recipientUserIds: audience.recipientUserIds, recipientNotifications: [], instanceOwnerUserIds: audience.instanceOwnerUserIds };
      }
    };
    if (scope) await readWithScope(scope);
    else await withPostgresMessageRequestScope(env, readWithScope);
  }
  let presencePromise: Promise<typeof presence> | null = null;
  const ensurePresence = () => presence !== undefined
    ? Promise.resolve(presence)
    : (presencePromise ??= (scope
        ? resolveEditPresence(env, channelId, scope)
        : withPostgresMessageRequestScope(env, (readScope) => resolveEditPresence(env, channelId, readScope))
      ).then((r) => (presence = r)));
  const wokenByMessageId = new Map<string, Set<string>>(), allWoken = new Set<string>();
  for (const [idx, { message, routing }] of updates.entries()) {
    const body = typeof message.body === "string" ? message.body : "";
    const delivered = await deliverDocumentWork(
      env, { channelId, messageId: typeof message.messageId === "string" ? message.messageId : "", entityVersion: Number(message.entityVersion), body, actorUserId },
      planDocumentWork(routing, presence?.instanceRecords ?? [], { body }),
      (live, targets) => broadcastMessageUpdateFrames(env, channelId, [message], "Document patch", scope, targets, {
        ...live, ...(idx === updates.length - 1 ? { contentAuthority: contentAuthorityFromReceipt(receipt) } : {}),
        ...(precomputedRouting ? { precomputedRouting } : {}),
      }),
    );
    if (typeof message.messageId === "string" && delivered.length > 0) {
      let bucket = wokenByMessageId.get(message.messageId);
      if (!bucket) { bucket = new Set<string>(); wokenByMessageId.set(message.messageId, bucket); }
      for (const id of delivered) { bucket.add(id); allWoken.add(id); }
    }
  }
  const se = shieldJson(edits), st = shieldJson(tombstones);
  const wokenCounts = Object.fromEntries([...wokenByMessageId.entries()].map(([k, v]) => [k, v.size]));
  const postPlan = parseShielded<{
    substantivePatchEdit: "" | "first_message_edit" | "edit"; editPostCommits: CommittedEditPostCommit[];
    closeBlockIds: string[]; notifyExternalSync: boolean;
  }>(
    mbt.planDocumentPatchPostEffectsJson(
      channelId, se.json, st.json,
      edits.map(({ message, previousBody }) => isSubstantiveChannelEdit({
        previousBody, nextBody: typeof message.body === "string" ? message.body : "",
        sequence: typeof message.sequence === "number" ? message.sequence : undefined,
      })),
      JSON.stringify(wokenCounts), actorUserId, new Date().toISOString(),
    ),
    se.shielded || st.shielded,
  );
  const postTasks: Promise<unknown>[] = [
    ...edits.flatMap(({ message }) => [maybeFanoutEditedChannelBlock(env, fanoutSpaceId, message), syncEditedChannelBlockToYjs(env, channelId, message, actorUserId)]),
    ...tombstones.map((t) => maybeFanoutEditedChannelBlock(env, fanoutSpaceId, t, "recalled", receipt.committedAt)),
    ...postPlan.closeBlockIds.map((blockId) => closeLiveChannelBlockSession(env, { channelId, blockId, reason: "recalled" })),
  ];
  for (const entry of postPlan.editPostCommits) {
    const newSummons = addedSummonTexts(entry.previousBody, entry.body);
    if (options?.skipLaunchDispatch !== true && (newSummons.length > 0 || summonMentions(entry.body).length > 0)) {
      postTasks.push(
        dispatchEditAddedSummons(env, {
          channelId, messageId: entry.messageId, entityVersion: entry.entityVersion,
          prevBody: entry.previousBody, editedBody: entry.body, actorUserId: entry.actorUserId, newSummons, ensurePresence,
        }).then((rejected) => { if (rejected.length > 0) entry.launchRejections.push(...rejected); }),
      );
    }
  }
  const firstMessageEdit = actorUserId
    ? edits.find(({ message }) => message.sequence === 1 && typeof message.messageId === "string" && typeof message.body === "string")
    : undefined;
  if (firstMessageEdit && actorUserId) {
    const msg = firstMessageEdit.message;
    postTasks.push(syncAutomaticNameByFirstMessageEdit(env, {
      channelId,
      ...(typeof fanoutSpaceId === "string" && fanoutSpaceId ? { spaceId: fanoutSpaceId } : {}),
      messageId: msg.messageId as string,
      ...(typeof msg.entityVersion === "number" ? { entityVersion: msg.entityVersion } : {}),
      previousBody: firstMessageEdit.previousBody,
      body: msg.body as string,
      actorUserId,
    }).catch((error: unknown) => {
      captureServerErrorDiagnostic("document_patch.first_message_name_sync", error, { channelId, messageId: String(msg.messageId) });
    }));
  }
  if (postPlan.substantivePatchEdit) {
    postTasks.push(scheduleChannelAbout(env, {
      channelId, ...(typeof fanoutSpaceId === "string" && fanoutSpaceId ? { spaceId: fanoutSpaceId } : {}),
      event: { kind: postPlan.substantivePatchEdit },
    }).catch((error: unknown) => { captureServerErrorDiagnostic("document_patch.channel_about_schedule", error, { channelId }); }));
  }
  if (postPlan.notifyExternalSync && options?.skipDocumentExternalSync !== true) postTasks.push(notifyLiveChannelDocumentSessionExternalSync(env, channelId));
  if (postTasks.length > 0) await Promise.all(postTasks);
  return { receipt, editedMessages: edits, tombstoneMessages: tombstones, wokenInstanceIds: [...allWoken], editPostCommits: postPlan.editPostCommits };
}

export async function channelMessageMove(
  env: Env, channelId: string, kind: "move-message" | "revert-message-move", input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const { movedMessage, receipt, plan, precomputedRouting } = await withPostgresMessageRequestScope(env, async (scope) => {
    const { movedMessage, movedChildren, ...receipt } = await postgresMessageMove(env, kind, input, scope);
    const sm = movedMessage ? shieldJson(movedMessage) : { json: "", shielded: false };
    const sc = movedChildren ? shieldJson(movedChildren) : { json: "", shielded: false };
    const plan = parseShielded<{ updates: Record<string, unknown>[]; yjsTargets: Array<{ blockId: string; entityVersion: number }> }>(
      mbt.planChannelMoveUpdatesJson(sm.json, sc.json), sm.shielded || sc.shielded,
    );
    const audience = plan.updates.length > 0 ? await postgresMessageLiveAudience(env, channelId, scope).catch(() => undefined) : undefined;
    const precomputedRouting: LiveRouting | undefined = audience
      ? { recipientUserIds: audience.recipientUserIds, recipientNotifications: [], instanceOwnerUserIds: audience.instanceOwnerUserIds }
      : undefined;
    return { movedMessage, receipt, plan, precomputedRouting };
  });
  await Promise.all([
    broadcastMessageUpdateFrames(env, channelId, plan.updates, "Message move", undefined, undefined, {
      contentAuthority: contentAuthorityFromReceipt(receipt), ...(precomputedRouting ? { precomputedRouting } : {}),
    }),
    ...plan.yjsTargets.map((t) => syncLiveChannelBlockMeta(env, { channelId, ...t })),
    notifyLiveChannelDocumentSessionExternalSync(env, channelId),
  ]);
  return { ...receipt, ...(movedMessage ? { message: movedMessage } : {}) };
}

export const channelMessageMoves = (env: Env, input: Parameters<typeof postgresMessageMoves>[1]) =>
  withPostgresMessageRequestScope(env, (scope) => postgresMessageMoves(env, input, scope));

export const channelBlockHistory = (env: Env, input: Parameters<typeof postgresBlockHistory>[1]) =>
  withPostgresMessageRequestScope(env, (scope) => postgresBlockHistory(env, input, scope));

export async function channelBlockUndo(env: Env, channelId: string, input: Parameters<typeof postgresBlockUndo>[1]): Promise<Record<string, unknown>> {
  const { restored, fanoutSpaceId, receipt, precomputedRouting } = await withPostgresMessageRequestScope(env, async (scope) => {
    const { restoredMessage, fanoutSpaceId, ...receipt } = await postgresBlockUndo(env, input, scope);
    const restored = plainRecord(restoredMessage);
    const audience = restored ? await postgresMessageLiveAudience(env, channelId, scope).catch(() => undefined) : undefined;
    const precomputedRouting: LiveRouting | undefined = audience
      ? { recipientUserIds: audience.recipientUserIds, recipientNotifications: [], instanceOwnerUserIds: audience.instanceOwnerUserIds }
      : undefined;
    return { restored, fanoutSpaceId, receipt, precomputedRouting };
  });
  if (restored) {
    await Promise.all([
      broadcastMessageUpdateFrames(env, channelId, [restored], "Block undo", undefined, undefined, {
        contentAuthority: contentAuthorityFromReceipt(receipt), ...(precomputedRouting ? { precomputedRouting } : {}),
      }),
      maybeFanoutEditedChannelBlock(env, fanoutSpaceId, restored),
      syncEditedChannelBlockToYjs(env, channelId, restored, undefined),
      notifyLiveChannelDocumentSessionExternalSync(env, channelId),
    ]);
  }
  return { ...receipt, ...(restored ? { message: restored } : {}) };
}

async function deliverEditedRelayMessage(
  env: Env, channelId: string, result: Record<string, unknown>, label: string,
  recipientUserIds: string[] | undefined, scheduleBackground?: (task: Promise<unknown>) => void,
): Promise<Record<string, unknown>> {
  const { editedMessage, ...receipt } = result, edited = plainRecord(editedMessage);
  if (edited && recipientUserIds) {
    const sm = shieldJson([edited]), ca = contentAuthorityFromReceipt(receipt);
    const [frame] = parseShielded<Record<string, unknown>[]>(
      mbt.planBroadcastUpdateFramesJson(sm.json, false, [], false, [], ca ? JSON.stringify(ca) : ""), sm.shielded,
    );
    const broadcast = Promise.all([
      deliverChannelMessage(env, frame!, { recipientUserIds, recipientNotifications: [], instanceOwnerUserIds: [] }).catch((error: unknown) => {
        console.warn(`${label} live update failed`, { channelId, error: error instanceof Error ? error.message : String(error) });
      }),
      syncEditedChannelBlockToYjs(env, channelId, edited, undefined),
      notifyLiveChannelDocumentSessionExternalSync(env, channelId),
    ]);
    if (scheduleBackground) scheduleBackground(broadcast); else await broadcast;
  }
  return receipt;
}

async function updateAndReadRelayMessageRecipients(
  env: Env, channelId: string, label: string,
  update: (scope: Parameters<typeof postgresMessageLiveRecipientUserIds>[2]) => Promise<Record<string, unknown> | null>,
): Promise<{ result: Record<string, unknown>; recipientUserIds: string[] | undefined } | null> {
  return withPostgresMessageRequestScope(env, async (scope) => {
    const result = await update(scope);
    if (!result) return null;
    if (!plainRecord(result.editedMessage)) return { result, recipientUserIds: undefined };
    try {
      return { result, recipientUserIds: await postgresMessageLiveRecipientUserIds(env, channelId, scope) };
    } catch (error) {
      console.warn(`${label} live audience lookup failed`, { channelId, error: error instanceof Error ? error.message : String(error) });
      return { result, recipientUserIds: undefined };
    }
  });
}

export async function updateChannelWorkActivity(
  env: Env, channelId: string, input: Omit<Parameters<typeof postgresMessageUpdateWorkActivity>[1], "channelId">,
  scheduleBackground?: (task: Promise<unknown>) => void,
): Promise<Record<string, unknown> | null> {
  const updated = await updateAndReadRelayMessageRecipients(
    env, channelId, "Work activity", (scope) => postgresMessageUpdateWorkActivity(env, { ...input, channelId }, scope),
  );
  return updated ? deliverEditedRelayMessage(env, channelId, updated.result, "Work activity", updated.recipientUserIds, scheduleBackground) : null;
}

export async function updateChannelSystemNotice(
  env: Env, channelId: string, input: Omit<Parameters<typeof postgresMessageUpdateSystemNotice>[1], "channelId">,
  scheduleBackground?: (task: Promise<unknown>) => void,
): Promise<Record<string, unknown> | null> {
  const updated = await updateAndReadRelayMessageRecipients(
    env, channelId, "System notice", (scope) => postgresMessageUpdateSystemNotice(env, { ...input, channelId }, scope),
  );
  return updated ? deliverEditedRelayMessage(env, channelId, updated.result, "System notice", updated.recipientUserIds, scheduleBackground) : null;
}

async function publishChannelEvaluationTraceUpdates(env: Env, channelId: string, traces: readonly BlockEvaluationTraceRecord[]): Promise<void> {
  if (traces.length === 0) return;
  const recipientUserIds = await withPostgresMessageRequestScope(env, (scope) => postgresMessageLiveRecipientUserIds(env, channelId, scope));
  if (recipientUserIds.length === 0) return;
  await Promise.all(traces.map((trace) => {
    const event: ObservabilityEvent = {
      id: crypto.randomUUID(), type: "channel_evaluation_trace_updated",
      workspaceUserId: SYSTEM_ANNOTATION_AUTHOR, channelId, metadata: { trace }, timestamp: trace.updatedAt,
    };
    return deliverToAudience({
      env, label: "Channel evaluation trace", audience: { humans: recipientUserIds },
      request: (share) => runtimeJsonRequest(RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL, { recipientUserIds: [share.owner], event }),
    });
  }));
}

export async function upsertChannelEvaluationTrace(
  env: Env, channelId: string, input: Omit<ChannelEvaluationTraceUpsertInput, "channelId">, scheduleBackground?: (task: Promise<unknown>) => void,
): Promise<BlockEvaluationTraceRecord> {
  const { trace, settledStale } = await withPostgresMessageRequestScope(env, (scope) => postgresUpsertChannelEvaluationTrace(env, { ...input, channelId }, scope));
  const broadcast = publishChannelEvaluationTraceUpdates(env, channelId, [...settledStale, trace]).catch((error: unknown) => {
    console.warn("Channel evaluation trace broadcast failed", { channelId, evaluationId: trace.evaluationId, error: error instanceof Error ? error.message : String(error) });
  });
  if (scheduleBackground) scheduleBackground(broadcast); else await broadcast;
  return trace;
}

export async function settleChannelEvaluationTracesForInstance(
  env: Env, channelId: string, input: Omit<Parameters<typeof postgresSettleChannelEvaluationTracesForInstance>[1], "channelId">,
  scheduleBackground?: (task: Promise<unknown>) => void,
): Promise<BlockEvaluationTraceRecord[]> {
  const settled = await withPostgresMessageRequestScope(env, (scope) => postgresSettleChannelEvaluationTracesForInstance(env, { ...input, channelId }, scope));
  if (settled.length > 0) {
    const broadcast = publishChannelEvaluationTraceUpdates(env, channelId, settled).catch((error: unknown) => {
      console.warn("Settled evaluation trace broadcast failed", { channelId, actorInstanceId: input.actorInstanceId, error: error instanceof Error ? error.message : String(error) });
    });
    if (scheduleBackground) scheduleBackground(broadcast); else await broadcast;
  }
  return settled;
}

export const channelEvaluationTraces = (env: Env, input: { channelId: string; principal: AuthorityPrincipal; limit?: number }) =>
  withPostgresMessageRequestScope(env, (scope) => postgresListChannelEvaluationTraces(env, input, scope));

export interface GitHubFactUpsertOutcome { body: string; appMetadata: Record<string, unknown>; unchanged?: boolean; terminal?: boolean }
const MAX_GITHUB_FACT_UPSERT_ATTEMPTS = 3;

export async function upsertChannelAppFact<TMerge extends GitHubFactUpsertOutcome>(
  env: Env,
  input: {
    commandId: string; channelId: string; messageId: string; appAuthorId?: string; xmatrixAuthor?: true;
    principal: AuthorityPrincipal; subscriberInstanceIds?: readonly string[]; includeActivityProvenance?: boolean;
    scheduleAbout?: boolean; restingWakePrompt?: string; updateOnly?: boolean; underMessageId?: string;
    afterMessageId?: string; merge: (existingMetadata: Record<string, unknown> | undefined) => TMerge;
  },
): Promise<{ ok: true; mode: "appended" | "edited" | "unchanged"; messageId: string; outcome: TMerge; wokenLiveInstanceIds: string[]; wokenInstanceIds: string[] }> {
  const { channelId, messageId, appAuthorId, xmatrixAuthor, principal, includeActivityProvenance = true, scheduleAbout = true } = input;
  const authorLogId = xmatrixAuthor ? XMATRIX_SYSTEM_AUTHOR_ID : (appAuthorId ?? "github");
  const rawSubs = input.subscriberInstanceIds ?? [];
  const workFor = (o: TMerge): BlockWorkAudience => JSON.parse(mbt.planAppFactWorkAudienceJson(Boolean(o.terminal), rawSubs)) as BlockWorkAudience;
  const deliverResting = async (o: TMerge, receipt: Record<string, unknown>, plan: BlockWorkAudience, wokenLive: string[]) => [
    ...new Set([...wokenLive, ...(await wakeRestingAgentsForBlockChange(env, {
      channelId, messageId, entityVersion: Number(receipt.entityVersion ?? 1), body: input.restingWakePrompt ?? o.body, plan, wokenLiveInstanceIds: wokenLive,
    }))]),
  ];
  for (let attempt = 0; attempt < MAX_GITHUB_FACT_UPSERT_ATTEMPTS; attempt += 1) {
    const attemptCommandId = mbt.githubFactAttemptCommandId(input.commandId, attempt);
    let updatePhase: {
      updated: Awaited<ReturnType<typeof postgresMessageUpdateAppFact<TMerge>>>;
      audience: Awaited<ReturnType<typeof postgresMessageLiveAudience>> | undefined;
    };
    try {
      updatePhase = await withPostgresMessageRequestScope(env, async (scope) => {
        const updated = await postgresMessageUpdateAppFact(env, {
          commandId: attemptCommandId, channelId, messageId, ...(xmatrixAuthor ? { xmatrixAuthor: true as const } : { appAuthorId }), principal, merge: input.merge,
        }, scope);
        if (!updated || updated.unchanged || !plainRecord(updated.editedMessage)) return { updated, audience: undefined };
        try {
          return { updated, audience: await postgresMessageLiveAudience(env, channelId, scope) };
        } catch (error) {
          console.warn("App fact block live update failed", { appAuthorId: authorLogId, channelId, messageId, error: error instanceof Error ? error.message : String(error) });
          return { updated, audience: undefined };
        }
      });
    } catch (error) {
      if (error instanceof MessageAuthorityError && error.code === "message_version_conflict" && attempt + 1 < MAX_GITHUB_FACT_UPSERT_ATTEMPTS) continue;
      throw error;
    }
    const { updated, audience: updateAudience } = updatePhase;
    if (updated) {
      if (updated.unchanged) return { ok: true, mode: "unchanged", messageId, outcome: updated.outcome, wokenLiveInstanceIds: [], wokenInstanceIds: [] };
      const plan = workFor(updated.outcome), editedRec = plainRecord(updated.editedMessage);
      let wokenLiveInstanceIds: string[] = [];
      if (editedRec && updateAudience) {
        try {
          const { attachments: _a, reactions: _r, annotations: _n, thread: _t, ...message } = editedRec;
          const ca = contentAuthorityFromReceipt(updated.receipt);
          const delivery = await deliverChannelMessage(
            env, { ...message, deliveryKind: "update", ...(ca ? { contentAuthority: ca } : {}), ...blockWorkFields(plan) },
            { recipientUserIds: updateAudience.recipientUserIds, recipientNotifications: [], instanceOwnerUserIds: updateAudience.instanceOwnerUserIds },
          );
          wokenLiveInstanceIds = delivery.wokenInstanceIds;
          await Promise.all([syncEditedChannelBlockToYjs(env, channelId, editedRec, undefined), notifyLiveChannelDocumentSessionExternalSync(env, channelId)]);
        } catch (error) {
          console.warn("App fact block live update failed", { appAuthorId: authorLogId, channelId, messageId, error: error instanceof Error ? error.message : String(error) });
        }
      }
      const wokenInstanceIds = await deliverResting(updated.outcome, updated.receipt, plan, wokenLiveInstanceIds);
      const aboutKind = mbt.planAppFactAboutScheduleKind(scheduleAbout, includeActivityProvenance, Boolean(updated.outcome.terminal), "edited", false, 0);
      if (aboutKind !== "none") await scheduleChannelAbout(env, { channelId, event: { kind: aboutKind as "edit" } }).catch(() => undefined);
      return { ok: true, mode: "edited", messageId, outcome: updated.outcome, wokenLiveInstanceIds, wokenInstanceIds };
    }
    const outcome = input.merge(undefined);
    if (input.updateOnly) return { ok: true, mode: "unchanged", messageId, outcome, wokenLiveInstanceIds: [], wokenInstanceIds: [] };
    const sm = shieldJson(outcome.appMetadata);
    const af = parseShielded<{ appMetadata: Record<string, unknown>; placementFields: Record<string, string>; hasPlacement: boolean; residual: Record<string, unknown> }>(
      mbt.planAppFactAppendFieldsJson(sm.json, includeActivityProvenance, input.underMessageId, input.afterMessageId), sm.shielded,
    );
    const authorFields = xmatrixAuthor ? { xmatrixAuthor: true as const } : { appAuthorId };
    let committed: Record<string, unknown>;
    try {
      committed = await appendChannelMessage(env, channelId, {
        commandId: attemptCommandId, messageId, channelId, body: outcome.body, principal, ...authorFields, ...af.placementFields, residual: af.residual,
      });
    } catch (error) {
      const action = mbt.classifyAppFactAppendError(error instanceof MessageAuthorityError, error instanceof MessageAuthorityError ? error.code : "", af.hasPlacement, attempt);
      if (action === "fallback_tail") {
        try {
          committed = await appendChannelMessage(env, channelId, {
            commandId: mbt.buildBoundedRequestId(attemptCommandId, "tail", 200), messageId, channelId, body: outcome.body, principal,
            ...authorFields, residual: { appMetadata: af.appMetadata },
          });
        } catch (tailError) {
          const tailAction = mbt.classifyAppFactAppendError(
            tailError instanceof MessageAuthorityError,
            tailError instanceof MessageAuthorityError ? tailError.code : "",
            false,
            attempt,
          );
          if (tailAction === "retry") continue;
          throw tailError;
        }
      } else if (action === "retry") continue;
      else throw error;
    }
    if (committed.reused === true) return { ok: true, mode: "unchanged", messageId, outcome, wokenLiveInstanceIds: [], wokenInstanceIds: [] };
    const plan = workFor(outcome), snapshot = plainRecord(committed.senderSnapshot), sequence = Number(committed.sequence);
    let wokenLiveInstanceIds: string[] = [];
    if (snapshot) {
      const sc = shieldJson(committed), sb = shieldText(outcome.body), sam = shieldJson(af.appMetadata);
      const sf = shieldJson(productMessageSenderPresentation(snapshot, xmatrixAuthor ? "system" : "app", String(snapshot.identityId ?? authorLogId)));
      const deliveryPayload = parseShielded<Record<string, unknown> | null>(
        mbt.buildAppFactInitialDeliveryPayloadJson(
          channelId, messageId, sb.text, sc.json, shieldJson(messagePublicationEvidence(committed)).json,
          sf.json, sam.json, JSON.stringify(blockWorkFields(plan)), new Date().toISOString(),
        ),
        sc.shielded || sb.shielded || sam.shielded || sf.shielded,
      );
      if (deliveryPayload) {
        try {
          const audience = await withPostgresMessageRequestScope(env, (scope) => postgresMessageLiveAudience(env, channelId, scope));
          const delivery = await deliverChannelMessage(env, deliveryPayload, {
            recipientUserIds: audience.recipientUserIds, recipientNotifications: [], instanceOwnerUserIds: audience.instanceOwnerUserIds,
          });
          wokenLiveInstanceIds = delivery.wokenInstanceIds;
        } catch (error) {
          console.warn("App fact block initial live delivery failed", { appAuthorId: authorLogId, channelId, messageId, error: error instanceof Error ? error.message : String(error) });
        }
      }
    }
    const wokenInstanceIds = await deliverResting(outcome, committed, plan, wokenLiveInstanceIds);
    const aboutKind = mbt.planAppFactAboutScheduleKind(
      scheduleAbout, includeActivityProvenance, Boolean(outcome.terminal), "appended",
      Number.isSafeInteger(sequence), Number.isSafeInteger(sequence) ? sequence : 0,
    );
    if (aboutKind !== "none") await scheduleChannelAbout(env, { channelId, event: { kind: aboutKind as "first_message" | "new_message" } }).catch(() => undefined);
    return { ok: true, mode: "appended", messageId, outcome, wokenLiveInstanceIds, wokenInstanceIds };
  }
  throw new MessageAuthorityError("message_version_conflict", 409, "App fact block changed concurrently");
}

export const upsertChannelGitHubFact = <TMerge extends GitHubFactUpsertOutcome>(
  env: Env,
  input: {
    commandId: string; channelId: string; messageId: string; principal: AuthorityPrincipal;
    subscriberInstanceIds?: readonly string[]; underMessageId?: string; afterMessageId?: string;
    merge: (existingMetadata: Record<string, unknown> | undefined) => TMerge;
  },
) => upsertChannelAppFact(env, { ...input, appAuthorId: "github", includeActivityProvenance: true });

export const channelMessageAnnotations = (
  env: Env, input: { channelId: string; namespace?: string; annotationId?: string; messageId?: string; afterCreatedAt?: string; principal: AuthorityPrincipal },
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
  return { committed, afterCommit: async () => { await postBillingNotice(env, channelId, billingNotice); } };
}

export async function appendChannelMessage(
  env: Env, channelId: string, command: Record<string, unknown>, httpEvidence?: { agentSendFingerprint?: string },
): Promise<Record<string, unknown>> {
  const { committed, billingNotice, spaceId } = await withPostgresMessageRequestScope(env, async (scope) => {
    const routeRequestId = mbt.buildBoundedRequestId("message-route", String(command.commandId || crypto.randomUUID()), 200);
    const hadCachedRoute = scope?.database?.placementHints?.getChannelRoute(channelId) !== undefined;
    const routedCommand = Array.isArray(command.attachments) && command.attachments.length > 0
      ? { ...command, sealedAttachments: await sealAttachments(env, channelId, command) } : command;
    const runAppend = async (fresh: boolean) => {
      const placement = await postgresMessageRoute(env, channelId, routeRequestId, fresh ? { ...scope, fresh: true } : scope);
      const { spaceId } = placement;
      const { liveRouting, workTarget, billingNotice, ...committed } = await postgresMessageAppend(env, channelId, routedCommand, {
        ...scope, spaceId, placement, agentSendFingerprint: httpEvidence?.agentSendFingerprint,
      });
      bindAppendRouting(committed, liveRouting, workTarget);
      return { committed, billingNotice, spaceId };
    };
    try { return await runAppend(false); } catch (error) {
      if (!hadCachedRoute || !staleChannelRoute(error)) throw error;
      evictCachedMessageRoute(env, channelId, scope?.database);
      return await runAppend(true);
    }
  });
  await postBillingNotice(env, channelId, billingNotice);
  if (typeof command.appAuthorId === "string") {
    await armAppResultRetention(env, spaceId, command.appAuthorId).catch((error: unknown) =>
      console.warn("App result retention could not be armed", { error: error instanceof Error ? error.message : String(error) }),
    );
  }
  await notifyLiveChannelDocumentSessionExternalSync(env, channelId);
  return committed;
}

export type CommittedMessageWorkTarget = Exclude<ResolvedMessageWorkTarget, { mode: "bypass" }>;
type LiveRouting = MessageLiveRouting & { workTarget?: CommittedMessageWorkTarget };
const committedRouting = new WeakMap<object, LiveRouting>();
const committedWorkTargets = new WeakMap<object, CommittedMessageWorkTarget>();

const isCommittedWorkTarget = (value: unknown): value is CommittedMessageWorkTarget =>
  Boolean(plainRecord(value) && mbt.isCommittedWorkTargetJson(shieldJson(value).json));
export const committedWorkTarget = (committed: Record<string, unknown>): CommittedMessageWorkTarget | undefined => committedWorkTargets.get(committed);
const isLiveRouting = (value: unknown): value is LiveRouting => Boolean(plainRecord(value) && mbt.isLiveRoutingJson(shieldJson(value).json));

type CapturedCellResponse = { ownerUserId: string; ok: boolean; body: unknown };

async function openQuestionCardsAskedOfUser(
  env: Env, input: { channelId: string; holderUserId: string; scope?: Parameters<typeof postgresMessageLiveAudience>[2] },
): Promise<Record<string, { requestRef: string; text: string }[]>> {
  const requestId = mbt.buildBoundedRequestId(`norn-open-questions:${input.channelId}`, input.holderUserId, 160);
  try {
    const db = input.scope?.database ?? createPostgresAuthorityDatabase(env, {
      applicationName: "xmatrix-channel-open-questions", statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000,
    });
    const route = input.scope?.placement ?? (await postgresMessageRoute(env, input.channelId, requestId, { database: db }));
    return await new PostgresNornProgramRepository(db, route).openQuestionCardsByAsker({
      requestId, channelId: input.channelId, holderUserId: input.holderUserId,
    });
  } catch { return {}; }
}

export async function deliverChannelMessage(
  env: Env, payload: Omit<Record<string, unknown>, "recipientUserIds">, routing: LiveRouting,
  self?: RuntimeLiveDeliverySelf,
  options?: { fallbackWakeOnZeroWork?: boolean; scope?: Parameters<typeof postgresMessageLiveAudience>[2] },
): Promise<{ interruptedInstances: Omit<CommandResultInterrupt, "at">[]; wokenInstanceIds: string[] }> {
  const notifications = new Map(routing.recipientNotifications.flatMap((e) => (typeof e.userId === "string" ? [[e.userId, e] as const] : [])));
  const rawMetadata = plainRecord(payload.metadata), sanitizedMetadata = stripCallerWorkTargetMetadata(rawMetadata);
  const nonDocWake = isNonDocumentRuntimeRecord({
    messageId: typeof payload.messageId === "string" ? payload.messageId : undefined,
    body: typeof payload.body === "string" ? payload.body : undefined, metadata: sanitizedMetadata,
  });
  const sp = shieldJson(payload), sr = shieldJson(routing);
  const ssm = sanitizedMetadata ? shieldJson(sanitizedMetadata) : { json: "", shielded: false };
  const plan = parseShielded<{
    humans: string[]; instanceOwners: string[]; deliveredPayload: Record<string, unknown>; isUpdate: boolean;
    collectWoken: boolean; allowFallbackWake: boolean; humanSenderId: string; channelId: string;
    needsOpenQuestions: boolean; attachOnResponse: boolean;
  }>(
    mbt.planDeliverChannelMessageJson(
      sp.json, sr.json, ssm.json, sanitizedMetadata === rawMetadata, nonDocWake,
      options?.fallbackWakeOnZeroWork === true, routing.workTarget ? workTargetMetadataValue(routing.workTarget) : undefined,
    ),
    sp.shielded || sr.shielded || ssm.shielded,
  );
  const audience: RuntimeAudience = { humans: plan.humans, instanceOwners: plan.instanceOwners };
  const openQuestionsByInstance = plan.needsOpenQuestions
    ? (routing.openQuestionsByInstance ?? await openQuestionCardsAskedOfUser(env, {
        channelId: plan.channelId, holderUserId: plan.humanSenderId, ...(options?.scope ? { scope: options.scope } : {}),
      }))
    : undefined;
  const hasOpenQuestions = Boolean(openQuestionsByInstance && Object.keys(openQuestionsByInstance).length > 0);
  const dpS = shieldJson(plan.deliveredPayload), oqS = hasOpenQuestions ? shieldJson(openQuestionsByInstance) : { json: "", shielded: false };
  const responses: CapturedCellResponse[] = [];
  await deliverToAudience({
    env, audience, label: "Channel", ...(self ? { self } : {}),
    request: (share) => {
      const notif = share.human ? notifications.get(share.owner) : undefined;
      const sn = notif ? shieldJson(notif) : { json: "", shielded: false };
      return runtimeJsonRequest(RUNTIME_CHANNEL_MESSAGE_URL, parseShielded<Record<string, unknown>>(
        mbt.buildDeliveryShareRequestJson(dpS.json, share.owner, share.human, share.instances, sn.json, oqS.json, hasOpenQuestions, plan.allowFallbackWake),
        dpS.shielded || sn.shielded || oqS.shielded,
      ));
    },
    onResponse: plan.attachOnResponse
      ? async (share, res) => { if (share.instances) responses.push({ ownerUserId: share.owner, ok: res.ok, body: res.ok ? await res.json().catch(() => null) : null }); }
      : undefined,
  });
  const sres = shieldJson(responses);
  const firstPass = parseShielded<{
    wokenInstanceIds: string[]; interruptedInstances: Omit<CommandResultInterrupt, "at">[];
    fallbackCandidate?: { id: string; ownerUserId: string };
  }>(
    mbt.reduceDeliveryAgentResponsesJson(sres.json, plan.collectWoken, !plan.isUpdate, plan.allowFallbackWake, plan.isUpdate, plan.allowFallbackWake, undefined),
    sres.shielded,
  );
  if (!firstPass.fallbackCandidate) {
    return { interruptedInstances: firstPass.interruptedInstances, wokenInstanceIds: firstPass.wokenInstanceIds };
  }
  const fbPayload = parseShielded<Record<string, unknown>>(
    mbt.buildFallbackWorkPayloadJson(dpS.json, ssm.json, firstPass.fallbackCandidate.id), dpS.shielded || ssm.shielded,
  );
  const fbResponses: CapturedCellResponse[] = [];
  await deliverToAudience({
    env, audience: { humans: [], instanceOwners: [firstPass.fallbackCandidate.ownerUserId] }, label: "Channel", ...(self ? { self } : {}),
    request: () => runtimeJsonRequest(RUNTIME_CHANNEL_MESSAGE_URL, {
      ...fbPayload, wakeSubscriberInstanceIds: [firstPass.fallbackCandidate!.id],
      wakeOnlyTargetedSubscribers: true, recipientUserIds: [], instances: true,
    }),
    onResponse: async (share, res) => { if (share.instances) fbResponses.push({ ownerUserId: share.owner, ok: res.ok, body: res.ok ? await res.json().catch(() => null) : null }); },
  });
  const scomb = shieldJson([...responses, ...fbResponses]);
  const finalRes = parseShielded<{ wokenInstanceIds: string[]; interruptedInstances: Omit<CommandResultInterrupt, "at">[] }>(
    mbt.reduceDeliveryAgentResponsesJson(scomb.json, true, !plan.isUpdate, false, plan.isUpdate, false, undefined), scomb.shielded,
  );
  return { interruptedInstances: finalRes.interruptedInstances, wokenInstanceIds: [...new Set([...firstPass.wokenInstanceIds, ...finalRes.wokenInstanceIds])] };
}

export async function deliverTargetedAgentWorkMessage(
  env: Env,
  input: {
    readonly channelId: string; readonly messageId: string; readonly sequence: number; readonly body: string;
    readonly from: Record<string, unknown>; readonly sentAt: string; readonly instanceId: string;
    readonly ownerUserId: string; readonly metadata?: Record<string, unknown>;
  },
): Promise<{ readonly delivered: boolean; readonly receiptVerified: boolean }> {
  const baseMeta = stripCallerWorkTargetMetadata(input.metadata);
  const sb = shieldText(input.body), sf = shieldJson(input.from), sm = baseMeta ? shieldJson(baseMeta) : { json: "", shielded: false };
  const reqBody = parseShielded<Record<string, unknown>>(
    mbt.buildTargetedAgentWorkPayloadJson(input.channelId, input.messageId, input.sequence, sb.text, sf.json, input.sentAt, input.instanceId, sm.json),
    sb.shielded || sf.shielded || sm.shielded,
  );
  const responses: CapturedCellResponse[] = [];
  await deliverToAudience({
    env, audience: { humans: [], instanceOwners: [input.ownerUserId] }, label: "Channel",
    request: () => runtimeJsonRequest(RUNTIME_CHANNEL_MESSAGE_URL, reqBody),
    onResponse: async (share, res) => { if (share.instances) responses.push({ ownerUserId: share.owner, ok: res.ok, body: res.ok ? await res.json().catch(() => null) : null }); },
  });
  const reduced = JSON.parse(
    mbt.reduceDeliveryAgentResponsesJson(shieldJson(responses).json, true, false, false, false, false, input.instanceId),
  ) as { targetedDelivered: boolean; receiptVerified: boolean };
  return { delivered: reduced.targetedDelivered, receiptVerified: reduced.receiptVerified };
}

export function committedLiveRouting(committed: Record<string, unknown>): LiveRouting | undefined {
  return committed.containerKind !== undefined && committed.containerKind !== "channel" ? undefined : committedRouting.get(committed);
}

export async function readSpaceAttentionProjection(env: Env, spaceId: string, subjectId: string): Promise<Record<string, unknown>[]> {
  const principal = JSON.parse(mbt.parseSpaceAttentionSubjectJson(subjectId)) as { kind: "user" | "agent"; id: string } | null;
  if (!principal) throw new Error("Space attention principal is invalid");
  const summaries = await channelCatalogAttention(env, { spaceId, principal });
  return summaries.map((summary) => ({ channelId: String(summary.channelId), subjectId, summary }));
}

async function sealAttachments(env: Env, channelId: string, command: Record<string, unknown>): Promise<Record<string, unknown>[]> {
  const sc = shieldJson(command), decision = mbt.resolveAttachmentOwnerUserIdJson(sc.json);
  if (!decision.ok) throw new MessageAuthorityError(decision.code, decision.status, decision.message);
  return sealMessageAttachments(env, {
    channelId, messageId: command.messageId, actorUserId: parseShielded<string>(decision.payloadJson, sc.shielded), attachments: command.attachments,
  });
}

export const channelMessageHistory = (
  env: Env, input: Parameters<typeof postgresMessageHistory>[1],
): Promise<Record<string, unknown>> => withPostgresMessageRequestScope(env, (scope) => postgresMessageHistory(env, input, scope));

export const channelEditedMessagesSince = (
  env: Env, input: Parameters<typeof postgresMessageEditedSince>[1],
): ReturnType<typeof postgresMessageEditedSince> => withPostgresMessageRequestScope(env, (scope) => postgresMessageEditedSince(env, input, scope));

export function selectAgentRunWorkBlockId(messages: readonly unknown[], instanceId: string): string | undefined {
  const standaloneFlags = messages.map((raw) => {
    const body = typeof plainRecord(raw)?.body === "string" ? (plainRecord(raw)!.body as string) : "";
    const invocation = body ? parseConnectorInvocation(body) : null;
    return Boolean(invocation && body.slice(invocation.end).trim().length === 0);
  });
  const sm = shieldJson(messages), si = shieldText(instanceId);
  const res = mbt.selectAgentRunWorkBlockId(sm.json, si.text, standaloneFlags);
  return res !== undefined ? unshieldValue(res, sm.shielded || si.shielded) : undefined;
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

export const channelMessageOutline = (env: Env, input: { channelId: string; principal: AuthorityPrincipal; limit?: number }) =>
  withPostgresMessageRequestScope(env, (scope) => postgresMessageOutline(env, input, scope));

export const acknowledgeChannelMessage = (env: Env, channelId: string, input: Record<string, unknown>, options?: { spaceId?: string }) =>
  postgresMessageAcknowledge(env, channelId, input, options?.spaceId ? { spaceId: options.spaceId } : undefined);

export async function publishChannelLiveDelivery(
  env: Env, waitUntil: (task: Promise<unknown>) => void, channelId: string,
  payload: Omit<Record<string, unknown>, "recipientUserIds">, self?: RuntimeLiveDeliverySelf, committedRouting?: LiveRouting,
): Promise<void> {
  if (payload.containerKind !== undefined && payload.containerKind !== "channel") return;
  const routing = committedRouting ?? await withPostgresMessageRequestScope(env, (scope) =>
    postgresMessageLiveDeliveryRouting(env, channelId, String(payload.messageId || ""), scope),
  );
  const delivered = deliverChannelMessage(env, payload, routing, self);
  const nonDocWake = isNonDocumentRuntimeRecord({
    messageId: typeof payload.messageId === "string" ? payload.messageId : undefined,
    body: typeof payload.body === "string" ? payload.body : undefined, metadata: plainRecord(payload.metadata),
  });
  const sp = shieldJson(payload), sn = shieldJson(routing.recipientNotifications);
  const plan = parseShielded<{ skipDelivery: boolean; addressedUserIds: string[]; shouldPush: boolean; messageId: string; canRecordInterrupt: boolean }>(
    mbt.planChannelLiveDeliveryJson(sp.json, sn.json, nonDocWake, Boolean(env.PUSH_CONFIG)), sp.shielded || sn.shielded,
  );
  if (plan.shouldPush) {
    waitUntil(Promise.resolve().then(async () => {
      const config = pushConfig(env.PUSH_CONFIG), devices = pushDevices(env);
      const notifications = await messagePushNotifications({
        channelId, payload, userIds: plan.addressedUserIds, pages: () => pageTitles(env), allowedOrigins: shareLinkOrigins(env),
      });
      await Promise.all(notifications.map(({ userIds, notification }) => pushToPeople({ config, devices, userIds, notification })));
    }).catch(() => { console.error("Push delivery failed"); }));
  }
  const { interruptedInstances } = await delivered;
  if (interruptedInstances.length > 0 && plan.canRecordInterrupt) {
    try { await recordCommandResult(env, { channelId, messageId: plan.messageId, key: "interrupt", entry: { interrupts: interruptedInstances } }); }
    catch (error) { console.warn("Interrupt command result recording failed", { channelId, messageId: plan.messageId, error: error instanceof Error ? error.message : String(error) }); }
  }
}

export async function publishChannelMemberRead(
  env: Env,
  input: {
    channelId: string; subjectId: string; readSequence: number; actorUserId: string;
    attention?: import("@xmatrix/protocol").ChannelAttentionSummary;
    freshInkReadState?: import("@xmatrix/protocol").ChannelFreshInkReadState; viewerOnly?: boolean;
  },
): Promise<boolean> {
  const recipientUserIds = input.viewerOnly ? [] : (await withPostgresMessageRequestScope(env, (scope) =>
    postgresMessageLiveRecipientUserIds(env, input.channelId, scope),
  )).filter((userId) => userId !== input.actorUserId);
  const readEvent = channelMemberReadEvent(input), attentionEvent = channelAttentionUpdatedEvent(input);
  await deliverToAudience({
    env, label: "Channel observable", audience: { humans: [...recipientUserIds, input.actorUserId] },
    request: (share) => runtimeJsonRequest(RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL, {
      recipientUserIds: [share.owner], event: share.owner === input.actorUserId ? attentionEvent : readEvent,
    }),
  });
  return true;
}

export async function markCardAnswered(
  env: Env, channelId: string, messageId: string, userId: string, options?: { spaceId?: string },
): Promise<void> {
  try {
    const result = await acknowledgeChannelMessage(env, channelId, {
      commandId: mbt.buildCardAnsweredCommandId(channelId, userId, crypto.randomUUID()),
      channelId, principal: { kind: "user", id: userId }, sequence: 0, responded: true, respondedMessageId: messageId,
    }, options);
    const sr = shieldJson(result);
    const plan = parseShielded<{ shouldPublish: boolean; readSequence?: number; attention?: import("@xmatrix/protocol").ChannelAttentionSummary }>(
      mbt.planMarkCardAnsweredResultJson(sr.json), sr.shielded,
    );
    if (!plan.shouldPublish) return;
    await publishChannelMemberRead(env, {
      channelId, subjectId: `user:${userId}`, readSequence: plan.readSequence ?? 0, actorUserId: userId,
      ...(plan.attention ? { attention: plan.attention } : {}),
    });
  } catch (error) {
    console.error("Card answered mark failed", { channelId, error: error instanceof Error ? error.message : String(error) });
  }
}

export function scheduleChannelLiveDelivery(
  env: Env, waitUntil: (task: Promise<unknown>) => void, channelId: string,
  payload: Omit<Record<string, unknown>, "recipientUserIds">, committedRouting?: LiveRouting,
): void {
  waitUntil(publishChannelLiveDelivery(env, waitUntil, channelId, payload, undefined, committedRouting).catch((error: unknown) => {
    console.error("Channel family live delivery failed", { channelId, error: error instanceof Error ? error.message : String(error) });
  }));
}
