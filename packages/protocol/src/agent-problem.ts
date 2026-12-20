import {
  HARNESS_SIGNED_OUT_NOTICE_KIND, LAUNCH_REJECTION_NOTICE_KIND, MACHINE_OFFLINE_NOTICE_KIND,
  parseHarnessSignedOut, parseOfflineMachines,
} from "./invocation-failure.js";
import { quotaRetryOfferId } from "./agent-quota-retry.js";
import { isHumanReadOnlyBlockKind } from "./onboarding-message.js";
import { plainRecord } from "./plain-record.js";

export const RUNTIME_FAILURE_MESSAGE_KIND = "xmatrix.system.runtime-failure";
export const TURN_RETRY_MESSAGE_KIND = "xmatrix.system.turn-retry";

/** System notice message kinds that report transient runtime/provider problems
 * and may be dismissed (permanently removed) from a Flow document by any human
 * channel participant. Excludes onboarding guides, approvals, secrets, billing
 * notices, connector receipts, and Norn cards. */
export function isDismissibleProblemMessageKind(messageKind: unknown): boolean {
  return messageKind === RUNTIME_FAILURE_MESSAGE_KIND || messageKind === TURN_RETRY_MESSAGE_KIND;
}

/** Whether a message's client-visible metadata identifies a dismissible system
 * problem/error notice (aligned with `isDismissibleProblemMessageKind` on the
 * DB/Hub authority boundary). Agent-initiated sign-in requests (`requestedBy`)
 * stay separate from runtime failure notices. */
export function isDismissibleProblemNoticeMetadata(
  metadata: Record<string, unknown> | undefined,
): boolean {
  if (!metadata || metadata.xmatrixProvenance !== "system_fact" || metadata.xmatrixSystemNotice !== true) {
    return false;
  }
  if (isHumanReadOnlyBlockKind(metadata.kind)) return false;
  if (quotaRetryOfferId(metadata)) return true;
  if (metadata.xmatrixTurnFailure === true || metadata.xmatrixBackgroundTaskInterruption === true) return true;
  if (metadata.xmatrixTurnRetry !== undefined) return true;
  if (
    metadata.source === "machine_run_failure" ||
    metadata.source === "startup_fallback" ||
    metadata.source === "turn_stalled"
  ) {
    return true;
  }
  if (metadata.kind === HARNESS_SIGNED_OUT_NOTICE_KIND) {
    return !metadata.requestedBy;
  }
  return (
    metadata.kind === MACHINE_OFFLINE_NOTICE_KIND ||
    metadata.kind === LAUNCH_REJECTION_NOTICE_KIND
  );
}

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
