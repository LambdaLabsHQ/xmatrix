import { QUESTIONNAIRE_ANSWER_KIND, QUESTIONNAIRE_ANSWER_WAKE_KIND, sha256Hex } from "@xmatrix/protocol";
import { enqueueAgentInboxWakeInTransaction } from "./agent-inbox.js";
import type { DatabaseTransaction } from "./contracts.js";
import { MessageAuthorityError } from "./message-authority-error.js";

export interface QuestionnaireAnswerRoute {
  targetInstanceId: string;
  requestKey: string;
}

export type QuestionnaireWake = Awaited<ReturnType<typeof enqueueQuestionnaireAnswer>>;

/** Only the winning edit reaches here. A conflicting inbox key cannot count
 * as a successful answer, since it may belong to a different wake. */
export async function enqueueQuestionnaireAnswer(tx: DatabaseTransaction, input: {
  requestId: string;
  spaceId: string;
  channelId: string;
  messageId: string;
  route: QuestionnaireAnswerRoute;
  answers: Record<string, string[]>;
  now: string;
}) {
  const { messageId, route: { targetInstanceId, requestKey } } = input;
  const key = `${QUESTIONNAIRE_ANSWER_WAKE_KIND}:${messageId}`;
  const inboxId = key.length <= 300 ? key : `${QUESTIONNAIRE_ANSWER_WAKE_KIND}:${await sha256Hex(key)}`;
  // Native request keys are process-local. A Run that started after the
  // card was published cannot be the one holding its parked request.
  const [target] = await tx.query({ name: "questionnaire_parked_run_v1", text: `SELECT
    CASE WHEN r.created_at<=m.sent_at AND r.status IN ('starting','running') THEN r.run_id END AS parked_run_id
    FROM data.instances i JOIN data.runs r ON r.run_id=i.run_id AND r.channel_id=i.channel_id
    JOIN data.messages m ON m.channel_id=i.channel_id AND m.space_id=$1 AND m.message_id=$3 AND m.container_kind='channel'
    WHERE i.channel_id=$2 AND i.instance_id=$4`,
    values: [input.spaceId, input.channelId, messageId, targetInstanceId], maxRows: 1 });
  const wake = {
    inboxId,
    targetInstanceId,
    wakeKind: QUESTIONNAIRE_ANSWER_WAKE_KIND,
    sourceBlockId: messageId,
    payload: {
      kind: QUESTIONNAIRE_ANSWER_KIND,
      questionnaireMessageId: messageId,
      xmatrixQuestionnaireInstanceId: targetInstanceId,
      ...(target ? { parkedRunId: target.parked_run_id } : {}),
      requestKey,
      answers: input.answers,
    },
  };
  if (!targetInstanceId.trim() || !requestKey.trim() || JSON.stringify(wake.payload).length > 64 * 1024) {
    throw new MessageAuthorityError("invalid_questionnaire_wake", 400, "Invalid or oversized questionnaire answer");
  }
  const { inserted } = await enqueueAgentInboxWakeInTransaction(tx, {
    requestId: input.requestId, spaceId: input.spaceId, channelId: input.channelId,
    ...wake, body: "", createdAt: input.now,
  });
  if (!inserted) {
    throw new MessageAuthorityError("questionnaire_wake_conflict", 409, "Questionnaire wake already exists");
  }
  return wake;
}
