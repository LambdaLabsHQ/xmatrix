import { readScopedCommandReplay, storeScopedCommandReplay } from "./command-replay.js";
import { runControlCommand } from "./control-command.js";
import { ControlError, defineControlError } from "./control-error.js";
import { hostnameMetadata } from "./hostname-metadata.js";
import type { QueryResultRow } from "pg";
import {
  ACTIVE_RUN_STATUS_SQL, agentPresetById, detectHarnessInventoryAccountChanges, harnessActionAvailable,
  HARNESS_ACTION_CLAIM_TTL_MS, HARNESS_LOGIN_ACTIONS, HARNESS_QUOTA_ACCESS_ACTIONS,
  MACHINE_HARNESS_CHECK_CAPABILITY, MACHINE_HARNESS_LOGOUT_CAPABILITY, MACHINE_HARNESS_QUOTA_ACCESS_CAPABILITY,
  MACHINE_HARNESS_QUOTA_RESET_CAPABILITY, legacyMachineDaemonId, MACHINE_HARNESS_ACTION_CAPABILITY,
  MACHINE_HARNESS_CURSOR_LAUNCHER_CAPABILITY, MACHINE_HARNESS_LOGIN_CAPABILITY,
  MACHINE_HARNESS_LOGIN_ACCOUNT_CAPABILITY, MACHINE_HARNESS_RELEASE_CAPABILITY,
  MACHINE_HARNESS_UNINSTALL_CAPABILITY, machineResourceObservation, parseHarnessInventory,
  parseHarnessActionRequest, parseHarnessActionResult, parseRoutingQuotaProbeRequest,
  parseRoutingQuotaProbeResponse, QuotaProbeValidationError, MACHINE_WORKTREE_ACTION_CAPABILITY,
  parseWorktreeActionRequest, parseWorktreeActionResult, WORKTREE_ACTION_CLAIM_TTL_MS,
  MACHINE_TEXT_TASK_CAPABILITY, MACHINE_TEXT_TASK_EXTENDED_CAPABILITY, parseTextTaskRequest, parseTextTaskResult,
  TEXT_TASK_CLAIM_TTL_MS, TEXT_TASK_V1_HARNESSES, textTaskHarnessCapability,
  MACHINE_SLEEP_CAPABILITY, MACHINE_LOG_EXCERPT_CAPABILITY, parseLogExcerptRequest, parseLogExcerptResult,
  LOG_EXCERPT_CLAIM_TTL_MS, MACHINE_CODEX_VOICE_CAPABILITY, parseCodexVoiceRequest, parseCodexVoiceResult,
  CODEX_VOICE_CLAIM_TTL_MS, machineNotAnsweringDetail, parseMachineCliUpdateStatus, stableMachineDaemonId,
  sha256Hex, type MachineResourceObservation,
} from "@xmatrix/protocol";
import {
  activationMayClaimEpoch, buildUnansweredSpawnReportsJson, classifyMachineAction,
  decideActivationAdvance, decideActivationBegin, decideActivationPrepare,
  decideInlineLeaseTarget, decideMachinePreCommitGuard, deduplicateResourceHistoryBuckets,
  evaluateMachineLeaseFence, isHostDerivedMachineId, isValidMachineCommandType,
  mergeDaemonCommitMetadataJson, normalizeTextTaskTargets, planMachineSnapshotRoutes,
  prepareDaemonCommitPlan, projectActivationReceiptJson, projectDaemonRowJson,
  requiredHarnessCapabilities, shouldStoreMachineReplay,
  utf8PrefixUpperBound as mbtUtf8PrefixUpperBound, validateCommandStatusMatchJson,
  validateExactCommandResultJson, validateIssueSleepOrRecoverPayload,
  validateMachineIssueBatchUniqueness, validateMachinePrincipal,
  validateMachineStatusBatchIds, validateRenewExpectedJson, verifyActivationDbEvidence,
} from "#mbt/control_models";
import { commandDigest as digest, commandJson as stable } from "./command-digest.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { channelCapabilityPredicate, requireChannelCapability, type ChannelCapabilityFailure } from "./channel-capability-policy.js";
import { ensureMachineName, requireMachineName } from "./machine-names.js";
import { clearRegistrationQuotaForAccountChange, clearUngrantedRegistrationQuota, recordRegistrationQuotaProbeResult, ungrantedHarnesses } from "./agent-registration-quota-probe.js";
import { recordHarnessActionInventory } from "./machine-harness-actions.js";
import { recordMachineCliUpdateStatus } from "./machine-cli-release.js";
import { recordMachineRunTerminalReport, type MachineRunTerminalEvent } from "./machine-run-terminal-reports.js";
import { commandFields } from "./command-fields.js";
import { compact, optIso, optNum } from "./row-codec.js";
import { execQuery, queryOne, queryRequired, queryRows } from "./space-members.js";
import { storedIso } from "./stored-values.js";

const REPLAY_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const REPORT_REPLAY_TTL_MS = 24 * 60 * 60 * 1_000;
const COMMAND_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const QUOTA_PROBE_WINDOW_MS = 25_000;
const UNANSWERED_AFTER_MS = 60_000;
const LEASE_RENEW_SKEW_MS = 1_000;
const UNANSWERED_WINDOW_MS = 30 * 60 * 1_000;
const MAX_UNANSWERED_DELIVERIES = 10;
const UNANSWERED_FAILURE = `The machine was given this ${MAX_UNANSWERED_DELIVERIES} times and never answered, so it was not run`;
const MAX_UNANSWERED_SPAWN_DELIVERIES = 3;
const UNANSWERED_FAIL_LIMIT = 100;
const TEXT_TASK_FAILURE_WINDOW_MINUTES = 30;
const CODEX_VOICE_FAILURE_WINDOW_MINUTES = 15;
const MACHINE_ACTIVATION_RUN_LIMIT = 1_000;
const SNAPSHOT_ROUTE_WINDOW_MS = 15 * 60 * 1_000;

export const MACHINE_RETIRED_MESSAGE =
  "This Machine was removed from its owner's xMatrix account. Run `xmatrix login` on it to add it back.";

const COMMAND_TTL_BY_TYPE: Record<string, number> = {
  quota_probe: QUOTA_PROBE_WINDOW_MS, harness_action: HARNESS_ACTION_CLAIM_TTL_MS,
  worktree_action: WORKTREE_ACTION_CLAIM_TTL_MS, text_task: TEXT_TASK_CLAIM_TTL_MS,
  log_excerpt: LOG_EXCERPT_CLAIM_TTL_MS, codex_voice: CODEX_VOICE_CLAIM_TTL_MS,
};

export function machineUnansweredAtSql(owner: string, machine: string): string {
  return `(SELECT max(silent.completed_at) FROM data.machine_daemon_commands silent
    WHERE silent.owner_user_id=${owner} AND silent.machine_id=${machine} AND silent.status='failed'
      AND silent.result_json->>'unanswered'='true'
      AND silent.completed_at>=statement_timestamp()-interval '${UNANSWERED_WINDOW_MS / 60_000} minutes'
      AND NOT EXISTS (SELECT 1 FROM data.machine_daemon_commands answered
        WHERE answered.owner_user_id=silent.owner_user_id AND answered.machine_id=silent.machine_id
          AND answered.completed_at>silent.completed_at
          AND answered.result_json->>'unanswered' IS DISTINCT FROM 'true'))`;
}

function recentCommandFailureSql(input: {
  owner: string; machine: string; commandType: string; windowMinutes: number;
  failedFilter: string; okMatch: string; okStatus: string;
}): string {
  return `(SELECT max(failed.completed_at) FROM data.machine_daemon_commands failed
    WHERE failed.owner_user_id=${input.owner} AND failed.machine_id=${input.machine}
      AND failed.status IN ('failed','completed')
      AND failed.created_at>=statement_timestamp()-interval '${input.windowMinutes + 5} minutes'
      AND failed.command_type='${input.commandType}'
      AND ${input.failedFilter}
      AND (failed.status='failed' OR failed.result_json->'result'->>'status' IS DISTINCT FROM '${input.okStatus}')
      AND failed.completed_at>=statement_timestamp()-interval '${input.windowMinutes} minutes'
      AND NOT EXISTS (SELECT 1 FROM data.machine_daemon_commands ok
        WHERE ok.owner_user_id=failed.owner_user_id AND ok.machine_id=failed.machine_id
          AND ok.status='completed' AND ok.created_at>=failed.created_at
          AND ok.command_type='${input.commandType}'
          AND ${input.okMatch}
          AND ok.result_json->'result'->>'status'='${input.okStatus}'
          AND ok.completed_at>failed.completed_at))`;
}

export function textTaskFailedAtSql(owner: string, machine: string, harness: string): string {
  return recentCommandFailureSql({
    owner, machine, commandType: "text_task", windowMinutes: TEXT_TASK_FAILURE_WINDOW_MINUTES,
    failedFilter: `failed.payload_json->>'presetId'=${harness}`,
    okMatch: "ok.payload_json->>'presetId'=failed.payload_json->>'presetId'", okStatus: "completed",
  });
}

export function codexVoiceFailedAtSql(owner: string, machine: string): string {
  return recentCommandFailureSql({
    owner, machine, commandType: "codex_voice", windowMinutes: CODEX_VOICE_FAILURE_WINDOW_MINUTES,
    failedFilter: "failed.payload_json->>'action'='start'",
    okMatch: "ok.payload_json->>'action'='start'", okStatus: "ready",
  });
}

const ISSUED_PARSED_COMMANDS: Record<string, {
  envelopeType: string; allowedKeys: readonly string[]; parse: (payload: Record<string, unknown>) => { requestId: string };
  invalidCode: string; invalidMessage: string; queryName: string; capability: string;
  unavailableCode: string; unavailableMessage: string;
}> = {
  text_task: {
    envelopeType: "machine_text_task",
    allowedKeys: ["type", "requestId", "presetId", "instruction", "input", "model", "effort"],
    parse: parseTextTaskRequest, invalidCode: "invalid_text_task", invalidMessage: "Text task is invalid",
    queryName: "machine_text_task_daemon_v1", capability: MACHINE_TEXT_TASK_CAPABILITY,
    unavailableCode: "text_task_unavailable",
    unavailableMessage: "The Machine is offline or its xMatrix daemon cannot take text tasks yet",
  },
  log_excerpt: {
    envelopeType: "machine_log_excerpt", allowedKeys: ["type", "requestId"],
    parse: parseLogExcerptRequest, invalidCode: "invalid_log_excerpt", invalidMessage: "Log excerpt request is invalid",
    queryName: "machine_log_excerpt_daemon_v1", capability: MACHINE_LOG_EXCERPT_CAPABILITY,
    unavailableCode: "log_excerpt_unavailable",
    unavailableMessage: "Update this machine's xMatrix daemon before reading its logs from here",
  },
  codex_voice: {
    envelopeType: "machine_codex_voice",
    allowedKeys: ["type", "requestId", "sessionId", "action", "sdpOffer", "voice", "instructions",
      "brainInstructions", "dynamicTools", "initialItems", "role", "callId", "success", "text", "afterSeq", "waitMs"],
    parse: parseCodexVoiceRequest, invalidCode: "invalid_codex_voice", invalidMessage: "Codex voice request is invalid",
    queryName: "machine_codex_voice_daemon_v1", capability: MACHINE_CODEX_VOICE_CAPABILITY,
    unavailableCode: "codex_voice_unavailable",
    unavailableMessage: "Update this machine's xMatrix daemon before starting Codex voice",
  },
  worktree_action: {
    envelopeType: "machine_worktree_action", allowedKeys: ["type", "requestId", "action", "paths"],
    parse: parseWorktreeActionRequest, invalidCode: "invalid_worktree_action", invalidMessage: "Worktree action is invalid",
    queryName: "machine_worktree_action_daemon_v1", capability: MACHINE_WORKTREE_ACTION_CAPABILITY,
    unavailableCode: "worktree_action_unavailable",
    unavailableMessage: "The Machine is offline or its xMatrix daemon cannot manage worktrees yet",
  },
};

export const MachineControlError = defineControlError("MachineControlError", ControlError);
export type MachineControlError = InstanceType<typeof MachineControlError>;

export class MachineStaleLeaseError extends MachineControlError {
  constructor(message: string, readonly reason: string, readonly commandType?: string,
    readonly leaseTiming?: { leaseWindowMs: number; leaseExpiredForMs: number; commandAgeMs: number }) {
    super("machine_command_stale_lease", 409, message);
  }
}

class MachineResultMismatchError extends MachineControlError {
  constructor(message: string, readonly reason: string, readonly commandType: string, readonly futureSkewSec?: number) {
    super("machine_command_result_mismatch", 409, message);
  }
}

const channelCapabilityError = (failure: ChannelCapabilityFailure) =>
  new MachineControlError(failure.code, failure.status, failure.message);
const invalidCommand = (message: string) => new MachineControlError("invalid_machine_command", 400, message);
const activationConflict = (code: string, message = "Machine Daemon activation conflicts with authoritative state") =>
  new MachineControlError(code, 409, message);

function throwGate(res: { ok?: boolean; decision?: string; error_code?: string; error_status: number; error_message?: string }): void {
  if (res.ok === true || (res.ok === undefined && res.decision !== "error")) return;
  throw new MachineControlError(res.error_code ?? "invalid_machine_command", res.error_status, res.error_message ?? "Machine command failed");
}

const { text, integer, object: record } = commandFields((field) => invalidCommand(`${field} is invalid`));

function commandStatus(row: QueryResultRow, controlId: string, commandType: string, expected: Record<string, unknown>): Record<string, unknown> {
  if (!validateCommandStatusMatchJson(String(row.command_type), commandType, JSON.stringify(row.payload_json ?? {}), JSON.stringify(expected))) {
    throw new MachineControlError("forbidden", 403, "Machine command is not the exact requested operation");
  }
  return compact({
    controlId, status: row.status === "pending" ? "queued" : row.status,
    result: row.result_json && typeof row.result_json === "object" ? row.result_json as Record<string, unknown> : undefined,
    completedAt: optIso(row.completed_at),
  });
}

function completionFacts(commandType: string, issued: Record<string, unknown>, payload: Record<string, unknown>): {
  stopPurpose?: "reborn-predecessor"; issuedLifecycleChannelId?: string;
} {
  return compact({
    stopPurpose: commandType === "stop" && issued.preserveInstanceForReborn === true ? "reborn-predecessor" as const : undefined,
    issuedLifecycleChannelId: issued.runId === payload.runId && typeof issued.channelId === "string" && issued.channelId.trim()
      ? text(issued.channelId, "issued.channelId", 180) : undefined,
  });
}

function activationReceipt(row: QueryResultRow, receiptId?: string): Record<string, unknown> {
  const normalized = {
    ...row,
    provisional_connection_epoch: Number(row.provisional_connection_epoch),
    expected_run_ids_json: Array.isArray(row.expected_run_ids_json) ? row.expected_run_ids_json.map(String) : [],
  };
  return JSON.parse(projectActivationReceiptJson(JSON.stringify(normalized), receiptId)) as Record<string, unknown>;
}

function daemonLockSql(lean: boolean): string {
  const locked = lean
    ? `SELECT (jsonb_populate_record(NULL::data.machine_daemons, to_jsonb(d)-'metadata_json')).*
      FROM data.machine_daemons d WHERE d.daemon_id=$1 FOR UPDATE`
    : "SELECT * FROM data.machine_daemons WHERE daemon_id=$1 FOR UPDATE";
  return `WITH fence AS (
    SELECT EXISTS(SELECT 1 FROM data.account_deletion_fences WHERE user_id=$2 AND committed) AS account_deleted
  ), locked AS (${locked})
  SELECT fence.account_deleted, locked.* FROM fence LEFT JOIN locked ON true`;
}

type ProjectedDaemonRow = {
  id: string;
  userId: string;
  email: string;
  name: string;
  status: string;
  machineId: string;
  hostId: string;
  hostName?: string;
  hostname?: string;
  machineName?: string;
  parentMachineId?: string;
  autoAssign?: false;
  activeRuns?: number;
  unansweredSince?: string;
  codexVoiceFailedAt?: string;
  capabilities: unknown[];
  metadata: Record<string, unknown>;
  version: number;
  connectedAt: string;
  firstSeenAt: string;
  lastSeenAt: string;
};

function daemon(row: QueryResultRow): ProjectedDaemonRow {
  const normalized = {
    daemon_id: String(row.daemon_id), owner_user_id: String(row.owner_user_id), owner_email: String(row.owner_email),
    hostname: row.hostname ?? null, display_name: row.display_name ?? null, status: String(row.status),
    machine_id: String(row.machine_id), machine_name: row.machine_name ?? null,
    parent_machine_id: row.parent_machine_id ?? null, auto_assign: row.auto_assign,
    active_runs: optNum(row.active_runs) ?? null,
    capabilities_json: Array.isArray(row.capabilities_json) ? row.capabilities_json : [],
    metadata_json: row.metadata_json && typeof row.metadata_json === "object" ? row.metadata_json : {},
    version: Number(row.version),
  };
  return JSON.parse(projectDaemonRowJson(
    JSON.stringify(normalized), storedIso(row.created_at), storedIso(row.updated_at),
    optIso(row.unanswered_since), optIso(row.codex_voice_failed_at),
  )) as ProjectedDaemonRow;
}

async function replay(tx: DatabaseTransaction, ownerUserId: string, commandId: string,
  requestDigest: string, tolerateDigestMismatch = false): Promise<Record<string, unknown> | null> {
  const stored = await readScopedCommandReplay(tx, "machine_control_replay_read_v1", {
    scopeKind: "user", scopeId: ownerUserId, commandId, commandKind: "machine-daemon-control", requestDigest,
  }, () => new MachineControlError("idempotency_mismatch", 409, "Machine command id was reused"), {
    tolerateDigestMismatch, filterCommandKind: true,
  });
  return stored ? { ...stored, reused: true } : null;
}

function replayDigestInput(action: string, input: Record<string, unknown>): Record<string, unknown> {
  if (action !== "issue_batch" || (input.inlineClaim === undefined && input.skipWake === undefined)) return input;
  const canonical = { ...input };
  delete canonical.inlineClaim;
  delete canonical.skipWake;
  return canonical;
}

function parseInlineClaim(input: Record<string, unknown>): { connectionEpoch?: number; leaseMs?: number } | undefined {
  if (input.inlineClaim === undefined || input.inlineClaim === false) return undefined;
  if (input.inlineClaim === true) return {};
  const claim = record(input.inlineClaim, "inlineClaim");
  return compact({
    connectionEpoch: claim.connectionEpoch !== undefined ? integer(claim.connectionEpoch, "inlineClaim.connectionEpoch", 1) : undefined,
    leaseMs: claim.leaseMs !== undefined ? Math.min(integer(claim.leaseMs, "inlineClaim.leaseMs", 1), 60_000) : undefined,
  });
}

async function storeReplay(tx: DatabaseTransaction, input: {
  ownerUserId: string; commandId: string; requestDigest: string; value: Record<string, unknown>; at: string; ttlMs: number;
}) {
  await storeScopedCommandReplay(tx, "machine_control_replay_write_v1", {
    scopeKind: "user", scopeId: input.ownerUserId, commandId: input.commandId,
    commandKind: "machine-daemon-control", requestDigest: input.requestDigest, result: input.value, at: input.at, ttlMs: input.ttlMs,
  });
}

const LEASE_CLOCK_SELECT_SQL = `clock_timestamp() AS lease_observed_at,
      locked.lease_until>clock_timestamp()
        AND (locked.command_type<>'quota_probe' OR locked.expires_at>clock_timestamp()) AS lease_live`;

function claimedCommandView(
  commandId: unknown, commandType: unknown, payloadJson: unknown,
  leaseOwner: string, leaseGeneration: unknown, version: unknown, leaseUntil: unknown, daemonEpoch: number,
) {
  const relayLease = { leaseOwner, leaseGeneration: Number(leaseGeneration), entityVersion: Number(version), daemonEpoch };
  return {
    controlId: String(commandId), commandType: String(commandType),
    payload: { ...(payloadJson as Record<string, unknown>), relayLease },
    leaseUntil: storedIso(leaseUntil), ...relayLease,
  };
}

async function migrateDaemonReferences(tx: DatabaseTransaction, names: {
  activation: string; allocation: string; audit: string;
}, target: { matchSql: string; matchValues: readonly unknown[]; canonicalId: string; ownerUserId: string; machineId: string }) {
  await execQuery(tx, names.activation, `UPDATE data.machine_daemon_activations SET daemon_id=$2 WHERE ${target.matchSql}`,
    [...target.matchValues, target.canonicalId]);
  await execQuery(tx, names.allocation, `UPDATE control.registration_execution_allocations SET daemon_id=$2
    WHERE owner_user_id=$3 AND machine_id=$4 AND ${target.matchSql}`,
    [...target.matchValues, target.canonicalId, target.ownerUserId, target.machineId]);
  await execQuery(tx, names.audit, `UPDATE data.machine_daemon_control_audit SET daemon_id=$2
    WHERE owner_user_id=$3 AND ${target.matchSql}`,
    [...target.matchValues, target.canonicalId, target.ownerUserId]);
}

async function collapseSiblingDaemons(tx: DatabaseTransaction, ownerUserId: string, machineId: string, hostId: string) {
  if (!isHostDerivedMachineId(machineId)) return;
  const canonicalId = stableMachineDaemonId(ownerUserId, machineId, hostId);
  const siblings = await queryRows(tx, "machine_rehost_sibling_daemons_v1", `SELECT daemon_id
    FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2 AND daemon_id<>$3
    ORDER BY daemon_id FOR UPDATE`, [ownerUserId, machineId, canonicalId], 20);
  if (!siblings.length) return;
  const ids = siblings.map((row) => String(row.daemon_id));
  await execQuery(tx, "machine_rehost_sibling_activation_drop_v1", `DELETE FROM
    data.machine_daemon_activations extra WHERE extra.daemon_id=ANY($1::text[]) AND (
      EXISTS (SELECT 1 FROM data.machine_daemon_activations WHERE daemon_id=$2)
      OR extra.daemon_id<>(SELECT daemon_id FROM data.machine_daemon_activations
        WHERE daemon_id=ANY($1::text[]) ORDER BY updated_at DESC, daemon_id LIMIT 1))`, [ids, canonicalId]);
  await migrateDaemonReferences(tx, {
    activation: "machine_rehost_sibling_activation_move_v1",
    allocation: "machine_rehost_sibling_allocation_move_v1",
    audit: "machine_rehost_sibling_audit_move_v1",
  }, { matchSql: "daemon_id=ANY($1::text[])", matchValues: [ids], canonicalId, ownerUserId, machineId });
  await execQuery(tx, "machine_rehost_sibling_daemon_drop_v1", `DELETE FROM data.machine_daemons
    WHERE owner_user_id=$2 AND machine_id=$3 AND daemon_id=ANY($1::text[])`, [ids, ownerUserId, machineId]);
}

const issuedHarnessAction = (issued: Record<string, unknown>) =>
  parseHarnessActionRequest({ requestId: issued.requestId, presetId: issued.presetId, action: issued.action });

const PARSED_RESULTS: Record<string, {
  keys: readonly string[]; message: string;
  parse: (issued: Record<string, unknown>, payload: Record<string, unknown>) => void;
}> = {
  quota_probe: {
    keys: ["type", "requestId", "probe", "relayLease"], message: "Quota result differs from the issued probe",
    parse: (issued, payload) => { parseRoutingQuotaProbeResponse(payload.probe, parseRoutingQuotaProbeRequest(issued.probe), Date.now()); },
  },
  harness_action: {
    keys: ["type", "requestId", "result", "relayLease"], message: "Harness result differs from the issued action",
    parse: (issued, payload) => { parseHarnessActionResult(payload.result, issuedHarnessAction(issued)); },
  },
  worktree_action: {
    keys: ["type", "requestId", "result", "relayLease"], message: "Worktree result differs from the issued action",
    parse: (issued, payload) => { parseWorktreeActionResult(payload.result, parseWorktreeActionRequest(issued)); },
  },
  log_excerpt: {
    keys: ["type", "requestId", "result", "relayLease"], message: "Log excerpt result is invalid",
    parse: (issued, payload) => { parseLogExcerptRequest(issued); parseLogExcerptResult(payload.result); },
  },
  codex_voice: {
    keys: ["type", "requestId", "result", "relayLease"], message: "Codex voice result differs from the issued command",
    parse: (issued, payload) => {
      const request = parseCodexVoiceRequest(issued);
      parseCodexVoiceResult(payload.result, { sessionId: request.sessionId, action: request.action });
    },
  },
  text_task: {
    keys: ["type", "requestId", "result", "relayLease"], message: "Text task result differs from the issued task",
    parse: (issued, payload) => { parseTextTaskResult(payload.result, parseTextTaskRequest(issued)); },
  },
};

async function requireOnlineDaemonCapability(
  tx: DatabaseTransaction, ownerUserId: string, machineId: string,
  name: string, capability: string, code: string, message: string,
): Promise<void> {
  await queryRequired(tx, name, `SELECT 1 FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2
      AND status='online' AND capabilities_json ? $3 FOR SHARE`,
    [ownerUserId, machineId, capability], () => new MachineControlError(code, 409, message));
}

function exactResult(commandType: string, issued: Record<string, unknown>, eventType: string,
  payload: Record<string, unknown>, controlId: string, phase: "complete" | "replay") {
  const parsed = PARSED_RESULTS[commandType];
  // Run protocol-layer parser before envelope/identity checks when eventType & requestId match.
  const preCheck = validateExactCommandResultJson(
    commandType, JSON.stringify(issued), eventType, JSON.stringify(payload), controlId, phase, [], undefined,
  );
  if (!preCheck.ok && (preCheck.reason === `${phase}.type` || preCheck.reason === `${phase}.request_id`)) {
    throw new MachineResultMismatchError(preCheck.message!, preCheck.reason, commandType);
  }
  if (parsed) {
    try {
      parsed.parse(issued, payload);
    } catch (error) {
      const check = error instanceof QuotaProbeValidationError ? `${commandType}.${error.reason}` : commandType;
      const futureSkewSec = error instanceof QuotaProbeValidationError ? error.futureSkewSec : undefined;
      throw new MachineResultMismatchError(parsed.message, `${phase}.${check}`, commandType, futureSkewSec);
    }
  }
  const full = validateExactCommandResultJson(
    commandType, JSON.stringify(issued), eventType, JSON.stringify(payload), controlId, phase,
    parsed ? [...parsed.keys] : [], parsed?.message,
  );
  if (!full.ok) throw new MachineResultMismatchError(full.message!, full.reason!, commandType);
}

const toMillis = (value: unknown) =>
  value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : NaN;

export class PostgresMachineControlRepository {
  constructor(private readonly database: AuthorityDatabase) {
    if (database.cacheMode !== "disabled") {
      throw new MachineControlError("cached_authority_forbidden", 500, "Machine command authority requires uncached PostgreSQL");
    }
  }

  async command(input: Record<string, unknown>): Promise<Record<string, unknown>> {
    const commandId = text(input.commandId, "commandId", 200);
    const action = text(input.action, "action", 32);
    const ownerUserId = text(input.ownerUserId, "ownerUserId", 200);
    const ownerEmail = text(input.ownerEmail, "ownerEmail", 320);
    const machineId = text(input.machineId, "machineId", 160);
    const flags = classifyMachineAction(action, machineId);
    if (!flags.valid) throw invalidCommand("Machine command action is invalid");
    const observation = input.hostname ?? input.hostId;
    const observedHostId = observation === undefined || observation === "" ? "" : text(observation, "hostname", 160);
    const daemonId = text(input.daemonId, "daemonId", 700);
    const principal = record(input.principal, "principal");
    if (flags.is_minted_upgrade_required) {
      throw new MachineControlError("machine_id_upgrade_required", 426,
        "Update the xMatrix CLI: a Machine is identified by its host, not a minted id");
    }
    throwGate(validateMachinePrincipal(
      action, ownerUserId, machineId,
      typeof principal.kind === "string" ? principal.kind : undefined,
      typeof principal.id === "string" ? principal.id : undefined,
      typeof principal.ownerUserId === "string" ? principal.ownerUserId : undefined,
      typeof principal.machineId === "string" ? principal.machineId : undefined,
      typeof principal.hostId === "string" ? principal.hostId : undefined,
    ));
    const connectionEpoch = flags.requires_epoch ? integer(input.connectionEpoch, "connectionEpoch", 1) : undefined;
    const payload = record(input.payload, "payload");
    if (input.eventType === "machine_stop_result" && payload.cleanupReason !== undefined &&
        payload.cleanupReason !== "process_terminated" && payload.cleanupReason !== "already_absent") {
      throw invalidCommand("Machine Daemon stop cleanup reason is invalid");
    }
    const inlineClaim = action === "issue_batch" ? parseInlineClaim(input) : undefined;
    const at = new Date().toISOString();
    const replayable = shouldStoreMachineReplay(
      input.replayable === false, action,
      typeof input.eventType === "string" ? input.eventType : undefined,
      payload.snapshotComplete === true,
    );
    const requestDigest = replayable ? await digest(replayDigestInput(action, input)) : "";

    return runControlCommand(this.database, {
      context: { requestId: commandId, operation: `machine-control.${action}` },
    }, async (tx) => {
      let hostId = observedHostId;
      await queryOne(tx, "machine_control_scope_lock_v2",
        "SELECT pg_advisory_xact_lock(hashtextextended('machine-control:'||$1||':'||$2,0))", [ownerUserId, machineId]);
      if (input.requireMachineName === true && flags.is_rehost) {
        await requireMachineName(tx, { ownerUserId, machineId });
      }
      if (flags.is_retired_refused && await queryOne(tx, "machine_control_retired_v1",
        "SELECT 1 FROM data.machines WHERE owner_user_id=$1 AND machine_id=$2 AND retired_at IS NOT NULL",
        [ownerUserId, machineId])) {
        throw new MachineControlError("machine_retired", 410, MACHINE_RETIRED_MESSAGE);
      }
      let current = await this.lockDaemon(tx, flags.is_daemon_record, daemonId, ownerUserId);
      if (!current && flags.is_host_derived && action === "enroll") {
        current = await this.recoverLegacyDaemonKey(tx, { ownerUserId, machineId, daemonId });
      }
      if (current && !hostId) hostId = String(current.hostname ?? "");
      if (current && flags.is_host_derived && current.owner_user_id === ownerUserId &&
          current.machine_id === machineId && current.hostname !== hostId) {
        if (flags.is_rehost) {
          await collapseSiblingDaemons(tx, ownerUserId, machineId, hostId);
          current = await queryRequired(tx, "machine_hostname_observe_v1",
            `UPDATE data.machine_daemons SET hostname=NULLIF($4,'')
              WHERE daemon_id=$1 AND owner_user_id=$2 AND machine_id=$3 RETURNING *`,
            [daemonId, ownerUserId, machineId, hostId],
            () => new MachineControlError("machine_identity_conflict", 409, "Machine observation requires its exact daemon scope"));
        } else {
          hostId = String(current.hostname ?? "");
        }
      }
      const existingEnrollment = action === "enroll"
        ? await queryOne(tx, "machine_control_enrollment_recovery_v1", `SELECT
          daemon_id,owner_user_id,action,event_type,created_at
          FROM data.machine_daemon_control_audit WHERE command_id=$1 LIMIT 1`, [commandId])
        : undefined;
      const connectActivation = current && action === "connect" ? await this.activation(tx, daemonId) : undefined;
      const failedDeliverEpoch = action === "failed-deliver" && current && input.connectionEpoch !== undefined
        ? integer(input.connectionEpoch, "connectionEpoch", 1) : undefined;
      const runPreCommitGuard = (
        epoch: number | undefined, enrollment?: QueryResultRow, activationPhase?: string,
      ) => decideMachinePreCommitGuard(
        action, Boolean(current),
        current ? String(current.owner_user_id) : undefined, current ? String(current.machine_id) : undefined,
        current && current.hostname != null ? String(current.hostname) : undefined,
        current ? String(current.status) : undefined, current ? Number(current.connection_epoch) : 0,
        ownerUserId, machineId, hostId, flags.is_host_derived,
        epoch !== undefined, epoch ?? 0, Boolean(enrollment),
        enrollment ? String(enrollment.daemon_id) : undefined,
        enrollment ? String(enrollment.owner_user_id) : undefined,
        enrollment ? String(enrollment.action) : undefined,
        daemonId, activationPhase,
      );
      const preGuard = runPreCommitGuard(
        failedDeliverEpoch, existingEnrollment, connectActivation ? String(connectActivation.phase) : undefined,
      );
      hostId = preGuard.host_id;
      throwGate(preGuard);
      if (preGuard.decision === "return_undeliverable") return { delivered: 0, owners: 0, deliverable: false };
      if (preGuard.decision === "return_stale_failed_deliver") {
        return {
          commandId, action, daemon: daemon(current!), connectionEpoch: Number(current!.connection_epoch),
          delivered: 0, owners: 0, deliverable: false, stale: true,
        };
      }
      if (preGuard.decision === "commit_failed_deliver") {
        current = await this.commitDaemon(tx, { action, current, daemonId, ownerUserId, ownerEmail, machineId, hostId, input, at });
        return { commandId, action, daemon: daemon(current), connectionEpoch: Number(current.connection_epoch), delivered: 0, owners: 0, deliverable: false };
      }
      if (preGuard.decision === "return_recovered_enrollment") {
        return {
          commandId, action, reused: true, daemon: daemon(current!), connectionEpoch: Number(current!.connection_epoch),
          audit: {
            commandId, action, ...(existingEnrollment!.event_type ? { eventType: String(existingEnrollment!.event_type) } : {}),
            at: new Date(existingEnrollment!.created_at as Date).toISOString(), persisted: true, recovered: true,
          },
        };
      }

      let completionCommand: QueryResultRow | null | undefined;
      if (action === "complete") {
        const opened = await this.openCompletion(tx, ownerUserId, commandId, requestDigest, text(input.controlId, "controlId", 200), machineId);
        if (opened.replay) return opened.replay;
        completionCommand = opened.command;
      }
      // Enforce epoch fence after openCompletion so lost-ACK completion replays succeed across reconnects.
      const epochGuard = runPreCommitGuard(connectionEpoch);
      throwGate(epochGuard);
      if (flags.is_activation) {
        return this.activationCommand(tx, {
          input, action, current: current!, daemonId, ownerUserId, machineId, hostId, commandId, connectionEpoch, payload, at,
        });
      }
      if (action === "claim" && !await this.activationMayClaim(tx, daemonId, connectionEpoch!)) {
        throw new MachineControlError("machine_daemon_activation_fenced", 409,
          "Machine Daemon cannot claim commands before Supervisor StableGranted");
      }
      if (replayable && action !== "claim" && action !== "complete") {
        const prior = await replay(tx, ownerUserId, commandId, requestDigest);
        if (prior) return prior;
      }
      if (epochGuard.decision === "return_confirm_online") {
        return { commandId, action, daemon: daemon(current!), connectionEpoch: Number(current!.connection_epoch) };
      }
      if (action === "claim") return this.claim(tx, input, current!, connectionEpoch!, at);
      if (action === "renew") return this.renew(tx, input, current!, connectionEpoch!, at);

      const issued = action === "issue" ? await this.issue(tx, input, ownerUserId, machineId, hostId, payload, at) : undefined;
      const inlineDec = decideInlineLeaseTarget(
        action, Boolean(inlineClaim), inlineClaim?.connectionEpoch !== undefined, inlineClaim?.connectionEpoch ?? 0,
        inlineClaim?.leaseMs !== undefined, inlineClaim?.leaseMs ?? 0, Boolean(current),
        current ? String(current.status) : undefined, current ? Number(current.connection_epoch) : 0,
        Array.isArray(current?.capabilities_json) ? current.capabilities_json.map(String) : [],
      );
      const inlineLease = inlineDec.eligible && await this.activationMayClaim(tx, daemonId, inlineDec.connection_epoch)
        ? { connectionEpoch: inlineDec.connection_epoch, leaseMs: inlineDec.lease_ms } : undefined;
      const batchUnansweredRunChannelIds = inlineLease && current
        ? await this.failUnansweredCommands(tx, current, inlineLease.connectionEpoch) : [];
      const batchIssue = action === "issue_batch"
        ? await this.issueBatch(tx, input, ownerUserId, machineId, hostId, at, inlineLease) : undefined;
      if (input.eventType === "machine_request_notice") {
        throw new MachineControlError("host_command_requests_retired", 410,
          "Host command approval is retired; update the xMatrix CLI on this machine");
      }
      const completion = action === "complete"
        ? await this.complete(tx, input, ownerUserId, machineId, hostId, connectionEpoch!, payload, at, completionCommand ?? null)
        : undefined;
      if (action === "retry") await this.retry(tx, input, ownerUserId, machineId, connectionEpoch!);

      const previousHarnesses = parseHarnessInventory((current?.metadata_json as Record<string, unknown> | undefined)?.harnesses);
      current = await this.commitDaemon(tx, { action, current, daemonId, ownerUserId, ownerEmail, machineId, hostId, input, at });
      if (action === "enroll") {
        await execQuery(tx, "machine_control_enrollment_audit_v1", `INSERT INTO data.machine_daemon_control_audit
          (command_id,daemon_id,owner_user_id,action,event_type,payload_json,created_at)
          VALUES ($1,$2,$3,'enroll',$4,$5::jsonb,$6)`,
          [commandId, daemonId, ownerUserId, input.eventType ?? null, JSON.stringify({ target: { ownerUserId, machineId, hostId, daemonId } }), at]);
      }

      let runLifecycleChannelId: string | undefined;
      let runLifecycleChannelIds: string[] = [];
      let quotaCleared = completion?.quotaCleared ?? 0;
      const quotaProbeHarnesses: string[] = [
        ...(completion?.quotaProbeHarnesses ?? (completion?.quotaProbeHarness ? [completion.quotaProbeHarness] : [])),
      ];
      const recordInventoryAccountChanges = async (nextHarnesses: ReturnType<typeof parseHarnessInventory>) => {
        if (!nextHarnesses) return;
        const changed = detectHarnessInventoryAccountChanges(previousHarnesses, nextHarnesses);
        if (changed.accountChangedHarnesses.length) {
          quotaCleared += await clearRegistrationQuotaForAccountChange(tx, { ownerUserId, machineId, harnesses: changed.accountChangedHarnesses });
        }
        quotaProbeHarnesses.push(...changed.probeHarnesses);
      };
      if (action === "connect") {
        const connectHarnesses = parseHarnessInventory((current.metadata_json as Record<string, unknown> | undefined)?.harnesses);
        if (connectHarnesses && (!previousHarnesses || Date.parse(connectHarnesses.capturedAt) > Date.parse(previousHarnesses.capturedAt))) {
          await recordInventoryAccountChanges(connectHarnesses);
        }
      }
      if (typeof payload.runId === "string" && payload.runId.trim()) {
        const route = await queryOne(tx, "machine_control_run_route_read_v2", `SELECT channel_id
          FROM data.machine_run_routes WHERE run_id=$1 AND owner_user_id=$2 AND machine_id=$3 LIMIT 1`,
          [payload.runId, ownerUserId, machineId]);
        runLifecycleChannelId = route ? String(route.channel_id) : completion?.issuedLifecycleChannelId;
      }
      if (action === "report" && input.eventType === "machine_run_snapshot") {
        const resources = machineResourceObservation(payload.machineResources, Date.parse(at));
        if (resources) {
          await execQuery(tx, "machine_resource_observation_v3", `UPDATE data.machine_daemons
            SET metadata_json=jsonb_set(metadata_json,'{machineResources}',
              CASE WHEN ($3::jsonb ? 'network') OR (metadata_json->'machineResources'->'network' IS NULL)
                THEN $3::jsonb
                ELSE jsonb_set($3::jsonb,'{network}',metadata_json->'machineResources'->'network',true)
              END)
            WHERE daemon_id=$1 AND connection_epoch=$2 AND status='online'
              AND (metadata_json->'machineResources'->>'observedAt' IS NULL
                OR metadata_json->'machineResources'->>'connectionEpoch' IS DISTINCT FROM $2::text
                OR metadata_json->'machineResources'->>'observedAt' < $4)`,
            [daemonId, connectionEpoch, JSON.stringify({ ...resources, connectionEpoch }), resources.observedAt]);
        }
        const samples = machineResourceHistorySamples(resources, payload.machineResourceHistory, Date.parse(at));
        if (samples.length) await tx.query(machineResourceHistoryInsert({ ownerUserId, machineId, daemonId, connectionEpoch, samples }));
        const harnesses = payload.harnessInventory === undefined ? undefined : parseHarnessInventory(payload.harnessInventory);
        if (harnesses) {
          quotaCleared += await clearUngrantedRegistrationQuota(tx, { ownerUserId, machineId, harnesses: ungrantedHarnesses(harnesses.items) });
          if (await queryOne(tx, "machine_harness_inventory_observation_v2", `UPDATE
            data.machine_daemons SET metadata_json=jsonb_set(metadata_json,'{harnesses}',$3::jsonb)
            WHERE daemon_id=$1 AND connection_epoch=$2 AND status='online'
              AND capabilities_json ? 'machine_harness_inventory_v1'
              AND (metadata_json->'harnesses'->>'capturedAt' IS NULL
                OR (metadata_json->'harnesses'->>'capturedAt')::timestamptz<$4::timestamptz)
            RETURNING 1 AS updated`, [daemonId, connectionEpoch, JSON.stringify(harnesses), harnesses.capturedAt])) {
            await recordInventoryAccountChanges(harnesses);
          }
        }
        const cliUpdate = parseMachineCliUpdateStatus(payload.cliUpdate);
        if (cliUpdate && connectionEpoch !== undefined) {
          await recordMachineCliUpdateStatus(tx, { daemonId, connectionEpoch, status: { ...cliUpdate, at } });
        }
        runLifecycleChannelIds = await this.snapshotRoutes(tx, { ownerUserId, machineId, hostId, payload, at });
      }
      const isTerminal = (action === "report" || action === "complete") && typeof payload.runId === "string" &&
        (input.eventType === "machine_run_exited" || (input.eventType === "machine_stop_result" && payload.ok === true));
      if (isTerminal) {
        await execQuery(tx, "machine_control_route_terminal_v2", `UPDATE data.machine_run_routes SET
          terminal_at=COALESCE(terminal_at,$1),updated_at=$1 WHERE run_id=$2 AND owner_user_id=$3
          AND machine_id=$4`, [at, payload.runId, ownerUserId, machineId]);
      }
      const terminalEvent = isTerminal && runLifecycleChannelId ? input.eventType as MachineRunTerminalEvent : undefined;
      if (terminalEvent) {
        await recordMachineRunTerminalReport(tx, {
          runId: text(payload.runId, "payload.runId", 300), eventType: terminalEvent, ownerUserId, ownerEmail, machineId, hostId,
          ...(typeof input.hostName === "string" && input.hostName.trim() ? { hostName: input.hostName.trim().slice(0, 200) } : {}),
          channelId: runLifecycleChannelId!, connectionEpoch: Number(current!.connection_epoch),
          requestId: typeof payload.requestId === "string" && payload.requestId.trim() ? text(payload.requestId, "payload.requestId", 300) : commandId,
          payload, ...(completion?.stopPurpose === "reborn-predecessor" ? { stopPurpose: "reborn-predecessor" as const } : {}),
        });
      }
      const uniqueProbeHarnesses = [...new Set(quotaProbeHarnesses)];
      const value = compact({
        commandId, action, reused: completion?.reused === true, daemon: daemon(current),
        connectionEpoch: Number(current.connection_epoch),
        audit: { commandId, action, eventType: input.eventType ?? input.commandType, at, persisted: action === "enroll" },
        controlId: input.controlId || undefined, commands: batchIssue?.commands, coalescedInto: issued?.coalescedInto,
        runLifecycleChannelId, runLifecycleChannelIds: runLifecycleChannelIds.length ? runLifecycleChannelIds : undefined,
        runTerminalReportRecorded: terminalEvent ? true : undefined, registrationQuotaChanged: quotaCleared ? true : undefined,
        registrationQuotaProbeHarness: uniqueProbeHarnesses[0],
        registrationQuotaProbeHarnesses: uniqueProbeHarnesses.length > 1 ? uniqueProbeHarnesses : undefined,
        runLifecycleStopPurpose: completion?.stopPurpose,
      });
      if (replayable && completion?.reused !== true) {
        await storeReplay(tx, { ownerUserId, commandId, requestDigest, value, at, ttlMs: action === "report" ? REPORT_REPLAY_TTL_MS : REPLAY_TTL_MS });
      }
      return batchIssue?.claimedCommands.length || batchUnansweredRunChannelIds.length
        ? compact({
            ...value,
            claimedCommands: batchIssue?.claimedCommands.length ? batchIssue.claimedCommands : undefined,
            unansweredRunChannelIds: batchUnansweredRunChannelIds.length ? batchUnansweredRunChannelIds : undefined,
          })
        : value;
    });
  }

  private async recoverLegacyDaemonKey(tx: DatabaseTransaction, input: {
    ownerUserId: string; machineId: string; daemonId: string;
  }): Promise<QueryResultRow | undefined> {
    const rows = await queryRows(tx, "machine_control_legacy_key_lock_v1", `SELECT *
      FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2 ORDER BY daemon_id LIMIT 2 FOR UPDATE`,
      [input.ownerUserId, input.machineId], 2);
    if (!rows.length) return undefined;
    const row = rows[0]!;
    const legacyId = legacyMachineDaemonId(input.ownerUserId, input.machineId, String(row.hostname ?? ""));
    const canonicalId = stableMachineDaemonId(input.ownerUserId, input.machineId, String(row.hostname ?? ""));
    if (rows.length !== 1 || row.daemon_id !== legacyId || input.daemonId !== canonicalId) {
      throw new MachineControlError("machine_identity_conflict", 409,
        "Machine Daemon legacy key recovery requires one exact historical identity");
    }
    const moved = await queryOne(tx, "machine_control_legacy_key_move_v1",
      "UPDATE data.machine_daemons SET daemon_id=$2 WHERE daemon_id=$1 RETURNING *", [legacyId, canonicalId]);
    await migrateDaemonReferences(tx, {
      activation: "machine_control_legacy_activation_move_v1",
      allocation: "machine_control_legacy_allocation_move_v1",
      audit: "machine_control_legacy_enrollment_move_v1",
    }, { matchSql: "daemon_id=$1", matchValues: [legacyId], canonicalId, ownerUserId: input.ownerUserId, machineId: input.machineId });
    return moved;
  }

  private async activation(tx: DatabaseTransaction, daemonId: string): Promise<QueryResultRow | undefined> {
    return queryOne(tx, "machine_activation_lock_v1",
      "SELECT * FROM data.machine_daemon_activations WHERE daemon_id=$1 FOR UPDATE", [daemonId]);
  }

  private async activationMayClaim(tx: DatabaseTransaction, daemonId: string, connectionEpoch: number): Promise<boolean> {
    const row = await this.activation(tx, daemonId);
    return activationMayClaimEpoch(Boolean(row), row ? String(row.phase) : undefined, row ? Number(row.provisional_connection_epoch) : 0, connectionEpoch);
  }

  private async snapshotRoutes(tx: DatabaseTransaction, input: {
    ownerUserId: string; machineId: string; hostId: string; payload: Record<string, unknown>; at: string;
  }): Promise<string[]> {
    const capturedMs = Date.parse(String(input.payload.capturedAt));
    const plan = planMachineSnapshotRoutes(
      JSON.stringify(Array.isArray(input.payload.runs) ? input.payload.runs : []),
      Date.parse(input.at), Number.isFinite(capturedMs), Number.isFinite(capturedMs) ? capturedMs : 0,
      SNAPSHOT_ROUTE_WINDOW_MS,
    );
    const reportedRunIds = plan.reported_run_ids;
    const routeTouchSql = `UPDATE data.machine_run_routes SET updated_at=$1 WHERE owner_user_id=$2
      AND machine_id=$3 AND terminal_at IS NULL AND run_id=ANY($4::text[])`;
    if (input.payload.snapshotComplete !== true) {
      if (!reportedRunIds.length) return [];
      const touched = await queryRows(tx, "machine_control_route_progress_v2", `${routeTouchSql} RETURNING channel_id`,
        [input.at, input.ownerUserId, input.machineId, reportedRunIds], MACHINE_ACTIVATION_RUN_LIMIT);
      return [...new Set(touched.map((row) => String(row.channel_id)))].sort();
    }
    const reconcileFrom = new Date(plan.reconcile_from_ms).toISOString();
    if (reportedRunIds.length) {
      await execQuery(tx, "machine_control_route_reported_v2", routeTouchSql, [input.at, input.ownerUserId, input.machineId, reportedRunIds]);
    }
    const routes = await queryRows(tx, "machine_control_snapshot_routes_v3",
      `SELECT DISTINCT channel_id FROM data.machine_run_routes WHERE owner_user_id=$1
        AND machine_id=$2 AND terminal_at IS NULL AND (run_id=ANY($3::text[]) OR updated_at>$4) ORDER BY channel_id LIMIT 1001`,
      [input.ownerUserId, input.machineId, reportedRunIds, reconcileFrom], 1001);
    if (routes.length > 1_000) {
      throw new MachineControlError("machine_run_route_capacity", 409, "Machine Run route fanout exceeds its bounded capacity");
    }
    return routes.map((row) => String(row.channel_id));
  }

  private async liveRunIds(tx: DatabaseTransaction, input: { ownerUserId: string; machineId: string; hostId: string }): Promise<string[]> {
    const rows = await queryRows(tx, "machine_activation_live_runs_v2", `SELECT run_id
      FROM data.machine_run_routes WHERE owner_user_id=$1 AND machine_id=$2
      AND terminal_at IS NULL ORDER BY run_id LIMIT $3`,
      [input.ownerUserId, input.machineId, MACHINE_ACTIVATION_RUN_LIMIT + 1], MACHINE_ACTIVATION_RUN_LIMIT + 1);
    if (rows.length > MACHINE_ACTIVATION_RUN_LIMIT) {
      throw new MachineControlError("machine_activation_run_capacity", 409, "Machine Daemon activation exceeds the bounded live Run capacity");
    }
    return rows.map((row) => String(row.run_id));
  }

  private async beginActivation(tx: DatabaseTransaction, input: {
    daemon: QueryResultRow; daemonId: string; transactionId: string; transactionNonce: string;
    artifactSha256: string; sourceConnectionEpoch: number; expectedRunIds: string[]; rollback: boolean; at: string;
  }): Promise<QueryResultRow> {
    const nonceDigest = await sha256Hex(input.transactionNonce);
    const runSetDigest = await digest([...input.expectedRunIds].sort());
    const existing = await this.activation(tx, input.daemonId);
    const dec = decideActivationBegin(
      input.artifactSha256, input.transactionNonce.length, Boolean(existing),
      existing ? String(existing.transaction_id) : undefined, existing ? String(existing.transaction_nonce_sha256) : undefined,
      existing ? String(existing.artifact_sha256) : undefined, existing ? Number(existing.source_connection_epoch) : 0,
      existing ? String(existing.phase) : undefined, input.transactionId, nonceDigest,
      input.sourceConnectionEpoch, Number(input.daemon.connection_epoch), input.rollback,
    );
    throwGate(dec);
    if (dec.decision === "reuse") return existing!;
    if (dec.decision === "replace_and_insert") {
      await execQuery(tx, "machine_activation_replace_v1",
        "DELETE FROM data.machine_daemon_activations WHERE daemon_id=$1 AND version=$2", [input.daemonId, existing!.version]);
    }
    return (await queryOne(tx, "machine_activation_begin_v1", `INSERT INTO
      data.machine_daemon_activations
      (daemon_id,transaction_id,transaction_nonce_sha256,artifact_sha256,source_connection_epoch,
       provisional_connection_epoch,phase,expected_run_ids_json,expected_run_set_digest,
       run_set_digest,prepared_receipt_id,active_fenced_receipt_id,active_receipt_id,
       version,created_at,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,'recovering',$7::jsonb,$8,NULL,NULL,NULL,NULL,1,$9,$9)
      RETURNING *`, [input.daemonId, input.transactionId, nonceDigest, input.artifactSha256,
      input.sourceConnectionEpoch, input.sourceConnectionEpoch + 1,
      JSON.stringify([...input.expectedRunIds].sort()), runSetDigest, input.at]))!;
  }

  private async activationCommand(tx: DatabaseTransaction, context: {
    input: Record<string, unknown>; action: string; current: QueryResultRow; daemonId: string;
    ownerUserId: string; machineId: string; hostId: string; commandId: string;
    connectionEpoch?: number; payload: Record<string, unknown>; at: string;
  }): Promise<Record<string, unknown>> {
    const liveRunIds = await this.liveRunIds(tx, context);
    if (context.action === "migration_preflight") {
      return { empty: liveRunIds.length === 0, connectionEpoch: Number(context.current.connection_epoch), liveRunIds };
    }
    const control = (activation: Record<string, unknown>, daemonRow = context.current) => ({
      daemon: daemon(daemonRow), connectionEpoch: activation.connectionEpoch, activation,
      audit: { commandId: context.commandId, action: context.action, at: context.at, persisted: false },
    });
    if (context.action === "migration_fence" && liveRunIds.length > 0) {
      return { empty: false, connectionEpoch: Number(context.current.connection_epoch), liveRunIds };
    }
    if (["migration_fence", "recover_connect", "activation_begin"].includes(context.action)) {
      const source = context.action === "recover_connect" ? record(context.input.activation, "activation") : context.payload;
      const mode = context.action === "recover_connect" ? source.mode : undefined;
      if (context.action === "recover_connect" && mode !== "recovering" && mode !== "rollback") {
        throw new MachineControlError("machine_activation_invalid", 400, "Machine Daemon recovery connect requires recovering mode");
      }
      const sourceEpoch = integer(source.sourceConnectionEpoch, "sourceConnectionEpoch", 1);
      if (context.action === "activation_begin" && sourceEpoch !== context.connectionEpoch) {
        throw new MachineControlError("machine_activation_source_epoch_mismatch", 409,
          "Machine activation must fence the caller's exact live epoch");
      }
      const row = await this.beginActivation(tx, {
        daemon: context.current, daemonId: context.daemonId,
        transactionId: text(source.transactionId, "transactionId", 200),
        transactionNonce: text(source.transactionNonce, "transactionNonce", 512),
        artifactSha256: text(source.artifactSha256, "artifactSha256", 64),
        sourceConnectionEpoch: sourceEpoch, expectedRunIds: liveRunIds, rollback: mode === "rollback", at: context.at,
      });
      const receipt = activationReceipt(row);
      return context.action === "migration_fence"
        ? { empty: true, connectionEpoch: sourceEpoch, liveRunIds, activation: receipt }
        : control(receipt);
    }
    const row = await this.activation(tx, context.daemonId);
    const rowJson = row ? JSON.stringify({
      ...row,
      provisional_connection_epoch: Number(row.provisional_connection_epoch),
      expected_run_ids_json: Array.isArray(row.expected_run_ids_json) ? row.expected_run_ids_json.map(String) : [],
    }) : "";
    if (context.action === "activation_prepare") {
      const dec = decideActivationPrepare(rowJson, JSON.stringify(context.payload), context.connectionEpoch!, MACHINE_ACTIVATION_RUN_LIMIT);
      throwGate(dec);
      const expected = [...dec.adopted_run_ids, ...dec.terminal_run_ids];
      if (expected.length > 0) {
        const routes = await queryRows(tx, "machine_activation_routes_v2", `SELECT run_id,terminal_at
          FROM data.machine_run_routes WHERE owner_user_id=$1 AND machine_id=$2 AND run_id=ANY($3::text[])
          ORDER BY run_id LIMIT $4`, [context.ownerUserId, context.machineId, expected, expected.length + 1], expected.length + 1);
        const runs = dec.adopted_run_ids.length > 0
          ? await queryRows(tx, "machine_activation_run_evidence_v1", `SELECT run_id,metadata_json
              FROM data.runs WHERE run_id=ANY($1::text[]) ORDER BY run_id LIMIT $2`,
              [dec.adopted_run_ids, dec.adopted_run_ids.length + 1], dec.adopted_run_ids.length + 1)
          : [];
        throwGate(verifyActivationDbEvidence(
          dec.adopted_run_ids, dec.terminal_run_ids, JSON.stringify(routes),
          JSON.stringify(runs), JSON.stringify(context.payload.adoptedRuns ?? []),
        ));
      }
      if (dec.decision === "idempotent") return control(activationReceipt(row!));
      const updated = (await queryOne(tx, "machine_activation_prepare_v1", `UPDATE
        data.machine_daemon_activations SET phase='activation_prepared',run_set_digest=$1,
        prepared_receipt_id=$2,version=version+1,updated_at=$3 WHERE daemon_id=$4 AND version=$5 RETURNING *`,
        [context.payload.runSetDigest, dec.receipt_id!, context.at, context.daemonId, row!.version]))!;
      return control(activationReceipt(updated, dec.receipt_id!));
    }
    const adv = decideActivationAdvance(rowJson, JSON.stringify(context.payload), context.connectionEpoch!);
    throwGate(adv);
    if (adv.decision === "idempotent") return control(activationReceipt(row!));
    const updatedDaemon = adv.needs_daemon_fence
      ? await queryRequired(tx, "machine_activation_fence_daemon_v1", `UPDATE data.machine_daemons SET
          connection_epoch=$1,status='online',version=version+1,updated_at=$2
          WHERE daemon_id=$3 AND connection_epoch=$4 RETURNING *`,
        [row!.provisional_connection_epoch, context.at, context.daemonId, row!.source_connection_epoch],
        () => activationConflict("machine_activation_source_epoch_mismatch"))
      : context.current;
    const rc = adv.receipt_column;
    const updated = (await queryOne(tx, "machine_activation_advance_v1", `UPDATE
      data.machine_daemon_activations SET phase=$1,${rc ? `${rc}=$2,` : ""}
      version=version+1,updated_at=$${rc ? "3" : "2"}
      WHERE daemon_id=$${rc ? "4" : "3"} AND version=$${rc ? "5" : "4"} RETURNING *`,
      rc ? [adv.next_phase, adv.receipt_id, context.at, context.daemonId, row!.version]
        : [adv.next_phase, context.at, context.daemonId, row!.version]))!;
    return control(activationReceipt(updated, adv.receipt_id), updatedDaemon);
  }

  private async commitDaemon(tx: DatabaseTransaction, input: {
    action: string; current?: QueryResultRow; daemonId: string; ownerUserId: string;
    ownerEmail: string; machineId: string; hostId: string; input: Record<string, unknown>; at: string;
  }) {
    const rawCaps = Array.isArray(input.input.capabilities) ? input.input.capabilities : [];
    const observedHostname = input.input.hostname ?? input.input.hostName ?? input.hostId;
    if (typeof observedHostname === "string" && observedHostname.trim()) text(observedHostname, "hostname", 160);
    const plan = prepareDaemonCommitPlan(
      input.action, Boolean(input.current), input.current ? String(input.current.status) : undefined,
      rawCaps.length > 0, typeof observedHostname === "string" ? observedHostname : undefined,
      typeof input.input.displayName === "string" ? input.input.displayName : undefined,
    );
    if (plan.skip_update) return input.current!;
    const capabilities = plan.updates_metadata ? rawCaps : [];
    const inputMetaObj = plan.updates_metadata && input.input.metadata &&
      typeof input.input.metadata === "object" && !Array.isArray(input.input.metadata)
      ? input.input.metadata as Record<string, unknown> : undefined;
    const existingMetaObj = input.current?.metadata_json && typeof input.current.metadata_json === "object" &&
      !Array.isArray(input.current.metadata_json) ? input.current.metadata_json as Record<string, unknown> : undefined;
    const parsedExistingHarnesses = parseHarnessInventory(existingMetaObj?.harnesses);
    const parsedInputHarnesses = inputMetaObj?.harnesses !== undefined ? parseHarnessInventory(inputMetaObj.harnesses) : undefined;
    const body = JSON.parse(mergeDaemonCommitMetadataJson(
      plan.updates_metadata, inputMetaObj ? JSON.stringify(inputMetaObj) : undefined,
      existingMetaObj ? JSON.stringify(existingMetaObj) : undefined,
      parsedInputHarnesses ? JSON.stringify(parsedInputHarnesses) : undefined,
      parsedExistingHarnesses ? JSON.stringify(parsedExistingHarnesses) : undefined,
      parsedInputHarnesses ? Date.parse(parsedInputHarnesses.capturedAt) : 0,
      parsedExistingHarnesses ? Date.parse(parsedExistingHarnesses.capturedAt) : 0,
    )) as Record<string, unknown>;
    const hostName = plan.host_name ?? null;
    const displayName = plan.display_name ?? null;
    if (plan.ensure_machine_name) {
      await ensureMachineName(tx, {
        ownerUserId: input.ownerUserId, machineId: input.machineId, hostName, hostId: input.hostId,
        parentMachineId: body.parentMachineId,
      });
    }
    if (input.current) {
      return (await queryOne(tx, "machine_control_daemon_update_v3", `UPDATE
        data.machine_daemons SET owner_email=$1,hostname=COALESCE($2,hostname),
        display_name=COALESCE($3,display_name),status=$4,
        capabilities_json=COALESCE($5::jsonb,capabilities_json),
        metadata_json=CASE WHEN $6::jsonb<>'{}'::jsonb THEN $6::jsonb ELSE metadata_json END,
        connection_epoch=connection_epoch+$7,version=version+1,
        updated_at=CASE WHEN status='offline' AND $4='offline' THEN updated_at ELSE $8 END
        WHERE daemon_id=$9 RETURNING *`, [input.ownerEmail, hostName, displayName, plan.status,
        plan.replace_capabilities ? JSON.stringify(capabilities) : null,
        JSON.stringify(hostnameMetadata(body)), plan.increment_epoch, input.at, input.daemonId]))!;
    }
    return (await queryOne(tx, "machine_control_daemon_create_v2", `INSERT INTO
      data.machine_daemons (daemon_id,owner_user_id,owner_email,machine_id,hostname,
      display_name,status,capabilities_json,metadata_json,connection_epoch,version,created_at,updated_at)
      VALUES ($1,$2,$3,$4,NULLIF($5,''),$6,$7,$8::jsonb,$9::jsonb,$10,1,$11,$11) RETURNING *`,
      [input.daemonId, input.ownerUserId, input.ownerEmail, input.machineId, hostName, displayName,
        plan.status, JSON.stringify(capabilities), JSON.stringify(hostnameMetadata(body)), plan.increment_epoch, input.at]))!;
  }

  private async issue(tx: DatabaseTransaction, input: Record<string, unknown>, ownerUserId: string,
    machineId: string, hostId: string, payload: Record<string, unknown>, at: string): Promise<{ coalescedInto?: string }> {
    const controlId = text(input.controlId, "controlId", 200);
    const commandType = text(input.commandType, "commandType", 32);
    if (!isValidMachineCommandType(commandType) || payload.requestId !== controlId) {
      throw invalidCommand("Machine command payload does not match its control id");
    }
    if (commandType === "quota_probe") {
      let probe: ReturnType<typeof parseRoutingQuotaProbeRequest>;
      const readAfter = typeof payload.readAfter === "string" ? Date.parse(payload.readAfter) : NaN;
      try {
        probe = parseRoutingQuotaProbeRequest(payload.probe);
        if (payload.type !== "machine_quota_probe" || probe.requestId !== controlId ||
            Object.keys(payload).some((key) => !["type", "requestId", "probe", "readAfter"].includes(key)) ||
            (payload.readAfter !== undefined && (probe.fresh !== true || !Number.isFinite(readAfter)))) {
          throw new Error("Invalid quota probe envelope");
        }
        if (!await queryOne(tx, probe.fresh ? "machine_quota_probe_epoch_lock_v1" : "machine_quota_probe_epoch_v3",
          `SELECT 1 FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2
            AND status='online' AND connection_epoch=$3
            AND capabilities_json ? 'machine_quota_probe_v2' ${probe.fresh ? "FOR UPDATE" : "FOR SHARE"}`,
          [ownerUserId, machineId, probe.connectionEpoch])) throw new Error("Quota probe daemon unavailable");
      } catch {
        throw new MachineControlError("invalid_quota_probe", 409, "Quota probe requires the exact capable online daemon");
      }
      if (probe.fresh && probe.targets.length === 1 && Number.isFinite(readAfter)) {
        const joined = await queryOne(tx, "machine_quota_probe_join_v1", `SELECT command_id
          FROM data.machine_daemon_commands WHERE owner_user_id=$1 AND machine_id=$2 AND hostname=$3
            AND command_type='quota_probe' AND status IN ('pending','leased') AND expires_at>$4::timestamptz
            AND created_at>$5::timestamptz AND payload_json->'probe'->>'fresh'='true'
            AND payload_json->'probe'->>'connectionEpoch'=$6
            AND payload_json->'probe'->'targets' @> jsonb_build_array(jsonb_build_object('targetId',$7::text))
          ORDER BY created_at DESC LIMIT 1`,
          [ownerUserId, machineId, hostId, at, new Date(readAfter).toISOString(), String(probe.connectionEpoch), probe.targets[0]!.targetId]);
        if (joined) return { coalescedInto: String(joined.command_id) };
      }
    }
    if (commandType === "harness_action") {
      try {
        const action = parseHarnessActionRequest(payload);
        if (payload.type !== "machine_harness_action" || action.requestId !== controlId ||
            Object.keys(payload).some((key) => !["type", "requestId", "presetId", "action", "code"].includes(key)) ||
            !harnessActionAvailable(agentPresetById(action.presetId)?.management, action.action)) {
          throw new Error("Invalid harness action envelope");
        }
      } catch {
        throw new MachineControlError("invalid_harness_action", 400, "Harness action names an unknown preset or action");
      }
      const checks = requiredHarnessCapabilities(
        String(payload.presetId ?? ""), String(payload.action ?? ""),
        HARNESS_LOGIN_ACTIONS.includes(payload.action as never),
        HARNESS_QUOTA_ACCESS_ACTIONS.includes(payload.action as never),
      );
      for (const check of checks) {
        await requireOnlineDaemonCapability(tx, ownerUserId, machineId, check.query_name, check.capability, "harness_action_unavailable", check.message);
      }
    }
    const parsedCommand = ISSUED_PARSED_COMMANDS[commandType];
    if (parsedCommand) {
      let parsed: { requestId: string; presetId?: string };
      try {
        parsed = parsedCommand.parse(payload);
        if (payload.type !== parsedCommand.envelopeType || parsed.requestId !== controlId ||
            Object.keys(payload).some((key) => !parsedCommand.allowedKeys.includes(key))) {
          throw new Error("Invalid command envelope");
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message.trim() : "";
        const message = reason && reason !== parsedCommand.invalidMessage ? `${parsedCommand.invalidMessage}: ${reason}` : parsedCommand.invalidMessage;
        throw new MachineControlError(parsedCommand.invalidCode, 400, message);
      }
      await requireOnlineDaemonCapability(tx, ownerUserId, machineId, parsedCommand.queryName,
        parsedCommand.capability, parsedCommand.unavailableCode, parsedCommand.unavailableMessage);
      if (commandType === "text_task" && parsed.presetId) {
        const harnessCap = textTaskHarnessCapability(parsed.presetId);
        if (harnessCap !== parsedCommand.capability) {
          await requireOnlineDaemonCapability(tx, ownerUserId, machineId, "machine_text_task_extended_daemon_v1",
            harnessCap, parsedCommand.unavailableCode,
            "Update this machine's xMatrix daemon before running text tasks on this harness");
        }
      }
    }
    if (commandType === "sleep" || commandType === "recover_reply") {
      throwGate(validateIssueSleepOrRecoverPayload(commandType, JSON.stringify(payload)));
      if (commandType === "sleep") {
        await requireOnlineDaemonCapability(tx, ownerUserId, machineId, "machine_sleep_daemon_v1",
          MACHINE_SLEEP_CAPABILITY, "sleep_unavailable",
          "The Machine is offline or its xMatrix daemon does not sleep Runs on the Hub's word yet");
      }
    }
    if (commandType === "spawn") {
      text(payload.spaceId, "payload.spaceId", 300);
      text(payload.channelId, "payload.channelId", 180);
      await requireChannelCapability(tx, {
        capability: "machine_new_work", channelId: String(payload.channelId), spaceId: String(payload.spaceId),
        principal: { kind: "user", id: ownerUserId }, error: channelCapabilityError,
      });
    }
    await queryRequired(tx, "machine_control_issue_v1", `INSERT INTO data.machine_daemon_commands
      (command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,attempts,
       lease_until,result_json,version,created_at,updated_at,lease_owner,lease_generation,
       available_at,expires_at,completed_at)
      VALUES ($1,$2,$3,$4,$5,$6::jsonb,'pending',0,NULL,NULL,1,$7,$7,NULL,0,$7,$8,NULL)
      ON CONFLICT (command_id) DO NOTHING RETURNING command_id`,
      [controlId, ownerUserId, machineId, hostId, commandType, JSON.stringify(payload), at,
        new Date(Date.parse(at) + (COMMAND_TTL_BY_TYPE[commandType] ?? COMMAND_TTL_MS)).toISOString()],
      () => new MachineControlError("machine_command_exists", 409, "Machine command already exists"));
    if (commandType === "spawn" || (commandType === "stop" && typeof payload.channelId === "string" && payload.channelId.trim())) {
      const runId = text(payload.runId, "payload.runId", 300);
      const channelId = text(payload.channelId, "payload.channelId", 180);
      const executionKey = commandType === "spawn"
        ? text(payload.executionKey, "payload.executionKey", 200)
        : typeof payload.executionKey === "string" && payload.executionKey.trim()
          ? text(payload.executionKey, "payload.executionKey", 200) : controlId;
      await queryRequired(tx, "machine_control_run_route_v2", `INSERT INTO data.machine_run_routes
        (run_id,owner_user_id,machine_id,hostname,channel_id,execution_key,created_at,updated_at,terminal_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$7,NULL) ON CONFLICT (run_id) DO UPDATE SET
        updated_at=EXCLUDED.updated_at WHERE data.machine_run_routes.owner_user_id=EXCLUDED.owner_user_id
        AND data.machine_run_routes.machine_id=EXCLUDED.machine_id
        AND data.machine_run_routes.channel_id=EXCLUDED.channel_id
        AND ($8::boolean=FALSE OR data.machine_run_routes.execution_key=EXCLUDED.execution_key)
        RETURNING run_id`, [runId, ownerUserId, machineId, hostId, channelId, executionKey, at, commandType === "spawn"],
        () => new MachineControlError("run_route_conflict", 409, "Run route is already bound to another Machine target"));
    }
    return {};
  }

  private async issueBatch(tx: DatabaseTransaction, input: Record<string, unknown>, ownerUserId: string,
    machineId: string, hostId: string, at: string,
    inlineLease?: { connectionEpoch: number; leaseMs: number }): Promise<{
      commands: Record<string, unknown>[]; claimedCommands: Record<string, unknown>[];
    }> {
    if (!Array.isArray(input.commands) || input.commands.length < 1 || input.commands.length > 100) {
      throw invalidCommand("Machine command batch must contain one to 100 commands");
    }
    const commands = input.commands.map((value, index) => {
      const cmd = record(value, `commands[${index}]`);
      const controlId = text(cmd.controlId, `commands[${index}].controlId`, 200);
      const commandType = text(cmd.commandType, `commands[${index}].commandType`, 32);
      const payload = record(cmd.payload, `commands[${index}].payload`);
      if (commandType !== "spawn" || payload.requestId !== controlId) {
        throw invalidCommand("Batch publication accepts exact spawn commands only");
      }
      const expiresAt = cmd.expiresAt === undefined ? undefined
        : typeof cmd.expiresAt === "string" && Number.isFinite(Date.parse(cmd.expiresAt))
          ? new Date(cmd.expiresAt).toISOString() : (() => { throw invalidCommand(`commands[${index}].expiresAt is invalid`); })();
      return {
        controlId, commandType, payload, expiresAt,
        spaceId: text(payload.spaceId, "payload.spaceId", 300), runId: text(payload.runId, "payload.runId", 300),
        channelId: text(payload.channelId, "payload.channelId", 180), executionKey: text(payload.executionKey, "payload.executionKey", 200),
      };
    });
    throwGate(validateMachineIssueBatchUniqueness(commands.map((c) => c.controlId), commands.map((c) => c.runId), 100));
    const encoded = commands.map((c) => ({
      command_id: c.controlId, command_type: c.commandType, payload: c.payload, run_id: c.runId,
      channel_id: c.channelId, execution_key: c.executionKey, expires_at: c.expiresAt ?? null,
    }));
    const authorized = await queryRows(tx, "machine_control_issue_batch_channels_v3",
      `SELECT c.channel_id FROM data.channels c
        JOIN jsonb_to_recordset($1::jsonb) AS requested(channel_id text,space_id text)
          ON requested.channel_id=c.channel_id AND requested.space_id=c.space_id
        WHERE ${channelCapabilityPredicate({ capability: "machine_new_work", channelAlias: "c", principalKindSql: "'user'", principalIdSql: "$2" })}
        ORDER BY c.channel_id FOR SHARE OF c`,
      [JSON.stringify(commands.map(({ channelId, spaceId }) => ({ channel_id: channelId, space_id: spaceId }))), ownerUserId],
      commands.length);
    if (new Set(authorized.map((row) => String(row.channel_id))).size !== new Set(commands.map((c) => c.channelId)).size) {
      throw new MachineControlError("channel_not_found", 404, "Channel not found");
    }
    const expiresAt = new Date(Date.parse(at) + COMMAND_TTL_MS).toISOString();
    const canInlineLease = Boolean(inlineLease && commands.length <= 5 &&
      commands.every((c) => !c.expiresAt || Date.parse(c.expiresAt) > Date.parse(at)));
    const leaseOwner = canInlineLease ? `machine-daemon:${ownerUserId}:${machineId}:epoch:${inlineLease!.connectionEpoch}` : "";
    const inserted = await queryRows(tx,
      canInlineLease ? "machine_control_issue_batch_leased_v1" : "machine_control_issue_batch_v2",
      `INSERT INTO data.machine_daemon_commands
          (command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,attempts,
           lease_until,result_json,version,created_at,updated_at,lease_owner,lease_generation,
           available_at,expires_at,completed_at)
        SELECT x.command_id,$2,$3,$4,x.command_type,x.payload,${canInlineLease
          ? "'leased',1,clock_timestamp()+($8::integer*interval '1 millisecond'),NULL,2,$5,clock_timestamp(),$7,1,$5"
          : "'pending',0,NULL,NULL,1,$5,$5,NULL,0,$5"},
          LEAST(COALESCE(x.expires_at,$6::timestamptz),$6::timestamptz),NULL
        FROM jsonb_to_recordset($1::jsonb)
          AS x(command_id text,command_type text,payload jsonb,run_id text,channel_id text,execution_key text,expires_at timestamptz)
        ON CONFLICT (command_id) DO NOTHING
        RETURNING ${canInlineLease
          ? "command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,result_json,created_at,version,lease_generation,lease_until"
          : "command_id"}`,
      canInlineLease
        ? [JSON.stringify(encoded), ownerUserId, machineId, hostId, at, expiresAt, leaseOwner, inlineLease!.leaseMs]
        : [JSON.stringify(encoded), ownerUserId, machineId, hostId, at, expiresAt],
      commands.length);
    const insertedIds = new Set(inserted.map((row) => String(row.command_id)));
    const sortedInserted = canInlineLease
      ? [...inserted].sort((a, b) => (String(a.command_id) < String(b.command_id) ? -1 : String(a.command_id) > String(b.command_id) ? 1 : 0))
      : [];
    const rows = canInlineLease && inserted.length === commands.length
      ? sortedInserted
      : await queryRows(tx, "machine_control_issue_batch_read_v1", `SELECT
          command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,result_json,created_at
        FROM data.machine_daemon_commands WHERE command_id=ANY($1::text[]) ORDER BY command_id`,
        [commands.map((c) => c.controlId)], commands.length);
    if (rows.length !== commands.length) {
      throw new MachineControlError("machine_command_batch_incomplete", 500, "Machine command batch did not persist completely");
    }
    if (!canInlineLease || inserted.length !== commands.length) {
      const expected = new Map(commands.map((c) => [c.controlId, c]));
      for (const row of rows) {
        const c = expected.get(String(row.command_id));
        if (!c || row.owner_user_id !== ownerUserId || row.machine_id !== machineId ||
            row.command_type !== c.commandType || stable(row.payload_json) !== stable(c.payload)) {
          throw new MachineControlError("idempotency_mismatch", 409, "Existing Machine command differs from batch publication");
        }
      }
    }
    const routeRows = await queryRows(tx, "machine_control_run_routes_batch_v2", `INSERT INTO
        data.machine_run_routes
        (run_id,owner_user_id,machine_id,hostname,channel_id,execution_key,created_at,updated_at,terminal_at)
      SELECT x.run_id,$2,$3,$4,x.channel_id,x.execution_key,$5,$5,NULL
      FROM jsonb_to_recordset($1::jsonb)
        AS x(command_id text,command_type text,payload jsonb,run_id text,channel_id text,execution_key text)
      ON CONFLICT (run_id) DO UPDATE SET updated_at=EXCLUDED.updated_at
      WHERE data.machine_run_routes.owner_user_id=EXCLUDED.owner_user_id
        AND data.machine_run_routes.machine_id=EXCLUDED.machine_id
        AND data.machine_run_routes.channel_id=EXCLUDED.channel_id
        AND data.machine_run_routes.execution_key=EXCLUDED.execution_key
      RETURNING run_id`, [JSON.stringify(encoded), ownerUserId, machineId, hostId, at], commands.length);
    if (routeRows.length !== commands.length) {
      throw new MachineControlError("run_route_conflict", 409, "A Run route is already bound to another Machine target");
    }
    return {
      commands: rows.map((row) => compact({
        controlId: String(row.command_id), status: String(row.status),
        result: row.result_json && typeof row.result_json === "object" ? row.result_json as Record<string, unknown> : undefined,
        createdAt: storedIso(row.created_at), reused: !insertedIds.has(String(row.command_id)),
      })),
      claimedCommands: sortedInserted.map((row) => claimedCommandView(
        row.command_id, row.command_type, row.payload_json, leaseOwner,
        row.lease_generation, row.version, row.lease_until, inlineLease!.connectionEpoch,
      )),
    };
  }

  private async failUnansweredCommands(tx: DatabaseTransaction, current: QueryResultRow, connectionEpoch: number): Promise<string[]> {
    const spawnDetail = machineNotAnsweringDetail(MAX_UNANSWERED_SPAWN_DELIVERIES);
    const silent = await queryRows(tx, "machine_control_unanswered_fail_v2", `WITH silent AS (
        SELECT command_id FROM data.machine_daemon_commands
        WHERE owner_user_id=$1 AND machine_id=$2
          AND attempts>=CASE WHEN command_type='spawn' THEN $6::integer ELSE $4::integer END
          AND (status='pending' OR (status='leased' AND lease_until<=clock_timestamp()))
        ORDER BY created_at,command_id LIMIT ${UNANSWERED_FAIL_LIMIT} FOR UPDATE SKIP LOCKED)
      UPDATE data.machine_daemon_commands command SET
        status='failed',result_json=jsonb_build_object('ok',false,'unanswered',true,'error',
          CASE WHEN command.command_type='spawn' THEN $5::text ELSE $3::text END),lease_owner=NULL,lease_until=NULL,
        completed_at=clock_timestamp(),version=command.version+1,updated_at=clock_timestamp()
      FROM silent WHERE command.command_id=silent.command_id
      RETURNING command.command_id,command.command_type,command.payload_json`,
      [current.owner_user_id, current.machine_id, UNANSWERED_FAILURE, MAX_UNANSWERED_DELIVERIES, spawnDetail, MAX_UNANSWERED_SPAWN_DELIVERIES],
      UNANSWERED_FAIL_LIMIT);
    const built = buildUnansweredSpawnReportsJson(
      JSON.stringify(silent), String(current.owner_user_id), String(current.owner_email),
      String(current.machine_id), typeof current.hostname === "string" ? current.hostname : "",
      connectionEpoch, spawnDetail,
    );
    const reports = JSON.parse(built.reports_json) as Parameters<typeof recordMachineRunTerminalReport>[1][];
    for (const report of reports) await recordMachineRunTerminalReport(tx, report);
    return built.channel_ids;
  }

  private async claim(tx: DatabaseTransaction, input: Record<string, unknown>, current: QueryResultRow, connectionEpoch: number, at: string) {
    const types = Array.isArray(input.commandTypes) ? input.commandTypes.map((value) => text(value, "commandTypes[]", 32)) : [];
    if (types.some((value) => !isValidMachineCommandType(value))) {
      throw invalidCommand("Machine claim includes an unknown command type");
    }
    const leaseMs = Math.min(integer(input.leaseMs ?? 30_000, "leaseMs", 1), 60_000);
    const leaseOwner = `machine-daemon:${String(current.owner_user_id)}:${String(current.machine_id)}:epoch:${connectionEpoch}`;
    const unansweredRunChannelIds = await this.failUnansweredCommands(tx, current, connectionEpoch);
    const caps = Array.isArray(current.capabilities_json) ? current.capabilities_json : [];
    const hasCap = (cap: string) => caps.includes(cap);
    const rows = await queryRows(tx, "machine_control_claim_candidates_v17", `SELECT
      command.command_id,command.command_type,
      CASE WHEN command.command_type='spawn' AND launch.launch_id IS NOT NULL
        THEN command.payload_json || jsonb_build_object(
          'spaceId',launch.space_id,'channelId',launch.channel_id,
          'runId',launch.run_id,'instanceId',launch.instance_id,
          'requestId',command.command_id,'launchId',launch.launch_id,
          'executionKey',launch.execution_key)
        ELSE command.payload_json END AS payload_json,
      command.version,command.lease_generation
      FROM data.machine_daemon_commands command
      LEFT JOIN data.agent_launches launch ON launch.control_id=command.command_id
      WHERE command.owner_user_id=$1 AND command.machine_id=$2
        AND (command.status='pending' OR
          (command.status='leased' AND command.lease_until+($14::integer*interval '1 millisecond')<=clock_timestamp()))
        AND COALESCE(command.available_at,command.created_at)<=clock_timestamp()
        AND (command.expires_at IS NULL OR command.expires_at>clock_timestamp())
        AND (cardinality($3::text[])=0 OR command.command_type=ANY($3::text[]))
        AND (command.command_type<>'quota_probe' OR
          ($4::boolean AND command.payload_json->'probe'->>'connectionEpoch'=$5::text))
        AND (command.command_type<>'harness_action' OR ($6::boolean AND
          (command.payload_json->>'presetId'<>'cursor' OR command.payload_json->>'action'<>'update' OR $7::boolean) AND
          (command.payload_json->>'action'<>'uninstall' OR $8::boolean) AND
          (command.payload_json->>'action'<>'release' OR $9::boolean) AND
          (command.payload_json->>'action' NOT LIKE 'login%' OR $10::boolean) AND
          (command.payload_json->>'action'<>'login_start_account' OR $21::boolean) AND
          (command.payload_json->>'action'<>'check' OR $15::boolean) AND
          (command.payload_json->>'action' NOT LIKE 'quota_access%' OR $16::boolean) AND
          (command.payload_json->>'action'<>'logout' OR $19::boolean) AND
          (command.payload_json->>'action'<>'quota_reset' OR $20::boolean)))
        AND (command.command_type<>'worktree_action' OR $11::boolean)
        AND (command.command_type<>'text_task' OR ($12::boolean AND
          (command.payload_json->>'presetId'=ANY($22::text[]) OR $23::boolean)))
        AND (command.command_type<>'sleep' OR $13::boolean)
        AND (command.command_type<>'log_excerpt' OR $17::boolean)
        AND (command.command_type<>'codex_voice' OR $18::boolean)
      ORDER BY command.created_at,command.command_id LIMIT 5
      FOR UPDATE OF command SKIP LOCKED`, [
        current.owner_user_id, current.machine_id, types, hasCap("machine_quota_probe_v2"), String(connectionEpoch),
        hasCap(MACHINE_HARNESS_ACTION_CAPABILITY), hasCap(MACHINE_HARNESS_CURSOR_LAUNCHER_CAPABILITY),
        hasCap(MACHINE_HARNESS_UNINSTALL_CAPABILITY), hasCap(MACHINE_HARNESS_RELEASE_CAPABILITY),
        hasCap(MACHINE_HARNESS_LOGIN_CAPABILITY), hasCap(MACHINE_WORKTREE_ACTION_CAPABILITY),
        hasCap(MACHINE_TEXT_TASK_CAPABILITY), hasCap(MACHINE_SLEEP_CAPABILITY), LEASE_RENEW_SKEW_MS,
        hasCap(MACHINE_HARNESS_CHECK_CAPABILITY), hasCap(MACHINE_HARNESS_QUOTA_ACCESS_CAPABILITY),
        hasCap(MACHINE_LOG_EXCERPT_CAPABILITY), hasCap(MACHINE_CODEX_VOICE_CAPABILITY),
        hasCap(MACHINE_HARNESS_LOGOUT_CAPABILITY), hasCap(MACHINE_HARNESS_QUOTA_RESET_CAPABILITY),
        hasCap(MACHINE_HARNESS_LOGIN_ACCOUNT_CAPABILITY), [...TEXT_TASK_V1_HARNESSES],
        hasCap(MACHINE_TEXT_TASK_EXTENDED_CAPABILITY),
      ], 5);
    const commands = [];
    for (const row of rows) {
      const lease = await queryRequired(tx, "machine_control_claim_v3", `UPDATE
        data.machine_daemon_commands SET status='leased',attempts=attempts+1,lease_owner=$1,
        lease_generation=COALESCE(lease_generation,0)+1,
        lease_until=clock_timestamp()+($2::integer*interval '1 millisecond'),
        expires_at=CASE WHEN command_type='quota_probe'
          THEN clock_timestamp()+($5::integer*interval '1 millisecond') ELSE expires_at END,
        version=version+1,updated_at=clock_timestamp()
        WHERE command_id=$3 AND version=$4 AND (expires_at IS NULL OR expires_at>clock_timestamp())
        RETURNING version,lease_generation,lease_until`,
        [leaseOwner, leaseMs, row.command_id, row.version, QUOTA_PROBE_WINDOW_MS],
        () => new MachineStaleLeaseError("Machine claim lost its compare-and-swap race", "claim.race", String(row.command_type)));
      commands.push(claimedCommandView(row.command_id, row.command_type, row.payload_json,
        leaseOwner, lease.lease_generation, lease.version, lease.lease_until, connectionEpoch));
    }
    return compact({
      daemon: daemon(current), connectionEpoch,
      audit: { commandId: input.commandId, action: "claim", at, persisted: false }, commands,
      unansweredRunChannelIds: unansweredRunChannelIds.length ? unansweredRunChannelIds : undefined,
    });
  }

  private async lockDaemon(tx: DatabaseTransaction, isDaemonRecord: boolean, daemonId: string, ownerUserId: string) {
    const lean = !isDaemonRecord;
    const row = await queryOne(tx, lean ? "machine_control_daemon_lock_lean_v3" : "machine_control_daemon_lock_v2",
      daemonLockSql(lean), [daemonId, ownerUserId]);
    if (row?.account_deleted === true) throw new MachineControlError("machine_retired", 410, "The owner's account was deleted");
    if (!row || row.daemon_id == null) return undefined;
    const current = { ...row };
    delete current.account_deleted;
    return current;
  }

  private async openCompletion(tx: DatabaseTransaction, ownerUserId: string, commandId: string,
    requestDigest: string, controlId: string, machineId: string): Promise<{
    replay: Record<string, unknown> | null; command: QueryResultRow | null;
  }> {
    const row = await queryOne(tx, "machine_control_complete_open_v1", `WITH replay AS (
      SELECT request_digest, result_json FROM control.scoped_control_command_replays
      WHERE scope_kind=$1 AND scope_id=$2 AND command_id=$3 AND command_kind=$4 AND expires_at>clock_timestamp() LIMIT 1
    ), locked AS MATERIALIZED (
      SELECT * FROM data.machine_daemon_commands WHERE command_id=$5 AND owner_user_id=$6 AND machine_id=$7 FOR UPDATE
    )
    SELECT replay.request_digest AS replay_request_digest, replay.result_json AS replay_result_json,
      locked.*, ${LEASE_CLOCK_SELECT_SQL}
    FROM (SELECT 1) AS anchor LEFT JOIN replay ON true LEFT JOIN locked ON true`,
      ["user", ownerUserId, commandId, "machine-daemon-control", controlId, ownerUserId, machineId]);
    if (!row) return { replay: null, command: null };
    const stored = row.replay_result_json;
    const matchedReplay = typeof row.replay_request_digest === "string" && row.replay_request_digest === requestDigest &&
      stored && typeof stored === "object" ? { ...stored as Record<string, unknown>, reused: true } : null;
    if (row.command_id == null && row.command_type == null) return { replay: matchedReplay, command: null };
    const command = { ...row };
    delete command.replay_request_digest;
    delete command.replay_result_json;
    return { replay: matchedReplay, command };
  }

  private async lockCommand(tx: DatabaseTransaction, controlId: string, ownerUserId: string, machineId: string) {
    return queryRequired(tx, "machine_control_lease_lock_v4", `WITH locked AS MATERIALIZED (
      SELECT * FROM data.machine_daemon_commands WHERE command_id=$1 AND owner_user_id=$2 AND machine_id=$3 FOR UPDATE
    )
    SELECT locked.*, ${LEASE_CLOCK_SELECT_SQL} FROM locked`,
      [controlId, ownerUserId, machineId],
      () => new MachineControlError("machine_command_not_found", 404, "Machine command not found"));
  }

  private async exactLeased(tx: DatabaseTransaction, input: Record<string, unknown>, ownerUserId: string,
    machineId: string, connectionEpoch: number, action: "renew" | "complete" | "retry",
    fence: "live" | "generation" = "live", lockedCommand?: QueryResultRow) {
    const controlId = text(input.controlId, "controlId", 200);
    const lease = record(input.relayLease, "relayLease");
    const leaseOwner = text(lease.leaseOwner, "relayLease.leaseOwner", 700);
    if (fence === "live" && lease.daemonEpoch !== connectionEpoch) {
      throw new MachineStaleLeaseError("Machine lease belongs to another Daemon epoch", `${action}.epoch`);
    }
    const command = lockedCommand ?? await this.lockCommand(tx, controlId, ownerUserId, machineId);
    const res = evaluateMachineLeaseFence(
      action, fence, connectionEpoch, lease.daemonEpoch === connectionEpoch, leaseOwner,
      command.status === "leased" && command.lease_owner === leaseOwner ? integer(lease.leaseGeneration, "leaseGeneration", 1) : 0,
      command.status === "leased" && command.lease_owner === leaseOwner && Number(command.lease_generation) === Number(lease.leaseGeneration)
        ? integer(lease.entityVersion, "entityVersion", 2) : 0,
      String(command.status), command.lease_owner == null ? undefined : String(command.lease_owner),
      Number(command.lease_generation), Number(command.version), command.lease_live === true,
      String(command.command_type), toMillis(command.lease_until), toMillis(command.updated_at),
      toMillis(command.created_at), toMillis(command.lease_observed_at), LEASE_RENEW_SKEW_MS,
    );
    if (!res.ok) {
      throw new MachineStaleLeaseError(
        res.message!, res.reason!, res.command_type,
        res.has_timing ? {
          leaseWindowMs: res.lease_window_ms, leaseExpiredForMs: res.lease_expired_for_ms, commandAgeMs: res.command_age_ms,
        } : undefined,
      );
    }
    return { command, controlId, leaseOwner };
  }

  private async renew(tx: DatabaseTransaction, input: Record<string, unknown>, current: QueryResultRow, connectionEpoch: number, at: string) {
    const exact = await this.exactLeased(tx, input, String(current.owner_user_id), String(current.machine_id), connectionEpoch, "renew");
    if (input.expected !== undefined) {
      throwGate(validateRenewExpectedJson(JSON.stringify(record(input.expected, "expected")), JSON.stringify(record(exact.command.payload_json, "issuedPayload"))));
    }
    const leaseMs = Math.min(integer(input.leaseMs ?? 60_000, "leaseMs", 1), 60_000);
    const renewed = await queryRequired(tx, "machine_control_renew_v2", `UPDATE data.machine_daemon_commands
      SET lease_until=clock_timestamp()+($1::integer*interval '1 millisecond'), updated_at=clock_timestamp()
      WHERE command_id=$2 AND version=$3 AND lease_owner=$4 RETURNING version,lease_until`,
      [leaseMs, exact.controlId, exact.command.version, exact.leaseOwner],
      () => new MachineStaleLeaseError("Machine command renewal lost its compare-and-swap race", "renew.race", String(exact.command.command_type)));
    return {
      daemon: daemon(current), connectionEpoch,
      audit: { commandId: input.commandId, action: "renew", at, persisted: false },
      leaseUntil: storedIso(renewed.lease_until), controlId: exact.controlId,
    };
  }

  private async complete(tx: DatabaseTransaction, input: Record<string, unknown>, ownerUserId: string,
    machineId: string, hostId: string, connectionEpoch: number, payload: Record<string, unknown>, at: string,
    lockedCommand: QueryResultRow | null) {
    const controlId = text(input.controlId, "controlId", 200);
    const prior = lockedCommand;
    if (!prior) throw new MachineControlError("machine_command_not_found", 404, "Machine command not found");
    if (prior.command_type === "quota_probe" &&
        parseRoutingQuotaProbeRequest((prior.payload_json as Record<string, unknown>).probe).connectionEpoch !== connectionEpoch) {
      throw new MachineResultMismatchError("Quota probe connection changed", "complete.quota_probe.connection", "quota_probe");
    }
    if (prior.status === "completed" || prior.status === "failed") {
      exactResult(String(prior.command_type), prior.payload_json as Record<string, unknown>, text(input.eventType, "eventType", 80), payload, controlId, "replay");
      const expectedStatus = input.success === false ? "failed" : "completed";
      if (prior.status !== expectedStatus || stable(prior.result_json) !== stable(payload)) {
        throw new MachineControlError("idempotency_mismatch", 409, "Machine completion replay differs from the durable result");
      }
      return { reused: true, quotaCleared: 0, ...completionFacts(String(prior.command_type), prior.payload_json as Record<string, unknown>, payload) };
    }
    const exact = await this.exactLeased(tx, input, ownerUserId, machineId, connectionEpoch, "complete",
      prior.command_type === "quota_probe" ? "live" : "generation", prior);
    exactResult(String(exact.command.command_type), exact.command.payload_json as Record<string, unknown>,
      text(input.eventType, "eventType", 80), payload, exact.controlId, "complete");
    const status = input.success === false ? "failed" : "completed";
    await queryRequired(tx, "machine_control_complete_v1", `UPDATE data.machine_daemon_commands
      SET status=$1,result_json=$2::jsonb,lease_owner=NULL,lease_until=NULL,version=version+1,updated_at=$3,completed_at=$3
      WHERE command_id=$4 AND version=$5 RETURNING command_id`,
      [status, JSON.stringify(payload), at, exact.controlId, exact.command.version],
      () => new MachineStaleLeaseError("Machine completion lost its compare-and-swap race", "complete.race", String(exact.command.command_type)));
    const issued = exact.command.payload_json as Record<string, unknown>;
    if (exact.command.command_type === "quota_probe" && status === "completed") {
      await recordRegistrationQuotaProbeResult(tx, {
        ownerUserId, machineId, hostId, issued: parseRoutingQuotaProbeRequest(issued.probe), result: payload.probe, now: Date.now(),
      });
    }
    const harnessInventory = exact.command.command_type === "harness_action" && status === "completed"
      ? await recordHarnessActionInventory(tx, {
          ownerUserId, machineId, hostId, result: parseHarnessActionResult(payload.result, issuedHarnessAction(issued)), at,
        })
      : undefined;
    if (exact.command.command_type === "harness_action" && issued.code !== undefined) {
      await execQuery(tx, "machine_harness_login_code_drop_v1",
        "UPDATE data.machine_daemon_commands SET payload_json=payload_json-'code' WHERE command_id=$1", [exact.controlId]);
    }
    return compact({
      reused: false, quotaCleared: harnessInventory?.quotaCleared ?? 0,
      quotaProbeHarness: harnessInventory?.quotaProbeHarness, quotaProbeHarnesses: harnessInventory?.quotaProbeHarnesses,
      ...completionFacts(String(exact.command.command_type), issued, payload),
    });
  }

  private async retry(tx: DatabaseTransaction, input: Record<string, unknown>, ownerUserId: string, machineId: string, connectionEpoch: number) {
    const exact = await this.exactLeased(tx, input, ownerUserId, machineId, connectionEpoch, "retry");
    const backoffMs = Math.min(integer(input.backoffMs ?? 0, "backoffMs"), 300_000);
    await queryRequired(tx, "machine_control_retry_v2", `UPDATE data.machine_daemon_commands
      SET status='pending',lease_owner=NULL,lease_until=NULL,
        available_at=clock_timestamp()+($1::integer*interval '1 millisecond'),
        version=version+1,updated_at=clock_timestamp()
      WHERE command_id=$2 AND version=$3 RETURNING command_id`,
      [backoffMs, exact.controlId, exact.command.version],
      () => new MachineStaleLeaseError("Machine retry lost its compare-and-swap race", "retry.race", String(exact.command.command_type)));
  }

  private singleRead<T>(requestId: string, operation: string, body: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    return runControlCommand(this.database, { context: { requestId: text(requestId, "requestId", 200), operation }, singleRead: true }, body);
  }

  async list(input: { requestId: string; ownerUserId: string; cursor?: string; limit?: number }) {
    const ownerUserId = text(input.ownerUserId, "ownerUserId", 200);
    const cursor = typeof input.cursor === "string" ? input.cursor : "";
    const limit = Math.min(integer(input.limit ?? 100, "limit", 1), 200);
    return this.singleRead(input.requestId, "machine-control.list", async (tx) => {
      const rows = await queryRows(tx, "machine_control_list_v9", `SELECT
        daemon.*,machine.name AS machine_name,machine.parent_machine_id,machine.auto_assign,
        (SELECT COUNT(*) FROM data.runs run WHERE run.owner_user_id=daemon.owner_user_id
          AND run.metadata_json->>'machineId'=daemon.machine_id AND run.status IN (${ACTIVE_RUN_STATUS_SQL})) AS active_runs,
        (SELECT MIN(CASE WHEN command.status='pending'
            THEN COALESCE(command.available_at,command.created_at) ELSE command.lease_until END)
          FROM data.machine_daemon_commands command
          WHERE daemon.status='online' AND command.owner_user_id=daemon.owner_user_id
            AND command.machine_id=daemon.machine_id AND command.command_type<>'quota_probe'
            AND (command.expires_at IS NULL OR command.expires_at>clock_timestamp())
            AND ((command.status='pending' AND COALESCE(command.available_at,command.created_at) BETWEEN
                clock_timestamp()-($5::integer*interval '1 millisecond') AND clock_timestamp()-($4::integer*interval '1 millisecond'))
              OR (command.status='leased' AND command.lease_until BETWEEN
                clock_timestamp()-($5::integer*interval '1 millisecond') AND clock_timestamp()-($4::integer*interval '1 millisecond')))) AS unanswered_since,
        CASE WHEN daemon.status='online' THEN ${codexVoiceFailedAtSql("daemon.owner_user_id", "daemon.machine_id")} END AS codex_voice_failed_at
        FROM data.machine_daemons daemon
        LEFT JOIN data.machines machine ON machine.owner_user_id=daemon.owner_user_id AND machine.machine_id=daemon.machine_id
        WHERE daemon.owner_user_id=$1 AND daemon.daemon_id>$2 AND machine.retired_at IS NULL
        ORDER BY daemon.daemon_id LIMIT $3`,
        [ownerUserId, cursor, limit + 1, UNANSWERED_AFTER_MS, UNANSWERED_WINDOW_MS], limit + 1);
      return {
        daemons: rows.slice(0, limit).map(daemon),
        cursor: rows.length > limit ? String(rows[limit - 1]?.daemon_id ?? "") : null,
      };
    });
  }

  async getDaemon(input: { requestId: string; ownerUserId: string; machineId: string; hostId: string }) {
    const ownerUserId = text(input.ownerUserId, "ownerUserId", 200);
    const machineId = text(input.machineId, "machineId", 160);
    return this.singleRead(input.requestId, "machine-control.get-daemon", async (tx) => {
      const rows = await queryRows(tx, "machine_control_get_daemon_v4", `SELECT daemon.*,machine.auto_assign
        FROM data.machine_daemons daemon
        LEFT JOIN data.machines machine ON machine.owner_user_id=daemon.owner_user_id AND machine.machine_id=daemon.machine_id
        WHERE daemon.owner_user_id=$1 AND daemon.machine_id=$2 LIMIT 2`, [ownerUserId, machineId], 2);
      if (rows.length > 1) throw new MachineControlError("machine_identity_conflict", 409, "Machine has conflicting daemon records");
      return { daemon: rows[0] ? daemon(rows[0]) : null };
    });
  }

  async hasInFlightTextTask(input: { requestId: string; ownerUserId: string; machineId: string; commandIdPrefix: string }): Promise<boolean> {
    const values = [text(input.ownerUserId, "ownerUserId", 200), text(input.machineId, "machineId", 160), text(input.commandIdPrefix, "commandIdPrefix", 160)];
    return (await this.singleRead(input.requestId, "machine-control.in-flight-text-task", (tx) =>
      queryOne(tx, "machine_control_in_flight_text_task_v1", `SELECT 1 FROM data.machine_daemon_commands
        WHERE owner_user_id=$1 AND machine_id=$2 AND status IN ('pending','leased')
          AND command_type='text_task' AND starts_with(command_id,$3)
          AND (expires_at IS NULL OR expires_at>clock_timestamp()) LIMIT 1`, values))) !== undefined;
  }

  async textTaskWatermark(input: {
    requestId: string; targets: ReadonlyArray<{ readonly ownerUserId: string; readonly machineId: string }>; commandIdPrefix: string;
  }): Promise<{ readonly hasInFlight: boolean; readonly latestCompleted: { readonly commandId: string; readonly completedAtMs: number } | null }> {
    const prefix = text(input.commandIdPrefix, "commandIdPrefix", 160);
    const prefixUpper = mbtUtf8PrefixUpperBound(prefix) ?? null;
    const normalized = normalizeTextTaskTargets(
      input.targets.map((t) => text(t.ownerUserId, "ownerUserId", 200)),
      input.targets.map((t) => text(t.machineId, "machineId", 160)),
      64,
    );
    if (normalized.owner_ids.length === 0) return { hasInFlight: false, latestCompleted: null };
    return this.singleRead(input.requestId, "machine-control.text-task-watermark", async (tx) => {
      const upperClause = prefixUpper === null ? "" : `\n                      AND c.command_id COLLATE "C" < $4`;
      const row = await queryOne(tx, prefixUpper === null
        ? "machine_control_text_task_watermark_v2_unbounded"
        : "machine_control_text_task_watermark_v2", `WITH targets(owner_user_id, machine_id) AS (
          SELECT * FROM unnest($1::text[], $2::text[])
        ),
        in_flight AS (
          SELECT EXISTS (
            SELECT 1 FROM targets t
            CROSS JOIN LATERAL (
              SELECT 1 FROM data.machine_daemon_commands c
              WHERE c.owner_user_id = t.owner_user_id AND c.machine_id = t.machine_id
                AND c.status IN ('pending', 'leased') AND c.command_type = 'text_task'
                AND c.command_id COLLATE "C" >= $3${upperClause}
                AND (c.expires_at IS NULL OR c.expires_at > clock_timestamp())
              LIMIT 1
            ) active
          ) AS has_in_flight
        ),
        latest AS (
          SELECT latest_per_target.command_id, latest_per_target.completed_at
          FROM targets t
          CROSS JOIN LATERAL (
            SELECT c.command_id, COALESCE(c.completed_at, c.created_at) AS completed_at
            FROM data.machine_daemon_commands c
            WHERE c.owner_user_id = t.owner_user_id AND c.machine_id = t.machine_id
              AND c.status = 'completed' AND c.command_type = 'text_task'
              AND c.command_id COLLATE "C" >= $3${upperClause}
            ORDER BY c.created_at DESC LIMIT 1
          ) latest_per_target
          ORDER BY latest_per_target.completed_at DESC LIMIT 1
        )
        SELECT in_flight.has_in_flight, latest.command_id AS latest_command_id, latest.completed_at AS latest_completed_at
        FROM in_flight LEFT JOIN latest ON true`,
        prefixUpper === null ? [normalized.owner_ids, normalized.machine_ids, prefix] : [normalized.owner_ids, normalized.machine_ids, prefix, prefixUpper]);
      const commandId = typeof row?.latest_command_id === "string" ? row.latest_command_id : null;
      const completedAtMs = toMillis(row?.latest_completed_at);
      return {
        hasInFlight: row?.has_in_flight === true,
        latestCompleted: commandId ? { commandId, completedAtMs: Number.isFinite(completedAtMs) ? completedAtMs : 0 } : null,
      };
    });
  }

  async status(input: { requestId: string; ownerUserId: string; controlId: string;
    commandType: string; expected: Record<string, unknown>; machineId?: string; hostId?: string }) {
    const ownerUserId = text(input.ownerUserId, "ownerUserId", 200);
    const controlId = text(input.controlId, "controlId", 200);
    const commandType = text(input.commandType, "commandType", 32);
    return this.singleRead(input.requestId, "machine-control.status", async (tx) => {
      const row = await queryOne(tx, "machine_control_status_v3", `SELECT
        command_type,payload_json,status,result_json,completed_at,machine_id,hostname FROM data.machine_daemon_commands
        WHERE command_id=$1 AND owner_user_id=$2 LIMIT 1`, [controlId, ownerUserId]);
      if (!row) return { controlId, status: "missing" };
      if (input.machineId !== undefined && row.machine_id !== text(input.machineId, "machineId", 160)) {
        throw new MachineControlError("forbidden", 403, "Machine command is bound to another route");
      }
      return commandStatus(row, controlId, commandType, input.expected);
    });
  }

  async statusMany(input: { requestId: string; ownerUserId: string; machineId: string;
    hostId: string; commands: readonly { controlId: string; expected: Record<string, unknown> }[] }) {
    const ownerUserId = text(input.ownerUserId, "ownerUserId", 200);
    const machineId = text(input.machineId, "machineId", 160);
    if (!Array.isArray(input.commands)) throw invalidCommand("Machine status batch must contain one to 100 commands");
    const commands = input.commands.map((item) => ({ controlId: text(item.controlId, "controlId", 200), expected: record(item.expected, "expected") }));
    throwGate(validateMachineStatusBatchIds(commands.map((item) => item.controlId), 100));
    return runControlCommand(this.database, {
      context: { requestId: text(input.requestId, "requestId", 200), operation: "machine-control.status-batch" },
    }, async (tx) => {
      const rows = await queryRows(tx, "machine_control_status_batch_v3", `SELECT
          command_id,command_type,payload_json,status,result_json,created_at,completed_at,
          status='pending' AND expires_at<=clock_timestamp() AS expired
          FROM data.machine_daemon_commands WHERE owner_user_id=$1 AND machine_id=$2
            AND command_id=ANY($3::text[]) ORDER BY command_id`,
        [ownerUserId, machineId, commands.map((item) => item.controlId)], commands.length);
      const daemonRow = await queryOne(tx, "machine_control_status_batch_daemon_v2",
        "SELECT * FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2 LIMIT 1", [ownerUserId, machineId]);
      const byId = new Map(rows.map((row) => [String(row.command_id), row]));
      return {
        daemon: daemonRow ? daemon(daemonRow) : null,
        commands: commands.map((item) => {
          const row = byId.get(item.controlId);
          if (!row) return { controlId: item.controlId, status: "missing" };
          return compact({
            ...commandStatus(row, item.controlId, "spawn", item.expected),
            expired: row.expired === true ? true : undefined, createdAt: storedIso(row.created_at),
          });
        }),
      };
    });
  }
}

export const MACHINE_RESOURCE_HISTORY_BATCH_MAX = 120;

export function machineResourceHistorySamples(current: MachineResourceObservation | undefined,
  batch: unknown, now: number): Array<MachineResourceObservation & { minute: string }> {
  const observations = (Array.isArray(batch) ? batch.slice(-MACHINE_RESOURCE_HISTORY_BATCH_MAX) : [])
    .map((value) => machineResourceObservation(value, now))
    .filter((value): value is MachineResourceObservation => value !== undefined);
  if (current) observations.push(current);
  const buckets = deduplicateResourceHistoryBuckets(observations.map((o) => Date.parse(o.observedAt)));
  return buckets.best_indices.map((idx, i) => ({
    ...observations[idx]!,
    minute: new Date(buckets.minute_ms[i]!).toISOString(),
  }));
}

export function machineResourceHistoryInsert(input: { ownerUserId: string; machineId: string; daemonId: string;
  connectionEpoch: number | undefined; samples: ReturnType<typeof machineResourceHistorySamples> }) {
  const { samples } = input;
  return {
    name: "machine_resource_history_samples_v2",
    text: `INSERT INTO
    data.machine_resource_samples (owner_user_id,machine_id,observed_at,cpu_usage_percent,
      load_average_1m,memory_total_bytes,memory_available_bytes,swap_total_bytes,swap_free_bytes,
      disk_total_bytes,disk_available_bytes)
    SELECT $1,$2,s.observed_at,s.cpu,s.load,s.memory_total,s.memory_available,s.swap_total,s.swap_free,
      s.disk_total,s.disk_available
    FROM unnest($4::timestamptz[],$5::real[],$6::real[],$7::bigint[],$8::bigint[],$9::bigint[],
      $10::bigint[],$11::bigint[],$12::bigint[]) AS s(observed_at,cpu,load,memory_total,memory_available,
      swap_total,swap_free,disk_total,disk_available)
    WHERE EXISTS (SELECT 1 FROM data.machine_daemons WHERE daemon_id=$3 AND status='online'
      AND connection_epoch=$13)
    ON CONFLICT (owner_user_id,machine_id,observed_at) DO UPDATE SET
      cpu_usage_percent=EXCLUDED.cpu_usage_percent, load_average_1m=EXCLUDED.load_average_1m,
      memory_total_bytes=EXCLUDED.memory_total_bytes,
      memory_available_bytes=EXCLUDED.memory_available_bytes,
      swap_total_bytes=EXCLUDED.swap_total_bytes, swap_free_bytes=EXCLUDED.swap_free_bytes,
      disk_total_bytes=EXCLUDED.disk_total_bytes, disk_available_bytes=EXCLUDED.disk_available_bytes`,
    values: [
      input.ownerUserId, input.machineId, input.daemonId, samples.map((s) => s.minute),
      samples.map((s) => s.cpuUsagePercent ?? null), samples.map((s) => s.loadAverage?.[0] ?? null),
      samples.map((s) => s.memoryTotalBytes ?? null), samples.map((s) => s.memoryAvailableBytes ?? null),
      samples.map((s) => s.swapTotalBytes ?? null), samples.map((s) => s.swapFreeBytes ?? null),
      samples.map((s) => s.diskTotalBytes ?? null), samples.map((s) => s.diskAvailableBytes ?? null),
      input.connectionEpoch,
    ],
    maxRows: 0,
  };
}
