import {
  AGENT_INBOX_INSTRUCTIONS, isActiveRunStatus, naturalInstanceId, parseNaturalRunId, SECRET_ACCESS_REQUEST_MESSAGE_KIND,
  SECRET_REQUEST_MESSAGE_KIND, sha256Hex, TERMINAL_RUN_STATUS_SQL,
} from "@xmatrix/protocol";
import { enqueueAgentInboxWakeInTransaction } from "./agent-inbox.js";
import { requireRunRegistrationAccess } from "./agent-registration-run.js";
import { requireChannelCapability } from "./channel-capability-policy.js";
import type { DatabaseTransaction } from "./contracts.js";
import { ControlError } from "./control-error.js";

export class SpaceSecretError extends ControlError {
  override name = "SpaceSecretError";
  constructor(code: string, status: number, message: string = code, retryable = false) {
    super(code, status, message, retryable);
  }
}

interface CardScope { userId: string; channelId: string; runId: string }
export interface SecretCardProof {
  messageId: string;
  matches: (encoded: string) => boolean;
}

export function cardInstanceId(runId: string, channelId: string) {
  const key = parseNaturalRunId(runId);
  return key && !("about" in key) && key.channelId === channelId ? naturalInstanceId(key) : null;
}

/** An old card may follow automatic wakes of its own Instance only. Lock
 * the Instance before reading its current Run, so a concurrent wake either
 * consumes the pending grant or already has the new Run to approve. */
export async function secretCardTarget(tx: DatabaseTransaction, spaceId: string,
  input: CardScope & { card?: SecretCardProof }, batch: boolean) {
  const { channelId, runId, card } = input;
  const [live] = await tx.query({ name: "space_secret_run_channel_v2", text: `SELECT 1 FROM data.runs
    WHERE run_id=$1 AND channel_id=$2 AND status IN ('starting','running') LIMIT 1 FOR SHARE`,
    values: [runId, channelId], maxRows: 1 });
  if (live) return { runId, pending: false };
  const instanceId = cardInstanceId(runId, channelId);
  const unavailable = () => new SpaceSecretError("run_not_found", 404, "That Agent Run cannot resume this card");
  if (!instanceId || !card) throw unavailable();
  await requireChannelCapability(tx, { spaceId, channelId, principal: { kind: "user", id: input.userId },
    capability: "message_content_read", error: () => unavailable() });
  const [message] = await tx.query({ name: "space_secret_resting_card_v1", text: `SELECT payload_bundle_base64
    FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id=$3 AND message_kind=$4 AND container_kind='channel'
      AND recalled_at IS NULL AND deleted_at IS NULL FOR SHARE`,
    values: [spaceId, channelId, card.messageId, batch ? SECRET_ACCESS_REQUEST_MESSAGE_KIND : SECRET_REQUEST_MESSAGE_KIND], maxRows: 1 });
  if (typeof message?.payload_bundle_base64 !== "string" || !card.matches(message.payload_bundle_base64)) throw unavailable();

  const [instance] = await tx.query({ name: "space_secret_card_instance_lock_v1", text: `SELECT run_id,status,rest_state
    FROM data.instances WHERE channel_id=$1 AND instance_id=$2 FOR UPDATE`, values: [channelId, instanceId], maxRows: 1 });
  if (!instance) throw unavailable();
  const currentId = String(instance.run_id);
  const [target] = await tx.query({ name: "space_secret_wake_chain_v1", text: `WITH RECURSIVE lineage(id) AS (
      SELECT $1::text UNION
      SELECT w.source_run_id FROM lineage l JOIN data.agent_reborn_intents w ON w.successor_run_id=l.id
        WHERE w.space_id=$2 AND w.channel_id=$3 AND w.source_instance_id=$4 AND w.kind='wake'
          AND w.state IN ('prepared','spawned') AND l.id<>$5
    ) SELECT r.status, r.owner_user_id, r.status IN (${TERMINAL_RUN_STATUS_SQL}) AS terminal
      FROM data.runs r JOIN data.runs original ON original.run_id=$5 AND original.channel_id=r.channel_id
        AND original.owner_user_id=r.owner_user_id
      WHERE r.run_id=$1 AND r.channel_id=$3 AND EXISTS (SELECT 1 FROM lineage WHERE id=$5)
        AND NOT (r.metadata_json ? 'executionCancellation') FOR SHARE OF r`,
    values: [currentId, spaceId, channelId, instanceId, runId], maxRows: 1 });
  if (!target || (instance.rest_state != null && !["sleeping", "interrupted"].includes(String(instance.rest_state)))) throw unavailable();
  const pending = target.terminal === true;
  if (pending ? instance.status !== "offline" || !instance.rest_state : !isActiveRunStatus(target.status)) {
    throw unavailable();
  }
  await requireChannelCapability(tx, { spaceId, channelId, principal: { kind: "user", id: String(target.owner_user_id) },
    capability: "secret_new_work", error: () => unavailable() });
  const admission = await requireRunRegistrationAccess(tx, { runId: currentId, channelId,
    phase: target.status === "starting" ? "admission" : "continuation", error: () => unavailable() });
  if (admission.key.spaceId !== spaceId) throw unavailable();
  return { runId: currentId, pending, instanceId, messageId: card.messageId };
}

/** Persist only a notification. No secret material, alias or authority
 * travels in the wake. The resumed Run must check its own access. */
export async function secretCardNotification(tx: DatabaseTransaction, spaceId: string, channelId: string,
  target: Awaited<ReturnType<typeof secretCardTarget>>, refs: string[]) {
  if (!target.instanceId || !target.messageId) return { replay: false };
  const sourceBlockId = target.messageId, targetInstanceId = target.instanceId;
  const digest = await sha256Hex(JSON.stringify([sourceBlockId, [...refs].sort()]));
  const inboxId = AGENT_INBOX_INSTRUCTIONS.idPrefix + "settings-ready:" + digest;
  const wake = {
    channelId, inboxId, targetInstanceId, sourceBlockId, wakeKind: "settings-ready",
    createdAt: new Date().toISOString(),
    body: `A Space admin approved the selection on secret request card ${sourceBlockId}. Check current access and continue the original task. Never put secret values in the document.`,
    payload: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, xmatrixQuiet: true,
      xmatrixRequesterInstanceId: targetInstanceId, xmatrixSettingsReady: { cardMessageId: sourceBlockId } },
  };
  const { inserted } = await enqueueAgentInboxWakeInTransaction(tx, { ...wake, spaceId, requestId: inboxId });
  return inserted ? { wake, replay: false } : { replay: true };
}
