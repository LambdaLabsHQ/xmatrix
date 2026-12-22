import { LOG_EXCERPT_SETTLE_MS, parseLogExcerptResult, type LogExcerptStatus } from "@xmatrix/protocol";
import type { AuthorityDatabase } from "./contracts.js";
import { readSettledMachineCommand } from "./machine-harness-actions.js";
import { compact } from "./row-codec.js";

/**
 * The owner's view of one daemon log excerpt (docs/cross-space-read-grants.md#support-handoffs);
 * anything else, including another person's request, reads as missing.
 */
export function readLogExcerptStatus(database: AuthorityDatabase, input: {
  requestId: string; ownerUserId: string; controlId: string;
}): Promise<LogExcerptStatus | { controlId: string; status: "missing" }> {
  return readSettledMachineCommand(database, {
    ...input, operation: "machine-control.log-excerpt-status",
    queryName: "machine_log_excerpt_status_v1", commandType: "log_excerpt",
    settleMs: LOG_EXCERPT_SETTLE_MS, recheck: "ask for the logs again",
    onCompleted: (row, times) => {
      const result = parseLogExcerptResult((row.result_json as Record<string, unknown>)?.result);
      return compact({ controlId: input.controlId, ...times, status: result.status, excerpt: result.excerpt, error: result.error }) as LogExcerptStatus;
    },
  });
}
