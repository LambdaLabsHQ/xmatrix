import { E2E_NOW, E2E_USER_SENDER } from "./workspace-fixtures";

export function buildFoldedMailTailFixture(channelId: string, head: number, olderCount = 38) {
  const proseRow = (sequence: number, targetChannelId = channelId) => ({
    channelId: targetChannelId,
    sequence,
    messageId: `${targetChannelId}-${sequence}`,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
    body: `Note ${sequence}`,
  });
  const gmailSender = {
    identityId: "app:gmail",
    kind: "app" as const,
    label: "Gmail",
    name: "Gmail",
    userId: "",
    email: "",
  };
  const calls = Array.from({ length: 12 }, (_, index) => {
    const start = head - 24 + index * 2;
    const call = { ...proseRow(start), body: `@gmail:read:1a22e067b22ece${index}` };
    const receipt = {
      ...proseRow(start + 1),
      from: gmailSender,
      replyToMessageId: call.messageId,
      metadata: { xmatrixProvenance: "system_fact" },
      body: "App connector command status:\n- Read mail: completed; Result: [hidden — private call].",
    };
    return [call, receipt];
  }).flat();
  const tailMessages = [proseRow(head - 25), ...calls, proseRow(head)];
  const earlierMessages = Array.from({ length: olderCount }, (_, index) => proseRow(head - 25 - olderCount + index));
  return { proseRow, tailMessages, earlierMessages };
}
