import { QUESTIONNAIRE_ANSWER_KIND, type QuestionnaireState } from "@xmatrix/protocol";

/** Old clients send the card id inside the answer metadata. */
export function questionnaireAnswerTarget(metadata: unknown) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return undefined;
  const value = metadata as Record<string, unknown>;
  if (value.kind !== QUESTIONNAIRE_ANSWER_KIND) return undefined;
  return cardAnswer(value.questionnaireMessageId, value.answers);
}

export function cardAnswer(blockId: unknown, raw: unknown) {
  const cardMessageId = typeof blockId === "string" ? blockId.trim() : "";
  if (!cardMessageId || cardMessageId.length > 300 || !raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw);
  if (!entries.length || entries.length > 50) return undefined;
  const answers: Record<string, string[]> = Object.create(null);
  for (const [id, values] of entries) {
    if (!id.trim() || id.length > 160 || !Array.isArray(values) || values.length > 100) return undefined;
    const selections = values.filter((entry): entry is string => typeof entry === "string" && Boolean(entry.trim()));
    if (!selections.length || selections.some(entry => entry.length > 2000)) return undefined;
    answers[id] = selections;
  }
  return { cardMessageId, answers: { ...answers } };
}

/** Why an answer to a settled card is refused instead of becoming a new task. */
export function settledQuestionnaireRefusal(state: QuestionnaireState): { error: string; code: string } {
  return state.state === "cancelled"
    ? { error: "This question was withdrawn: the agent is no longer waiting for an answer here. Send it as a new message instead.",
        code: "questionnaire_withdrawn" }
    : { error: "This question was already answered.", code: "questionnaire_answered" };
}
