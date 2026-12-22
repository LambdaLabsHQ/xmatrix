import { CODEX_VOICE_SETTLE_MS, parseCodexVoiceResult, type CodexVoiceActionStatus } from "@xmatrix/protocol";
import type { AuthorityDatabase } from "./contracts.js";
import { readSettledMachineCommand } from "./machine-harness-actions.js";
import { compact } from "./row-codec.js";

/**
 * The owner's view of one Codex voice signaling/control command; anything else,
 * including another person's request, reads as missing.
 */
export function readCodexVoiceActionStatus(database: AuthorityDatabase, input: {
  requestId: string; ownerUserId: string; controlId: string;
}): Promise<CodexVoiceActionStatus | { controlId: string; status: "missing" }> {
  return readSettledMachineCommand(database, {
    ...input, operation: "machine-control.codex-voice-status",
    queryName: "machine_codex_voice_status_v1", commandType: "codex_voice",
    settleMs: CODEX_VOICE_SETTLE_MS, singleRead: true, recheck: "start Codex voice again",
    onCompleted: (row, times) => {
      const parsed = parseCodexVoiceResult((row.result_json as Record<string, unknown> | null)?.result);
      return compact({
        controlId: input.controlId, ...times, status: parsed.status, sessionId: parsed.sessionId, action: parsed.action,
        sdpAnswer: parsed.sdpAnswer, threadId: parsed.threadId, realtimeSessionId: parsed.realtimeSessionId,
        events: parsed.events, nextSeq: parsed.nextSeq, voices: parsed.voices, defaultVoice: parsed.defaultVoice, error: parsed.error,
      }) as CodexVoiceActionStatus;
    },
  });
}
