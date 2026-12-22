import {
  requireChannelCapability,
  type ChannelCapability,
  type ChannelCapabilityGrant,
} from "./channel-capability-policy.js";
import { ControlError, defineControlError } from "./control-error.js";
import type { DatabaseTransaction } from "./contracts.js";
import { writeOutbox } from "./outbox.js";
import { advanceSpaceControlHead } from "./space-control-head.js";

/** The launch a message's own summon started (`registration-launch:<message>:<selection>`),
 * as a LIKE pattern: not "Start" on it again, a handoff's successor or a fallback. Only
 * that launch's refused start is answered by sending its summon again. */
export const SUMMON_LAUNCH_COMMAND = "registration-launch:%";

export const RuntimeControlError = defineControlError("RuntimeControlError", ControlError);
export type RuntimeControlError = InstanceType<typeof RuntimeControlError>;

const runtimeCapabilityError = (failure: {
  code: "channel_not_found"; status: 404; message: string;
}) => new RuntimeControlError(failure.code, failure.status, failure.message);

export function runtimeChannelCapability(tx: DatabaseTransaction, channelId: string, userId: string,
  capability: Extract<ChannelCapability,
    "runtime_history_read" | "runtime_new_work" | "runtime_continue" | "runtime_terminalize" | "runtime_check">,
): Promise<ChannelCapabilityGrant> {
  return requireChannelCapability(tx, { channelId, principal: { kind: "user", id: userId },
    capability, error: runtimeCapabilityError });
}

/** Shared join from a Run ID to its binding and Space Agent registration. */
export function runRegistrationJoinSql(runIdExpr: string, opts: {
  bindingAlias?: string; regAlias?: string; spaceExpr?: string;
  bindingJoin?: "JOIN" | "LEFT JOIN"; regJoin?: "JOIN" | "LEFT JOIN";
} = {}): string {
  const b = opts.bindingAlias ?? "binding";
  const reg = opts.regAlias ?? "registration";
  const bJoin = opts.bindingJoin ?? "LEFT JOIN";
  const rJoin = opts.regJoin ?? "LEFT JOIN";
  const spaceCond = opts.spaceExpr ? ` AND ${b}.space_id=${opts.spaceExpr}` : "";
  return `${bJoin} data.run_agent_registrations ${b} ON ${b}.run_id=${runIdExpr}${spaceCond}
    ${rJoin} data.space_agent_registrations ${reg} ON ${reg}.space_id=${b}.space_id
      AND ${reg}.owner_user_id=${b}.owner_user_id AND ${reg}.machine_id=${b}.machine_id
      AND ${reg}.harness=${b}.harness`;
}

/** Projects a bounded subset of keys out of a JSONB column, stripping nulls. */
export function slimJsonbSql(alias: string, column: string, keys: readonly string[]): string {
  return `jsonb_strip_nulls(jsonb_build_object(${keys.map((k) => `'${k}',${alias}.${column}->'${k}'`).join(",")}))`;
}

export async function commitRuntime(tx: DatabaseTransaction, spaceId: string,
  value: Record<string, unknown>, at: string,
  names = { head: "runtime_control_head_advance_v1", outbox: "runtime_outbox_v1" }) {
  const commitSequence = await advanceSpaceControlHead(tx, { name: names.head, spaceId, at });
  if (!commitSequence || !Number.isSafeInteger(commitSequence) || commitSequence < 1) throw new RuntimeControlError(
    "space_control_head_missing", 500, "Space control head is unavailable");
  await writeOutbox(tx, {
    name: names.outbox,
    outboxId: `space-control:${spaceId}:${commitSequence}`,
    spaceId, topic: "space-control", aggregateKind: "runtime",
    aggregateId: String(value.entityId), aggregateSequence: commitSequence, payload: value, at,
  });
}

export async function expireInstanceTraceAccess(tx: DatabaseTransaction, instanceId: unknown, at: string) {
  if (!instanceId) return;
  await tx.query({ name: "runtime_trace_expire_instance_v1", text: `UPDATE data.trace_access_grants SET
    status='expired',version=version+1,decided_at=COALESCE(decided_at,$2),
    expires_at=CASE WHEN expires_at IS NULL OR expires_at>$2 THEN $2 ELSE expires_at END
    WHERE instance_id=$1 AND duration='once' AND status IN ('pending','approved')`,
  values: [instanceId, at], maxRows: 0 });
}
