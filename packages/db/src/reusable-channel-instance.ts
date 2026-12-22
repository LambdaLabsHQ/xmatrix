import {
  parseReusableInstanceRowJson,
  selectReusableChannelInstanceCandidate,
  stripRepoPrefix,
} from "#mbt/db_core";
import {
  TERMINAL_RUN_STATUS_SQL,
  canonicalRegistrationHarness,
  encodeMbtSentinelJson,
  repoSummonReference,
  unshieldLoneSurrogatesInValue,
  type AutoLaunchTags,
  type LaunchReusePolicy,
} from "@xmatrix/protocol";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";

export interface ReusableInstanceCandidateRow {
  readonly instanceId: string;
  readonly runId: string;
  readonly channelInstanceId: number;
  readonly instanceStatus: string;
  readonly restState: string | null;
  readonly updatedAtMs: number;
  readonly ownerUserId: string;
  readonly machineId: string | null;
  readonly harness: string | null;
  readonly agentName: string;
  readonly workspaceCanonicalCwd: string | null;
  readonly repo: string | null;
  readonly checkedOutRepos?: readonly string[];
  readonly model: string | null;
  readonly effort: string | null;
  readonly bindingSpaceId: string | null;
  readonly grantState: string | null;
  readonly policyState: string | null;
  readonly ownerIsMember: boolean;
  readonly callerMayLaunch: boolean;
  readonly executionFenceValid: boolean;
  readonly hasActiveExec: boolean;
  readonly lastCompletedMs: number | null;
  readonly isLiveEligible: boolean;
  readonly isRestingEligible: boolean;
}

export interface ReusableInstanceTarget {
  readonly harness?: string;
  readonly machineId?: string;
  readonly ownerUserId?: string;
}

export interface ReusableChannelInstanceMatch {
  readonly mode: "live" | "resting";
  readonly instanceId: string;
  readonly runId: string;
  readonly ownerUserId: string;
  readonly harness: string | null;
  readonly agentName: string;
  readonly channelInstanceId: number;
}

export const REUSABLE_CHANNEL_INSTANCES_SQL = `SELECT
  i.instance_id,
  i.run_id,
  i.channel_instance_id,
  i.status AS instance_status,
  i.rest_state,
  floor(extract(epoch from i.updated_at) * 1000)::bigint AS updated_at_ms,
  i.presentation_json,
  r.owner_user_id,
  r.workspace_machine_id,
  r.workspace_canonical_cwd,
  r.metadata_json,
  b.space_id AS binding_space_id,
  b.machine_id,
  b.harness,
  b.requested_json,
  reg.display_name,
  acc.grant_state,
  acc.policy_state,
  TRUE AS owner_is_member,
  (
    actor_member.role IN ('owner','admin','member')
    OR (actor_member.role = 'participant' AND actor_member.user_id = b.owner_user_id)
  ) AS caller_may_launch,
  (
    b.grant_execution_revision = acc.grant_execution_revision
    AND b.policy_execution_revision = acc.policy_execution_revision
  ) AS execution_fence_valid,
  COALESCE(exec_stats.has_active_exec, FALSE) AS has_active_exec,
  exec_stats.last_completed_ms,
  (
    i.status IN ('online','idle','busy')
    AND NULLIF(i.presentation_json->>'offlineReason', '') IS NULL
    AND r.status IN ('starting','running')
    AND r.metadata_json->'stopRequest' IS NULL
    AND r.metadata_json->'executionCancellation' IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM data.registration_stop_intents s
      WHERE s.run_id = r.run_id AND s.state = 'pending'
    )
  ) AS is_live_eligible,
  (
    i.status = 'offline'
    AND i.rest_state IN ('sleeping','interrupted')
    AND r.status IN (${TERMINAL_RUN_STATUS_SQL})
    AND NOT EXISTS (
      SELECT 1 FROM data.agent_reborn_intents intent
      WHERE intent.source_instance_id = i.instance_id AND intent.state IN ('waiting','prepared')
    )
  ) AS is_resting_eligible
FROM data.instances i
JOIN data.runs r ON r.run_id = i.run_id AND r.channel_id = i.channel_id
JOIN data.channels c ON c.channel_id = i.channel_id AND c.space_id = $2
JOIN data.run_agent_registrations b
  ON b.run_id = r.run_id AND b.space_id = c.space_id AND b.owner_user_id = r.owner_user_id
JOIN data.space_members owner_member
  ON owner_member.space_id = b.space_id AND owner_member.user_id = b.owner_user_id
JOIN data.space_members actor_member
  ON actor_member.space_id = c.space_id AND actor_member.user_id = $3
JOIN data.space_agent_registration_access acc
  ON acc.space_id = b.space_id AND acc.owner_user_id = b.owner_user_id
  AND acc.machine_id = b.machine_id AND acc.harness = b.harness
LEFT JOIN data.space_agent_registrations reg
  ON reg.space_id = b.space_id AND reg.owner_user_id = b.owner_user_id
  AND reg.machine_id = b.machine_id AND reg.harness = b.harness
LEFT JOIN LATERAL (
  SELECT
    BOOL_OR(e.state IN ('accepted','running')) AS has_active_exec,
    MAX(e.finished_at_millis) FILTER (WHERE e.state = 'completed') AS last_completed_ms
  FROM data.agent_message_executions e
  WHERE e.run_id = i.run_id
) exec_stats ON TRUE
WHERE i.channel_id = $1
  AND c.space_id = $2
  AND (${channelCapabilityPredicate({
    capability: "runtime_new_work",
    channelAlias: "c",
    principalKindSql: "'user'",
    principalIdSql: "$3",
  })})
  AND (
    actor_member.role IN ('owner','admin','member')
    OR (actor_member.role = 'participant' AND actor_member.user_id = b.owner_user_id)
  )
  AND acc.grant_state = 'active'
  AND acc.policy_state = 'enabled'
  AND b.grant_execution_revision = acc.grant_execution_revision
  AND b.policy_execution_revision = acc.policy_execution_revision
  AND (
    (
      i.status IN ('online','idle','busy')
      AND NULLIF(i.presentation_json->>'offlineReason', '') IS NULL
      AND r.status IN ('starting','running')
      AND r.metadata_json->'stopRequest' IS NULL
      AND r.metadata_json->'executionCancellation' IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM data.registration_stop_intents s
        WHERE s.run_id = r.run_id AND s.state = 'pending'
      )
    )
    OR (
      i.status = 'offline'
      AND i.rest_state IN ('sleeping','interrupted')
      AND r.status IN (${TERMINAL_RUN_STATUS_SQL})
      AND NOT EXISTS (
        SELECT 1 FROM data.agent_reborn_intents intent
        WHERE intent.source_instance_id = i.instance_id AND intent.state IN ('waiting','prepared')
      )
    )
  )
ORDER BY i.updated_at DESC, i.channel_instance_id DESC
LIMIT 64`;

function normalizedRepo(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const raw = stripRepoPrefix(value);
  const ref = repoSummonReference(raw) ?? raw.trim();
  return ref ? ref.toLowerCase() : undefined;
}

function canonicalHarnessOrLower(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    return canonicalRegistrationHarness(raw);
  } catch {
    const trimmed = raw.trim().toLowerCase();
    return trimmed.length > 0 ? trimmed : undefined;
  }
}

/** Parses one SQL row from {@link REUSABLE_CHANNEL_INSTANCES_SQL} into a typed candidate. */
export function parseReusableInstanceRow(raw: Record<string, unknown>): ReusableInstanceCandidateRow | null {
  const encoded = parseReusableInstanceRowJson(encodeMbtSentinelJson(raw));
  if (!encoded) return null;
  return unshieldLoneSurrogatesInValue(JSON.parse(encoded) as ReusableInstanceCandidateRow);
}

/**
 * Pure reuse selection for `reuse:idle` / `reuse:any` (and `@auto?` / `@<harness>?` sugar).
 *
 * Ranks matching authorized Channel instances:
 *  0. live & idle (no active execution)
 *  1. resting (`sleeping` / `interrupted`)
 *  2. live & busy (only under `policy === "any"`)
 *
 * Fails closed whenever registration authorization (`spaceId`, active binding,
 * Space membership, caller launch authority, grant/policy state, execution fence)
 * or an explicit target/launch condition (`harness`, `machine`, `repo`, `pwd`,
 * `model`, `effort`) is not satisfied.
 */
export function selectReusableChannelInstance(
  rows: readonly ReusableInstanceCandidateRow[],
  criteria: {
    readonly policy: LaunchReusePolicy;
    readonly spaceId?: string;
    readonly target?: ReusableInstanceTarget;
    readonly tags?: AutoLaunchTags;
    readonly excludeInstanceIds?: ReadonlySet<string>;
    readonly machineMatches?: (ownerUserId: string, machineId: string) => boolean;
    readonly restingMachineOnline?: (ownerUserId: string, machineId: string) => boolean;
  },
): ReusableChannelInstanceMatch | undefined {
  const targetHarness = canonicalHarnessOrLower(criteria.target?.harness ?? criteria.tags?.harness);
  const requestedRepo = normalizedRepo(criteria.tags?.repo);
  const tagMachine = criteria.tags?.machine;

  const candidates = rows.map((row, index) => {
    const machineTagMatches = !tagMachine
      ? true
      : row.machineId === null
        ? false
        : criteria.machineMatches
          ? criteria.machineMatches(row.ownerUserId, row.machineId)
          : row.machineId === tagMachine;
    const restingMachineOnline = !criteria.restingMachineOnline
      ? true
      : row.machineId !== null && criteria.restingMachineOnline(row.ownerUserId, row.machineId);
    const checkedOut: string[] = [];
    if (requestedRepo && row.checkedOutRepos) {
      for (const entry of row.checkedOutRepos) {
        const norm = normalizedRepo(entry);
        if (norm) checkedOut.push(norm);
      }
    }
    return {
      index,
      excluded: Boolean(criteria.excludeInstanceIds?.has(row.instanceId)),
      binding_space_id: row.bindingSpaceId ?? undefined,
      owner_is_member: row.ownerIsMember,
      caller_may_launch: row.callerMayLaunch,
      grant_state: row.grantState ?? undefined,
      policy_state: row.policyState ?? undefined,
      execution_fence_valid: row.executionFenceValid,
      owner_user_id: row.ownerUserId,
      machine_id: row.machineId ?? undefined,
      canonical_harness: canonicalHarnessOrLower(row.harness),
      machine_tag_matches: machineTagMatches,
      normalized_repo: requestedRepo ? normalizedRepo(row.repo) : undefined,
      normalized_checked_out_repos: checkedOut,
      workspace_canonical_cwd: row.workspaceCanonicalCwd ?? undefined,
      model: row.model ?? undefined,
      effort: row.effort ?? undefined,
      instance_status: row.instanceStatus,
      has_active_exec: row.hasActiveExec,
      is_live_eligible: row.isLiveEligible,
      is_resting_eligible: row.isRestingEligible,
      resting_machine_online: restingMachineOnline,
      has_last_completed_ms: row.lastCompletedMs !== null,
      last_completed_ms: row.lastCompletedMs ?? -1,
      updated_at_ms: row.updatedAtMs,
      channel_instance_id: row.channelInstanceId,
    };
  });

  const selection = selectReusableChannelInstanceCandidate(
    candidates,
    criteria.policy === "any",
    criteria.spaceId,
    criteria.target?.ownerUserId,
    criteria.target?.machineId,
    targetHarness,
    Boolean(tagMachine),
    requestedRepo,
    criteria.tags?.pwd,
    criteria.tags?.model,
    criteria.tags?.effort,
  );
  if (!selection.found) return undefined;
  const best = rows[selection.selected_index]!;
  return {
    mode: selection.mode === "resting" ? "resting" : "live",
    instanceId: best.instanceId,
    runId: best.runId,
    ownerUserId: best.ownerUserId,
    harness: best.harness,
    agentName: best.agentName,
    channelInstanceId: best.channelInstanceId,
  };
}
