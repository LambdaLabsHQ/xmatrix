import { openChannelHumanMemberIdsBySpace } from "./channel-catalog.js";
import { appendMetadataRevision, metadataRevision, type AboutTaskAuthor } from "./channel-metadata-revisions.js";
import { DetailedControlError } from "./control-error.js";
import { retireChannel } from "./channel-deletion.js";
import type { DatabaseRequestContext } from "./context.js";
import { readsOnly } from "./space-roles.js";
import { lockTransfer, requireTransferAdmin, transferSnapshot, transferView, validateTransfer, type TransferRole, type TransferRow } from "./channel-transfer.js";
import type { QueryResultRow } from "pg";
import {
  SPACE_CONNECTOR, SPACE_FLOW_SOURCE, channelVisibilityScope, ACTIVE_RUN_STATUS_SQL,
  canonicalPublicShareSegment, derivePublicSlugFromTitle, isActiveRunStatus,
  portableNameKey, TERMINAL_RUN_STATUS_SQL, sha256Hex,
} from "@xmatrix/protocol";
import {
  applyChannelMetadataPatchJson, buildArchiveStopTargetsJson, collectSortedUniqueIds,
  computeChannelNameStorageKey, decideAcceptSpaceInvite, decideChannelAccessMutation,
  decideChannelConfigurePreflight, decideCreateChannelChecks, decideCrossSpaceTransferGate,
  decideJoinOpenSpace, decideMemberCreationPolicy, decideMembershipRoutePayload,
  decideSpaceMemberMutation, decideSpaceMutationPolicy, decideSpaceRestorePolicy,
  decideTransferProposalReplay, extractDeletedChannelVersionsJson, isFullSha256Hex,
  mergeSpaceDeletionsJson, normalizeSpaceFlowLimit, partitionChannelPublicRoutesJson,
  projectJoinRequestsPageJson, projectSpaceFlowsJson, serializeChannelJson,
  serializeSpaceJson, validateMetadataHistoryBounds, validateSpaceExpectedVersion,
  validateSpaceInviteLimits, validateSpacePageLimit, verifyMoveTreeSnapshot,
} from "#mbt/control_models";
import { spaceBilling, type BillingRejection, type SpaceBillingPolicy } from "@xmatrix/billing";
import {
  assertAccountSpaceActionAdmitted, assertAccountSpaceClosureAuthorization,
  type AccountSpaceClosureAuthorization, type AccountSpaceClosureMode,
} from "./account-space-closure-authorization.js";
import { commandDigest as digest } from "./command-digest.js";
import { commandFields } from "./command-fields.js";
import { readSpaceCommandReplay, storeSpaceCommandReplay } from "./command-replay.js";
import { checkedStoredIso } from "./stored-values.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { linkDatabaseFailures } from "./database-failure-evidence.js";
import { singleReadStatements, withSingleReadStatements } from "./single-read-statements.js";
import { retryBeforeCommit, retryTransactionBeforeCommit, writeWithCommitCheck } from "./transaction-recovery.js";
import { DatabaseContractError } from "./errors.js";
import { loadVisibleLiveAgentPresence, readChannelInstances, withChannelInstanceRecords } from "./channel-agent-presence.js";
import { execQuery, insertSpaceMember, queryOne, queryRows, spaceMemberRole } from "./space-members.js";
import { writeOutbox } from "./outbox.js";
import { advanceSpaceControlHead } from "./space-control-head.js";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";
import { accountRevokedSql } from "./account-revoked.js";
import { NORN_AUTHORITY_LEFT_SPACE, NORN_REMOVED_FROM_PAGE } from "./norn-program-constants.js";
import { PostgresEntitySpaceDirectory, type EntitySpaceRouteKind } from "./entity-directory.js";
import { PostgresUserSpaceMembershipDirectory } from "./membership-directory.js";
import {
  PostgresChannelSpaceDirectory, PostgresSpacePlacementDirectory,
  type ChannelSpaceRoute, type ChannelSpaceDirectoryMutation, type SpacePlacement,
} from "./placement.js";
import {
  finalizeSpacePurge, isSpaceDeletionPending, listScheduledSpaceDeletions, lockSpaceDeletion,
  nextSpacePurgeStep, readSpaceDeletion, recordSpacePurgeObjects, restoreSpaceDeletion,
  scheduleSpaceDeletion, serializeSpaceDeletion, type SpacePurgeStep,
} from "./space-deletion.js";
import { channelPresentation, channelIdentity, type ChannelPresentationRow } from "./channel-metadata.js";
import { generatePublicShareId, hydrateMissingChannelPublicIds, PostgresPublicShareRouteDirectory } from "./public-share-routes.js";
import { CHANNEL_MOVE_FACT_STEPS, CONVERSATION_LINKED_PAGE_TABLES } from "./table-lifecycle-registry.js";

const MAX_PAGE = 200;
const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const CHANNEL_TREE_MAX = 10_000;
const ARCHIVE_STOP_TARGET_MAX = 200;
const SERIALIZATION_RETRIES = 5;
const CHANNEL_MOVE_FACT_SQL = `SET space_id = $2
          WHERE space_id = $1 AND channel_id = ANY($3::text[])`;

export type SpaceControlPrincipal = { kind: "user" | "agent"; id: string };

export interface ChannelCatalogChangeAudience {
  spaceId: string; revision: number; recipientUserIds: string[];
}

interface SpaceChannelSummaryRow extends QueryResultRow {
  channel_id: string; name: string; metadata_json: Record<string, unknown> | null;
  activity_at: Date | string | null; updated_at: Date | string;
}

export class SpaceControlError extends DetailedControlError {
  override name = "SpaceControlError";
}

function throwGate(res: { ok?: boolean; decision?: string; error_code?: string; error_status: number; error_message?: string }): void {
  if (res.ok === true || (res.ok === undefined && res.decision !== "error")) return;
  throw new SpaceControlError(res.error_code ?? "invalid_command", res.error_status, res.error_message ?? "Space command failed");
}

async function requiredControlHead(transaction: DatabaseTransaction, input: { name: string; spaceId: string; at: string }): Promise<number> {
  const sequence = await advanceSpaceControlHead(transaction, input);
  if (sequence === undefined) throw new SpaceControlError("space_control_head_missing", 500, "Space control head is unavailable");
  return sequence;
}

function requireSpaceRow<T extends QueryResultRow>(rows: readonly T[]): T {
  if (!rows[0]) throw new SpaceControlError("not_found", 404, "Space not found");
  return rows[0];
}

function rejectBilling(rejection: BillingRejection | null): void {
  if (rejection) throw new SpaceControlError(rejection.code, rejection.status, rejection.message, rejection.retryable ?? false, rejection.details);
}

export interface CreatePostgresSpace {
  requestId: string; commandId: string; spaceId: string; ownerUserId: string;
  name: string; metadata?: Record<string, unknown>; personalSpaceIds?: readonly string[];
}

export interface CreatePostgresChannel {
  requestId: string; commandId: string; channelId: string; spaceId: string;
  name: string; mode: "open" | "closed"; principal: SpaceControlPrincipal;
  metadata?: Record<string, unknown>; creatorAgentInstanceId?: string;
}

interface PostgresChannelMutationBase {
  requestId: string; commandId: string; actorUserId: string; at: string;
  channelId: string; expectedVersion?: number; expectedRevision?: number; actorRunId?: string;
}

export type PostgresChannelMutation = PostgresChannelMutationBase & {
  kind: "channel_configure"; mode?: "open" | "closed"; name?: string;
  automaticName?: boolean; settleAutomaticName?: boolean; restoreRevision?: number;
  topic?: string | null; summary?: string | null; summaryAuthor?: AboutTaskAuthor;
  spaceId?: string; moveTree?: Array<{ channelId: string; expectedVersion: number }>;
};

interface PostgresMembershipMutationBase {
  requestId: string; commandId: string; actorUserId: string; at: string; expectedVersion?: number;
}

interface PostgresSpaceMutationBase {
  requestId: string; commandId: string; actorUserId: string; at: string; spaceId: string; expectedVersion?: number;
}

export type PostgresSpaceMutation = PostgresSpaceMutationBase & (
  | { kind: "space_update"; name?: string; metadata?: Record<string, unknown> }
  | { kind: "space_delete"; accountClosure?: AccountSpaceClosureAuthorization }
);

export interface UpdatePostgresSpaceMemberCreationPolicy {
  requestId: string; commandId: string; actorUserId: string; at: string; spaceId: string;
  expectedVersion?: number; agentCreation?: "members" | "admins"; automationCreation?: "members" | "admins";
}

export type PostgresMembershipMutation = PostgresMembershipMutationBase & (
  | { kind: "space_member_put"; spaceId: string; userId: string; role: "admin" | "member" | "viewer" | "participant"; email?: string; name?: string; avatarUrl?: string }
  | { kind: "space_member_remove"; spaceId: string; userId: string }
  | { kind: "channel_access_put" | "channel_access_remove"; channelId: string; subjectKind: "user" | "agent"; subjectId: string }
);

export interface CreatePostgresSpaceInvite {
  requestId: string; commandId: string; spaceId: string; actorUserId: string;
  role: "admin" | "member" | "viewer" | "participant"; admin: boolean;
  expiresInHours?: number; maxUses: number | null; requiresApproval: boolean;
}

interface SpaceRow extends QueryResultRow {
  space_id: string; owner_user_id: string; name: string; metadata_json: Record<string, unknown> | null;
  created_at: Date | string; updated_at: Date | string;
}

interface MemberRow extends QueryResultRow {
  space_id: string; user_id: string; role: string; email: string | null; display_name: string | null;
  created_at: Date | string; profile_name: string | null; profile_handle: string | null;
  profile_avatar_url: string | null; profile_bio: string | null;
  profile_time_zone: string | null; profile_version: string | number | null;
}

interface ChannelRow extends ChannelPresentationRow {
  creator_role?: string; explicit_access?: boolean; created_by_fallback?: string;
  search_rank_sequence?: string; history_head_sequence?: string | number | null;
  content_revision?: string | number | null; last_message_at?: Date | string | null;
  visible_human_ids?: string[]; can_write?: boolean; can_read?: boolean;
}

const agentInSpacePredicate = (spaceIdSql: string, principalIdSql: string) =>
  `EXISTS (SELECT 1 FROM data.instances instance
      JOIN data.run_agent_registrations binding ON binding.run_id = instance.run_id
      WHERE binding.space_id = ${spaceIdSql} AND instance.instance_id = ${principalIdSql})`;

const missingPlacement = (error: unknown) =>
  error instanceof DatabaseContractError && error.message === "Space placement is unavailable";

const { text: bounded } = commandFields((field) =>
  new SpaceControlError("invalid_command", 400, `${field} is invalid`));

function pageLimit(value: number | undefined): number {
  const res = validateSpacePageLimit(value !== undefined, value ?? 0, MAX_PAGE);
  throwGate(res);
  return res.limit;
}

function principalScope(input: { requestId: string; spaceId: string; principal: SpaceControlPrincipal }) {
  return {
    requestId: bounded(input.requestId, "requestId", 200),
    spaceId: bounded(input.spaceId, "spaceId"),
    principalId: bounded(input.principal.id, "principal.id"),
  };
}

function userScope(input: { requestId: string; spaceId: string; principal: SpaceControlPrincipal }, forbiddenMessage: string) {
  const scope = principalScope(input);
  if (input.principal.kind !== "user") throw new SpaceControlError("forbidden", 403, forbiddenMessage);
  return scope;
}

const iso = (value: Date | string): string => checkedStoredIso(value,
  () => new SpaceControlError("postgres_fact_invalid", 500, "PostgreSQL timestamp is invalid"));

const channelNameStorageKey = (name: string, channelId: string) =>
  computeChannelNameStorageKey(portableNameKey(name), channelId);

const REPLAYED_SPACE_CONTROL_RESULT = Symbol("xmatrix.spaceControlReplayed");

export function markReplayedSpaceControlResult<T extends Record<string, unknown>>(result: T): T {
  Object.defineProperty(result, REPLAYED_SPACE_CONTROL_RESULT, { value: true, enumerable: false, configurable: true });
  return result;
}

export function isReplayedSpaceControlResult(value: unknown): boolean {
  return Boolean(value && typeof value === "object" && (value as Record<PropertyKey, unknown>)[REPLAYED_SPACE_CONTROL_RESULT] === true);
}

async function idempotentReplay(transaction: DatabaseTransaction, spaceId: string, commandId: string,
  commandKind: string, requestDigest: string): Promise<Record<string, unknown> | null> {
  const replay = await readSpaceCommandReplay(transaction, "space_control_idempotency_read_v1",
    { spaceId, commandId, commandKind, requestDigest },
    () => new SpaceControlError("idempotency_conflict", 409, "command id was already used for another request"));
  return replay ? markReplayedSpaceControlResult(replay) : null;
}

async function requireSpaceAdmin(transaction: DatabaseTransaction, name: string, spaceId: string, actorUserId: string): Promise<void> {
  const admins = await queryRows(transaction, name, `SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2 AND role IN ('owner','admin') LIMIT 1`, [spaceId, actorUserId], 1);
  if (!admins[0]) throw new SpaceControlError("forbidden", 403, "Space admin required");
}

async function requireSpacePrincipal(transaction: DatabaseTransaction, statement: string, spaceId: string,
  kind: SpaceControlPrincipal["kind"], principalId: string): Promise<string | null> {
  if (kind === "user") {
    const role = await spaceMemberRole(transaction, `${statement}_member_v1`, spaceId, principalId);
    if (!role) throw new SpaceControlError("space_not_found", 404, "Space not found");
    return role;
  }
  const profiles = await queryRows(transaction, `${statement}_agent_v3`, `SELECT 1 AS present WHERE ${agentInSpacePredicate("$2", "$1")}`, [principalId, spaceId], 1);
  if (!profiles[0]) throw new SpaceControlError("channel_not_found", 404, "Channel not found");
  return null;
}

async function commitSpaceCommand(
  transaction: DatabaseTransaction,
  input: {
    name: string; spaceId: string; commitSequence: number;
    aggregateKind: "space" | "channel" | "membership" | "space-invite" | "space-join";
    aggregateId: string; payload?: unknown; commandId: string; commandKind: string;
    requestDigest: string; result: Record<string, unknown>; at: string;
  },
): Promise<void> {
  await writeOutbox(transaction, {
    name: input.name, outboxId: `space-control:${input.spaceId}:${input.commitSequence}`,
    spaceId: input.spaceId, topic: "space-control", aggregateKind: input.aggregateKind,
    aggregateId: input.aggregateId, aggregateSequence: input.commitSequence,
    payload: input.payload ?? input.result, at: input.at,
  });
  await storeSpaceCommandReplay(transaction, "space_control_idempotency_write_v1", { ...input, ttlMs: IDEMPOTENCY_TTL_MS });
}

function serializeSpace(row: SpaceRow, members: readonly MemberRow[], policy: QueryResultRow | undefined,
  pendingJoinRequestCount?: number): Record<string, unknown> {
  const rowPayload = {
    space_id: row.space_id, owner_user_id: row.owner_user_id, name: row.name,
    metadata_json: row.metadata_json, created_at: iso(row.created_at), updated_at: iso(row.updated_at),
  };
  const memberPayload = members.map((m) => ({
    user_id: m.user_id, role: m.role, joined_at: iso(m.created_at), email: m.email,
    display_name: m.display_name, profile_name: m.profile_name, profile_handle: m.profile_handle,
    profile_avatar_url: m.profile_avatar_url, profile_bio: m.profile_bio,
    profile_time_zone: m.profile_time_zone,
    profile_version: m.profile_version === null ? null : Number(m.profile_version),
  }));
  return JSON.parse(serializeSpaceJson(
    JSON.stringify(rowPayload), JSON.stringify(memberPayload),
    typeof policy?.agent_creation_policy === "string" ? policy.agent_creation_policy : undefined,
    typeof policy?.automation_creation_policy === "string" ? policy.automation_creation_policy : undefined,
    pendingJoinRequestCount !== undefined, pendingJoinRequestCount ?? 0,
  )) as Record<string, unknown>;
}

function serializeChannel(row: ChannelRow, visibleHumanIds: readonly string[],
  memberPresence: Record<string, unknown> = {}): Record<string, unknown> {
  const { metadata, createdBy } = channelPresentation(row);
  const updatedAt = row.last_message_at && new Date(row.last_message_at).getTime() > new Date(row.updated_at).getTime()
    ? iso(row.last_message_at) : iso(row.updated_at);
  const res = serializeChannelJson(
    JSON.stringify(channelIdentity(row)),
    metadata ? JSON.stringify(metadata) : undefined,
    createdBy ? JSON.stringify(createdBy) : undefined,
    row.mode,
    channelVisibilityScope({ mode: row.mode, channelId: row.channel_id, spaceId: row.space_id }),
    Number(row.history_head_sequence ?? 0),
    Number(row.content_revision ?? 0),
    [...visibleHumanIds],
    JSON.stringify(memberPresence),
    iso(row.created_at),
    updatedAt,
  );
  throwGate(res);
  return JSON.parse(res.json) as Record<string, unknown>;
}

const channelScope = (row: Pick<ChannelRow, "channel_id" | "space_id" | "mode">) =>
  channelVisibilityScope({ mode: row.mode, channelId: row.channel_id, spaceId: row.space_id });

const projectionMutation = (row: ChannelRow, entityVersion: number, operation: "upsert" | "tombstone"): Record<string, unknown> => ({
  entityKind: "channel", entityId: row.channel_id, entityVersion, visibilityScopeId: channelScope(row), operation,
  ...(row.search_rank_sequence ? { searchRankSeq: row.search_rank_sequence } : {}),
});

async function terminalizeArchivedChannelTree(transaction: DatabaseTransaction, channelIds: readonly string[],
  at: string): Promise<{ archiveStopTargets: Record<string, unknown>[]; instancesKilled: number }> {
  if (channelIds.length === 0) return { archiveStopTargets: [], instancesKilled: 0 };
  const liveRows = await queryRows<QueryResultRow & {
    instance_id: string; instance_status: string; instance_version: string | number;
    run_id: string; run_status: string; run_version: string | number;
    owner_user_id: string; machine_owner_user_id: string; metadata_json: Record<string, unknown> | null;
  }>(transaction, "channel_archive_live_targets_v2", `SELECT i.instance_id, i.status AS instance_status, i.version AS instance_version,
        r.run_id, r.status AS run_status, r.version AS run_version,
        r.owner_user_id, b.owner_user_id AS machine_owner_user_id, r.metadata_json
      FROM data.instances i
      JOIN data.runs r ON r.run_id = i.run_id
      JOIN data.run_agent_registrations b ON b.run_id = r.run_id
      WHERE i.channel_id = ANY($1::text[]) AND r.channel_id = ANY($1::text[])
        AND (i.status <> 'offline' OR r.status IN (${ACTIVE_RUN_STATUS_SQL}))
      ORDER BY i.instance_id LIMIT ${ARCHIVE_STOP_TARGET_MAX + 1}`, [channelIds], ARCHIVE_STOP_TARGET_MAX + 1);
  if (liveRows.length > ARCHIVE_STOP_TARGET_MAX) {
    throw new SpaceControlError("conflict", 409, "archive stop target set exceeds its bound");
  }
  const stoppedRuns = new Set<string>();
  for (const live of liveRows) {
    if (live.instance_status !== "offline") {
      const updated = await queryRows(transaction, "channel_archive_instance_stop_v1", `UPDATE data.instances SET status = 'offline', version = version + 1, updated_at = $2
          WHERE instance_id = $1 AND version = $3 AND status = $4 RETURNING instance_id`, [live.instance_id, at, live.instance_version, live.instance_status], 1);
      if (!updated[0]) throw new SpaceControlError("conflict", 409, "instance archive stop conflict");
    }
    if (isActiveRunStatus(live.run_status) && !stoppedRuns.has(live.run_id)) {
      stoppedRuns.add(live.run_id);
      const updated = await queryRows(transaction, "channel_archive_run_stop_v1", `UPDATE data.runs SET status = 'stopped', version = version + 1, updated_at = $2, finished_at = $2
          WHERE run_id = $1 AND owner_user_id = $3 AND version = $4 AND status = $5 RETURNING run_id`, [live.run_id, at, live.owner_user_id, live.run_version, live.run_status], 1);
      if (!updated[0]) throw new SpaceControlError("conflict", 409, "run archive stop conflict");
    }
  }
  const archiveStopTargets = JSON.parse(buildArchiveStopTargetsJson(JSON.stringify(liveRows))) as Record<string, unknown>[];
  return { archiveStopTargets, instancesKilled: liveRows.length };
}

async function releaseChannelTreeForMove(transaction: DatabaseTransaction, channelIds: readonly string[], at: string): Promise<void> {
  await execQuery(transaction, "channel_move_expire_trace_access_v1", `UPDATE data.trace_access_grants SET status='expired', version=version+1,
        decided_at=COALESCE(decided_at,$2),
        expires_at=CASE WHEN expires_at IS NULL OR expires_at>$2 THEN $2 ELSE expires_at END
      WHERE channel_id=ANY($1::text[]) AND duration='channel' AND status IN ('pending','approved')`, [channelIds, at]);
  await execQuery(transaction, "channel_move_remove_app_relations_v1", "DELETE FROM data.app_source_relations WHERE channel_id=ANY($1::text[])", [channelIds]);
  await execQuery(transaction, "channel_move_remove_app_action_requests_v1", "DELETE FROM data.app_connector_action_requests WHERE channel_id=ANY($1::text[])", [channelIds]);
  await execQuery(transaction, "channel_move_fail_reborn_v1", `UPDATE data.agent_reborn_intents SET state='failed', error_code='channel_moved',
        lease_owner=NULL, lease_until=NULL, updated_at=$2
      WHERE channel_id=ANY($1::text[]) AND state IN ('waiting','prepared')`, [channelIds, at]);
}

const uniqueViolation = (error: unknown) =>
  Boolean(error && typeof error === "object" && "code" in error && (error as { code?: unknown }).code === "23505");

async function moveChannelSpaceFacts(transaction: DatabaseTransaction, sourceSpaceId: string,
  targetSpaceId: string, channelIds: readonly string[]): Promise<void> {
  const values = [sourceSpaceId, targetSpaceId, channelIds];
  await execQuery(transaction, "channel_move_channel_metadata_revisions_v1", `UPDATE data.channel_metadata_revisions ${CHANNEL_MOVE_FACT_SQL}`, values);
  await execQuery(transaction, "channel_move_reborn_intents_v1", `UPDATE data.agent_reborn_intents ${CHANNEL_MOVE_FACT_SQL}`, values);
  try {
    await execQuery(transaction, "channel_move_block_revisions_v1", `UPDATE data.block_revisions SET space_id = $2
        WHERE space_id = $1 AND block_id IN (
          SELECT message_id FROM data.messages
          WHERE space_id = $1 AND channel_id = ANY($3::text[])
            AND COALESCE(container_kind, 'channel') = 'channel'
            AND (home_container_id IS NULL OR home_container_id = channel_id)
        )`, values);
    await execQuery(transaction, "channel_move_document_settled_ops_v1", `UPDATE data.document_settled_ops SET space_id = $2
        WHERE space_id = $1 AND (doc_id = ANY($3::text[]) OR doc_id IN (
          SELECT message_id FROM data.messages
          WHERE space_id = $1 AND channel_id = ANY($3::text[]) AND COALESCE(container_kind, 'channel') = 'channel'
        ))`, values);
    await execQuery(transaction, "channel_move_container_blocks_v1", `UPDATE data.container_blocks SET space_id = $2
        WHERE space_id = $1 AND (container_id = ANY($3::text[]) OR home_container_id = ANY($3::text[]))`, values);
    await execQuery(transaction, "channel_move_container_revisions_v1", `UPDATE data.container_revisions SET space_id = $2
        WHERE space_id = $1 AND container_id = ANY($3::text[]) AND container_kind = 'channel'`, values);
    await execQuery(transaction, "channel_move_container_block_events_v1", `UPDATE data.container_block_events SET space_id = $2 WHERE space_id = $1 AND container_id = ANY($3::text[])`, values);
    for (const [name, table, kind] of CHANNEL_MOVE_FACT_STEPS) {
      const updateScope = table === "messages"
        ? `${CHANNEL_MOVE_FACT_SQL} AND COALESCE(container_kind, 'channel') = 'channel' AND (home_container_id IS NULL OR home_container_id = channel_id)`
        : CHANNEL_MOVE_FACT_SQL;
      await transaction.query(kind === "update"
        ? { name, text: `UPDATE data.${table} ${updateScope}`, values, maxRows: 0 }
        : { name, text: `DELETE FROM data.${table} WHERE space_id=$1 AND channel_id=ANY($2::text[])`, values: [sourceSpaceId, channelIds], maxRows: 0 });
    }
    for (const table of CONVERSATION_LINKED_PAGE_TABLES) {
      await execQuery(transaction, `channel_move_detach_${table.slice(5)}_v1`, `DELETE FROM ${table} WHERE space_id = $1 AND conversation_id = ANY($2::text[])`, [sourceSpaceId, channelIds]);
    }
    await execQuery(transaction, "channel_move_detach_cross_source_comments_v1", `UPDATE data.document_comments
        SET restricted_page_ids = ARRAY[]::text[], cross_source = FALSE,
            source_spans_json = COALESCE(
              (SELECT jsonb_agg(span) FROM jsonb_array_elements(source_spans_json) AS span
               WHERE span->'source'->>'kind' IS DISTINCT FROM 'page'), '[]'::jsonb
            ), version = version + 1, updated_at = clock_timestamp()
        WHERE space_id = $1 AND channel_id = ANY($2::text[])
          AND (cross_source OR cardinality(restricted_page_ids) > 0)`, [targetSpaceId, channelIds]);
  } catch (error) {
    if (uniqueViolation(error)) throw new SpaceControlError("conflict", 409, "Channel message facts collide in the target Space");
    throw error;
  }
}

const requireExpectedVersion = (value: number | undefined, minimum: 0 | 1) =>
  throwGate(validateSpaceExpectedVersion(value !== undefined, value ?? 0, minimum));

const actorCommand = (input: { requestId: string; commandId: string; actorUserId: string; spaceId: string }) => ({
  requestId: bounded(input.requestId, "requestId", 200),
  commandId: bounded(input.commandId, "commandId"),
  actorUserId: bounded(input.actorUserId, "actorUserId"),
  spaceId: bounded(input.spaceId, "spaceId"),
});

export class PostgresSpaceControlRepository {
  private readonly placements: PostgresSpacePlacementDirectory;
  private readonly channelDirectory: PostgresChannelSpaceDirectory;
  private readonly entityDirectory: PostgresEntitySpaceDirectory;
  private readonly membershipDirectory: PostgresUserSpaceMembershipDirectory;
  private readonly publicShareRoutes: PostgresPublicShareRouteDirectory;

  constructor(
    private readonly database: AuthorityDatabase,
    private readonly shardId: string,
    private readonly billing: SpaceBillingPolicy = spaceBilling,
  ) {
    if (database.cacheMode !== "disabled") {
      throw new SpaceControlError("cached_authority_forbidden", 500, "Space authority requires uncached PostgreSQL");
    }
    this.shardId = bounded(shardId, "shardId");
    this.placements = new PostgresSpacePlacementDirectory(database);
    this.channelDirectory = new PostgresChannelSpaceDirectory(database);
    this.entityDirectory = new PostgresEntitySpaceDirectory(database);
    this.membershipDirectory = new PostgresUserSpaceMembershipDirectory(database);
    this.publicShareRoutes = new PostgresPublicShareRouteDirectory(database);
  }

  private async inSpace<T>(requestId: string, operation: string, space: string | SpacePlacement,
    work: (transaction: DatabaseTransaction) => Promise<T>): Promise<T> {
    const { spaceId, shardId, placementEpoch } = typeof space === "string" ? await this.placement(requestId, operation, space) : space;
    return this.transaction({ isolation: "serializable", requestId, operation, placement: { spaceId, shardId, placementEpoch } }, work);
  }

  private async inSpaceSingleRead<T>(requestId: string, operation: string, space: string | SpacePlacement,
    work: (transaction: DatabaseTransaction) => Promise<T>): Promise<T> {
    const { spaceId, shardId, placementEpoch } = typeof space === "string" ? await this.placement(requestId, operation, space) : space;
    return this.database.transaction({ requestId, operation, statement: "single_read", placement: { spaceId, shardId, placementEpoch } }, work);
  }

  private async inSpaceSingleReadStatements<T>(requestId: string, operation: string, space: string | SpacePlacement,
    work: (transaction: DatabaseTransaction, placement: SpacePlacement) => Promise<T>): Promise<T> {
    const placement = typeof space === "string" ? await this.placement(requestId, operation, space) : space;
    return withSingleReadStatements(this.database, {
      requestId, operation,
      placement: { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, (transaction) => work(transaction, placement));
  }

  private async transaction<T>(context: DatabaseRequestContext, operation: (transaction: DatabaseTransaction) => Promise<T>): Promise<T> {
    let previousError: unknown;
    for (let attempt = 0; ; attempt++) {
      try { return await this.database.transaction(context, operation); }
      catch (error) {
        if (previousError !== undefined) linkDatabaseFailures(error, previousError);
        if (attempt >= SERIALIZATION_RETRIES || !error || typeof error !== "object" || !("code" in error) || error.code !== "40001") throw error;
        previousError = error;
      }
      await new Promise((resolve) => setTimeout(resolve, 2 ** attempt * (20 + Math.random() * 40)));
    }
  }

  private async placement(requestId: string, operation: string, spaceId: string): Promise<SpacePlacement> {
    return this.placements.resolveWritable({ requestId, operation: `${operation}.placement` }, spaceId,
      () => new SpaceControlError("space_placement_unavailable", 503, "Space placement is not writable", true),
      () => new SpaceControlError("space_not_found", 404, "Space not found"));
  }

  private async publishCurrentChannelRoutes(requestId: string, sourcePlacement: SpacePlacement, channelIds: readonly string[]): Promise<void> {
    if (channelIds.length === 0) return;
    const rows = await this.inSpaceSingleRead(requestId, "channel.directory-source", sourcePlacement,
      (transaction) => queryRows<QueryResultRow & {
        channel_id: string; space_id: string; mode: string; name: string;
        public_id: string | null; public_slug: string | null; published_at: Date | string | null;
        version: string | number; updated_at: string;
      }>(transaction, "channel_space_directory_source_v3", `SELECT channel_id, space_id, mode, name, public_id, public_slug, published_at, version, updated_at FROM data.channels
          WHERE channel_id = ANY($1::text[]) ORDER BY channel_id LIMIT 10000`, [channelIds], 10_000));
    if (rows.length !== new Set(channelIds).size) {
      throw new SpaceControlError("channel_directory_source_incomplete", 503, "Channel directory source is incomplete", true);
    }
    const placementBySpace = new Map<string, SpacePlacement>([[sourcePlacement.spaceId, sourcePlacement]]);
    for (const spaceId of new Set(rows.map((row) => row.space_id))) {
      if (!placementBySpace.has(spaceId)) placementBySpace.set(spaceId, await this.placement(requestId, "channel.directory-target", spaceId));
    }
    await this.channelDirectory.publishMany({ requestId, operation: "channel.directory-publish" },
      rows.map((row): ChannelSpaceDirectoryMutation => {
        const current = placementBySpace.get(row.space_id)!;
        return {
          channelId: row.channel_id, spaceId: row.space_id, shardId: current.shardId,
          placementEpoch: current.placementEpoch, entityVersion: Number(row.version), state: "active", updatedAt: row.updated_at,
        };
      }));
    if (typeof this.database?.transaction === "function") {
      const prepared = rows.map((row) => ({
        space_id: row.space_id, channel_id: row.channel_id, mode: row.mode, public_id: row.public_id,
        published_at: row.published_at === null ? null : iso(row.published_at),
        updated_at: row.updated_at ? iso(row.updated_at) : null,
        canonical_segment: row.mode === "open" && row.published_at !== null && row.public_id
          ? canonicalPublicShareSegment({ publicId: row.public_id, publicSlug: row.public_slug, title: row.name }) : null,
      }));
      const partitioned = JSON.parse(partitionChannelPublicRoutesJson(JSON.stringify(prepared))) as {
        targetsBySpace: Record<string, { targetId: string; publicId: string | null }[]>;
        unpublishedBySpace: Record<string, string[]>;
        publishedBySpace: Record<string, { kind: "channel"; targetId: string; publicId: string; canonicalSegment: string | null; publishedAt: string; contentUpdatedAt: string | null }[]>;
      };
      for (const [targetSpaceId, targets] of Object.entries(partitioned.targetsBySpace)) {
        await this.publicShareRoutes.syncTargetSpace({ requestId, operation: "channel.public_route.sync_space" }, { kind: "channel", targetSpaceId, targets });
      }
      for (const [targetSpaceId, targetIds] of Object.entries(partitioned.unpublishedBySpace)) {
        await this.publicShareRoutes.clearPublications({ requestId, operation: "channel.public_route.clear_unpublished" }, { kind: "channel", spaceId: targetSpaceId, targetIds });
      }
      for (const [targetSpaceId, targets] of Object.entries(partitioned.publishedBySpace)) {
        await this.publicShareRoutes.restoreSpacePublications({ requestId, operation: "channel.public_route.sync_published" }, { spaceId: targetSpaceId, targets });
      }
    }
  }

  private async publishCurrentMembershipRoute(requestId: string, currentPlacement: SpacePlacement, userId: string): Promise<void> {
    const rows = await this.inSpaceSingleRead(requestId, "membership.directory-source", currentPlacement,
      (transaction) => queryRows<QueryResultRow & {
        commit_sequence: string | number; head_updated_at: string;
        role: "owner" | "admin" | "member" | "viewer" | null;
        membership_version: string | number | null; membership_updated_at: string | null;
      }>(transaction, "user_space_membership_route_source_v1", `SELECT head.commit_sequence, head.updated_at AS head_updated_at,
            member.role, member.version AS membership_version, member.updated_at AS membership_updated_at
          FROM data.space_control_heads head
          LEFT JOIN data.space_members member ON member.space_id = head.space_id AND member.user_id = $2
          WHERE head.space_id = $1 LIMIT 1`, [currentPlacement.spaceId, userId], 1));
    const source = rows[0];
    const payload = decideMembershipRoutePayload(
      Boolean(source), source ? Number(source.commit_sequence) : 0, source?.head_updated_at,
      source?.role ?? undefined, source?.membership_version != null,
      source?.membership_version != null ? Number(source.membership_version) : 0,
      source?.membership_updated_at ?? undefined,
    );
    if (!payload.ok) {
      throw new SpaceControlError("membership_directory_source_incomplete", 503, "Membership directory source is incomplete", true);
    }
    await this.membershipDirectory.publish({ requestId, operation: "membership.directory-publish" }, {
      userId, spaceId: currentPlacement.spaceId, role: payload.role as "owner" | "admin" | "member" | "viewer",
      shardId: currentPlacement.shardId, placementEpoch: currentPlacement.placementEpoch,
      membershipVersion: payload.membership_version, routeVersion: payload.route_version,
      state: payload.state as "active" | "deleted", updatedAt: payload.updated_at,
    });
  }

  private async publishEntityRoute(requestId: string, currentPlacement: SpacePlacement,
    entityKind: EntitySpaceRouteKind, entityId: string, sourceQuery: { name: string; text: string }): Promise<void> {
    const rows = await this.inSpaceSingleRead(requestId, `${entityKind}.directory-source`, currentPlacement,
      (transaction) => queryRows<QueryResultRow & { entity_version: string | number; route_version: string | number; updated_at: string }>(transaction, sourceQuery.name, sourceQuery.text, [currentPlacement.spaceId, entityId], 1));
    const source = rows[0];
    if (!source) throw new SpaceControlError("entity_directory_source_incomplete", 503, "Entity directory source is incomplete", true);
    await this.entityDirectory.publish({ requestId, operation: `${entityKind}.directory-publish` }, {
      kind: entityKind, entityId, spaceId: currentPlacement.spaceId, shardId: currentPlacement.shardId,
      placementEpoch: currentPlacement.placementEpoch, entityVersion: Number(source.entity_version),
      routeVersion: Number(source.route_version), state: "active", updatedAt: source.updated_at,
    });
  }

  private publishInviteRoute(requestId: string, currentPlacement: SpacePlacement, tokenHash: string) {
    return this.publishEntityRoute(requestId, currentPlacement, "space-invite", tokenHash, {
      name: "space_invite_route_source_v1",
      text: `SELECT invite.version AS entity_version, head.commit_sequence AS route_version,
          head.updated_at FROM data.space_invites invite
        JOIN data.space_control_heads head ON head.space_id = invite.space_id
        WHERE invite.space_id = $1 AND invite.token_hash = $2 LIMIT 1`,
    });
  }

  private publishJoinRequestRoute(requestId: string, currentPlacement: SpacePlacement, joinRequestId: string) {
    return this.publishEntityRoute(requestId, currentPlacement, "space-join-request", joinRequestId, {
      name: "space_join_request_route_source_v1",
      text: `SELECT request.version AS entity_version, head.commit_sequence AS route_version, head.updated_at
        FROM data.space_join_requests request
        JOIN data.space_control_heads head ON head.space_id = request.space_id
        WHERE request.space_id = $1 AND request.join_request_id = $2 LIMIT 1`,
    });
  }

  async createSpace(input: CreatePostgresSpace): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const commandId = bounded(input.commandId, "commandId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const ownerUserId = bounded(input.ownerUserId, "ownerUserId");
    const name = bounded(input.name, "name");
    const requestDigest = await digest({ commandId, spaceId, ownerUserId, name, metadata: input.metadata ?? null });
    return this.transaction({ requestId, operation: "space.create" }, async (transaction) => {
      const replay = await idempotentReplay(transaction, spaceId, commandId, "create-space", requestDigest);
      if (replay) return replay;
      const existing = await queryRows(transaction, "space_create_conflict_v1", "SELECT space_id FROM data.spaces WHERE space_id = $1 LIMIT 1", [spaceId], 1);
      if (existing[0]) throw new SpaceControlError("space_exists", 409, "space id already exists");
      const now = new Date().toISOString();
      rejectBilling(await this.billing.spaceCreation(transaction, { ownerUserId, now, personalSpaceIds: input.personalSpaceIds ?? [] }));
      const admission = await queryRows<QueryResultRow & { state: string }>(transaction, "space_shard_admission_v1", `SELECT state FROM control.postgres_shards WHERE shard_id = $1 FOR SHARE`, [this.shardId], 1);
      if (admission[0]?.state !== "active") {
        throw new SpaceControlError("postgres_shard_admission_closed", 503, "PostgreSQL shard is not accepting new Spaces", true,
          { shardId: this.shardId, state: admission[0]?.state ?? "missing" });
      }
      const ranks = await queryRows<QueryResultRow & { value: string }>(transaction, "space_search_rank_allocate_v1", `SELECT 'pg:' || lpad(nextval('data.search_rank_sequence_v1')::text, 20, '0') AS value`, undefined, 1);
      const searchRankSeq = ranks[0]!.value;
      await execQuery(transaction, "space_placement_create_v1", `INSERT INTO control.space_placement
          (space_id, shard_id, placement_epoch, state, target_shard_id, plan_class, created_at, updated_at)
          VALUES ($1, $2, 1, 'active', NULL, 'migration-default', $3, $3)`, [spaceId, this.shardId, now]);
      await execQuery(transaction, "space_create_v2", `INSERT INTO data.spaces
          (space_id, owner_user_id, name, search_rank_sequence, version, metadata_json, created_at, updated_at)
          VALUES ($1, $2, $3, $4, 1, $5::jsonb, $6, $6)`, [spaceId, ownerUserId, name, searchRankSeq, input.metadata ? JSON.stringify(input.metadata) : null, now]);
      await insertSpaceMember(transaction, {
        name: "space_owner_create_v1", spaceId, userId: ownerUserId, role: "owner", version: 1,
        email: null, displayName: null, avatarUrl: null, createdAt: now, updatedAt: now,
      });
      await execQuery(transaction, "user_space_directory_create_v1", `INSERT INTO control.user_space_memberships (user_id, space_id, role, membership_version, updated_at)
          VALUES ($1, $2, 'owner', 1, $3)`, [ownerUserId, spaceId, now]);
      await execQuery(transaction, "user_space_membership_route_create_v1", `INSERT INTO control.user_space_membership_routes
          (user_id,space_id,role,shard_id,placement_epoch,membership_version,route_version,state,updated_at)
          VALUES ($1,$2,'owner',$3,1,1,1,'active',$4)`, [ownerUserId, spaceId, this.shardId, now]);
      await this.billing.spaceCreated(transaction, { spaceId, now });
      await execQuery(transaction, "space_control_head_create_v1", `INSERT INTO data.space_control_heads (space_id, commit_sequence, updated_at) VALUES ($1, 1, $2)`, [spaceId, now]);
      const result: Record<string, unknown> = {
        id: spaceId, ownerUserId, name, ...(input.metadata ? { metadata: input.metadata } : {}),
        version: 1, searchRankSeq, changeSeq: 1, createdAt: now, updatedAt: now,
      };
      await commitSpaceCommand(transaction, {
        name: "space_create_outbox_v1", spaceId, commitSequence: 1, aggregateKind: "space",
        aggregateId: spaceId, commandId, commandKind: "create-space", requestDigest, result, at: now,
      });
      return result;
    });
  }

  async mutateSpace(input: PostgresSpaceMutation): Promise<Record<string, unknown>> {
    const { requestId, commandId, actorUserId, spaceId } = actorCommand(input);
    const closure = input.kind === "space_delete" ? input.accountClosure : undefined;
    let closureMode: AccountSpaceClosureMode | undefined;
    if (closure) closureMode = assertAccountSpaceClosureAuthorization(closure, actorUserId, spaceId);
    const at = iso(input.at);
    requireExpectedVersion(input.expectedVersion, 1);
    const requestDigest = await digest(input);
    const committed = await this.inSpace(requestId, `space.${input.kind}`, spaceId, async (transaction) => {
      if (closure) await assertAccountSpaceActionAdmitted(transaction, actorUserId);
      const replay = await idempotentReplay(transaction, spaceId, commandId, input.kind, requestDigest);
      if (replay) return replay;
      const spaces = await queryRows<SpaceRow & { version: string | number; search_rank_sequence: string }>(transaction, "space_mutation_lock_v2", `SELECT space_id,owner_user_id,name,metadata_json,version,search_rank_sequence,created_at,updated_at
          FROM data.spaces WHERE space_id = $1 FOR UPDATE`, [spaceId], 1);
      const current = requireSpaceRow(spaces);
      let hasOtherMembers = false;
      if (closure) {
        closureMode = assertAccountSpaceClosureAuthorization(closure, actorUserId, spaceId, current.name);
        if (current.owner_user_id === actorUserId && closureMode === "admin_solo") {
          const others = await queryRows(transaction, "space_delete_admin_solo_check_v1", "SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id <> $2 LIMIT 1", [spaceId, actorUserId], 1);
          hasOtherMembers = others.length > 0;
        }
      }
      const scheduled = input.kind === "space_delete" && (!closure || (current.owner_user_id === actorUserId && !hasOtherMembers))
        ? await lockSpaceDeletion(transaction, spaceId) : undefined;
      const reuseScheduled = scheduled?.state === "scheduled" && scheduled.owner_user_id === actorUserId;
      const actors = reuseScheduled || (closure && (current.owner_user_id !== actorUserId || hasOtherMembers))
        ? [] : await queryRows<QueryResultRow & { role: string }>(transaction, "space_mutation_actor_v1", "SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1", [spaceId, actorUserId], 1);
      const policyDec = decideSpaceMutationPolicy(
        input.kind, input.expectedVersion !== undefined, input.expectedVersion ?? 0, Number(current.version),
        actors[0]?.role, Boolean(closure), closureMode, current.owner_user_id, actorUserId, hasOtherMembers,
        scheduled?.state, scheduled?.owner_user_id,
      );
      throwGate(policyDec);
      if (policyDec.decision === "return_scheduled_reuse") {
        return {
          commandId, kind: input.kind, entityId: spaceId, entityVersion: Number(current.version),
          reused: true, projectionMutations: [], recipientChanges: [], stopTargets: [], instancesKilled: 0,
          deletion: serializeSpaceDeletion(scheduled!),
        };
      }
      const { expected_version: expectedVersion, next_version: nextVersion } = policyDec;
      const projectionMutations = [{
        entityKind: "space", entityId: spaceId, entityVersion: nextVersion, visibilityScopeId: `space:${spaceId}`,
        operation: input.kind === "space_delete" ? "tombstone" : "upsert", searchRankSeq: current.search_rank_sequence,
      }];
      if (input.kind === "space_update") {
        const name = input.name === undefined ? current.name : bounded(input.name, "name", 200);
        const updated = await queryRows(transaction, "space_update_v2", `UPDATE data.spaces SET name=$2,metadata_json=$3::jsonb,version=$4,updated_at=$5
            WHERE space_id=$1 AND version=$6 RETURNING space_id`, [spaceId, name,
            input.metadata === undefined
              ? (current.metadata_json === null ? null : JSON.stringify(current.metadata_json))
              : JSON.stringify(input.metadata),
            nextVersion, at, expectedVersion], 1);
        if (!updated[0]) throw new SpaceControlError("conflict", 409, "Space changed");
      } else {
        rejectBilling(await this.billing.spaceDeletion(transaction, {
          spaceId, now: at, ...(closureMode === "self" ? { intent: "account-deletion" as const } : {}),
        }));
        const advanced = await queryRows(transaction, "space_delete_advance_v1", `UPDATE data.spaces SET version=$2, updated_at=$3 WHERE space_id=$1 AND version=$4 RETURNING space_id`, [spaceId, nextVersion, at, expectedVersion], 1);
        if (!advanced[0]) throw new SpaceControlError("conflict", 409, "Space changed");
      }
      const commitSequence = await requiredControlHead(transaction, { name: "space_mutation_head_v1", spaceId, at });
      const result: Record<string, unknown> = {
        commandId, kind: input.kind, entityId: spaceId, entityVersion: nextVersion,
        reused: false, projectionMutations, recipientChanges: [],
      };
      if (input.kind === "space_delete") {
        const { deletion, members } = await scheduleSpaceDeletion(transaction, {
          spaceId, spaceName: current.name, ownerUserId: actorUserId, at, commitSequence,
        });
        const channels = await queryRows<QueryResultRow & { channel_id: string }>(transaction, "space_delete_channels_v1", `SELECT channel_id FROM data.channels WHERE space_id=$1 ORDER BY channel_id LIMIT ${CHANNEL_TREE_MAX}`, [spaceId], CHANNEL_TREE_MAX);
        if (channels.length >= CHANNEL_TREE_MAX) {
          throw new SpaceControlError("conflict", 409, "Space has too many Channels to delete at once");
        }
        const stopped = await terminalizeArchivedChannelTree(transaction, channels.map((row) => row.channel_id), at);
        result.deletion = deletion;
        result.stopTargets = stopped.archiveStopTargets;
        result.instancesKilled = stopped.instancesKilled;
        result.recipientChanges = members.map((member) => ({ userId: member.userId, visibilityScopeId: `space:${spaceId}`, change: "revoked" }));
      }
      await commitSpaceCommand(transaction, {
        name: "space_mutation_outbox_v1", spaceId, commitSequence, aggregateKind: "space",
        aggregateId: spaceId, commandId, commandKind: input.kind, requestDigest, result, at,
      });
      return result;
    });
    if (input.kind === "space_delete" && typeof this.database?.transaction === "function") {
      await this.publicShareRoutes.clearSpacePublications({ requestId, operation: "space.delete.sitemap_clear" }, spaceId);
    }
    return committed;
  }

  async restoreSpace(input: { requestId: string; commandId: string; actorUserId: string; spaceId: string; at: string }): Promise<Record<string, unknown>> {
    const { requestId, commandId, actorUserId, spaceId } = actorCommand(input);
    const at = iso(input.at);
    const placement = await this.placement(requestId, "space.space_restore", spaceId).catch((error: unknown) => {
      if (error instanceof SpaceControlError && error.code === "space_not_found") throw new SpaceControlError("not_found", 404, "Space not found");
      throw error;
    });
    const requestDigest = await digest(input);
    const placementContext = { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch };
    const collectCandidates = (ownerUserId: string, membersJson: readonly { userId: string }[] | null | undefined) =>
      collectSortedUniqueIds(ownerUserId, (membersJson ?? []).map((m) => m.userId));
    const loadDeletedAccounts = async (userIds: readonly string[]): Promise<string[]> => {
      if (userIds.length === 0) return [];
      const rows = await this.database.transaction(
        { requestId, operation: "space.restore-account-status", statement: "single_read" },
        (tx) => queryRows<{ user_id: string }>(tx, "space_restore_deleted_accounts_v2", `SELECT member.user_id FROM unnest($1::text[]) AS member(user_id) WHERE ${accountRevokedSql("member.user_id")}`, [userIds], 10_000),
      );
      return rows.map((row) => row.user_id);
    };
    const preRead = await this.transaction(
      { requestId, operation: "space.space_restore_preread", statement: "single_read", placement: placementContext },
      (tx) => queryRows<{ owner_user_id: string; members_json: readonly { userId: string }[] | null }>(tx, "space_restore_preread_members_v1", "SELECT owner_user_id, members_json FROM data.space_deletions WHERE space_id=$1", [spaceId], 1),
    );
    let prefetchedUserIds = preRead[0] ? collectCandidates(preRead[0].owner_user_id, preRead[0].members_json) : [actorUserId];
    let deletedAccountIds = await loadDeletedAccounts(prefetchedUserIds);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const outcome = await this.transaction({
        isolation: "serializable", requestId, operation: "space.space_restore", placement: placementContext,
      }, async (transaction): Promise<
        | { readonly status: "committed"; readonly result: Record<string, unknown> }
        | { readonly status: "refresh_accounts"; readonly nextUserIds: readonly string[] }
      > => {
        await assertAccountSpaceActionAdmitted(transaction, actorUserId);
        const replay = await idempotentReplay(transaction, spaceId, commandId, "space_restore", requestDigest);
        if (replay) return { status: "committed", result: replay };
        const deletion = await lockSpaceDeletion(transaction, spaceId);
        const requiredUserIds = deletion ? collectCandidates(deletion.owner_user_id, deletion.members_json) : [];
        const dec = decideSpaceRestorePolicy(
          Boolean(deletion), deletion?.owner_user_id, deletion?.state, actorUserId,
          requiredUserIds, prefetchedUserIds, deletedAccountIds,
        );
        throwGate(dec);
        if (dec.decision === "refresh_accounts") return { status: "refresh_accounts", nextUserIds: requiredUserIds };
        const spaces = await queryRows<QueryResultRow & { version: string | number; search_rank_sequence: string }>(transaction, "space_restore_lock_v1", "SELECT version,search_rank_sequence FROM data.spaces WHERE space_id=$1 FOR UPDATE", [spaceId], 1);
        const current = requireSpaceRow(spaces);
        const nextVersion = Number(current.version) + 1;
        await execQuery(transaction, "space_restore_advance_v1", "UPDATE data.spaces SET version=$2, updated_at=$3 WHERE space_id=$1", [spaceId, nextVersion, at]);
        const commitSequence = await requiredControlHead(transaction, { name: "space_restore_head_v1", spaceId, at });
        const members = await restoreSpaceDeletion(transaction, {
          deletedUserIds: deletedAccountIds, deletion: deletion!, at, commitSequence,
          placement: { shardId: placement.shardId, placementEpoch: placement.placementEpoch },
        });
        const result: Record<string, unknown> = {
          commandId, kind: "space_restore", entityId: spaceId, entityVersion: nextVersion, reused: false,
          projectionMutations: [{
            entityKind: "space", entityId: spaceId, entityVersion: nextVersion,
            visibilityScopeId: `space:${spaceId}`, operation: "upsert", searchRankSeq: current.search_rank_sequence,
          }],
          recipientChanges: members.map((member) => ({ userId: member.userId, visibilityScopeId: `space:${spaceId}`, change: "granted" })),
        };
        await commitSpaceCommand(transaction, {
          name: "space_mutation_outbox_v1", spaceId, commitSequence, aggregateKind: "space",
          aggregateId: spaceId, commandId, commandKind: "space_restore", requestDigest, result, at,
        });
        return { status: "committed", result };
      });
      if (outcome.status === "committed") {
        if (typeof this.database?.transaction === "function") {
          const publishedTargets = await this.transaction(
            { requestId, operation: "space.restore.published_targets", statement: "single_read", placement: placementContext },
            (tx) => queryRows<QueryResultRow & {
              kind: "page" | "channel"; target_id: string; public_id: string; public_slug: string | null;
              title: string | null; published_at: Date | string; updated_at: Date | string;
            }>(tx, "space_restore_published_targets_v1", `SELECT 'page'::text AS kind, p.page_id AS target_id, p.public_id, p.public_slug,
                  data.page_title(r.body) AS title, p.published_at, p.updated_at
                FROM data.pages p
                LEFT JOIN data.page_revisions r ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
                WHERE p.space_id=$1 AND p.access_mode='open' AND p.published_at IS NOT NULL AND p.public_id IS NOT NULL
                UNION ALL
                SELECT 'channel'::text AS kind, c.channel_id AS target_id, c.public_id, c.public_slug,
                  c.name AS title, c.published_at, c.updated_at
                FROM data.channels c
                WHERE c.space_id=$1 AND c.mode='open' AND c.published_at IS NOT NULL AND c.public_id IS NOT NULL
                LIMIT 2000`, [spaceId], 2_000),
          );
          if (publishedTargets.length > 0) {
            await this.publicShareRoutes.restoreSpacePublications({ requestId, operation: "space.restore.sitemap_restore" }, {
              spaceId,
              targets: publishedTargets.map((row) => ({
                kind: row.kind, targetId: row.target_id, publicId: row.public_id,
                canonicalSegment: canonicalPublicShareSegment({ publicId: row.public_id, publicSlug: row.public_slug, title: row.title ?? "" }),
                publishedAt: iso(row.published_at), contentUpdatedAt: iso(row.updated_at),
              })),
            });
          }
        }
        return outcome.result;
      }
      prefetchedUserIds = [...outcome.nextUserIds];
      deletedAccountIds = await loadDeletedAccounts(prefetchedUserIds);
    }
    throw new SpaceControlError("space_restore_conflict", 409, "Space deletion changed during restore; retry");
  }

  async listSpaceDeletions(input: { requestId: string; ownerUserId: string; shards?: readonly AuthorityDatabase[] }): Promise<Record<string, unknown>[]> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const ownerUserId = bounded(input.ownerUserId, "ownerUserId");
    const databases = input.shards && input.shards.length > 0 ? [...new Set(input.shards)] : [this.database];
    const perShard = await Promise.all(databases.map((db) =>
      db.transaction({ requestId, operation: "space.deletions.list", statement: "single_read" },
        (transaction) => listScheduledSpaceDeletions(transaction, ownerUserId))));
    if (perShard.length <= 1) return perShard[0] ?? [];
    return JSON.parse(mergeSpaceDeletionsJson(JSON.stringify(perShard))) as Record<string, unknown>[];
  }

  async purgeSpaceStep(input: { requestId: string; spaceId: string; now: string }): Promise<SpacePurgeStep> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    const now = iso(input.now);
    const context = { isolation: "serializable" as const, requestId, operation: "space.purge" };
    const placement = await this.placements.resolve({ requestId, operation: "space.purge.placement" }, spaceId)
      .catch((error: unknown) => { if (missingPlacement(error)) return null; throw error; });
    if (!placement) {
      const deletion = await this.transaction(context, (transaction) => readSpaceDeletion(transaction, spaceId));
      if (!deletion) return { status: "absent" };
      if (deletion.state === "completed") return { status: "completed", deletion };
      throw new SpaceControlError("space_placement_unavailable", 503, "Space placement is unavailable", true);
    }
    if (placement.state !== "active" || placement.targetShardId !== null) {
      throw new SpaceControlError("space_placement_unavailable", 503, "Space placement is not writable", true);
    }
    const fenced = { ...context, placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch } };
    const step = await this.transaction(fenced, (transaction) => nextSpacePurgeStep(transaction, { spaceId, now }));
    if (step.status !== "finalize") return step;
    const completed = await this.transaction(fenced, (transaction) => finalizeSpacePurge(transaction, { spaceId, now }));
    if (!completed) return step;
    this.database.placementHints?.forget(spaceId);
    return { status: "completed", deletion: completed };
  }

  async recordSpacePurgeObjects(input: { requestId: string; spaceId: string; cursor: string; exhausted: boolean; deleted: number; now: string }): Promise<boolean> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    if (!Number.isSafeInteger(input.deleted) || input.deleted < 0) {
      throw new SpaceControlError("invalid_command", 400, "deleted count is invalid");
    }
    return this.inSpace(requestId, "space.purge.objects", spaceId, (transaction) => recordSpacePurgeObjects(transaction, {
      spaceId, cursor: input.cursor === "" ? "" : bounded(input.cursor, "cursor", 2000),
      exhausted: input.exhausted, deleted: input.deleted, now: iso(input.now),
    }));
  }

  async listSpaceLiveSessionTargets(input: { requestId: string; spaceId: string; limit?: number }): Promise<{
    pageIds: string[]; channelIds: string[]; liveBlocks: Array<{ channelId: string; blockId: string }>;
  }> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    const limit = Math.max(1, Math.min(500, Math.trunc(input.limit ?? 500)));
    return this.inSpace(requestId, "space.purge.live-sessions", spaceId, async (transaction) => {
      const [pages, channels, blocks] = await Promise.all([
        queryRows<{ page_id: string }>(transaction, "space_purge_live_pages_v1", "SELECT page_id FROM data.pages WHERE space_id=$1 ORDER BY page_id LIMIT $2", [spaceId, limit], limit),
        queryRows<{ channel_id: string }>(transaction, "space_purge_live_channels_v1", "SELECT channel_id FROM data.channels WHERE space_id=$1 ORDER BY channel_id LIMIT $2", [spaceId, limit], limit),
        queryRows<{ channel_id: string; block_id: string }>(transaction, "space_purge_live_blocks_v1", `SELECT channel_id, block_id FROM data.channel_document_blocks WHERE space_id=$1 AND crdt_state IS NOT NULL ORDER BY channel_id, block_id LIMIT $2`, [spaceId, limit], limit),
      ]);
      return {
        pageIds: pages.map((r) => String(r.page_id)), channelIds: channels.map((r) => String(r.channel_id)),
        liveBlocks: blocks.map((r) => ({ channelId: String(r.channel_id), blockId: String(r.block_id) })),
      };
    });
  }

  async updateSpaceMemberCreationPolicy(input: UpdatePostgresSpaceMemberCreationPolicy): Promise<Record<string, unknown>> {
    const { requestId, commandId, actorUserId, spaceId } = actorCommand(input);
    const at = iso(input.at);
    requireExpectedVersion(input.expectedVersion, 0);
    if (input.agentCreation === undefined && input.automationCreation === undefined) {
      throw new SpaceControlError("invalid_command", 400, "A member creation policy change is required");
    }
    const requestDigest = await digest(input);
    return this.inSpace(requestId, "membership.creation-policy", spaceId, async (transaction) => {
      const replay = await idempotentReplay(transaction, spaceId, commandId, "space_member_creation_policy_update", requestDigest);
      if (replay) return replay;
      await requireSpaceAdmin(transaction, "space_member_policy_admin_v1", spaceId, actorUserId);
      const policies = await queryRows<QueryResultRow & {
        agent_creation_policy: "members" | "admins"; automation_creation_policy: "members" | "admins"; version: string | number;
      }>(transaction, "space_member_policy_lock_v2", `SELECT agent_creation_policy,automation_creation_policy,version FROM data.space_member_creation_policies WHERE space_id=$1 FOR UPDATE`, [spaceId], 1);
      const current = policies[0];
      const dec = decideMemberCreationPolicy(
        input.agentCreation, input.automationCreation, input.expectedVersion !== undefined, input.expectedVersion ?? 0,
        Boolean(current), current?.agent_creation_policy, current?.automation_creation_policy, current ? Number(current.version) : 0,
      );
      throwGate(dec);
      const written = await queryRows(transaction, "space_member_policy_upsert_v2", `INSERT INTO data.space_member_creation_policies
          (space_id,agent_creation_policy,automation_creation_policy,version,updated_by_user_id,created_at,updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$6) ON CONFLICT (space_id) DO UPDATE SET
            agent_creation_policy=EXCLUDED.agent_creation_policy,
            automation_creation_policy=EXCLUDED.automation_creation_policy,
            version=EXCLUDED.version,updated_by_user_id=EXCLUDED.updated_by_user_id,updated_at=EXCLUDED.updated_at
          WHERE data.space_member_creation_policies.version=$7 RETURNING space_id`, [spaceId, dec.agent_creation, dec.automation_creation, dec.next_version, actorUserId, at, dec.expected_version], 1);
      if (!written[0]) throw new SpaceControlError("conflict", 409, "Member creation policy changed");
      const spaces = await queryRows<QueryResultRow & { version: string | number }>(transaction, "space_member_policy_space_advance_v1", "UPDATE data.spaces SET version=version+1,updated_at=$2 WHERE space_id=$1 RETURNING version", [spaceId, at], 1);
      if (!spaces[0]) throw new SpaceControlError("not_found", 404, "Space not found");
      const commitSequence = await requiredControlHead(transaction, { name: "space_member_policy_head_v1", spaceId, at });
      const result: Record<string, unknown> = {
        commandId, kind: "space_member_creation_policy_update", entityId: spaceId, entityVersion: dec.next_version, reused: false,
        projectionMutations: [{ entityKind: "space", entityId: spaceId, entityVersion: Number(spaces[0].version), visibilityScopeId: `space:${spaceId}`, operation: "upsert" }],
        recipientChanges: [],
      };
      await commitSpaceCommand(transaction, {
        name: "space_member_policy_outbox_v1", spaceId, commitSequence, aggregateKind: "space", aggregateId: spaceId,
        commandId, commandKind: "space_member_creation_policy_update", requestDigest, result, at,
      });
      return result;
    });
  }

  async getSpace(input: { requestId: string; spaceId: string; principal: SpaceControlPrincipal }): Promise<Record<string, unknown>> {
    const { requestId, spaceId, principalId } = principalScope(input);
    const placement = await this.placement(requestId, "space.get", spaceId);
    return this.database.transaction({
      requestId, operation: "space.get", statement: "single_read",
      placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, async (transaction) => {
      const rows = await queryRows<SpaceRow & {
        members_json: readonly MemberRow[] | null; agent_creation_policy: string | null;
        automation_creation_policy: string | null; pending_join_request_count: string | number | null;
      }>(transaction, "space_get_v5", `SELECT s.space_id, s.owner_user_id, s.name, s.metadata_json, s.created_at, s.updated_at,
            COALESCE((
              SELECT jsonb_agg(jsonb_build_object(
                'space_id', m.space_id, 'user_id', m.user_id, 'role', m.role,
                'email', m.email, 'display_name', m.display_name, 'created_at', m.created_at,
                'profile_name', u.name, 'profile_handle', u.handle,
                'profile_avatar_url', u.image, 'profile_bio', u.bio,
                'profile_time_zone', u.time_zone, 'profile_version', u.profile_version
              ) ORDER BY m.user_id)
              FROM (SELECT space_id, user_id, role, email, display_name, created_at FROM data.space_members WHERE space_id = s.space_id ORDER BY user_id LIMIT 10000) m
              LEFT JOIN control.auth_users u ON u.id = m.user_id
            ), '[]'::jsonb) AS members_json,
            policy.agent_creation_policy, policy.automation_creation_policy,
            CASE WHEN $3 = 'user' AND EXISTS (
              SELECT 1 FROM data.space_members admin WHERE admin.space_id = s.space_id AND admin.user_id = $2 AND admin.role IN ('owner','admin')
            ) THEN (SELECT COUNT(*)::bigint FROM data.space_join_requests req WHERE req.space_id = s.space_id AND req.status = 'pending') END AS pending_join_request_count
          FROM data.spaces s
          LEFT JOIN data.space_member_creation_policies policy ON policy.space_id = s.space_id
          WHERE s.space_id = $1 AND (
            ($3 = 'user' AND EXISTS (SELECT 1 FROM data.space_members m WHERE m.space_id = s.space_id AND m.user_id = $2))
            OR ($3 = 'agent' AND ${agentInSpacePredicate("s.space_id", "$2")})
          ) LIMIT 1`, [spaceId, principalId, input.principal.kind], 1);
      const row = rows[0];
      if (!row) throw new SpaceControlError("space_not_found", 404, "Space not found");
      return serializeSpace(
        row, Array.isArray(row.members_json) ? row.members_json : [],
        row.agent_creation_policy != null || row.automation_creation_policy != null
          ? { agent_creation_policy: row.agent_creation_policy, automation_creation_policy: row.automation_creation_policy } : undefined,
        row.pending_join_request_count == null ? undefined : Number(row.pending_join_request_count),
      );
    });
  }

  async listSpaces(input: { requestId: string; principal: SpaceControlPrincipal; cursor?: string; limit?: number }): Promise<{
    spaces: Record<string, unknown>[]; cursor: string | null;
  }> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const principalId = bounded(input.principal.id, "principal.id");
    if (input.principal.kind !== "user") throw new SpaceControlError("forbidden", 403, "only users may list Spaces");
    const cursor = input.cursor ? bounded(input.cursor, "cursor", 512) : "";
    const limit = pageLimit(input.limit);
    const routes = await this.membershipDirectory.list({ requestId, operation: "space.list-directory" }, principalId, cursor, limit + 1);
    const page = routes.slice(0, limit);
    const byShard = new Map<string, typeof page>();
    for (const route of page) byShard.set(route.shardId, [...(byShard.get(route.shardId) ?? []), route]);
    const hydrated = (await Promise.all([...byShard.values()].map(async (group) => {
      const anchor = group[0]!;
      return this.transaction({
        statement: "single_read", requestId, operation: "space.list-shard",
        placement: { spaceId: anchor.spaceId, shardId: anchor.shardId, placementEpoch: anchor.placementEpoch },
      }, async (transaction) => {
        const rows = await queryRows<SpaceRow & {
          members_json: MemberRow[]; agent_creation_policy: string | null;
          automation_creation_policy: string | null; pending_join_request_count: number | null;
        }>(transaction, "space_list_shard_hydrated_v1", `WITH target_spaces AS (
              SELECT space.space_id, space.owner_user_id, space.name, space.metadata_json, space.created_at, space.updated_at
              FROM data.spaces space JOIN data.space_members member ON member.space_id = space.space_id
              WHERE member.user_id = $1 AND space.space_id = ANY($2::text[]) ORDER BY space.space_id LIMIT $3
            ),
            members_by_space AS (
              SELECT m.space_id, jsonb_agg(jsonb_build_object(
                  'space_id', m.space_id, 'user_id', m.user_id, 'role', m.role, 'email', m.email,
                  'display_name', m.display_name, 'created_at', m.created_at, 'profile_name', u.name,
                  'profile_handle', u.handle, 'profile_avatar_url', u.image, 'profile_bio', u.bio,
                  'profile_time_zone', u.time_zone, 'profile_version', u.profile_version
                ) ORDER BY m.user_id) AS members_json
              FROM data.space_members m LEFT JOIN control.auth_users u ON u.id = m.user_id
              WHERE m.space_id IN (SELECT space_id FROM target_spaces) GROUP BY m.space_id
            ),
            pending_by_space AS (
              SELECT member.space_id, COUNT(request.join_request_id)::int AS pending_join_request_count
              FROM data.space_members member
              LEFT JOIN data.space_join_requests request ON request.space_id = member.space_id AND request.status = 'pending'
              WHERE member.user_id = $1 AND member.role IN ('owner', 'admin') AND member.space_id IN (SELECT space_id FROM target_spaces)
              GROUP BY member.space_id
            )
            SELECT s.space_id, s.owner_user_id, s.name, s.metadata_json, s.created_at, s.updated_at,
              COALESCE(mb.members_json, '[]'::jsonb) AS members_json,
              p.agent_creation_policy, p.automation_creation_policy, pb.pending_join_request_count
            FROM target_spaces s
            LEFT JOIN members_by_space mb ON mb.space_id = s.space_id
            LEFT JOIN data.space_member_creation_policies p ON p.space_id = s.space_id
            LEFT JOIN pending_by_space pb ON pb.space_id = s.space_id
            ORDER BY s.space_id`, [principalId, group.map((route) => route.spaceId), group.length], group.length);
        return rows.map((row) => serializeSpace(
          row, Array.isArray(row.members_json) ? row.members_json : [],
          row.agent_creation_policy !== null || row.automation_creation_policy !== null
            ? { space_id: row.space_id, agent_creation_policy: row.agent_creation_policy, automation_creation_policy: row.automation_creation_policy } : undefined,
          row.pending_join_request_count == null ? undefined : Number(row.pending_join_request_count),
        ));
      });
    }))).flat();
    const bySpace = new Map(hydrated.map((space) => [String(space.id), space]));
    if (bySpace.size !== page.length) throw new SpaceControlError("space_directory_inconsistent", 503, "Space directory is inconsistent", true);
    return { spaces: page.map((route) => bySpace.get(route.spaceId)!), cursor: routes.length > limit ? page.at(-1)?.spaceId ?? null : null };
  }

  private async hydrateSpaces(transaction: DatabaseTransaction, spaces: readonly SpaceRow[], viewerUserId?: string): Promise<Record<string, unknown>[]> {
    if (spaces.length === 0) return [];
    const ids = spaces.map((space) => space.space_id);
    const members = await queryRows<MemberRow>(transaction, "space_members_hydrate_v2", `SELECT m.space_id, m.user_id, m.role, m.email, m.display_name, m.created_at,
          u.name AS profile_name, u.handle AS profile_handle, u.image AS profile_avatar_url,
          u.bio AS profile_bio, u.time_zone AS profile_time_zone, u.profile_version
        FROM data.space_members m LEFT JOIN control.auth_users u ON u.id = m.user_id
        WHERE m.space_id = ANY($1::text[]) ORDER BY m.space_id, m.user_id LIMIT 10000`, [ids], 10_000);
    const policies = await queryRows(transaction, "space_member_policies_hydrate_v2", `SELECT space_id, agent_creation_policy, automation_creation_policy FROM data.space_member_creation_policies WHERE space_id = ANY($1::text[]) LIMIT 200`, [ids], 200);
    const pendingCounts = viewerUserId ? await queryRows<QueryResultRow & { space_id: string; pending_join_request_count: string | number }>(transaction, "space_join_request_counts_hydrate_v1", `SELECT member.space_id, COUNT(request.join_request_id) AS pending_join_request_count
        FROM data.space_members member
        LEFT JOIN data.space_join_requests request ON request.space_id = member.space_id AND request.status = 'pending'
        WHERE member.user_id = $1 AND member.role IN ('owner','admin') AND member.space_id = ANY($2::text[])
        GROUP BY member.space_id ORDER BY member.space_id LIMIT $3`, [viewerUserId, ids, ids.length], ids.length) : [];
    const pendingCountBySpace = new Map(pendingCounts.map((row) => [row.space_id, Number(row.pending_join_request_count)]));
    return spaces.map((space) => serializeSpace(
      space, members.filter((m) => m.space_id === space.space_id),
      policies.find((p) => p.space_id === space.space_id), pendingCountBySpace.get(space.space_id),
    ));
  }

  async createChannel(input: CreatePostgresChannel): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const commandId = bounded(input.commandId, "commandId");
    const channelId = bounded(input.channelId, "channelId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const name = bounded(input.name, "name");
    const principalId = bounded(input.principal.id, "principal.id");
    if (input.principal.kind !== "user") throw new SpaceControlError("forbidden", 403, "only a Space member may create a channel");
    if (input.metadata?.kind === "direct") throw new SpaceControlError("direct_conversation_retired", 400, "direct conversations are retired");
    const requestedMetadata = input.metadata;
    const creatorAgentInstanceId = input.creatorAgentInstanceId === undefined ? undefined : bounded(input.creatorAgentInstanceId, "creatorAgentInstanceId");
    const requestDigest = await digest({
      commandId, channelId, spaceId, parentChannelId: null, name, mode: input.mode,
      principal: input.principal, metadata: requestedMetadata ?? null,
      threadRootAuthority: null, threadRootPayloadBundleBase64: null,
      ...(creatorAgentInstanceId ? { creatorAgentInstanceId } : {}),
    });
    const placement = await this.placement(requestId, "channel.create", spaceId);
    const result = await this.inSpace(requestId, "channel.create", placement, async (transaction) => {
      const replay = await idempotentReplay(transaction, spaceId, commandId, "create-channel", requestDigest);
      if (replay) return replay;
      const check = await queryOne<QueryResultRow & { role: string; space_id: string | null; channel_exists: boolean }>(transaction, "channel_create_checks_v2", `SELECT m.role, s.space_id, EXISTS (SELECT 1 FROM data.channels WHERE channel_id = $3) AS channel_exists
          FROM data.space_members m LEFT JOIN data.spaces s ON s.space_id = m.space_id
          WHERE m.space_id = $1 AND m.user_id = $2 LIMIT 1`, [spaceId, principalId, channelId]);
      const checkDec = decideCreateChannelChecks(
        Boolean(check), Boolean(check?.space_id), Boolean(check?.channel_exists),
        check?.role, requestedMetadata ? JSON.stringify(requestedMetadata) : undefined, principalId,
      );
      throwGate(checkDec);
      const metadata = JSON.parse(checkDec.metadata_json) as Record<string, unknown>;
      const initialPublicId = generatePublicShareId();
      const now = new Date().toISOString();
      const inserted = await queryRows<QueryResultRow & { channel_id: string; search_rank_sequence: string; public_id: string | null }>(transaction, "channel_create_v6", `WITH created AS (
            INSERT INTO data.channels
              (channel_id, space_id, name, name_key, mode, public_id, search_rank_sequence, version, metadata_json, created_at, updated_at, activity_at)
            VALUES ($1, $2, $3, $4, $5, $6, 'pg:' || lpad(nextval('data.search_rank_sequence_v1')::text, 20, '0'), 1, $7::jsonb, $8, $8, $8)
            ON CONFLICT DO NOTHING RETURNING space_id, channel_id, created_at, search_rank_sequence, public_id
          ), document_head AS (
            INSERT INTO data.channel_documents (space_id, channel_id, storage_mode, content_revision, cutover_revision, cutover_at, updated_at)
            SELECT space_id, channel_id, 'document', 0, 0, created_at, created_at FROM created
          )
          SELECT channel_id, search_rank_sequence, public_id FROM created`, [channelId, spaceId, name, channelNameStorageKey(name, channelId), input.mode, initialPublicId, JSON.stringify(metadata), now], 1);
      if (!inserted[0]) throw new SpaceControlError("channel_exists", 409, "channel id already exists");
      await execQuery(transaction, "channel_space_directory_create_v1", `INSERT INTO control.channel_space_directory (channel_id, space_id, updated_at) VALUES ($1, $2, $3)`, [channelId, spaceId, now]);
      if (input.mode === "closed") {
        await execQuery(transaction, "channel_access_create_v1", `INSERT INTO data.channel_access (space_id, channel_id, subject_kind, subject_id, grant_version, created_at, updated_at)
            VALUES ($1, $2, $3, $4, 1, $5, $5)`, [spaceId, channelId, "user", principalId, now]);
        if (creatorAgentInstanceId) {
          const granted = await queryRows(transaction, "channel_access_create_agent_v1", `INSERT INTO data.channel_access (space_id, channel_id, subject_kind, subject_id, grant_version, created_at, updated_at)
              SELECT $1, $2, 'agent', i.instance_id, 1, $5, $5 FROM data.instances i
              JOIN data.runs r ON r.run_id=i.run_id
              JOIN data.run_agent_registrations b ON b.run_id=r.run_id AND b.space_id=$1
              WHERE i.instance_id=$3 AND r.owner_user_id=$4 AND r.status IN ('starting','running') RETURNING subject_id`, [spaceId, channelId, creatorAgentInstanceId, principalId, now], 1);
          if (!granted[0]) throw new SpaceControlError("forbidden", 403, "the creating Agent Instance is not a live Run of this owner in this Space");
        }
      }
      const commitSequence = await requiredControlHead(transaction, { name: "space_control_head_advance_v1", spaceId, at: now });
      const channelRow: ChannelRow = {
        channel_id: channelId, space_id: spaceId, name, mode: input.mode,
        public_id: inserted[0].public_id ?? initialPublicId, public_slug: null,
        metadata_json: metadata, version: 1, created_at: now, updated_at: now,
      };
      const visibleHumanIds = input.mode === "closed" ? await this.visibleHumanIds(transaction, channelRow) : [];
      const result: Record<string, unknown> = {
        id: channelId, spaceId, parentChannelId: null, name, mode: input.mode,
        ...(requestedMetadata ? { metadata: requestedMetadata } : {}),
        version: 1, searchRankSeq: inserted[0].search_rank_sequence, changeSeq: commitSequence,
        createdAt: now, updatedAt: now, channel: serializeChannel(channelRow, visibleHumanIds),
      };
      await commitSpaceCommand(transaction, {
        name: "channel_create_outbox_v1", spaceId, commitSequence, aggregateKind: "channel",
        aggregateId: channelId, commandId, commandKind: "create-channel", requestDigest, result, at: now,
      });
      return result;
    });
    await this.channelDirectory.publish({ requestId, operation: "channel.directory-publish" }, {
      channelId, spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch,
      entityVersion: 1, state: "active", updatedAt: typeof result.updatedAt === "string" ? result.updatedAt : new Date().toISOString(),
    });
    if (typeof this.database?.transaction === "function") {
      const createdChannel = result.channel as Record<string, unknown> | undefined;
      const preferredPublicId = typeof createdChannel?.publicId === "string" ? createdChannel.publicId : null;
      const ensuredPublicId = await this.publicShareRoutes.ensureRoute(
        { requestId, operation: "channel.public_route.ensure" },
        { kind: "channel", spaceId, targetId: channelId, preferredPublicId },
      );
      if (ensuredPublicId !== preferredPublicId) {
        await writeWithCommitCheck(this.database, {
          requestId, operation: "channel.public_id.sync",
          placement: { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
        }, async (transaction, confirmWith) => {
          await execQuery(transaction, "channel_create_public_id_sync_v1", "UPDATE data.channels SET public_id = $3 WHERE space_id = $1 AND channel_id = $2", [spaceId, channelId, ensuredPublicId]);
          confirmWith({
            name: "channel_create_public_id_sync_confirm_v1",
            text: `SELECT EXISTS (SELECT 1 FROM data.channels WHERE space_id = $1 AND channel_id = $2 AND public_id = $3) AS confirmed`,
            values: [spaceId, channelId, ensuredPublicId], maxRows: 1,
          });
        });
        if (createdChannel) createdChannel.publicId = ensuredPublicId;
      }
    }
    return result;
  }

  async listLiveAgentPresence(input: { requestId: string; spaceId: string; principal: SpaceControlPrincipal }) {
    const { requestId, spaceId } = principalScope(input);
    return this.inSpaceSingleRead(requestId, "channel.live-agents", spaceId, (transaction) =>
      loadVisibleLiveAgentPresence(transaction, spaceId, input.principal));
  }

  async getChannel(input: {
    requestId: string; channelId: string; spaceId: string; principal: SpaceControlPrincipal;
    operation?: `channel.get${string}`; knownInstanceIds?: readonly string[];
  }): Promise<Record<string, unknown>> {
    const { requestId, spaceId, principalId } = principalScope(input);
    const channelId = bounded(input.channelId, "channelId");
    const operation = input.operation ?? "channel.get";
    const placement = await this.placement(requestId, operation, spaceId);
    let result: { channel: Record<string, unknown>; canWrite: boolean; canRead: boolean; openChannelHumanMemberIdsBySpace: Record<string, string[]> };
    const session = this.database.openSession();
    try {
      const transaction = singleReadStatements(session, { requestId, operation, placement });
      const rows = await queryRows<ChannelRow>(transaction, "channel_get_v8", `SELECT c.channel_id,c.space_id,c.name,c.mode,c.public_id,c.public_slug,c.published_at,
            c.metadata_json,c.version,c.created_at,c.updated_at, s.owner_user_id AS created_by_fallback,
            COALESCE((SELECT counter.content_revision FROM data.channel_content_counters counter
              WHERE counter.space_id=c.space_id AND counter.channel_id=c.channel_id),0) AS content_revision,
            (${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c", principalKindSql: "$3", principalIdSql: "$4" })}) AS can_read,
            (${channelCapabilityPredicate({ capability: "message_active_command_preflight", channelAlias: "c", principalKindSql: "$3", principalIdSql: "$4" })}) AS can_write
          FROM data.channels c JOIN data.spaces s ON s.space_id=c.space_id
          WHERE c.space_id=$1 AND c.channel_id=$2
            AND ${channelCapabilityPredicate({ capability: "catalog_read", channelAlias: "c", principalKindSql: "$3", principalIdSql: "$4" })} LIMIT 1`, [spaceId, channelId, input.principal.kind, principalId], 1);
      const row = rows[0];
      if (!row) throw new SpaceControlError("channel_not_found", 404, "Channel not found");
      const instances = await readChannelInstances(transaction, spaceId, [channelId], input.knownInstanceIds);
      const channel = withChannelInstanceRecords(
        serializeChannel(row, row.mode === "closed" ? await this.visibleHumanIds(transaction, row) : [], instances.memberPresence.get(channelId)),
        instances, channelId,
      );
      result = {
        channel, canRead: row.can_read === true, canWrite: row.can_write === true,
        openChannelHumanMemberIdsBySpace: await openChannelHumanMemberIdsBySpace(transaction, spaceId, [row], "open_channel_space_members_v1"),
      };
    } finally {
      await session.close();
    }
    if (!result.channel.publicId && typeof this.database?.transaction === "function") {
      try {
        const minted = await this.publicShareRoutes.ensureRoute({ requestId, operation: "channel.public_id.ensure" }, { kind: "channel", spaceId, targetId: channelId });
        const persisted = await retryTransactionBeforeCommit(this.database, {
          requestId, operation: "channel.public_id.persist",
          placement: { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
        }, async (tx) => {
          const updated = await queryRows<QueryResultRow & { public_id: string | null }>(tx, "channel_public_id_persist_v1", `UPDATE data.channels SET public_id = COALESCE(public_id, $3) WHERE space_id = $1 AND channel_id = $2 RETURNING public_id`, [spaceId, channelId, minted], 1);
          return updated[0]?.public_id ?? null;
        });
        await this.publicShareRoutes.reconcilePersistedRoutes({ requestId, operation: "channel.public_route" }, {
          kind: "channel", spaceId, minted: new Map([[channelId, minted]]), persisted: persisted ? new Map([[channelId, persisted]]) : new Map(),
        });
        if (persisted) result.channel.publicId = persisted;
      } catch { /* Non-fatal fallback */ }
    }
    return result;
  }

  async metadataHistory(input: {
    requestId: string; spaceId: string; channelId: string; principal: SpaceControlPrincipal;
    beforeRevision?: number; revision?: number; limit?: number;
  }) {
    const { requestId, spaceId, principalId } = principalScope(input);
    const limit = input.limit ?? 20;
    throwGate(validateMetadataHistoryBounds(input.beforeRevision !== undefined, input.beforeRevision ?? 0, input.revision !== undefined, input.revision ?? 0, limit));
    return this.inSpaceSingleRead(requestId, "channel.metadata-history", spaceId, async (tx) => {
      const rows = await queryRows<QueryResultRow & { __channel_metadata_json: Record<string, unknown> | null; revision: string | number | null }>(tx, "channel_metadata_history_read_v2", `WITH visible_channel AS (
            SELECT c.channel_id, c.metadata_json FROM data.channels c
            WHERE c.space_id=$1 AND c.channel_id=$2
              AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c", principalKindSql: "$3", principalIdSql: "$4" })} LIMIT 1
          )
          SELECT v.metadata_json AS __channel_metadata_json, r.*
          FROM visible_channel v
          LEFT JOIN LATERAL (
            SELECT * FROM data.channel_metadata_revisions
            WHERE channel_id=v.channel_id AND ($5::bigint IS NULL OR revision<$5) AND ($6::bigint IS NULL OR revision=$6)
            ORDER BY revision DESC LIMIT $7
          ) r ON TRUE ORDER BY r.revision DESC NULLS LAST`, [spaceId, input.channelId, input.principal.kind, principalId, input.beforeRevision ?? null, input.revision ?? null, limit + 1], limit + 1);
      if (!rows[0]) throw new SpaceControlError("channel_not_found", 404, "Channel not found");
      const revisions = rows.flatMap(({ __channel_metadata_json: _meta, ...row }) => (row.revision === null ? [] : [row]));
      return { currentRevision: metadataRevision(rows[0].__channel_metadata_json), revisions: revisions.slice(0, limit), hasMore: revisions.length > limit };
    });
  }

  async resolveChannelSpaceRoute(input: { requestId: string; channelId: string; operation?: `channel.resolve-space${string}`; fresh?: boolean }): Promise<ChannelSpaceRoute> {
    const route = await this.channelDirectory.resolve(
      { requestId: bounded(input.requestId, "requestId", 200), operation: input.operation ?? "channel.resolve-space" },
      bounded(input.channelId, "channelId"), input.fresh ? { fresh: true } : undefined,
    );
    if (!route) throw new SpaceControlError("channel_not_found", 404, "Channel not found");
    return route;
  }

  async resolveChannelSpaceId(input: { requestId: string; channelId: string; operation?: `channel.resolve-space${string}`; fresh?: boolean }): Promise<string> {
    return (await this.resolveChannelSpaceRoute(input)).spaceId;
  }

  async resolveChannelSpacePlacement(input: { requestId: string; channelId: string; fresh?: boolean }): Promise<{ spaceId: string; placement: SpacePlacement }> {
    const resolved = await this.channelDirectory.resolveWithPlacement(
      { requestId: bounded(input.requestId, "requestId", 200), operation: "channel.resolve-space" },
      bounded(input.channelId, "channelId"), input.fresh ? { fresh: true } : undefined,
    );
    if (!resolved) throw new SpaceControlError("channel_not_found", 404, "Channel not found");
    if (!resolved.placement) throw new DatabaseContractError("Space placement is unavailable");
    return { spaceId: resolved.route.spaceId, placement: resolved.placement };
  }

  async mutateMembership(input: PostgresMembershipMutation): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const commandId = bounded(input.commandId, "commandId");
    const actorUserId = bounded(input.actorUserId, "actorUserId");
    const at = iso(input.at);
    requireExpectedVersion(input.expectedVersion, 0);
    const channelId = "channelId" in input ? bounded(input.channelId, "channelId") : null;
    const spaceId = "spaceId" in input ? bounded(input.spaceId, "spaceId") : await this.resolveChannelSpaceId({ requestId, channelId: channelId! });
    const requestDigest = await digest(input);
    const placement = await this.placement(requestId, `membership.${input.kind}`, spaceId);
    const result = await this.inSpace(requestId, `membership.${input.kind}`, placement, async (transaction) => {
      const replay = await idempotentReplay(transaction, spaceId, commandId, input.kind, requestDigest);
      if (replay) return replay;

      let entityId: string;
      let entityVersion: number;
      let projectionMutations: Record<string, unknown>[];
      let recipientChanges: Record<string, unknown>[];
      let stoppedProgramChannels: string[] = [];

      if (input.kind === "space_member_put" || input.kind === "space_member_remove") {
        const userId = bounded(input.userId, "userId");
        if (input.kind !== "space_member_remove" || actorUserId !== userId) {
          await requireSpaceAdmin(transaction, "space_membership_admin_v1", spaceId, actorUserId);
        }
        const current = await queryOne<QueryResultRow & { role: string; version: string | number }>(transaction, "space_membership_lock_v1", `SELECT role, version FROM data.space_members WHERE space_id = $1 AND user_id = $2 FOR UPDATE`, [spaceId, userId]);
        const dec = decideSpaceMemberMutation(
          input.kind, actorUserId, userId, input.expectedVersion !== undefined, input.expectedVersion ?? 0,
          Boolean(current), current?.role, current ? Number(current.version) : 0,
          current ? readsOnly(current.role) : true, input.kind === "space_member_put" ? readsOnly(input.role) : true,
        );
        throwGate(dec);
        entityVersion = dec.entity_version;
        if (input.kind === "space_member_put") {
          if (dec.needs_seat_admission) rejectBilling(await this.billing.seatAdmission(transaction, { spaceId, now: at }));
          const email = input.email === undefined ? null : bounded(input.email, "email", 320);
          const displayName = input.name === undefined ? null : bounded(input.name, "name", 200);
          const avatarUrl = input.avatarUrl === undefined ? null : bounded(input.avatarUrl, "avatarUrl", 2048);
          if (current) {
            const updated = await queryRows(transaction, "space_membership_update_v1", `UPDATE data.space_members SET role = $3, email = COALESCE($4, email), display_name = COALESCE($5, display_name),
                  avatar_url = COALESCE($6, avatar_url), version = $7, updated_at = $8
                WHERE space_id = $1 AND user_id = $2 AND version = $9 RETURNING user_id`, [spaceId, userId, input.role, email, displayName, avatarUrl, entityVersion, at, dec.expected_version], 1);
            if (!updated[0]) throw new SpaceControlError("conflict", 409, "membership changed");
          } else {
            await insertSpaceMember(transaction, {
              name: "space_membership_insert_v1", spaceId, userId, role: input.role, version: 1,
              email, displayName, avatarUrl, createdAt: at, updatedAt: at,
            });
          }
          await execQuery(transaction, "user_space_membership_upsert_v1", `INSERT INTO control.user_space_memberships (user_id,space_id,role,membership_version,updated_at)
              VALUES ($1,$2,$3,$4,$5) ON CONFLICT (user_id,space_id) DO UPDATE SET role = EXCLUDED.role,
              membership_version = EXCLUDED.membership_version, updated_at = EXCLUDED.updated_at`, [userId, spaceId, input.role, entityVersion, at]);
        } else {
          await execQuery(transaction, "space_membership_locale_remove_v1", "DELETE FROM data.user_space_locale_preferences WHERE space_id = $1 AND user_id = $2", [spaceId, userId]);
          const removed = await queryRows(transaction, "space_membership_remove_v1", `DELETE FROM data.space_members WHERE space_id = $1 AND user_id = $2 AND version = $3 RETURNING user_id`, [spaceId, userId, dec.expected_version], 1);
          if (!removed[0]) throw new SpaceControlError("conflict", 409, "membership changed");
          await execQuery(transaction, "user_space_membership_remove_v1", "DELETE FROM control.user_space_memberships WHERE user_id = $1 AND space_id = $2", [userId, spaceId]);
          const stoppedPrograms = await queryRows<QueryResultRow & { channel_id: string }>(transaction, "space_membership_stop_norn_programs_v2", `UPDATE data.norn_programs SET stop_reason = $3, updated_at = clock_timestamp()
              WHERE space_id = $1 AND authority_user_id = $2 AND state = 'running' AND (stop_reason IS NULL OR stop_reason = $4) RETURNING channel_id`, [spaceId, userId, NORN_AUTHORITY_LEFT_SPACE, NORN_REMOVED_FROM_PAGE], 1_000);
          stoppedProgramChannels = [...new Set(stoppedPrograms.map((row) => String(row.channel_id)))];
        }
        recipientChanges = [{ userId, visibilityScopeId: `space:${spaceId}`, change: dec.change_kind }];
        const spaces = await queryRows<QueryResultRow & { version: string | number }>(transaction, "space_membership_space_advance_v1", `UPDATE data.spaces SET version = version + 1, updated_at = $2 WHERE space_id = $1 RETURNING version`, [spaceId, at], 1);
        if (!spaces[0]) throw new SpaceControlError("not_found", 404, "Space not found");
        projectionMutations = [{ entityKind: "space", entityId: spaceId, entityVersion: Number(spaces[0].version), visibilityScopeId: `space:${spaceId}`, operation: "upsert" }];
        entityId = `${spaceId}:${userId}`;
      } else {
        const subjectId = bounded(input.subjectId, "subjectId");
        const channel = await queryOne<ChannelRow>(transaction, "channel_access_channel_lock_v2", `SELECT channel_id,space_id,name,mode,metadata_json,version,search_rank_sequence,created_at,updated_at
            FROM data.channels WHERE channel_id = $1 FOR UPDATE`, [channelId]);
        const actorRole = channel ? (await queryOne<QueryResultRow & { role: string }>(transaction, "channel_access_actor_v1", "SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1", [spaceId, actorUserId]))?.role : undefined;
        const canQuerySubject = Boolean(channel && actorRole && channel.mode === "closed" &&
          (["owner", "admin"].includes(actorRole) || (input.kind === "channel_access_remove" && input.subjectKind === "user" && subjectId === actorUserId)));
        const hasSubject = canQuerySubject ? Boolean(await queryOne(transaction, "channel_access_subject_v2", input.subjectKind === "user"
            ? "SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1"
            : `SELECT 1 AS present WHERE ${agentInSpacePredicate("$1", "$2")}`, [spaceId, subjectId])) : false;
        const grant = hasSubject ? await queryOne<QueryResultRow & { grant_version: string | number }>(transaction, "channel_access_lock_v1", `SELECT grant_version FROM data.channel_access WHERE space_id = $1 AND channel_id = $2 AND subject_kind = $3 AND subject_id = $4 FOR UPDATE`, [spaceId, channelId, input.subjectKind, subjectId]) : undefined;
        const dec = decideChannelAccessMutation(
          input.kind, actorUserId, input.subjectKind, subjectId, Boolean(channel), channel?.mode, actorRole,
          hasSubject, Boolean(grant), grant ? Number(grant.grant_version) : 0,
          input.expectedVersion !== undefined, input.expectedVersion ?? 0,
        );
        throwGate(dec);
        entityVersion = dec.entity_version;
        if (input.kind === "channel_access_put") {
          if (grant) {
            await execQuery(transaction, "channel_access_update_v1", `UPDATE data.channel_access SET grant_version = $5, updated_at = $6
                WHERE space_id = $1 AND channel_id = $2 AND subject_kind = $3 AND subject_id = $4`, [spaceId, channelId, input.subjectKind, subjectId, entityVersion, at]);
          } else {
            await execQuery(transaction, "channel_access_insert_v1", `INSERT INTO data.channel_access (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at)
                VALUES ($1,$2,$3,$4,1,$5,$5)`, [spaceId, channelId, input.subjectKind, subjectId, at]);
          }
        } else {
          await execQuery(transaction, "channel_access_remove_v1", `DELETE FROM data.channel_access WHERE space_id = $1 AND channel_id = $2
              AND subject_kind = $3 AND subject_id = $4 AND grant_version = $5`, [spaceId, channelId, input.subjectKind, subjectId, dec.expected_version]);
        }
        const updated = await queryRows<QueryResultRow & { version: string | number }>(transaction, "channel_access_channel_advance_v1", `UPDATE data.channels SET version = version + 1, updated_at = $2,
            activity_at=GREATEST(COALESCE(activity_at,updated_at),$2::timestamptz) WHERE channel_id = $1 RETURNING version`, [channelId, at], 1);
        projectionMutations = [projectionMutation(channel!, Number(updated[0]!.version), "upsert")];
        recipientChanges = input.subjectKind === "user" ? [{ userId: subjectId, visibilityScopeId: `channel:${channelId}`, change: dec.change_kind }] : [];
        entityId = `${channelId}:${input.subjectKind}:${subjectId}`;
      }

      const commitSequence = await requiredControlHead(transaction, { name: "membership_head_advance_v1", spaceId, at });
      const result: Record<string, unknown> = {
        commandId, kind: input.kind, entityId, entityVersion, reused: false,
        projectionMutations, recipientChanges, ...(stoppedProgramChannels.length ? { stoppedProgramChannels } : {}),
      };
      await commitSpaceCommand(transaction, {
        name: "membership_outbox_v1", spaceId, commitSequence, aggregateKind: "membership", aggregateId: entityId,
        commandId, commandKind: input.kind, requestDigest, result, at,
      });
      return result;
    });
    if (input.kind === "space_member_put" || input.kind === "space_member_remove") {
      await this.publishCurrentMembershipRoute(requestId, placement, bounded(input.userId, "userId"));
    }
    return result;
  }

  async createSpaceInvite(input: CreatePostgresSpaceInvite): Promise<Record<string, unknown>> {
    const { requestId, commandId, actorUserId, spaceId } = actorCommand(input);
    throwGate(validateSpaceInviteLimits(input.expiresInHours !== undefined, input.expiresInHours ?? 0, input.maxUses !== null, input.maxUses ?? 0));
    const requestDigest = await digest(input);
    const now = new Date().toISOString();
    const placement = await this.placement(requestId, "space-invite.create", spaceId);
    const result = await this.inSpace(requestId, "space-invite.create", placement, async (transaction) => {
      const replay = await idempotentReplay(transaction, spaceId, commandId, "create-space-invite", requestDigest);
      if (replay) return replay;
      const space = await queryOne<QueryResultRow & { name: string; owner_user_id: string }>(transaction, "space_invite_space_v2", "SELECT name, owner_user_id FROM data.spaces WHERE space_id = $1 LIMIT 1", [spaceId]);
      if (!space) throw new SpaceControlError("space_not_found", 404, "Space not found");
      if (!input.admin) await requireSpaceAdmin(transaction, "space_invite_admin_v1", spaceId, actorUserId);
      const token = `${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`;
      const tokenHash = await sha256Hex(token);
      const inviteId = crypto.randomUUID();
      const createdBy = input.admin ? space.owner_user_id : actorUserId;
      const expiresAt = input.expiresInHours ? new Date(Date.parse(now) + input.expiresInHours * 60 * 60_000).toISOString() : null;
      await execQuery(transaction, "space_invite_insert_v1", `INSERT INTO data.space_invites
          (invite_id,token_hash,space_id,role,created_by_user_id,status,accepted_by_user_id,
           version,max_uses,use_count,requires_approval,created_at,expires_at,accepted_at)
          VALUES ($1,$2,$3,$4,$5,'active',NULL,1,$6,0,$7,$8,$9,NULL)`, [inviteId, tokenHash, spaceId, input.role, createdBy, input.maxUses, input.requiresApproval, now, expiresAt]);
      const commitSequence = await requiredControlHead(transaction, { name: "space_invite_head_advance_v1", spaceId, at: now });
      const result: Record<string, unknown> = {
        invite: {
          token, spaceId, spaceName: space.name, role: input.role, createdBy, createdAt: now,
          maxUses: input.maxUses, useCount: 0, requiresApproval: input.requiresApproval, ...(expiresAt ? { expiresAt } : {}),
        },
      };
      await commitSpaceCommand(transaction, {
        name: "space_invite_outbox_v1", spaceId, commitSequence, aggregateKind: "space-invite", aggregateId: inviteId,
        payload: { inviteId, spaceId, role: input.role, createdBy, expiresAt, maxUses: input.maxUses, requiresApproval: input.requiresApproval },
        commandId, commandKind: "create-space-invite", requestDigest, result, at: now,
      });
      return result;
    });
    const invite = result.invite && typeof result.invite === "object" ? result.invite as Record<string, unknown> : null;
    if (typeof invite?.token !== "string") {
      throw new SpaceControlError("entity_directory_source_incomplete", 503, "Entity directory source is incomplete", true);
    }
    await this.publishInviteRoute(requestId, placement, await sha256Hex(invite.token));
    return result;
  }

  private async inviteSpace(requestId: string, tokenHash: string, operation: string, name: string) {
    const route = await this.entityDirectory.resolve({ requestId, operation }, "space-invite", tokenHash);
    if (route) return route.spaceId;
    const legacy = await this.database.transaction({ requestId, operation: `${operation}-legacy`, statement: "single_read" },
      (tx) => queryRows<QueryResultRow & { space_id: string }>(tx, name, "SELECT space_id FROM data.space_invites WHERE token_hash = $1 LIMIT 1", [tokenHash], 1));
    return legacy[0]?.space_id;
  }

  async getSpaceInvite(input: { requestId: string; tokenHash: string }): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const tokenHash = bounded(input.tokenHash, "tokenHash", 64);
    if (!isFullSha256Hex(tokenHash)) throw new SpaceControlError("invalid_request", 400, "tokenHash is invalid");
    const spaceId = await this.inviteSpace(requestId, tokenHash, "space-invite.locate", "space_invite_locate_legacy_v1");
    if (!spaceId) throw new SpaceControlError("invite_not_found", 404, "Invite not found or expired");
    return this.inSpaceSingleRead(requestId, "space-invite.get", spaceId, async (transaction) => {
      const row = await queryOne<QueryResultRow>(transaction, "space_invite_get_v1", `SELECT i.*, s.name AS space_name FROM data.space_invites i
          JOIN data.spaces s ON s.space_id = i.space_id
          WHERE i.token_hash = $1 AND i.status = 'active' AND (i.expires_at IS NULL OR i.expires_at > clock_timestamp()) LIMIT 1`, [tokenHash]);
      if (!row) throw new SpaceControlError("invite_not_found", 404, "Invite not found or expired");
      return {
        invite: {
          spaceId: row.space_id, spaceName: row.space_name, role: row.role,
          createdBy: row.created_by_user_id, createdAt: iso(row.created_at as Date | string),
          maxUses: row.max_uses === null ? null : Number(row.max_uses),
          useCount: Number(row.use_count), requiresApproval: row.requires_approval === true,
          ...(row.expires_at ? { expiresAt: iso(row.expires_at as Date | string) } : {}),
        },
      };
    });
  }

  async acceptSpaceInvite(input: {
    requestId: string; commandId: string; tokenHash: string; actorUserId: string;
    email?: string; name?: string; avatarUrl?: string;
  }): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const commandId = bounded(input.commandId, "commandId");
    const tokenHash = bounded(input.tokenHash, "tokenHash", 64);
    const actorUserId = bounded(input.actorUserId, "actorUserId");
    if (!isFullSha256Hex(tokenHash)) throw new SpaceControlError("invalid_request", 400, "tokenHash is invalid");
    const spaceId = await this.inviteSpace(requestId, tokenHash, "space-invite.locate-for-accept", "space_invite_accept_locate_legacy_v1");
    if (!spaceId) throw new SpaceControlError("invite_not_found", 404, "Invite not found");
    const requestDigest = await digest(input);
    const now = new Date().toISOString();
    const placement = await this.placement(requestId, "space-invite.accept", spaceId);
    const result = await this.inSpace(requestId, "space-invite.accept", placement, async (transaction) => {
      const replay = await idempotentReplay(transaction, spaceId, commandId, "accept-space-invite", requestDigest);
      if (replay) return replay;
      const invite = await queryOne<QueryResultRow>(transaction, "space_invite_accept_lock_v1", "SELECT * FROM data.space_invites WHERE token_hash = $1 FOR UPDATE", [tokenHash]);
      if (!invite) throw new SpaceControlError("invite_not_found", 404, "Invite not found");
      const expiresAtMs = invite.expires_at ? new Date(invite.expires_at as Date | string).getTime() : 0;
      const maxUses = invite.max_uses === null ? null : Number(invite.max_uses);
      const useCount = Number(invite.use_count ?? 0);
      // Pre-check invite expiry/exhaustion before locking space_members.
      throwGate(decideAcceptSpaceInvite(
        String(invite.status), Boolean(invite.expires_at), expiresAtMs, Date.parse(now),
        maxUses !== null, maxUses ?? 0, useCount,
        invite.accepted_by_user_id ? String(invite.accepted_by_user_id) : undefined,
        actorUserId, false, true, false,
      ));
      const member = await queryOne<QueryResultRow & { role: string; version: string | number }>(transaction, "space_invite_accept_member_lock_v1", `SELECT role, version FROM data.space_members WHERE space_id = $1 AND user_id = $2 FOR UPDATE`, [spaceId, actorUserId]);
      const dec = decideAcceptSpaceInvite(
        String(invite.status), Boolean(invite.expires_at), expiresAtMs, Date.parse(now),
        maxUses !== null, maxUses ?? 0, useCount,
        invite.accepted_by_user_id ? String(invite.accepted_by_user_id) : undefined,
        actorUserId, invite.requires_approval === true, Boolean(member),
        input.email !== undefined || input.name !== undefined || input.avatarUrl !== undefined,
      );
      throwGate(dec);
      let result: Record<string, unknown>;
      if (dec.decision === "join_request") {
        const joinRequestId = `join:${spaceId}:${actorUserId}`.slice(0, 300);
        await execQuery(transaction, "space_join_request_upsert_v1", `INSERT INTO data.space_join_requests
            (join_request_id,space_id,invite_id,user_id,role,status,email,display_name,avatar_url,decided_by_user_id,version,created_at,decided_at)
            VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8,NULL,1,$9,NULL)
            ON CONFLICT (join_request_id) DO UPDATE SET invite_id = EXCLUDED.invite_id,
              role = EXCLUDED.role, status = 'pending', email = EXCLUDED.email, display_name = EXCLUDED.display_name,
              avatar_url = EXCLUDED.avatar_url, decided_by_user_id = NULL, decided_at = NULL,
              version = data.space_join_requests.version + 1, created_at = EXCLUDED.created_at`, [joinRequestId, spaceId, invite.invite_id, actorUserId, invite.role, input.email ?? null, input.name ?? null, input.avatarUrl ?? null, now]);
        result = { joinRequest: { id: joinRequestId, spaceId, status: "pending" } };
      } else {
        if (dec.decision === "join_member") {
          await this.assertPostgresSeatAdmission(transaction, spaceId, String(invite.role), now);
          await insertSpaceMember(transaction, {
            name: "space_invite_accept_member_insert_v1", spaceId, userId: actorUserId, role: invite.role, version: 1,
            email: input.email ?? null, displayName: input.name ?? null, avatarUrl: input.avatarUrl ?? null, createdAt: now, updatedAt: now,
          });
          await execQuery(transaction, "space_invite_accept_directory_insert_v1", `INSERT INTO control.user_space_memberships (user_id,space_id,role,membership_version,updated_at)
              VALUES ($1,$2,$3,1,$4) ON CONFLICT (user_id,space_id) DO UPDATE SET role = EXCLUDED.role,
              membership_version = EXCLUDED.membership_version, updated_at = EXCLUDED.updated_at`, [actorUserId, spaceId, invite.role, now]);
        } else if (dec.decision === "update_profile") {
          await execQuery(transaction, "space_invite_accept_member_profile_v1", `UPDATE data.space_members SET email = COALESCE($3,email), display_name = COALESCE($4,display_name),
                avatar_url = COALESCE($5,avatar_url), version = version + 1, updated_at = $6
              WHERE space_id = $1 AND user_id = $2`, [spaceId, actorUserId, input.email ?? null, input.name ?? null, input.avatarUrl ?? null, now]);
        }
        if (dec.decision !== "noop_member") {
          await execQuery(transaction, "space_invite_accept_space_advance_v1", "UPDATE data.spaces SET version = version + 1, updated_at = $2 WHERE space_id = $1", [spaceId, now]);
        }
        await execQuery(transaction, "space_invite_accept_advance_v1", `UPDATE data.space_invites SET status = $2, use_count = $3, accepted_by_user_id = $4, accepted_at = $5, version = version + 1
            WHERE invite_id = $1 AND version = $6`, [invite.invite_id, dec.next_status, dec.next_use_count, actorUserId, now, invite.version]);
        const spaces = await queryRows<SpaceRow>(transaction, "space_invite_accept_space_read_v2", `SELECT space_id,owner_user_id,name,metadata_json,created_at,updated_at FROM data.spaces WHERE space_id = $1 LIMIT 1`, [spaceId], 1);
        result = { space: (await this.hydrateSpaces(transaction, spaces, actorUserId))[0]! };
      }
      const commitSequence = await requiredControlHead(transaction, { name: "space_invite_accept_head_v1", spaceId, at: now });
      await commitSpaceCommand(transaction, {
        name: "space_invite_accept_outbox_v1", spaceId, commitSequence, aggregateKind: "space-invite",
        aggregateId: invite.invite_id, commandId, commandKind: "accept-space-invite", requestDigest, result, at: now,
      });
      return result;
    });
    await this.publishInviteRoute(requestId, placement, tokenHash);
    await this.publishJoinRoutes(requestId, placement, result, actorUserId);
    return result;
  }

  private async publishJoinRoutes(requestId: string, placement: SpacePlacement, result: Record<string, unknown>, actorUserId: string): Promise<void> {
    const joinRequest = result.joinRequest && typeof result.joinRequest === "object" ? result.joinRequest as Record<string, unknown> : null;
    if (typeof joinRequest?.id === "string") await this.publishJoinRequestRoute(requestId, placement, joinRequest.id);
    await this.publishCurrentMembershipRoute(requestId, placement, actorUserId);
  }

  private async assertPostgresSeatAdmission(transaction: DatabaseTransaction, spaceId: string, nextRole: string, now: string): Promise<void> {
    if (nextRole === "viewer") return;
    rejectBilling(await this.billing.seatAdmission(transaction, { spaceId, now }));
  }

  async joinOpenSpace(input: {
    requestId: string; commandId: string; spaceId: string; actorUserId: string;
    email?: string; name?: string; avatarUrl?: string;
  }): Promise<Record<string, unknown>> {
    const { requestId, commandId, actorUserId, spaceId } = actorCommand(input);
    const requestDigest = await digest(input);
    const now = new Date().toISOString();
    const placement = await this.placement(requestId, "space-join.open", spaceId);
    const result = await this.inSpace(requestId, "space-join.open", placement, async (transaction) => {
      const replay = await idempotentReplay(transaction, spaceId, commandId, "join-open-space", requestDigest);
      if (replay) return replay;
      const spaces = await queryRows<SpaceRow>(transaction, "space_join_open_space_lock_v2", `SELECT space_id,owner_user_id,name,metadata_json,created_at,updated_at FROM data.spaces WHERE space_id = $1 FOR UPDATE`, [spaceId], 1);
      const space = spaces[0];
      const deletionPending = space ? await isSpaceDeletionPending(transaction, spaceId) : false;
      const policy = typeof space?.metadata_json?.joinPolicy === "string" ? space.metadata_json.joinPolicy : undefined;
      throwGate(decideJoinOpenSpace(Boolean(space), deletionPending, policy, false));
      const existing = await queryRows(transaction, "space_join_open_member_v1", "SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1", [spaceId, actorUserId], 1);
      const dec = decideJoinOpenSpace(Boolean(space), deletionPending, policy, Boolean(existing[0]));
      throwGate(dec);
      if (dec.decision === "already_member") return { space: (await this.hydrateSpaces(transaction, spaces, actorUserId))[0]! };
      let result: Record<string, unknown>;
      let aggregateId: string;
      if (dec.decision === "approval_request") {
        const joinRequestId = `join:${spaceId}:${actorUserId}`.slice(0, 300);
        await execQuery(transaction, "space_join_open_request_upsert_v1", `INSERT INTO data.space_join_requests
            (join_request_id,space_id,invite_id,user_id,role,status,email,display_name,avatar_url,decided_by_user_id,version,created_at,decided_at)
            VALUES ($1,$2,$3,$4,'member','pending',$5,$6,$7,NULL,1,$8,NULL)
            ON CONFLICT (join_request_id) DO UPDATE SET status = 'pending', email = EXCLUDED.email,
              display_name = EXCLUDED.display_name, avatar_url = EXCLUDED.avatar_url,
              decided_by_user_id = NULL, decided_at = NULL, version = data.space_join_requests.version + 1, created_at = EXCLUDED.created_at`, [joinRequestId, spaceId, `space-policy:${spaceId}`.slice(0, 300), actorUserId, input.email ?? null, input.name ?? null, input.avatarUrl ?? null, now]);
        aggregateId = joinRequestId;
        result = { joinRequest: { id: joinRequestId, spaceId, status: "pending" } };
      } else {
        await this.assertPostgresSeatAdmission(transaction, spaceId, "member", now);
        await insertSpaceMember(transaction, {
          name: "space_join_open_member_insert_v1", spaceId, userId: actorUserId, role: "member", version: 1,
          email: input.email ?? null, displayName: input.name ?? null, avatarUrl: input.avatarUrl ?? null, createdAt: now, updatedAt: now,
        });
        await execQuery(transaction, "space_join_open_directory_insert_v1", `INSERT INTO control.user_space_memberships (user_id,space_id,role,membership_version,updated_at) VALUES ($1,$2,'member',1,$3)`, [actorUserId, spaceId, now]);
        await execQuery(transaction, "space_join_open_space_advance_v1", "UPDATE data.spaces SET version = version + 1, updated_at = $2 WHERE space_id = $1", [spaceId, now]);
        space!.updated_at = now;
        aggregateId = `${spaceId}:${actorUserId}`;
        result = { space: (await this.hydrateSpaces(transaction, [space!], actorUserId))[0]! };
      }
      const commitSequence = await requiredControlHead(transaction, { name: "space_join_open_head_v1", spaceId, at: now });
      await commitSpaceCommand(transaction, {
        name: "space_join_open_outbox_v1", spaceId, commitSequence, aggregateKind: "space-join", aggregateId,
        commandId, commandKind: "join-open-space", requestDigest, result, at: now,
      });
      return result;
    });
    await this.publishJoinRoutes(requestId, placement, result, actorUserId);
    return result;
  }

  async decideSpaceJoinRequest(input: {
    requestId: string; commandId: string; joinRequestId: string; actorUserId: string; approve: boolean;
  }): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const commandId = bounded(input.commandId, "commandId");
    const joinRequestId = bounded(input.joinRequestId, "joinRequestId");
    const actorUserId = bounded(input.actorUserId, "actorUserId");
    const route = await this.entityDirectory.resolve({ requestId, operation: "space-join-request.locate" }, "space-join-request", joinRequestId);
    const legacy = route ? null : await this.transaction(
      { requestId, operation: "space-join-request.locate-legacy" },
      (tx) => queryRows<QueryResultRow & { space_id: string }>(tx, "space_join_request_locate_legacy_v1", "SELECT space_id FROM data.space_join_requests WHERE join_request_id = $1 LIMIT 1", [joinRequestId], 1),
    );
    const spaceId = route?.spaceId ?? legacy?.[0]?.space_id;
    if (!spaceId) throw new SpaceControlError("join_request_not_found", 404, "No pending join request");
    const requestDigest = await digest(input);
    const now = new Date().toISOString();
    const placement = await this.placement(requestId, "space-join-request.decide", spaceId);
    const result = await this.inSpace(requestId, "space-join-request.decide", placement, async (transaction) => {
      const replay = await idempotentReplay(transaction, spaceId, commandId, "decide-space-join-request", requestDigest);
      if (replay) return replay;
      await requireSpaceAdmin(transaction, "space_join_request_decide_admin_v1", spaceId, actorUserId);
      const join = await queryOne<QueryResultRow>(transaction, "space_join_request_decide_lock_v1", `SELECT * FROM data.space_join_requests WHERE join_request_id = $1 AND status = 'pending' FOR UPDATE`, [joinRequestId]);
      if (!join) throw new SpaceControlError("join_request_not_found", 404, "No pending join request");
      const subjectUserId = String(join.user_id);
      if (input.approve) {
        const members = await queryRows(transaction, "space_join_request_member_v1", "SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1", [spaceId, subjectUserId], 1);
        if (!members[0]) {
          await this.assertPostgresSeatAdmission(transaction, spaceId, String(join.role), now);
          await insertSpaceMember(transaction, {
            name: "space_join_request_member_insert_v1", spaceId, userId: subjectUserId, role: join.role, version: 1,
            email: join.email ?? null, displayName: join.display_name ?? null, avatarUrl: join.avatar_url ?? null, createdAt: now, updatedAt: now,
          });
          await execQuery(transaction, "space_join_request_directory_insert_v1", `INSERT INTO control.user_space_memberships (user_id,space_id,role,membership_version,updated_at) VALUES ($1,$2,$3,1,$4)`, [subjectUserId, spaceId, join.role, now]);
          await execQuery(transaction, "space_join_request_space_advance_v1", "UPDATE data.spaces SET version = version + 1, updated_at = $2 WHERE space_id = $1", [spaceId, now]);
        }
      }
      const changed = await queryRows(transaction, "space_join_request_decide_v1", `UPDATE data.space_join_requests SET status = $2, decided_by_user_id = $3, decided_at = $4, version = version + 1
          WHERE join_request_id = $1 AND status = 'pending' RETURNING join_request_id`, [joinRequestId, input.approve ? "approved" : "denied", actorUserId, now], 1);
      if (!changed[0]) throw new SpaceControlError("conflict", 409, "join request changed");
      const commitSequence = await requiredControlHead(transaction, { name: "space_join_request_decide_head_v1", spaceId, at: now });
      const result = { requestId: joinRequestId, spaceId, userId: subjectUserId, status: input.approve ? "approved" : "denied" };
      await commitSpaceCommand(transaction, {
        name: "space_join_request_decide_outbox_v1", spaceId, commitSequence, aggregateKind: "space-join",
        aggregateId: joinRequestId, commandId, commandKind: "decide-space-join-request", requestDigest, result, at: now,
      });
      return result;
    });
    if (typeof result.userId !== "string") {
      throw new SpaceControlError("membership_directory_source_incomplete", 503, "Membership directory source is incomplete", true);
    }
    await this.publishJoinRequestRoute(requestId, placement, joinRequestId);
    await this.publishCurrentMembershipRoute(requestId, placement, result.userId);
    return result;
  }

  async listSpaceJoinRequests(input: {
    requestId: string; spaceId: string; actorUserId: string; cursor?: string; limit?: number;
  }): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    const actorUserId = bounded(input.actorUserId, "actorUserId");
    const cursor = input.cursor ? bounded(input.cursor, "cursor", 300) : "";
    const limit = pageLimit(input.limit);
    return this.inSpaceSingleRead(requestId, "space-join-request.list", spaceId, async (transaction) => {
      const rows = await queryRows<QueryResultRow & { is_admin: boolean }>(transaction, "space_join_request_list_v2", `WITH admin_check AS (
            SELECT EXISTS (SELECT 1 FROM data.space_members WHERE space_id = $1 AND user_id = $2 AND role IN ('owner','admin')) AS is_admin
          )
          SELECT a.is_admin, r.join_request_id, r.user_id, r.role, r.email, r.display_name, r.avatar_url, r.created_at
          FROM admin_check a
          LEFT JOIN LATERAL (
            SELECT join_request_id, user_id, role, email, display_name, avatar_url, created_at
            FROM data.space_join_requests WHERE a.is_admin AND space_id = $1 AND status = 'pending' AND join_request_id > $3
            ORDER BY join_request_id LIMIT $4
          ) r ON TRUE ORDER BY r.join_request_id NULLS FIRST`, [spaceId, actorUserId, cursor, limit + 1], limit + 1);
      if (!rows[0]?.is_admin) throw new SpaceControlError("forbidden", 403, "Space admin required");
      const prepared = rows.map((row) => ({
        ...row, requested_at: row.join_request_id !== null ? iso(row.created_at as Date | string) : "",
      }));
      return JSON.parse(projectJoinRequestsPageJson(JSON.stringify(prepared), spaceId, limit)) as Record<string, unknown>;
    });
  }

  async listChannels(input: {
    requestId: string; spaceId: string; principal: SpaceControlPrincipal; channelId?: string;
    familyOfChannelId?: string; find?: readonly string[]; cursor?: string; limit?: number;
  }): Promise<{
    catalogRevision: number; channels: Record<string, unknown>[];
    openChannelHumanMemberIdsBySpace: Record<string, string[]>; cursor: string | null;
  }> {
    const { requestId, spaceId, principalId } = principalScope(input);
    const cursor = input.cursor ? bounded(input.cursor, "cursor", 512) : "";
    const limit = pageLimit(input.limit);
    const channelId = input.channelId ? bounded(input.channelId, "channelId") : null;
    const familyOfChannelId = input.familyOfChannelId ? bounded(input.familyOfChannelId, "familyOfChannelId") : null;
    const words = (input.find ?? []).map((word) => bounded(word, "find", 200).toLowerCase());
    if (words.length > 20) throw new SpaceControlError("invalid_request", 400, "find holds too many words");
    let activePlacement: SpacePlacement | undefined;
    const listed = await this.inSpaceSingleReadStatements(requestId, "channel.list", spaceId, async (transaction, placement) => {
      activePlacement = placement;
      const role = await requireSpacePrincipal(transaction, "channel_list", spaceId, input.principal.kind, principalId);
      const rows = await queryRows<ChannelRow>(transaction, "channel_list_v13", `SELECT c.channel_id, c.space_id, c.name, c.mode, c.public_id, c.public_slug, c.published_at,
            c.metadata_json, c.version, c.created_at, c.updated_at,
            $3::text AS creator_role, s.owner_user_id AS created_by_fallback,
            EXISTS (SELECT 1 FROM data.channel_access a
              WHERE a.space_id = c.space_id AND a.channel_id = c.channel_id
                AND a.subject_kind = $7 AND a.subject_id = $2) AS explicit_access,
            COALESCE((SELECT counter.content_revision FROM data.channel_content_counters counter
              WHERE counter.space_id=c.space_id AND counter.channel_id=c.channel_id),0) AS content_revision,
            head.timeline_sequence AS history_head_sequence, head.sent_at AS last_message_at,
            CASE WHEN c.mode = 'closed' THEN ARRAY(
              SELECT m.user_id FROM data.space_members m
              LEFT JOIN data.channel_access a ON a.space_id = m.space_id AND a.channel_id = c.channel_id
                AND a.subject_kind = 'user' AND a.subject_id = m.user_id
              WHERE m.space_id = c.space_id AND (a.subject_id IS NOT NULL OR m.role IN ('owner', 'admin'))
              ORDER BY m.user_id LIMIT 10000
            ) ELSE ARRAY[]::text[] END AS visible_human_ids
          FROM data.channels c JOIN data.spaces s ON s.space_id = c.space_id
          LEFT JOIN LATERAL (
            SELECT message.timeline_sequence, message.sent_at FROM data.messages message
            WHERE message.space_id = c.space_id AND message.channel_id = c.channel_id
              AND message.container_kind = 'channel' AND message.deleted_at IS NULL
            ORDER BY message.timeline_sequence DESC LIMIT 1
          ) head ON TRUE
          WHERE c.space_id = $1 AND c.channel_id > $4
            AND ($5::text IS NULL OR c.channel_id = $5)
            AND ($8::text IS NULL OR c.channel_id = $8 OR c.metadata_json->>'threadRootChannelId' = $8)
            AND NOT EXISTS (SELECT 1 FROM UNNEST($9::text[]) word
              WHERE POSITION(word IN LOWER(CONCAT_WS(E'\\n', c.name,
                CASE WHEN jsonb_typeof(c.metadata_json->'topic')='string' THEN c.metadata_json->>'topic' END,
                CASE WHEN jsonb_typeof(c.metadata_json->'summary')='string' THEN c.metadata_json->>'summary' END))) = 0)
            AND ${channelCapabilityPredicate({ capability: "catalog_read", channelAlias: "c", principalKindSql: "$7", principalIdSql: "$2" })}
          ORDER BY c.channel_id LIMIT $6`, [spaceId, principalId, role, cursor, channelId, limit + 1, input.principal.kind, familyOfChannelId, words], limit + 1);
      const page = rows.slice(0, limit);
      const singleChannelRead = Boolean(channelId || familyOfChannelId);
      const instances = await readChannelInstances(transaction, spaceId, page.map((r) => r.channel_id), undefined, {
        includeCatalogs: singleChannelRead ? true : "live-only",
      });
      const channels = page.map((row) => {
        const ch = serializeChannel(row, row.visible_human_ids ?? [], instances.memberPresence.get(row.channel_id));
        return singleChannelRead ? withChannelInstanceRecords(ch, instances, row.channel_id) : ch;
      });
      const openChannelHumanMembers = await openChannelHumanMemberIdsBySpace(transaction, spaceId, page, "open_channel_space_members_v1");
      const heads = await queryRows<QueryResultRow & { commit_sequence: string | number }>(transaction, "space_control_head_read_v1", "SELECT commit_sequence FROM data.space_control_heads WHERE space_id = $1 LIMIT 1", [spaceId], 1);
      if (!heads[0]) throw new SpaceControlError("space_control_head_missing", 500, "Space control head is unavailable");
      return {
        catalogRevision: Number(heads[0].commit_sequence), channels,
        openChannelHumanMemberIdsBySpace: openChannelHumanMembers,
        cursor: rows.length > limit ? page.at(-1)?.channel_id ?? null : null,
      };
    });
    if (listed.channels.some((ch) => !ch.publicId) && typeof this.database?.transaction === "function") {
      const placement = activePlacement ?? await this.placement(requestId, "channel.public_id.placement", spaceId);
      await hydrateMissingChannelPublicIds(this.database, this.publicShareRoutes, { requestId, spaceId, channels: listed.channels, placement });
    }
    return listed;
  }

  async getChannelCatalogRevision(input: { requestId: string; spaceId: string; principal: SpaceControlPrincipal }): Promise<{ revision: number }> {
    const { requestId, spaceId, principalId } = userScope(input, "only users may incrementally sync Channel catalogs");
    return this.inSpaceSingleRead(requestId, "channel.catalog-revision", spaceId, async (transaction) => {
      const rows = await queryRows<QueryResultRow & { commit_sequence: string | number }>(transaction, "channel_catalog_revision_v1", `SELECT h.commit_sequence FROM data.space_control_heads h
          JOIN data.space_members m ON m.space_id = h.space_id WHERE h.space_id = $1 AND m.user_id = $2 LIMIT 1`, [spaceId, principalId], 1);
      if (!rows[0]) throw new SpaceControlError("space_not_found", 404, "Space not found");
      return { revision: Number(rows[0].commit_sequence) };
    });
  }

  async channelCatalogChangeAudiences(input: { requestId: string; spaceIds: readonly string[] }): Promise<ChannelCatalogChangeAudience[]> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceIds = [...new Set(input.spaceIds.map((value) => bounded(value, "spaceId")))];
    if (spaceIds.length < 1 || spaceIds.length > 2) {
      throw new SpaceControlError("invalid_request", 400, "Catalog change audience requires one or two Spaces");
    }
    const audiences: ChannelCatalogChangeAudience[] = [];
    for (const spaceId of spaceIds) {
      const placement = await this.placement(requestId, "channel.catalog-change-audience", spaceId);
      const session = typeof this.database.openSession === "function" ? this.database.openSession() : undefined;
      const rows: Array<QueryResultRow & { commit_sequence: string | number; user_id: string }> = [];
      try {
        const tx = singleReadStatements(session ?? this.database, {
          requestId, operation: "channel.catalog-change-audience",
          placement: { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
        });
        let after: string | null = null;
        while (rows.length <= 100_000) {
          const page: ReadonlyArray<QueryResultRow & { commit_sequence: string | number; user_id: string }> = await queryRows(tx, "channel_catalog_change_audience_v2", `SELECT h.commit_sequence, m.user_id FROM data.space_control_heads h
              JOIN data.space_members m ON m.space_id=h.space_id
              WHERE h.space_id=$1 AND ($2::text IS NULL OR m.user_id>$2) ORDER BY m.user_id LIMIT 10000`, [spaceId, after], 10_000);
          rows.push(...page);
          if (page.length < 10_000) break;
          after = page[page.length - 1]!.user_id;
        }
      } finally {
        await session?.close();
      }
      if (rows.length === 0) throw new SpaceControlError("space_not_found", 404, "Space not found");
      if (rows.length > 100_000) throw new SpaceControlError("catalog_change_audience_too_large", 503, "Catalog change audience exceeds the realtime fanout bound", true);
      const revision = Number(rows[0]!.commit_sequence);
      if (!Number.isSafeInteger(revision) || revision < 1) throw new SpaceControlError("space_control_head_invalid", 500, "Space control head is invalid");
      audiences.push({ spaceId, revision, recipientUserIds: rows.map((row) => row.user_id) });
    }
    return audiences;
  }

  async listRecentOpenSpaceFlows(input: { requestId: string; spaceId: string; excludeChannelId: string; limit: number }): Promise<
    Array<{ channelId: string; name: string; summary?: string; updatedAt: string }>
  > {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    const excludeChannelId = bounded(input.excludeChannelId, "excludeChannelId");
    const limit = Math.max(1, Math.min(20, Math.floor(input.limit)));
    return this.inSpaceSingleRead(requestId, "channel.recent-open-space-flows", spaceId, async (transaction) => {
      const rows = await queryRows<SpaceChannelSummaryRow>(transaction, "channel_list_recent_open_space_flows_v4", `SELECT channel_id, name, metadata_json, activity_at, updated_at FROM data.channels
          WHERE space_id = $1 AND mode = 'open' AND channel_id <> $2
            AND NOT EXISTS (SELECT 1 FROM data.app_source_relations r
              WHERE r.connection_id=$4 AND r.space_id=$1 AND r.channel_id=channels.channel_id
                AND r.source_kind='repository' AND r.source_ref=$5)
          ORDER BY GREATEST(COALESCE(activity_at, updated_at), updated_at) DESC LIMIT $3`, [spaceId, excludeChannelId, limit, `${spaceId}:${SPACE_CONNECTOR.id}`, SPACE_FLOW_SOURCE], limit);
      return JSON.parse(projectSpaceFlowsJson(
        JSON.stringify(rows.map((r) => ({ ...r, updated_at: iso(r.activity_at ?? r.updated_at) }))), false,
      )) as Array<{ channelId: string; name: string; summary?: string; updatedAt: string }>;
    });
  }

  async listPersonalClosedFlows(input: { requestId: string; spaceId: string; userId: string; sinceIso: string; limit?: number }): Promise<
    Array<{ channelId: string; name: string; summary: string | null; updatedAt: string }>
  > {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    const userId = bounded(input.userId, "userId");
    const limit = normalizeSpaceFlowLimit(input.limit !== undefined, input.limit ?? 0, 8, 20);
    const sinceIso = Number.isFinite(Date.parse(input.sinceIso)) ? input.sinceIso : new Date(0).toISOString();
    return this.inSpaceSingleRead(requestId, "channel.personal-closed-overview", spaceId, async (transaction) => {
      const rows = await queryRows<SpaceChannelSummaryRow>(transaction, "channel_list_personal_closed_overview_v1", `SELECT c.channel_id, c.name, c.metadata_json, c.activity_at, c.updated_at FROM data.channels c
          WHERE c.space_id = $1 AND c.mode = 'closed'
            AND GREATEST(COALESCE(c.activity_at, c.updated_at), c.updated_at) >= $3::timestamptz
            AND ${channelCapabilityPredicate({ capability: "catalog_read", channelAlias: "c", principalKindSql: "'user'", principalIdSql: "$2" })}
          ORDER BY GREATEST(COALESCE(c.activity_at, c.updated_at), c.updated_at) DESC LIMIT $4`, [spaceId, userId, sinceIso, limit], limit);
      return JSON.parse(projectSpaceFlowsJson(
        JSON.stringify(rows.map((r) => ({ ...r, updated_at: iso(r.activity_at ?? r.updated_at) }))), true,
      )) as Array<{ channelId: string; name: string; summary: string | null; updatedAt: string }>;
    });
  }

  async createTransferProposal(input: {
    requestId: string; proposalId: string; channelId: string; targetSpaceId: string;
    principal: SpaceControlPrincipal; ownerUserId?: string;
  }): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const proposalId = bounded(input.proposalId, "proposalId");
    const channelId = bounded(input.channelId, "channelId");
    const targetSpaceId = bounded(input.targetSpaceId, "targetSpaceId");
    const sourceSpaceId = await this.resolveChannelSpaceId({ requestId, channelId });
    await this.getChannel({ requestId, spaceId: sourceSpaceId, channelId, principal: input.principal });
    if (sourceSpaceId === targetSpaceId) {
      throw new SpaceControlError("same_space_transfer", 400, "Use the ordinary parent change for a move within one Space");
    }
    const source = await this.placement(requestId, "transfer.source", sourceSpaceId);
    const target = await this.placement(requestId, "transfer.target", targetSpaceId);
    if (source.shardId !== target.shardId) {
      throw new SpaceControlError("cross_shard_move_requires_copy", 409, "cross-shard Channel moves require copy-and-fence migration");
    }
    return this.transaction({
      requestId, operation: "transfer.propose", isolation: "serializable",
      placement: { spaceId: sourceSpaceId, shardId: source.shardId, placementEpoch: source.placementEpoch },
    }, async (tx) => {
      const targetFence = await queryRows(tx, "transfer_draft_target_fence_v1", `SELECT space_id FROM control.space_placement WHERE space_id=$1 AND shard_id=$2
          AND placement_epoch=$3 AND state='active' AND target_shard_id IS NULL FOR SHARE`, [targetSpaceId, target.shardId, target.placementEpoch], 1);
      if (!targetFence[0]) throw new SpaceControlError("transfer_target_moving", 409, "Target Space placement changed; retry after its migration finishes");
      const snapshot = await transferSnapshot(tx, sourceSpaceId, targetSpaceId, channelId);
      if (input.principal.kind === "user") requireTransferAdmin(snapshot, sourceSpaceId, input.principal.id);
      else {
        const agents = await queryRows(tx, "transfer_draft_agent_access_v4", `SELECT c.channel_id FROM data.channels c WHERE c.space_id = $2 AND c.channel_id = $3
            AND ${channelCapabilityPredicate({ capability: "space_transfer_propose", channelAlias: "c", principalKindSql: "'agent'", principalIdSql: "$1" })} LIMIT 1`, [input.principal.id, sourceSpaceId, channelId], 1);
        if (!agents[0]) throw new SpaceControlError("channel_not_found", 404, "Channel not found");
      }
      const existing = await queryOne<TransferRow>(tx, "transfer_replay_v1", `SELECT * FROM data.channel_transfer_proposals WHERE space_id = $1 AND proposal_id = $2`, [sourceSpaceId, proposalId]);
      const replayDec = decideTransferProposalReplay(
        Boolean(existing), existing?.channel_id, existing?.target_space_id, existing?.target_parent_id !== null,
        existing?.created_by_id, existing?.created_by_kind, channelId, targetSpaceId, input.principal.kind, input.principal.id,
      );
      throwGate(replayDec);
      const row: TransferRow = existing ?? {
        space_id: sourceSpaceId, proposal_id: proposalId, target_space_id: targetSpaceId, channel_id: channelId,
        target_parent_id: null, created_by_kind: input.principal.kind, created_by_id: input.principal.id,
        snapshot_json: snapshot, outbound_user_id: null, outbound_at: null, inbound_user_id: null, inbound_at: null,
        status: "pending", created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      };
      if (!replayDec.reused) {
        const pending = await queryRows(tx, "transfer_capacity_v1", `SELECT proposal_id FROM data.channel_transfer_proposals
            WHERE (space_id = ANY($1::text[]) OR target_space_id = ANY($1::text[])) AND status='pending' AND expires_at>clock_timestamp() LIMIT 100`, [[sourceSpaceId, targetSpaceId]], 100);
        if (pending.length >= 100) throw new SpaceControlError("transfer_capacity", 409, "Too many pending transfers for these Spaces; resolve existing proposals first");
        await execQuery(tx, "transfer_create_v1", `INSERT INTO data.channel_transfer_proposals
            (space_id, proposal_id, target_space_id, channel_id, target_parent_id, created_by_kind, created_by_id, snapshot_json, status, created_at, expires_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,'pending',$9,$10)`, [sourceSpaceId, proposalId, targetSpaceId, channelId, null, input.principal.kind, input.principal.id, JSON.stringify(snapshot), row.created_at, row.expires_at]);
      }
      return {
        proposal: input.principal.kind === "agent"
          ? { id: proposalId, sourceSpaceId, targetSpaceId, channelId, status: row.status, instruction: "Ask human admins to confirm outbound and inbound in Web. Agents cannot acknowledge." }
          : transferView(row, input.principal.id),
      };
    });
  }

  async listTransferProposals(input: { requestId: string; spaceId: string; principal: SpaceControlPrincipal; channelId?: string }): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    if (input.principal.kind !== "user") throw new SpaceControlError("human_required", 403, "Only human admins may review transfer proposals");
    const placement = await this.placement(requestId, "transfer.list", spaceId);
    return this.database.transaction({
      requestId, operation: "transfer.list", statement: "single_read",
      placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, async (tx) => {
      const rows = await queryRows<TransferRow>(tx, "transfer_list_v2", `SELECT p.*
          FROM (SELECT user_id FROM data.space_members WHERE space_id=$1 AND user_id=$3 AND role IN ('owner','admin') LIMIT 1) admin
          LEFT JOIN LATERAL (SELECT * FROM data.channel_transfer_proposals
            WHERE (space_id=$1 OR target_space_id=$1) AND ($2::text IS NULL OR channel_id=$2)
              AND ((status='pending' AND expires_at>clock_timestamp()) OR (status='completed' AND completed_at>clock_timestamp()-interval '1 day'))
            ORDER BY (status='pending') DESC, created_at DESC, proposal_id DESC LIMIT 100
          ) p ON true ORDER BY (p.status='pending') DESC, p.created_at DESC, p.proposal_id DESC`, [spaceId, input.channelId ?? null, input.principal.id], 100);
      if (!rows[0]) throw new SpaceControlError("transfer_admin_required", 403, "Space admin required");
      return { proposals: rows.filter((r) => r.proposal_id !== null).map((r) => transferView(r, input.principal.id)) };
    });
  }

  async acknowledgeTransferProposal(input: {
    requestId: string; sourceSpaceId: string; proposalId: string; role: TransferRole; principal: SpaceControlPrincipal;
  }): Promise<Record<string, unknown>> {
    if (input.principal.kind !== "user") {
      throw new SpaceControlError("human_required", 403, "Only humans may acknowledge a transfer; use Web outbound/inbound confirmation");
    }
    if (input.role !== "outbound" && input.role !== "inbound") {
      throw new SpaceControlError("invalid_transfer_role", 400, "Confirm exactly one role: outbound or inbound");
    }
    const requestId = bounded(input.requestId, "requestId", 200);
    const sourceSpaceId = bounded(input.sourceSpaceId, "sourceSpaceId");
    const proposalId = bounded(input.proposalId, "proposalId");
    const placement = await this.placement(requestId, "transfer.acknowledge", sourceSpaceId);
    const row = await this.transaction({
      requestId, operation: "transfer.acknowledge", isolation: "serializable",
      placement: { spaceId: sourceSpaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, async (tx) => {
      const row = await lockTransfer(tx, sourceSpaceId, proposalId);
      const roleSpace = input.role === "outbound" ? row.space_id : row.target_space_id;
      const admins = await queryRows(tx, "transfer_ack_admin_v1", `SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2 AND role IN ('owner','admin') LIMIT 1`, [roleSpace, input.principal.id], 1);
      if (!admins[0]) throw new SpaceControlError("transfer_admin_required", 403, "This role requires its Space admin");
      if (row.status === "completed") return row;
      await validateTransfer(tx, row);
      const userField = input.role === "outbound" ? "outbound_user_id" : "inbound_user_id";
      const timeField = input.role === "outbound" ? "outbound_at" : "inbound_at";
      if (!row[userField]) {
        row[userField] = input.principal.id;
        row[timeField] = new Date().toISOString();
        await execQuery(tx, `transfer_ack_${input.role}_v1`, `UPDATE data.channel_transfer_proposals SET ${userField} = $3, ${timeField} = $4 WHERE space_id = $1 AND proposal_id = $2`, [sourceSpaceId, proposalId, input.principal.id, row[timeField]]);
      }
      return row;
    });
    let stopTargets: unknown[] = [];
    if (row.status !== "completed" && row.outbound_user_id && row.inbound_user_id) {
      const moved = await this.mutateChannel({
        requestId, commandId: `transfer:${proposalId}`, kind: "channel_configure",
        channelId: row.channel_id, spaceId: row.target_space_id, actorUserId: input.principal.id, at: new Date().toISOString(),
        moveTree: row.snapshot_json.tree.map((c) => ({ channelId: c.channel_id, expectedVersion: Number(c.version) })),
      }, { sourceSpaceId, proposalId });
      if (Array.isArray(moved.archiveStopTargets)) stopTargets = moved.archiveStopTargets;
      row.status = "completed";
    }
    return { proposal: transferView(row, input.principal.id), ...(stopTargets.length > 0 ? { stopTargets } : {}) };
  }

  async deleteChannel(input: { requestId: string; spaceId: string; channelId: string; actorUserId: string; name: string; at: string }): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    const channelId = bounded(input.channelId, "channelId");
    const actorUserId = bounded(input.actorUserId, "actorUserId");
    const at = iso(input.at);
    const placement = await this.placement(requestId, "channel.delete", spaceId);
    const retired = await this.inSpace(requestId, "channel.delete", placement, async (tx) => {
      await requireSpaceAdmin(tx, "channel_deletion_admin_v1", spaceId, actorUserId);
      const result = await retireChannel(tx, { ...input, spaceId, channelId, actorUserId, at });
      await requiredControlHead(tx, { name: "channel_deletion_head_v1", spaceId, at });
      return { ...result, channelId, spaceId };
    });
    if (typeof this.database?.transaction === "function") {
      await this.publicShareRoutes.deleteRoutesAndEngagement(
        { requestId, operation: "channel.delete.public_routes_purge" }, { kind: "channel", spaceId, targetIds: [channelId] },
      );
      if (typeof retired.entityVersion === "number" && retired.entityVersion >= 1) {
        await this.channelDirectory.publishMany({ requestId, operation: "channel.directory-publish" }, [{
          channelId, spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch,
          entityVersion: retired.entityVersion, state: "deleted", updatedAt: at,
        }]);
      }
    }
    return { state: retired.state, channelId, spaceId };
  }

  async mutateChannel(input: PostgresChannelMutation, transfer?: { sourceSpaceId: string; proposalId: string },
    resolvedSourceSpaceId?: string): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const commandId = bounded(input.commandId, "commandId");
    const channelId = bounded(input.channelId, "channelId");
    const actorUserId = bounded(input.actorUserId, "actorUserId");
    requireExpectedVersion(input.expectedVersion, 1);
    const at = iso(input.at);
    const sourceSpaceId = transfer?.sourceSpaceId ??
      (resolvedSourceSpaceId ? bounded(resolvedSourceSpaceId, "sourceSpaceId") : await this.resolveChannelSpaceId({ requestId, channelId }));
    const placement = await this.placement(requestId, `channel.${input.kind}`, sourceSpaceId);
    const targetPlacement = input.kind === "channel_configure" && input.spaceId && input.spaceId !== sourceSpaceId
      ? await this.placement(requestId, "channel.cross-space-move", input.spaceId) : null;
    if (targetPlacement && targetPlacement.shardId !== placement.shardId) {
      throw new SpaceControlError("cross_shard_move_requires_copy", 409, "cross-shard Channel moves require copy-and-fence migration");
    }
    const requestDigest = await digest(input);
    const needsSerializable = Boolean(transfer) || (input.spaceId !== undefined && input.spaceId !== sourceSpaceId);
    const context: DatabaseRequestContext = {
      ...(needsSerializable ? { isolation: "serializable" as const } : {}),
      requestId, operation: `channel.${input.kind}`,
      placement: { spaceId: sourceSpaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    };
    const runMutation = () => this.transaction(context, async (transaction) => {
      if (transfer) {
        const proposal = await lockTransfer(transaction, transfer.sourceSpaceId, transfer.proposalId);
        if (proposal.status === "completed") {
          return { entityId: proposal.channel_id, affectedChannelIds: proposal.snapshot_json.tree.map((row) => row.channel_id) };
        }
      }
      const root = await queryOne<ChannelRow>(transaction, "channel_mutation_root_lock_v2", `SELECT channel_id, space_id, name, mode, metadata_json, version, search_rank_sequence, created_at, updated_at
          FROM data.channels WHERE channel_id = $1 FOR UPDATE`, [channelId]);
      const replay = await idempotentReplay(transaction, sourceSpaceId, commandId, input.kind, requestDigest);
      if (replay) return replay;
      const actorRole = root && root.mode !== "deleted"
        ? (await queryOne<QueryResultRow & { role: string }>(transaction, "channel_mutation_actor_role_v1", `SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1`, [root.space_id, actorUserId]))?.role : undefined;
      throwGate(decideChannelConfigurePreflight(
        Boolean(root), root?.mode, root ? Number(root.version) : 0,
        input.expectedVersion !== undefined, input.expectedVersion ?? 0, actorRole,
        input.summaryAuthor !== undefined, Boolean(transfer),
        input.mode !== undefined, input.topic !== undefined, input.spaceId !== undefined,
        input.restoreRevision !== undefined, input.restoreRevision ?? 0,
        input.name !== undefined, input.automaticName === true, input.summary !== undefined,
        input.expectedRevision !== undefined, input.expectedRevision ?? 0,
        root ? metadataRevision(root.metadata_json) : 0,
      ));
      const liveRoot = root!;
      const expectedVersion = input.expectedVersion ?? Number(liveRoot.version);
      if (input.actorRunId) {
        const actor = await queryRows(transaction, "channel_metadata_actor_run_v2", `SELECT 1 FROM data.runs WHERE run_id=$1 AND owner_user_id=$2 AND status IN (${ACTIVE_RUN_STATUS_SQL}) FOR SHARE`, [input.actorRunId, actorUserId], 1);
        if (!actor[0]) throw new SpaceControlError("agent_run_forbidden", 403, "The acting Agent Run is not live");
      }

      let entityVersion = Number(liveRoot.version);
      let affected: ChannelRow[] = [];
      let movedToSpaceId: string | null = null;
      let explicitProjectionMutations: Record<string, unknown>[] | null = null;
      let archiveStopTargets: Record<string, unknown>[] = [];
      let instancesKilled = 0;

      if (input.kind === "channel_configure") {
        if (input.spaceId !== undefined && input.spaceId !== liveRoot.space_id) {
          if (!transfer) {
            throw new SpaceControlError("transfer_proposal_required", 409,
              "Cross-Space moves require a proposal and separate human outbound and inbound confirmations");
          }
          const targetFence = await queryRows(transaction, "transfer_target_placement_fence_v1", `SELECT space_id FROM control.space_placement WHERE space_id=$1 AND shard_id=$2
              AND placement_epoch=$3 AND state='active' AND target_shard_id IS NULL FOR SHARE`, [input.spaceId, targetPlacement?.shardId, targetPlacement?.placementEpoch], 1);
          if (!targetFence[0]) throw new SpaceControlError("transfer_target_moving", 409, "Target Space placement changed; retry after its migration finishes");
          const proposal = await lockTransfer(transaction, transfer.sourceSpaceId, transfer.proposalId);
          const checkTransferGate = (actorIsAdmin: boolean, hasMoveTree: boolean) =>
            throwGate(decideCrossSpaceTransferGate(
              true, proposal.status, proposal.channel_id, proposal.space_id, proposal.target_space_id,
              Boolean(proposal.outbound_user_id), Boolean(proposal.inbound_user_id),
              channelId, liveRoot.space_id, input.spaceId!, actorIsAdmin, hasMoveTree, input.moveTree?.length ?? 0,
            ));
          checkTransferGate(true, false);
          const snapshot = await validateTransfer(transaction, proposal);
          checkTransferGate(
            snapshot.members.some((m) => m.user_id === actorUserId && ["owner", "admin"].includes(m.role)),
            Boolean(input.moveTree),
          );
          requireTransferAdmin(snapshot, proposal.space_id, proposal.outbound_user_id!);
          requireTransferAdmin(snapshot, proposal.target_space_id, proposal.inbound_user_id!);
          const targetSpaceId = bounded(input.spaceId, "spaceId");
          const targetAdmins = await queryRows(transaction, "channel_move_target_admin_v1", `SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2 AND role IN ('owner', 'admin') LIMIT 1`, [targetSpaceId, proposal.inbound_user_id], 1);
          if (!targetAdmins[0]) throw new SpaceControlError("forbidden", 403, "target Space admin required");
          const moveRows = [liveRoot];
          if (input.moveTree && !verifyMoveTreeSnapshot(
            moveRows.map((r) => r.channel_id), moveRows.map((r) => Number(r.version)),
            input.moveTree.map((r) => bounded(r.channelId, "moveTree.channelId")), input.moveTree.map((r) => r.expectedVersion),
          )) {
            throw new SpaceControlError("conflict", 409, "Channel tree changed while move was prepared");
          }
          const ids = moveRows.map((row) => row.channel_id);
          const stopped = await terminalizeArchivedChannelTree(transaction, ids, at);
          archiveStopTargets = stopped.archiveStopTargets;
          instancesKilled = stopped.instancesKilled;
          await releaseChannelTreeForMove(transaction, ids, at);
          const blockers = await queryRows<QueryResultRow & { blocker_kind: string }>(transaction, "channel_move_blockers_v3", `SELECT 'live run' AS blocker_kind FROM data.runs WHERE channel_id = ANY($1::text[]) AND status IN (${ACTIVE_RUN_STATUS_SQL})
              UNION ALL SELECT 'live instance' AS blocker_kind FROM data.instances i
                WHERE i.channel_id = ANY($1::text[]) AND i.status <> 'offline'
                  AND NOT EXISTS (SELECT 1 FROM data.runs r WHERE r.run_id = i.run_id AND r.channel_id = i.channel_id AND r.status IN (${TERMINAL_RUN_STATUS_SQL}))
              LIMIT 1`, [ids], 1);
          if (blockers[0]) throw new SpaceControlError("conflict", 409, `resolve ${blockers[0].blocker_kind} before moving`);
          const nextName = input.name === undefined ? liveRoot.name : bounded(input.name, "name");
          const nextMode = input.mode ?? liveRoot.mode;
          await execQuery(transaction, "channel_move_prune_acl_v2", `DELETE FROM data.channel_access a WHERE a.channel_id = ANY($1::text[]) AND (
                (a.subject_kind = 'user' AND NOT EXISTS (SELECT 1 FROM data.space_members m WHERE m.space_id = $2 AND m.user_id = a.subject_id))
                OR (a.subject_kind = 'agent' AND NOT ${agentInSpacePredicate("$2", "a.subject_id")}))`, [ids, targetSpaceId]);
          const movePatch = applyChannelMetadataPatchJson(
            liveRoot.name, JSON.stringify(liveRoot.metadata_json ?? {}),
            JSON.stringify({ topic: input.topic, summary: input.summary, summaryAuthor: input.summaryAuthor, deleteSpaceFlowSubscription: true }),
            undefined, at,
          );
          throwGate(movePatch);
          const rootMetadata = JSON.parse(movePatch.metadata_json) as Record<string, unknown>;
          explicitProjectionMutations = [];
          for (const row of moveRows) {
            const isRoot = row.channel_id === channelId;
            const version = Number(row.version) + 1;
            const childMetadata = row.metadata_json ? { ...row.metadata_json } : null;
            if (childMetadata) delete childMetadata.spaceFlowSubscription;
            const nextRow: ChannelRow = {
              ...row, space_id: targetSpaceId, name: isRoot ? nextName : row.name,
              mode: isRoot ? nextMode : row.mode, metadata_json: isRoot ? rootMetadata : childMetadata, version, updated_at: at,
            };
            if (isRoot && (input.name !== undefined || input.summary !== undefined)) {
              await appendMetadataRevision(transaction, liveRoot, nextRow, input);
            }
            const changed = await queryRows(transaction, "channel_move_row_v2", `UPDATE data.channels SET space_id = $2, name = $3, name_key = $4, mode = $5,
                  metadata_json = $6::jsonb, version = $7, updated_at = $8,
                  activity_at=GREATEST(COALESCE(activity_at,updated_at),$8::timestamptz)
                WHERE channel_id = $1 AND version = $9 RETURNING channel_id`, [row.channel_id, targetSpaceId, nextRow.name, channelNameStorageKey(nextRow.name, row.channel_id),
                nextRow.mode, JSON.stringify(nextRow.metadata_json), version, at, row.version], 1);
            if (!changed[0]) throw new SpaceControlError("conflict", 409, "Channel tree changed");
            await execQuery(transaction, "channel_move_acl_scope_v1", "UPDATE data.channel_access SET space_id = $2, updated_at = $3 WHERE channel_id = $1", [row.channel_id, targetSpaceId, at]);
            await execQuery(transaction, "channel_move_directory_v1", `UPDATE control.channel_space_directory SET space_id = $2, updated_at = $3 WHERE channel_id = $1`, [row.channel_id, targetSpaceId, at]);
            if (channelScope(row) !== channelScope(nextRow)) explicitProjectionMutations.push(projectionMutation(row, version, "tombstone"));
            explicitProjectionMutations.push(projectionMutation(nextRow, version, "upsert"));
            affected.push(nextRow);
            if (isRoot) entityVersion = version;
          }
          await moveChannelSpaceFacts(transaction, liveRoot.space_id, targetSpaceId, ids);
          await execQuery(transaction, "transfer_complete_v1", `UPDATE data.channel_transfer_proposals SET status = 'completed', completed_at = $3 WHERE space_id = $1 AND proposal_id = $2`, [proposal.space_id, proposal.proposal_id, at]);
          movedToSpaceId = targetSpaceId;
        } else if (input.moveTree) {
          throw new SpaceControlError("invalid_command", 400, "moveTree is only valid for a cross-Space move");
        }
        if (!movedToSpaceId) {
          let restoredRowJson: string | undefined;
          if (input.restoreRevision !== undefined) {
            const restored = await queryRows<QueryResultRow & { name: string; summary: string | null; auto_name: boolean; summary_source_json: unknown }>(transaction, "channel_metadata_restore_read_v1", `SELECT name,summary,auto_name,summary_source_json FROM data.channel_metadata_revisions WHERE channel_id=$1 AND revision=$2`, [channelId, input.restoreRevision], 1);
            if (!restored[0]) throw new SpaceControlError("not_found", 404, "Metadata revision not found");
            restoredRowJson = JSON.stringify(restored[0]);
          }
          const patched = applyChannelMetadataPatchJson(
            liveRoot.name, JSON.stringify(liveRoot.metadata_json ?? {}),
            JSON.stringify({
              name: input.name !== undefined ? bounded(input.name, "name") : undefined,
              automaticName: input.automaticName === true, settleAutomaticName: input.settleAutomaticName === true,
              topic: input.topic, summary: input.summary, summaryAuthor: input.summaryAuthor,
            }),
            restoredRowJson, at,
          );
          throwGate(patched);
          const nextName = patched.next_name;
          const nextMetadata = JSON.parse(patched.metadata_json) as Record<string, unknown>;
          const nextMode = input.mode ?? liveRoot.mode;
          if (input.name !== undefined || input.summary !== undefined || input.restoreRevision !== undefined) {
            await appendMetadataRevision(transaction, liveRoot, { ...liveRoot, name: nextName, metadata_json: nextMetadata }, input);
          }
          entityVersion += 1;
          const legacyLockedSlug = derivePublicSlugFromTitle(liveRoot.name) ?? "";
          const updated = await queryRows<ChannelRow>(transaction, "channel_configure_v7", `UPDATE data.channels SET name = $2, name_key = $3, mode = $4, metadata_json = $5::jsonb,
                public_slug = CASE WHEN $9::text IS NOT NULL AND published_at IS NOT NULL AND public_slug IS NULL AND name <> $2 THEN $9 ELSE public_slug END,
                public_history_enabled = CASE WHEN $4 <> 'open' THEN FALSE ELSE public_history_enabled END,
                version = $6, updated_at = $7, activity_at=GREATEST(COALESCE(activity_at,updated_at),$7::timestamptz)
              WHERE channel_id = $1 AND version = $8
              RETURNING channel_id, space_id, name, mode, public_id, public_slug, published_at,
                metadata_json, version, search_rank_sequence, created_at, updated_at`, [channelId, nextName, channelNameStorageKey(nextName, channelId), nextMode,
              JSON.stringify(nextMetadata), entityVersion, at, expectedVersion, legacyLockedSlug], 1);
          if (!updated[0]) throw new SpaceControlError("conflict", 409, "channel changed");
          affected = [updated[0]];
        }
      }

      const commitSequence = await requiredControlHead(transaction, { name: "channel_mutation_head_advance_v1", spaceId: liveRoot.space_id, at });
      if (movedToSpaceId) {
        const targetSequence = await advanceSpaceControlHead(transaction, { name: "channel_move_target_head_advance_v1", spaceId: movedToSpaceId, at });
        if (targetSequence === undefined) throw new SpaceControlError("space_control_head_missing", 500, "target Space control head is unavailable");
      }
      const projectionMutations = explicitProjectionMutations ?? affected.map((row) => projectionMutation(row, Number(row.version), "upsert"));
      const members = await queryRows<QueryResultRow & { user_id: string }>(transaction, "channel_mutation_recipients_v1", `SELECT DISTINCT user_id FROM data.space_members WHERE space_id = ANY($1::text[]) ORDER BY user_id LIMIT 10000`, [[liveRoot.space_id, ...(movedToSpaceId ? [movedToSpaceId] : [])]], 10_000);
      const result: Record<string, unknown> = {
        entityId: channelId, entityVersion, affectedChannelIds: affected.map((row) => row.channel_id),
        ...(movedToSpaceId ? { archiveStopTargets, instancesKilled } : {}),
        projectionMutations,
        recipientChanges: members.map((m) => ({ userId: m.user_id, visibilityScopeId: `channel:${channelId}`, change: "entitlement_changed" })),
      };
      await commitSpaceCommand(transaction, {
        name: "channel_mutation_outbox_v1", spaceId: liveRoot.space_id, commitSequence, aggregateKind: "channel",
        aggregateId: channelId, commandId, commandKind: input.kind, requestDigest, result, at,
      });
      return result;
    });
    let result: Record<string, unknown>;
    try {
      result = needsSerializable ? await runMutation() : await retryBeforeCommit(runMutation, { lockTimeout: true });
    } catch (error) {
      if (!transfer && !resolvedSourceSpaceId && error instanceof SpaceControlError && error.code === "not_found" &&
          this.database.placementHints?.getChannelRoute(channelId)) {
        this.database.placementHints.forgetChannelRoute(channelId);
        const freshSpaceId = await this.resolveChannelSpaceId({ requestId, channelId });
        if (freshSpaceId !== sourceSpaceId) return this.mutateChannel(input, undefined, freshSpaceId);
      }
      throw error;
    }
    const deletedChannelIds = Array.isArray(result.deletedChannelIds)
      ? result.deletedChannelIds.filter((v): v is string => typeof v === "string") : [];
    if (deletedChannelIds.length > 0) {
      const deletedSpecs = JSON.parse(extractDeletedChannelVersionsJson(
        deletedChannelIds, JSON.stringify(Array.isArray(result.projectionMutations) ? result.projectionMutations : []), Number(result.entityVersion),
      )) as Array<{ channelId: string; entityVersion: number }>;
      await this.channelDirectory.publishMany({ requestId, operation: "channel.directory-publish" },
        deletedSpecs.map((spec) => ({
          channelId: spec.channelId, spaceId: sourceSpaceId, shardId: placement.shardId,
          placementEpoch: placement.placementEpoch, entityVersion: spec.entityVersion, state: "deleted" as const, updatedAt: at,
        })));
    } else {
      const affectedChannelIds = Array.isArray(result.affectedChannelIds)
        ? result.affectedChannelIds.filter((v): v is string => typeof v === "string") : [];
      await this.publishCurrentChannelRoutes(requestId, placement, affectedChannelIds);
    }
    return result;
  }

  private async visibleHumanIds(transaction: DatabaseTransaction, channel: ChannelRow): Promise<string[]> {
    const rows = await queryRows<QueryResultRow & { user_id: string }>(transaction, "closed_channel_visible_members_v1", `SELECT m.user_id FROM data.space_members m
        LEFT JOIN data.channel_access a ON a.space_id = m.space_id AND a.channel_id = $2
          AND a.subject_kind = 'user' AND a.subject_id = m.user_id
        WHERE m.space_id = $1 AND (a.subject_id IS NOT NULL OR m.role IN ('owner', 'admin'))
        ORDER BY m.user_id LIMIT 10000`, [channel.space_id, channel.channel_id], 10_000);
    return rows.map((row) => row.user_id);
  }
}
