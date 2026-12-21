import {
  addressesInstance, classifyCrystallizeTarget, parseAutoLaunchMentions,
  selectCommentResolverAgent, type ChannelDocumentCommentView,
} from "@xmatrix/protocol";
import type { AuthUser } from "./auth";
import type { ChannelDocumentWindow } from "./channel-document-adapter";
import { evaluateCrystallizePlan } from "./channel-inline-comments";
import { deliverTargetedAgentWorkMessage } from "./channel-messages";
import type { DocumentWriteActor } from "./document-transactions";
import { getChannel } from "./space-reads";
import { publishDocumentCommentsChanged } from "./channel-live-judgment";
import { updateCrossSourceDocumentComment } from "./channel-document-comments-store";
import { DocumentTransactionHttpError } from "./document-transactions";
import type { InstanceRecord } from "@xmatrix/protocol";
import { dispatchRegistrationInput, wakeRestingInstances } from "./registration-launch-dispatch";
import type { Env } from "./types";

/** Only the new input can request work. A quote, past reply or re-anchor cannot. */
export async function notifyDocumentCommentAgents(env: Env, input: {
  channelId: string; authUser: AuthUser; actor: DocumentWriteActor;
  comment: ChannelDocumentCommentView; window: ChannelDocumentWindow;
  body?: string; crystallize?: { to?: string }; launch?: boolean;
}): Promise<{ deliveryFailed?: boolean }> {
  const { channelId, authUser, actor, comment, window, crystallize } = input;
  let request = input.body ?? "";
  if (!crystallize && !/[@＠]/u.test(request)) return {};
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
    const targets = instances.filter(record => record.id !== actor.run?.instanceId &&
      addressesInstance(request, { names: [record.agentName, record.registrationPresentation?.displayName],
        ordinal: record.channelInstanceId }));
    const summons = parseAutoLaunchMentions(request);
    if (crystallize && !targets.length && !summons.length) return failure;
    const source = window.chunks.find(chunk => chunk.chunkId === comment.startBlockId);
    const eventId = `doc-comment:${comment.id}:${comment.version}`;
    const prompt = [
      `Document comment ${comment.id} in Channel ${channelId} on block ${comment.startBlockId}.`,
      `Read with xmatrix channel doc comment list ${channelId}. Reply using xmatrix channel doc comment reply.`,
      ...(crystallize ? ["Apply the discussion to the selected text, then use xmatrix channel doc comment resolve."] : []),
      // A recipient may not have access to embedded Pages. Never forward their excerpts or replies.
      ...(!comment.crossSource ? [
        `Selected text: ${comment.quote}`,
        `Comment from ${crystallize ? comment.authorLabel : actor.from.label}: ${crystallize ? comment.body : request}`,
      ] : []),
    ].join("\n");
    let failed = false;
    for (const target of targets) {
      const { delivered } = await deliverTargetedAgentWorkMessage(env, {
        channelId, messageId: eventId, sequence: source?.sequence ?? 0, body: prompt, from: actor.from,
        sentAt: new Date().toISOString(), instanceId: target.id, ownerUserId: target.registration.ownerUserId,
      });
      if (!delivered) {
        const result = await wakeRestingInstances(env, {
          commandId: `${eventId}:${target.id}`, channelId, sourceMessageId: eventId, targetInstanceId: target.id, prompt,
        });
        if (!result.woken.length) failed = true;
      }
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
    })
    .catch(() => []);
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
