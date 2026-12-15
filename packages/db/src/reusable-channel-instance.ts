import {
  TERMINAL_RUN_STATUS_SQL,
  canonicalRegistrationHarness,
  repoSummonReference,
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

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function firstNonEmptyString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length > 0) return trimmed;
    }
  }
  return null;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const items: string[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed.length > 0) items.push(trimmed);
    }
  }
  return items;
}

function normalizedRepo(value: string | null | undefined): string | null {
  if (!value) return null;
  const raw = value.startsWith("repo:") ? value.slice("repo:".length) : value;
  const ref = repoSummonReference(raw) ?? raw.trim();
  return ref ? ref.toLowerCase() : null;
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
  const instanceId = firstNonEmptyString(raw.instance_id);
  const runId = firstNonEmptyString(raw.run_id);
  const ownerUserId = firstNonEmptyString(raw.owner_user_id);
  if (!instanceId || !runId || !ownerUserId) return null;
  const presentation = recordOf(raw.presentation_json);
  const metadata = recordOf(raw.metadata_json);
  const launchConditions = recordOf(metadata?.launchConditions);
  const routingDecision = recordOf(metadata?.routingDecision);
  const routingParameters = recordOf(routingDecision?.parameters);
  const routingSelections = recordOf(routingParameters?.selections);
  const requested = recordOf(raw.requested_json);
  const requestedWorkspaces = stringArray(requested?.workspaces);
  const requestedModels = stringArray(requested?.models);
  const checkedOutRepos = stringArray(metadata?.checkedOutRepos);
  const harness = firstNonEmptyString(raw.harness, metadata?.harness);
  const agentName = firstNonEmptyString(raw.display_name, metadata?.agentName, harness) ?? instanceId;
  const machineId = firstNonEmptyString(raw.machine_id, raw.workspace_machine_id);
  const repo = firstNonEmptyString(
    presentation?.repository,
    presentation?.repo,
    metadata?.remoteRepo,
    metadata?.checkoutRepo,
    checkedOutRepos[checkedOutRepos.length - 1],
    metadata?.repo,
    launchConditions?.repo,
    requested?.repo,
    typeof requested?.workspaceReference === "string" && requested.workspaceReference.startsWith("repo:")
      ? requested.workspaceReference
      : undefined,
    requestedWorkspaces.find(entry => entry.startsWith("repo:")),
  );
  const model = firstNonEmptyString(
    presentation?.model,
    metadata?.wakeRuntimeModel,
    metadata?.preferredRuntimeModel,
    metadata?.requestedRuntimeModel,
    metadata?.modelResource,
    metadata?.model,
    launchConditions?.model,
    requested?.model,
    requestedModels[0],
  );
  const effort = firstNonEmptyString(
    presentation?.effort,
    metadata?.wakeRuntimeEffort,
    routingSelections?.effort,
    metadata?.effort,
    launchConditions?.effort,
    requested?.effort,
  );
  const channelInstanceId = Number(raw.channel_instance_id);
  const updatedAtMs = Number(raw.updated_at_ms);
  const lastCompletedMs = raw.last_completed_ms === null || raw.last_completed_ms === undefined
    ? null
    : Number(raw.last_completed_ms);
  return {
    instanceId,
    runId,
    channelInstanceId: Number.isSafeInteger(channelInstanceId) && channelInstanceId > 0 ? channelInstanceId : 1,
    instanceStatus: String(raw.instance_status ?? "offline"),
    restState: firstNonEmptyString(raw.rest_state),
    updatedAtMs: Number.isFinite(updatedAtMs) ? updatedAtMs : 0,
    ownerUserId,
    machineId,
    harness,
    agentName,
    workspaceCanonicalCwd: firstNonEmptyString(raw.workspace_canonical_cwd),
    repo,
    ...(checkedOutRepos.length > 0 ? { checkedOutRepos } : {}),
    model,
    effort,
    bindingSpaceId: firstNonEmptyString(raw.binding_space_id),
    grantState: firstNonEmptyString(raw.grant_state),
    policyState: firstNonEmptyString(raw.policy_state),
    ownerIsMember: raw.owner_is_member === true,
    callerMayLaunch: raw.caller_may_launch === true,
    executionFenceValid: raw.execution_fence_valid === true,
    hasActiveExec: raw.has_active_exec === true,
    lastCompletedMs: lastCompletedMs !== null && Number.isFinite(lastCompletedMs) ? lastCompletedMs : null,
    isLiveEligible: raw.is_live_eligible === true,
    isRestingEligible: raw.is_resting_eligible === true,
  };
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
  const requestedPwd = criteria.tags?.pwd?.trim();
  const requestedModel = criteria.tags?.model?.trim().toLowerCase();
  const requestedEffort = criteria.tags?.effort?.trim().toLowerCase();

  const ranked: Array<{
    rank: number;
    mode: "live" | "resting";
    row: ReusableInstanceCandidateRow;
  }> = [];

  for (const row of rows) {
    if (criteria.excludeInstanceIds?.has(row.instanceId)) continue;
    // Every reusable Run must hold a current Space-scoped registration binding
    // whose owner is still a Space member, whose caller is allowed to launch it,
    // and whose active grant/policy and execution revision fence still match.
    if (
      !row.bindingSpaceId ||
      (criteria.spaceId && row.bindingSpaceId !== criteria.spaceId) ||
      !row.ownerIsMember ||
      !row.callerMayLaunch ||
      row.grantState !== "active" ||
      row.policyState !== "enabled" ||
      !row.executionFenceValid
    ) {
      continue;
    }
    if (criteria.target?.ownerUserId && row.ownerUserId !== criteria.target.ownerUserId) continue;
    if (criteria.target?.machineId && row.machineId !== criteria.target.machineId) continue;
    if (targetHarness) {
      const rowHarness = canonicalHarnessOrLower(row.harness);
      if (!rowHarness || rowHarness !== targetHarness) continue;
    }
    if (criteria.tags?.machine) {
      if (!row.machineId) continue;
      if (criteria.machineMatches) {
        if (!criteria.machineMatches(row.ownerUserId, row.machineId)) continue;
      } else if (row.machineId !== criteria.tags.machine) {
        continue;
      }
    }
    if (requestedRepo) {
      const matchesPrimary = normalizedRepo(row.repo) === requestedRepo;
      const matchesCheckedOut = row.checkedOutRepos?.some(entry => normalizedRepo(entry) === requestedRepo) ?? false;
      if (!matchesPrimary && !matchesCheckedOut) continue;
    }
    if (requestedPwd) {
      if (!row.workspaceCanonicalCwd || row.workspaceCanonicalCwd !== requestedPwd) continue;
    }
    if (requestedModel) {
      if (!row.model || row.model.trim().toLowerCase() !== requestedModel) continue;
    }
    if (requestedEffort) {
      if (!row.effort || row.effort.trim().toLowerCase() !== requestedEffort) continue;
    }

    const isLiveIdle = row.isLiveEligible &&
      (row.instanceStatus === "online" || row.instanceStatus === "idle") &&
      !row.hasActiveExec;
    const isResting = row.isRestingEligible && (
      !criteria.restingMachineOnline
      || (row.machineId !== null && criteria.restingMachineOnline(row.ownerUserId, row.machineId))
    );
    const isLiveBusy = row.isLiveEligible && !isLiveIdle;

    if (isLiveIdle) {
      ranked.push({ rank: 0, mode: "live", row });
    } else if (isResting) {
      ranked.push({ rank: 1, mode: "resting", row });
    } else if (criteria.policy === "any" && isLiveBusy) {
      ranked.push({ rank: 2, mode: "live", row });
    }
  }

  if (ranked.length === 0) return undefined;
  ranked.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const aDone = a.row.lastCompletedMs ?? -1;
    const bDone = b.row.lastCompletedMs ?? -1;
    if (aDone !== bDone) return bDone - aDone;
    if (a.row.updatedAtMs !== b.row.updatedAtMs) return b.row.updatedAtMs - a.row.updatedAtMs;
    return b.row.channelInstanceId - a.row.channelInstanceId;
  });

  const best = ranked[0]!;
  return {
    mode: best.mode,
    instanceId: best.row.instanceId,
    runId: best.row.runId,
    ownerUserId: best.row.ownerUserId,
    harness: best.row.harness,
    agentName: best.row.agentName,
    channelInstanceId: best.row.channelInstanceId,
  };
}
