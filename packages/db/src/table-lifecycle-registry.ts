/**
 * Single declarative PostgreSQL table lifecycle registry (SSOT).
 *
 * Centralizes table ownership semantics across:
 *   1. Space permanent purge (`SPACE_PURGE_STEPS`, `SPACE_PURGE_EXCLUDED_TABLES`)
 *   2. Channel permanent purge (`CHANNEL_PURGE_STEPS`, `CHANNEL_PURGE_EXCLUDED_TABLES`)
 *   3. Cross-Space Channel move (`CHANNEL_MOVE_FACT_STEPS`, `CHANNEL_MOVE_DETACH_CONVERSATION_TABLES`,
 *      `CHANNEL_MOVE_EXPLICIT_TABLES`, `CHANNEL_MOVE_EXCLUDED_TABLES`)
 *   4. Page permanent removal (`PAGE_REMOVE_TABLES`, `PAGE_REMOVE_EXCLUDED_TABLES`)
 *
 * Adding a new migration with a `space_id`, `channel_id`, `conversation_id`,
 * `container_id`, `doc_id`, or `page_id` column fails `table-lifecycle-registry.test.mjs`
 * until every applicable lifecycle policy is explicitly declared here.
 */

export interface PurgeStep {
  readonly table: string;
  readonly predicate: string;
}

export type ChannelMoveFactStep = readonly [
  name: string,
  table: string,
  kind: "update" | "delete",
];

const NORN_SPACE_AND_CHANNEL_TABLES = Object.freeze([
  "data.norn_shadow_observations",
  "data.norn_shadow_transitions",
  "data.norn_shadow_comparisons",
  "data.norn_event_deliveries",
  "data.norn_notices",
  "data.norn_requests",
  "data.norn_programs",
]);

const SPACE_CHANNELS = "(SELECT channel_id FROM data.channels WHERE space_id=$1)";

/**
 * Every row a deleted Space owns, removed in this order. Channel-keyed facts
 * go before the Channels that locate them; the Space row, its head and its
 * placement go last in the finalizing transaction.
 */
export const SPACE_PURGE_STEPS: readonly PurgeStep[] = Object.freeze([
  ...NORN_SPACE_AND_CHANNEL_TABLES.map((table) => ({ table, predicate: "space_id=$1" })),
  ...["data.run_agent_registrations", "data.registration_stop_intents"]
    .map((table) => ({ table, predicate: "space_id=$1" })),
  ...[
    "data.instances", "data.runs", "data.natural_key_counters", "data.natural_key_reservations",
    "data.machine_run_routes", "data.machine_run_snapshot_heads", "data.machine_run_terminal_reports",
    "data.trace_access_grants",
  ].map((table) => ({ table, predicate: `channel_id IN ${SPACE_CHANNELS}` })),
  { table: "control.scoped_control_command_replays", predicate: `(scope_kind='space' AND scope_id=$1) OR (scope_kind='channel' AND scope_id IN ${SPACE_CHANNELS})` },
  { table: "control.registration_quota_waiters", predicate: `channel_id IN ${SPACE_CHANNELS}` },
  { table: "data.cross_space_read_grants", predicate: "space_id=$1 OR source_space_id=$1" },
  { table: "data.channel_transfer_proposals", predicate: "space_id=$1 OR target_space_id=$1" },
  ...[
    "data.agent_launches", "data.agent_message_executions", "data.agent_reborn_intents",
    "data.agent_registration_commands",
    "data.app_gmail_routes", "data.app_stripe_account_grants", "data.app_connector_action_requests",
    "data.app_sentry_event_jobs", "data.app_dingtalk_inbound_jobs", "data.app_dingtalk_inbound_scopes",
    "data.app_dingtalk_inbound_attempts", "data.app_dingtalk_company_attempts", "data.app_dingtalk_company_grants",
    "data.app_feishu_link_attempts", "data.app_feishu_room_bindings",
    "data.app_telegram_link_attempts", "data.app_telegram_room_bindings", "data.app_connector_connections",
    "data.app_connector_credentials", "data.app_connector_oauth_installations", "data.app_github_installation_links",
    "data.app_wecom_install_attempts", "data.app_wecom_installations",
    "data.app_teams_link_attempts", "data.app_teams_room_bindings",
    "data.app_googlechat_link_attempts", "data.app_googlechat_room_bindings",
    "data.app_connector_executions", "data.app_source_relations", "data.blob_upload_intents",
    "data.channel_guests",
    "data.channel_metadata_revisions",
    "data.channel_access", "data.channel_content_counters", "data.channel_document_blocks", "data.channel_documents", "data.channel_message_sequences",
    "data.content_gc_candidates", "data.content_objects",
    "data.content_refs", "data.cross_space_read_notices", "data.delivery_cursors", "data.document_comments", "data.first_message_launch_choices", "data.message_asks",
    "data.message_annotations",
    "data.message_attachment_refs", "data.message_attachments", "data.message_attention",
    "data.message_attention_revisions", "data.message_moves", "data.message_mutations", "data.message_reactions",
    "data.message_sequence_reservations", "data.message_summon_dispatches", "data.messages",
    "data.agent_inbox", "data.block_evaluation_traces", "data.block_revisions", "data.container_blocks", "data.container_revisions", "data.container_block_events",
    "data.document_settled_ops",
    "data.page_access",
    "data.page_briefing_readers", "data.page_briefings", "data.page_co_writing", "data.page_comments", "data.page_cursor_trail", "data.page_guests", "data.page_links", "data.page_unlinks", "data.page_migrations",
    "data.page_overview_reads",
    "data.page_reads", "data.page_result_marks", "data.page_results",
    "data.page_revisions", "data.pages", "data.registration_access_changes",
    "data.registration_launch_intents", "data.agent_quota_retries",
    "data.space_agent_registration_access", "data.space_agent_registrations",
    "data.space_billing_checkout_intents", "data.space_harness_profiles",
    "data.space_billing_subscriptions", "data.space_billing_usage", "data.space_billing_webhook_events",
    "data.free_page_edit_sessions",
    "data.space_credit_state", "data.space_credit_usage",
    "data.space_credit_purchases",
    "data.space_ai_credit_state", "data.space_ai_credit_reservations",
    "data.space_ai_credit_pack_purchases",
    "data.space_dreams",
    "data.paid_call_receipts",
    "data.space_invites", "data.space_join_requests",
    "data.space_member_creation_policies", "data.space_members",
    "data.space_secrets", "data.run_secret_approvals", "data.space_admission_policies",
    "data.space_storage_usage", "data.admin_activity_days", "data.user_space_channel_view_preferences",
    "data.user_space_locale_preferences", "data.idempotency_keys", "data.outbox",
    "control.agent_registration_enrollments", "control.channel_space_directory",
    "control.channel_space_routes", "control.entity_space_routes",
    "control.registration_execution_allocations",
    "control.registration_preparation_cancellations", "control.user_space_membership_routes",
    "control.user_space_memberships", "control.space_shard_movements",
  ].map((table) => ({ table, predicate: "space_id=$1" })),
  // Delete public engagement rows via their share routes BEFORE removing the routes.
  ...["control.public_page_reactions", "control.public_page_poll_votes", "control.public_page_comments"]
    .map((table) => ({ table, predicate: "(kind, public_id) IN (SELECT kind, public_id FROM control.public_share_routes WHERE space_id=$1)" })),
  { table: "control.public_share_routes", predicate: "space_id=$1" },
  { table: "data.channels", predicate: "space_id=$1" },
]);

/**
 * Space- or Channel-keyed tables the Space purge deliberately does not empty.
 * @testonly
 */
export const SPACE_PURGE_EXCLUDED_TABLES: Readonly<Record<string, string>> = Object.freeze({
  "data.spaces": "removed by the finalizing transaction",
  "data.space_control_heads": "removed by the finalizing transaction",
  "control.space_placement": "removed by the finalizing transaction",
  "data.space_deletions": "the audit record of the deletion itself",
  "data.channel_deletions": "minimal Channel retirement records prevent identity reuse",
  "control.apple_account_tokens": "immutable purchase ownership must prevent rebinding after Space deletion",
  "control.apple_seat_groups": "immutable organization purchase ownership must prevent rebinding",
  "control.google_play_account_tokens": "immutable purchase ownership must prevent rebinding after Space deletion",
  "data.secret_grant_audit": "content-free credential-access audit survives Space deletion",
  "data.app_slack_workspace_claims": "the workspace's bot stays in its channels until Slack uninstalls it",
  "control.billing_grants": "the one-grant-per-person ledger must outlive the Space, or deleting one would earn another",
});

const CHANNEL_RUNS = "(SELECT run_id FROM data.runs WHERE channel_id=$2)";
const CHANNEL_INSTANCES = "(SELECT instance_id FROM data.instances WHERE channel_id=$2)";
const CHANNEL_CONTENT_SCOPE = "(root_set_id='channel:'||$2 OR starts_with(root_set_id,$3) OR (owner_kind='channel_media' AND owner_id=$2))";
export const CHANNEL_UPLOAD_SCOPE = "(scope_id='channel:'||$2 OR starts_with(scope_id,$3))";
// Match the narrow GIN expressions in the Channel replay lookup migration.
const CHANNEL_REPLAY_IDS = "result_json->>'channelId', result_json->'message'->>'channelId', result_json->'channel'->>'id', result_json->'task'->>'channelId'";
const CHANNEL_REPLAY = `ARRAY[${CHANNEL_REPLAY_IDS}] @> ARRAY[$2]`;

// Tables whose Channel-lookup indexes lead with (space_id, channel_id) and whose
// rows move with their Channel on Space transfer.
const SPACE_SCOPED_CHANNEL_TABLES = new Set([
  "data.agent_inbox", "data.block_evaluation_traces", "data.channel_access", "data.channel_content_counters",
  "data.channel_document_blocks", "data.channel_documents", "data.channel_guests", "data.channel_message_sequences",
  "data.delivery_cursors", "data.document_comments", "data.message_annotations", "data.message_moves", "data.message_mutations",
  "data.message_reactions", "data.message_sequence_reservations", "data.messages",
]);

/** Tables keyed by `conversation_id` that detach when a Channel is purged or moved across Spaces. */
export const CONVERSATION_LINKED_PAGE_TABLES: readonly string[] = Object.freeze([
  "data.page_links",
  "data.page_unlinks",
  "data.page_cursor_trail",
  "data.page_co_writing",
  "data.page_result_marks",
]);

/** Order preserves the identities needed to find indirectly owned records. */
export const CHANNEL_PURGE_STEPS: readonly PurgeStep[] = Object.freeze([
  ...NORN_SPACE_AND_CHANNEL_TABLES.map((table) => ({ table, predicate: "channel_id=$2" })),
  ...["data.run_agent_registrations", "data.run_secret_approvals",
    "control.registration_execution_allocations", "control.registration_preparation_cancellations"]
    .map((table) => ({ table, predicate: `run_id IN ${CHANNEL_RUNS}` })),
  { table: "control.entity_space_routes", predicate: `(entity_kind='instance' AND entity_id IN ${CHANNEL_INSTANCES})` },
  { table: "data.cross_space_read_grants", predicate: `channel_id=$2 OR source_channel_id=$2 OR run_id IN ${CHANNEL_RUNS}` },
  ...CONVERSATION_LINKED_PAGE_TABLES.map((table) => ({ table, predicate: "conversation_id=$2" })),
  { table: "control.scoped_control_command_replays", predicate: `ARRAY[CASE WHEN scope_kind='channel' THEN scope_id END, ${CHANNEL_REPLAY_IDS}] @> ARRAY[$2]` },
  { table: "control.registration_quota_waiters", predicate: "channel_id=$2" },
  ...["control.public_page_reactions", "control.public_page_poll_votes", "control.public_page_comments"]
    .map((table) => ({ table, predicate: "kind='channel' AND public_id IN (SELECT public_id FROM data.channels WHERE space_id=$1 AND channel_id=$2 AND public_id IS NOT NULL)" })),
  { table: "control.public_share_routes", predicate: "kind='channel' AND space_id=$1 AND target_id=$2" },
  { table: "data.block_revisions", predicate:
    "space_id=$1 AND block_id IN (SELECT message_id FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND COALESCE(container_kind,'channel')='channel' AND (home_container_id IS NULL OR home_container_id=$2))" },
  { table: "data.document_settled_ops", predicate:
    "space_id=$1 AND (doc_id=$2 OR doc_id IN (SELECT message_id FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND COALESCE(container_kind,'channel')='channel'))" },
  { table: "data.content_refs", predicate: `space_id=$1 AND ${CHANNEL_CONTENT_SCOPE}` },
  { table: "data.blob_upload_intents", predicate: `space_id=$1 AND ${CHANNEL_UPLOAD_SCOPE}` },
  ...["data.content_objects", "data.content_gc_candidates"]
    .map((table) => ({ table, predicate: "space_id=$1 AND starts_with(storage_key,$4)" })),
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
    "data.message_reactions", "data.message_sequence_reservations", "data.message_summon_dispatches", "data.messages", "data.agent_inbox", "data.block_evaluation_traces",
    "data.machine_run_routes", "data.machine_run_snapshot_heads", "data.machine_run_terminal_reports",
    "data.trace_access_grants", "data.natural_key_counters", "data.natural_key_reservations",
    "data.instances", "data.runs",
  ].map((table) => ({
    table,
    predicate: table === "data.messages"
      ? "space_id=$1 AND channel_id=$2 AND COALESCE(container_kind,'channel')='channel' AND (home_container_id IS NULL OR home_container_id=$2)"
      : SPACE_SCOPED_CHANNEL_TABLES.has(table) ? "space_id=$1 AND channel_id=$2" : "channel_id=$2",
  })),
  { table: "data.container_revisions", predicate: "space_id=$1 AND container_id=$2 AND container_kind='channel'" },
  { table: "data.container_block_events", predicate: "space_id=$1 AND container_id=$2" },
  { table: "data.container_blocks", predicate: "space_id=$1 AND (container_id=$2 OR home_container_id=$2)" },
  { table: "data.idempotency_keys", predicate: CHANNEL_REPLAY },
  { table: "data.outbox", predicate:
    `ARRAY[CASE WHEN aggregate_kind='channel' THEN aggregate_id END, ${CHANNEL_REPLAY_IDS.replaceAll("result_json", "payload_json")}] @> ARRAY[$2]` },
]);

/**
 * Channel-keyed tables the Channel purge deliberately retains.
 * @testonly
 */
export const CHANNEL_PURGE_EXCLUDED_TABLES: Readonly<Record<string, string>> = Object.freeze({
  "data.channels": "retained as mode='deleted' tombstone so Channel IDs are never reused",
  "data.channel_deletions": "purge state machine & completion ledger for the Channel itself",
  "control.channel_space_directory": "keeps Channel -> Space route pinned so stale requests hit the tombstone instead of re-creating",
  "control.channel_space_routes": "keeps Channel -> Space route pinned until its owning Space is purged",
});

/**
 * Standard `(space_id, channel_id)` table updates/deletes executed when a Channel
 * tree moves to a new Space (`moveChannelSpaceFacts` in `space-control.ts`).
 */
export const CHANNEL_MOVE_FACT_STEPS: readonly ChannelMoveFactStep[] = Object.freeze([
  ["channel_move_messages_v2", "messages", "update"],
  ["channel_move_agent_inbox_v1", "agent_inbox", "update"],
  ["channel_move_block_evaluation_traces_v1", "block_evaluation_traces", "update"],
  ["channel_move_message_reactions_v1", "message_reactions", "update"],
  ["channel_move_message_annotations_v1", "message_annotations", "update"],
  ["channel_move_message_mutations_v1", "message_mutations", "update"],
  ["channel_move_message_moves_v1", "message_moves", "update"],
  ["channel_move_message_attachments_v1", "message_attachments", "update"],
  ["channel_move_message_attachment_refs_v1", "message_attachment_refs", "update"],
  ["channel_move_delivery_cursors_v1", "delivery_cursors", "update"],
  ["channel_move_message_attention_v1", "message_attention", "update"],
  ["channel_move_message_attention_revisions_v1", "message_attention_revisions", "update"],
  ["channel_move_channel_content_counters_v1", "channel_content_counters", "update"],
  ["channel_move_channel_documents_v1", "channel_documents", "update"],
  ["channel_move_channel_document_blocks_v1", "channel_document_blocks", "update"],
  ["channel_move_document_comments_v1", "document_comments", "update"],
  ["channel_move_message_asks_v1", "message_asks", "delete"],
  ["channel_move_message_summon_dispatches_v1", "message_summon_dispatches", "delete"],
  ["channel_move_quota_retries_v1", "agent_quota_retries", "delete"],
  ["channel_move_agent_message_executions_v1", "agent_message_executions", "update"],
  // A program, its requests, and its shadow traces move together: FKs are checked at commit.
  ["channel_move_norn_programs_v1", "norn_programs", "update"],
  ["channel_move_norn_requests_v1", "norn_requests", "update"],
  ["channel_move_norn_notices_v1", "norn_notices", "update"],
  ["channel_move_norn_event_deliveries_v1", "norn_event_deliveries", "update"],
  // Ephemeral shadow-comparison telemetry uses non-deferrable (space_id, comparison_id) FKs,
  // so clear child rows then parent comparisons rather than leaving orphaned traces behind.
  ["channel_move_norn_shadow_observations_v1", "norn_shadow_observations", "delete"],
  ["channel_move_norn_shadow_transitions_v1", "norn_shadow_transitions", "delete"],
  ["channel_move_norn_shadow_comparisons_v1", "norn_shadow_comparisons", "delete"],
  ["channel_move_channel_message_sequences_v1", "channel_message_sequences", "update"],
  ["channel_move_message_sequence_reservations_v1", "message_sequence_reservations", "update"],
  ["channel_move_channel_guests_v1", "channel_guests", "update"],
  ["channel_move_first_message_launch_choices_v1", "first_message_launch_choices", "update"],
]);

/**
 * `(space_id, channel_id)` tables handled by specialized SQL during Channel move
 * (outside the uniform `CHANNEL_MOVE_FACT_STEPS` loop) or deliberately retained in
 * the source Space.
 * @testonly
 */
export const CHANNEL_MOVE_CLASSIFIED_TABLES: Readonly<Record<string, string>> = Object.freeze({
  "data.channels": "updated per-row with bumped entity_version and storage key",
  "data.channel_access": "updated per-row with updated_at in transfer loop",
  "control.channel_space_directory": "updated per-row in transfer loop",
  "control.channel_space_routes": "updated by channelDirectory route upsert on transfer",
  "data.channel_metadata_revisions": "updated explicitly in moveChannelSpaceFacts",
  "data.agent_reborn_intents": "in-flight intents failed in releaseChannelTreeForMove then moved in moveChannelSpaceFacts",
  "data.app_source_relations": "deleted in releaseChannelTreeForMove so source-Space app bindings do not cross Spaces",
  "data.app_connector_action_requests": "deleted in releaseChannelTreeForMove",
  "data.channel_transfer_proposals": "marked completed on source Space",
  "data.channel_deletions": "deleted Channels cannot be moved",
  "data.agent_launches": "historical source-Space registration launch ledger; active launches are stopped/blocked before transfer",
  "data.registration_launch_intents": "source-Space registration-scoped launch intents; inactive before transfer",
  "data.registration_stop_intents": "source-Space registration-scoped stop intents",
  "data.app_connector_executions": "source-Space connector execution audit tied to source Space connections",
  "data.cross_space_read_grants": "source-Space cross-Space read grant ledger",
  "data.cross_space_read_notices": "source-Space cross-Space read notice ledger",
});

/** Direct `(space_id, page_id)` tables deleted synchronously when a Page is removed. */
export const PAGE_REMOVE_DIRECT_TABLES: readonly string[] = Object.freeze([
  "data.page_links",
  "data.page_unlinks",
  "data.page_cursor_trail",
  "data.page_comments",
  "data.page_access",
  "data.page_guests",
  "data.page_reads",
  "data.page_co_writing",
  "data.page_result_marks",
  "data.page_results",
  "data.page_revisions",
  "data.free_page_edit_sessions",
]);

/**
 * `page_id`-keyed tables handled specially or intentionally preserved on Page removal.
 * @testonly
 */
export const PAGE_REMOVE_EXCLUDED_TABLES: Readonly<Record<string, string>> = Object.freeze({
  "data.pages": "deleted directly by page_remove_v1 after dependents and blocks are removed",
  "data.norn_programs": "running page programs are marked stop_reason='Removed with its page' so their next pass cancels open waits cleanly",
  "data.space_admission_policies": "adopted admission policy snapshot (source_text/source_sha256) stands until a Space admin changes or clears it",
});
