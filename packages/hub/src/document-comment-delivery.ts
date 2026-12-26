import { atomicAttentionTargets, type DatabasePlacementContext } from "@xmatrix/db";
import {
  classifyCrystallizeTarget, isAddressableAgentInstance, parseAutoLaunchMentions,
  selectCommentResolverAgent, type ChannelDocumentCommentView, type InstanceRecord,
} from "@xmatrix/protocol";
import {
  acknowledgeAgentInboxWake,
  deliverAgentInboxWake,
  persistDocumentCommentInboxWakes,
  type DocumentCommentInboxEntry,
} from "./agent-inbox";
import type { AuthUser } from "./auth";
import type { ChannelDocumentWindow } from "./channel-document-adapter";
import { updateCrossSourceDocumentComment } from "./channel-document-comments-store";
import { evaluateCrystallizePlan } from "./channel-inline-comments";
import { publishDocumentCommentsChanged } from "./channel-live-judgment";
import { allowsRestingWake, planDocumentWork } from "./channel-messages";
import { shareLinkOrigins } from "./deployment-origins";
import { DocumentTransactionHttpError, type DocumentWriteActor } from "./document-transactions";
import {
  createDocumentWorkDispatcher,
  type DocumentWorkDeliveryPlan,
  type DocumentWorkEvent,
} from "./document-work-dispatch";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS } from "./postgres-authority-http";
import { postgresMessageRoute } from "./postgres-message-authority";
import { messagePushNotifications, pageTitles, pushConfig, pushDevices, pushToPeople } from "./push/notify";
import { dispatchRegistrationInput, wakeRestingInstances } from "./registration-launch-dispatch";
import { effectiveEditMentionScope } from "./runtime-transport/channel-message-frame";
import { getChannel } from "./space-reads";
import type { Env } from "./types";
import { wakeRestingAgentsForBlockChange } from "./unified-block-wake";

type FlowCommentWorkEvent = DocumentWorkEvent & {
  readonly surface: "channel_comment";
};

function commentPrompt(input: {
  readonly comment: ChannelDocumentCommentView;
  readonly channelId: string;
  readonly anchor?: string;
  readonly request: string;
  readonly actor: DocumentWriteActor;
  readonly crystallize?: { to?: string };
  readonly stripExcerpt: boolean;
}): string {
  const { comment, channelId, anchor, request, actor, crystallize, stripExcerpt } = input;
  return [
    `Document comment ${comment.id} in Channel ${channelId}${anchor ? ` on block ${anchor}` : ""}.`,
    `Read the discussion with xmatrix channel doc comment list ${channelId}.`,
    `[xMatrix document placement] Reply inside this inline comment using ⟦doc comment reply:${comment.id} final⟧…⟦/doc⟧.`,
    ...(crystallize ? ["Apply the discussion to the selected text, then use xmatrix channel doc comment resolve."] : []),
    // A recipient may not have access to embedded Pages. Never forward their excerpts or replies.
    ...(!stripExcerpt ? [
      `Selected text: ${comment.quote}`,
      `Comment from ${crystallize ? comment.authorLabel : actor.from.label}: ${crystallize ? comment.body : request}`,
    ] : []),
  ].join("\n");
}

async function resolveMentionedHumanUserIds(
  env: Env,
  input: {
    readonly channelId: string;
    readonly body: string;
    readonly actor: DocumentWriteActor;
    readonly placement?: DatabasePlacementContext;
  },
): Promise<string[]> {
  if (!/[@＠]/u.test(input.body)) return [];
  try {
    const requestId = `doc-comment-humans:${crypto.randomUUID()}`;
    const placement = input.placement ?? await postgresMessageRoute(env, input.channelId, requestId)
      .then(route => ({ spaceId: route.spaceId, shardId: route.shardId, placementEpoch: route.placementEpoch }));
    if (!placement) return [];
    const senderSubjectId = input.actor.principal.kind === "user"
      ? `user:${input.actor.principal.id}`
      : `agent:${input.actor.run?.instanceId ?? input.actor.principal.id}`;
    const database = createPostgresAuthorityDatabase(env, {
      applicationName: "xmatrix-doc-comment-human-push",
      ...POSTGRES_AUTHORITY_TIMEOUTS,
    });
    const targets = await database.transaction(
      { requestId, operation: "document_comment.human_mentions", statement: "single_read", placement },
      tx => atomicAttentionTargets(tx, {
        spaceId: placement.spaceId,
        channelId: input.channelId,
        body: input.body,
        senderSubjectId,
      }),
    );
    return [...targets.keys()]
      .filter(subjectId => subjectId.startsWith("user:"))
      .map(subjectId => subjectId.slice("user:".length));
  } catch {
    return [];
  }
}

async function pushDocumentCommentToHumans(
  env: Env,
  input: {
    readonly channelId: string;
    readonly eventId: string;
    readonly actor: DocumentWriteActor;
    readonly comment: ChannelDocumentCommentView;
    readonly request: string;
    readonly isReply: boolean;
    readonly stripExcerpt: boolean;
    readonly placement?: DatabasePlacementContext;
  },
): Promise<void> {
  if (!env.PUSH_CONFIG) return;
  const recipients = new Set(await resolveMentionedHumanUserIds(env, {
    channelId: input.channelId,
    body: input.request,
    actor: input.actor,
    placement: input.placement,
  }));
  const commentAuthorUserId = input.comment.authorUserId?.trim();
  if (input.isReply && commentAuthorUserId &&
      (input.actor.principal.kind !== "user" || commentAuthorUserId !== input.actor.principal.id)) {
    recipients.add(commentAuthorUserId);
  }
  const userIds = [...recipients];
  if (userIds.length === 0) return;
  try {
    const config = pushConfig(env.PUSH_CONFIG);
    const devices = pushDevices(env);
    const previewBody = input.stripExcerpt ? "New comment in discussion" : input.request;
    const notifications = await messagePushNotifications({
      channelId: input.channelId,
      payload: {
        messageId: input.eventId,
        from: input.actor.from,
        body: previewBody,
      },
      userIds,
      pages: () => pageTitles(env),
      allowedOrigins: shareLinkOrigins(env),
    });
    await Promise.all(notifications.map(({ userIds: batchUserIds, notification }) =>
      pushToPeople({ config, devices, userIds: batchUserIds, notification })));
  } catch {
    console.error("Document comment push delivery failed");
  }
}

/** Only the new input can request work. A quote, past reply or re-anchor cannot. */
export async function notifyDocumentCommentAgents(env: Env, input: {
  channelId: string; authUser: AuthUser; actor: DocumentWriteActor;
  comment: ChannelDocumentCommentView; window: ChannelDocumentWindow;
  body?: string; crystallize?: { to?: string }; launch?: boolean;
  isReply?: boolean;
  waitUntil?: (task: Promise<unknown>) => void;
}): Promise<{ deliveryFailed?: boolean }> {
  const { channelId, authUser, actor, comment, crystallize } = input;
  let request = input.body ?? "";
  const isAgentQuietReply = !crystallize && actor.principal.kind !== "user" && !/[@＠]/u.test(request);
  if (isAgentQuietReply && !env.PUSH_CONFIG) return {};
  const failure = { deliveryFailed: true };
  try {
    const instances = isAgentQuietReply
      ? []
      : await loadChannelResolverInstances(env, channelId, actor.principal);
    if (crystallize) {
      const targetSpec = classifyCrystallizeTarget(crystallize.to);
      if (!targetSpec.ok) return failure;
      const plan = evaluateCrystallizePlan({
        currentStatus: "open", callerIsAgent: !!actor.run, hasTargetChannel: true, targetSpec,
        peerResolver: selectCommentResolverAgent({
          instances: instances.map(record => ({ ...record, label: `${record.agentName}:${record.channelInstanceId}` })),
          excludeInstanceId: actor.run?.instanceId,
        }),
      });
      if (!plan.ok) return failure;
      if (!plan.decision.postsTriggerMessage) return {};
      request = `@${plan.resolverAgentName ?? "auto"}`;
    }
    const scope = effectiveEditMentionScope({ body: request });
    const summons = parseAutoLaunchMentions(request);
    const peers = instances.filter(record => record.id !== actor.run?.instanceId && isAddressableAgentInstance(record));
    const peerById = new Map(peers.map(peer => [peer.id, peer]));
    const workPlan = planDocumentWork(scope, peers, {
      body: request,
      surface: "channel_comment",
      actorKind: actor.principal.kind === "user" ? "user" : "agent",
      isCrystallize: Boolean(crystallize),
      explicitOnly: actor.principal.kind !== "user" || Boolean(crystallize),
      crossSourceRestricted: Boolean(comment.crossSource),
      hasNewSummon: summons.length > 0,
    });
    const { audience, liveIds, resting } = workPlan;
    const anchor = comment.startBlockId ?? comment.sourceSpans?.[0]?.placement?.blockId;
    const version = comment.version ?? 1;
    const eventId = `doc-comment:${comment.id}:${version}`;
    const from: Record<string, unknown> = {
      ...actor.from,
      ...(actor.run ? { instanceId: actor.run.instanceId } : {}),
    };
    const addressedPeers = audience.mode === "all"
      ? peers
      : audience.mode === "targets"
        ? audience.instanceIds.map(id => peerById.get(id)).filter((peer): peer is InstanceRecord => Boolean(peer))
        : [];
    const targetPeerIds = addressedPeers.map(peer => peer.id);
    const interruptRequested = audience.mode === "targets" || scope.hasBroadcast;
    const steerAllowed = audience.mode === "all" && !scope.hasBroadcast;

    let persistedPlacement: DatabasePlacementContext | undefined;
    let persistedByInstance = new Map<string, DocumentCommentInboxEntry>();
    let computedPrompt = "";
    let summonFailed = false;

    const dispatch = createDocumentWorkDispatcher<FlowCommentWorkEvent>({
      persistInbox: async (_event, plan: DocumentWorkDeliveryPlan) => {
        computedPrompt = commentPrompt({
          comment, channelId, anchor, request, actor, crystallize,
          stripExcerpt: plan.stripExcerpt,
        });
        if (targetPeerIds.length === 0) return;
        const persisted = await persistDocumentCommentInboxWakes(env, {
          channelId,
          commentId: comment.id,
          version,
          ...(anchor ? { anchorBlockId: anchor } : {}),
          targetInstanceIds: targetPeerIds,
          body: computedPrompt,
          from,
          interruptRequested,
          steerAllowed,
        });
        persistedPlacement = persisted.placement;
        persistedByInstance = new Map(persisted.entries.map(entry => [entry.instanceId, entry]));
      },
      deliverLive: async () => {
        if (liveIds.length === 0 || persistedByInstance.size === 0) return [];
        const settled = await Promise.all(liveIds.map(async (instanceId) => {
          const entry = persistedByInstance.get(instanceId);
          const peer = peerById.get(instanceId);
          if (!entry || !peer) return undefined;
          const result = await deliverAgentInboxWake(env, {
            channelId,
            instanceId,
            wake: entry.wake,
            instanceOwnerUserIds: [peer.registration.ownerUserId],
          }).catch(() => ({ delivered: false, unsupported: false }));
          return result.delivered ? instanceId : undefined;
        }));
        return settled.filter((id): id is string => Boolean(id));
      },
      wakeResting: async (_event, _plan, liveDeliveredIds) => {
        if (resting.mode === "none") return [];
        const liveSet = new Set(liveDeliveredIds);
        let wokenIds: string[];
        if (resting.mode === "targets") {
          const ids = resting.instanceIds.filter(id => !liveSet.has(id));
          const settled = await Promise.all(ids.map(async (instanceId) => {
            const sourceMessageId = persistedByInstance.get(instanceId)?.inboxId ?? eventId;
            const woke = await wakeRestingInstances(env, {
              commandId: `doc-work:${eventId}:${instanceId}`.slice(0, 200),
              channelId,
              sourceMessageId,
              targetInstanceId: instanceId,
              sourceEntityVersion: version,
              prompt: computedPrompt,
              actorUserId: actor.run?.ownerUserId ?? authUser.id,
            }).catch(() => ({ woken: [] as Array<{ instanceId: string }> }));
            return woke.woken.map(item => item.instanceId);
          }));
          wokenIds = [...new Set(settled.flat())];
        } else {
          const fallbackInboxId = persistedByInstance.values().next().value?.inboxId ?? eventId;
          wokenIds = await wakeRestingAgentsForBlockChange(env, {
            channelId,
            messageId: fallbackInboxId,
            entityVersion: version,
            body: computedPrompt,
            actorUserId: actor.run?.ownerUserId ?? authUser.id,
            plan: resting,
            wokenLiveInstanceIds: liveDeliveredIds,
          });
        }
        // A waking Run starts with `prompt` as its initial turn. Acknowledge its
        // durable inbox row so reconnecting does not replay the same comment twice.
        if (persistedPlacement && wokenIds.length > 0) {
          await Promise.all(wokenIds.map(async (instanceId) => {
            const entry = persistedByInstance.get(instanceId);
            if (!entry) return;
            await acknowledgeAgentInboxWake(env, {
              requestId: `doc-comment-wake-ack:${comment.id}:${version}:${instanceId}`.slice(0, 200),
              spaceId: persistedPlacement!.spaceId,
              channelId,
              inboxId: entry.inboxId,
              instanceId,
              placement: persistedPlacement,
            }).catch(() => false);
          }));
        }
        return wokenIds;
      },
      dispatchSummons: async (_event, plan) => {
        if (!computedPrompt) {
          computedPrompt = commentPrompt({
            comment, channelId, anchor, request, actor, crystallize,
            stripExcerpt: plan.stripExcerpt,
          });
        }
        for (const [index, summon] of summons.entries()) {
          if (summon.error || (actor.run && !input.launch)) { summonFailed = true; continue; }
          await dispatchRegistrationInput({
            env,
            commandId: `${eventId}:launch:${index}`,
            channelId,
            actorUserId: actor.run?.ownerUserId ?? authUser.id,
            body: computedPrompt,
            tags: summon.tags,
          });
        }
      },
      notifyHumans: async (_event, plan) => {
        if (crystallize || !env.PUSH_CONFIG) return;
        const task = pushDocumentCommentToHumans(env, {
          channelId,
          eventId,
          actor,
          comment,
          request,
          isReply: Boolean(input.isReply),
          stripExcerpt: plan.stripExcerpt,
          placement: persistedPlacement,
        });
        if (input.waitUntil) {
          input.waitUntil(task);
          return;
        }
        await task;
      },
    });

    const outcome = await dispatch({
      surface: "channel_comment",
      actorKind: actor.principal.kind === "user" ? "user" : "agent",
      isCrystallize: Boolean(crystallize),
      isLifecycleControl: !allowsRestingWake(request),
      hasBroadcast: scope.hasBroadcast,
      hasExactTarget: scope.hasExact,
      hasNewSummon: summons.length > 0,
      crossSourceRestricted: Boolean(comment.crossSource),
    });

    if (audience.mode === "none" && !summons.length) {
      return scope.hasExact || crystallize ? failure : {};
    }
    const received = new Set([...outcome.liveDeliveredIds, ...outcome.restingWokenIds]);
    let failed = summonFailed || (scope.hasExact && audience.mode === "none");
    if (audience.mode !== "none" && peers.length) {
      failed = failed || (audience.mode === "targets"
        ? audience.instanceIds.some(id => !received.has(id))
        : received.size === 0);
    }
    return failed ? failure : {};
  } catch {
    return failure;
  }
}

export async function loadChannelResolverInstances(
  env: Env,
  channelId: string,
  principal: DocumentWriteActor["principal"],
): Promise<readonly InstanceRecord[]> {
  return await getChannel(env, { channelId, principal, purpose: "comment-crystallize-resolver", includeQuota: false })
    .then((result) => {
      const records = (result.channel as { instanceRecords?: InstanceRecord[] }).instanceRecords;
      return Array.isArray(records) ? records : [];
    });
}


export async function updateDocumentThread(env: Env,
  input: Parameters<typeof updateCrossSourceDocumentComment>[1] & {
    launch?: boolean;
    waitUntil?: (task: Promise<unknown>) => void;
  }) {
  const comment = await updateCrossSourceDocumentComment(env, input);
  if (!comment) return null;
  if (comment.reused) return { comment };
  const { channelId, update } = input;
  await publishDocumentCommentsChanged(env, channelId);
  if (update.action !== "reply" && update.action !== "crystallize") return { comment };
  const delivery = await notifyDocumentCommentAgents(env, {
    ...input,
    comment,
    ...(update.action === "reply" ? { body: update.body, isReply: true } : { crystallize: update }),
  });
  if (update.action === "crystallize" && delivery.deliveryFailed) {
    const { commentId, authUser, actor, authorLabel, window } = input;
    await updateCrossSourceDocumentComment(env, {
      channelId, commentId, authUser, actor, authorLabel, window,
      update: { action: "reopen" }, expectedVersion: comment.version,
    });
    await publishDocumentCommentsChanged(env, channelId);
    throw new DocumentTransactionHttpError("resolver_unavailable", 409, "Could not reach the resolver");
  }
  return { comment, ...delivery };
}
