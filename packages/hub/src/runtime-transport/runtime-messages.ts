import { plainRecord, type BlockEvaluationTraceRecord, type ChannelActivity } from "@xmatrix/protocol";
import { crossChannelReplyOrigin } from "../product-cross-channel-reply";
import { RuntimeAuthorityOperationError } from "./runtime-operation-failure";
import type { Env } from "../types";
import {
  acknowledgeChannelMessage,
  appendChannelMessage,
  channelEditedMessagesSince,
  channelMessageHistory,
  committedLiveRouting,
  committedWorkTarget,
  publishChannelLiveDelivery,
  settleChannelEvaluationTracesForInstance,
  updateChannelSystemNotice,
  updateChannelWorkActivity,
  upsertChannelEvaluationTrace,
} from "../channel-messages";
import { productMessageSenderPresentation } from "../message-sender-presentation";
import { dispatchProductMessagePostCommit, productMessageControlFinishesBeforeResponse } from "../product-message-post-commit";
import { AgentLaunchHandoverUnavailable } from "../agent-launch-coordinator-wake";
import type { RuntimeLiveDeliverySelf } from "./runtime-principal-delivery";
import { postgresMessageFailure } from "../postgres-message-authority";
import { omitUndefined, trimNonEmpty } from "./relay-socket-port-shared";

export interface RuntimeMessages {
  append(
    input: Record<string, unknown>,
    context?: Readonly<{ actorUserId?: string; senderRunId?: string }>,
  ): Promise<Record<string, unknown>>;
  acknowledge(input: Record<string, unknown>): Promise<Record<string, unknown>>;
  updateWorkActivity?(input: {
    commandId?: string;
    channelId: string;
    messageId: string;
    principal: { kind: "agent"; id: string; writeProof: import("@xmatrix/db").AgentChannelRunProof };
    activity: Extract<ChannelActivity, { kind: "work" }>;
  }): Promise<Record<string, unknown> | null>;
  updateSystemNotice?(input: Parameters<typeof updateChannelSystemNotice>[2] & { channelId: string }): Promise<Record<string, unknown> | null>;
  upsertEvaluationTrace?(input: Parameters<typeof upsertChannelEvaluationTrace>[2] & { channelId: string }): Promise<BlockEvaluationTraceRecord>;
  settleEvaluationTracesForInstance?(
    input: Parameters<typeof settleChannelEvaluationTracesForInstance>[2] & { channelId: string },
  ): Promise<BlockEvaluationTraceRecord[]>;
}

export function runtimeMessages(
  env: Env,
  scheduleBackground?: (task: Promise<unknown>) => void,
  runtimeSelf?: { cellName: () => string; fetch(request: Request): Promise<Response> },
): RuntimeMessages {
  const channelCall = <T, I extends { channelId?: unknown }>(
    family: string,
    input: I,
    work: (channelId: string) => Promise<T>,
  ) => messageCall(family, () => work(requiredChannelId(family, input)));

  return {
    acknowledge: (input) => channelCall("acknowledge-message", input, (id) => acknowledgeChannelMessage(env, id, input)),
    updateWorkActivity: (input) => channelCall("update-work-activity", input, (id) => updateChannelWorkActivity(env, id, input, scheduleBackground)),
    updateSystemNotice: (input) => channelCall("update-system-notice", input, (id) => updateChannelSystemNotice(env, id, input, scheduleBackground)),
    upsertEvaluationTrace: (input) => channelCall("upsert-evaluation-trace", input, (id) => upsertChannelEvaluationTrace(env, id, input, scheduleBackground)),
    settleEvaluationTracesForInstance: (input) => channelCall("settle-evaluation-traces", input, (id) =>
      settleChannelEvaluationTracesForInstance(env, id, input, scheduleBackground)),

    async append(input, context) {
      const channelId = requiredChannelId("append-message", input);
      const payload = await messageCall("append-message", () => appendChannelMessage(env, channelId, input));
      const senderSnapshot = plainRecord(payload.senderSnapshot) ?? plainRecord(input.senderSnapshot);
      const principal = plainRecord(input.principal);
      const senderKind: "agent" | "user" = principal?.kind === "agent" ? "agent" : "user";
      const senderId = typeof principal?.id === "string" ? principal.id : "";
      const sequence = Number(payload.sequence);
      const body = typeof input.body === "string" ? input.body : "";
      const sentAt = typeof payload.committedAt === "string" ? payload.committedAt : new Date().toISOString();
      const from = senderSnapshot
        ? productMessageSenderPresentation(senderSnapshot, senderKind, senderId)
        : { identityId: senderId, kind: senderKind, label: senderId, userId: "" };
      const self: RuntimeLiveDeliverySelf | undefined = runtimeSelf
        ? { cellName: runtimeSelf.cellName(), fetch: (request) => runtimeSelf.fetch(request) }
        : undefined;
      const residual = plainRecord(input.residual);
      const afterMessageId = typeof residual?.afterMessageId === "string"
        ? residual.afterMessageId
        : trimNonEmpty(input.afterMessageId);
      const appMetadata = plainRecord(residual?.appMetadata);
      const liveDelivery = publishChannelLiveDelivery(env, scheduleBackground ?? (() => {}), channelId, omitUndefined({
        channelId,
        messageId: input.messageId,
        sequence,
        position: typeof payload.position === "string" ? payload.position : undefined,
        parentMessageId: typeof payload.parentMessageId === "string" ? payload.parentMessageId : undefined,
        afterMessageId,
        body,
        from,
        sentAt,
        clientMessageId: input.messageId,
        replyToMessageId: typeof residual?.replyToMessageId === "string" ? residual.replyToMessageId : undefined,
        metadata: appMetadata,
      }), self, committedLiveRouting(payload)).catch((error: unknown) => {
        console.error("Channel family Agent live delivery failed", {
          channelId, messageId: input.messageId, error: error instanceof Error ? error.message : String(error),
        });
      });

      const actorUserId = context?.actorUserId ?? (typeof senderSnapshot?.userId === "string" ? senderSnapshot.userId : "");
      const postCommit = actorUserId && Number.isSafeInteger(sequence) && sequence > 0
        ? dispatchProductMessagePostCommit(omitUndefined({
          env,
          channelId,
          messageId: String(input.messageId),
          body,
          messageKind: typeof input.messageKind === "string" ? input.messageKind : undefined,
          actorUserId,
          senderKind,
          senderId,
          senderInstanceId: typeof senderSnapshot?.instanceId === "string" ? senderSnapshot.instanceId : undefined,
          committedAt: sentAt,
          scheduleBackground,
          senderRunId: context?.senderRunId || undefined,
          sequence,
          replyOrigin: crossChannelReplyOrigin(payload.replyOrigin),
          workTarget: committedWorkTarget(payload),
        }))
        : Promise.resolve();
      const logged = postCommit.catch((error: unknown) => {
        console.error("Channel family Agent post-commit failed", {
          channelId, messageId: input.messageId, error: error instanceof Error ? error.message : String(error),
        });
      });
      if (productMessageControlFinishesBeforeResponse(body)) {
        await postCommit.catch((error: unknown) => {
          if (error instanceof AgentLaunchHandoverUnavailable) throw error;
        });
      }
      const background = Promise.all([liveDelivery, logged]).then(() => undefined);
      if (scheduleBackground) scheduleBackground(background);
      else await background;
      return payload;
    },
  };
}

export async function messageCall<T = Record<string, unknown>>(family: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const failure = postgresMessageFailure(error);
    throw new RuntimeAuthorityOperationError(family, failure.status, {
      ...failure.body,
      ...(failure.diagnosticId ? { diagnosticId: failure.diagnosticId } : {}),
      ...(failure.reason ? { reason: failure.reason } : {}),
    }, failure.reported);
  }
}

export function channelHistoryAs(env: Env, input: Parameters<typeof channelMessageHistory>[1]): Promise<Record<string, unknown>> {
  return messageCall("channel-history", () => channelMessageHistory(env, input));
}

export function channelEditedMessagesSinceAs(env: Env, input: Parameters<typeof channelEditedMessagesSince>[1]): ReturnType<typeof channelEditedMessagesSince> {
  return messageCall("channel-edited-since", () => channelEditedMessagesSince(env, input));
}

function requiredChannelId(family: string, input: { channelId?: unknown }): string {
  const channelId = typeof input.channelId === "string" ? input.channelId : "";
  if (!channelId) throw new RuntimeAuthorityOperationError(family, 400, { error: "channelId is required" });
  return channelId;
}

export function runtimeCommandId(prefix: string, identity?: string): string {
  return `${prefix}:${identity?.trim() || crypto.randomUUID()}`.slice(0, 200);
}

export function runtimeVersionedCommandId(prefix: string, identity: string, expectedVersion: number): string {
  return runtimeCommandId(prefix, `${identity}:${expectedVersion}`);
}

export function recordValue(value: unknown, field: string): Record<string, unknown> {
  const record = plainRecord(value);
  if (!record) throw new Error(`PostgreSQL response is missing ${field}`);
  return record;
}
