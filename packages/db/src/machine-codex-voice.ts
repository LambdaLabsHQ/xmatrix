import { CODEX_VOICE_SETTLE_MS, parseCodexVoiceResult, type CodexVoiceActionStatus } from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import type { AuthorityDatabase } from "./contracts.js";
import { actionTimes, statusColumns, unsettledActionStatus } from "./machine-harness-actions.js";

/**
 * The owner's view of one Codex voice signaling/control command; anything else,
 * including another person's request, reads as missing.
 */
export async function readCodexVoiceActionStatus(database: AuthorityDatabase, input: {
  requestId: string; ownerUserId: string; controlId: string;
}): Promise<CodexVoiceActionStatus | { controlId: string; status: "missing" }> {
  return database.transaction(
    { requestId: input.requestId, operation: "machine-control.codex-voice-status", statement: "single_read" },
    async (tx) => {
      const [row] = await tx.query<QueryResultRow>({
        name: "machine_codex_voice_status_v1",
        text: `SELECT command_id,${statusColumns(3)}
          FROM data.machine_daemon_commands
          WHERE command_id=$1 AND owner_user_id=$2 AND command_type='codex_voice'
          LIMIT 1`,
        values: [input.controlId, input.ownerUserId, CODEX_VOICE_SETTLE_MS],
        maxRows: 1,
      });
      if (!row) return { controlId: input.controlId, status: "missing" };
      const times = actionTimes(row);
      if (row.status !== "completed") {
        const unsettled = unsettledActionStatus(row, "start Codex voice again");
        return {
          controlId: input.controlId,
          ...(times.requestedAt ? { requestedAt: times.requestedAt } : {}),
          ...unsettled,
        };
      }
      const parsed = parseCodexVoiceResult((row.result_json as Record<string, unknown> | null)?.result);
      return {
        controlId: input.controlId,
        ...times,
        status: parsed.status,
        sessionId: parsed.sessionId,
        action: parsed.action,
        ...(parsed.sdpAnswer !== undefined ? { sdpAnswer: parsed.sdpAnswer } : {}),
        ...(parsed.threadId !== undefined ? { threadId: parsed.threadId } : {}),
        ...(parsed.realtimeSessionId !== undefined ? { realtimeSessionId: parsed.realtimeSessionId } : {}),
        ...(parsed.events !== undefined ? { events: parsed.events } : {}),
        ...(parsed.nextSeq !== undefined ? { nextSeq: parsed.nextSeq } : {}),
        ...(parsed.voices !== undefined ? { voices: parsed.voices } : {}),
        ...(parsed.defaultVoice !== undefined ? { defaultVoice: parsed.defaultVoice } : {}),
        ...(parsed.error !== undefined ? { error: parsed.error } : {}),
      };
    },
  );
}
