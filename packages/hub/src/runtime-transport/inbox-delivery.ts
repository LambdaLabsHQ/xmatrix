import {
  AGENT_INBOX_INSTRUCTIONS,
  QUESTIONNAIRE_ANSWER_WAKE_KIND,
  isQuestionnaireAnswerMetadata,
  plainRecord,
  type AgentInstructionKind,
  type MessageSender,
} from "@xmatrix/protocol";
import {
  AGENT_INBOX_DOCUMENT_COMMENT_CAPABILITY,
  AGENT_INBOX_FRAME_CAPABILITY,
  type AgentInstanceServerMessage,
} from "@xmatrix/protocol/connections/agent-instance";
import { questionnaireResumePrompt } from "../questionnaire-answer";
import { omitUndefined } from "./relay-socket-port-shared";

type InboxFrame = Extract<AgentInstanceServerMessage, { type: "agent_inbox_wake" }>;
const system: MessageSender = { kind: "system", label: "xMatrix", userId: "", email: "" };

function documentCommentSender(raw: unknown): MessageSender {
  const from = plainRecord(raw);
  if (!from || typeof from.label !== "string" || !from.label.trim()) return system;
  const kind = from.kind === "user" || from.kind === "agent" || from.kind === "app" || from.kind === "system" ? from.kind : "system";
  return omitUndefined({
    kind, label: from.label,
    userId: typeof from.userId === "string" ? from.userId : "",
    email: typeof from.email === "string" ? from.email : "",
    identityId: typeof from.identityId === "string" ? from.identityId : undefined,
    instanceId: typeof from.instanceId === "string" ? from.instanceId : undefined,
  });
}

export function inboxDelivery(
  wake: InboxFrame,
  capabilities?: readonly string[],
  recipient?: { run: { runId: string; instanceId: string }; principal: { ownerUserId: string } },
): AgentInstanceServerMessage | undefined {
  const { channelId, inboxId: messageId, payload, wakeKind } = wake;
  if (wakeKind === QUESTIONNAIRE_ANSWER_WAKE_KIND && isQuestionnaireAnswerMetadata(payload)) {
    // Reuse the inbox id for the initial prompt and replay. CLI echo
    // suppression acknowledges it once, without answering another RPC.
    if (payload.parkedRunId !== undefined && payload.parkedRunId !== recipient?.run.runId) {
      const body = questionnaireResumePrompt(payload);
      return { type: "channel_message_received", ackRequired: true, prompt: body,
        message: { channelId, messageId, from: system, body, sentAt: new Date().toISOString() } };
    }
    if (capabilities?.includes(AGENT_INBOX_FRAME_CAPABILITY)) return wake;
    return {
      type: "channel_message_received",
      ackRequired: true,
      message: { channelId, messageId, from: system, body: "", metadata: payload, sentAt: new Date().toISOString() },
    };
  }
  const { kinds, capability, idPrefix } = AGENT_INBOX_INSTRUCTIONS;
  if (!messageId.startsWith(idPrefix) || !Object.hasOwn(kinds, wakeKind)) return undefined;
  const { body, sentAt } = payload;
  const metadata = plainRecord(payload.metadata);
  if (!metadata || typeof body !== "string" || typeof sentAt !== "string") return undefined;
  if (wakeKind === "capacity-retry") {
    const retry = plainRecord(metadata.xmatrixTurnRetry);
    if (!recipient || !retry || retry.runId !== recipient.run.runId || retry.instanceId !== recipient.run.instanceId ||
        retry.ownerUserId !== recipient.principal.ownerUserId ||
        typeof retry.expiresAt !== "number" || retry.expiresAt <= Date.now()) return undefined;
  }
  if (metadata.xmatrixPrivateConnectorResultOwner !== undefined &&
      metadata.xmatrixPrivateConnectorResultOwner !== recipient?.principal.ownerUserId) return undefined;
  if (wakeKind === "document-comment") {
    const delivery = plainRecord(metadata.xmatrixDocumentCommentDelivery);
    const interruptRequested = delivery?.interruptRequested === true;
    const steerAllowed = delivery?.steerAllowed === true;
    const from = documentCommentSender(metadata.xmatrixDocumentCommentFrom);
    if (capabilities?.includes(AGENT_INBOX_DOCUMENT_COMMENT_CAPABILITY)) {
      return { ...wake, payload: { ...payload, from, interruptRequested, steerAllowed } };
    }
    return {
      type: "channel_message_received",
      ackRequired: true,
      ...(interruptRequested ? { interruptRequested: true } : {}),
      ...(steerAllowed ? { steerAllowed: true } : {}),
      prompt: body,
      message: { channelId, messageId, from, body, sentAt, metadata, ...(wake.sourceBlockId ? { replyToMessageId: wake.sourceBlockId } : {}) },
    };
  }
  const app = plainRecord(metadata.xmatrixConnectorReceiptWake);
  const from: MessageSender = app ? { ...system, kind: "app", label: String(app.appName), identityId: `app:${app.appId}` } : system;
  const control = kinds[wakeKind as AgentInstructionKind] === "control";
  const interruptRequested = !app && kinds[wakeKind as AgentInstructionKind] === "work";
  if (capabilities?.includes(capability)) return { ...wake, payload: { ...payload, from, interruptRequested } };
  return {
    type: "channel_message_received",
    ackRequired: true,
    interruptRequested,
    steerAllowed: interruptRequested,
    ...(control ? { deliveryIntent: "context" as const } : {}),
    prompt: `xMatrix ${from.label} [${wakeKind}]: ${body}`,
    message: {
      channelId, messageId, from, body, sentAt, metadata,
      ...(control ? { sequence: 1 } : {}),
      ...(wake.sourceBlockId ? { replyToMessageId: wake.sourceBlockId } : {}),
    },
  };
}

export function legacyInboxAck(message: { messageId: string; sequence?: number }): boolean {
  return typeof message.messageId === "string" && (
    message.messageId.startsWith(AGENT_INBOX_INSTRUCTIONS.idPrefix) ||
    (message.sequence === undefined && (
      message.messageId.startsWith(`${QUESTIONNAIRE_ANSWER_WAKE_KIND}:`) ||
      message.messageId.startsWith("norn-harness-answer:")
    )));
}
