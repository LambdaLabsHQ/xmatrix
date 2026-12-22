import {
  effectiveExecutionRevision,
  normalizeRegistrationSpaceState,
  registrationKeyValuesArray,
} from "#mbt/db_core";
import {
  parseRegistrationOwnerGrant,
  parseRegistrationSpacePolicy,
  type AgentRegistrationKey,
  type RegistrationOwnerGrant,
  type RegistrationSpacePolicy,
  type SpaceAgentRegistrationKey,
} from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import { RegistrationAccessError } from "./agent-registration-errors.js";

/** A registration row's key, as `$1..$4` of a statement and as its values. */
export const REGISTRATION_KEY_SQL = "space_id=$1 AND owner_user_id=$2 AND machine_id=$3 AND harness=$4";
export const registrationKeyValues = (key: SpaceAgentRegistrationKey): string[] =>
  registrationKeyValuesArray(key.spaceId, key.ownerUserId, key.machineId, key.harness);

/** `policy_state` stores a Space's disable as 'paused', the value its CHECK
 * accepted when Hubs still paused. The contract migration renames it to
 * 'disabled'; both read as disabled until that migration's release serves. */
export const SPACE_DISABLED_SQL = "'paused'";
export function spaceState(stored: unknown): "enabled" | "disabled" {
  const normalized = normalizeRegistrationSpaceState(typeof stored === "string" ? stored : undefined);
  if (normalized === "enabled" || normalized === "disabled") return normalized;
  throw new RegistrationAccessError("invalid_space_state", 500);
}

/** The owner grant of a `space_agent_registration_access` row. A row written
 * before execution revisions existed executes at its grant revision. */
export function registrationOwnerGrant(row: QueryResultRow): RegistrationOwnerGrant {
  const revision = Number(row.grant_revision);
  const hasExec = row.grant_execution_revision !== null && row.grant_execution_revision !== undefined;
  return parseRegistrationOwnerGrant({
    state: row.grant_state,
    revision,
    executionRevision: effectiveExecutionRevision(revision, hasExec, hasExec ? Number(row.grant_execution_revision) : 0),
    limits: row.grant_limits,
  });
}

/** The owner grant and Space policy of a `space_agent_registration_access` row. */
export function registrationAccess(row: QueryResultRow): { grant: RegistrationOwnerGrant; policy: RegistrationSpacePolicy } {
  const policyRevision = Number(row.policy_revision);
  const hasPolicyExec = row.policy_execution_revision !== null && row.policy_execution_revision !== undefined;
  return {
    grant: registrationOwnerGrant(row),
    policy: parseRegistrationSpacePolicy({
      state: spaceState(row.policy_state),
      revision: policyRevision,
      executionRevision: effectiveExecutionRevision(
        policyRevision,
        hasPolicyExec,
        hasPolicyExec ? Number(row.policy_execution_revision) : 0,
      ),
      limits: row.policy_limits,
    }),
  };
}

/** Physical registration identity selected from authoritative registration rows. */
export function registrationKeyFromRow(row: QueryResultRow): AgentRegistrationKey {
  return { ownerUserId: String(row.owner_user_id), machineId: String(row.machine_id), harness: String(row.harness) };
}
