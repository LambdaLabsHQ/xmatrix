/**
 * Stable channel-activity and system-annotation constants shared by protocol,
 * database repositories, and Hub. Kept as a leaf module with zero internal
 * imports so edits to high-churn activity/classification logic in
 * `channel-activity.ts` do not cascade into unrelated DB PostgreSQL suites.
 */

/** Timeline message kind of an activity entry. */
export const CHANNEL_ACTIVITY_MESSAGE_KIND = "xmatrix.activity";

/** The Hub's record that a questionnaire card was answered or withdrawn. */
export const QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE = "xmatrix.questionnaire";

/** The Hub's answer to a command a message wrote (`/model`, `/effort`, a stop, a reborn or handoff). */
export const COMMAND_RESULT_ANNOTATION_NAMESPACE = "xmatrix.command-result";

/**
 * Message kinds the Hub commits for one Agent Instance to act on: continue a
 * turn a switch cancelled, retry one capacity cut short, co-write a page. The
 * Channel log is their durable inbox, so a resting or reconnecting Instance
 * still reads them; no person reads them. They neither preview, count as
 * unread, nor take a row.
 */
export const NORN_END_WAKE_MESSAGE_KIND = "xmatrix.system.norn-end-wake";
export const CONNECTOR_RECEIPT_WAKE_MESSAGE_KIND = "xmatrix.system.connector-receipt-wake";
/** Legacy collaborator goal sync message kind written before `xmatrix.quiet` adoption. */
export const COLLABORATOR_INSTRUCTION_MESSAGE_KIND = "xmatrix.agent.instruction";

export const AGENT_INSTRUCTION_MESSAGE_KINDS = [
  "xmatrix.switch-continuation",
  "xmatrix.capacity-retry",
  "xmatrix.system.page-co-write",
  NORN_END_WAKE_MESSAGE_KIND,
  CONNECTOR_RECEIPT_WAKE_MESSAGE_KIND,
] as const;

/**
 * The message xMatrix writes for a question an Agent asks with a command
 * (`xmatrix ask`, `confirm`, `choose`): the program's message is its identity,
 * and its end is the asker's answer. A person reads the question on its card,
 * which names the asker and says how it was answered, so neither message takes
 * a row of its own; the asking Instance still reads both.
 */
export const NORN_ASK_MESSAGE_PREFIX = "norn-ask:";
const NORN_ASK_END_PREFIX = `norn-end:${NORN_ASK_MESSAGE_PREFIX}`;
/** Whether a message is the program or the end of a question an Agent asked with a command. */
export const isNornAskProgramMessage = (messageId: string): boolean =>
  messageId.startsWith(NORN_ASK_MESSAGE_PREFIX) || messageId.startsWith(NORN_ASK_END_PREFIX);

/** Author of annotations the Hub writes itself. Public writers cannot take it. */
export const SYSTEM_ANNOTATION_AUTHOR = "system:xmatrix";

/** Annotation namespaces that hold the Hub's own judgments, written only as system. */
export function isReservedAnnotationNamespace(namespace: string): boolean {
  return namespace.trim().toLowerCase().startsWith("xmatrix.");
}

/** The payloads of the Hub's own annotations in `namespace`; no other author counts. */
function hubJudgments(annotations: unknown, namespace: string): Record<string, unknown>[] {
  if (!Array.isArray(annotations)) return [];
  return annotations.flatMap((entry) => {
    const annotation = entry && typeof entry === "object" ? entry as Record<string, unknown> : undefined;
    if (annotation?.namespace !== namespace || annotation.authorUserId !== SYSTEM_ANNOTATION_AUTHOR) return [];
    return [annotation.payload && typeof annotation.payload === "object" ? annotation.payload as Record<string, unknown> : {}];
  });
}

/** How a questionnaire card was settled, as the Hub recorded it. */
export interface QuestionnaireState {
  state: "answered" | "cancelled";
  /** Why a cancelled card closed, when the harness turn was interrupted. */
  reason?: "interrupted";
  /** What the person picked or typed, per question id, when answered. */
  answers?: Record<string, string[]>;
}

/** The card's settled state from the Hub's own annotation; absent while it is open. */
export function questionnaireStateOf(annotations: unknown): QuestionnaireState | undefined {
  for (const payload of hubJudgments(annotations, QUESTIONNAIRE_STATE_ANNOTATION_NAMESPACE)) {
    if (payload.state !== "answered" && payload.state !== "cancelled") continue;
    const reason = payload.state === "cancelled" && payload.reason === "interrupted" ? "interrupted" as const : undefined;
    const answers = payload.answers && typeof payload.answers === "object" && !Array.isArray(payload.answers)
      ? Object.fromEntries(Object.entries(payload.answers as Record<string, unknown>).map(([id, values]) =>
        [id, Array.isArray(values) ? values.filter((value): value is string => typeof value === "string") : []]))
      : undefined;
    return { state: payload.state, ...(reason ? { reason } : {}), ...(answers ? { answers } : {}) };
  }
  return undefined;
}
