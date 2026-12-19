import { deliverAgentInboxWake } from "./agent-inbox";
import { settleQuestionnaireInPlace } from "./command-result";
import type { AuthorityPrincipal } from "./product-message-command";
import type { Env } from "./types";

/** The transaction returns the winning wake. Transport failure leaves that
 * exact wake pending for replay, without another edit or a document append. */
export async function answerQuestionnaireCard(env: Env, input: {
  channelId: string;
  messageId: string;
  answers: Record<string, string[]>;
} & ({ participant: AuthorityPrincipal } | { harnessProgramId: string })) {
  const settled = await settleQuestionnaireInPlace(env, {
    channelId: input.channelId,
    messageId: input.messageId,
    settlement: { state: "answered", answers: input.answers },
    ...("participant" in input ? { participant: input.participant } : { harnessProgramId: input.harnessProgramId }),
  });
  if (!settled) return null;
  const { state, changed, wake } = settled;
  if (!changed || !wake) return { state, changed, wokeRuntime: false };
  const { targetInstanceId, ...frame } = wake;
  const delivery = await deliverAgentInboxWake(env, {
    channelId: input.channelId,
    instanceId: targetInstanceId,
    wake: { type: "agent_inbox_wake", channelId: input.channelId, ...frame },
  }).catch(() => ({ delivered: false }));
  return { state, changed, wokeRuntime: delivery.delivered };
}
