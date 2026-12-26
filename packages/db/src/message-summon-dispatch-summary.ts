import type { AuthorityDatabase } from "./contracts.js";

const MAX_MESSAGE_SUMMONS = 32;

export interface MessageSummonDispatchSummary {
  readonly total: number;
  readonly pending: number;
  readonly launchedCount: number;
  readonly rejected: ReadonlyArray<{ readonly code: string; readonly sourceMention: string }>;
}

/**
 * Summarize durable summon dispatch outcomes for a single message directly from
 * `data.message_summon_dispatches`, distinguishing real launches (`prepared` /
 * `reused`) from settled rejections (`outcome = 'rejected'`) across retries.
 */
export async function summarizeMessageSummonDispatches(
  database: AuthorityDatabase,
  input: { readonly channelId: string; readonly messageId: string },
): Promise<MessageSummonDispatchSummary> {
  const rows = await database.transaction(
    { requestId: `message-summon-summary:${input.messageId}`.slice(0, 200), operation: "message-summon.summary", statement: "single_read" },
    (tx) => tx.query({
      name: "message_summon_dispatches_summary_v1",
      text: `SELECT state, outcome, summon_text, last_error_code
        FROM data.message_summon_dispatches
        WHERE channel_id = $1 AND message_id = $2
        ORDER BY selection_index ASC`,
      values: [input.channelId, input.messageId],
      maxRows: MAX_MESSAGE_SUMMONS,
    }),
  );
  let pending = 0;
  let launchedCount = 0;
  const rejected: Array<{ readonly code: string; readonly sourceMention: string }> = [];
  for (const row of rows) {
    const state = String(row.state ?? "");
    const outcome = typeof row.outcome === "string" ? row.outcome : "";
    if (state === "pending") {
      pending += 1;
    } else if (state === "settled" && (outcome === "prepared" || outcome === "reused")) {
      launchedCount += 1;
    } else if (outcome === "rejected") {
      rejected.push({
        code: typeof row.last_error_code === "string" && row.last_error_code ? row.last_error_code : "launch_rejected",
        sourceMention: String(row.summon_text ?? ""),
      });
    }
  }
  return { total: rows.length, pending, launchedCount, rejected };
}
