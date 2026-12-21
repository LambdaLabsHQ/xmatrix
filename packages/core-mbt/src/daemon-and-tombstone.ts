import {
  cross_space_grant_decide,
  cross_space_grant_effective_status,
  daemon_spawn_outcome,
  instance_deletion_fence,
  reborn_reuse_session_key,
  tombstone_mutation_gate,
} from "#mbt";

// --- 30. Daemon spawn outcome, stop-fence, owner-delete & reborn session-key algebra ---

const DAEMON_RUN_STATUSES = ["unchanged", "running", "failed"] as const;
const DAEMON_LAUNCH_STATES = ["spawned", "queued", "failed"] as const;

export function daemonSpawnOutcome(i: {
  readonly spawnOk: boolean;
  readonly recoverableFailure: boolean;
  readonly runStopping: boolean;
  readonly runTerminal: boolean;
}): {
  readonly runStatus: (typeof DAEMON_RUN_STATUSES)[number];
  readonly launchState: (typeof DAEMON_LAUNCH_STATES)[number];
} {
  const raw = daemon_spawn_outcome(
    i.spawnOk,
    i.recoverableFailure,
    i.runStopping,
    i.runTerminal,
  ) as { run_status: number; launch_state: number };
  return {
    runStatus: DAEMON_RUN_STATUSES[raw.run_status] ?? "unchanged",
    launchState: DAEMON_LAUNCH_STATES[raw.launch_state] ?? "failed",
  };
}

export function instanceDeletionFence(i: {
  readonly isDeleted: boolean;
  readonly hasStopFailure: boolean;
}): {
  readonly allowReborn: boolean;
  readonly accessAllowed: boolean;
  readonly processMayStillRun: boolean;
} {
  const raw = instance_deletion_fence(i.isDeleted, i.hasStopFailure) as {
    allow_reborn: boolean;
    access_allowed: boolean;
    process_may_still_run: boolean;
  };
  return {
    allowReborn: raw.allow_reborn,
    accessAllowed: raw.access_allowed,
    processMayStillRun: raw.process_may_still_run,
  };
}

export const rebornReuseSessionKey = (i: {
  readonly isDeleted: boolean;
  readonly hasPriorSessionKey: boolean;
  readonly continuityCompatible: boolean;
}): boolean =>
  reborn_reuse_session_key(i.isDeleted, i.hasPriorSessionKey, i.continuityCompatible);

// --- 31. Message tombstone authorization & cross-Space read grant algebra (Z3-proved) ---

const TOMBSTONE_VERDICTS = [
  "allow_coedit_or_admin",
  "allow_author_escalated",
  "reject_streaming",
  "reject_not_editable",
] as const;

export function tombstoneMutationGate(i: {
  readonly isOriginalAuthor: boolean;
  readonly isStreaming: boolean;
  readonly isCollaborativelyEditable: boolean;
  readonly actorIsUser: boolean;
  readonly revisionsFlagEnabled: boolean;
}): {
  readonly verdict: (typeof TOMBSTONE_VERDICTS)[number];
  readonly recordBlockRevision: boolean;
} {
  const raw = tombstone_mutation_gate(
    i.isOriginalAuthor,
    i.isStreaming,
    i.isCollaborativelyEditable,
    i.actorIsUser,
    i.revisionsFlagEnabled,
  ) as { verdict: number; record_block_revision: boolean };
  return {
    verdict: TOMBSTONE_VERDICTS[raw.verdict] ?? "reject_not_editable",
    recordBlockRevision: raw.record_block_revision,
  };
}

const CROSS_SPACE_GRANT_STATUSES = ["pending", "approved", "denied", "revoked", "expired"] as const;
export type CrossSpaceGrantStatus = (typeof CROSS_SPACE_GRANT_STATUSES)[number];
const CROSS_SPACE_GRANT_STATUS_CODES: Record<CrossSpaceGrantStatus, number> = {
  pending: 0,
  approved: 1,
  denied: 2,
  revoked: 3,
  expired: 4,
};
const CROSS_SPACE_GRANT_ACTION_CODES = { approve: 0, deny: 1, revoke: 2 } as const;
const CROSS_SPACE_GRANT_DECISION_OUTCOMES = [
  "idempotent",
  "apply",
  "reject_not_active",
  "reject_not_pending",
  "reject_scope_widening",
] as const;

export const crossSpaceGrantEffectiveStatus = (
  storedStatus: CrossSpaceGrantStatus,
  isExpired: boolean,
): CrossSpaceGrantStatus =>
  CROSS_SPACE_GRANT_STATUSES[
    cross_space_grant_effective_status(CROSS_SPACE_GRANT_STATUS_CODES[storedStatus], isExpired)
  ] ?? storedStatus;

export function crossSpaceGrantDecide(i: {
  readonly currentStatus: CrossSpaceGrantStatus;
  readonly action: keyof typeof CROSS_SPACE_GRANT_ACTION_CODES;
  readonly requestedScope?: "channel" | "space";
  readonly currentScope: "channel" | "space";
}): {
  readonly outcome: (typeof CROSS_SPACE_GRANT_DECISION_OUTCOMES)[number];
  readonly nextStatus: CrossSpaceGrantStatus;
} {
  const scopeMatches = !i.requestedScope || i.requestedScope === i.currentScope;
  const widensChannelToSpace = i.requestedScope === "space" && i.currentScope === "channel";
  const raw = cross_space_grant_decide(
    CROSS_SPACE_GRANT_STATUS_CODES[i.currentStatus],
    CROSS_SPACE_GRANT_ACTION_CODES[i.action],
    scopeMatches,
    widensChannelToSpace,
  ) as { outcome: number; next_status: number };
  return {
    outcome: CROSS_SPACE_GRANT_DECISION_OUTCOMES[raw.outcome] ?? "reject_not_pending",
    nextStatus: CROSS_SPACE_GRANT_STATUSES[raw.next_status] ?? i.currentStatus,
  };
}
