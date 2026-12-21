import { spaceBilling } from "@xmatrix/billing";
import type { QueryResultRow } from "pg";
import type { DatabaseTransaction } from "./contracts.js";
import { recountBlobStorage } from "./storage-usage.js";
import { SpaceControlError } from "./space-control.js";
import { ACTIVE_RUN_STATUS_SQL, parseRestrictedChannelContentScope, sha256Hex } from "@xmatrix/protocol";

const RUNS = "(SELECT run_id FROM data.runs WHERE channel_id=$2)";
const INSTANCES = "(SELECT instance_id FROM data.instances WHERE channel_id=$2)";
const CONTENT_SCOPE = "(root_set_id='channel:'||$2 OR starts_with(root_set_id,$3) OR (owner_kind='channel_media' AND owner_id=$2))";
const UPLOAD_SCOPE = "(scope_id='channel:'||$2 OR starts_with(scope_id,$3))";
// Match the narrow GIN expressions in the Channel replay lookup migration.
// An OR across unindexed JSON paths scanned every receipt for every batch,
// repeatedly exhausting the deadline and rolling back all prior progress.
const REPLAY_CHANNEL_IDS = "result_json->>'channelId', result_json->'message'->>'channelId', result_json->'channel'->>'id', result_json->'task'->>'channelId'";
const REPLAY_CHANNEL = `ARRAY[${REPLAY_CHANNEL_IDS}] @> ARRAY[$2]`;

// Tables whose Channel-lookup indexes lead with (space_id, channel_id) and whose
// rows move with their Channel on Space transfer. Omitting space_id=$1 forced a
// full table scan during erasure.
const SPACE_SCOPED_CHANNEL_TABLES = new Set([
  "data.agent_inbox", "data.block_evaluation_traces", "data.channel_access", "data.channel_content_counters",
  "data.channel_document_blocks", "data.channel_documents", "data.channel_guests", "data.channel_message_sequences",
  "data.delivery_cursors", "data.document_comments", "data.message_annotations", "data.message_moves", "data.message_mutations",
  "data.message_reactions", "data.message_sequence_reservations", "data.messages",
]);

/** Order preserves the identities needed to find indirectly owned records. */
export const CHANNEL_PURGE_STEPS: readonly { table: string; predicate: string }[] = [
  ...["data.norn_shadow_observations","data.norn_shadow_transitions","data.norn_shadow_comparisons",
    "data.norn_event_deliveries","data.norn_notices","data.norn_requests","data.norn_programs"].map(table => ({ table,predicate: "channel_id=$2" })),
  ...["data.run_agent_registrations", "data.run_secret_approvals",
    "control.registration_execution_allocations", "control.registration_preparation_cancellations"]
    .map(table => ({ table, predicate: `run_id IN ${RUNS}` })),
  { table: "control.entity_space_routes", predicate:
    `(entity_kind='instance' AND entity_id IN ${INSTANCES})` },
  { table: "data.cross_space_read_grants", predicate:
    `channel_id=$2 OR source_channel_id=$2 OR run_id IN ${RUNS}` },
  // A result someone answered in this Channel is no longer handled there: its mark goes, and it waits on them again.
  ...["data.page_links", "data.page_unlinks", "data.page_cursor_trail", "data.page_co_writing", "data.page_result_marks"]
    .map(table => ({ table, predicate: "conversation_id=$2" })),
  { table: "control.scoped_control_command_replays", predicate:
    `ARRAY[CASE WHEN scope_kind='channel' THEN scope_id END, ${REPLAY_CHANNEL_IDS}] @> ARRAY[$2]` },
  // A refused summon's wait on quota names only the Channel to wake.
  { table: "control.registration_quota_waiters", predicate: "channel_id=$2" },
  ...["control.public_page_reactions", "control.public_page_poll_votes", "control.public_page_comments"]
    .map(table => ({ table, predicate: "kind='channel' AND public_id IN (SELECT public_id FROM data.channels WHERE space_id=$1 AND channel_id=$2 AND public_id IS NOT NULL)" })),
  { table: "control.public_share_routes", predicate: "kind='channel' AND space_id=$1 AND target_id=$2" },
  { table: "data.block_revisions", predicate:
    "space_id=$1 AND block_id IN (SELECT message_id FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND COALESCE(container_kind,'channel')='channel' AND (home_container_id IS NULL OR home_container_id=$2))" },
  { table: "data.document_settled_ops", predicate:
    "space_id=$1 AND (doc_id=$2 OR doc_id IN (SELECT message_id FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND COALESCE(container_kind,'channel')='channel'))" },
  { table: "data.content_refs", predicate: `space_id=$1 AND ${CONTENT_SCOPE}` },
  { table: "data.blob_upload_intents", predicate: `space_id=$1 AND ${UPLOAD_SCOPE}` },
  ...["data.content_objects", "data.content_gc_candidates"]
    .map(table => ({ table, predicate: "space_id=$1 AND starts_with(storage_key,$4)" })),
  ...[
    "data.agent_launches", "data.agent_message_executions", "data.agent_reborn_intents",
    "data.app_connector_action_requests",
    "data.app_connector_executions", "data.app_source_relations",
    "data.registration_launch_intents", "data.registration_stop_intents", "data.agent_quota_retries",
    "data.channel_access", "data.channel_content_counters", "data.channel_document_blocks", "data.channel_documents",
    "data.channel_guests", "data.channel_message_sequences",
    "data.channel_metadata_revisions", "data.channel_transfer_proposals",
    "data.cross_space_read_notices", "data.delivery_cursors", "data.document_comments",
    "data.first_message_launch_choices", "data.message_asks",
    "data.message_annotations", "data.message_attachment_refs", "data.message_attachments",
    "data.message_attention", "data.message_attention_revisions", "data.message_moves", "data.message_mutations",
    "data.message_reactions", "data.message_sequence_reservations", "data.messages", "data.agent_inbox", "data.block_evaluation_traces",
    "data.machine_run_routes", "data.machine_run_snapshot_heads", "data.machine_run_terminal_reports",
    "data.trace_access_grants", "data.natural_key_counters", "data.natural_key_reservations",
    "data.instances", "data.runs",
  ].map(table => ({
    table,
    predicate: table === "data.messages"
      ? "space_id=$1 AND channel_id=$2 AND COALESCE(container_kind,'channel')='channel' AND (home_container_id IS NULL OR home_container_id=$2)"
      : SPACE_SCOPED_CHANNEL_TABLES.has(table) ? "space_id=$1 AND channel_id=$2" : "channel_id=$2",
  })),
  { table: "data.container_revisions", predicate: "space_id=$1 AND container_id=$2 AND container_kind='channel'" },
  { table: "data.container_block_events", predicate: "space_id=$1 AND container_id=$2" },
  { table: "data.container_blocks", predicate: "space_id=$1 AND (container_id=$2 OR home_container_id=$2)" },
  // Message receipts and outbox rows may contain replay copies of erased bytes.
  { table: "data.idempotency_keys", predicate:
    REPLAY_CHANNEL },
  { table: "data.outbox", predicate:
    `ARRAY[CASE WHEN aggregate_kind='channel' THEN aggregate_id END, ${REPLAY_CHANNEL_IDS.replaceAll("result_json", "payload_json")}] @> ARRAY[$2]` },
];

export interface ChannelDeletionRow extends QueryResultRow {
  space_id: string; channel_id: string; state: "purging" | "completed";
  step: number; object_cursor: string; objects_done: boolean;
  row_plan_digest: string | null;
}

export async function retireChannel(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; actorUserId: string; name: string; at: string;
}): Promise<{ state: "purging" | "completed"; entityVersion?: number }> {
  const prior = await tx.query<ChannelDeletionRow>({ name: "channel_deletion_existing_v1",
    text: "SELECT state FROM data.channel_deletions WHERE space_id=$1 AND channel_id=$2",
    values: [input.spaceId, input.channelId], maxRows: 1 });
  if (prior[0]) {
    const [existing] = await tx.query<{ version: string | number }>({
      name: "channel_deletion_existing_version_v1",
      text: "SELECT version FROM data.channels WHERE space_id=$1 AND channel_id=$2",
      values: [input.spaceId, input.channelId], maxRows: 1,
    });
    return { state: prior[0].state, ...(existing ? { entityVersion: Number(existing.version) } : {}) };
  }
  const [channel] = await tx.query<{ name: string; mode: string; version: string | number }>({
    name: "channel_deletion_lock_v2", text: `SELECT name,mode,version FROM data.channels
      WHERE space_id=$1 AND channel_id=$2 FOR UPDATE`, values: [input.spaceId, input.channelId], maxRows: 1 });
  if (!channel || channel.mode === "deleted") throw new SpaceControlError("channel_not_found", 404, "Channel not found");
  if (channel.name !== input.name)
    throw new SpaceControlError("channel_deletion_changed", 409, "The Channel changed. Reload it and confirm its current name.");
  const busy = await tx.query({ name: "channel_deletion_busy_v1", text: `SELECT 1 WHERE $1::text IS NOT NULL AND (EXISTS (
      SELECT 1 FROM data.runs WHERE channel_id=$2 AND status IN (${ACTIVE_RUN_STATUS_SQL}))
      OR EXISTS (SELECT 1 FROM control.registration_execution_allocations WHERE run_id IN ${RUNS} AND state<>'released')
      OR EXISTS (SELECT 1 FROM data.agent_launches WHERE channel_id=$2 AND state IN ('prepared','queued','admitted','spawned')))`,
    values: [input.spaceId, input.channelId], maxRows: 1 });
  if (busy.length) throw new SpaceControlError("channel_deletion_active_work", 409,
    "Stop the Agents in this Channel and wait for them to finish before deleting it.");
  const nextVersion = Number(channel.version) + 1;
  await tx.query({ name: "channel_deletion_retire_v2", text: `UPDATE data.channels SET mode='deleted',
      published_at=NULL,public_history_enabled=FALSE,
      version=$4,metadata_json=NULL,updated_at=$3 WHERE space_id=$1 AND channel_id=$2`,
    values: [input.spaceId, input.channelId, input.at, nextVersion], maxRows: 0 });
  await tx.query({ name: "channel_deletion_record_v1", text: `INSERT INTO data.channel_deletions
      (space_id,channel_id,requested_by,requested_at,updated_at,state) VALUES ($1,$2,$3,$4,$4,'purging')`,
    values: [input.spaceId, input.channelId, input.actorUserId, input.at], maxRows: 0 });
  return { state: "purging", entityVersion: nextVersion };
}

/** A restart or concurrent worker repeats only an exact bounded batch. */
export async function purgeChannelRows(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; at: string;
}): Promise<boolean> {
  const [job] = await tx.query<ChannelDeletionRow>({ name: "channel_purge_lock_v1",
    text: "SELECT * FROM data.channel_deletions WHERE space_id=$1 AND channel_id=$2 FOR UPDATE",
    values: [input.spaceId, input.channelId], maxRows: 1 });
  if (!job || job.state === "completed") return true;
  if (!job.objects_done) return false;
  await assertRetiredChannel(tx, input.spaceId, input.channelId);
  const pins = await tx.query({ name: "channel_purge_pins_v1", text: `UPDATE data.user_space_channel_view_preferences
    SET pinned_channel_ids_json=pinned_channel_ids_json-$2,version=version+1,updated_at=$3
    WHERE ctid IN (SELECT ctid FROM data.user_space_channel_view_preferences
      WHERE space_id=$1 AND pinned_channel_ids_json ? $2 LIMIT 500) RETURNING 1`,
    values: [input.spaceId, input.channelId, input.at], maxRows: 500 });
  // A row cap alone does not bound the many empty-table round trips. Resume
  // only the exact plan that saved this cursor; a changed plan starts over so
  // newly inserted dependencies before an old cursor cannot be skipped.
  const planDigest = await sha256Hex(JSON.stringify(CHANNEL_PURGE_STEPS));
  let step = job.row_plan_digest === planDigest ? job.step : 0, removed = pins.length;
  if (!Number.isInteger(step) || step < 0 || step > CHANNEL_PURGE_STEPS.length) throw new Error("Channel purge cursor is invalid");
  const deadline = performance.now() + 2_000;
  let queries = 0;
  while (step < CHANNEL_PURGE_STEPS.length && removed < 2_000 && queries < 8 && performance.now() < deadline) {
    const { table, predicate } = CHANNEL_PURGE_STEPS[step]!;
    const limit = Math.min(500, 2_000 - removed);
    const statementVersion = table === "data.messages" ? "v3" : "v2";
    const rows = await tx.query({ name: `channel_purge_${table.replace(".", "_")}_${statementVersion}`, text:
      `DELETE FROM ${table} WHERE ctid IN (SELECT ctid FROM ${table}
        WHERE (${predicate}) AND $1::text IS NOT NULL AND $2::text IS NOT NULL
          AND $3::text IS NOT NULL AND $4::text IS NOT NULL LIMIT $5) RETURNING 1`,
      values: [input.spaceId, input.channelId, restrictedPrefix(input.channelId), objectPrefix(input.channelId), limit], maxRows: limit });
    removed += rows.length;
    queries++;
    if (rows.length < limit) step++;
  }
  const complete = step === CHANNEL_PURGE_STEPS.length && pins.length < 500;
  if (complete) {
    await tx.query({ name: "channel_purge_page_comment_links_v1",
      text: `UPDATE data.page_comments SET promoted_conversation_id=NULL, updated_at=GREATEST(updated_at, $3::timestamptz)
        WHERE space_id=$1 AND promoted_conversation_id=$2`,
      values: [input.spaceId, input.channelId, input.at], maxRows: 0 });
    await tx.query({ name: "channel_purge_channel_v1",
      text: "DELETE FROM data.channels WHERE space_id=$1 AND channel_id=$2 AND mode='deleted'",
      values: [input.spaceId, input.channelId], maxRows: 0 });
    // The purge dropped the Channel's content refs in bulk, unmetered.
    await recountBlobStorage(tx, spaceBilling, { spaceId: input.spaceId, now: input.at });
  }
  await tx.query({ name: "channel_purge_progress_v1", text: `UPDATE data.channel_deletions SET
      step=$3,purged_rows=purged_rows+$4,updated_at=$5,state=$6,row_plan_digest=$7,
      completed_at=CASE WHEN $6='completed' THEN $5::timestamptz ELSE NULL END
      WHERE space_id=$1 AND channel_id=$2`,
    values: [input.spaceId, input.channelId, step, removed, input.at, complete ? "completed" : "purging", planDigest], maxRows: 0 });
  return complete;
}

export async function channelPurgeObjects(tx: DatabaseTransaction, spaceId: string, channelId: string) {
  const [job] = await tx.query<ChannelDeletionRow>({ name: "channel_purge_object_job_v1",
    text: "SELECT * FROM data.channel_deletions WHERE space_id=$1 AND channel_id=$2",
    values: [spaceId, channelId], maxRows: 1 });
  if (!job || job.state === "completed" || job.objects_done) return null;
  await assertRetiredChannel(tx, spaceId, channelId);
  const rows = await tx.query<{ key: string }>({ name: "channel_purge_object_keys_v1", text: `SELECT key FROM (
      SELECT storage_key AS key FROM data.content_objects WHERE space_id=$1 AND starts_with(storage_key,$4)
      UNION SELECT object_key FROM data.message_attachments WHERE space_id=$1 AND channel_id=$2
      UNION SELECT object_key FROM data.blob_upload_intents WHERE space_id=$1 AND ${UPLOAD_SCOPE.replaceAll("$3", "$5")}
      UNION SELECT storage_key FROM data.content_gc_candidates WHERE space_id=$1 AND starts_with(storage_key,$4)
    ) keys WHERE key LIKE 'restricted/%' AND key>$3 ORDER BY key LIMIT 100`,
    values: [spaceId, channelId, job.object_cursor, objectPrefix(channelId), restrictedPrefix(channelId)], maxRows: 100 });
  const keys = rows.flatMap(({ key }) => {
    const match = /^restricted\/([^/]+)\/objects\/[a-f0-9]{64}$/u.exec(key);
    if (!match) return [];
    try { return parseRestrictedChannelContentScope(decodeURIComponent(match[1]!))?.channelId === channelId ? [key] : []; }
    catch { return []; }
  });
  return { keys, previousCursor: job.object_cursor, cursor: rows.at(-1)?.key ?? job.object_cursor,
    done: rows.length < 100 };
}

function restrictedPrefix(channelId: string): string { return `channel-user:${encodeURIComponent(channelId)}:`; }
function objectPrefix(channelId: string): string { return `restricted/${encodeURIComponent(restrictedPrefix(channelId))}`; }

async function assertRetiredChannel(tx: DatabaseTransaction, spaceId: string, channelId: string): Promise<void> {
  const live = await tx.query({ name: "channel_purge_retirement_v1",
    text: "SELECT 1 FROM data.channels WHERE channel_id=$1 AND (space_id<>$2 OR mode<>'deleted') LIMIT 1",
    values: [channelId, spaceId], maxRows: 1 });
  if (live.length) throw new Error("Channel purge requires its exact retired identity");
}

export async function channelPurgeLiveBlockIds(
  tx: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  limit = 500,
): Promise<string[]> {
  const capped = Math.max(1, Math.min(500, Math.trunc(limit)));
  const rows = await tx.query<{ block_id: string }>({
    name: "channel_purge_live_block_ids_v1",
    text: `SELECT block_id FROM data.channel_document_blocks
      WHERE space_id=$1 AND channel_id=$2 AND crdt_state IS NOT NULL
      ORDER BY block_id LIMIT $3`,
    values: [spaceId, channelId, capped],
    maxRows: capped,
  });
  return rows.map((row) => String(row.block_id));
}

export async function recordChannelPurgeObjects(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; previousCursor: string; cursor: string; done: boolean; at: string;
}): Promise<void> {
  await tx.query({ name: "channel_purge_objects_progress_v1", text: `UPDATE data.channel_deletions
    SET object_cursor=$4,objects_done=$5,updated_at=$6 WHERE space_id=$1 AND channel_id=$2
      AND object_cursor=$3 AND NOT objects_done AND state='purging'`,
    values: [input.spaceId, input.channelId, input.previousCursor, input.cursor, input.done, input.at], maxRows: 0 });
}
