import { isQuestionnaireAnswerMetadata, QUESTIONNAIRE_ANSWER_WAKE_KIND } from "@xmatrix/protocol";
import { AGENT_INBOX_FRAME_CAPABILITY, type AgentInstanceServerMessage } from "@xmatrix/protocol/connections/agent-instance";

type InboxFrame = Extract<AgentInstanceServerMessage, { type: "agent_inbox_wake" }>;

/** The same socket adapter handles immediate delivery and pending replay.
 * Old CLIs read the request key and choices from metadata and echo the id in
 * a sequence-less ack. No sequence is allocated and no document cursor moves. */
export function inboxDelivery(wake: InboxFrame, capabilities?: readonly string[]): AgentInstanceServerMessage | undefined {
  if (capabilities?.includes(AGENT_INBOX_FRAME_CAPABILITY)) return wake;
  if (wake.wakeKind !== QUESTIONNAIRE_ANSWER_WAKE_KIND || !isQuestionnaireAnswerMetadata(wake.payload)) return undefined;
  return {
    type: "channel_message_received",
    ackRequired: true,
    message: {
      channelId: wake.channelId,
      messageId: wake.inboxId,
      from: { kind: "system", label: "xMatrix", userId: "", email: "" },
      body: "",
      metadata: wake.payload,
      sentAt: new Date().toISOString(),
    },
  };
}

export function legacyInboxAck(message: { messageId: string; sequence?: number }): boolean {
  return message.sequence === undefined && typeof message.messageId === "string" &&
    (message.messageId.startsWith(`${QUESTIONNAIRE_ANSWER_WAKE_KIND}:`) || message.messageId.startsWith("norn-harness-answer:"));
}
