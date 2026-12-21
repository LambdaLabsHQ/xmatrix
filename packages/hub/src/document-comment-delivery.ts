import {
  classifyCrystallizeTarget, isAddressableAgentInstance, parseAutoLaunchMentions,
  selectCommentResolverAgent, type ChannelDocumentCommentView,
} from "@xmatrix/protocol";
import type { AuthUser } from "./auth";
import type { ChannelDocumentWindow } from "./channel-document-adapter";
import { evaluateCrystallizePlan } from "./channel-inline-comments";
import { deliverChannelMessage, deliverDocumentWork, planDocumentWork } from "./channel-messages";
import { effectiveEditMentionScope } from "./runtime-transport/channel-message-frame";
import type { DocumentWriteActor } from "./document-transactions";
import { getChannel } from "./space-reads";
import { publishDocumentCommentsChanged } from "./channel-live-judgment";
import { updateCrossSourceDocumentComment } from "./channel-document-comments-store";
import { DocumentTransactionHttpError } from "./document-transactions";
import type { InstanceRecord } from "@xmatrix/protocol";
import { dispatchRegistrationInput } from "./registration-launch-dispatch";
import type { Env } from "./types";

/** Only the new input can request work. A quote, past reply or re-anchor cannot. */
export async function notifyDocumentCommentAgents(env: Env, input: {
  channelId: string; authUser: AuthUser; actor: DocumentWriteActor;
  comment: ChannelDocumentCommentView; window: ChannelDocumentWindow;
  body?: string; crystallize?: { to?: string }; launch?: boolean;
}): Promise<{ deliveryFailed?: boolean }> {
  const { channelId, authUser, actor, comment, window, crystallize } = input;
  let request = input.body ?? "";
  if (!crystallize && actor.principal.kind !== "user" && !/[@＠]/u.test(request)) return {};
  const failure = { deliveryFailed: true };
  try {
    const instances = await loadChannelResolverInstances(env, channelId, actor.principal);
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
    // Human input follows document edits. An Agent answering a comment must
    // explicitly address a peer. Delegation never falls back to all peers.
    const plan = planDocumentWork(scope, peers, {
      body: request, explicitOnly: actor.principal.kind !== "user" || Boolean(crystallize),
    });
    const { audience } = plan;
    if (audience.mode === "none" && !summons.length) return scope.hasExact || crystallize ? failure : {};
    const anchor = comment.startBlockId ?? comment.sourceSpans?.[0]?.placement?.blockId;
    const source = window.chunks.find(chunk => chunk.chunkId === anchor);
    const version = comment.version ?? 1;
    const eventId = `doc-comment:${comment.id}:${version}`;
    const prompt = [
      `Document comment ${comment.id} in Channel ${channelId}${anchor ? ` on block ${anchor}` : ""}.`,
      `Read the discussion with xmatrix channel doc comment list ${channelId}.`,
      `[xMatrix document placement] Reply inside this inline comment using ⟦doc comment reply:${comment.id} final⟧…⟦/doc⟧.`,
      ...(crystallize ? ["Apply the discussion to the selected text, then use xmatrix channel doc comment resolve."] : []),
      // A recipient may not have access to embedded Pages. Never forward their excerpts or replies.
      ...(!comment.crossSource ? [
        `Selected text: ${comment.quote}`,
        `Comment from ${crystallize ? comment.authorLabel : actor.from.label}: ${crystallize ? comment.body : request}`,
      ] : []),
    ].join("\n");
    let failed = scope.hasExact && audience.mode === "none";
    if (audience.mode !== "none" && peers.length) {
      const received = new Set(await deliverDocumentWork(env, {
        channelId, messageId: eventId, entityVersion: version, body: prompt,
      }, plan, async (live, targets) => {
        if (!live.wakeAllLiveAgents && !targets.length) return [];
        const owners = peers.filter(peer => live.wakeAllLiveAgents || targets.includes(peer.id))
          .map(peer => peer.registration.ownerUserId);
        const result = await deliverChannelMessage(env, {
          channelId, messageId: eventId, sequence: source?.sequence || 1, body: prompt,
          from: { ...actor.from, ...(actor.run ? { instanceId: actor.run.instanceId } : {}) },
          sentAt: new Date().toISOString(), ...live,
          ...(targets.length ? { wakeSubscriberInstanceIds: targets, wakeOnlyTargetedSubscribers: true } : {}),
        }, { recipientUserIds: [], recipientNotifications: [], instanceOwnerUserIds: [...new Set(owners)] });
        return result.wokenInstanceIds;
      }));
      failed = audience.mode === "targets" ? audience.instanceIds.some(id => !received.has(id)) : received.size === 0;
    }
    for (const [index, summon] of summons.entries()) {
      if (summon.error || (actor.run && !input.launch)) { failed = true; continue; }
      await dispatchRegistrationInput({ env, commandId: `${eventId}:launch:${index}`,
        channelId, actorUserId: actor.run?.ownerUserId ?? authUser.id, body: prompt, tags: summon.tags });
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
  input: Parameters<typeof updateCrossSourceDocumentComment>[1] & { launch?: boolean }) {
  const comment = await updateCrossSourceDocumentComment(env, input);
  if (!comment) return null;
  if (comment.reused) return { comment };
  const { channelId, update } = input;
  await publishDocumentCommentsChanged(env, channelId);
  if (update.action !== "reply" && update.action !== "crystallize") return { comment };
  const delivery = await notifyDocumentCommentAgents(env, { ...input, comment,
    ...(update.action === "reply" ? { body: update.body } : { crystallize: update }),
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
