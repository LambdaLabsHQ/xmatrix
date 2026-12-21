import {
  AGENT_SIGNED_OUT_LIFECYCLE_REASON,
  cleanRepositoryBaseline,
  daemonSpawnOutcome,
  startupFailureWakeGate,
  unansweredStartVerdict,
  type RepositoryBaseline,
} from "@xmatrix/protocol";
import { hostnameMetadata } from "./hostname-metadata.js";
import { acknowledgeMachineExecution, recordMessageExecutions, recordMessageExecutionsBatch } from "./runtime-message-executions.js";
import type { QueryResultRow } from "pg";
import {
  automationRunIdentity,
  cleanRuntimeOperationFailure,
  publicMachineStartupFailure,
  isTerminalRunStatus,
  machineExecutionCompleted,
  scheduledMachineExecutionCompleted,
  TERMINAL_RUN_STATUSES,
  TERMINAL_RUN_STATUS_SQL } from "@xmatrix/protocol";
import { commandDigest as digest } from "./command-digest.js";

import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { PostgresEntitySpaceDirectory } from "./entity-directory.js";
import {
  PostgresChannelSpaceDirectory,
  PostgresSpacePlacementDirectory,
  type SpacePlacement,
} from "./placement.js";
import { invocationProgress, readInvocationProgress } from "./runtime-invocation-progress.js";
import { RuntimeControlError, SUMMON_LAUNCH_COMMAND } from "./runtime-control-shared.js";
import { resumableChannelRun, runEndRestState, type InstanceRestState } from "./instance-rest-state.js";
import { releaseDeclaredWaits } from "./channel-stop-fence.js";
import { commandFields } from "./command-fields.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";

/** A Run's name is its Space registration's display name. */
const registrationNameJoinSql = (spaceParam: string) => `LEFT JOIN data.run_agent_registrations binding
        ON binding.run_id=r.run_id AND binding.space_id=${spaceParam}
      LEFT JOIN data.space_agent_registrations registration ON registration.space_id=binding.space_id
        AND registration.owner_user_id=binding.owner_user_id AND registration.machine_id=binding.machine_id
        AND registration.harness=binding.harness`;
const REGISTRATION_AGENT_NAME_SQL = "COALESCE(registration.display_name,r.metadata_json->>'agentName')";
/** A launch the Agent's own connection already reached. That fact outlives the Run's `running` status. */
const launchConnectedSql = (alias: string) =>
  `(${alias}.state='connected' OR ${alias}.connected_at IS NOT NULL)`;

const REPLAY_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
/**
 * A Run snapshot's replay only answers a retry of the same registry sequence:
 * the snapshot head already refuses an older one, and a snapshot without
 * causal evidence has a fresh id each time. They outnumber every other
 * lifecycle event, so they keep a day rather than a month.
 */
const SNAPSHOT_REPLAY_TTL_MS = 24 * 60 * 60 * 1_000;
const LEGACY_SNAPSHOT_SETTLE_MS = 60_000;

interface RegistryCausalEvidence {
  connectionEpoch: number;
  sequence: number;
  capturedAt?: string;
}

const { text, object: record } = commandFields((field) =>
  new RuntimeControlError("invalid_machine_lifecycle", 400, `${field} is invalid`));

function metadata(row: QueryResultRow): Record<string, unknown> {
  return row.metadata_json && typeof row.metadata_json === "object" && !Array.isArray(row.metadata_json)
    ? row.metadata_json as Record<string, unknown> : {};
}

/** Whether the Run's program refused its start as signed out, by the failure
 * code its runtime reported with the exit (AGENT_SIGNED_OUT_LIFECYCLE_REASON). */
function refusedAsSignedOut(runMetadata: Record<string, unknown>): boolean {
  const progress = runMetadata.invocationProgress;
  const failure = progress && typeof progress === "object" ? (progress as Record<string, unknown>).operationFailure : undefined;
  return Boolean(failure && typeof failure === "object" &&
    (failure as Record<string, unknown>).code === AGENT_SIGNED_OUT_LIFECYCLE_REASON);
}

function positiveInteger(value: unknown, field: string): number {
  if (!Number.isSafeInteger(value) || Number(value) < 1) throw new RuntimeControlError(
    "invalid_machine_lifecycle", 400, `${field} is invalid`);
  return Number(value);
}

function registryCausalEvidence(payload: Record<string, unknown>, connectionEpoch: number | undefined,
  snapshot: boolean): RegistryCausalEvidence | undefined {
  const fields = [payload.registryConnectionEpoch, payload.registrySequence,
    ...(snapshot ? [payload.capturedAt] : [])];
  if (fields.every((value) => value === undefined)) return undefined;
  if (fields.some((value) => value === undefined)) throw new RuntimeControlError(
    "invalid_machine_lifecycle", 400, "Machine registry causal evidence is incomplete");
  const epoch = positiveInteger(payload.registryConnectionEpoch, "payload.registryConnectionEpoch");
  const sequence = positiveInteger(payload.registrySequence, "payload.registrySequence");
  if (connectionEpoch === undefined || snapshot && epoch !== connectionEpoch ||
      !snapshot && epoch > connectionEpoch) throw new RuntimeControlError(
    "conflict", 409, "Machine registry causal evidence does not match the active connection");
  if (!snapshot) return { connectionEpoch: epoch, sequence };
  const capturedAt = text(payload.capturedAt, "payload.capturedAt", 80);
  const capturedMs = Date.parse(capturedAt);
  if (!Number.isFinite(capturedMs)) throw new RuntimeControlError(
    "invalid_machine_lifecycle", 400, "payload.capturedAt is invalid");
  return { connectionEpoch: epoch, sequence, capturedAt: new Date(capturedMs).toISOString() };
}

function snapshotMayRetireRun(body: Record<string, unknown>, updatedAt: unknown,
  causal: RegistryCausalEvidence, receivedAt: string): boolean {
  const binding = body.daemonRegistry;
  if (binding && typeof binding === "object" && !Array.isArray(binding)) {
    const value = binding as Record<string, unknown>;
    const epoch = Number(value.connectionEpoch);
    const sequence = Number(value.sequence);
    if (Number.isSafeInteger(epoch) && epoch >= 1 && Number.isSafeInteger(sequence) && sequence >= 1) {
      return epoch < causal.connectionEpoch || epoch === causal.connectionEpoch && sequence < causal.sequence;
    }
  }
  // Settle against the moment the daemon captured its registry, not the moment
  // this authority happened to apply the report: Hub-side queueing can delay a
  // snapshot for minutes, and receive time would then retire Runs that started
  // after the capture. A host clock running ahead never earns a wider window
  // than its arrival already proves.
  const receivedMs = Date.parse(receivedAt);
  const capturedMs = causal.capturedAt ? Date.parse(causal.capturedAt) : Number.NaN;
  const settleAt = Number.isFinite(capturedMs) ? Math.min(capturedMs, receivedMs) : receivedMs;
  const updatedMs = Date.parse(String(updatedAt));
  return Number.isFinite(updatedMs) && updatedMs <= settleAt - LEGACY_SNAPSHOT_SETTLE_MS;
}

async function commit(tx: DatabaseTransaction, input: { spaceId: string; commandId: string;
  requestDigest: string; value: Record<string, unknown>; at: string; ttlMs: number }) {
  const heads = await tx.query<QueryResultRow>({ name: "machine_lifecycle_head_advance_v1", text: `UPDATE
    data.space_control_heads SET commit_sequence=commit_sequence+1,updated_at=$2
    WHERE space_id=$1 RETURNING commit_sequence`, values: [input.spaceId, input.at], maxRows: 1 });
  const commitSequence = Number(heads[0]?.commit_sequence);
  if (!Number.isSafeInteger(commitSequence) || commitSequence < 1) throw new RuntimeControlError(
    "space_control_head_missing", 500, "Space control head is unavailable");
  await tx.query({ name: "machine_lifecycle_commit_write_v1", text: `WITH outbox_write AS (
      INSERT INTO data.outbox
        (outbox_id,space_id,topic,aggregate_kind,aggregate_id,aggregate_sequence,
         payload_json,status,attempts,available_at,lease_until,created_at,updated_at)
      VALUES ($1,$2,'space-control','runtime',$3,$4,$5::jsonb,'pending',0,$6,NULL,$6,$6)
    ) INSERT INTO control.scoped_control_command_replays
      (scope_kind,scope_id,command_id,command_kind,request_digest,result_json,created_at,expires_at)
    VALUES ('space',$2,$7,'machine_run_lifecycle',$8,$5::jsonb,$6,$9)`,
  values: [`space-control:${input.spaceId}:${commitSequence}`, input.spaceId, String(input.value.entityId),
    commitSequence, JSON.stringify(input.value), input.at, input.commandId, input.requestDigest,
    new Date(Date.parse(input.at) + input.ttlMs).toISOString()], maxRows: 0 });
}

function failureDetail(payload: Record<string, unknown>): string {
  for (const field of ["runStatusDetail", "error", "status", "statusPhase"] as const) {
    const failure = publicMachineStartupFailure(payload[field]);
    if (failure) return failure.summary;
  }
  return "Machine Daemon did not complete the Agent Run successfully";
}

export interface MachineLifecycleInput {
  commandId: string;
  ownerUserId: string;
  machineId: string;
  hostId: string;
  connectionEpoch?: number;
  channelId: string;
  principal: Record<string, unknown>;
  eventType: string;
  payload: Record<string, unknown>;
  recoverableLaunchFailure?: boolean;
  repoPool?: Record<string, string>;
  repositoryBaseline?: RepositoryBaseline;
  preserveInstanceForReborn?: boolean;
}

/** Why a Run nothing in the Channel asked to stop was stopped, and by whom,
 * so its notice can say so: a withdrawn registration names the change and who
 * made it, a deleted Instance its owner. Names are as the Space shows them. */
function stopCause(context: QueryResultRow, runMetadata: Record<string, unknown>):
  { stopCause?: { code: string; actorName?: string; ownerName?: string; launcherName?: string } } {
  const name = (value: unknown) => typeof value === "string" && value.trim() ? value.trim().slice(0, 120) : undefined;
  const deletion = runMetadata.instanceDeletion;
  const code = typeof context.stop_reason_code === "string" && context.stop_reason_code
    ? context.stop_reason_code.slice(0, 100)
    : deletion && typeof deletion === "object" ? "instance_deleted" : undefined;
  if (!code) return {};
  const actorName = name(context.access_actor_name), ownerName = name(context.owner_name),
    launcherName = name(context.launcher_name);
  return { stopCause: { code, ...(actorName ? { actorName } : {}), ...(ownerName ? { ownerName } : {}),
    ...(launcherName ? { launcherName } : {}) } };
}

export class PostgresMachineLifecycleRepository {
  private readonly channelDirectory: PostgresChannelSpaceDirectory;
  private readonly entityDirectory: PostgresEntitySpaceDirectory;
  private readonly placements: PostgresSpacePlacementDirectory;

  constructor(private readonly database: AuthorityDatabase) {
    if (database.cacheMode !== "disabled") throw new RuntimeControlError(
      "cached_authority_forbidden", 500, "Machine lifecycle authority requires uncached PostgreSQL");
    this.channelDirectory = new PostgresChannelSpaceDirectory(database);
    this.entityDirectory = new PostgresEntitySpaceDirectory(database);
    this.placements = new PostgresSpacePlacementDirectory(database);
  }

  private async placement(commandId: string, channelId: string): Promise<SpacePlacement> {
    const route = await this.channelDirectory.resolve(
      { requestId: commandId, operation: "machine-lifecycle.channel.locate" }, channelId,
    );
    let spaceId = route?.spaceId ?? null;
    if (!spaceId) {
      const rows = await this.database.transaction(
        { requestId: commandId, operation: "machine-lifecycle.channel.locate-legacy" },
        (tx) => tx.query<QueryResultRow>({ name: "machine_lifecycle_channel_space_legacy_v2",
          text: "SELECT space_id FROM data.channels WHERE channel_id=$1 LIMIT 1",
          values: [channelId], maxRows: 1 }),
      );
      spaceId = rows[0] ? String(rows[0].space_id) : null;
    }
    if (!spaceId) throw new RuntimeControlError("not_found", 404, "Lifecycle Channel not found");
    return this.placements.resolveWritable(
      { requestId: commandId, operation: "machine-lifecycle.placement" }, spaceId, () => new RuntimeControlError(
        "space_placement_unavailable", 503, "Space placement is unavailable", true));
  }

  private async publishRuntimeRoutes(
    commandId: string, placement: SpacePlacement, runIds: readonly string[],
  ): Promise<void> {
    if (runIds.length === 0) return;
    const rows = await this.database.transaction({
      requestId: commandId, operation: "machine-lifecycle.directory-source", statement: "single_read",
      placement: { spaceId: placement.spaceId, shardId: placement.shardId,
        placementEpoch: placement.placementEpoch },
    }, (tx) => tx.query<QueryResultRow>({ name: "machine_lifecycle_route_source_v1", text: `SELECT
        run.run_id,run.version AS run_version,instance.instance_id,
        instance.version AS instance_version,head.commit_sequence AS route_version,head.updated_at
      FROM data.runs run JOIN data.channels channel ON channel.channel_id=run.channel_id
      JOIN data.space_control_heads head ON head.space_id=channel.space_id
      LEFT JOIN data.instances instance ON instance.run_id=run.run_id
      WHERE channel.space_id=$1 AND run.run_id=ANY($2::text[])`,
    values: [placement.spaceId, runIds], maxRows: Math.max(1, runIds.length * 2) }));
    const publishedRuns = new Set<string>();
    for (const row of rows) {
      const runId = String(row.run_id);
      if (!publishedRuns.has(runId)) {
        await this.entityDirectory.publish({ requestId: commandId,
          operation: "machine-lifecycle.run.directory-publish" }, {
          kind: "run", entityId: runId, spaceId: placement.spaceId, shardId: placement.shardId,
          placementEpoch: placement.placementEpoch, entityVersion: Number(row.run_version),
          routeVersion: Number(row.route_version), state: "active", updatedAt: String(row.updated_at),
        });
        publishedRuns.add(runId);
      }
      if (row.instance_id) await this.entityDirectory.publish({ requestId: commandId,
        operation: "machine-lifecycle.instance.directory-publish" }, {
        kind: "instance", entityId: String(row.instance_id), spaceId: placement.spaceId,
        shardId: placement.shardId, placementEpoch: placement.placementEpoch,
        entityVersion: Number(row.instance_version), routeVersion: Number(row.route_version),
        state: "active", updatedAt: String(row.updated_at),
      });
    }
  }

  async apply(input: MachineLifecycleInput): Promise<Record<string, unknown>> {
    const commandId = text(input.commandId, "commandId", 200);
    const ownerUserId = text(input.ownerUserId, "ownerUserId", 200);
    const machineId = text(input.machineId, "machineId", 160);
    const hostId = input.hostId === undefined || input.hostId === "" ? "" : text(input.hostId, "hostId", 160);
    const channelId = text(input.channelId, "channelId", 300);
    const principal = record(input.principal, "principal");
    if (principal.kind !== "machine" || principal.ownerUserId !== ownerUserId ||
        principal.machineId !== machineId) throw new RuntimeControlError(
      "forbidden", 403, "Machine lifecycle requires the exact authenticated Machine principal");
    const eventType = text(input.eventType, "eventType", 80);
    if (!["machine_spawn_result", "machine_run_exited", "machine_stop_result",
      "machine_run_snapshot", "machine_execution_report"].includes(eventType)) throw new RuntimeControlError(
      "invalid_machine_lifecycle", 400, "Machine lifecycle event is invalid");
    const payload = record(input.payload, "payload");
    const connectionEpoch = input.connectionEpoch === undefined
      ? undefined : positiveInteger(input.connectionEpoch, "connectionEpoch");
    const registryCausal = eventType === "machine_run_snapshot"
      ? registryCausalEvidence(payload, connectionEpoch, true)
      : eventType === "machine_spawn_result" && payload.ok === true
        ? registryCausalEvidence(payload, connectionEpoch, false) : undefined;
    const at = new Date().toISOString();
    const requestDigest = await digest(input);
    const placement = await this.placement(commandId, channelId);
    if (eventType === "machine_execution_report") return retryTransactionBeforeCommit(this.database, { requestId: commandId,
      operation: "runtime.execution-report", placement: { spaceId: placement.spaceId, shardId: placement.shardId,
        placementEpoch: placement.placementEpoch } }, tx => acknowledgeMachineExecution(tx, {
      spaceId: placement.spaceId, channelId, ownerUserId, machineId, hostId, payload, at,
    }));
    // Route publication and notices stay outside this database-only replay boundary.
    const value = await retryTransactionBeforeCommit(this.database, { requestId: commandId,
      operation: `runtime.machine-lifecycle.${eventType}`,
      placement: { spaceId: placement.spaceId, shardId: placement.shardId,
        placementEpoch: placement.placementEpoch } }, async (tx): Promise<Record<string, unknown>> => {
      await tx.query({ name: "machine_lifecycle_channel_lock_v1",
        text: "SELECT pg_advisory_xact_lock(hashtextextended('machine-lifecycle:'||$1,0))",
        values: [channelId], maxRows: 1 });
      // Authenticated Machine reports terminalize or reconcile an existing Run.
      // Archiving freezes new work but must not strand that Run's final evidence.
      const channels = await tx.query<QueryResultRow>({ name: "machine_lifecycle_channel_v3", text: `SELECT
        c.channel_id,c.space_id,r.request_digest AS replay_request_digest,r.result_json AS replay_result_json
        FROM data.channels c
        LEFT JOIN control.scoped_control_command_replays r
          ON r.scope_kind='space' AND r.scope_id=c.space_id AND r.command_id=$2
          AND r.command_kind='machine_run_lifecycle' AND r.expires_at>clock_timestamp()
        WHERE c.channel_id=$1 LIMIT 1`,
      values: [channelId, commandId], maxRows: 1 });
      const channel = channels[0];
      if (!channel) throw new RuntimeControlError("not_found", 404, "Lifecycle Channel not found");
      if (String(channel.space_id) !== placement.spaceId) throw new RuntimeControlError(
        "conflict", 409, "Lifecycle Channel Space placement changed");
      if (channel.replay_request_digest !== undefined && channel.replay_request_digest !== null) {
        if (channel.replay_request_digest !== requestDigest) throw new RuntimeControlError(
          "idempotency_mismatch", 409, "Machine lifecycle command id was reused");
        return { ...(channel.replay_result_json as Record<string, unknown>), reused: true };
      }
      const changedRunIds = eventType === "machine_run_snapshot"
        ? await this.reconcileSnapshot(tx, { ownerUserId, machineId, hostId, channelId, payload, at,
          spaceId: placement.spaceId, registryCausal })
        : [await this.applyEvent(tx, { ...input, ownerUserId, machineId, hostId, channelId,
          connectionEpoch, eventType, payload, at, spaceId: placement.spaceId, registryCausal })]
          .filter((value): value is string => Boolean(value));
      const value = { commandId, kind: "machine_run_lifecycle", reused: false,
        entityId: changedRunIds[0] ?? channelId, entityVersion: 1, changedRunIds };
      // A failed stop changes no Run, yet the Channel must hear the process may
      // still run; the notice's stable ids keep a replayed result from repeating it.
      const stopNotice = eventType === "machine_stop_result" && input.preserveInstanceForReborn !== true;
      // Launch update may already have terminalized this Run before the exact
      // Machine report arrives. Its failure notice is still owed even when
      // applying that authenticated report makes no further status transition.
      const spawnFailure = eventType === "machine_spawn_result" && payload.ok !== true &&
        input.recoverableLaunchFailure !== true;
      const baselineNotice = eventType === "machine_spawn_result" && payload.ok === true &&
        input.repositoryBaseline?.relationship === "diverged" && input.repositoryBaseline.noticeKey !== undefined;
      if ((eventType === "machine_run_exited" || spawnFailure || stopNotice || baselineNotice) &&
          typeof payload.runId === "string" && (spawnFailure || stopNotice || changedRunIds.includes(payload.runId))) {
        const contexts = await tx.query<QueryResultRow>({ name: "machine_lifecycle_notice_context_v11", text: `SELECT
          r.run_id,r.channel_id,r.owner_user_id,r.status,r.metadata_json,
          EXISTS (SELECT 1 FROM data.registration_launch_intents intent WHERE intent.run_id=r.run_id
            AND intent.state='committed' AND intent.command_id LIKE '${SUMMON_LAUNCH_COMMAND}') AS summoned,
          EXISTS (SELECT 1 FROM data.agent_launches connected_launch WHERE connected_launch.run_id=r.run_id
            AND ${launchConnectedSql("connected_launch")}) AS start_connected,
          (SELECT message.message_id FROM data.agent_launches launch
            JOIN data.messages message ON message.space_id=launch.space_id AND message.channel_id=launch.channel_id
              AND message.message_id=launch.trigger_id AND message.deleted_at IS NULL
            WHERE launch.run_id=r.run_id LIMIT 1) AS summon_message_id,
          (r.metadata_json->'spawnResult'->>'ok'='false' OR
            EXISTS (SELECT 1 FROM data.agent_launches launch WHERE launch.run_id=r.run_id
              AND launch.state='failed' AND launch.spawned_at IS NULL)) AS startup_failed,
          registration.display_name AS agent_name,binding.harness,machine.name AS machine_name,
          stop_intent.reason_code AS stop_reason_code,owner_member.display_name AS owner_name,
          launcher.display_name AS launcher_name,
          -- Whoever last changed this Agent's access in the Space, up to the withdrawal that stopped it.
          (SELECT actor.display_name FROM data.registration_access_changes change
            LEFT JOIN data.space_members actor ON actor.space_id=change.space_id AND actor.user_id=change.actor_user_id
            WHERE change.space_id=binding.space_id AND change.owner_user_id=binding.owner_user_id
              AND change.machine_id=binding.machine_id AND change.harness=binding.harness
              AND change.created_at<=COALESCE(stop_intent.created_at,clock_timestamp())
            ORDER BY change.created_at DESC LIMIT 1) AS access_actor_name
          FROM data.runs r
          JOIN data.run_agent_registrations binding ON binding.run_id=r.run_id AND binding.space_id=$3
          JOIN data.space_agent_registrations registration ON registration.space_id=binding.space_id
            AND registration.owner_user_id=binding.owner_user_id AND registration.machine_id=binding.machine_id
            AND registration.harness=binding.harness
          LEFT JOIN data.machines machine ON machine.owner_user_id=binding.owner_user_id
            AND machine.machine_id=binding.machine_id
          LEFT JOIN data.registration_stop_intents stop_intent ON stop_intent.run_id=r.run_id
          LEFT JOIN data.space_members owner_member ON owner_member.space_id=binding.space_id
            AND owner_member.user_id=binding.owner_user_id
          LEFT JOIN data.space_members launcher ON launcher.space_id=binding.space_id
            AND launcher.user_id=binding.actor_user_id
          WHERE r.run_id=$1 AND r.channel_id=$2 AND r.owner_user_id=$4`,
          values: [payload.runId, channelId, placement.spaceId, ownerUserId], maxRows: 1 });
        const context = contexts[0];
        const notice = context && { runId: String(context.run_id), channelId: String(context.channel_id),
          ownerUserId: String(context.owner_user_id), agentName: String(context.agent_name),
          // The notice's face: its Agent's harness, which a renamed Agent's name no longer says.
          ...(context.harness ? { harness: String(context.harness) } : {}), machineId, hostId,
          // The Channel names the Machine as its owner did; the hostname is only an observation.
          ...(context.machine_name ? { machineName: String(context.machine_name) } : {}) };
        if (!notice ||
            spawnFailure && (context!.status !== "failed" ||
              metadata(context!).executionCancellation !== undefined ||
              context!.start_connected === true) ||
            // A start someone stopped did not fail: its stop answers for it.
            eventType === "machine_run_exited" && (metadata(context!).stopRequest !== undefined ||
              metadata(context!).executionCancellation !== undefined)) { /* no Channel notice */ }
        // A stop's Channel feedback is the daemon's actual termination result;
        // a scheduled occurrence keeps its own ledger instead.
        else if (baselineNotice && cleanRepositoryBaseline(metadata(context!).repositoryBaseline)?.noticeKey === input.repositoryBaseline?.noticeKey) {
          Object.assign(value, { repositoryBaselineNoticeContext: { ...notice, baseline: input.repositoryBaseline } });
        }
        else if (stopNotice) {
          const runMetadata = metadata(context!);
          const stopRequest = runMetadata.stopRequest;
          const channelStop = Boolean(stopRequest && typeof stopRequest === "object" && !Array.isArray(stopRequest) &&
            typeof (stopRequest as { sourceMessageId?: unknown }).sourceMessageId === "string" &&
            (stopRequest as { sourceMessageId: string }).sourceMessageId);
          const startupFailed = context!.status === "failed" && context!.startup_failed === true &&
            runMetadata.executionCancellation === undefined;
          const cause = !channelStop ? stopCause(context!, runMetadata) : {};
          // Routine confirmations are already visible in Instance/invocation
          // state, including stops from UI controls with no Channel command.
          // Failures and external causes still explain what happened.
          if (automationRunIdentity(runMetadata).automationOccurrenceId === undefined &&
              (payload.ok !== true || startupFailed || cause.stopCause !== undefined)) Object.assign(value, {
            stopResultNoticeContext: { ...notice, ok: payload.ok === true,
              // A channel stop answers on its command, not as another message.
              ...(channelStop ? { sourceMessageId: (stopRequest as { sourceMessageId: string }).sourceMessageId } : {}),
              ...(startupFailed ? { startupFailed: true } : {}),
              ...cause,
              controlKey: typeof payload.requestId === "string" && payload.requestId ? payload.requestId.slice(0, 200) : notice.runId,
              ...(typeof payload.error === "string" && payload.error.trim() ? { detail: payload.error.trim().slice(0, 2_000) } : {}) },
          });
        } else Object.assign(value, { startupFailureNoticeContext: { ...notice,
          // A summoned Run's failed start answers on the summon, not as another message.
          ...(context!.summon_message_id ? { sourceMessageId: String(context!.summon_message_id) } : {}),
          // A start its program refused as signed out is answered with the
          // sign-in, and the summon to send again once it is signed in.
          ...(refusedAsSignedOut(metadata(context!)) ? { signedOut: true,
            ...(context!.summoned === true && typeof metadata(context!).sourceMention === "string"
              ? { sourceMention: metadata(context!).sourceMention } : {}) } : {}) } });
      }
      await commit(tx, { spaceId: String(channel.space_id), commandId, requestDigest, value, at,
        ttlMs: eventType === "machine_run_snapshot" ? SNAPSHOT_REPLAY_TTL_MS : REPLAY_TTL_MS });
      return value;
    });
    await this.publishRuntimeRoutes(commandId, placement,
      Array.isArray(value.changedRunIds) ? value.changedRunIds.map(String) : []);
    // Re-read committed state on replay too. Never close a resumed/reborn
    // Instance merely because an earlier report terminalized its predecessor.
    const terminalInstances = input.preserveInstanceForReborn === true ? [] : await this.database.transaction({
      requestId: commandId, operation: "machine-lifecycle.terminal-instances",
      statement: "single_read",
      placement: { spaceId: placement.spaceId, shardId: placement.shardId,
        placementEpoch: placement.placementEpoch },
    }, tx => tx.query<QueryResultRow>({ name: "machine_lifecycle_terminal_instances_v1", text: `SELECT i.instance_id
      FROM data.instances i JOIN data.runs r ON r.run_id=i.run_id
      WHERE r.run_id=ANY($1::text[]) AND r.channel_id=$2 AND i.status='offline'
        AND r.status=ANY($3::text[])`,
      values: [Array.isArray(value.changedRunIds) ? value.changedRunIds.map(String) : [], channelId,
        [...TERMINAL_RUN_STATUSES]], maxRows: 10_000 }));
    return { ...value, terminalInstanceIds: terminalInstances.map(row => String(row.instance_id)) };
  }

  private async applyEvent(tx: DatabaseTransaction, input: MachineLifecycleInput & { at: string; spaceId: string;
    registryCausal?: RegistryCausalEvidence }) {
    const runId = typeof input.payload.runId === "string" && input.payload.runId.trim()
      ? text(input.payload.runId, "payload.runId", 300) : undefined;
    if (!runId) return undefined;
    const rows = await tx.query<QueryResultRow>({ name: "machine_lifecycle_run_lock_v2", text: `SELECT
      r.*,i.instance_id,i.status AS instance_status,i.version AS instance_version,
      i.channel_instance_id,${REGISTRATION_AGENT_NAME_SQL} AS agent_name
      FROM data.runs r LEFT JOIN data.instances i ON i.run_id=r.run_id
      ${registrationNameJoinSql("$3")}
      WHERE r.run_id=$1 AND r.channel_id=$2 FOR UPDATE OF r`, values: [runId, input.channelId, input.spaceId], maxRows: 1 });
    const run = rows[0];
    if (!run || run.owner_user_id !== input.ownerUserId) throw new RuntimeControlError(
      "not_found", 404, "Machine lifecycle Run is not owned by this principal");
    const body = metadata(run);
    if (body.machineId !== input.machineId) throw new RuntimeControlError(
      "forbidden", 403, "Machine lifecycle Machine does not match the Run");
    if ((input.eventType === "machine_run_exited" || input.eventType === "machine_stop_result") &&
        (typeof input.payload.executionKey !== "string" ||
         input.payload.executionKey !== body.executionKey)) throw new RuntimeControlError(
      "conflict", 409, "Machine lifecycle execution key does not match the Run");
    // The Hub's own verdict that a machine never answered a start is about a
    // start nobody saw happen. A launch the Agent connected did start, whether
    // or not its Run is still `running`: the connection outlives that status,
    // and a late unanswered verdict must not record the start as failed.
    if (input.eventType === "machine_spawn_result" && input.payload.unanswered === true) {
      if (run.status === "running" || run.status === "stopping") return undefined;
      const connected = await tx.query<QueryResultRow>({ name: "machine_lifecycle_connected_launch_v1", text: `SELECT
        launch_id FROM data.agent_launches launch WHERE launch.run_id=$1 AND ${launchConnectedSql("launch")} LIMIT 1`,
        values: [runId], maxRows: 1 });
      if (unansweredStartVerdict({ attempts: 3, agentConnected: connected.length > 0 }).verdict === "keep_live") return undefined;
    }
    const terminal = isTerminalRunStatus(run.status);
    let status: string | undefined;
    let finishedAt: string | null | undefined;
    const spawnOutcome = input.eventType === "machine_spawn_result"
      ? daemonSpawnOutcome({
        spawnOk: input.payload.ok === true,
        recoverableFailure: input.recoverableLaunchFailure === true,
        runStopping: run.status === "stopping",
        runTerminal: terminal,
      })
      : undefined;
    if (spawnOutcome && spawnOutcome.runStatus !== "unchanged") {
      // A Run a stop fenced while it spawned stays `stopping`: a late spawn
      // success must not hand it back the authority the stop removed.
      status = spawnOutcome.runStatus;
      finishedAt = spawnOutcome.runStatus === "failed" ? input.at : undefined;
    } else if (input.eventType === "machine_run_exited" && !terminal) {
      status = automationRunIdentity(body).automationId
        ? scheduledMachineExecutionCompleted(input.payload) ? "completed" : "failed"
        : machineExecutionCompleted(input.payload) ? "completed" : "exited";
      finishedAt = input.at;
    } else if (input.eventType === "machine_stop_result" && input.payload.ok === true) {
      status = terminal ? String(run.status) : "stopped";
      finishedAt = run.finished_at ? new Date(run.finished_at as Date).toISOString() : input.at;
    }
    const deletion = body.instanceDeletion && typeof body.instanceDeletion === "object"
      ? body.instanceDeletion as Record<string, unknown> : undefined;
    const deletionPending = deletion?.state === "pending";
    const cancellation = body.executionCancellation && typeof body.executionCancellation === "object"
      ? body.executionCancellation as Record<string, unknown> : undefined;
    const cleanupConfirmed = cancellation && (input.eventType === "machine_run_exited" ||
      input.eventType === "machine_stop_result" && input.payload.ok === true);
    if (input.eventType === "machine_run_exited") await recordMessageExecutions(tx, {
      spaceId: input.spaceId, channelId: input.channelId, runId, instanceId: run.instance_id,
      agentName: run.agent_name,
      channelInstanceId: run.channel_instance_id, at: input.at,
    }, input.payload.taskExecution);
    const terminalProgress = input.eventType === "machine_run_exited"
      ? invocationProgress(input.payload, input.at) ?? { observedAt: input.at } : undefined;
    const previousProgress = readInvocationProgress(body.invocationProgress);
    // The wrapper's outer error handler also writes this phase for errors that
    // escape after the provider was ready. Its startup steps distinguish them.
    const startupSteps = terminalProgress?.startupSteps as Array<{ phase: string }> | undefined;
    const providerStarted = startupSteps?.some(step => step.phase === "runtime_ready" || step.phase === "turn_running");
    const wrapperStartupFailed = terminalProgress?.phase === "wrapper_startup_failed" && !providerStarted &&
      !cancellation && !refusedAsSignedOut({ invocationProgress: terminalProgress }) &&
      cleanRuntimeOperationFailure(terminalProgress.operationFailure)?.retryable !== true;
    const lateStartupFailure = wrapperStartupFailed && run.status === "exited" &&
      body.daemonTerminalEvidence === undefined && body.stopRequest === undefined;
    const exitRest = input.eventType === "machine_run_exited" && (status || lateStartupFailure)
      ? runEndRestState({ metadata: body, runId, previousRunStatus: String(run.status),
        nextRunStatus: status ?? "exited", restReason: input.payload.restReason,
        statusPhase: providerStarted ? undefined : input.payload.statusPhase, wrapperStartupFailed }) : null;
    const terminalEvidence = input.eventType === "machine_run_exited" ||
      input.eventType === "machine_stop_result" && input.payload.ok === true ? {
        schemaVersion: 1,
        kind: input.eventType === "machine_run_exited" ? "run_exited" : "stop_succeeded",
        runId, machineId: input.machineId, hostname: input.hostId || undefined,
        ...(input.eventType === "machine_stop_result" ? { controlId: input.payload.requestId } : {}),
        executionKey: input.payload.executionKey, completedAt: input.at,
      } : undefined;
    // Readers that waited for this spawn command to complete (owner delete)
    // wait for this marker too: command completion commits before it.
    const spawnResult = input.eventType === "machine_spawn_result" && typeof input.payload.requestId === "string"
      ? { controlId: input.payload.requestId, ok: input.payload.ok === true, at: input.at } : undefined;
    const nextBody = { ...body,
      ...(cleanupConfirmed ? { executionCancellation: { ...cancellation,
        processCleanup: { ...(cancellation.processCleanup as Record<string, unknown>),
          status: "confirmed", confirmedAt: input.at } } } : {}),
      ...(terminalProgress ? { invocationProgress: {
        ...(previousProgress.startupSteps ? { startupSteps: previousProgress.startupSteps } : {}),
        ...(previousProgress.wrapperReadyAt ? { wrapperReadyAt: previousProgress.wrapperReadyAt } : {}),
        ...terminalProgress,
      } } : {}), ...(input.repoPool ? { repoPool: input.repoPool } : {}),
      ...(cleanRepositoryBaseline(input.repositoryBaseline) ? { repositoryBaseline: cleanRepositoryBaseline(input.repositoryBaseline) } : {}),
      ...(spawnResult ? { spawnResult } : {}),
      ...(input.eventType === "machine_spawn_result" && input.payload.ok === true && input.registryCausal
        ? { daemonRegistry: { schemaVersion: 1,
          connectionEpoch: input.registryCausal.connectionEpoch,
          sequence: input.registryCausal.sequence } } : {}),
      ...(terminalEvidence ? { daemonTerminalEvidence: terminalEvidence,
        // A late natural-exit report must not erase the exact stop receipt.
        ...(input.eventType === "machine_stop_result" ? { daemonStopEvidence: terminalEvidence } : {}),
      } : {}),
      };
    if (status || input.repoPool || cleanupConfirmed || spawnResult || lateStartupFailure && exitRest === "wake_failed") await tx.query({ name: "machine_lifecycle_run_update_v1", text: `UPDATE
      data.runs SET status=COALESCE($1,status),metadata_json=$2::jsonb,version=version+1,
      updated_at=$3,finished_at=COALESCE($4,finished_at) WHERE run_id=$5 AND owner_user_id=$6
      AND version=$7 RETURNING run_id`, values: [status ?? null, JSON.stringify(hostnameMetadata(nextBody)), input.at,
      finishedAt ?? null, runId, input.ownerUserId, run.version], maxRows: 1 });
    if (spawnOutcome && !cancellation) {
      // A recoverable failure is offered again, to whichever daemon holds the
      // machine next, as a new spawn command: the failed one already completed.
      const retry = spawnOutcome.launchState === "queued";
      const launchState = spawnOutcome.launchState;
      const retried = await tx.query({ name: "machine_lifecycle_launch_update_v2", text: `WITH input AS (SELECT
        $1::text AS run_id,$2::text AS launch_state,$3::boolean AS succeeded,
        $4::text AS failure_detail,$5::boolean AS retryable,$6::timestamptz AS at)
        UPDATE data.agent_launches launch SET
        state=COALESCE(input.launch_state,launch.state),daemon_offline=FALSE,
        error_stage=CASE WHEN input.succeeded THEN NULL ELSE 'daemon_spawn' END,
        error_code=CASE WHEN input.succeeded THEN NULL ELSE 'machine_spawn_failed' END,
        error_message=CASE WHEN input.succeeded THEN NULL ELSE left(input.failure_detail,2000) END,
        retryable=input.retryable,
        next_attempt_at=CASE WHEN input.retryable THEN clock_timestamp()+interval '5 seconds'
          ELSE launch.next_attempt_at END,
        control_id=CASE WHEN input.retryable THEN 'control:'||gen_random_uuid()::text ELSE launch.control_id END,
        attempt=launch.attempt+CASE WHEN input.retryable THEN 1 ELSE 0 END,
        command_durable_at=CASE WHEN input.retryable THEN NULL ELSE launch.command_durable_at END,
        lease_owner=NULL,lease_until=NULL,version=launch.version+1,updated_at=input.at,
        connected_at=CASE WHEN input.launch_state='connected' THEN COALESCE(launch.connected_at,input.at) ELSE launch.connected_at END,
        finished_at=CASE WHEN input.launch_state IN ('failed','connected') THEN input.at ELSE NULL END
        FROM input WHERE launch.run_id=input.run_id
        AND launch.state NOT IN ('connected','cancelled') RETURNING launch.control_id`, values: [runId, launchState,
      input.payload.ok === true, failureDetail(input.payload), retry, input.at], maxRows: 1 });
      if (retry && retried[0]) await tx.query({ name: "machine_lifecycle_retry_spawn_control_v1", text: `UPDATE
        data.runs SET metadata_json=jsonb_set(metadata_json,'{spawnControlId}',to_jsonb($2::text)),
        version=version+1,updated_at=$3 WHERE run_id=$1`,
      values: [runId, String(retried[0].control_id), input.at], maxRows: 0 });
    }
    if (run.instance_id && !deletionPending && (input.eventType === "machine_run_exited" ||
        input.eventType === "machine_stop_result" && input.payload.ok === true) &&
        run.instance_status !== "offline") await tx.query({
      name: "machine_lifecycle_instance_offline_v1", text: `UPDATE data.instances SET
        status='offline',version=version+1,updated_at=$1 WHERE instance_id=$2 AND run_id=$3
        AND version=$4 RETURNING instance_id`, values: [input.at, run.instance_id, runId,
      run.instance_version], maxRows: 1 });
    const restChanged = run.instance_id && !deletionPending
      ? await this.recordRestState(tx, input, runId, body, String(run.status), String(run.instance_id), status, exitRest)
      : false;
    // A Run that ended for good waits on nobody. An Instance a message can still
    // wake (sleeping, interrupted) keeps its waits: the answer is what wakes it.
    if (run.instance_id && input.eventType === "machine_run_exited" && (status || restChanged && lateStartupFailure) &&
        exitRest !== "sleeping" && exitRest !== "interrupted") {
      await releaseDeclaredWaits(tx, { spaceId: input.spaceId, channelId: input.channelId, authorKind: "agent",
        authorIds: [String(run.instance_id)], at: input.at });
    }
    // A stopped reborn predecessor makes its waiting successor due now, so the
    // coordinator wake that follows the stop does not wait out the retry delay.
    if (run.instance_id && input.preserveInstanceForReborn === true &&
        input.eventType === "machine_stop_result" && input.payload.ok === true) await tx.query({
      name: "machine_lifecycle_reborn_due_v1", text: `UPDATE data.agent_reborn_intents
        SET next_attempt_at=clock_timestamp() WHERE source_instance_id=$1 AND source_run_id=$2
        AND state='waiting' AND next_attempt_at>clock_timestamp()`,
      values: [run.instance_id, runId], maxRows: 0 });
    if (status && isTerminalRunStatus(status) && run.instance_id &&
        input.preserveInstanceForReborn !== true) await tx.query({
      name: "machine_lifecycle_trace_expire_v1", text: `UPDATE data.trace_access_grants SET
        status='expired',version=version+1,decided_at=COALESCE(decided_at,$2)
        WHERE instance_id=$1 AND status='approved' AND duration IN ('once','channel')`,
      values: [run.instance_id, input.at], maxRows: 0 });
    return status || input.repoPool || cleanupConfirmed || restChanged ? runId : undefined;
  }

  /**
   * Why this Run's end leaves its Instance offline (docs/instance-sleep.md §1).
   * A sleep or confirmed startup failure report may refine the interrupted
   * state a snapshot recorded for the same Run. A stop still wins, and a
   * reborn predecessor's stop leaves the state to its successor.
   */
  private async recordRestState(tx: DatabaseTransaction, input: MachineLifecycleInput & { at: string },
    runId: string, body: Record<string, unknown>, previousRunStatus: string, instanceId: string,
    nextRunStatus: string | undefined, exitRest: InstanceRestState | null): Promise<boolean> {
    let rest = exitRest;
    let refineOnly = rest !== null && nextRunStatus === undefined;
    if (!rest && input.eventType === "machine_run_exited" && !nextRunStatus && input.payload.restReason === "sleeping" &&
        previousRunStatus === "exited" && resumableChannelRun(body)) {
      rest = "sleeping";
      refineOnly = true;
    } else if (input.eventType === "machine_stop_result" && input.payload.ok === true &&
        input.preserveInstanceForReborn !== true && nextRunStatus === "stopped" && resumableChannelRun(body)) {
      rest = "stopped";
    }
    if (!rest) return false;
    const wakeGate = startupFailureWakeGate({ isWrapperStartupFailed: rest === "wake_failed", priorRestState: rest });
    const reason = !wakeGate.allowAutoWake && wakeGate.nextRestState === "wake_failed"
      ? Array.from(failureDetail(input.payload)).slice(0, 200).join("") : null;
    const changed = await tx.query({ name: "machine_lifecycle_instance_rest_v2", text: `UPDATE data.instances SET
      rest_state=$1,rest_reason=$6,version=version+1,updated_at=GREATEST(updated_at,$2)
      WHERE instance_id=$3 AND run_id=$4 AND status='offline' AND rest_state IS DISTINCT FROM $1
        AND (rest_state IS NULL OR rest_state<>'stopped')
        AND ($1='stopped' OR rest_state IS NULL OR rest_state<>'wake_failed')
        AND (NOT $5::boolean OR rest_state IS NULL OR rest_state='interrupted')
      RETURNING instance_id`, values: [rest, input.at, instanceId, runId, refineOnly, reason], maxRows: 1 });
    return changed.length > 0;
  }

  private async reconcileSnapshot(tx: DatabaseTransaction, input: { spaceId: string; ownerUserId: string; machineId: string;
    hostId: string; channelId: string; payload: Record<string, unknown>; at: string;
    registryCausal?: RegistryCausalEvidence }) {
    if (!Array.isArray(input.payload.runs)) return [];
    // A partial snapshot is one Run's progress event: it records progress and
    // never retires a Run, so it neither needs nor advances the snapshot head.
    const complete = input.payload.snapshotComplete === true;
    if (!complete && !input.registryCausal) return [];
    if (complete && input.registryCausal) {
      const accepted = await tx.query<QueryResultRow>({ name: "machine_lifecycle_snapshot_head_v2", text: `INSERT INTO
        data.machine_run_snapshot_heads
        (owner_user_id,machine_id,hostname,channel_id,connection_epoch,registry_sequence,captured_at,updated_at)
        VALUES ($1,$2,NULLIF($3,''),$4,$5,$6,$7,$8)
        ON CONFLICT (owner_user_id,machine_id,channel_id) DO UPDATE SET
          hostname=EXCLUDED.hostname,
          connection_epoch=EXCLUDED.connection_epoch,registry_sequence=EXCLUDED.registry_sequence,
          captured_at=EXCLUDED.captured_at,updated_at=EXCLUDED.updated_at
        WHERE data.machine_run_snapshot_heads.connection_epoch<EXCLUDED.connection_epoch OR
          (data.machine_run_snapshot_heads.connection_epoch=EXCLUDED.connection_epoch AND
           data.machine_run_snapshot_heads.registry_sequence<EXCLUDED.registry_sequence)
        RETURNING registry_sequence`, values: [input.ownerUserId, input.machineId, input.hostId,
        input.channelId, input.registryCausal.connectionEpoch, input.registryCausal.sequence,
        input.registryCausal.capturedAt, input.at], maxRows: 1 });
      if (!accepted[0]) return [];
    }
    const runIds = new Set<string>();
    const executionKeys = new Set<string>();
    for (const [index, value] of input.payload.runs.entries()) {
      const item = record(value, `payload.runs[${index}]`);
      if (typeof item.runId === "string" && item.runId.trim()) runIds.add(text(item.runId, "runId", 300));
      if (typeof item.executionKey === "string" && item.executionKey.trim()) {
        executionKeys.add(text(item.executionKey, "executionKey", 300));
      }
      if (!item.runId && !item.executionKey) throw new RuntimeControlError(
        "invalid_machine_lifecycle", 400, "Snapshot item requires a Run or execution key");
    }
    // Split active-run and non-offline-instance candidates via UNION so the
    // cross-table OR cannot force a scan of every historical terminal Run in
    // the Channel (`runs_channel_status_idx` + `instances_run_id_key`).
    const rows = await tx.query<QueryResultRow>({ name: "machine_lifecycle_snapshot_runs_v5", text: `WITH
      candidate_runs AS (
        SELECT r.run_id FROM data.runs r
        WHERE r.owner_user_id=$1 AND r.channel_id=$2
          AND r.status IN ('running','stopping')
          AND r.metadata_json->>'machineId'=$3
        UNION
        SELECT i.run_id FROM data.instances i
        WHERE i.channel_id=$2 AND i.status<>'offline'
      )
      SELECT
      r.run_id,r.status,r.version,r.metadata_json,r.updated_at,i.instance_id,
      i.version AS instance_version,i.status AS instance_status,i.channel_instance_id,
      ${REGISTRATION_AGENT_NAME_SQL} AS agent_name
      FROM candidate_runs cand
      JOIN data.runs r ON r.run_id=cand.run_id
      LEFT JOIN data.instances i ON i.run_id=r.run_id
      ${registrationNameJoinSql("$4")}
      WHERE r.owner_user_id=$1 AND r.channel_id=$2 AND
        (r.status IN ('running','stopping') OR
         (r.status IN (${TERMINAL_RUN_STATUS_SQL}) AND i.status<>'offline'))
        AND r.metadata_json->>'machineId'=$3
      ORDER BY r.run_id LIMIT 1001 FOR UPDATE OF r`,
    values: [input.ownerUserId, input.channelId, input.machineId, input.spaceId], maxRows: 1001 });
    if (rows.length > 1_000) throw new RuntimeControlError(
      "capacity", 409, "Machine snapshot exceeds the bounded live Run capacity");
    const executionBatches: Array<{ context: { spaceId: string; channelId: string; runId: string;
      instanceId?: string; agentName?: string; channelInstanceId?: string; at: string }; raw: unknown }> = [];
    const progressUpdates: Array<{ run_id: string; expected_version: number; progress: Record<string, unknown> }> = [];
    const exitingRuns: Array<{ run_id: string; expected_version: number }> = [];
    const instanceUpdates: Array<{ instance_id: string; run_id: string; expected_version: number;
      rest_state: InstanceRestState | null; terminal_only: boolean }> = [];
    const releaseWaitInstanceIds: string[] = [];
    const changedCandidates: Array<{ runId: string; terminalOnly: boolean }> = [];
    for (const row of rows) {
      const runId = String(row.run_id);
      const body = metadata(row);
      const reported = runIds.has(runId) || typeof body.executionKey === "string" &&
        executionKeys.has(body.executionKey);
      if (!complete && !reported) continue;
      if (isTerminalRunStatus(row.status)) {
        if (!complete) continue;
        if (row.instance_id) {
          instanceUpdates.push({ instance_id: String(row.instance_id), run_id: runId,
            expected_version: Number(row.instance_version), rest_state: null, terminal_only: true });
          changedCandidates.push({ runId, terminalOnly: true });
        }
        continue;
      }
      if (reported) {
        // Progress requires the exact Run AND execution binding, plus an accepted
        // causal snapshot. Legacy identity-only snapshots still reconcile presence.
        const item = input.registryCausal ? input.payload.runs.find((value) => {
          const candidate = value as Record<string, unknown>;
          return candidate.runId === row.run_id && typeof candidate.executionKey === "string" &&
            candidate.executionKey === body.executionKey;
        }) : undefined;
        if (item && typeof item === "object") executionBatches.push({
          context: {
            spaceId: input.spaceId, channelId: input.channelId, runId,
            instanceId: row.instance_id ? String(row.instance_id) : undefined,
            agentName: row.agent_name ? String(row.agent_name) : undefined,
            channelInstanceId: row.channel_instance_id !== undefined && row.channel_instance_id !== null
              ? String(row.channel_instance_id) : undefined,
            at: input.at,
          },
          raw: (item as Record<string, unknown>).taskExecution,
        });
        const progress = invocationProgress(item, input.at);
        if (progress) progressUpdates.push({ run_id: runId, expected_version: Number(row.version), progress });
        // Progress does not retire a Run or alter the active-run routing cache.
        continue;
      }
      if (input.registryCausal && !snapshotMayRetireRun(
        body, row.updated_at, input.registryCausal, input.at,
      )) continue;
      exitingRuns.push({ run_id: runId, expected_version: Number(row.version) });
      // The daemon no longer has the process: it ended without a stop or a
      // sleep report, so the Instance was interrupted (or was stopping).
      const rest = row.instance_id
        ? runEndRestState({ metadata: body, previousRunStatus: String(row.status), nextRunStatus: "exited" })
        : null;
      if (row.instance_id && (row.instance_status !== "offline" || rest !== null)) {
        instanceUpdates.push({ instance_id: String(row.instance_id), run_id: runId,
          expected_version: Number(row.instance_version), rest_state: rest, terminal_only: false });
      }
      // Gone for good rather than resting: nobody is waiting any more.
      if (row.instance_id && rest !== "sleeping" && rest !== "interrupted") {
        releaseWaitInstanceIds.push(String(row.instance_id));
      }
      changedCandidates.push({ runId, terminalOnly: false });
    }
    if (executionBatches.length > 0) await recordMessageExecutionsBatch(tx, executionBatches);
    const retiredTerminalRuns = new Set<string>();
    if (progressUpdates.length > 0 || exitingRuns.length > 0 || instanceUpdates.length > 0) {
      const retiredRows = await tx.query<QueryResultRow>({ name: "machine_lifecycle_snapshot_apply_v1", text: `WITH
          run_progress AS (
            UPDATE data.runs SET
              metadata_json=jsonb_set(metadata_json,'{invocationProgress}',entry.progress),
              version=data.runs.version+1,updated_at=$1::timestamptz
            FROM jsonb_to_recordset($3::jsonb) AS entry(run_id text,expected_version bigint,progress jsonb)
            WHERE data.runs.run_id=entry.run_id AND data.runs.owner_user_id=$2
              AND data.runs.version=entry.expected_version
            RETURNING data.runs.run_id
          ),
          run_exit AS (
            UPDATE data.runs SET
              status='exited',version=data.runs.version+1,updated_at=$1::timestamptz,finished_at=$1::timestamptz
            FROM jsonb_to_recordset($4::jsonb) AS entry(run_id text,expected_version bigint)
            WHERE data.runs.run_id=entry.run_id AND data.runs.owner_user_id=$2
              AND data.runs.version=entry.expected_version
            RETURNING data.runs.run_id
          ),
          instance_update AS (
            UPDATE data.instances SET
              status=CASE WHEN data.instances.status<>'offline' AND data.instances.version=entry.expected_version
                THEN 'offline' ELSE data.instances.status END,
              rest_state=CASE
                WHEN NOT entry.terminal_only AND entry.rest_state IS NOT NULL AND data.instances.rest_state IS NULL
                  AND (data.instances.status='offline' OR data.instances.version=entry.expected_version)
                THEN entry.rest_state ELSE data.instances.rest_state END,
              version=data.instances.version+1,
              updated_at=GREATEST(data.instances.updated_at,$1::timestamptz)
            FROM jsonb_to_recordset($5::jsonb) AS entry(
              instance_id text,run_id text,expected_version bigint,rest_state text,terminal_only boolean)
            WHERE data.instances.instance_id=entry.instance_id AND data.instances.run_id=entry.run_id
              AND ((data.instances.status<>'offline' AND data.instances.version=entry.expected_version)
                OR (NOT entry.terminal_only AND entry.rest_state IS NOT NULL
                  AND data.instances.rest_state IS NULL AND data.instances.status='offline'))
            RETURNING data.instances.run_id,entry.terminal_only
          )
        SELECT run_id FROM instance_update WHERE terminal_only`,
      values: [input.at, input.ownerUserId, JSON.stringify(progressUpdates),
        JSON.stringify(exitingRuns), JSON.stringify(instanceUpdates)],
      maxRows: Math.max(1, instanceUpdates.length) });
      for (const row of retiredRows) retiredTerminalRuns.add(String(row.run_id));
    }
    if (releaseWaitInstanceIds.length > 0) await releaseDeclaredWaits(tx, {
      spaceId: input.spaceId, channelId: input.channelId, authorKind: "agent",
      authorIds: releaseWaitInstanceIds, at: input.at });
    return changedCandidates
      .filter(item => !item.terminalOnly || retiredTerminalRuns.has(item.runId))
      .map(item => item.runId);
  }
}
