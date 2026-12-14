import {
  HARNESS_SIGNED_OUT_NOTICE_KIND, LAUNCH_REJECTION_NOTICE_KIND, MACHINE_OFFLINE_NOTICE_KIND,
  parseHarnessSignedOut, parseOfflineMachines,
} from "./invocation-failure.js";
import { quotaRetryOfferId } from "./agent-quota-retry.js";
import { plainRecord } from "./plain-record.js";

/** Identity of a problem, independent of delivery ids, diagnostics and display names.
 * Before allocation only the exact requested target and requester are known. */
export interface AgentProblem {
  target: string;
  cause: string;
  instanceId?: string;
  mention?: string;
}

export function agentProblemOf(input: {
  metadata?: Record<string, unknown>;
  senderInstanceId?: string;
  senderModelId?: string;
  senderId?: string;
  body?: string;
}): AgentProblem | undefined {
  const m = input.metadata;
  if (!m || m.xmatrixProvenance !== "system_fact" || m.xmatrixSystemNotice !== true) return;
  const run = typeof m.runId === "string" ? m.runId : "";
  const instanceId = input.senderInstanceId || (typeof m.instanceId === "string" && m.instanceId)
    || (/#\d+$/u.test(run) ? run.slice(0, run.lastIndexOf("#")) : "");
  const target = JSON.stringify(["instance", instanceId]);
  const mention = typeof m.sourceMention === "string" ? m.sourceMention.trim() : "";
  if (m.kind === HARNESS_SIGNED_OUT_NOTICE_KIND) {
    const signIn = parseHarnessSignedOut(m.signedOut);
    if (!signIn || m.requestedBy || (!instanceId && (!mention || !input.senderId))) return;
    return { target: instanceId ? target : JSON.stringify(["summon", input.senderId, mention]),
      cause: JSON.stringify(["sign-in", signIn.machineId, signIn.harness]), ...(instanceId ? { instanceId } : { mention }) };
  }
  if (m.source === "machine_run_failure" && instanceId && typeof m.failureCode === "string") {
    return { target, instanceId, cause: JSON.stringify(["startup", m.machineOwnerUserId, m.machineId, m.failureCode]) };
  }
  if (m.xmatrixTurnFailure === true && instanceId) {
    const e = plainRecord(m.xmatrixFailureEvidence);
    if (typeof e?.category !== "string") return;
    // Unclassified provider failures can name entirely different problems.
    // Keep the original cause line, excluding appended generated diagnostics.
    const unclassified = e.category === "provider" && !e.usageLimit &&
      ![e.httpStatuses, e.codes, e.exitCodes, e.websocketCloseCodes].some(v => Array.isArray(v) && v.length);
    return { target, instanceId, cause: JSON.stringify(["turn", input.senderModelId, e.category,
      unclassified ? input.body?.split("\n", 1)[0] : undefined,
      Boolean(e.usageLimit), e.httpStatuses, e.codes, e.exitCodes, e.websocketCloseCodes]) };
  }
  if (!mention || !input.senderId) return;
  const requested = JSON.stringify(["summon", input.senderId, mention]);
  if (quotaRetryOfferId(m)) return { target: requested, mention, cause: "quota-retry" };
  if (m.kind === LAUNCH_REJECTION_NOTICE_KIND && typeof m.code === "string") {
    return { target: requested, mention, cause: JSON.stringify(["refusal", m.code]) };
  }
  if (m.kind === MACHINE_OFFLINE_NOTICE_KIND) {
    const machines = parseOfflineMachines(m.offline);
    if (machines) return { target: requested, mention, cause: JSON.stringify(["offline", machines.map(x => x.machineId).sort()]) };
  }
  return;
}
