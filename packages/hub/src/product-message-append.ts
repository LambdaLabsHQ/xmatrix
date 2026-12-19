import { isNonDocumentRuntimeRecord, messagePublicationEvidence } from "@xmatrix/protocol";
import { appendChannelMessage, channelMessageResult, committedLiveRouting, publishChannelLiveDelivery, upsertChannelAppFact } from "./channel-messages";
import type { ChannelAboutTriggerEvent } from "./channel-about-policy";
import { scheduleChannelAbout } from "./channel-about-schedule";
import type { AuthorityPrincipal } from "./product-message-command";
import { productMessageSenderPresentation } from "./message-sender-presentation";
import type { Env } from "./types";
import { connectorMessageWakeTarget } from "./connector-message-delivery";
import { wakeRestingAgentsForBlockChange } from "./unified-block-wake";

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

/**
 * Decides the Channel About trigger event for a product-internal message append
 * (`dispatchProductMessageAppend`), covering Norn prompts/answers, connector
 * calls (`xmatrix call`), inbound connector/app messages, cross-channel replies,
 * and Memory Dream posts while skipping idempotent replays, non-text system or
 * activity kinds, and Hub system notices (`xmatrixSystemNotice: true`).
 */
export function productMessageAppendAboutEvent(
  command: Record<string, unknown>,
  committed: Record<string, unknown>,
): ChannelAboutTriggerEvent | undefined {
  if (committed.reused === true) return undefined;
  const messageKind = typeof command.messageKind === "string" ? command.messageKind : undefined;
  if (messageKind && messageKind !== "xmatrix.message.text") return undefined;
  const appMetadata = record(record(command.residual)?.appMetadata);
  if (appMetadata?.xmatrixSystemNotice === true) return undefined;
  const messageId = typeof command.messageId === "string" ? command.messageId : "";
  if (isNonDocumentRuntimeRecord({
    messageId: messageId || undefined,
    body: typeof command.body === "string" ? command.body : undefined,
    metadata: appMetadata,
  })) return undefined;
  const sequence = Number(committed.sequence);
  if (!Number.isSafeInteger(sequence) || sequence < 1) return undefined;
  if (sequence === 1) return { kind: "first_message" };
  if (messageId.startsWith("norn-answer:")) return { kind: "final_turn" };
  return { kind: "new_message" };
}

/**
 * A message the Hub writes itself reaches live readers the same way a sent
 * one does. The Durable Object authority broadcast every append; on
 * PostgreSQL only the two send routes published, so notices, Automation
 * facts and GitHub posts were stored but seen only after a reload, and never
 * reached a live Agent. Delivery follows the commit: its failure is logged,
 * never turned into a failed append.
 */
export async function deliverCommittedProductMessage(
  env: Env,
  channelId: string,
  command: Record<string, unknown>,
  committed: Record<string, unknown>,
  publish: typeof publishChannelLiveDelivery = publishChannelLiveDelivery,
): Promise<void> {
  const snapshot = record(committed.senderSnapshot) ?? record(command.senderSnapshot);
  const messageId = typeof command.messageId === "string" ? command.messageId : undefined;
  const sequence = Number(committed.sequence);
  if (!snapshot || !messageId || !Number.isSafeInteger(sequence) || sequence < 1) return;
  const kind = snapshot.kind === "agent" || snapshot.kind === "app" || snapshot.kind === "system" ? snapshot.kind : "user";
  const authorId = String(snapshot.identityId ?? record(command.principal)?.id ?? "");
  const residual = record(command.residual);
  const metadata = record(residual?.appMetadata);
  try {
    await publish(env, () => {}, channelId, {
      channelId,
      messageId,
      sequence,
      ...messagePublicationEvidence(committed),
      body: typeof command.body === "string" ? command.body : "",
      from: productMessageSenderPresentation(snapshot, kind, authorId),
      sentAt: typeof committed.committedAt === "string" ? committed.committedAt : new Date().toISOString(),
      clientMessageId: messageId,
      ...(typeof residual?.replyToMessageId === "string" ? { replyToMessageId: residual.replyToMessageId } : {}),
      ...(typeof committed.position === "string" ? { position: committed.position } : {}),
      ...(typeof command.afterMessageId === "string" ? { afterMessageId: command.afterMessageId } : {}),
      ...(metadata ? { metadata } : {}),
      ...(Array.isArray(committed.attachments) && committed.attachments.length
        ? { attachments: committed.attachments } : {}),
      ...(Array.isArray(command.wakeSubscriberInstanceIds)
        ? { wakeSubscriberInstanceIds: command.wakeSubscriberInstanceIds } : {}),
    }, undefined, committedLiveRouting(committed));
  } catch (error) {
    console.error("Product message live delivery failed", {
      channelId, messageId, error: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Append a product-internal message in PostgreSQL and deliver it live once committed. */
export async function dispatchProductMessageAppend(
  env: Env,
  channelId: string,
  command: Record<string, unknown>,
  options?: {
    scheduleBackground?: (task: Promise<unknown>) => void;
  },
): Promise<Response> {
  const { wakeSubscriberInstanceIds: _wakeSubscriberInstanceIds, upsertFact, ...appendCommand } = command;
  if (
    upsertFact === true
    && typeof appendCommand.appAuthorId === "string"
    && typeof appendCommand.messageId === "string"
    && typeof appendCommand.commandId === "string"
    && record(appendCommand.principal)
  ) {
    const residual = record(appendCommand.residual);
    const appMetadata = record(residual?.appMetadata) ?? {};
    const body = typeof appendCommand.body === "string" ? appendCommand.body : "";
    const result = await channelMessageResult(() =>
      upsertChannelAppFact(env, {
        commandId: String(appendCommand.commandId),
        channelId,
        messageId: String(appendCommand.messageId),
        appAuthorId: String(appendCommand.appAuthorId),
        principal: appendCommand.principal as AuthorityPrincipal,
        includeActivityProvenance: false,
        ...(typeof appendCommand.underMessageId === "string" ? { underMessageId: appendCommand.underMessageId } : {}),
        ...(typeof appendCommand.afterMessageId === "string" ? { afterMessageId: appendCommand.afterMessageId } : {}),
        merge: (existingMetadata) => {
          const prevEventId = typeof existingMetadata?.xmatrixFactEventId === "string" ? existingMetadata.xmatrixFactEventId : undefined;
          const nextEventId = typeof appMetadata.xmatrixFactEventId === "string" ? appMetadata.xmatrixFactEventId : undefined;
          const prevRank = typeof existingMetadata?.xmatrixFactRank === "number" && Number.isFinite(existingMetadata.xmatrixFactRank)
            ? existingMetadata.xmatrixFactRank : undefined;
          const nextRank = typeof appMetadata.xmatrixFactRank === "number" && Number.isFinite(appMetadata.xmatrixFactRank)
            ? appMetadata.xmatrixFactRank : undefined;
          const regressed = prevRank !== undefined && nextRank !== undefined && nextRank < prevRank;
          const unchanged = regressed || Boolean(prevEventId && nextEventId && prevEventId === nextEventId);
          return { body, appMetadata, terminal: true, unchanged };
        },
      }),
    );
    if (!result.ok) return result.response;
    return Response.json(result.payload, { headers: { "cache-control": "no-store" } });
  }
  const result = await channelMessageResult(() => appendChannelMessage(env, channelId, appendCommand));
  if (!result.ok) return result.response;
  if (result.payload.reused === true) return Response.json(result.payload, { headers: { "cache-control": "no-store" } });
  await deliverCommittedProductMessage(env, channelId, command, result.payload);
  const aboutEvent = productMessageAppendAboutEvent(appendCommand, result.payload);
  if (aboutEvent) {
    const aboutTask = scheduleChannelAbout(env, { channelId, event: aboutEvent }).catch(() => undefined);
    if (options?.scheduleBackground) {
      try { options.scheduleBackground(aboutTask); }
      catch { await aboutTask; }
    } else {
      await aboutTask;
    }
  }
  const snapshot = record(result.payload.senderSnapshot);
  const target = connectorMessageWakeTarget({ from: snapshot ?? {},
    metadata: record(command.residual)?.appMetadata });
  if (target) {
    const instanceIds = target.instanceId ? [target.instanceId] : Array.isArray(command.wakeSubscriberInstanceIds)
      ? command.wakeSubscriberInstanceIds.filter((id): id is string => typeof id === "string" && Boolean(id.trim()))
      : undefined;
    await wakeRestingAgentsForBlockChange(env, {
      channelId, messageId: String(command.messageId), entityVersion: Number(result.payload.entityVersion ?? 1),
      body: String(command.body ?? ""), plan: instanceIds ? { mode: "targets", instanceIds } : { mode: "all" },
    });
  }
  return Response.json(result.payload, { headers: { "cache-control": "no-store" } });
}
