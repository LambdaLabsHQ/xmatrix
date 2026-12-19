import {
  QUESTIONNAIRE_ANSWER_KIND,
  QUESTIONNAIRE_ANSWER_WAKE_KIND,
  type QuestionnaireState,
} from "@xmatrix/protocol";
import {
  deliverAgentInboxWake,
  enqueueAgentInboxWake,
  type AgentInboxWakeFrame,
} from "./agent-inbox";
import { settleQuestionnaireInPlace } from "./command-result";
import { postgresMessageRoute } from "./postgres-message-authority";
import { dispatchProductMessageAppend } from "./product-message-append";
import type { AuthorityPrincipal } from "./product-message-command";
import type { Env } from "./types";

export interface AnswerQuestionnaireCardDependencies {
  settle?: typeof settleQuestionnaireInPlace;
  route?: typeof postgresMessageRoute;
  enqueue?: typeof enqueueAgentInboxWake;
  deliver?: typeof deliverAgentInboxWake;
  appendMessage?: typeof dispatchProductMessageAppend;
}

/**
 * Answer a questionnaire card the Live Document way:
 *   1. edit the card block in place (`questionnaireState: answered`);
 *   2. write one durable Agent Inbox wake (`questionnaire-answer`) for the
 *      parked harness — never a new Channel message row;
 *   3. deliver that wake as a typed runtime frame to the asking Instance.
 *
 * A legacy runtime that predates the `agent_inbox_frame` capability (or a card
 * with no known Instance) still receives the old quiet envelope as the only
 * compatibility fallback.
 */
export async function answerQuestionnaireCard(env: Env, input: {
  readonly channelId: string;
  readonly messageId: string;
  readonly answers: Record<string, string[]>;
  readonly answerText?: string;
  readonly requestKey?: string;
  readonly targetInstanceId?: string;
  readonly principal: AuthorityPrincipal;
}, dependencies: AnswerQuestionnaireCardDependencies = {}):
  Promise<{ state: QuestionnaireState; changed: boolean; wokeRuntime: boolean } | null> {
  const settled = await (dependencies.settle ?? settleQuestionnaireInPlace)(env, {
    channelId: input.channelId,
    messageId: input.messageId,
    settlement: { state: "answered", answers: input.answers },
  });
  if (!settled) return null;
  if (!settled.changed) return { state: settled.state, changed: false, wokeRuntime: false };

  const route = await (dependencies.route ?? postgresMessageRoute)(
    env,
    input.channelId,
    `questionnaire-answer-route:${input.messageId}`.slice(0, 200),
  );
  const placement = {
    spaceId: route.spaceId,
    shardId: route.shardId,
    placementEpoch: route.placementEpoch,
  };
  const target = input.targetInstanceId?.trim() || undefined;
  const inboxId = `questionnaire-answer:${input.messageId}`.slice(0, 200);
  const payload: Record<string, unknown> = {
    kind: QUESTIONNAIRE_ANSWER_KIND,
    questionnaireMessageId: input.messageId,
    ...(target ? { xmatrixQuestionnaireInstanceId: target } : {}),
    ...(input.requestKey ? { requestKey: input.requestKey } : {}),
    answers: input.answers,
  };
  const wake: AgentInboxWakeFrame = {
    type: "agent_inbox_wake",
    channelId: input.channelId,
    inboxId,
    wakeKind: QUESTIONNAIRE_ANSWER_WAKE_KIND,
    sourceBlockId: input.messageId,
    payload,
  };
  let delivery = { delivered: false, unsupported: true };
  try {
    await (dependencies.enqueue ?? enqueueAgentInboxWake)(env, {
      requestId: `agent-inbox:${inboxId}`.slice(0, 200),
      spaceId: route.spaceId,
      channelId: input.channelId,
      inboxId,
      targetInstanceId: target ?? null,
      wakeKind: QUESTIONNAIRE_ANSWER_WAKE_KIND,
      sourceBlockId: input.messageId,
      body: input.answerText ?? "",
      payload,
      placement,
    });
    delivery = await (dependencies.deliver ?? deliverAgentInboxWake)(env, {
      channelId: input.channelId,
      instanceId: target ?? null,
      wake,
    });
  } catch (error) {
    console.warn("Questionnaire answer inbox wake failed; using legacy envelope", {
      channelId: input.channelId,
      messageId: input.messageId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  if (!delivery.delivered && (delivery.unsupported || !target)) {
    await (dependencies.appendMessage ?? dispatchProductMessageAppend)(env, input.channelId, {
      commandId: `questionnaire-answer:${inboxId}`.slice(0, 200),
      messageId: inboxId,
      channelId: input.channelId,
      body: input.answerText ?? "",
      principal: input.principal,
      residual: {
        replyToMessageId: input.messageId,
        appMetadata: payload,
      },
    }).catch((error: unknown) => {
      console.warn("Legacy questionnaire answer envelope failed", {
        channelId: input.channelId,
        messageId: input.messageId,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }
  return { state: settled.state, changed: true, wokeRuntime: delivery.delivered };
}
