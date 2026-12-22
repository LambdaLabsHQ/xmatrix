import { readScopedCommandReplay, storeScopedCommandReplay } from "./command-replay.js";
import { hostnameMetadata } from "./hostname-metadata.js";
import type { QueryResultRow } from "pg";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";
import {
  ACTIVE_RUN_STATUS_SQL, agentPresetById, detectHarnessInventoryAccountChanges, harnessActionAvailable, HARNESS_ACTION_CLAIM_TTL_MS, HARNESS_LOGIN_ACTIONS, HARNESS_QUOTA_ACCESS_ACTIONS, MACHINE_HARNESS_CHECK_CAPABILITY, MACHINE_HARNESS_LOGOUT_CAPABILITY, MACHINE_HARNESS_QUOTA_ACCESS_CAPABILITY, MACHINE_HARNESS_QUOTA_RESET_CAPABILITY, legacyMachineDaemonId, MACHINE_HARNESS_ACTION_CAPABILITY, MACHINE_HARNESS_CURSOR_LAUNCHER_CAPABILITY, MACHINE_HARNESS_LOGIN_CAPABILITY, MACHINE_HARNESS_LOGIN_ACCOUNT_CAPABILITY, MACHINE_HARNESS_RELEASE_CAPABILITY, MACHINE_HARNESS_UNINSTALL_CAPABILITY, machineResourceObservation,
  parseHarnessInventory, parseHarnessActionRequest, parseHarnessActionResult, parseRoutingQuotaProbeRequest, parseRoutingQuotaProbeResponse,
  QuotaProbeValidationError,
  MACHINE_WORKTREE_ACTION_CAPABILITY, parseWorktreeActionRequest, parseWorktreeActionResult, WORKTREE_ACTION_CLAIM_TTL_MS,
  MACHINE_TEXT_TASK_CAPABILITY, parseTextTaskRequest, parseTextTaskResult, TEXT_TASK_CLAIM_TTL_MS,
  MACHINE_SLEEP_CAPABILITY, MACHINE_LOG_EXCERPT_CAPABILITY, parseLogExcerptRequest, parseLogExcerptResult,
  LOG_EXCERPT_CLAIM_TTL_MS, MACHINE_CODEX_VOICE_CAPABILITY, parseCodexVoiceRequest, parseCodexVoiceResult,
  CODEX_VOICE_CLAIM_TTL_MS, machineNotAnsweringDetail, parseMachineCliUpdateStatus, stableMachineDaemonId,
  sha256Hex, type MachineResourceObservation } from "@xmatrix/protocol";
import { commandDigest as digest, commandJson as stable } from "./command-digest.js";

import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import {
  channelCapabilityPredicate,
  requireChannelCapability,
  type ChannelCapabilityFailure,
} from "./channel-capability-policy.js";
import { ensureMachineName, requireMachineName } from "./machine-names.js";
import { clearRegistrationQuotaForAccountChange, clearUngrantedRegistrationQuota, recordRegistrationQuotaProbeResult, ungrantedHarnesses } from "./agent-registration-quota-probe.js";
import { recordHarnessActionInventory } from "./machine-harness-actions.js";
import { recordMachineCliUpdateStatus } from "./machine-cli-release.js";
import { recordMachineRunTerminalReport, type MachineRunTerminalEvent } from "./machine-run-terminal-reports.js";
import { commandFields } from "./command-fields.js";
import { ControlError } from "./control-error.js";

const ACTIONS = new Set(["enroll", "connect", "report", "unregister", "issue", "issue_batch", "claim",
  "renew", "complete", "retry", "failed-deliver", "confirm-online", "migration_preflight", "migration_fence",
  "recover_connect", "activation_begin", "activation_prepare", "activation_advance"]);
const COMMAND_TYPES = new Set(["spawn", "stop", "cleanup", "request_resolve", "recover_reply", "quota_probe",
  "harness_action", "worktree_action", "text_task", "sleep", "log_excerpt", "codex_voice"]);
const RESULT_TYPES: Record<string, string> = {
  spawn: "machine_spawn_result", stop: "machine_stop_result",
  recover_reply: "machine_recover_reply_result",
  quota_probe: "machine_quota_probe_result",
  harness_action: "machine_harness_action_result",
  worktree_action: "machine_worktree_action_result",
  text_task: "machine_text_task_result",
  sleep: "machine_sleep_result",
  log_excerpt: "machine_log_excerpt_result",
  codex_voice: "machine_codex_voice_result",
  cleanup: "machine_worktree_cleanup_result", request_resolve: "machine_request_resolve_result",
};
const REPLAY_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
/**
 * A report sent on an older connection is refused by the epoch fence before
 * its replay is read, and every report has a fresh command id, so a report's
 * replay only answers a retry of the same request, which comes within
 * seconds. Reports are most of the daemon's commands and each stores the
 * whole daemon record, so a month of them was over half the database.
 */
const REPORT_REPLAY_TTL_MS = 24 * 60 * 60 * 1_000;
const COMMAND_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const QUOTA_PROBE_WINDOW_MS = 25_000;

/**
 * Returns the exclusive upper bound for a UTF-8 `COLLATE "C"` prefix range scan
 * (`col COLLATE "C" >= prefix AND col COLLATE "C" < upper`), or `null` when
 * every code point in `prefix` is U+10FFFF (in which case `>= prefix` alone is
 * exact). Because UTF-8 preserves Unicode scalar value order, incrementing the
 * last code point below U+10FFFF (skipping UTF-16 surrogates) matches the exact
 * semantics of `starts_with(col, prefix)` while remaining indexable under
 * PostgreSQL `force_generic_plan` and non-C database collations.
 */
function utf8PrefixUpperBound(prefix: string): string | null {
  const codePoints: number[] = [];
  for (const ch of prefix) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined) codePoints.push(cp);
  }
  for (let i = codePoints.length - 1; i >= 0; i--) {
    const cp = codePoints[i]!;
    if (cp < 0x10ffff) {
      const next = cp === 0xd7ff ? 0xe000 : cp + 1;
      return `${codePoints.slice(0, i).map((value) => String.fromCodePoint(value)).join("")}${String.fromCodePoint(next)}`;
    }
  }
  return null;
}
/**
 * A connected daemon claims a command within a second of its wake and renews a
 * held lease every 15 s. Work left unclaimed, or a lease left lapsed, this long
 * is evidence the "online" route is not responding.
 */
const UNANSWERED_AFTER_MS = 60_000;
/**
 * The modern admission lease is 10s, and the renew that extends it is judged
 * on the database clock after that read round trip. A same-generation renew
 * that missed by less than this is still the holder: production saw a harness
 * admission 317ms late, with the command only as old as the 10s window.
 * Claim waits out the same interval before taking the row. A longer quiet gap
 * stays refused so another claim can have the command. Quota probes keep the
 * hard result window and do not get this slack.
 */
const LEASE_RENEW_SKEW_MS = 1_000;
/** Only recent work counts, so one command that can never be claimed does not
 * mark a working machine as not responding for its whole lifetime. */
const UNANSWERED_WINDOW_MS = 30 * 60 * 1_000;
/**
 * A command handed to its daemon this many times, each time left to lapse
 * without a word, fails instead of going out again: the daemon takes it and
 * never reports, so another lease would be the same. Whoever issued it reads
 * the failure (2026-10-09: spawns a Workstation daemon never answered were
 * leased ~6,600 times each over three days, their Launches silently queued).
 */
const MAX_UNANSWERED_DELIVERIES = 10;
const UNANSWERED_FAILURE = `The machine was given this ${MAX_UNANSWERED_DELIVERIES} times and never answered, so it was not run`;
/**
 * A start waits on nothing after its third silent delivery: someone is waiting
 * for the Agent, and another machine can take the work. Of 2,336 starts that
 * succeeded in the three weeks to 2026-11-20, 2,321 were answered on the first
 * delivery and two needed more than three; the 26 that reached ten had each
 * been silent from the first (twenty of them on the two machines whose daemons
 * refused every command that day), and each kept its summon waiting five minutes.
 */
const MAX_UNANSWERED_SPAWN_DELIVERIES = 3;
/** Commands one claim ends as unanswered; a machine with more has them ended by its next claims. */
const UNANSWERED_FAIL_LIMIT = 100;

/**
 * When this machine last left a command unanswered to the end, unless it has
 * answered one since. The Hub's own observation of the commands it sent, read
 * where a start is placed: nothing is stored about the machine, and the next
 * command it answers (a quota reading, a stop, a start) ends it. So does the
 * window, so one lost command does not follow a machine for its lifetime.
 */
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
const TEXT_TASK_FAILURE_WINDOW_MINUTES = 30;
const CODEX_VOICE_FAILURE_WINDOW_MINUTES = 15;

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

/**
 * When `(owner, machine, harness)` last failed a one-shot text task within the
 * breaker window, unless a newer text task for that harness succeeded since.
 * Bounds `created_at` so PostgreSQL scans `machine_daemon_commands_claim_idx`.
 */
export function textTaskFailedAtSql(owner: string, machine: string, harness: string): string {
  return recentCommandFailureSql({
    owner, machine, commandType: "text_task", windowMinutes: TEXT_TASK_FAILURE_WINDOW_MINUTES,
    failedFilter: `failed.payload_json->>'presetId'=${harness}`,
    okMatch: "ok.payload_json->>'presetId'=failed.payload_json->>'presetId'",
    okStatus: "completed",
  });
}

/**
 * When `(owner, machine)` last failed a `codex_voice` `start` within the
 * breaker window, unless a newer `start` reached `ready` since.
 */
export function codexVoiceFailedAtSql(owner: string, machine: string): string {
  return recentCommandFailureSql({
    owner, machine, commandType: "codex_voice", windowMinutes: CODEX_VOICE_FAILURE_WINDOW_MINUTES,
    failedFilter: "failed.payload_json->>'action'='start'",
    okMatch: "ok.payload_json->>'action'='start'",
    okStatus: "ready",
  });
}
const MACHINE_ACTIVATION_RUN_LIMIT = 1_000;
const SNAPSHOT_ROUTE_WINDOW_MS = 15 * 60 * 1_000;
const ACTIVATION_TERMINAL_PHASES = new Set(["stable_granted", "aborted"]);
// A host-derived Machine has one daemon per owner; its host is an observation.
const HOST_DERIVED_MACHINE_ID = /^machine:[0-9a-f]{64}$/u;
/** The id an earlier CLI minted per config directory; it now only names a Machine awaiting adoption. */
const MINTED_MACHINE_ID = /^machine:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
// A new connection from a renamed host moves the Machine to that host name.
const REHOST_ACTIONS = new Set(["enroll", "connect", "recover_connect"]);
// Owner-issued work follows the Machine to whichever host it last connected from.
// A Machine its owner removed admits no daemon until the owner logs in on it again.
const RETIRED_REFUSED_ACTIONS = new Set(["enroll", "connect", "recover_connect"]);
/** The daemon recognises this refusal and stops instead of retrying. */
export const MACHINE_RETIRED_MESSAGE =
  "This Machine was removed from its owner's xMatrix account. Run `xmatrix login` on it to add it back.";

export class MachineControlError extends ControlError {
  override name = "MachineControlError";
}

/** Which lease fence refused a daemon frame, and on what command type: static
 * labels only, logged with the rejection so a stale lease names its cause. */
export class MachineStaleLeaseError extends MachineControlError {
  constructor(message: string, readonly reason: string, readonly commandType?: string,
    readonly leaseTiming?: { leaseWindowMs: number; leaseExpiredForMs: number; commandAgeMs: number }) {
    super("machine_command_stale_lease", 409, message);
  }
}

function channelCapabilityError(failure: ChannelCapabilityFailure): MachineControlError {
  return new MachineControlError(failure.code, failure.status, failure.message);
}

const { text, integer, object: record } = commandFields((field) =>
  new MachineControlError("invalid_machine_command", 400, `${field} is invalid`));

/** The status of a command, which must be exactly the operation the caller expects. */
function commandStatus(row: QueryResultRow, controlId: string, commandType: string,
  expected: Record<string, unknown>): Record<string, unknown> {
  const payload = row.payload_json as Record<string, unknown>;
  if (row.command_type !== commandType || Object.entries(expected)
    .some(([field, value]) => payload[field] !== value)) throw new MachineControlError(
    "forbidden", 403, "Machine command is not the exact requested operation");
  return { controlId, status: row.status === "pending" ? "queued" : row.status,
    ...(row.result_json && typeof row.result_json === "object"
      ? { result: row.result_json as Record<string, unknown> } : {}),
    ...(row.completed_at ? { completedAt: new Date(row.completed_at as Date | string).toISOString() } : {}) };
}

/**
 * What a completed command tells its caller beyond the completion: a stop
 * issued for a reborn predecessor, and the lifecycle Channel the issued
 * command named when the result reports on the same Run.
 */
function completionFacts(commandType: string, issued: Record<string, unknown>,
  payload: Record<string, unknown>): { stopPurpose?: "reborn-predecessor"; issuedLifecycleChannelId?: string } {
  return {
    ...(commandType === "stop" && issued.preserveInstanceForReborn === true
      ? { stopPurpose: "reborn-predecessor" as const }
      : {}),
    ...(issued.runId === payload.runId && typeof issued.channelId === "string" && issued.channelId.trim()
      ? { issuedLifecycleChannelId: text(issued.channelId, "issued.channelId", 180) }
      : {}),
  };
}

function fullDigest(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/u.test(value);
}

function activationRunIds(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.length > MACHINE_ACTIVATION_RUN_LIMIT) throw new MachineControlError(
    "machine_activation_invalid", 400, `${field} exceeds the bounded Run set`);
  const result = value.map((entry) => text(entry, field, 200));
  if (new Set(result).size !== result.length) throw new MachineControlError(
    "machine_activation_invalid", 400, `${field} contains duplicate Run ids`);
  return result;
}

function sameSet(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value) => right.includes(value));
}

function activationReceipt(row: QueryResultRow, receiptId?: string): Record<string, unknown> {
  const expectedRunIds = Array.isArray(row.expected_run_ids_json)
    ? row.expected_run_ids_json.map(String) : [];
  const phase = String(row.phase);
  const id = receiptId ?? (phase === "activation_prepared" && row.prepared_receipt_id ||
    phase === "active_fenced" && row.active_fenced_receipt_id ||
    phase === "active" && row.active_receipt_id || `${phase}:${String(row.transaction_id)}`);
  return {
    transactionId: String(row.transaction_id), artifactSha256: String(row.artifact_sha256),
    connectionEpoch: Number(row.provisional_connection_epoch), phase, receiptId: String(id),
    ...(row.run_set_digest ? { runSetDigest: String(row.run_set_digest) } : {}),
    ...(phase === "recovering" ? {
      runSetDigest: String(row.expected_run_set_digest), expectedRunIds,
    } : {}),
    ...(row.prepared_receipt_id ? { preparedReceiptId: String(row.prepared_receipt_id) } : {}),
    ...(row.active_fenced_receipt_id
      ? { activeFencedReceiptId: String(row.active_fenced_receipt_id) } : {}),
    ...(row.active_receipt_id ? { activeReceiptId: String(row.active_receipt_id) } : {}),
  };
}

/** The commands whose result gives the daemon its own record, metadata included. */
const DAEMON_RECORD_ACTIONS: ReadonlySet<string> = new Set(["enroll", "connect", "recover_connect"]);

/**
 * One round trip for the account-deletion fence and the daemon row lock.
 * A deleted account must refuse before any effect, and a separate fence read
 * was a round trip on every command (the connection budget counts each one).
 * The fence is a single boolean beside the lock, so a missing daemon is still
 * one row with a null id rather than an empty result.
 */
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

function daemon(row: QueryResultRow) {
  return { id: String(row.daemon_id), userId: String(row.owner_user_id), email: String(row.owner_email),
    name: row.display_name ? String(row.display_name) : `xmatrix-daemon-${String(row.hostname ?? "")}`,
    status: String(row.status), machineId: String(row.machine_id), hostId: String(row.hostname ?? ""),
    ...(row.hostname ? { hostName: String(row.hostname ?? "") } : {}),
    ...(row.hostname ? { hostname: String(row.hostname ?? "") } : {}),
    ...(row.machine_name ? { machineName: String(row.machine_name) } : {}),
    ...(row.parent_machine_id ? { parentMachineId: String(row.parent_machine_id) } : {}),
    ...(row.auto_assign === false ? { autoAssign: false } : {}),
    ...(row.active_runs != null ? { activeRuns: Number(row.active_runs) } : {}),
    ...(row.unanswered_since && row.status === "online"
      ? { unansweredSince: new Date(row.unanswered_since as Date | string).toISOString() } : {}),
    ...(row.codex_voice_failed_at && row.status === "online"
      ? { codexVoiceFailedAt: new Date(row.codex_voice_failed_at as Date | string).toISOString() } : {}),
    capabilities: Array.isArray(row.capabilities_json) ? row.capabilities_json : [],
    metadata: row.metadata_json && typeof row.metadata_json === "object" ? row.metadata_json : {},
    version: Number(row.version), connectedAt: new Date(row.created_at as Date).toISOString(),
    firstSeenAt: new Date(row.created_at as Date).toISOString(),
    lastSeenAt: new Date(row.updated_at as Date).toISOString() };
}

async function replay(tx: DatabaseTransaction, ownerUserId: string, commandId: string,
  requestDigest: string, tolerateDigestMismatch = false): Promise<Record<string, unknown> | null> {
  const stored = await readScopedCommandReplay(tx, "machine_control_replay_read_v1", {
    scopeKind: "user", scopeId: ownerUserId, commandId, commandKind: "machine-daemon-control", requestDigest,
  }, () => new MachineControlError("idempotency_mismatch", 409, "Machine command id was reused"), {
    tolerateDigestMismatch,
    filterCommandKind: true,
  });
  return stored ? { ...stored, reused: true } : null;
}

/**
 * A command no caller asks about again (the Hub marks it `replayable: false`)
 * would store a replay nothing reads. Only commands that are safe to apply
 * twice may skip it: an online confirmation, and a partial Run snapshot
 * (resources, harnesses and Run progress, all of which only move forward).
 * Partial snapshots are most of a daemon's commands: on 2026-10-22 about
 * 70,000 of the roughly 80,000 replay rows written a day.
 */
function storesReplay(action: string, input: Record<string, unknown>, payload: Record<string, unknown>): boolean {
  if (input.replayable !== false) return true;
  if (action === "confirm-online") return false;
  return !(action === "report" && input.eventType === "machine_run_snapshot" && payload.snapshotComplete !== true);
}

/**
 * Transport hints on `issue_batch` (`inlineClaim`, `skipWake`) choose whether
 * the live daemon socket leases the batch inside the same transaction; they do
 * not change the durable command batch, so replays with or without them share
 * one request digest.
 */
function replayDigestInput(action: string, input: Record<string, unknown>): Record<string, unknown> {
  if (action !== "issue_batch" || (input.inlineClaim === undefined && input.skipWake === undefined)) {
    return input;
  }
  const canonical = { ...input };
  delete canonical.inlineClaim;
  delete canonical.skipWake;
  return canonical;
}

function parseInlineClaim(input: Record<string, unknown>): { connectionEpoch?: number; leaseMs?: number } | undefined {
  if (input.inlineClaim === undefined || input.inlineClaim === false) return undefined;
  if (input.inlineClaim === true) return {};
  const claim = record(input.inlineClaim, "inlineClaim");
  return {
    ...(claim.connectionEpoch !== undefined
      ? { connectionEpoch: integer(claim.connectionEpoch, "inlineClaim.connectionEpoch", 1) } : {}),
    ...(claim.leaseMs !== undefined
      ? { leaseMs: Math.min(integer(claim.leaseMs, "inlineClaim.leaseMs", 1), 60_000) } : {}),
  };
}

function defaultInlineLeaseMs(capabilities: unknown): number {
  const list = Array.isArray(capabilities) ? capabilities : [];
  if (list.includes("machine_spawn_inline_auth_v1")) return 60_000;
  return list.includes("machine_command_admission_ack_v1") ? 10_000 : 30_000;
}

async function storeReplay(tx: DatabaseTransaction, input: { ownerUserId: string; commandId: string;
  requestDigest: string; value: Record<string, unknown>; at: string; ttlMs: number }) {
  await storeScopedCommandReplay(tx, "machine_control_replay_write_v1", {
    scopeKind: "user", scopeId: input.ownerUserId, commandId: input.commandId,
    commandKind: "machine-daemon-control", requestDigest: input.requestDigest, result: input.value, at: input.at, ttlMs: input.ttlMs,
  });
}

/**
 * A host-derived Machine has one canonical daemon. Enrollment used to rename
 * only when that row was missing; a later host rename can find the canonical
 * row and a legacy FNV row already sitting on the destination host. UNIQUE
 * (owner, machine, host) then rejects the rename. Fold the extras onto the
 * canonical id first. The destination host's own facts still win below.
 */
async function collapseSiblingDaemons(tx: DatabaseTransaction, ownerUserId: string, machineId: string, hostId: string) {
  if (!HOST_DERIVED_MACHINE_ID.test(machineId)) return;
  const canonicalId = stableMachineDaemonId(ownerUserId, machineId, hostId);
  const siblings = await tx.query<QueryResultRow>({ name: "machine_rehost_sibling_daemons_v1", text: `SELECT
    daemon_id FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2 AND daemon_id<>$3
    ORDER BY daemon_id FOR UPDATE`, values: [ownerUserId, machineId, canonicalId], maxRows: 20 });
  if (!siblings.length) return;
  const ids = siblings.map(row => String(row.daemon_id));
  // One activation per daemon. Keep the canonical receipt; otherwise keep the
  // newest sibling receipt and drop the rest before they share a primary key.
  await tx.query({ name: "machine_rehost_sibling_activation_drop_v1", text: `DELETE FROM
    data.machine_daemon_activations extra WHERE extra.daemon_id=ANY($1::text[]) AND (
      EXISTS (SELECT 1 FROM data.machine_daemon_activations WHERE daemon_id=$2)
      OR extra.daemon_id<>(SELECT daemon_id FROM data.machine_daemon_activations
        WHERE daemon_id=ANY($1::text[]) ORDER BY updated_at DESC, daemon_id LIMIT 1))`,
  values: [ids, canonicalId], maxRows: 0 });
  await tx.query({ name: "machine_rehost_sibling_activation_move_v1", text: `UPDATE
    data.machine_daemon_activations SET daemon_id=$2 WHERE daemon_id=ANY($1::text[])`,
  values: [ids, canonicalId], maxRows: 0 });
  await tx.query({ name: "machine_rehost_sibling_allocation_move_v1", text: `UPDATE
    control.registration_execution_allocations SET daemon_id=$2
    WHERE owner_user_id=$3 AND machine_id=$4 AND daemon_id=ANY($1::text[])`,
  values: [ids, canonicalId, ownerUserId, machineId], maxRows: 0 });
  await tx.query({ name: "machine_rehost_sibling_audit_move_v1", text: `UPDATE
    data.machine_daemon_control_audit SET daemon_id=$2
    WHERE owner_user_id=$3 AND daemon_id=ANY($1::text[])`,
  values: [ids, canonicalId, ownerUserId], maxRows: 0 });
  await tx.query({ name: "machine_rehost_sibling_daemon_drop_v1", text: `DELETE FROM data.machine_daemons
    WHERE owner_user_id=$2 AND machine_id=$3 AND daemon_id=ANY($1::text[])`,
  values: [ids, ownerUserId, machineId], maxRows: 0 });
}


function issuedHarnessAction(issued: Record<string, unknown>) {
  return parseHarnessActionRequest({ requestId: issued.requestId, presetId: issued.presetId, action: issued.action });
}

function validatePrincipal(principal: Record<string, unknown>, action: string, ownerUserId: string,
  machineId: string) {
  if (action === "issue" || action === "issue_batch" || action === "enroll" || action === "failed-deliver") {
    if (principal.kind !== "user" || principal.id !== ownerUserId) throw new MachineControlError(
      "forbidden", 403, "Machine command requires the exact Human owner");
    return;
  }
  if (principal.kind !== "machine" || principal.ownerUserId !== ownerUserId ||
      principal.machineId !== machineId ||
      (principal.id !== `machine-daemon:${ownerUserId}:${machineId}` &&
       principal.id !== `machine-daemon:${ownerUserId}:${machineId}:${principal.hostId}`)) throw new MachineControlError(
    "forbidden", 403, "Machine command requires the exact Machine principal");
}

/** Which check refused a daemon's result, and on what command type: static
 * labels only, logged with the rejection so a mismatch names its cause
 * (XMATRIX-HUB-7S logged neither). `replay.*` answers a command that is
 * already settled; `complete.*` is the first answer under its lease. */
class MachineResultMismatchError extends MachineControlError {
  constructor(
    message: string,
    readonly reason: string,
    readonly commandType: string,
    readonly futureSkewSec?: number,
  ) {
    super("machine_command_result_mismatch", 409, message);
  }
}

const snakeCase = (field: string) => field.replace(/[A-Z]/gu, letter => `_${letter.toLowerCase()}`);

const PARSED_RESULTS: Record<string, {
  keys: readonly string[];
  message: string;
  parse: (issued: Record<string, unknown>, payload: Record<string, unknown>) => void;
}> = {
  quota_probe: {
    keys: ["type", "requestId", "probe", "relayLease"],
    message: "Quota result differs from the issued probe",
    parse: (issued, payload) => {
      parseRoutingQuotaProbeResponse(payload.probe, parseRoutingQuotaProbeRequest(issued.probe), Date.now());
    },
  },
  harness_action: {
    keys: ["type", "requestId", "result", "relayLease"],
    message: "Harness result differs from the issued action",
    parse: (issued, payload) => {
      parseHarnessActionResult(payload.result, issuedHarnessAction(issued));
    },
  },
  worktree_action: {
    keys: ["type", "requestId", "result", "relayLease"],
    message: "Worktree result differs from the issued action",
    parse: (issued, payload) => {
      parseWorktreeActionResult(payload.result, parseWorktreeActionRequest(issued));
    },
  },
  log_excerpt: {
    keys: ["type", "requestId", "result", "relayLease"],
    message: "Log excerpt result is invalid",
    parse: (issued, payload) => {
      parseLogExcerptRequest(issued);
      parseLogExcerptResult(payload.result);
    },
  },
  codex_voice: {
    keys: ["type", "requestId", "result", "relayLease"],
    message: "Codex voice result differs from the issued command",
    parse: (issued, payload) => {
      const request = parseCodexVoiceRequest(issued);
      parseCodexVoiceResult(payload.result, { sessionId: request.sessionId, action: request.action });
    },
  },
  text_task: {
    keys: ["type", "requestId", "result", "relayLease"],
    message: "Text task result differs from the issued task",
    parse: (issued, payload) => {
      parseTextTaskResult(payload.result, parseTextTaskRequest(issued));
    },
  },
};

async function requireOnlineDaemonCapability(
  tx: DatabaseTransaction,
  ownerUserId: string,
  machineId: string,
  name: string,
  capability: string,
  code: string,
  message: string,
): Promise<void> {
  const capable = await tx.query({
    name,
    text: `SELECT 1 FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2
      AND status='online' AND capabilities_json ? $3 FOR SHARE`,
    values: [ownerUserId, machineId, capability],
    maxRows: 1,
  });
  if (!capable[0]) throw new MachineControlError(code, 409, message);
}

function exactResult(commandType: string, issued: Record<string, unknown>, eventType: string,
  payload: Record<string, unknown>, controlId: string, phase: "complete" | "replay") {
  const mismatch = (message: string, check: string, futureSkewSec?: number) =>
    new MachineResultMismatchError(message, `${phase}.${check}`, commandType, futureSkewSec);
  if (eventType !== RESULT_TYPES[commandType]) throw mismatch("Machine result does not match the leased command", "type");
  if (payload.requestId !== controlId) throw mismatch("Machine result does not match the leased command", "request_id");
  const parsed = PARSED_RESULTS[commandType];
  if (parsed) {
    try {
      parsed.parse(issued, payload);
    } catch (error) {
      const check = error instanceof QuotaProbeValidationError ? `${commandType}.${error.reason}` : commandType;
      const futureSkewSec = error instanceof QuotaProbeValidationError ? error.futureSkewSec : undefined;
      throw mismatch(parsed.message, check, futureSkewSec);
    }
    if (Object.keys(payload).some(key => !parsed.keys.includes(key))) {
      throw mismatch(parsed.message, commandType === "quota_probe" ? "quota_probe.envelope" : commandType);
    }
  }
  if (commandType === "sleep" && (typeof payload.slept !== "boolean" ||
      (payload.reason !== undefined && !["not_idle", "not_running", "not_resumable"].includes(String(payload.reason))) ||
      Object.keys(payload).some(key =>
        !["type", "requestId", "runId", "executionKey", "instanceId", "slept", "reason", "relayLease"].includes(key)))) {
    throw mismatch("Sleep result differs from the issued command", "sleep");
  }
  const identityFields = commandType === "spawn"
    ? ["launchId", "runId", "executionKey", "instanceId", "channelId", "agentName", "identityId"]
    : ["runId", "executionKey", "agentId", "instanceId", "resumeSessionKey",
        "daemonRequestId", "repoIdentity", "repoKeyId", "slotId", "worktreeDisposition"];
  if (commandType === "recover_reply") identityFields.push("channelId", "executionId");
  const recoveryResult = commandType === "recover_reply" && payload.result && typeof payload.result === "object"
    ? payload.result as Record<string, unknown> : undefined;
  if (commandType === "recover_reply" && (!recoveryResult ||
      recoveryResult.status === "committed" && issued.messageId !== undefined && recoveryResult.messageId !== issued.messageId)) {
    throw mismatch("Recovery result differs from the selected reply", "recover_reply");
  }
  const differing = identityFields.find((field) => issued[field] !== undefined && payload[field] !== issued[field]);
  if (differing) {
    throw mismatch("Machine result target differs from the issued command",
      `target.${snakeCase(differing)}${payload[differing] === undefined ? ".missing" : ""}`);
  }
}

export class PostgresMachineControlRepository {
  constructor(private readonly database: AuthorityDatabase) {
    if (database.cacheMode !== "disabled") throw new MachineControlError(
      "cached_authority_forbidden", 500, "Machine command authority requires uncached PostgreSQL");
  }

  async command(input: Record<string, unknown>): Promise<Record<string, unknown>> {
    const commandId = text(input.commandId, "commandId", 200);
    const action = text(input.action, "action", 32);
    if (!ACTIONS.has(action)) throw new MachineControlError(
      "invalid_machine_command", 400, "Machine command action is invalid");
    const ownerUserId = text(input.ownerUserId, "ownerUserId", 200);
    const ownerEmail = text(input.ownerEmail, "ownerEmail", 320);
    const machineId = text(input.machineId, "machineId", 160);
    const observation = input.hostname ?? input.hostId;
    const observedHostId = observation === undefined || observation === "" ? "" : text(observation, "hostname", 160);
    const daemonId = text(input.daemonId, "daemonId", 700);
    const principal = record(input.principal, "principal");
    const hostDerived = HOST_DERIVED_MACHINE_ID.test(machineId);
    // Every supported CLI derives its Machine id from the host; a minted id is only
    // an adoption source and history, never a daemon that enrolls or connects.
    if (MINTED_MACHINE_ID.test(machineId) && ["enroll", "connect", "recover_connect"].includes(action)) {
      throw new MachineControlError("machine_id_upgrade_required", 426,
        "Update the xMatrix CLI: a Machine is identified by its host, not a minted id");
    }
    validatePrincipal(principal, action, ownerUserId, machineId);
    const connectionEpoch = ["enroll", "connect", "issue", "issue_batch", "failed-deliver", "recover_connect",
      "migration_preflight", "migration_fence"].includes(action)
      ? undefined : integer(input.connectionEpoch, "connectionEpoch", 1);
    const payload = record(input.payload, "payload");
    if (input.eventType === "machine_stop_result" && payload.cleanupReason !== undefined &&
        payload.cleanupReason !== "process_terminated" && payload.cleanupReason !== "already_absent") {
      throw new MachineControlError(
        "invalid_machine_command", 400, "Machine Daemon stop cleanup reason is invalid");
    }
    const inlineClaim = action === "issue_batch" ? parseInlineClaim(input) : undefined;
    const at = new Date().toISOString();
    const replayable = storesReplay(action, input, payload);
    const requestDigest = replayable ? await digest(replayDigestInput(action, input)) : "";
    // All effects here are transactional; socket wakes happen after this returns.
    return retryTransactionBeforeCommit(this.database, { requestId: commandId,
      operation: `machine-control.${action}` }, async (tx) => {
      let hostId = observedHostId;
      await tx.query({ name: "machine_control_scope_lock_v2",
        text: "SELECT pg_advisory_xact_lock(hashtextextended('machine-control:'||$1||':'||$2,0))",
        values: [ownerUserId, machineId], maxRows: 1 });
      if (input.requireMachineName === true && ["enroll", "connect", "recover_connect"].includes(action)) {
        await requireMachineName(tx, { ownerUserId, machineId });
      }
      // A retired Machine refuses enrollment before its daemon row is read.
      // Stops the coordinator still issues for that Machine's Runs are not in this set.
      if (RETIRED_REFUSED_ACTIONS.has(action)) {
        const retired = await tx.query<QueryResultRow>({ name: "machine_control_retired_v1", text: `SELECT 1
          FROM data.machines WHERE owner_user_id=$1 AND machine_id=$2 AND retired_at IS NOT NULL`,
        values: [ownerUserId, machineId], maxRows: 1 });
        if (retired[0]) throw new MachineControlError("machine_retired", 410, MACHINE_RETIRED_MESSAGE);
      }
      // Only a connection answers the daemon with its own record, inventory
      // included. Every other command locks the row without its metadata, which
      // is kilobytes of harness inventory and resources nobody reads from a
      // command's result or its replay. The account-deletion fence travels with
      // that lock: it used to be its own round trip on every command.
      let current = await this.lockDaemon(tx, action, daemonId, ownerUserId);
      if (!current && hostDerived && action === "enroll") {
        current = await this.recoverLegacyDaemonKey(tx, { ownerUserId, machineId, daemonId });
      }
      if (current && !hostId) hostId = String(current.hostname ?? "");
      if (current && hostDerived && current.owner_user_id === ownerUserId && current.machine_id === machineId &&
          current.hostname !== hostId) {
        if (REHOST_ACTIONS.has(action)) {
          await collapseSiblingDaemons(tx, ownerUserId, machineId, hostId);
          const observed = await tx.query<QueryResultRow>({ name: "machine_hostname_observe_v1",
            text: `UPDATE data.machine_daemons SET hostname=NULLIF($4,'')
              WHERE daemon_id=$1 AND owner_user_id=$2 AND machine_id=$3 RETURNING *`,
            values: [daemonId, ownerUserId, machineId, hostId], maxRows: 1 });
          if (!observed[0]) throw new MachineControlError("machine_identity_conflict", 409,
            "Machine observation requires its exact daemon scope");
          current = observed[0];
        } else {
          // Compatibility columns follow the current observation; only the epoch fences a process.
          hostId = String(current.hostname ?? "");
        }
      }
      if (current && (current.owner_user_id !== ownerUserId || current.machine_id !== machineId)) throw new MachineControlError(
        "machine_identity_conflict", 409, "Machine Daemon identity is already bound");
      if (action === "failed-deliver") {
        if (!current) return { delivered: 0, owners: 0, deliverable: false };
        // The epoch is the generation the failed wake observed. A reconnect
        // that already replaced it must stay online; this delivery belonged
        // to the socket that is gone.
        if (input.connectionEpoch !== undefined &&
            Number(current.connection_epoch) !== integer(input.connectionEpoch, "connectionEpoch", 1)) {
          return {
            commandId, action, daemon: daemon(current),
            connectionEpoch: Number(current.connection_epoch),
            delivered: 0, owners: 0, deliverable: false, stale: true,
          };
        }
        current = await this.commitDaemon(tx, { action, current, daemonId, ownerUserId, ownerEmail,
          machineId, hostId, input, at });
        return {
          commandId, action, daemon: daemon(current),
          connectionEpoch: Number(current.connection_epoch),
          delivered: 0, owners: 0, deliverable: false,
        };
      }
      const existingEnrollmentRows = action === "enroll"
        ? await tx.query<QueryResultRow>({ name: "machine_control_enrollment_recovery_v1", text: `SELECT
          daemon_id,owner_user_id,action,event_type,created_at
          FROM data.machine_daemon_control_audit WHERE command_id=$1 LIMIT 1`,
        values: [commandId], maxRows: 1 })
        : [];
      const existingEnrollment = existingEnrollmentRows[0];
      if (existingEnrollment) {
        // Enrollment evidence outlives bounded command replays and was migrated
        // independently from D1. Recover the stable identity when that evidence
        // matches exactly instead of attempting to insert the historical key.
        if (current && existingEnrollment.daemon_id === daemonId &&
            existingEnrollment.owner_user_id === ownerUserId &&
            existingEnrollment.action === "enroll") {
          return { commandId, action, reused: true, daemon: daemon(current),
            connectionEpoch: Number(current.connection_epoch), audit: {
              commandId, action,
              ...(existingEnrollment.event_type
                ? { eventType: String(existingEnrollment.event_type) } : {}),
              at: new Date(existingEnrollment.created_at as Date).toISOString(),
              persisted: true, recovered: true,
            } };
        }
        throw new MachineControlError("idempotency_mismatch", 409,
          "Machine Daemon enrollment exists without its exact idempotency result");
      }
      if (!current && ["report", "claim", "renew", "complete", "retry", "unregister", "confirm-online"].includes(action)) {
        throw new MachineControlError("machine_daemon_not_registered", 409,
          "Machine Daemon must connect before this operation");
      }
      if (!current && ["migration_preflight", "migration_fence", "recover_connect", "activation_begin",
        "activation_prepare", "activation_advance"].includes(action)) throw new MachineControlError(
        "machine_daemon_not_registered", 409, "Machine Daemon must enroll before activation");
      if (current && action === "connect") {
        const activation = await this.activation(tx, daemonId);
        if (activation && !ACTIVATION_TERMINAL_PHASES.has(String(activation.phase))) {
          throw new MachineControlError("machine_daemon_activation_in_progress", 409,
            "Machine Daemon connection cannot bypass an in-progress activation transaction");
        }
      }
      // A completion transaction may have committed immediately before its
      // response or socket ACK was lost. Its exact request replay is safe even
      // after a reconnect advanced the daemon epoch: no new physical effect is
      // authorized here, and the stored response lets the caller finish the
      // downstream Launch/Run reconciliation. A completion that was not
      // already committed still reaches the epoch and lease fences below.
      // A completion's replay and its command lock are one statement. They
      // used to be two round trips on every result, which put this operation
      // on the 12-round-trip connection budget by itself.
      let completionCommand: QueryResultRow | null | undefined;
      if (action === "complete") {
        const opened = await this.openCompletion(tx, ownerUserId, commandId, requestDigest,
          text(input.controlId, "controlId", 200), machineId);
        if (opened.replay) return opened.replay;
        completionCommand = opened.command;
      }
      if (current && connectionEpoch !== undefined &&
          !["activation_prepare", "activation_advance"].includes(action) &&
          Number(current.connection_epoch) !== connectionEpoch) {
        throw new MachineControlError("machine_daemon_stale_epoch", 409,
          "Machine Daemon process was replaced by a newer connection");
      }
      if (["migration_preflight", "migration_fence", "recover_connect", "activation_begin",
        "activation_prepare", "activation_advance"].includes(action)) return this.activationCommand(tx, {
        input, action, current: current!, daemonId, ownerUserId, machineId, hostId, commandId,
        connectionEpoch, payload, at,
      });
      if (action === "claim" && !await this.activationMayClaim(tx, daemonId, connectionEpoch!)) {
        throw new MachineControlError("machine_daemon_activation_fenced", 409,
          "Machine Daemon cannot claim commands before Supervisor StableGranted");
      }
      if (replayable && action !== "claim" && action !== "complete") {
        const prior = await replay(tx, ownerUserId, commandId, requestDigest);
        if (prior) return prior;
      }
      if (action === "confirm-online" && String(current!.status) === "online") {
        return { commandId, action, daemon: daemon(current!),
          connectionEpoch: Number(current!.connection_epoch) };
      }
      if (action === "claim") return this.claim(tx, input, current!, connectionEpoch!, at);
      if (action === "renew") return this.renew(tx, input, current!, connectionEpoch!, at);
      const issued = action === "issue"
        ? await this.issue(tx, input, ownerUserId, machineId, hostId, payload, at) : undefined;
      const requestedInlineLease = action === "issue_batch" && inlineClaim && current &&
          String(current.status) === "online"
        ? (() => {
          const currentEpoch = Number(current.connection_epoch);
          const targetEpoch = inlineClaim.connectionEpoch ?? currentEpoch;
          if (!Number.isSafeInteger(targetEpoch) || targetEpoch < 1 || targetEpoch !== currentEpoch) {
            return undefined;
          }
          return {
            connectionEpoch: targetEpoch,
            leaseMs: inlineClaim.leaseMs ?? defaultInlineLeaseMs(current.capabilities_json),
          };
        })()
        : undefined;
      const inlineLease = requestedInlineLease &&
          await this.activationMayClaim(tx, daemonId, requestedInlineLease.connectionEpoch)
        ? requestedInlineLease : undefined;
      const batchUnansweredRunChannelIds = inlineLease && current
        ? await this.failUnansweredCommands(tx, current, inlineLease.connectionEpoch)
        : [];
      const batchIssue = action === "issue_batch"
        ? await this.issueBatch(tx, input, ownerUserId, machineId, hostId, at, inlineLease) : undefined;
      // An older daemon still asks its owner to approve host commands. Nothing
      // decides those any more; it learns so at once instead of waiting.
      if (input.eventType === "machine_request_notice") throw new MachineControlError(
        "host_command_requests_retired", 410,
        "Host command approval is retired; update the xMatrix CLI on this machine");
      const completion = action === "complete"
        ? await this.complete(tx, input, ownerUserId, machineId, hostId, connectionEpoch!, payload, at,
          completionCommand ?? null)
        : undefined;
      if (action === "retry") await this.retry(tx, input, ownerUserId, machineId,
        connectionEpoch!);
      const previousHarnesses = parseHarnessInventory(
        (current?.metadata_json as Record<string, unknown> | undefined)?.harnesses,
      );
      current = await this.commitDaemon(tx, { action, current, daemonId, ownerUserId, ownerEmail,
        machineId, hostId, input, at });
      if (action === "enroll") await tx.query({ name: "machine_control_enrollment_audit_v1", text: `INSERT INTO
        data.machine_daemon_control_audit
        (command_id,daemon_id,owner_user_id,action,event_type,payload_json,created_at)
        VALUES ($1,$2,$3,'enroll',$4,$5::jsonb,$6)`, values: [commandId, daemonId, ownerUserId,
      input.eventType ?? null, JSON.stringify({ target: { ownerUserId, machineId, hostId, daemonId } }), at], maxRows: 0 });
      let runLifecycleChannelId: string | undefined;
      let runLifecycleChannelIds: string[] = [];
      // Pools whose last reading went with a grant or account change this command reported.
      let quotaCleared = completion?.quotaCleared ?? 0;
      const quotaProbeHarnesses: string[] = [
        ...(completion?.quotaProbeHarnesses ?? (completion?.quotaProbeHarness ? [completion.quotaProbeHarness] : [])),
      ];
      if (action === "connect") {
        const connectHarnesses = parseHarnessInventory(
          (current.metadata_json as Record<string, unknown> | undefined)?.harnesses,
        );
        if (connectHarnesses && (!previousHarnesses || Date.parse(connectHarnesses.capturedAt) > Date.parse(previousHarnesses.capturedAt))) {
          const changed = detectHarnessInventoryAccountChanges(previousHarnesses, connectHarnesses);
          if (changed.accountChangedHarnesses.length) {
            quotaCleared += await clearRegistrationQuotaForAccountChange(tx, {
              ownerUserId, machineId, harnesses: changed.accountChangedHarnesses,
            });
          }
          quotaProbeHarnesses.push(...changed.probeHarnesses);
        }
      }
      if (typeof payload.runId === "string" && payload.runId.trim()) {
        const routes = await tx.query<QueryResultRow>({ name: "machine_control_run_route_read_v2", text: `SELECT
          channel_id FROM data.machine_run_routes WHERE run_id=$1 AND owner_user_id=$2
          AND machine_id=$3 LIMIT 1`, values: [payload.runId, ownerUserId, machineId], maxRows: 1 });
        runLifecycleChannelId = routes[0]
          ? String(routes[0].channel_id)
          : completion?.issuedLifecycleChannelId;
      }
      if (action === "report" && input.eventType === "machine_run_snapshot") {
        // The daemon reports its resources when they change, not on a timer, so
        // an observation stays current for the connection that reported it.
        // Preserve an existing network observation when a freshly reconnected
        // daemon sends its initial CPU/RAM snapshot before the async network probe completes.
        const resources = machineResourceObservation(payload.machineResources, Date.parse(at));
        if (resources) await tx.query({ name: "machine_resource_observation_v3", text: `UPDATE data.machine_daemons
          SET metadata_json=jsonb_set(
            metadata_json,
            '{machineResources}',
            CASE WHEN ($3::jsonb ? 'network') OR (metadata_json->'machineResources'->'network' IS NULL)
              THEN $3::jsonb
              ELSE jsonb_set($3::jsonb,'{network}',metadata_json->'machineResources'->'network',true)
            END
          )
          WHERE daemon_id=$1 AND connection_epoch=$2 AND status='online'
            AND (metadata_json->'machineResources'->>'observedAt' IS NULL
              OR metadata_json->'machineResources'->>'connectionEpoch' IS DISTINCT FROM $2::text
              OR metadata_json->'machineResources'->>'observedAt' < $4)`,
          values: [daemonId, connectionEpoch, JSON.stringify({ ...resources, connectionEpoch }),
            resources.observedAt], maxRows: 0 });
        // History keeps one sample per Machine per minute: the latest one the live
        // connection reported in that minute. The daemon keeps its minute samples
        // and sends them in batches with a report it makes anyway, so an idle
        // Machine's history costs one write every few minutes, not one a minute.
        const samples = machineResourceHistorySamples(resources, payload.machineResourceHistory, Date.parse(at));
        if (samples.length) await tx.query(machineResourceHistoryInsert({ ownerUserId, machineId, daemonId,
          connectionEpoch, samples }));

        // A harness inventory is an observation of the connection that sent it.
        // An invalid one is dropped rather than failing the Run snapshot it rides on.
        const harnesses = payload.harnessInventory === undefined ? undefined
          : parseHarnessInventory(payload.harnessInventory);
        if (harnesses) quotaCleared += await clearUngrantedRegistrationQuota(tx, { ownerUserId, machineId,
          harnesses: ungrantedHarnesses(harnesses.items) });
        if (harnesses) {
          const updatedHarnesses = await tx.query({ name: "machine_harness_inventory_observation_v2", text: `UPDATE
            data.machine_daemons SET metadata_json=jsonb_set(metadata_json,'{harnesses}',$3::jsonb)
            WHERE daemon_id=$1 AND connection_epoch=$2 AND status='online'
              AND capabilities_json ? 'machine_harness_inventory_v1'
              AND (metadata_json->'harnesses'->>'capturedAt' IS NULL
                OR (metadata_json->'harnesses'->>'capturedAt')::timestamptz<$4::timestamptz)
            RETURNING 1 AS updated`,
            values: [daemonId, connectionEpoch, JSON.stringify(harnesses), harnesses.capturedAt], maxRows: 1 });
          if (updatedHarnesses.length) {
            const changed = detectHarnessInventoryAccountChanges(previousHarnesses, harnesses);
            if (changed.accountChangedHarnesses.length) {
              quotaCleared += await clearRegistrationQuotaForAccountChange(tx, {
                ownerUserId, machineId, harnesses: changed.accountChangedHarnesses,
              });
            }
            quotaProbeHarnesses.push(...changed.probeHarnesses);
          }
        }

        // What the daemon's own CLI update is doing, ordered by when the Hub heard it (one clock
        // with the Hub-recorded request it follows). An invalid report is dropped like an invalid inventory.
        const cliUpdate = parseMachineCliUpdateStatus(payload.cliUpdate);
        if (cliUpdate && connectionEpoch !== undefined) {
          await recordMachineCliUpdateStatus(tx, { daemonId, connectionEpoch, status: { ...cliUpdate, at } });
        }

        runLifecycleChannelIds = await this.snapshotRoutes(tx, {
          ownerUserId, machineId, hostId, payload, at,
        });
      }
      if ((action === "report" || action === "complete") && typeof payload.runId === "string" &&
          (input.eventType === "machine_run_exited" ||
           input.eventType === "machine_stop_result" && payload.ok === true)) await tx.query({
        name: "machine_control_route_terminal_v2", text: `UPDATE data.machine_run_routes SET
          terminal_at=COALESCE(terminal_at,$1),updated_at=$1 WHERE run_id=$2 AND owner_user_id=$3
          AND machine_id=$4`, values: [at, payload.runId, ownerUserId, machineId],
        maxRows: 0 });
      // The report is acknowledged once this commits; the coordinator owns the
      // Run's lifecycle finalization from here, so the frame stays short.
      const terminalEvent = typeof payload.runId === "string" && runLifecycleChannelId &&
          (action === "report" || action === "complete") &&
          (input.eventType === "machine_run_exited" ||
            input.eventType === "machine_stop_result" && payload.ok === true)
        ? input.eventType as MachineRunTerminalEvent : undefined;
      if (terminalEvent) await recordMachineRunTerminalReport(tx, {
        runId: text(payload.runId, "payload.runId", 300), eventType: terminalEvent, ownerUserId,
        ownerEmail, machineId, hostId,
        ...(typeof input.hostName === "string" && input.hostName.trim()
          ? { hostName: input.hostName.trim().slice(0, 200) } : {}),
        channelId: runLifecycleChannelId!, connectionEpoch: Number(current!.connection_epoch),
        requestId: typeof payload.requestId === "string" && payload.requestId.trim()
          ? text(payload.requestId, "payload.requestId", 300) : commandId,
        payload, ...(completion?.stopPurpose === "reborn-predecessor"
          ? { stopPurpose: "reborn-predecessor" as const } : {}),
      });
      const uniqueProbeHarnesses = [...new Set(quotaProbeHarnesses)];
      const value = { commandId, action, reused: completion?.reused === true, daemon: daemon(current),
        connectionEpoch: Number(current.connection_epoch),
        audit: { commandId, action, eventType: input.eventType ?? input.commandType, at,
          persisted: action === "enroll" }, ...(input.controlId ? { controlId: input.controlId } : {}),
        ...(batchIssue ? { commands: batchIssue.commands } : {}),
        ...(issued?.coalescedInto ? { coalescedInto: issued.coalescedInto } : {}),
        ...(runLifecycleChannelId ? { runLifecycleChannelId } : {}),
        ...(runLifecycleChannelIds.length ? { runLifecycleChannelIds } : {}),
        ...(terminalEvent ? { runTerminalReportRecorded: true } : {}),
        ...(quotaCleared ? { registrationQuotaChanged: true } : {}),
        ...(uniqueProbeHarnesses[0] ? { registrationQuotaProbeHarness: uniqueProbeHarnesses[0] } : {}),
        ...(uniqueProbeHarnesses.length > 1 ? { registrationQuotaProbeHarnesses: uniqueProbeHarnesses } : {}),
        ...(completion?.stopPurpose
          ? { runLifecycleStopPurpose: completion.stopPurpose }
          : {}) };
      if (replayable && completion?.reused !== true) {
        await storeReplay(tx, { ownerUserId, commandId, requestDigest, value, at,
          ttlMs: action === "report" ? REPORT_REPLAY_TTL_MS : REPLAY_TTL_MS });
      }
      return batchIssue?.claimedCommands.length || batchUnansweredRunChannelIds.length
        ? {
          ...value,
          ...(batchIssue?.claimedCommands.length ? { claimedCommands: batchIssue.claimedCommands } : {}),
          ...(batchUnansweredRunChannelIds.length ? { unansweredRunChannelIds: batchUnansweredRunChannelIds } : {}),
        }
        : value;
    });
  }

  /** Recover the pre-SHA daemon key without resetting connection or activation fences. */
  private async recoverLegacyDaemonKey(tx: DatabaseTransaction, input: {
    ownerUserId: string; machineId: string; daemonId: string;
  }): Promise<QueryResultRow | undefined> {
    const rows = await tx.query<QueryResultRow>({ name: "machine_control_legacy_key_lock_v1", text: `SELECT *
      FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2
      ORDER BY daemon_id LIMIT 2 FOR UPDATE`, values: [input.ownerUserId, input.machineId], maxRows: 2 });
    if (!rows.length) return undefined;
    const row = rows[0]!;
    const legacyId = legacyMachineDaemonId(input.ownerUserId, input.machineId, String(row.hostname ?? ""));
    const canonicalId = stableMachineDaemonId(input.ownerUserId, input.machineId, String(row.hostname ?? ""));
    if (rows.length !== 1 || row.daemon_id !== legacyId || input.daemonId !== canonicalId) {
      throw new MachineControlError("machine_identity_conflict", 409,
        "Machine Daemon legacy key recovery requires one exact historical identity");
    }
    // The caller holds the owner/Machine advisory lock. Keep the epoch, status,
    // activation receipts and allocation bindings; the subsequent connect owns
    // advancing the epoch. A conflict aborts all changes in this transaction.
    const moved = await tx.query<QueryResultRow>({ name: "machine_control_legacy_key_move_v1", text: `UPDATE
      data.machine_daemons SET daemon_id=$2 WHERE daemon_id=$1 RETURNING *`,
    values: [legacyId, canonicalId], maxRows: 1 });
    await tx.query({ name: "machine_control_legacy_activation_move_v1", text: `UPDATE
      data.machine_daemon_activations SET daemon_id=$2 WHERE daemon_id=$1`,
    values: [legacyId, canonicalId], maxRows: 0 });
    await tx.query({ name: "machine_control_legacy_allocation_move_v1", text: `UPDATE
      control.registration_execution_allocations SET daemon_id=$2
      WHERE daemon_id=$1 AND owner_user_id=$3 AND machine_id=$4`,
    values: [legacyId, canonicalId, input.ownerUserId, input.machineId], maxRows: 0 });
    // Keep original payloads as historical evidence, but resolve enrollment
    // receipts to the migrated identity before the bounded replay lookup.
    await tx.query({ name: "machine_control_legacy_enrollment_move_v1", text: `UPDATE
      data.machine_daemon_control_audit SET daemon_id=$2 WHERE daemon_id=$1 AND owner_user_id=$3`,
    values: [legacyId, canonicalId, input.ownerUserId], maxRows: 0 });
    return moved[0];
  }

  private async activation(tx: DatabaseTransaction, daemonId: string): Promise<QueryResultRow | undefined> {
    return (await tx.query<QueryResultRow>({ name: "machine_activation_lock_v1", text: `SELECT *
      FROM data.machine_daemon_activations WHERE daemon_id=$1 FOR UPDATE`,
    values: [daemonId], maxRows: 1 }))[0];
  }

  private async activationMayClaim(
    tx: DatabaseTransaction,
    daemonId: string,
    connectionEpoch: number,
  ): Promise<boolean> {
    const row = await this.activation(tx, daemonId);
    if (!row || row.phase === "aborted") return true;
    return row.phase === "stable_granted" &&
      connectionEpoch >= Number(row.provisional_connection_epoch);
  }

  /**
   * Resolve the Channels a complete snapshot must reconcile, and record that
   * the reported Runs are still alive. A route is created per spawn and is only
   * terminalized by an exit report, so a host accumulates Channels whose Runs
   * ended without one. Fanning every snapshot out to all of them costs a
   * Channel authority round trip each, which delays the reports that follow.
   * Snapshot absence beyond the reconcile window is enough to stop paying for a
   * Channel; an offline host is instead reconciled by Supervisor activation.
   */
  private async snapshotRoutes(tx: DatabaseTransaction, input: {
    ownerUserId: string; machineId: string; hostId: string;
    payload: Record<string, unknown>; at: string;
  }): Promise<string[]> {
    const reportedRunIds = (Array.isArray(input.payload.runs) ? input.payload.runs : [])
      .flatMap((value) => {
        const item = value && typeof value === "object" ? value as Record<string, unknown> : {};
        return typeof item.runId === "string" && item.runId.trim() ? [item.runId.trim()] : [];
      });
    // A partial snapshot carries only the Runs whose progress changed; it
    // reaches their Channels and never the reconcile window of a full one.
    if (input.payload.snapshotComplete !== true) {
      if (!reportedRunIds.length) return [];
      const touched = await tx.query<QueryResultRow>({ name: "machine_control_route_progress_v2",
        text: `UPDATE data.machine_run_routes SET updated_at=$1 WHERE owner_user_id=$2
          AND machine_id=$3 AND terminal_at IS NULL AND run_id=ANY($4::text[])
          RETURNING channel_id`,
        values: [input.at, input.ownerUserId, input.machineId, reportedRunIds],
        maxRows: MACHINE_ACTIVATION_RUN_LIMIT });
      return [...new Set(touched.map((row) => String(row.channel_id)))].sort();
    }
    const receivedMs = Date.parse(input.at);
    const capturedMs = Date.parse(String(input.payload.capturedAt));
    const reconcileFrom = new Date((Number.isFinite(capturedMs)
      ? Math.min(capturedMs, receivedMs) : receivedMs) - SNAPSHOT_ROUTE_WINDOW_MS).toISOString();
    if (reportedRunIds.length) await tx.query({ name: "machine_control_route_reported_v2",
      text: `UPDATE data.machine_run_routes SET updated_at=$1 WHERE owner_user_id=$2
        AND machine_id=$3 AND terminal_at IS NULL AND run_id=ANY($4::text[])`,
      values: [input.at, input.ownerUserId, input.machineId, reportedRunIds],
      maxRows: 0 });
    const routes = await tx.query<QueryResultRow>({ name: "machine_control_snapshot_routes_v3",
      text: `SELECT DISTINCT channel_id FROM data.machine_run_routes WHERE owner_user_id=$1
        AND machine_id=$2 AND terminal_at IS NULL
        AND (run_id=ANY($3::text[]) OR updated_at>$4) ORDER BY channel_id LIMIT 1001`,
    values: [input.ownerUserId, input.machineId, reportedRunIds, reconcileFrom],
    maxRows: 1001 });
    if (routes.length > 1_000) throw new MachineControlError("machine_run_route_capacity", 409,
      "Machine Run route fanout exceeds its bounded capacity");
    return routes.map((row) => String(row.channel_id));
  }

  private async liveRunIds(tx: DatabaseTransaction, input: {
    ownerUserId: string; machineId: string; hostId: string;
  }): Promise<string[]> {
    const rows = await tx.query<QueryResultRow>({ name: "machine_activation_live_runs_v2", text: `SELECT
      run_id FROM data.machine_run_routes WHERE owner_user_id=$1 AND machine_id=$2
      AND terminal_at IS NULL ORDER BY run_id LIMIT $3`, values: [input.ownerUserId, input.machineId, MACHINE_ACTIVATION_RUN_LIMIT + 1],
    maxRows: MACHINE_ACTIVATION_RUN_LIMIT + 1 });
    if (rows.length > MACHINE_ACTIVATION_RUN_LIMIT) throw new MachineControlError(
      "machine_activation_run_capacity", 409,
      "Machine Daemon activation exceeds the bounded live Run capacity");
    return rows.map((row) => String(row.run_id));
  }

  private async beginActivation(tx: DatabaseTransaction, input: {
    daemon: QueryResultRow; daemonId: string; transactionId: string; transactionNonce: string;
    artifactSha256: string; sourceConnectionEpoch: number; expectedRunIds: string[];
    rollback: boolean; at: string;
  }): Promise<QueryResultRow> {
    if (!fullDigest(input.artifactSha256) || input.transactionNonce.length > 512) {
      throw new MachineControlError("machine_activation_identity_invalid", 400,
        "Machine Daemon activation evidence is invalid");
    }
    const nonceDigest = await sha256Hex(input.transactionNonce);
    const runSetDigest = await digest([...input.expectedRunIds].sort());
    const existing = await this.activation(tx, input.daemonId);
    if (existing && existing.transaction_id === input.transactionId &&
        existing.transaction_nonce_sha256 === nonceDigest &&
        existing.artifact_sha256 === input.artifactSha256 &&
        Number(existing.source_connection_epoch) === input.sourceConnectionEpoch) return existing;
    if (input.rollback) {
      if (!existing || ACTIVATION_TERMINAL_PHASES.has(String(existing.phase))) throw new MachineControlError(
        "machine_activation_rollback_unavailable", 409,
        "Machine Daemon activation conflicts with authoritative state");
    } else if (existing && !ACTIVATION_TERMINAL_PHASES.has(String(existing.phase))) {
      throw new MachineControlError("machine_activation_conflict", 409,
        "Machine Daemon activation conflicts with authoritative state");
    }
    if (Number(input.daemon.connection_epoch) !== input.sourceConnectionEpoch) throw new MachineControlError(
      "machine_activation_source_epoch_mismatch", 409,
      "Machine Daemon activation conflicts with authoritative state");
    if (existing) await tx.query({ name: "machine_activation_replace_v1", text:
      "DELETE FROM data.machine_daemon_activations WHERE daemon_id=$1 AND version=$2",
    values: [input.daemonId, existing.version], maxRows: 0 });
    const rows = await tx.query<QueryResultRow>({ name: "machine_activation_begin_v1", text: `INSERT INTO
      data.machine_daemon_activations
      (daemon_id,transaction_id,transaction_nonce_sha256,artifact_sha256,source_connection_epoch,
       provisional_connection_epoch,phase,expected_run_ids_json,expected_run_set_digest,
       run_set_digest,prepared_receipt_id,active_fenced_receipt_id,active_receipt_id,
       version,created_at,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,'recovering',$7::jsonb,$8,NULL,NULL,NULL,NULL,1,$9,$9)
      RETURNING *`, values: [input.daemonId, input.transactionId, nonceDigest,
    input.artifactSha256, input.sourceConnectionEpoch, input.sourceConnectionEpoch + 1,
    JSON.stringify([...input.expectedRunIds].sort()), runSetDigest, input.at], maxRows: 1 });
    return rows[0]!;
  }

  private async assertRunEvidence(tx: DatabaseTransaction, input: {
    ownerUserId: string; machineId: string; hostId: string; adoptedRunIds: string[];
    naturalTerminalRunIds: string[]; adoptedRuns: unknown;
  }): Promise<void> {
    const evidence = Array.isArray(input.adoptedRuns) ? input.adoptedRuns.map((value) => record(
      value, "payload.adoptedRuns[]")) : (() => { throw new MachineControlError(
        "machine_activation_invalid", 400, "payload.adoptedRuns is invalid"); })();
    if (evidence.length !== input.adoptedRunIds.length || evidence.length > MACHINE_ACTIVATION_RUN_LIMIT ||
        evidence.some((row) => !input.adoptedRunIds.includes(text(row.runId, "adoptedRuns.runId", 200)) ||
          !fullDigest(row.adoptionKeyHash) ||
          (row.executableSha256 != null && !fullDigest(row.executableSha256)) ||
          typeof row.wrapperNonce !== "string" || row.wrapperNonce.length < 32 ||
          typeof row.processBirthId !== "string" || !/^\d{1,20}$/u.test(row.processBirthId))) {
      throw new MachineControlError("machine_activation_run_evidence_conflict", 409,
        "Adopted Run proof set does not match the accounted Run set");
    }
    const expected = [...input.adoptedRunIds, ...input.naturalTerminalRunIds];
    if (expected.length === 0) return;
    const routes = await tx.query<QueryResultRow>({ name: "machine_activation_routes_v2", text: `SELECT
      run_id,terminal_at FROM data.machine_run_routes WHERE owner_user_id=$1 AND machine_id=$2 AND run_id=ANY($3::text[]) ORDER BY run_id LIMIT $4`,
    values: [input.ownerUserId, input.machineId, expected, expected.length + 1],
    maxRows: expected.length + 1 });
    const routeMap = new Map(routes.map((row) => [String(row.run_id), row.terminal_at]));
    if (input.adoptedRunIds.some((id) => !routeMap.has(id) || routeMap.get(id) !== null) ||
        input.naturalTerminalRunIds.some((id) => !routeMap.get(id))) throw new MachineControlError(
      "machine_activation_run_evidence_conflict", 409,
      "Machine Daemon Run adoption evidence conflicts with authoritative lifecycle state");
    if (input.adoptedRunIds.length === 0) return;
    const runs = await tx.query<QueryResultRow>({ name: "machine_activation_run_evidence_v1", text: `SELECT
      run_id,metadata_json FROM data.runs WHERE run_id=ANY($1::text[]) ORDER BY run_id LIMIT $2`,
    values: [input.adoptedRunIds, input.adoptedRunIds.length + 1],
    maxRows: input.adoptedRunIds.length + 1 });
    const metadata = new Map(runs.map((row) => [String(row.run_id), row.metadata_json as Record<string, unknown>]));
    for (const row of evidence) {
      const continuity = metadata.get(String(row.runId))?.continuity;
      const bound = continuity && typeof continuity === "object" && !Array.isArray(continuity)
        ? continuity as Record<string, unknown> : {};
      if (["adoptionKeyHash", "wrapperNonce", "processBirthId", "executableSha256"]
        .some((field) => (bound[field] ?? undefined) !== (row[field] ?? undefined))) throw new MachineControlError(
        "machine_activation_run_evidence_conflict", 409,
        "Run challenge evidence does not match its Hub execution binding");
    }
  }

  private async activationCommand(tx: DatabaseTransaction, context: {
    input: Record<string, unknown>; action: string; current: QueryResultRow; daemonId: string;
    ownerUserId: string; machineId: string; hostId: string; commandId: string;
    connectionEpoch?: number; payload: Record<string, unknown>; at: string;
  }): Promise<Record<string, unknown>> {
    const liveRunIds = await this.liveRunIds(tx, context);
    if (context.action === "migration_preflight") return {
      empty: liveRunIds.length === 0, connectionEpoch: Number(context.current.connection_epoch), liveRunIds,
    };
    const control = (activation: Record<string, unknown>, daemonRow = context.current) => ({
      daemon: daemon(daemonRow), connectionEpoch: activation.connectionEpoch, activation,
      audit: { commandId: context.commandId, action: context.action, at: context.at, persisted: false },
    });
    if (context.action === "migration_fence" && liveRunIds.length > 0) return {
      empty: false, connectionEpoch: Number(context.current.connection_epoch), liveRunIds,
    };
    if (["migration_fence", "recover_connect", "activation_begin"].includes(context.action)) {
      const source = context.action === "recover_connect"
        ? record(context.input.activation, "activation") : context.payload;
      const mode = context.action === "recover_connect" ? source.mode : undefined;
      if (context.action === "recover_connect" && mode !== "recovering" && mode !== "rollback") {
        throw new MachineControlError("machine_activation_invalid", 400,
          "Machine Daemon recovery connect requires recovering mode");
      }
      const sourceEpoch = integer(source.sourceConnectionEpoch, "sourceConnectionEpoch", 1);
      if (context.action === "activation_begin" && sourceEpoch !== context.connectionEpoch) {
        throw new MachineControlError("machine_activation_source_epoch_mismatch", 409,
          "Machine activation must fence the caller's exact live epoch");
      }
      const row = await this.beginActivation(tx, { daemon: context.current, daemonId: context.daemonId,
        transactionId: text(source.transactionId, "transactionId", 200),
        transactionNonce: text(source.transactionNonce, "transactionNonce", 512),
        artifactSha256: text(source.artifactSha256, "artifactSha256", 64), sourceConnectionEpoch: sourceEpoch,
        expectedRunIds: liveRunIds, rollback: mode === "rollback", at: context.at });
      const receipt = activationReceipt(row);
      if (context.action === "migration_fence") return {
        empty: true, connectionEpoch: sourceEpoch, liveRunIds, activation: receipt,
      };
      return control(receipt);
    }
    const row = await this.activation(tx, context.daemonId);
    if (!row || row.transaction_id !== context.payload.transactionId ||
        row.artifact_sha256 !== context.payload.artifactSha256 ||
        Number(row.provisional_connection_epoch) !== context.connectionEpoch) throw new MachineControlError(
      "machine_activation_identity_mismatch", 409,
      "Machine Daemon activation conflicts with authoritative state");
    if (context.action === "activation_prepare") {
      const expected = activationRunIds(context.payload.expectedRunIds, "expectedRunIds");
      const adopted = activationRunIds(context.payload.adoptedRunIds, "adoptedRunIds");
      const terminal = activationRunIds(context.payload.naturalTerminalRunIds, "naturalTerminalRunIds");
      if (!fullDigest(context.payload.runSetDigest) ||
          !sameSet(expected, [...adopted, ...terminal]) || adopted.some((id) => terminal.includes(id)) ||
          !sameSet(expected, (row.expected_run_ids_json as unknown[]).map(String)) ||
          context.payload.runSetDigest !== row.expected_run_set_digest) throw new MachineControlError(
        "machine_activation_run_accounting_incomplete", 400,
        "Machine Daemon activation evidence is invalid");
      await this.assertRunEvidence(tx, { ...context, adoptedRunIds: adopted,
        naturalTerminalRunIds: terminal, adoptedRuns: context.payload.adoptedRuns });
      if (row.phase === "activation_prepared" && row.run_set_digest === context.payload.runSetDigest) {
        return control(activationReceipt(row));
      }
      if (row.phase !== "recovering") throw new MachineControlError(
        "machine_activation_phase_conflict", 409,
        "Machine Daemon activation conflicts with authoritative state");
      const receiptId = `prepared:${String(row.transaction_id)}:${String(context.payload.runSetDigest)}`;
      const updated = (await tx.query<QueryResultRow>({ name: "machine_activation_prepare_v1", text: `UPDATE
        data.machine_daemon_activations SET phase='activation_prepared',run_set_digest=$1,
        prepared_receipt_id=$2,version=version+1,updated_at=$3 WHERE daemon_id=$4 AND version=$5 RETURNING *`,
      values: [context.payload.runSetDigest, receiptId, context.at, context.daemonId, row.version], maxRows: 1 }))[0]!;
      return control(activationReceipt(updated, receiptId));
    }
    const requested = text(context.payload.phase, "phase", 32);
    if (!["active_fenced", "active", "stable_granted", "abort"].includes(requested)) {
      throw new MachineControlError("machine_activation_invalid", 400,
        "Machine Daemon activation evidence is invalid");
    }
    const next = requested === "abort" ? "aborted" : requested;
    if (row.phase === next) return control(activationReceipt(row));
    const expectedPhase = { active_fenced: "activation_prepared", active: "active_fenced",
      stable_granted: "active", abort: "recovering" }[requested];
    if (row.phase !== expectedPhase) throw new MachineControlError(
      "machine_activation_phase_conflict", 409,
      "Machine Daemon activation conflicts with authoritative state");
    let updatedDaemon = context.current;
    if (next === "active_fenced") updatedDaemon = (await tx.query<QueryResultRow>({
      name: "machine_activation_fence_daemon_v1", text: `UPDATE data.machine_daemons SET
        connection_epoch=$1,status='online',version=version+1,updated_at=$2
        WHERE daemon_id=$3 AND connection_epoch=$4 RETURNING *`, values: [row.provisional_connection_epoch,
      context.at, context.daemonId, row.source_connection_epoch], maxRows: 1 }))[0]!;
    if (next === "active_fenced" && !updatedDaemon) throw new MachineControlError(
      "machine_activation_source_epoch_mismatch", 409,
      "Machine Daemon activation conflicts with authoritative state");
    const receiptId = `${next}:${String(row.transaction_id)}`;
    const receiptColumn = next === "active_fenced" ? "active_fenced_receipt_id"
      : next === "active" ? "active_receipt_id" : null;
    const updated = (await tx.query<QueryResultRow>({ name: "machine_activation_advance_v1", text: `UPDATE
      data.machine_daemon_activations SET phase=$1,${receiptColumn ? `${receiptColumn}=$2,` : ""}
      version=version+1,updated_at=$${receiptColumn ? "3" : "2"}
      WHERE daemon_id=$${receiptColumn ? "4" : "3"} AND version=$${receiptColumn ? "5" : "4"} RETURNING *`,
    values: receiptColumn
      ? [next, receiptId, context.at, context.daemonId, row.version]
      : [next, context.at, context.daemonId, row.version], maxRows: 1 }))[0]!;
    return control(activationReceipt(updated, receiptId), updatedDaemon);
  }

  private async commitDaemon(tx: DatabaseTransaction, input: { action: string; current?: QueryResultRow;
    daemonId: string; ownerUserId: string; ownerEmail: string; machineId: string; hostId: string;
    input: Record<string, unknown>; at: string }) {
    const status = input.action === "connect" || input.action === "confirm-online" ? "online"
      : input.action === "unregister" || input.action === "failed-deliver" ? "offline"
      : input.current ? String(input.current.status) : "enrolled";
    const projectsReachability = input.action === "connect" || input.action === "confirm-online" ||
      input.action === "unregister" || input.action === "failed-deliver" || input.action === "enroll";
    if (input.current && !projectsReachability) return input.current;
    // Reachability-only transitions (`unregister`, `failed-deliver`, `confirm-online`) lock the daemon
    // row without `metadata_json` (`DAEMON_RECORD_ACTIONS`). Ignoring caller-supplied metadata and
    // capabilities keeps the SQL update from replacing stored `harnesses`, `machineResources`,
    // `opencodeSignedInAt`, or `cliUpdate` with stale handshake metadata.
    const updatesMetadata = !input.current || input.action === "enroll" || input.action === "connect";
    const capabilities = updatesMetadata && Array.isArray(input.input.capabilities) ? input.input.capabilities : [];
    const body: Record<string, unknown> = updatesMetadata && input.input.metadata &&
      typeof input.input.metadata === "object" && !Array.isArray(input.input.metadata)
      ? { ...input.input.metadata as Record<string, unknown> } : {};
    // Connect metadata carries the daemon's cached inventory; keep only its validated shape,
    // and preserve a stored inventory of the same or newer capture (which may include folded
    // per-harness action updates) and resource snapshot when a fresh connect omits or replays them.
    const existingMetadata = input.current?.metadata_json && typeof input.current.metadata_json === "object" &&
      !Array.isArray(input.current.metadata_json) ? input.current.metadata_json as Record<string, unknown> : undefined;
    // A remote account change is recorded by the Hub on completion. A
    // reconnect can neither manufacture it nor restore pre-login catalogs.
    delete body.opencodeSignedInAt;
    if (existingMetadata?.opencodeSignedInAt && Object.keys(body).length > 0) {
      body.opencodeSignedInAt = existingMetadata.opencodeSignedInAt;
    }
    const existingHarnesses = parseHarnessInventory(existingMetadata?.harnesses);
    if (body.harnesses !== undefined) {
      const harnesses = parseHarnessInventory(body.harnesses);
      if (harnesses) {
        body.harnesses = existingHarnesses && Date.parse(existingHarnesses.capturedAt) >= Date.parse(harnesses.capturedAt)
          ? existingHarnesses
          : harnesses;
      } else if (existingHarnesses) {
        body.harnesses = existingHarnesses;
      } else {
        delete body.harnesses;
      }
    } else if (existingHarnesses && Object.keys(body).length > 0) {
      body.harnesses = existingHarnesses;
    }
    if (body.machineResources === undefined && existingMetadata?.machineResources !== undefined &&
      Object.keys(body).length > 0) {
      body.machineResources = existingMetadata.machineResources;
    }
    const observedHostname = input.input.hostname ?? input.input.hostName ?? input.hostId;
    const hostName = typeof observedHostname === "string" && observedHostname.trim()
      ? text(observedHostname, "hostname", 160) : null;
    const displayName = typeof input.input.displayName === "string" && input.input.displayName.trim()
      ? input.input.displayName.trim() : null;
    if (input.action === "enroll" || input.action === "connect") await ensureMachineName(tx, {
      ownerUserId: input.ownerUserId, machineId: input.machineId, hostName, hostId: input.hostId,
      parentMachineId: (body as Record<string, unknown>).parentMachineId });
    if (input.current) {
      // An offline daemon stays offline since the moment it went offline: a
      // repeated unregister or failed delivery does not move that moment, which
      // is when a launch stops waiting for the daemon to reconnect.
      // Each new connection replaces its advertised capabilities, even if empty.
      const rows = await tx.query<QueryResultRow>({ name: "machine_control_daemon_update_v3", text: `UPDATE
        data.machine_daemons SET owner_email=$1,hostname=COALESCE($2,hostname),
        display_name=COALESCE($3,display_name),status=$4,
        capabilities_json=COALESCE($5::jsonb,capabilities_json),
        metadata_json=CASE WHEN $6::jsonb<>'{}'::jsonb THEN $6::jsonb ELSE metadata_json END,
        connection_epoch=connection_epoch+$7,version=version+1,
        updated_at=CASE WHEN status='offline' AND $4='offline' THEN updated_at ELSE $8 END
        WHERE daemon_id=$9 RETURNING *`, values: [input.ownerEmail, hostName, displayName, status,
      input.action === "connect" || capabilities.length ? JSON.stringify(capabilities) : null,
      JSON.stringify(hostnameMetadata(body)), input.action === "connect" ? 1 : 0,
      input.at, input.daemonId], maxRows: 1 });
      return rows[0]!;
    }
    const rows = await tx.query<QueryResultRow>({ name: "machine_control_daemon_create_v2", text: `INSERT INTO
      data.machine_daemons (daemon_id,owner_user_id,owner_email,machine_id,hostname,
      display_name,status,capabilities_json,metadata_json,connection_epoch,version,created_at,updated_at)
      VALUES ($1,$2,$3,$4,NULLIF($5,''),$6,$7,$8::jsonb,$9::jsonb,$10,1,$11,$11) RETURNING *`,
    values: [input.daemonId, input.ownerUserId, input.ownerEmail, input.machineId, hostName,
      displayName, status, JSON.stringify(capabilities), JSON.stringify(hostnameMetadata(body)),
      input.action === "connect" ? 1 : 0, input.at], maxRows: 1 });
    return rows[0]!;
  }

  /** Stores one command for a daemon. A fresh quota read of one target that a
   * read already under way on the same live connection will answer after its
   * `readAfter` is not stored again: the caller joins that read. */
  private async issue(tx: DatabaseTransaction, input: Record<string, unknown>, ownerUserId: string,
    machineId: string, hostId: string, payload: Record<string, unknown>, at: string): Promise<{ coalescedInto?: string }> {
    const controlId = text(input.controlId, "controlId", 200);
    const commandType = text(input.commandType, "commandType", 32);
    if (!COMMAND_TYPES.has(commandType) || payload.requestId !== controlId) throw new MachineControlError(
      "invalid_machine_command", 400, "Machine command payload does not match its control id");
    if (commandType === "quota_probe") {
      let probe: ReturnType<typeof parseRoutingQuotaProbeRequest>;
      // A read that checks a refusal names the reading it must be newer than;
      // the Hub keeps it beside the probe and never sends it to the daemon.
      const readAfter = typeof payload.readAfter === "string" ? Date.parse(payload.readAfter) : NaN;
      try {
        probe = parseRoutingQuotaProbeRequest(payload.probe);
        if (payload.type !== "machine_quota_probe" || probe.requestId !== controlId ||
            Object.keys(payload).some(key => !["type", "requestId", "probe", "readAfter"].includes(key)) ||
            payload.readAfter !== undefined && (probe.fresh !== true || !Number.isFinite(readAfter))) {
          throw new Error("Invalid quota probe envelope");
        }
        // A fresh read locks the daemon so concurrent askers of one target
        // either join one read or store one; a plain read only shares.
        const current = await tx.query({ name: probe.fresh ? "machine_quota_probe_epoch_lock_v1"
          : "machine_quota_probe_epoch_v3", text: `SELECT 1
          FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2
            AND status='online' AND connection_epoch=$3
            AND capabilities_json ? 'machine_quota_probe_v2' ${probe.fresh ? "FOR UPDATE" : "FOR SHARE"}`,
        values: [ownerUserId, machineId, probe.connectionEpoch], maxRows: 1 });
        if (!current[0]) throw new Error("Quota probe daemon unavailable");
      } catch {
        throw new MachineControlError("invalid_quota_probe", 409, "Quota probe requires the exact capable online daemon");
      }
      if (probe.fresh && probe.targets.length === 1 && Number.isFinite(readAfter)) {
        const [joined] = await tx.query<QueryResultRow>({ name: "machine_quota_probe_join_v1", text: `SELECT command_id
          FROM data.machine_daemon_commands WHERE owner_user_id=$1 AND machine_id=$2 AND hostname=$3
            AND command_type='quota_probe' AND status IN ('pending','leased') AND expires_at>$4::timestamptz
            AND created_at>$5::timestamptz AND payload_json->'probe'->>'fresh'='true'
            AND payload_json->'probe'->>'connectionEpoch'=$6
            AND payload_json->'probe'->'targets' @> jsonb_build_array(jsonb_build_object('targetId',$7::text))
          ORDER BY created_at DESC LIMIT 1`,
        values: [ownerUserId, machineId, hostId, at, new Date(readAfter).toISOString(), String(probe.connectionEpoch),
          probe.targets[0]!.targetId], maxRows: 1 });
        if (joined) return { coalescedInto: String(joined.command_id) };
      }
    }
    if (commandType === "harness_action") {
      try {
        const action = parseHarnessActionRequest(payload);
        if (payload.type !== "machine_harness_action" || action.requestId !== controlId ||
            Object.keys(payload).some(key => !["type", "requestId", "presetId", "action", "code"].includes(key)) ||
            !harnessActionAvailable(agentPresetById(action.presetId)?.management, action.action)) {
          throw new Error("Invalid harness action envelope");
        }
      } catch {
        throw new MachineControlError("invalid_harness_action", 400, "Harness action names an unknown preset or action");
      }
      const harnessCapabilityChecks: Array<[boolean, string, string, string]> = [
        [payload.presetId === "cursor" && payload.action === "update", "machine_harness_cursor_launcher_v2",
          MACHINE_HARNESS_CURSOR_LAUNCHER_CAPABILITY, "Update this machine's daemon before updating Cursor"],
        [payload.action === "uninstall", "machine_harness_uninstall_v2",
          MACHINE_HARNESS_UNINSTALL_CAPABILITY, "Update this machine's daemon before uninstalling harnesses"],
        [payload.action === "login_start_account", "machine_harness_login_account_v1",
          MACHINE_HARNESS_LOGIN_ACCOUNT_CAPABILITY, "Update this machine's daemon to connect the harness account"],
        [HARNESS_LOGIN_ACTIONS.includes(payload.action as never), "machine_harness_login_v1",
          MACHINE_HARNESS_LOGIN_CAPABILITY, "Update this machine's daemon before signing in to harnesses from here"],
        [payload.action === "logout", "machine_harness_logout_v1",
          MACHINE_HARNESS_LOGOUT_CAPABILITY, "Update this machine's daemon before signing out harnesses from here"],
        [HARNESS_QUOTA_ACCESS_ACTIONS.includes(payload.action as never), "machine_harness_quota_access_v1",
          MACHINE_HARNESS_QUOTA_ACCESS_CAPABILITY, "Update this machine's daemon before allowing it to read a harness's sign-in for its quota"],
        [payload.action === "quota_reset", "machine_harness_quota_reset_v1",
          MACHINE_HARNESS_QUOTA_RESET_CAPABILITY, "Update this machine's daemon before resetting quota from here"],
        [payload.action === "check", "machine_harness_check_v1",
          MACHINE_HARNESS_CHECK_CAPABILITY, "Update this machine's daemon before checking a harness's sign-in from here"],
        [payload.action === "release", "machine_harness_release_v1",
          MACHINE_HARNESS_RELEASE_CAPABILITY, "This machine's daemon cannot receive harness releases yet"],
        [true, "machine_harness_action_daemon_v2",
          MACHINE_HARNESS_ACTION_CAPABILITY, "The Machine is offline or its xMatrix daemon cannot manage harnesses yet"],
      ];
      for (const [needed, name, capability, message] of harnessCapabilityChecks) {
        if (needed) await requireOnlineDaemonCapability(tx, ownerUserId, machineId, name, capability, "harness_action_unavailable", message);
      }
    }
    if (commandType === "text_task") {
      try {
        const task = parseTextTaskRequest(payload);
        if (payload.type !== "machine_text_task" || task.requestId !== controlId ||
            Object.keys(payload).some(key => !["type", "requestId", "presetId", "instruction", "input", "model", "effort"].includes(key))) {
          throw new Error("Invalid text task envelope");
        }
      } catch {
        throw new MachineControlError("invalid_text_task", 400, "Text task is invalid");
      }
      await requireOnlineDaemonCapability(tx, ownerUserId, machineId, "machine_text_task_daemon_v1",
        MACHINE_TEXT_TASK_CAPABILITY, "text_task_unavailable",
        "The Machine is offline or its xMatrix daemon cannot take text tasks yet");
    }
    if (commandType === "sleep") {
      if (payload.type !== "machine_sleep_agent" ||
          !["runId", "executionKey", "instanceId"].every(key => typeof payload[key] === "string" && String(payload[key]).trim()) ||
          !Number.isSafeInteger(payload.idleForMillis) || Number(payload.idleForMillis) < 0 ||
          Object.keys(payload).some(key =>
            !["type", "requestId", "runId", "executionKey", "instanceId", "idleForMillis"].includes(key))) {
        throw new MachineControlError("invalid_sleep_command", 400, "Sleep command is invalid");
      }
      await requireOnlineDaemonCapability(tx, ownerUserId, machineId, "machine_sleep_daemon_v1",
        MACHINE_SLEEP_CAPABILITY, "sleep_unavailable",
        "The Machine is offline or its xMatrix daemon does not sleep Runs on the Hub's word yet");
    }
    if (commandType === "log_excerpt") {
      try {
        const request = parseLogExcerptRequest(payload);
        if (payload.type !== "machine_log_excerpt" || request.requestId !== controlId ||
            Object.keys(payload).some(key => !["type", "requestId"].includes(key))) {
          throw new Error("Invalid log excerpt envelope");
        }
      } catch {
        throw new MachineControlError("invalid_log_excerpt", 400, "Log excerpt request is invalid");
      }
      await requireOnlineDaemonCapability(tx, ownerUserId, machineId, "machine_log_excerpt_daemon_v1",
        MACHINE_LOG_EXCERPT_CAPABILITY, "log_excerpt_unavailable",
        "Update this machine's xMatrix daemon before reading its logs from here");
    }
    if (commandType === "codex_voice") {
      try {
        const request = parseCodexVoiceRequest(payload);
        if (payload.type !== "machine_codex_voice" || request.requestId !== controlId ||
            Object.keys(payload).some(key => !["type", "requestId", "sessionId", "action", "sdpOffer", "voice", "instructions", "brainInstructions", "dynamicTools", "initialItems", "role", "callId", "success", "text", "afterSeq", "waitMs"].includes(key))) {
          throw new Error("Invalid Codex voice envelope");
        }
      } catch {
        throw new MachineControlError("invalid_codex_voice", 400, "Codex voice request is invalid");
      }
      await requireOnlineDaemonCapability(tx, ownerUserId, machineId, "machine_codex_voice_daemon_v1",
        MACHINE_CODEX_VOICE_CAPABILITY, "codex_voice_unavailable",
        "Update this machine's xMatrix daemon before starting Codex voice");
    }
    if (commandType === "worktree_action") {
      try {
        const action = parseWorktreeActionRequest(payload);
        if (payload.type !== "machine_worktree_action" || action.requestId !== controlId ||
            Object.keys(payload).some(key => !["type", "requestId", "action", "paths"].includes(key))) {
          throw new Error("Invalid worktree action envelope");
        }
      } catch {
        throw new MachineControlError("invalid_worktree_action", 400, "Worktree action is invalid");
      }
      await requireOnlineDaemonCapability(tx, ownerUserId, machineId, "machine_worktree_action_daemon_v1",
        MACHINE_WORKTREE_ACTION_CAPABILITY, "worktree_action_unavailable",
        "The Machine is offline or its xMatrix daemon cannot manage worktrees yet");
    }
    if (commandType === "recover_reply") {
      for (const field of ["runId", "instanceId", "executionKey", "channelId", "executionId"]) text(payload[field], `payload.${field}`, 300);
      if (Object.keys(payload).some(key => !["type", "requestId", "runId", "instanceId", "executionKey", "channelId", "executionId", "messageId", "relayLease"].includes(key))) {
        throw new MachineControlError("invalid_machine_command", 400, "Recovery command has unsupported fields");
      }
      if (payload.type !== "machine_recover_reply") throw new MachineControlError("invalid_machine_command", 400, "Recovery command type is invalid");
    }
    if (commandType === "spawn") {
      text(payload.spaceId, "payload.spaceId", 300);
      text(payload.channelId, "payload.channelId", 180);
      await requireChannelCapability(tx, { capability: "machine_new_work",
        channelId: String(payload.channelId), spaceId: String(payload.spaceId),
        principal: { kind: "user", id: ownerUserId }, error: channelCapabilityError });
    }
    const rows = await tx.query({ name: "machine_control_issue_v1", text: `INSERT INTO
      data.machine_daemon_commands
      (command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,attempts,
       lease_until,result_json,version,created_at,updated_at,lease_owner,lease_generation,
       available_at,expires_at,completed_at)
      VALUES ($1,$2,$3,$4,$5,$6::jsonb,'pending',0,NULL,NULL,1,$7,$7,NULL,0,$7,$8,NULL)
      ON CONFLICT (command_id) DO NOTHING RETURNING command_id`, values: [controlId, ownerUserId,
      machineId, hostId, commandType, JSON.stringify(payload), at,
      new Date(Date.parse(at) + (commandType === "quota_probe" ? QUOTA_PROBE_WINDOW_MS
        : commandType === "harness_action" ? HARNESS_ACTION_CLAIM_TTL_MS
          : commandType === "worktree_action" ? WORKTREE_ACTION_CLAIM_TTL_MS
            : commandType === "text_task" ? TEXT_TASK_CLAIM_TTL_MS
              : commandType === "log_excerpt" ? LOG_EXCERPT_CLAIM_TTL_MS
                : commandType === "codex_voice" ? CODEX_VOICE_CLAIM_TTL_MS : COMMAND_TTL_MS)).toISOString()], maxRows: 1 });
    if (!rows[0]) throw new MachineControlError("machine_command_exists", 409,
      "Machine command already exists");
    if (commandType === "spawn" || commandType === "stop" &&
        typeof payload.channelId === "string" && payload.channelId.trim()) {
      const runId = text(payload.runId, "payload.runId", 300);
      const channelId = text(payload.channelId, "payload.channelId", 180);
      const executionKey = commandType === "spawn"
        ? text(payload.executionKey, "payload.executionKey", 200)
        : typeof payload.executionKey === "string" && payload.executionKey.trim()
          ? text(payload.executionKey, "payload.executionKey", 200)
          : controlId;
      const routes = await tx.query({ name: "machine_control_run_route_v2", text: `INSERT INTO
        data.machine_run_routes
        (run_id,owner_user_id,machine_id,hostname,channel_id,execution_key,created_at,updated_at,terminal_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$7,NULL) ON CONFLICT (run_id) DO UPDATE SET
        updated_at=EXCLUDED.updated_at WHERE data.machine_run_routes.owner_user_id=EXCLUDED.owner_user_id
        AND data.machine_run_routes.machine_id=EXCLUDED.machine_id
        AND data.machine_run_routes.channel_id=EXCLUDED.channel_id
        AND ($8::boolean=FALSE OR data.machine_run_routes.execution_key=EXCLUDED.execution_key)
        RETURNING run_id`, values: [runId, ownerUserId, machineId, hostId, channelId, executionKey,
        at, commandType === "spawn"], maxRows: 1 });
      if (!routes[0]) throw new MachineControlError("run_route_conflict", 409,
        "Run route is already bound to another Machine target");
    }
    return {};
  }

  private async issueBatch(tx: DatabaseTransaction, input: Record<string, unknown>, ownerUserId: string,
    machineId: string, hostId: string, at: string,
    inlineLease?: { connectionEpoch: number; leaseMs: number }): Promise<{
      commands: Record<string, unknown>[];
      claimedCommands: Record<string, unknown>[];
    }> {
    if (!Array.isArray(input.commands) || input.commands.length < 1 || input.commands.length > 100) {
      throw new MachineControlError("invalid_machine_command", 400,
        "Machine command batch must contain one to 100 commands");
    }
    const commands = input.commands.map((value, index) => {
      const command = record(value, `commands[${index}]`);
      const controlId = text(command.controlId, `commands[${index}].controlId`, 200);
      const commandType = text(command.commandType, `commands[${index}].commandType`, 32);
      const payload = record(command.payload, `commands[${index}].payload`);
      if (commandType !== "spawn" || payload.requestId !== controlId) throw new MachineControlError(
        "invalid_machine_command", 400, "Batch publication accepts exact spawn commands only");
      // A spawn may be given a shorter life than the default (a launch that
      // waits a bounded time for its daemon to reconnect); never a longer one.
      const expiresAt = command.expiresAt === undefined ? undefined
        : typeof command.expiresAt === "string" && Number.isFinite(Date.parse(command.expiresAt))
          ? new Date(command.expiresAt).toISOString() : (() => { throw new MachineControlError(
            "invalid_machine_command", 400, `commands[${index}].expiresAt is invalid`); })();
      return { controlId, commandType, payload, expiresAt,
        spaceId: text(payload.spaceId, "payload.spaceId", 300),
        runId: text(payload.runId, "payload.runId", 300),
        channelId: text(payload.channelId, "payload.channelId", 180),
        executionKey: text(payload.executionKey, "payload.executionKey", 200) };
    });
    if (new Set(commands.map((command) => command.controlId)).size !== commands.length ||
        new Set(commands.map((command) => command.runId)).size !== commands.length) {
      throw new MachineControlError("invalid_machine_command", 400,
        "Machine command batch contains duplicate identities");
    }
    const encoded = commands.map((command) => ({ command_id: command.controlId,
      command_type: command.commandType, payload: command.payload, run_id: command.runId,
      channel_id: command.channelId, execution_key: command.executionKey, expires_at: command.expiresAt ?? null }));
    const authorized = await tx.query<QueryResultRow>({ name: "machine_control_issue_batch_channels_v3",
      text: `SELECT c.channel_id FROM data.channels c
        JOIN jsonb_to_recordset($1::jsonb) AS requested(channel_id text,space_id text)
          ON requested.channel_id=c.channel_id AND requested.space_id=c.space_id
        WHERE ${channelCapabilityPredicate({ capability: "machine_new_work", channelAlias: "c",
          principalKindSql: "'user'", principalIdSql: "$2" })}
        ORDER BY c.channel_id FOR SHARE OF c`,
      values: [JSON.stringify(commands.map(({ channelId, spaceId }) => ({
        channel_id: channelId, space_id: spaceId,
      }))), ownerUserId], maxRows: commands.length });
    if (new Set(authorized.map((row) => String(row.channel_id))).size !==
        new Set(commands.map((command) => command.channelId)).size) {
      throw new MachineControlError("channel_not_found", 404, "Channel not found");
    }
    const expiresAt = new Date(Date.parse(at) + COMMAND_TTL_MS).toISOString();
    const canInlineLease = Boolean(inlineLease && commands.length <= 5 &&
      commands.every((command) => !command.expiresAt || Date.parse(command.expiresAt) > Date.parse(at)));
    const leaseOwner = canInlineLease
      ? `machine-daemon:${ownerUserId}:${machineId}:epoch:${inlineLease!.connectionEpoch}`
      : "";
    const inserted = canInlineLease
      ? await tx.query<QueryResultRow>({ name: "machine_control_issue_batch_leased_v1", text: `INSERT INTO
          data.machine_daemon_commands
          (command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,attempts,
           lease_until,result_json,version,created_at,updated_at,lease_owner,lease_generation,
           available_at,expires_at,completed_at)
        SELECT x.command_id,$2,$3,$4,x.command_type,x.payload,'leased',1,
          clock_timestamp()+($8::integer*interval '1 millisecond'),NULL,2,$5,clock_timestamp(),$7,1,$5,
          LEAST(COALESCE(x.expires_at,$6::timestamptz),$6::timestamptz),NULL
        FROM jsonb_to_recordset($1::jsonb)
          AS x(command_id text,command_type text,payload jsonb,run_id text,channel_id text,execution_key text,expires_at timestamptz)
        ON CONFLICT (command_id) DO NOTHING
        RETURNING command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,result_json,
          created_at,version,lease_generation,lease_until`,
      values: [JSON.stringify(encoded), ownerUserId, machineId, hostId, at, expiresAt, leaseOwner, inlineLease!.leaseMs],
      maxRows: commands.length })
      : await tx.query<QueryResultRow>({ name: "machine_control_issue_batch_v2", text: `INSERT INTO
          data.machine_daemon_commands
          (command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,attempts,
           lease_until,result_json,version,created_at,updated_at,lease_owner,lease_generation,
           available_at,expires_at,completed_at)
        SELECT x.command_id,$2,$3,$4,x.command_type,x.payload,'pending',0,NULL,NULL,1,$5,$5,NULL,0,$5,
          LEAST(COALESCE(x.expires_at,$6::timestamptz),$6::timestamptz),NULL
        FROM jsonb_to_recordset($1::jsonb)
          AS x(command_id text,command_type text,payload jsonb,run_id text,channel_id text,execution_key text,expires_at timestamptz)
        ON CONFLICT (command_id) DO NOTHING RETURNING command_id`,
      values: [JSON.stringify(encoded), ownerUserId, machineId, hostId, at, expiresAt],
      maxRows: commands.length });
    const insertedIds = new Set(inserted.map((row) => String(row.command_id)));
    const sortedInserted = canInlineLease
      ? [...inserted].sort((left, right) => {
        const a = String(left.command_id);
        const b = String(right.command_id);
        return a < b ? -1 : a > b ? 1 : 0;
      })
      : [];
    const rows = canInlineLease && inserted.length === commands.length
      ? sortedInserted
      : await tx.query<QueryResultRow>({ name: "machine_control_issue_batch_read_v1", text: `SELECT
          command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,result_json,created_at
        FROM data.machine_daemon_commands WHERE command_id=ANY($1::text[]) ORDER BY command_id`,
      values: [commands.map((command) => command.controlId)], maxRows: commands.length });
    if (rows.length !== commands.length) throw new MachineControlError(
      "machine_command_batch_incomplete", 500, "Machine command batch did not persist completely");
    if (!canInlineLease || inserted.length !== commands.length) {
      const expected = new Map(commands.map((command) => [command.controlId, command]));
      for (const row of rows) {
        const command = expected.get(String(row.command_id));
        if (!command || row.owner_user_id !== ownerUserId || row.machine_id !== machineId ||
            row.command_type !== command.commandType ||
            stable(row.payload_json) !== stable(command.payload)) throw new MachineControlError(
          "idempotency_mismatch", 409, "Existing Machine command differs from batch publication");
      }
    }
    const routeRows = await tx.query<QueryResultRow>({ name: "machine_control_run_routes_batch_v2", text: `INSERT INTO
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
      RETURNING run_id`, values: [JSON.stringify(encoded), ownerUserId, machineId, hostId, at],
    maxRows: commands.length });
    if (routeRows.length !== commands.length) throw new MachineControlError(
      "run_route_conflict", 409, "A Run route is already bound to another Machine target");
    const claimedCommands = sortedInserted.map((row) => {
      const relayLease = {
        leaseOwner,
        leaseGeneration: Number(row.lease_generation),
        entityVersion: Number(row.version),
        daemonEpoch: inlineLease!.connectionEpoch,
      };
      return {
        controlId: String(row.command_id),
        commandType: String(row.command_type),
        payload: { ...(row.payload_json as Record<string, unknown>), relayLease },
        leaseUntil: new Date(row.lease_until as string | Date).toISOString(),
        ...relayLease,
      };
    });
    return {
      commands: rows.map((row) => ({ controlId: String(row.command_id), status: String(row.status),
        ...(row.result_json && typeof row.result_json === "object"
          ? { result: row.result_json as Record<string, unknown> } : {}),
        createdAt: new Date(row.created_at as string | Date).toISOString(),
        reused: !insertedIds.has(String(row.command_id)) })),
      claimedCommands,
    };
  }

  private async failUnansweredCommands(
    tx: DatabaseTransaction,
    current: QueryResultRow,
    connectionEpoch: number,
  ): Promise<string[]> {
    // `unanswered` tells this verdict from a failure the daemon reported: placement reads it
    // (machineUnansweredAtSql), and whoever issued the command answers for a silent machine.
    const silent = await tx.query<QueryResultRow>({ name: "machine_control_unanswered_fail_v2", text: `WITH silent AS (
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
    values: [current.owner_user_id, current.machine_id, UNANSWERED_FAILURE, MAX_UNANSWERED_DELIVERIES,
      machineNotAnsweringDetail(MAX_UNANSWERED_SPAWN_DELIVERIES), MAX_UNANSWERED_SPAWN_DELIVERIES],
    maxRows: UNANSWERED_FAIL_LIMIT });
    // A daemon that fails a spawn reports it, and that report is what tells the
    // Channel, hands an \`@auto\` summon to the next Agent and trips the start
    // breaker. A silent machine reports nothing, so its Launch's report is
    // recorded here, with the verdict, for the coordinator to finalize. A
    // reborn or wake has no Launch: its intent reads this command's failure.
    const unansweredRunChannelIds = new Set<string>();
    for (const row of silent) {
      const issued = row.payload_json as Record<string, unknown>;
      const { runId, channelId, launchId } = issued;
      if (row.command_type !== "spawn" || typeof launchId !== "string" || typeof runId !== "string" || !runId ||
          typeof channelId !== "string" || !channelId) continue;
      await recordMachineRunTerminalReport(tx, {
        runId, eventType: "machine_spawn_result", ownerUserId: String(current.owner_user_id),
        ownerEmail: String(current.owner_email), machineId: String(current.machine_id),
        hostId: typeof current.hostname === "string" ? current.hostname : "", channelId, connectionEpoch,
        requestId: String(row.command_id),
        payload: { type: "machine_spawn_result", requestId: String(row.command_id), runId, channelId, launchId,
          ...(typeof issued.executionKey === "string" ? { executionKey: issued.executionKey } : {}),
          ...(typeof issued.instanceId === "string" ? { instanceId: issued.instanceId } : {}),
          ok: false, unanswered: true, error: machineNotAnsweringDetail(MAX_UNANSWERED_SPAWN_DELIVERIES) },
      });
      unansweredRunChannelIds.add(channelId);
    }
    return [...unansweredRunChannelIds];
  }

  private async claim(tx: DatabaseTransaction, input: Record<string, unknown>, current: QueryResultRow,
    connectionEpoch: number, at: string) {
    const types = Array.isArray(input.commandTypes)
      ? input.commandTypes.map((value) => text(value, "commandTypes[]", 32)) : [];
    if (types.some((value) => !COMMAND_TYPES.has(value))) throw new MachineControlError(
      "invalid_machine_command", 400, "Machine claim includes an unknown command type");
    const leaseMs = Math.min(integer(input.leaseMs ?? 30_000, "leaseMs", 1), 60_000);
    const leaseOwner = `machine-daemon:${String(current.owner_user_id)}:${String(current.machine_id)}:epoch:${connectionEpoch}`;
    const unansweredRunChannelIds = await this.failUnansweredCommands(tx, current, connectionEpoch);
    const rows = await tx.query<QueryResultRow>({ name: "machine_control_claim_candidates_v16", text: `SELECT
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
        AND (command.command_type<>'text_task' OR $12::boolean)
        AND (command.command_type<>'sleep' OR $13::boolean)
        AND (command.command_type<>'log_excerpt' OR $17::boolean)
        AND (command.command_type<>'codex_voice' OR $18::boolean)
      ORDER BY command.created_at,command.command_id LIMIT 5
      FOR UPDATE OF command SKIP LOCKED`, values: [current.owner_user_id, current.machine_id, types, Array.isArray(current.capabilities_json) && current.capabilities_json.includes("machine_quota_probe_v2"), String(connectionEpoch), Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_HARNESS_ACTION_CAPABILITY), Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_HARNESS_CURSOR_LAUNCHER_CAPABILITY), Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_HARNESS_UNINSTALL_CAPABILITY), Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_HARNESS_RELEASE_CAPABILITY), Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_HARNESS_LOGIN_CAPABILITY), Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_WORKTREE_ACTION_CAPABILITY), Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_TEXT_TASK_CAPABILITY), Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_SLEEP_CAPABILITY), LEASE_RENEW_SKEW_MS,
        Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_HARNESS_CHECK_CAPABILITY),
        Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_HARNESS_QUOTA_ACCESS_CAPABILITY),
        Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_LOG_EXCERPT_CAPABILITY),
        Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_CODEX_VOICE_CAPABILITY),
        Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_HARNESS_LOGOUT_CAPABILITY),
        Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_HARNESS_QUOTA_RESET_CAPABILITY),
        Array.isArray(current.capabilities_json) && current.capabilities_json.includes(MACHINE_HARNESS_LOGIN_ACCOUNT_CAPABILITY)],
    maxRows: 5 });
    const commands = [];
    for (const row of rows) {
      // Intake may consume part of the probe's twenty-five seconds. Once
      // admitted, its twenty-second daemon read needs its own bounded result
      // window. Neither renewal nor completion extends it, and expired intake
      // is filtered above.
      const updated = await tx.query<QueryResultRow>({ name: "machine_control_claim_v3", text: `UPDATE
        data.machine_daemon_commands SET status='leased',attempts=attempts+1,lease_owner=$1,
        lease_generation=COALESCE(lease_generation,0)+1,
        lease_until=clock_timestamp()+($2::integer*interval '1 millisecond'),
        expires_at=CASE WHEN command_type='quota_probe'
          THEN clock_timestamp()+($5::integer*interval '1 millisecond') ELSE expires_at END,
        version=version+1,updated_at=clock_timestamp()
        WHERE command_id=$3 AND version=$4 AND (expires_at IS NULL OR expires_at>clock_timestamp())
        RETURNING version,lease_generation,lease_until`,
      values: [leaseOwner, leaseMs, row.command_id, row.version, QUOTA_PROBE_WINDOW_MS], maxRows: 1 });
      const lease = updated[0];
      if (!lease) throw new MachineStaleLeaseError("Machine claim lost its compare-and-swap race", "claim.race",
        String(row.command_type));
      const relayLease = { leaseOwner, leaseGeneration: Number(lease.lease_generation),
        entityVersion: Number(lease.version), daemonEpoch: connectionEpoch };
      commands.push({ controlId: row.command_id, commandType: row.command_type,
        payload: { ...(row.payload_json as Record<string, unknown>), relayLease },
        leaseUntil: new Date(lease.lease_until as string | Date).toISOString(),
        ...relayLease });
    }
    return { daemon: daemon(current), connectionEpoch, audit: {
      commandId: input.commandId, action: "claim", at, persisted: false }, commands,
    ...(unansweredRunChannelIds.length ? { unansweredRunChannelIds } : {}) };
  }

  /** Account-deletion fence and daemon row lock, in one round trip. */
  private async lockDaemon(tx: DatabaseTransaction, action: string, daemonId: string, ownerUserId: string) {
    const lean = !DAEMON_RECORD_ACTIONS.has(action);
    const [row] = await tx.query<QueryResultRow>({
      name: lean ? "machine_control_daemon_lock_lean_v3" : "machine_control_daemon_lock_v2",
      text: daemonLockSql(lean), values: [daemonId, ownerUserId], maxRows: 1,
    });
    if (row?.account_deleted === true) throw new MachineControlError(
      "machine_retired", 410, "The owner's account was deleted");
    if (!row || row.daemon_id == null) return undefined;
    const current = { ...row };
    delete current.account_deleted;
    return current;
  }

  /**
   * The stored completion replay and the command row lock, in one round trip.
   * A matching replay answers before the epoch fence (a reconnect may already
   * have advanced it). A digest that does not match is not this request; the
   * locked command, when there is one, is what the completion then decides.
   */
  private async openCompletion(tx: DatabaseTransaction, ownerUserId: string, commandId: string,
    requestDigest: string, controlId: string, machineId: string): Promise<{
    replay: Record<string, unknown> | null; command: QueryResultRow | null;
  }> {
    const [row] = await tx.query<QueryResultRow>({ name: "machine_control_complete_open_v1", text: `WITH replay AS (
      SELECT request_digest, result_json FROM control.scoped_control_command_replays
      WHERE scope_kind=$1 AND scope_id=$2 AND command_id=$3 AND command_kind=$4
        AND expires_at>clock_timestamp()
      LIMIT 1
    ), locked AS MATERIALIZED (
      SELECT * FROM data.machine_daemon_commands
      WHERE command_id=$5 AND owner_user_id=$6 AND machine_id=$7 FOR UPDATE
    )
    SELECT replay.request_digest AS replay_request_digest, replay.result_json AS replay_result_json,
      locked.*, clock_timestamp() AS lease_observed_at,
      locked.lease_until>clock_timestamp()
        AND (locked.command_type<>'quota_probe' OR locked.expires_at>clock_timestamp()) AS lease_live
    FROM (SELECT 1) AS anchor LEFT JOIN replay ON true LEFT JOIN locked ON true`,
    values: ["user", ownerUserId, commandId, "machine-daemon-control", controlId, ownerUserId, machineId],
    maxRows: 1 });
    if (!row) return { replay: null, command: null };
    const digest = row.replay_request_digest;
    const stored = row.replay_result_json;
    const replay = typeof digest === "string" && digest === requestDigest && stored && typeof stored === "object"
      ? { ...stored as Record<string, unknown>, reused: true } : null;
    // A missed left join nulls every command column. command_id is the primary
    // key; command_type is what a partial fixture still carries.
    if (row.command_id == null && row.command_type == null) return { replay, command: null };
    const command = { ...row };
    delete command.replay_request_digest;
    delete command.replay_result_json;
    return { replay, command };
  }

  private async lockCommand(tx: DatabaseTransaction, controlId: string, ownerUserId: string, machineId: string) {
    // Sample the lease clock after locking the row, including when a writer held it.
    const [command] = await tx.query<QueryResultRow>({ name: "machine_control_lease_lock_v4", text: `WITH locked AS MATERIALIZED (
      SELECT * FROM data.machine_daemon_commands WHERE command_id=$1 AND owner_user_id=$2 AND machine_id=$3 FOR UPDATE
    )
    SELECT locked.*, clock_timestamp() AS lease_observed_at,
      lease_until>clock_timestamp() AND (command_type<>'quota_probe' OR expires_at>clock_timestamp()) AS lease_live
    FROM locked`, values: [controlId, ownerUserId, machineId], maxRows: 1 });
    if (!command) throw new MachineControlError("machine_command_not_found", 404,
      "Machine command not found");
    return command;
  }

  /**
   * The exact lease a daemon holds. Renewal and retry need it live in this
   * connection. A result does not: the process it describes already ran, and
   * the lease generation alone fences it. While nobody re-claimed the command
   * its holder may still record how it ended after the lease lapsed or the
   * connection turned over; refusing that left the command to be claimed and
   * run a second time, and whoever waited on it saw nothing for hours.
   */
  private async exactLeased(tx: DatabaseTransaction, input: Record<string, unknown>, ownerUserId: string,
    machineId: string, connectionEpoch: number, action: "renew" | "complete" | "retry",
    fence: "live" | "generation" = "live", lockedCommand?: QueryResultRow) {
    const controlId = text(input.controlId, "controlId", 200);
    const lease = record(input.relayLease, "relayLease");
    const leaseOwner = text(lease.leaseOwner, "relayLease.leaseOwner", 700);
    if (fence === "live" && lease.daemonEpoch !== connectionEpoch) throw new MachineStaleLeaseError(
      "Machine lease belongs to another Daemon epoch", `${action}.epoch`);
    const command = lockedCommand ?? await this.lockCommand(tx, controlId, ownerUserId, machineId);
    let stale = command.status !== "leased" ? "status"
      : command.lease_owner !== leaseOwner ? "owner"
        : Number(command.lease_generation) !== integer(lease.leaseGeneration, "leaseGeneration", 1) ? "generation"
          : Number(command.version) !== integer(lease.entityVersion, "entityVersion", 2) ? "version"
            : fence === "live" && command.lease_live !== true ? "expired" : undefined;
    if (stale === "expired" && command.command_type !== "quota_probe") {
      const millis = (value: unknown) => value instanceof Date ? value.getTime()
        : typeof value === "string" ? Date.parse(value) : NaN;
      const late = millis(command.lease_observed_at) - millis(command.lease_until);
      // Same generation still holds the row. One read round trip past the
      // admission deadline is not a new holder.
      if (late >= 0 && late < LEASE_RENEW_SKEW_MS) stale = undefined;
    }
    if (stale) {
      const timestamps = [command.lease_until, command.updated_at, command.created_at, command.lease_observed_at]
        .map(value => value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : NaN);
      const [until, updated, created, observed] = timestamps as [number, number, number, number];
      const bounded = (ms: number, max = 86_400_000) => Math.min(max, Math.max(0, Math.round(ms)));
      const leaseTiming = stale === "expired" && timestamps.every(Number.isFinite) ? {
        leaseWindowMs: bounded(until-updated, 60_000), leaseExpiredForMs: bounded(observed-until),
        commandAgeMs: bounded(observed-created),
      } : undefined;
      throw new MachineStaleLeaseError("Machine command lease is stale", `${action}.${stale}`,
        String(command.command_type), leaseTiming);
    }
    return { command, controlId, leaseOwner };
  }

  private async renew(tx: DatabaseTransaction, input: Record<string, unknown>, current: QueryResultRow,
    connectionEpoch: number, at: string) {
    const exact = await this.exactLeased(tx, input, String(current.owner_user_id),
      String(current.machine_id), connectionEpoch, "renew");
    if (input.expected !== undefined) {
      const expected = record(input.expected, "expected");
      const issued = record(exact.command.payload_json, "issuedPayload");
      const issuedWorkspace = record(issued.workspace, "issuedPayload.workspace");
      // A reborn successor is issued without a Launch; then the admission must
      // carry none either, and every other field still binds it to the command.
      const launchless = (value: unknown) => value === undefined || value === null;
      if (launchless(expected.launchId) !== launchless(issued.launchId) ||
          (!launchless(expected.launchId) &&
            text(expected.launchId, "expected.launchId", 300) !==
              text(issued.launchId, "issuedPayload.launchId", 300))) {
        throw new MachineControlError(
          "machine_command_payload_mismatch", 409, "Machine command launchId does not match",
        );
      }
      for (const field of ["spaceId", "runId", "instanceId", "executionKey", "channelId"] as const) {
        if (text(expected[field], `expected.${field}`, 300) !==
            text(issued[field], `issuedPayload.${field}`, 300)) {
          throw new MachineControlError(
            "machine_command_payload_mismatch", 409, `Machine command ${field} does not match`,
          );
        }
      }
      if (text(expected.agentId, "expected.agentId", 300) !==
          text(issued.identityId, "issuedPayload.identityId", 300) ||
          text(expected.workspaceCanonicalCwd, "expected.workspaceCanonicalCwd", 4_000) !==
          text(issuedWorkspace.canonicalCwd, "issuedPayload.workspace.canonicalCwd", 4_000)) {
        throw new MachineControlError(
          "machine_command_payload_mismatch", 409, "Machine command spawn authority does not match",
        );
      }
    }
    const leaseMs = Math.min(integer(input.leaseMs ?? 60_000, "leaseMs", 1), 60_000);
    const rows = await tx.query<QueryResultRow>({ name: "machine_control_renew_v2", text: `UPDATE
      data.machine_daemon_commands
      SET lease_until=clock_timestamp()+($1::integer*interval '1 millisecond'),
        updated_at=clock_timestamp()
      WHERE command_id=$2 AND version=$3 AND lease_owner=$4 RETURNING version,lease_until`, values: [leaseMs,
      exact.controlId, exact.command.version, exact.leaseOwner], maxRows: 1 });
    if (!rows[0]) throw new MachineStaleLeaseError("Machine command renewal lost its compare-and-swap race",
      "renew.race", String(exact.command.command_type));
    return { daemon: daemon(current), connectionEpoch, audit: {
      commandId: input.commandId, action: "renew", at, persisted: false },
    leaseUntil: new Date(rows[0]!.lease_until as string | Date).toISOString(),
    controlId: exact.controlId };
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
      exactResult(String(prior.command_type), prior.payload_json as Record<string, unknown>,
        text(input.eventType, "eventType", 80), payload, controlId, "replay");
      const expectedStatus = input.success === false ? "failed" : "completed";
      if (prior.status !== expectedStatus || stable(prior.result_json) !== stable(payload)) {
        throw new MachineControlError("idempotency_mismatch", 409,
          "Machine completion replay differs from the durable result");
      }
      return { reused: true, quotaCleared: 0, ...completionFacts(String(prior.command_type),
        prior.payload_json as Record<string, unknown>, payload) };
    }
    const exact = await this.exactLeased(tx, input, ownerUserId, machineId, connectionEpoch, "complete",
      // A quota probe answers for one connection; its result expires with it.
      prior.command_type === "quota_probe" ? "live" : "generation", prior);
    exactResult(String(exact.command.command_type), exact.command.payload_json as Record<string, unknown>,
      text(input.eventType, "eventType", 80), payload, exact.controlId, "complete");
    const status = input.success === false ? "failed" : "completed";
    const rows = await tx.query({ name: "machine_control_complete_v1", text: `UPDATE
      data.machine_daemon_commands SET status=$1,result_json=$2::jsonb,lease_owner=NULL,
      lease_until=NULL,version=version+1,updated_at=$3,completed_at=$3 WHERE command_id=$4
      AND version=$5 RETURNING command_id`, values: [status, JSON.stringify(payload), at,
      exact.controlId, exact.command.version], maxRows: 1 });
    if (!rows[0]) throw new MachineStaleLeaseError("Machine completion lost its compare-and-swap race",
      "complete.race", String(exact.command.command_type));
    const issued = exact.command.payload_json as Record<string, unknown>;
    if (exact.command.command_type === "quota_probe" && status === "completed") {
      await recordRegistrationQuotaProbeResult(tx, { ownerUserId, machineId, hostId,
        issued: parseRoutingQuotaProbeRequest(issued.probe), result: payload.probe, now: Date.now() });
    }
    const harnessInventory = exact.command.command_type === "harness_action" && status === "completed"
      ? await recordHarnessActionInventory(tx, { ownerUserId, machineId, hostId,
        result: parseHarnessActionResult(payload.result, issuedHarnessAction(issued)), at })
      : undefined;
    if (exact.command.command_type === "harness_action" && issued.code !== undefined) {
      // A pasted sign-in code is spent once the daemon answered; do not keep it.
      await tx.query({ name: "machine_harness_login_code_drop_v1", text: `UPDATE data.machine_daemon_commands
        SET payload_json=payload_json-'code' WHERE command_id=$1`, values: [exact.controlId], maxRows: 0 });
    }
    return { reused: false, quotaCleared: harnessInventory?.quotaCleared ?? 0,
      ...(harnessInventory?.quotaProbeHarness ? { quotaProbeHarness: harnessInventory.quotaProbeHarness } : {}),
      ...(harnessInventory?.quotaProbeHarnesses ? { quotaProbeHarnesses: harnessInventory.quotaProbeHarnesses } : {}),
      ...completionFacts(String(exact.command.command_type), issued, payload) };
  }

  private async retry(tx: DatabaseTransaction, input: Record<string, unknown>, ownerUserId: string,
    machineId: string, connectionEpoch: number) {
    const exact = await this.exactLeased(tx, input, ownerUserId, machineId, connectionEpoch, "retry");
    const backoffMs = Math.min(integer(input.backoffMs ?? 0, "backoffMs"), 300_000);
    const rows = await tx.query({ name: "machine_control_retry_v2", text: `UPDATE
      data.machine_daemon_commands SET status='pending',lease_owner=NULL,lease_until=NULL,
      available_at=clock_timestamp()+($1::integer*interval '1 millisecond'),
      version=version+1,updated_at=clock_timestamp() WHERE command_id=$2 AND version=$3
      RETURNING command_id`, values: [backoffMs, exact.controlId, exact.command.version], maxRows: 1 });
    if (!rows[0]) throw new MachineStaleLeaseError("Machine retry lost its compare-and-swap race",
      "retry.race", String(exact.command.command_type));
  }

  async list(input: { requestId: string; ownerUserId: string; cursor?: string; limit?: number }) {
    const ownerUserId = text(input.ownerUserId, "ownerUserId", 200);
    const cursor = typeof input.cursor === "string" ? input.cursor : "";
    const limit = Math.min(integer(input.limit ?? 100, "limit", 1), 200);
    // One lock-free SELECT. A dropped origin connection during it has committed
    // nothing; single_read replays that read once (XMATRIX-HUB-EX). A transaction
    // that only reached SQL still reported the disconnect and failed the list.
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "machine-control.list", statement: "single_read" }, async (tx) => {
      // A retired Machine is gone from its owner's list; a live one says how many Agents it is running.
      // Reachability follows connection events only, so an online daemon also says since when it
      // left work unanswered: a command available but unclaimed, or a lease it stopped renewing,
      // for longer than UNANSWERED_AFTER_MS. Quota probes are bound to one connection and excluded.
      const rows = await tx.query<QueryResultRow>({ name: "machine_control_list_v9", text: `SELECT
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
      values: [ownerUserId, cursor, limit + 1, UNANSWERED_AFTER_MS, UNANSWERED_WINDOW_MS], maxRows: limit + 1 });
      return { daemons: rows.slice(0, limit).map(daemon),
        cursor: rows.length > limit ? String(rows[limit - 1]?.daemon_id ?? "") : null };
    });
  }

  async getDaemon(input: { requestId: string; ownerUserId: string; machineId: string; hostId: string }) {
    const ownerUserId = text(input.ownerUserId, "ownerUserId", 200);
    const machineId = text(input.machineId, "machineId", 160);
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "machine-control.get-daemon", statement: "single_read" }, async (tx) => {
      // The Machine's automatic assignment rides along: it decides what may start there unnamed.
      const rows = await tx.query<QueryResultRow>({ name: "machine_control_get_daemon_v4", text: `SELECT
        daemon.*,machine.auto_assign FROM data.machine_daemons daemon
        LEFT JOIN data.machines machine ON machine.owner_user_id=daemon.owner_user_id AND machine.machine_id=daemon.machine_id
        WHERE daemon.owner_user_id=$1 AND daemon.machine_id=$2 LIMIT 2`,
      values: [ownerUserId, machineId], maxRows: 2 });
      if (rows.length > 1) throw new MachineControlError("machine_identity_conflict", 409,
        "Machine has conflicting daemon records");
      return { daemon: rows[0] ? daemon(rows[0]) : null };
    });
  }

  /** Whether this Machine already has a live pending or leased `text_task` whose
   *  command id starts with `commandIdPrefix`. Uses `machine_daemon_commands_claim_idx`. */
  private async queryTextTaskCommand<Row extends QueryResultRow>(
    input: { requestId: string; ownerUserId: string; machineId: string; commandIdPrefix: string },
    operation: string,
    query: { name: string; text: string },
  ): Promise<Row | undefined> {
    const values = [
      text(input.ownerUserId, "ownerUserId", 200),
      text(input.machineId, "machineId", 160),
      text(input.commandIdPrefix, "commandIdPrefix", 160),
    ];
    return this.database.transaction({
      requestId: text(input.requestId, "requestId", 200),
      operation,
      statement: "single_read",
    }, async (tx) => {
      const rows = await tx.query<Row>({ name: query.name, text: query.text, values, maxRows: 1 });
      return rows[0];
    });
  }

  async hasInFlightTextTask(input: {
    requestId: string; ownerUserId: string; machineId: string; commandIdPrefix: string;
  }): Promise<boolean> {
    const row = await this.queryTextTaskCommand(input, "machine-control.in-flight-text-task", {
      name: "machine_control_in_flight_text_task_v1",
      text: `SELECT 1 FROM data.machine_daemon_commands
        WHERE owner_user_id=$1 AND machine_id=$2 AND status IN ('pending','leased')
          AND command_type='text_task' AND starts_with(command_id,$3)
          AND (expires_at IS NULL OR expires_at>clock_timestamp())
        LIMIT 1`,
    });
    return row !== undefined;
  }

  /**
   * Cross-machine watermark for a `text_task` family across all candidate
   * `(ownerUserId, machineId)` targets in a Space. Uses `machine_daemon_commands_text_task_idx`
   * with explicit `COLLATE "C"` prefix bounds per target in one read statement so
   * multi-machine routing stays an O(log N) Index Only Scan under both custom and
   * generic prepared plans.
   */
  async textTaskWatermark(input: {
    requestId: string;
    targets: ReadonlyArray<{ readonly ownerUserId: string; readonly machineId: string }>;
    commandIdPrefix: string;
  }): Promise<{
    readonly hasInFlight: boolean;
    readonly latestCompleted: { readonly commandId: string; readonly completedAtMs: number } | null;
  }> {
    const prefix = text(input.commandIdPrefix, "commandIdPrefix", 160);
    const prefixUpper = utf8PrefixUpperBound(prefix);
    const seen = new Set<string>();
    const ownerIds: string[] = [];
    const machineIds: string[] = [];
    for (const target of input.targets) {
      const ownerUserId = text(target.ownerUserId, "ownerUserId", 200);
      const machineId = text(target.machineId, "machineId", 160);
      const key = `${ownerUserId}\0${machineId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      ownerIds.push(ownerUserId);
      machineIds.push(machineId);
      if (ownerIds.length >= 64) break;
    }
    if (ownerIds.length === 0) {
      return { hasInFlight: false, latestCompleted: null };
    }
    return this.database.transaction({
      requestId: text(input.requestId, "requestId", 200),
      operation: "machine-control.text-task-watermark",
      statement: "single_read",
    }, async (tx) => {
      const rows = await tx.query<{
        has_in_flight?: unknown;
        latest_command_id?: unknown;
        latest_completed_at?: Date | string | null;
      }>(prefixUpper === null
        ? {
            name: "machine_control_text_task_watermark_v2_unbounded",
            text: `WITH targets(owner_user_id, machine_id) AS (
                SELECT * FROM unnest($1::text[], $2::text[])
              ),
              in_flight AS (
                SELECT EXISTS (
                  SELECT 1 FROM targets t
                  CROSS JOIN LATERAL (
                    SELECT 1 FROM data.machine_daemon_commands c
                    WHERE c.owner_user_id = t.owner_user_id
                      AND c.machine_id = t.machine_id
                      AND c.status IN ('pending', 'leased')
                      AND c.command_type = 'text_task'
                      AND c.command_id COLLATE "C" >= $3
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
                  WHERE c.owner_user_id = t.owner_user_id
                    AND c.machine_id = t.machine_id
                    AND c.status = 'completed'
                    AND c.command_type = 'text_task'
                    AND c.command_id COLLATE "C" >= $3
                  ORDER BY c.created_at DESC
                  LIMIT 1
                ) latest_per_target
                ORDER BY latest_per_target.completed_at DESC
                LIMIT 1
              )
              SELECT in_flight.has_in_flight, latest.command_id AS latest_command_id, latest.completed_at AS latest_completed_at
              FROM in_flight
              LEFT JOIN latest ON true`,
            values: [ownerIds, machineIds, prefix],
            maxRows: 1,
          }
        : {
            name: "machine_control_text_task_watermark_v2",
            text: `WITH targets(owner_user_id, machine_id) AS (
                SELECT * FROM unnest($1::text[], $2::text[])
              ),
              in_flight AS (
                SELECT EXISTS (
                  SELECT 1 FROM targets t
                  CROSS JOIN LATERAL (
                    SELECT 1 FROM data.machine_daemon_commands c
                    WHERE c.owner_user_id = t.owner_user_id
                      AND c.machine_id = t.machine_id
                      AND c.status IN ('pending', 'leased')
                      AND c.command_type = 'text_task'
                      AND c.command_id COLLATE "C" >= $3
                      AND c.command_id COLLATE "C" < $4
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
                  WHERE c.owner_user_id = t.owner_user_id
                    AND c.machine_id = t.machine_id
                    AND c.status = 'completed'
                    AND c.command_type = 'text_task'
                    AND c.command_id COLLATE "C" >= $3
                    AND c.command_id COLLATE "C" < $4
                  ORDER BY c.created_at DESC
                  LIMIT 1
                ) latest_per_target
                ORDER BY latest_per_target.completed_at DESC
                LIMIT 1
              )
              SELECT in_flight.has_in_flight, latest.command_id AS latest_command_id, latest.completed_at AS latest_completed_at
              FROM in_flight
              LEFT JOIN latest ON true`,
            values: [ownerIds, machineIds, prefix, prefixUpper],
            maxRows: 1,
          });
      const row = rows[0];
      const commandId = typeof row?.latest_command_id === "string" ? row.latest_command_id : null;
      const completedAtMs = row?.latest_completed_at instanceof Date
        ? row.latest_completed_at.getTime()
        : typeof row?.latest_completed_at === "string"
          ? Date.parse(row.latest_completed_at)
          : 0;
      return {
        hasInFlight: row?.has_in_flight === true,
        latestCompleted: commandId
          ? { commandId, completedAtMs: Number.isFinite(completedAtMs) ? completedAtMs : 0 }
          : null,
      };
    });
  }

  async status(input: { requestId: string; ownerUserId: string; controlId: string;
    commandType: string; expected: Record<string, unknown>; machineId?: string; hostId?: string }) {
    const ownerUserId = text(input.ownerUserId, "ownerUserId", 200);
    const controlId = text(input.controlId, "controlId", 200);
    const commandType = text(input.commandType, "commandType", 32);
    return this.database.transaction({ requestId: text(input.requestId, "requestId", 200),
      operation: "machine-control.status", statement: "single_read" }, async (tx) => {
      const rows = await tx.query<QueryResultRow>({ name: "machine_control_status_v3", text: `SELECT
        command_type,payload_json,status,result_json,completed_at,machine_id,hostname FROM data.machine_daemon_commands
        WHERE command_id=$1 AND owner_user_id=$2 LIMIT 1`, values: [controlId, ownerUserId], maxRows: 1 });
      const row = rows[0];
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
    if (!Array.isArray(input.commands) || input.commands.length < 1 || input.commands.length > 100) {
      throw new MachineControlError("invalid_machine_command", 400,
        "Machine status batch must contain one to 100 commands");
    }
    const commands = input.commands.map((item) => ({
      controlId: text(item.controlId, "controlId", 200),
      expected: record(item.expected, "expected"),
    }));
    if (new Set(commands.map((item) => item.controlId)).size !== commands.length) {
      throw new MachineControlError("invalid_machine_command", 400,
        "Machine status batch contains duplicate commands");
    }
    // Two lock-free reads and no effect outside the database. A connection lost
    // before COMMIT is replayed once on a fresh session (XMATRIX-HUB-EX).
    return retryTransactionBeforeCommit(this.database, { requestId: text(input.requestId, "requestId", 200),
      operation: "machine-control.status-batch" }, async (tx) => {
      // A pending command past its expiry can no longer be claimed (claim
      // checks the same expiry under its row lock), so it never will run.
      const rows = await tx.query<QueryResultRow>({ name: "machine_control_status_batch_v3", text: `SELECT
          command_id,command_type,payload_json,status,result_json,created_at,completed_at,
          status='pending' AND expires_at<=clock_timestamp() AS expired
          FROM data.machine_daemon_commands WHERE owner_user_id=$1 AND machine_id=$2
            AND command_id=ANY($3::text[]) ORDER BY command_id`,
        values: [ownerUserId, machineId, commands.map((item) => item.controlId)],
        maxRows: commands.length });
      const daemonRows = await tx.query<QueryResultRow>({ name: "machine_control_status_batch_daemon_v2", text: `SELECT *
          FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2 LIMIT 1`,
        values: [ownerUserId, machineId], maxRows: 1 });
      const byId = new Map(rows.map((row) => [String(row.command_id), row]));
      return { daemon: daemonRows[0] ? daemon(daemonRows[0]) : null,
        commands: commands.map((item) => {
          const row = byId.get(item.controlId);
          if (!row) return { controlId: item.controlId, status: "missing" };
          return { ...commandStatus(row, item.controlId, "spawn", item.expected),
            ...(row.expired === true ? { expired: true } : {}),
            createdAt: new Date(row.created_at as Date | string).toISOString() };
        }) };
    });
  }
}

/** At most this many minute samples ride one report: two hours of an offline backlog. */
export const MACHINE_RESOURCE_HISTORY_BATCH_MAX = 120;

/**
 * The minute rows one report adds: its batched history and its current sample,
 * one per minute (the latest observed in it), oldest first. An invalid sample
 * or one past the batch bound is dropped rather than failing the report.
 */
export function machineResourceHistorySamples(current: MachineResourceObservation | undefined,
  batch: unknown, now: number): Array<MachineResourceObservation & { minute: string }> {
  const observations = (Array.isArray(batch) ? batch.slice(-MACHINE_RESOURCE_HISTORY_BATCH_MAX) : [])
    .map(value => machineResourceObservation(value, now))
    .filter((value): value is MachineResourceObservation => value !== undefined);
  if (current) observations.push(current);
  const byMinute = new Map<number, MachineResourceObservation>();
  for (const observation of observations) {
    const observed = Date.parse(observation.observedAt);
    const minute = observed - observed % 60_000;
    const kept = byMinute.get(minute);
    if (!kept || Date.parse(kept.observedAt) <= observed) byMinute.set(minute, observation);
  }
  return [...byMinute.entries()].sort(([left], [right]) => left - right)
    .map(([minute, observation]) => ({ ...observation, minute: new Date(minute).toISOString() }));
}

/** The one statement that writes a report's minute rows, kept only while its connection is live. */
export function machineResourceHistoryInsert(input: { ownerUserId: string; machineId: string; daemonId: string;
  connectionEpoch: number | undefined; samples: ReturnType<typeof machineResourceHistorySamples> }) {
  const { samples } = input;
  return { name: "machine_resource_history_samples_v2", text: `INSERT INTO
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
  values: [input.ownerUserId, input.machineId, input.daemonId, samples.map(sample => sample.minute),
    samples.map(sample => sample.cpuUsagePercent ?? null),
    samples.map(sample => sample.loadAverage?.[0] ?? null),
    samples.map(sample => sample.memoryTotalBytes ?? null),
    samples.map(sample => sample.memoryAvailableBytes ?? null),
    samples.map(sample => sample.swapTotalBytes ?? null),
    samples.map(sample => sample.swapFreeBytes ?? null),
    samples.map(sample => sample.diskTotalBytes ?? null),
    samples.map(sample => sample.diskAvailableBytes ?? null), input.connectionEpoch], maxRows: 0 };
}
