import { openChannelHumanMemberIdsBySpace } from "./channel-catalog.js";
import { appendMetadataRevision, metadataRevision, type AboutTaskAuthor } from "./channel-metadata-revisions.js";
import { runControlCommand, runControlCommitCheck } from "./control-command.js";
import { defineControlError, DetailedControlError } from "./control-error.js";
import { retireChannel } from "./channel-deletion.js";
import type { DatabaseRequestContext } from "./context.js";
import { readsOnly } from "./space-roles.js";
import { lockTransfer, requireTransferAdmin, transferSnapshot, transferView, validateTransfer, type TransferRole, type TransferRow } from "./channel-transfer.js";
import type { QueryResultRow } from "pg";
import {
  SPACE_CONNECTOR,
  SPACE_FLOW_SOURCE,
  channelVisibilityScope,
  ACTIVE_RUN_STATUS_SQL,
  derivePublicSlugFromTitle,
  isActiveRunStatus,
  portableNameKey,
  TERMINAL_RUN_STATUS_SQL,
  sha256Hex,
} from "@xmatrix/protocol";
import { spaceBilling, type BillingRejection, type SpaceBillingPolicy } from "@xmatrix/billing";
import {
  assertAccountSpaceActionAdmitted,
  assertAccountSpaceClosureAuthorization,
  type AccountSpaceClosureAuthorization,
} from "./account-space-closure-authorization.js";
import { commandDigest as digest } from "./command-digest.js";
import { commandFields } from "./command-fields.js";
import { readSpaceCommandReplay, storeSpaceCommandReplay } from "./command-replay.js";
import { compact, optNum, optStr, optTrimmed, parseBoundedLimit } from "./row-codec.js";
import { checkedStoredIso } from "./stored-values.js";

import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { linkDatabaseFailures } from "./database-failure-evidence.js";
import { withSingleReadStatements } from "./single-read-statements.js";
import { retryBeforeCommit } from "./transaction-recovery.js";
import { DatabaseContractError } from "./errors.js";
import { loadVisibleLiveAgentPresence, readChannelInstances, withChannelInstanceRecords } from "./channel-agent-presence.js";
import { execQuery, insertSpaceMember, queryOne, queryRequired, queryRows, spaceMemberRole } from "./space-members.js";
import { writeOutbox } from "./outbox.js";
import { advanceSpaceControlHead } from "./space-control-head.js";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";
import { accountRevokedSql } from "./account-revoked.js";
import { NORN_AUTHORITY_LEFT_SPACE, NORN_REMOVED_FROM_PAGE } from "./norn-program-constants.js";
import {
  PostgresEntitySpaceDirectory,
  type EntitySpaceRouteKind,
} from "./entity-directory.js";
import { PostgresUserSpaceMembershipDirectory } from "./membership-directory.js";
import {
  PostgresChannelSpaceDirectory,
  PostgresSpacePlacementDirectory,
  type ChannelSpaceRoute,
  type ChannelSpaceDirectoryMutation,
  type SpacePlacement,
} from "./placement.js";
import {
  finalizeSpacePurge,
  isSpaceDeletionPending,
  listScheduledSpaceDeletions,
  lockSpaceDeletion,
  nextSpacePurgeStep,
  readSpaceDeletion,
  recordSpacePurgeObjects,
  restoreSpaceDeletion,
  scheduleSpaceDeletion,
  serializeSpaceDeletion,
  type SpacePurgeStep,
} from "./space-deletion.js";
import { channelPresentation, channelIdentity, type ChannelPresentationRow } from "./channel-metadata.js";
import { generatePublicShareId, hydrateMissingChannelPublicIds, PostgresPublicShareRouteDirectory } from "./public-share-routes.js";

const MAX_PAGE = 200;
const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const CHANNEL_TREE_MAX = 10_000;
const ARCHIVE_STOP_TARGET_MAX = 200;
const SERIALIZATION_RETRIES = 5;
const CHANNEL_MOVE_FACT_SQL = `SET space_id = $2
          WHERE space_id = $1 AND channel_id = ANY($3::text[])`;
const SPACE_MEMBER_JSONB_SQL = `jsonb_agg(jsonb_build_object(
  'space_id', m.space_id, 'user_id', m.user_id, 'role', m.role,
  'email', m.email, 'display_name', m.display_name, 'created_at', m.created_at,
  'profile_name', u.name, 'profile_handle', u.handle,
  'profile_avatar_url', u.image, 'profile_bio', u.bio,
  'profile_time_zone', u.time_zone, 'profile_version', u.profile_version
) ORDER BY m.user_id)`;

const SPACE_COLUMNS_SQL = "space_id,owner_user_id,name,metadata_json,created_at,updated_at";
const CHANNEL_CORE_COLUMNS_SQL = "channel_id,space_id,name,mode,public_id,public_slug,published_at,metadata_json,version,created_at,updated_at";
const CLOSED_CHANNEL_VISIBLE_HUMANS_SQL = (spaceExpr: string, channelExpr: string) =>
  `SELECT m.user_id FROM data.space_members m
    LEFT JOIN data.channel_access a ON a.space_id = m.space_id
      AND a.channel_id = ${channelExpr} AND a.subject_kind = 'user' AND a.subject_id = m.user_id
    WHERE m.space_id = ${spaceExpr} AND (a.subject_id IS NOT NULL OR m.role IN ('owner', 'admin'))
    ORDER BY m.user_id LIMIT 10000`;

export type SpaceControlPrincipal = { kind: "user" | "agent"; id: string };

export interface ChannelCatalogChangeAudience {
  spaceId: string;
  revision: number;
  recipientUserIds: string[];
}

export const SpaceControlError = defineControlError("SpaceControlError", DetailedControlError);
export type SpaceControlError = InstanceType<typeof SpaceControlError>;

const errNotFound = (code: string, message: string) => () => new SpaceControlError(code, 404, message);
const errConflict = (message: string, code = "conflict") => () => new SpaceControlError(code, 409, message);

function assertVersionMatch(currentVersion: string | number | undefined, expectedVersion: number, message: string): void {
  if ((currentVersion === undefined && expectedVersion !== 0) ||
      (currentVersion !== undefined && Number(currentVersion) !== expectedVersion)) {
    throw new SpaceControlError("conflict", 409, message);
  }
}

function spaceProjection(spaceId: string, entityVersion: number, operation: "upsert" | "tombstone", searchRankSeq?: string) {
  return compact({ entityKind: "space", entityId: spaceId, entityVersion, visibilityScopeId: `space:${spaceId}`, operation, searchRankSeq });
}

async function requiredControlHead(transaction: DatabaseTransaction,
  input: { name: string; spaceId: string; at: string },
  message = "Space control head is unavailable"): Promise<number> {
  const sequence = await advanceSpaceControlHead(transaction, input);
  if (sequence === undefined) throw new SpaceControlError("space_control_head_missing", 500, message);
  return sequence;
}

function rejectBilling(rejection: BillingRejection | null): void {
  if (rejection) throw new SpaceControlError(
    rejection.code, rejection.status, rejection.message, rejection.retryable ?? false, rejection.details,
  );
}

export interface CreatePostgresSpace {
  requestId: string;
  commandId: string;
  spaceId: string;
  ownerUserId: string;
  name: string;
  metadata?: Record<string, unknown>;
  /** The Spaces the product makes for the owner on its own, for the billing policy. */
  personalSpaceIds?: readonly string[];
}

export interface CreatePostgresChannel {
  requestId: string;
  commandId: string;
  channelId: string;
  spaceId: string;
  name: string;
  mode: "open" | "closed";
  principal: SpaceControlPrincipal;
  metadata?: Record<string, unknown>;
  /** The live Agent Instance creating a closed Channel as its owner (the
   *  principal); it is granted the Channel with the owner. */
  creatorAgentInstanceId?: string;
}

interface PostgresActorMutationBase {
  requestId: string;
  commandId: string;
  actorUserId: string;
  at: string;
  expectedVersion?: number;
}

export type PostgresChannelMutation = PostgresActorMutationBase & {
  kind: "channel_configure";
  channelId: string;
  expectedRevision?: number;
  actorRunId?: string;
  mode?: "open" | "closed";
  name?: string;
  /**
   * A name xMatrix chose from the conversation itself. It only replaces a
   * name that is still automatic; any other rename makes the name a person's.
   */
  automaticName?: boolean;
  /** Freezes automatic renaming after the initial exchange calibration completes. */
  settleAutomaticName?: boolean;
  restoreRevision?: number;
  topic?: string | null;
  summary?: string | null;
  /**
   * The one-shot task writing `summary`. The summary's source is recorded from it; a
   * summary written without one keeps no source rather than an earlier one.
   */
  summaryAuthor?: AboutTaskAuthor;
  spaceId?: string;
  moveTree?: Array<{ channelId: string; expectedVersion: number }>;
};

export type PostgresSpaceMutation = PostgresActorMutationBase & { spaceId: string } & (
  | { kind: "space_update"; name?: string; metadata?: Record<string, unknown> }
  | { kind: "space_delete"; accountClosure?: AccountSpaceClosureAuthorization }
);

export interface UpdatePostgresSpaceMemberCreationPolicy extends PostgresActorMutationBase {
  spaceId: string;
  agentCreation?: "members" | "admins";
  automationCreation?: "members" | "admins";
}

export type PostgresMembershipMutation = PostgresActorMutationBase & (
  | {
      kind: "space_member_put";
      spaceId: string;
      userId: string;
      role: "admin" | "member" | "viewer" | "participant";
      email?: string;
      name?: string;
      avatarUrl?: string;
    }
  | { kind: "space_member_remove"; spaceId: string; userId: string }
  | {
      kind: "channel_access_put" | "channel_access_remove";
      channelId: string;
      subjectKind: "user" | "agent";
      subjectId: string;
    }
);

export interface CreatePostgresSpaceInvite {
  requestId: string;
  commandId: string;
  spaceId: string;
  actorUserId: string;
  role: "admin" | "member" | "viewer" | "participant";
  admin: boolean;
  expiresInHours?: number;
  maxUses: number | null;
  requiresApproval: boolean;
}

interface SpaceRow extends QueryResultRow {
  space_id: string;
  owner_user_id: string;
  name: string;
  metadata_json: Record<string, unknown> | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface MemberRow extends QueryResultRow {
  space_id: string;
  user_id: string;
  role: string;
  email: string | null;
  display_name: string | null;
  created_at: Date | string;
  profile_name: string | null;
  profile_handle: string | null;
  profile_avatar_url: string | null;
  profile_bio: string | null;
  profile_time_zone: string | null;
  profile_version: string | number | null;
}

interface ChannelRow extends ChannelPresentationRow {
  creator_role?: string;
  explicit_access?: boolean;
  created_by_fallback?: string;
  search_rank_sequence?: string;
  /** Newest live message's timeline sequence; only reads that join it carry it. */
  history_head_sequence?: string | number | null;
  content_revision?: string | number | null;
  /** Newest live message's send time; appends never touch `updated_at`. */
  last_message_at?: Date | string | null;
  /** Member presentation selected with a catalog page, within its transaction. */
  visible_human_ids?: string[];
  /** Whether the reading principal holds Channel write capability (`message_active_command_preflight`). */
  can_write?: boolean;
  can_read?: boolean;
}

/**
 * An Agent principal is the Instance of a Run registered in the Space.
 */
function agentInSpacePredicate(spaceIdSql: string, principalIdSql: string): string {
  return `EXISTS (SELECT 1 FROM data.instances instance
      JOIN data.run_agent_registrations binding ON binding.run_id = instance.run_id
      WHERE binding.space_id = ${spaceIdSql} AND instance.instance_id = ${principalIdSql})`;
}

function missingPlacement(error: unknown): boolean {
  return error instanceof DatabaseContractError && error.message === "Space placement is unavailable";
}

const { text: bounded } = commandFields((field) =>
  new SpaceControlError("invalid_command", 400, `${field} is invalid`));

const pageLimit = (value: number | undefined): number =>
  parseBoundedLimit(value, 100, MAX_PAGE, () => new SpaceControlError("invalid_request", 400, "limit is invalid"));

/** The request, Space and principal fields of a read made in one Space. */
function principalScope(
  input: { requestId: string; spaceId: string; principal: SpaceControlPrincipal },
): { requestId: string; spaceId: string; principalId: string } {
  return {
    requestId: bounded(input.requestId, "requestId", 200),
    spaceId: bounded(input.spaceId, "spaceId"),
    principalId: bounded(input.principal.id, "principal.id"),
  };
}

function userScope(
  input: { requestId: string; spaceId: string; principal: SpaceControlPrincipal },
  forbiddenMessage: string,
): { requestId: string; spaceId: string; principalId: string } {
  const scope = principalScope(input);
  if (input.principal.kind !== "user") {
    throw new SpaceControlError("forbidden", 403, forbiddenMessage);
  }
  return scope;
}

const iso = (value: Date | string): string => checkedStoredIso(value,
  () => new SpaceControlError("postgres_fact_invalid", 500, "PostgreSQL timestamp is invalid"));

function channelNameStorageKey(name: string, channelId: string): string {
  const suffix = channelId.slice(-299);
  if (suffix.length === 299) return suffix;
  return `${portableNameKey(name).slice(0, 298 - suffix.length)}\u001f${suffix}`;
}

const REPLAYED_SPACE_CONTROL_RESULT = Symbol("xmatrix.spaceControlReplayed");

export function markReplayedSpaceControlResult<T extends Record<string, unknown>>(result: T): T {
  Object.defineProperty(result, REPLAYED_SPACE_CONTROL_RESULT, {
    value: true,
    enumerable: false,
    configurable: true,
  });
  return result;
}

export function isReplayedSpaceControlResult(value: unknown): boolean {
  return Boolean(
    value &&
    typeof value === "object" &&
    (value as Record<PropertyKey, unknown>)[REPLAYED_SPACE_CONTROL_RESULT] === true,
  );
}

async function idempotentReplay(
  transaction: DatabaseTransaction,
  spaceId: string,
  commandId: string,
  commandKind: string,
  requestDigest: string,
): Promise<Record<string, unknown> | null> {
  const replay = await readSpaceCommandReplay(transaction, "space_control_idempotency_read_v1",
    { spaceId, commandId, commandKind, requestDigest }, () => new SpaceControlError(
      "idempotency_conflict", 409, "command id was already used for another request"));
  return replay ? markReplayedSpaceControlResult(replay) : null;
}

/** Requires the actor to own or administer the Space. */
async function requireSpaceAdmin(transaction: DatabaseTransaction, name: string, spaceId: string,
  actorUserId: string, code = "forbidden", message = "Space admin required"): Promise<void> {
  await queryRequired(transaction, name,
    "SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2 AND role IN ('owner','admin') LIMIT 1",
    [spaceId, actorUserId], () => new SpaceControlError(code, 403, message));
}

async function upsertMembershipDirectory(transaction: DatabaseTransaction, name: string,
  userId: string, spaceId: string, role: string, version: number, at: string, upsert = true): Promise<void> {
  await execQuery(transaction, name, `INSERT INTO control.user_space_memberships
      (user_id,space_id,role,membership_version,updated_at) VALUES ($1,$2,$3,$4,$5)${upsert
        ? ` ON CONFLICT (user_id,space_id) DO UPDATE SET role = EXCLUDED.role,
            membership_version = EXCLUDED.membership_version, updated_at = EXCLUDED.updated_at` : ""}`,
    [userId, spaceId, role, version, at]);
}

async function advanceSpaceVersion(transaction: DatabaseTransaction, name: string, spaceId: string, at: string): Promise<number> {
  const row = await queryRequired<QueryResultRow & { version: string | number }>(transaction, name,
    "UPDATE data.spaces SET version = version + 1, updated_at = $2 WHERE space_id = $1 RETURNING version",
    [spaceId, at], errNotFound("not_found", "Space not found"));
  return Number(row.version);
}

/** Inserts a Space member and updates the user-Space membership directory (and optionally bumps Space version). */
async function addSpaceMember(transaction: DatabaseTransaction, input: {
  memberName: string; directoryName: string; spaceAdvanceName?: string;
  spaceId: string; userId: string; role: string; version?: number;
  email?: string | null; displayName?: string | null; avatarUrl?: string | null;
  at: string; upsertDirectory?: boolean;
}): Promise<void> {
  const version = input.version ?? 1;
  await insertSpaceMember(transaction, {
    name: input.memberName, spaceId: input.spaceId, userId: input.userId, role: input.role, version,
    email: input.email ?? null, displayName: input.displayName ?? null, avatarUrl: input.avatarUrl ?? null,
    createdAt: input.at, updatedAt: input.at,
  });
  await upsertMembershipDirectory(transaction, input.directoryName, input.userId, input.spaceId,
    input.role, version, input.at, Boolean(input.upsertDirectory));
  if (input.spaceAdvanceName) {
    await execQuery(transaction, input.spaceAdvanceName,
      "UPDATE data.spaces SET version = version + 1, updated_at = $2 WHERE space_id = $1", [input.spaceId, input.at]);
  }
}

async function upsertJoinRequest(transaction: DatabaseTransaction, input: {
  name: string; spaceId: string; inviteId: string; userId: string; role: string;
  email?: string; nameText?: string; avatarUrl?: string; now: string; updateInviteAndRole: boolean;
}): Promise<{ joinRequestId: string; result: Record<string, unknown> }> {
  const joinRequestId = `join:${input.spaceId}:${input.userId}`.slice(0, 300);
  await execQuery(transaction, input.name, `INSERT INTO data.space_join_requests
      (join_request_id,space_id,invite_id,user_id,role,status,email,display_name,
       avatar_url,decided_by_user_id,version,created_at,decided_at)
      VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8,NULL,1,$9,NULL)
      ON CONFLICT (join_request_id) DO UPDATE SET ${input.updateInviteAndRole
        ? "invite_id = EXCLUDED.invite_id, role = EXCLUDED.role, " : ""}status = 'pending',
        email = EXCLUDED.email, display_name = EXCLUDED.display_name, avatar_url = EXCLUDED.avatar_url,
        decided_by_user_id = NULL, decided_at = NULL,
        version = data.space_join_requests.version + 1, created_at = EXCLUDED.created_at`,
    [joinRequestId, input.spaceId, input.inviteId, input.userId, input.role,
      input.email ?? null, input.nameText ?? null, input.avatarUrl ?? null, input.now]);
  return { joinRequestId, result: { joinRequest: { id: joinRequestId, spaceId: input.spaceId, status: "pending" } } };
}

async function assertTargetPlacementFence(transaction: DatabaseTransaction, name: string,
  targetSpaceId: string, shardId: string | undefined, placementEpoch: number | undefined): Promise<void> {
  await queryRequired(transaction, name, `SELECT space_id FROM control.space_placement
      WHERE space_id=$1 AND shard_id=$2 AND placement_epoch=$3 AND state='active' AND target_shard_id IS NULL FOR SHARE`,
    [targetSpaceId, shardId, placementEpoch],
    errConflict("Target Space placement changed; retry after its migration finishes", "transfer_target_moving"));
}

/**
 * Requires the principal to be in the Space: a user by membership, an Agent by
 * an Instance there. Returns a user's role, or null for an Agent. `statement`
 * prefixes the two statement names.
 */
async function requireSpacePrincipal(transaction: DatabaseTransaction, statement: string, spaceId: string,
  kind: SpaceControlPrincipal["kind"], principalId: string): Promise<string | null> {
  if (kind === "user") {
    const role = await spaceMemberRole(transaction, `${statement}_member_v1`, spaceId, principalId);
    if (!role) throw new SpaceControlError("space_not_found", 404, "Space not found");
    return role;
  }
  await queryRequired(transaction, `${statement}_agent_v3`,
    `SELECT 1 AS present WHERE ${agentInSpacePredicate("$2", "$1")}`, [principalId, spaceId],
    errNotFound("channel_not_found", "Channel not found"));
  return null;
}

/**
 * Commits a Space-control command at `commitSequence`: publishes `payload`
 * (by default the command's result) on the Space's control outbox and stores
 * the result as the command's replay.
 */
async function commitSpaceCommand(
  transaction: DatabaseTransaction,
  input: {
    name: string;
    spaceId: string;
    commitSequence: number;
    aggregateKind: "space" | "channel" | "membership" | "space-invite" | "space-join";
    aggregateId: string;
    payload?: unknown;
    commandId: string;
    commandKind: string;
    requestDigest: string;
    result: Record<string, unknown>;
    at: string;
  },
): Promise<void> {
  await writeOutbox(transaction, {
    name: input.name,
    outboxId: `space-control:${input.spaceId}:${input.commitSequence}`,
    spaceId: input.spaceId,
    topic: "space-control",
    aggregateKind: input.aggregateKind,
    aggregateId: input.aggregateId,
    aggregateSequence: input.commitSequence,
    payload: input.payload ?? input.result,
    at: input.at,
  });
  await storeSpaceCommandReplay(transaction, "space_control_idempotency_write_v1", { ...input,
    ttlMs: IDEMPOTENCY_TTL_MS });
}

function memberPermissions(row: QueryResultRow | undefined): Record<string, unknown> {
  return {
    agentCreation: row?.agent_creation_policy === "admins" ? "admins" : "members",
    automationCreation: row?.automation_creation_policy === "admins" ? "admins" : "members",
  };
}

function serializeSpace(
  row: SpaceRow,
  members: readonly MemberRow[],
  policy: QueryResultRow | undefined,
  pendingJoinRequestCount?: number,
): Record<string, unknown> {
  return compact({
    id: row.space_id,
    ownerId: row.owner_user_id,
    name: row.name,
    members: members.map((member) => compact({
      userId: member.user_id,
      role: member.role,
      joinedAt: iso(member.created_at),
      email: optStr(member.email),
      name: optStr(member.profile_name || member.display_name),
      // A person's face is their account's picture alone (protocol faces.ts); the member row's copy is not read.
      avatarUrl: optStr(member.profile_avatar_url),
      handle: optStr(member.profile_handle),
      bio: optStr(member.profile_bio),
      timeZone: optStr(member.profile_time_zone),
      profileVersion: optNum(member.profile_version),
    })),
    pendingJoinRequestCount,
    memberPermissions: memberPermissions(policy),
    metadata: row.metadata_json ?? undefined,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  });
}

function serializeHydratedSpaceRow(row: SpaceRow & {
  members_json: readonly MemberRow[] | null;
  agent_creation_policy: string | null;
  automation_creation_policy: string | null;
  pending_join_request_count: string | number | null;
}): Record<string, unknown> {
  return serializeSpace(
    row,
    Array.isArray(row.members_json) ? row.members_json : [],
    row.agent_creation_policy != null || row.automation_creation_policy != null
      ? { agent_creation_policy: row.agent_creation_policy, automation_creation_policy: row.automation_creation_policy }
      : undefined,
    optNum(row.pending_join_request_count),
  );
}

function serializeChannel(
  row: ChannelRow,
  visibleHumanIds: readonly string[],
  memberPresence: Record<string, unknown> = {},
): Record<string, unknown> {
  const { metadata, createdBy } = channelPresentation(row);
  const historyHeadSequence = Number(row.history_head_sequence ?? 0);
  const contentRevision = Number(row.content_revision ?? 0);
  if (!Number.isSafeInteger(contentRevision) || contentRevision < 0) {
    throw new SpaceControlError("channel_content_revision_invalid", 503, "Channel content revision is invalid");
  }
  // Message appends do not bump `updated_at`; a Channel's activity is the later
  // of its last configuration write and its newest message, as in the paged catalog.
  const updatedAt = row.last_message_at &&
      new Date(row.last_message_at).getTime() > new Date(row.updated_at).getTime()
    ? iso(row.last_message_at)
    : iso(row.updated_at);
  return compact({
    ...channelIdentity(row),
    messageCount: historyHeadSequence,
    historyHeadSequence,
    contentAuthority: { protocolVersion: 1, contentRevision },
    projectionCacheScopeId: channelVisibilityScope({ mode: row.mode, channelId: row.channel_id, spaceId: row.space_id }),
    metadata: metadata ?? undefined,
    visibleHumanMemberIds: row.mode === "closed"
      ? visibleHumanIds.map((id) => `user:${id}`).sort() : undefined,
    memberPresence,
    memberReadSequences: {},
    createdBy,
    createdAt: iso(row.created_at),
    updatedAt,
  });
}

function channelScope(row: Pick<ChannelRow, "channel_id" | "space_id" | "mode">): string {
  return channelVisibilityScope({ mode: row.mode, channelId: row.channel_id, spaceId: row.space_id });
}

function projectionMutation(
  row: ChannelRow,
  entityVersion: number,
  operation: "upsert" | "tombstone",
): Record<string, unknown> {
  return compact({
    entityKind: "channel",
    entityId: row.channel_id,
    entityVersion,
    visibilityScopeId: channelScope(row),
    operation,
    searchRankSeq: optStr(row.search_rank_sequence),
  });
}

function runMetadataRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

async function terminalizeArchivedChannelTree(
  transaction: DatabaseTransaction,
  channelIds: readonly string[],
  at: string,
): Promise<{ archiveStopTargets: Record<string, unknown>[]; instancesKilled: number }> {
  if (channelIds.length === 0) return { archiveStopTargets: [], instancesKilled: 0 };
  const liveRows = await queryRows<QueryResultRow & {
    instance_id: string; instance_status: string; instance_version: string | number;
    run_id: string; run_status: string; run_version: string | number;
    owner_user_id: string; machine_owner_user_id: string; metadata_json: Record<string, unknown> | null;
  }>(transaction, "channel_archive_live_targets_v2", `SELECT
        i.instance_id, i.status AS instance_status, i.version AS instance_version,
        r.run_id, r.status AS run_status, r.version AS run_version,
        r.owner_user_id, b.owner_user_id AS machine_owner_user_id, r.metadata_json
      FROM data.instances i
      JOIN data.runs r ON r.run_id = i.run_id
      JOIN data.run_agent_registrations b ON b.run_id = r.run_id
      WHERE i.channel_id = ANY($1::text[]) AND r.channel_id = ANY($1::text[])
        AND (i.status <> 'offline' OR r.status IN (${ACTIVE_RUN_STATUS_SQL}))
      ORDER BY i.instance_id LIMIT ${ARCHIVE_STOP_TARGET_MAX + 1}`,
    [channelIds], ARCHIVE_STOP_TARGET_MAX + 1);
  if (liveRows.length > ARCHIVE_STOP_TARGET_MAX) {
    throw new SpaceControlError("conflict", 409, "archive stop target set exceeds its bound");
  }
  const archiveStopTargets: Record<string, unknown>[] = [];
  const stoppedRuns = new Set<string>();
  for (const live of liveRows) {
    if (live.instance_status !== "offline") {
      await queryRequired(transaction, "channel_archive_instance_stop_v1",
        `UPDATE data.instances SET status = 'offline', version = version + 1, updated_at = $2
          WHERE instance_id = $1 AND version = $3 AND status = $4 RETURNING instance_id`,
        [live.instance_id, at, live.instance_version, live.instance_status],
        errConflict("instance archive stop conflict"));
    }
    if (isActiveRunStatus(live.run_status) && !stoppedRuns.has(live.run_id)) {
      stoppedRuns.add(live.run_id);
      await queryRequired(transaction, "channel_archive_run_stop_v1",
        `UPDATE data.runs SET status = 'stopped', version = version + 1, updated_at = $2, finished_at = $2
          WHERE run_id = $1 AND owner_user_id = $3 AND version = $4 AND status = $5 RETURNING run_id`,
        [live.run_id, at, live.owner_user_id, live.run_version, live.run_status],
        errConflict("run archive stop conflict"));
    }
    const metadata = runMetadataRecord(live.metadata_json);
    const machineId = typeof metadata.machineId === "string" ? metadata.machineId : "";
    const hostId = typeof metadata.hostId === "string" ? metadata.hostId : "";
    if (!machineId) continue;
    archiveStopTargets.push(compact({
      instanceId: live.instance_id,
      runId: live.run_id,
      agentId: live.instance_id,
      ownerUserId: live.owner_user_id,
      machineOwnerUserId: live.machine_owner_user_id,
      machineId,
      hostId,
      executionKey: typeof metadata.executionKey === "string" ? metadata.executionKey : undefined,
    }));
  }
  return { archiveStopTargets, instancesKilled: liveRows.length };
}

/**
 * Record who wrote a Channel's summary, when, and the sequence of the newest
 * message they read; a cleared or unattributed summary keeps no source at all.
 */
function recordSummarySource(
  metadata: Record<string, unknown>,
  input: Pick<Extract<PostgresChannelMutation, { kind: "channel_configure" }>, "summary" | "summaryAuthor">,
  at: string,
): void {
  delete metadata.summarySource;
  const author = input.summaryAuthor;
  if (input.summary === null || input.summary === undefined || !author) return;
  metadata.summarySource = compact({
    author: { kind: "task", agentName: author.agentName },
    generatedAt: at,
    throughSequence: author.throughSequence > 0 ? author.throughSequence : undefined,
    throughContentRevision: author.throughContentRevision !== undefined
      && Number.isSafeInteger(author.throughContentRevision) && author.throughContentRevision >= 0
      ? author.throughContentRevision : undefined,
  });
}

function applyChannelTopicSummaryPatch(
  metadata: Record<string, unknown>,
  input: Pick<Extract<PostgresChannelMutation, { kind: "channel_configure" }>, "topic" | "summary" | "summaryAuthor">,
  at: string,
): void {
  if (input.topic !== undefined) {
    if (input.topic === null) delete metadata.topic;
    else metadata.topic = input.topic.trim();
  }
  if (input.summary !== undefined) {
    if (input.summary === null) delete metadata.summary;
    else metadata.summary = input.summary.trim();
    recordSummarySource(metadata, input, at);
  }
}

/**
 * A Channel tree leaving its Space takes no source-Space authority with it:
 * Channel-bound trace authority ends,
 * App subscriptions are removed, and unfinished routing and reborn work is
 * cancelled. Live Runs are stopped separately by terminalizeArchivedChannelTree.
 */
async function releaseChannelTreeForMove(
  transaction: DatabaseTransaction,
  channelIds: readonly string[],
  at: string,
): Promise<void> {
  await execQuery(transaction, "channel_move_expire_trace_access_v1",
    `UPDATE data.trace_access_grants SET status='expired', version=version+1,
        decided_at=COALESCE(decided_at,$2),
        expires_at=CASE WHEN expires_at IS NULL OR expires_at>$2 THEN $2 ELSE expires_at END
      WHERE channel_id=ANY($1::text[]) AND duration='channel' AND status IN ('pending','approved')`, [channelIds, at]);
  await execQuery(transaction, "channel_move_remove_app_relations_v1",
    "DELETE FROM data.app_source_relations WHERE channel_id=ANY($1::text[])", [channelIds]);
  await execQuery(transaction, "channel_move_remove_app_action_requests_v1",
    "DELETE FROM data.app_connector_action_requests WHERE channel_id=ANY($1::text[])", [channelIds]);
  await execQuery(transaction, "channel_move_fail_reborn_v1",
    `UPDATE data.agent_reborn_intents SET state='failed', error_code='channel_moved',
        lease_owner=NULL, lease_until=NULL, updated_at=$2
      WHERE channel_id=ANY($1::text[]) AND state IN ('waiting','prepared')`, [channelIds, at]);
}

function uniqueViolation(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error &&
    (error as { code?: unknown }).code === "23505");
}

const CHANNEL_MOVE_FACT_STEPS: ReadonlyArray<readonly [name: string, table: string, kind: "update" | "delete"]> = [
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
  ["channel_move_quota_retries_v1", "agent_quota_retries", "delete"],
  ["channel_move_agent_message_executions_v1", "agent_message_executions", "update"],
  // A program and its requests move together: their foreign key is checked at commit.
  ["channel_move_norn_programs_v1", "norn_programs", "update"],
  ["channel_move_norn_requests_v1", "norn_requests", "update"],
  ["channel_move_norn_notices_v1", "norn_notices", "update"],
  ["channel_move_norn_event_deliveries_v1", "norn_event_deliveries", "update"],
  ["channel_move_channel_message_sequences_v1", "channel_message_sequences", "update"],
  ["channel_move_message_sequence_reservations_v1", "message_sequence_reservations", "update"],
];

async function moveChannelSpaceFacts(
  transaction: DatabaseTransaction,
  sourceSpaceId: string,
  targetSpaceId: string,
  channelIds: readonly string[],
): Promise<void> {
  const values = [sourceSpaceId, targetSpaceId, channelIds];
  await execQuery(transaction, "channel_move_channel_metadata_revisions_v1",
    `UPDATE data.channel_metadata_revisions ${CHANNEL_MOVE_FACT_SQL}`, values);
  // Reborn history follows its Channel; releaseChannelTreeForMove has already
  // ended any of it that was still in progress.
  await execQuery(transaction, "channel_move_reborn_intents_v1",
    `UPDATE data.agent_reborn_intents ${CHANNEL_MOVE_FACT_SQL}`, values);
  try {
    for (const [name, table, kind] of CHANNEL_MOVE_FACT_STEPS) {
      const updateScope = table === "messages"
        ? `${CHANNEL_MOVE_FACT_SQL} AND container_kind = 'channel' AND (home_container_id IS NULL OR home_container_id = channel_id)`
        : CHANNEL_MOVE_FACT_SQL;
      await execQuery(transaction, name, kind === "update"
        ? `UPDATE data.${table} ${updateScope}`
        : `DELETE FROM data.${table} WHERE space_id=$1 AND channel_id=ANY($2::text[])`,
        kind === "update" ? values : [sourceSpaceId, channelIds]);
    }
  } catch (error) {
    if (uniqueViolation(error)) {
      throw new SpaceControlError("conflict", 409, "Channel message facts collide in the target Space");
    }
    throw error;
  }
}

/** An optional expected version must be a safe integer no smaller than `minimum`. */
function requireExpectedVersion(value: number | undefined, minimum: 0 | 1): void {
  if (value !== undefined && (!Number.isSafeInteger(value) || value < minimum)) {
    throw new SpaceControlError("invalid_command", 400, "expectedVersion is invalid");
  }
}

/** The fields of a command a user sends about one Space. */
function actorCommand(input: { requestId: string; commandId: string; actorUserId: string; spaceId: string }) {
  return {
    requestId: bounded(input.requestId, "requestId", 200),
    commandId: bounded(input.commandId, "commandId"),
    actorUserId: bounded(input.actorUserId, "actorUserId"),
    spaceId: bounded(input.spaceId, "spaceId"),
  };
}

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

  /**
   * Runs `work` in one serializable transaction on the writable placement of
   * `space`: a placement the caller already resolved, or a Space id to resolve now.
   */
  private async inSpace<T>(requestId: string, operation: string, space: string | SpacePlacement,
    work: (transaction: DatabaseTransaction) => Promise<T>): Promise<T> {
    const { spaceId, shardId, placementEpoch } = typeof space === "string"
      ? await this.placement(requestId, operation, space) : space;
    return this.transaction({ isolation: "serializable", requestId, operation,
      placement: { spaceId, shardId, placementEpoch } }, work);
  }

  /**
   * Runs an idempotent Space-scoped command in a serializable transaction:
   * checks `idempotentReplay`, executes `work` (providing a memoized
   * `advanceHead`), and commits outbox + replay when not skipped.
   */
  private async inSpaceCommand(input: {
    requestId: string; operation: string; space: string | SpacePlacement;
    commandId: string; commandKind: string; requestDigest: string;
    headName: string; outboxName: string;
    aggregateKind: "space" | "channel" | "membership" | "space-invite" | "space-join";
    beforeReplay?: (transaction: DatabaseTransaction) => Promise<void>;
  }, work: (
    transaction: DatabaseTransaction,
    advanceHead: (at: string) => Promise<number>,
  ) => Promise<{
    result: Record<string, unknown>;
    aggregateId?: string;
    payload?: unknown;
    at?: string;
    skipStore?: boolean;
  }>): Promise<Record<string, unknown>> {
    const spaceId = typeof input.space === "string" ? input.space : input.space.spaceId;
    return this.inSpace(input.requestId, input.operation, input.space, async (transaction) => {
      if (input.beforeReplay) await input.beforeReplay(transaction);
      const replay = await idempotentReplay(
        transaction, spaceId, input.commandId, input.commandKind, input.requestDigest,
      );
      if (replay) return replay;
      let commitSequence: number | undefined;
      const advanceHead = async (at: string) => {
        commitSequence ??= await requiredControlHead(transaction, { name: input.headName, spaceId, at });
        return commitSequence;
      };
      const outcome = await work(transaction, advanceHead);
      if (!outcome.skipStore) {
        const at = outcome.at!;
        await commitSpaceCommand(transaction, {
          name: input.outboxName, spaceId, commitSequence: await advanceHead(at),
          aggregateKind: input.aggregateKind, aggregateId: outcome.aggregateId!,
          payload: outcome.payload, commandId: input.commandId, commandKind: input.commandKind,
          requestDigest: input.requestDigest, result: outcome.result, at,
        });
      }
      return outcome.result;
    });
  }

  private async inSpaceSingleRead<T>(requestId: string, operation: string, space: string | SpacePlacement,
    work: (transaction: DatabaseTransaction) => Promise<T>): Promise<T> {
    const { spaceId, shardId, placementEpoch } = typeof space === "string"
      ? await this.placement(requestId, operation, space) : space;
    return runControlCommand(this.database, {
      context: { requestId, operation, placement: { spaceId, shardId, placementEpoch } },
      singleRead: true,
    }, work);
  }

  private async inSpaceSingleReadStatements<T>(requestId: string, operation: string, space: string | SpacePlacement,
    work: (transaction: DatabaseTransaction, placement: SpacePlacement) => Promise<T>): Promise<T> {
    const placement = typeof space === "string"
      ? await this.placement(requestId, operation, space) : space;
    return withSingleReadStatements(this.database, {
      requestId,
      operation,
      placement: { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, (transaction) => work(transaction, placement));
  }

  private async transaction<T>(context: DatabaseRequestContext,
    operation: (transaction: DatabaseTransaction) => Promise<T>): Promise<T> {
    // Retry only a PostgreSQL serialization failure: its transaction is known to have rolled back.
    // Unknown commit results and domain conflicts retain their original recovery contract.
    let previousError: unknown;
    for (let attempt = 0; ; attempt++) {
      try { return await this.database.transaction(context, operation); }
      catch (error) {
        if (previousError !== undefined) linkDatabaseFailures(error, previousError);
        if (attempt >= SERIALIZATION_RETRIES || !error || typeof error !== "object" ||
            !("code" in error) || error.code !== "40001") throw error;
        previousError = error;
      }
      // Writers of one Space advance the same control head, and Run state commits
      // there in bursts (2026-10-13: eight in 670 ms), so the wait doubles until
      // it outlasts one: up to about 1.9 s in all.
      await new Promise(resolve => setTimeout(resolve, 2 ** attempt * (20 + Math.random() * 40)));
    }
  }

  private async placement(requestId: string, operation: string, spaceId: string): Promise<SpacePlacement> {
    return this.placements.resolveWritable({ requestId, operation: `${operation}.placement` }, spaceId,
      () => new SpaceControlError("space_placement_unavailable", 503, "Space placement is not writable", true),
      () => new SpaceControlError("space_not_found", 404, "Space not found"));
  }

  private async publishCurrentChannelRoutes(
    requestId: string, sourcePlacement: SpacePlacement, channelIds: readonly string[],
  ): Promise<void> {
    if (channelIds.length === 0) return;
    const rows = await this.inSpaceSingleRead(requestId, "channel.directory-source", sourcePlacement, (tx) =>
      queryRows<QueryResultRow & { channel_id: string; space_id: string; public_id: string | null; version: string | number; updated_at: string }>(
        tx, "channel_space_directory_source_v2",
        `SELECT channel_id, space_id, public_id, version, updated_at FROM data.channels
          WHERE channel_id = ANY($1::text[]) ORDER BY channel_id LIMIT 10000`, [channelIds], 10_000));
    if (rows.length !== new Set(channelIds).size) {
      throw new SpaceControlError("channel_directory_source_incomplete", 503, "Channel directory source is incomplete", true);
    }
    const placementBySpace = new Map<string, SpacePlacement>([[sourcePlacement.spaceId, sourcePlacement]]);
    for (const spaceId of new Set(rows.map((row) => row.space_id))) {
      if (!placementBySpace.has(spaceId)) {
        placementBySpace.set(spaceId, await this.placement(requestId, "channel.directory-target", spaceId));
      }
    }
    await this.channelDirectory.publishMany({ requestId, operation: "channel.directory-publish" },
      rows.map((row): ChannelSpaceDirectoryMutation => {
        const current = placementBySpace.get(row.space_id)!;
        return {
          channelId: row.channel_id, spaceId: row.space_id, shardId: current.shardId,
          placementEpoch: current.placementEpoch, entityVersion: Number(row.version),
          state: "active", updatedAt: row.updated_at,
        };
      }));
    if (typeof this.database?.transaction === "function") {
      const targetsBySpace = new Map<string, { targetId: string; publicId: string | null }[]>();
      for (const row of rows) {
        (targetsBySpace.get(row.space_id) ?? targetsBySpace.set(row.space_id, []).get(row.space_id)!)
          .push({ targetId: row.channel_id, publicId: row.public_id });
      }
      for (const [targetSpaceId, targets] of targetsBySpace) {
        await this.publicShareRoutes.syncTargetSpace(
          { requestId, operation: "channel.public_route.sync_space" },
          { kind: "channel", targetSpaceId, targets },
        );
      }
    }
  }

  private async publishCurrentMembershipRoute(
    requestId: string, currentPlacement: SpacePlacement, userId: string,
  ): Promise<void> {
    const source = await this.inSpaceSingleRead(requestId, "membership.directory-source", currentPlacement, (tx) =>
      queryRequired<QueryResultRow & {
        commit_sequence: string | number; head_updated_at: string;
        role: "owner" | "admin" | "member" | "viewer" | null;
        membership_version: string | number | null; membership_updated_at: string | null;
      }>(tx, "user_space_membership_route_source_v1", `SELECT head.commit_sequence, head.updated_at AS head_updated_at,
          member.role, member.version AS membership_version, member.updated_at AS membership_updated_at
        FROM data.space_control_heads head
        LEFT JOIN data.space_members member ON member.space_id = head.space_id AND member.user_id = $2
        WHERE head.space_id = $1 LIMIT 1`, [currentPlacement.spaceId, userId],
        () => new SpaceControlError("membership_directory_source_incomplete", 503,
          "Membership directory source is incomplete", true)));
    const active = source.role !== null && source.membership_version !== null;
    const routeVersion = Number(source.commit_sequence);
    await this.membershipDirectory.publish({ requestId, operation: "membership.directory-publish" }, {
      userId, spaceId: currentPlacement.spaceId, role: active ? source.role! : "viewer",
      shardId: currentPlacement.shardId, placementEpoch: currentPlacement.placementEpoch,
      membershipVersion: active ? Number(source.membership_version) : routeVersion,
      routeVersion, state: active ? "active" : "deleted",
      updatedAt: active ? source.membership_updated_at! : source.head_updated_at,
    });
  }

  private async publishEntityRoute(
    requestId: string, currentPlacement: SpacePlacement, entityKind: EntitySpaceRouteKind,
    entityId: string, sourceQuery: { name: string; table: string; keyColumn: string },
  ): Promise<void> {
    const source = await this.inSpaceSingleRead(requestId, `${entityKind}.directory-source`, currentPlacement, (tx) =>
      queryRequired<QueryResultRow & { entity_version: string | number; route_version: string | number; updated_at: string }>(
        tx, sourceQuery.name, `SELECT entity.version AS entity_version, head.commit_sequence AS route_version, head.updated_at
          FROM ${sourceQuery.table} entity JOIN data.space_control_heads head ON head.space_id = entity.space_id
          WHERE entity.space_id = $1 AND entity.${sourceQuery.keyColumn} = $2 LIMIT 1`,
        [currentPlacement.spaceId, entityId],
        () => new SpaceControlError("entity_directory_source_incomplete", 503,
          "Entity directory source is incomplete", true)));
    await this.entityDirectory.publish({ requestId, operation: `${entityKind}.directory-publish` }, {
      kind: entityKind, entityId, spaceId: currentPlacement.spaceId, shardId: currentPlacement.shardId,
      placementEpoch: currentPlacement.placementEpoch, entityVersion: Number(source.entity_version),
      routeVersion: Number(source.route_version), state: "active", updatedAt: source.updated_at,
    });
  }

  private publishInviteRoute(requestId: string, placement: SpacePlacement, tokenHash: string): Promise<void> {
    return this.publishEntityRoute(requestId, placement, "space-invite", tokenHash,
      { name: "space_invite_route_source_v1", table: "data.space_invites", keyColumn: "token_hash" });
  }

  private publishJoinRequestRoute(requestId: string, placement: SpacePlacement, joinRequestId: string): Promise<void> {
    return this.publishEntityRoute(requestId, placement, "space-join-request", joinRequestId,
      { name: "space_join_request_route_source_v1", table: "data.space_join_requests", keyColumn: "join_request_id" });
  }

  async createSpace(input: CreatePostgresSpace): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const commandId = bounded(input.commandId, "commandId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const ownerUserId = bounded(input.ownerUserId, "ownerUserId");
    const name = bounded(input.name, "name");
    const requestDigest = await digest({
      commandId, spaceId, ownerUserId, name, metadata: input.metadata ?? null,
    });
    return this.transaction({ requestId, operation: "space.create" }, async (transaction) => {
      const replay = await idempotentReplay(transaction, spaceId, commandId, "create-space", requestDigest);
      if (replay) return replay;
      if (await queryOne(transaction, "space_create_conflict_v1",
        "SELECT space_id FROM data.spaces WHERE space_id = $1 LIMIT 1", [spaceId])) {
        throw new SpaceControlError("space_exists", 409, "space id already exists");
      }
      const now = new Date().toISOString();
      rejectBilling(await this.billing.spaceCreation(transaction, {
        ownerUserId, now, personalSpaceIds: input.personalSpaceIds ?? [],
      }));
      const admission = await queryOne<QueryResultRow & { state: string }>(transaction, "space_shard_admission_v1",
        "SELECT state FROM control.postgres_shards WHERE shard_id = $1 FOR SHARE", [this.shardId]);
      if (admission?.state !== "active") {
        throw new SpaceControlError("postgres_shard_admission_closed", 503,
          "PostgreSQL shard is not accepting new Spaces", true,
          { shardId: this.shardId, state: admission?.state ?? "missing" });
      }
      const searchRankSeq = (await queryOne<QueryResultRow & { value: string }>(transaction, "space_search_rank_allocate_v1",
        "SELECT 'pg:' || lpad(nextval('data.search_rank_sequence_v1')::text, 20, '0') AS value"))!.value;
      await execQuery(transaction, "space_placement_create_v1", `INSERT INTO control.space_placement
          (space_id, shard_id, placement_epoch, state, target_shard_id, plan_class, created_at, updated_at)
          VALUES ($1, $2, 1, 'active', NULL, 'migration-default', $3, $3)`, [spaceId, this.shardId, now]);
      await execQuery(transaction, "space_create_v2", `INSERT INTO data.spaces
          (space_id, owner_user_id, name, search_rank_sequence, version, metadata_json, created_at, updated_at)
          VALUES ($1, $2, $3, $4, 1, $5::jsonb, $6, $6)`,
        [spaceId, ownerUserId, name, searchRankSeq, input.metadata ? JSON.stringify(input.metadata) : null, now]);
      await addSpaceMember(transaction, {
        memberName: "space_owner_create_v1", directoryName: "user_space_directory_create_v1",
        spaceId, userId: ownerUserId, role: "owner", at: now,
      });
      await execQuery(transaction, "user_space_membership_route_create_v1", `INSERT INTO control.user_space_membership_routes
          (user_id,space_id,role,shard_id,placement_epoch,membership_version,route_version,state,updated_at)
          VALUES ($1,$2,'owner',$3,1,1,1,'active',$4)`, [ownerUserId, spaceId, this.shardId, now]);
      await this.billing.spaceCreated(transaction, { spaceId, now });
      await execQuery(transaction, "space_control_head_create_v1",
        "INSERT INTO data.space_control_heads (space_id, commit_sequence, updated_at) VALUES ($1, 1, $2)", [spaceId, now]);
      const result: Record<string, unknown> = compact({
        id: spaceId, ownerUserId, name, metadata: input.metadata,
        version: 1, searchRankSeq, changeSeq: 1, createdAt: now, updatedAt: now,
      });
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
    let closureMode = closure ? assertAccountSpaceClosureAuthorization(closure, actorUserId, spaceId) : undefined;
    const at = iso(input.at);
    requireExpectedVersion(input.expectedVersion, 1);
    const requestDigest = await digest(input);
    return this.inSpaceCommand({
      requestId, operation: `space.${input.kind}`, space: spaceId,
      commandId, commandKind: input.kind, requestDigest,
      headName: "space_mutation_head_v1", outboxName: "space_mutation_outbox_v1", aggregateKind: "space",
      beforeReplay: closure ? (tx) => assertAccountSpaceActionAdmitted(tx, actorUserId) : undefined,
    }, async (transaction, advanceHead) => {
      const current = await queryRequired<SpaceRow & { version: string | number; search_rank_sequence: string }>(
        transaction, "space_mutation_lock_v2",
        `SELECT ${SPACE_COLUMNS_SQL},version,search_rank_sequence FROM data.spaces WHERE space_id = $1 FOR UPDATE`,
        [spaceId], errNotFound("not_found", "Space not found"));
      if (closure) {
        closureMode = assertAccountSpaceClosureAuthorization(closure, actorUserId, spaceId, current.name);
        if (current.owner_user_id !== actorUserId) throw new SpaceControlError("forbidden", 403, "Space owner required");
        if (closureMode === "admin_solo" && await queryOne(transaction, "space_delete_admin_solo_check_v1",
          "SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id <> $2 LIMIT 1", [spaceId, actorUserId])) {
          throw new SpaceControlError("admin_delete_shared_owned_space", 409,
            "Cannot close a Space that has other members during admin account deletion");
        }
      }
      if (input.kind === "space_delete") {
        // Its owner asking again gets the scheduled deletion back, so a client
        // retry can re-arm the purge clock without a second mutation.
        const scheduled = await lockSpaceDeletion(transaction, spaceId);
        if (scheduled?.state === "scheduled" && scheduled.owner_user_id === actorUserId) {
          return {
            skipStore: true,
            result: {
              commandId, kind: input.kind, entityId: spaceId, entityVersion: Number(current.version),
              reused: true, projectionMutations: [], recipientChanges: [], stopTargets: [], instancesKilled: 0,
              deletion: serializeSpaceDeletion(scheduled),
            },
          };
        }
      }
      const expectedVersion = input.expectedVersion ?? Number(current.version);
      assertVersionMatch(current.version, expectedVersion, "Space version conflict");
      const role = await spaceMemberRole(transaction, "space_mutation_actor_v1", spaceId, actorUserId);
      if (input.kind === "space_delete" ? role !== "owner" : role !== "owner" && role !== "admin") {
        throw new SpaceControlError("forbidden", 403, input.kind === "space_delete" ? "Space owner required" : "Space admin required");
      }
      const nextVersion = expectedVersion + 1;
      const projectionMutations = [spaceProjection(
        spaceId, nextVersion, input.kind === "space_delete" ? "tombstone" : "upsert", current.search_rank_sequence,
      )];
      if (input.kind === "space_update") {
        const name = input.name === undefined ? current.name : bounded(input.name, "name", 200);
        await queryRequired(transaction, "space_update_v2", `UPDATE data.spaces SET name=$2,metadata_json=$3::jsonb,
            version=$4,updated_at=$5 WHERE space_id=$1 AND version=$6 RETURNING space_id`,
          [spaceId, name, input.metadata === undefined
            ? current.metadata_json === null ? null : JSON.stringify(current.metadata_json)
            : JSON.stringify(input.metadata), nextVersion, at, expectedVersion], errConflict("Space changed"));
      } else {
        rejectBilling(await this.billing.spaceDeletion(transaction, {
          spaceId, now: at, ...(closureMode === "self" ? { intent: "account-deletion" as const } : {}),
        }));
        await queryRequired(transaction, "space_delete_advance_v1",
          "UPDATE data.spaces SET version=$2, updated_at=$3 WHERE space_id=$1 AND version=$4 RETURNING space_id",
          [spaceId, nextVersion, at, expectedVersion], errConflict("Space changed"));
      }
      const commitSequence = await advanceHead(at);
      const result: Record<string, unknown> = {
        commandId, kind: input.kind, entityId: spaceId, entityVersion: nextVersion,
        reused: false, projectionMutations, recipientChanges: [],
      };
      if (input.kind === "space_delete") {
        const { deletion, members } = await scheduleSpaceDeletion(transaction, {
          spaceId, spaceName: current.name, ownerUserId: actorUserId, at, commitSequence,
        });
        const channels = await queryRows<QueryResultRow & { channel_id: string }>(transaction, "space_delete_channels_v1",
          `SELECT channel_id FROM data.channels WHERE space_id=$1 ORDER BY channel_id LIMIT ${CHANNEL_TREE_MAX}`,
          [spaceId], CHANNEL_TREE_MAX);
        if (channels.length >= CHANNEL_TREE_MAX) {
          throw new SpaceControlError("conflict", 409, "Space has too many Channels to delete at once");
        }
        const stopped = await terminalizeArchivedChannelTree(transaction, channels.map((row) => row.channel_id), at);
        Object.assign(result, {
          deletion, stopTargets: stopped.archiveStopTargets, instancesKilled: stopped.instancesKilled,
          recipientChanges: members.map((member) => ({
            userId: member.userId, visibilityScopeId: `space:${spaceId}`, change: "revoked",
          })),
        });
      }
      return { result, aggregateId: spaceId, at };
    });
  }

  /** The owner's restore of a Space whose deletion has not started purging. */
  async restoreSpace(input: {
    requestId: string; commandId: string; actorUserId: string; spaceId: string; at: string;
  }): Promise<Record<string, unknown>> {
    const { requestId, commandId, actorUserId, spaceId } = actorCommand(input);
    const at = iso(input.at);
    // A purged Space has no placement left; to its owner it is simply gone.
    const placement = await this.placement(requestId, "space.space_restore", spaceId).catch((error: unknown) => {
      if (error instanceof SpaceControlError && error.code === "space_not_found") {
        throw new SpaceControlError("not_found", 404, "Space not found");
      }
      throw error;
    });
    const requestDigest = await digest(input);
    return this.inSpaceCommand({
      requestId, operation: "space.space_restore", space: placement,
      commandId, commandKind: "space_restore", requestDigest,
      headName: "space_restore_head_v1", outboxName: "space_mutation_outbox_v1", aggregateKind: "space",
      beforeReplay: (tx) => assertAccountSpaceActionAdmitted(tx, actorUserId),
    }, async (transaction, advanceHead) => {
      const deletion = await lockSpaceDeletion(transaction, spaceId);
      // Only the owner learns that a deleted Space exists.
      if (!deletion || deletion.owner_user_id !== actorUserId) {
        throw new SpaceControlError("not_found", 404, "Space not found");
      }
      if (deletion.state !== "scheduled") {
        throw new SpaceControlError("space_purge_started", 409, "Space deletion has already started");
      }
      const current = await queryRequired<QueryResultRow & { version: string | number; search_rank_sequence: string }>(
        transaction, "space_restore_lock_v1",
        "SELECT version,search_rank_sequence FROM data.spaces WHERE space_id=$1 FOR UPDATE",
        [spaceId], errNotFound("not_found", "Space not found"));
      const nextVersion = Number(current.version) + 1;
      await execQuery(transaction, "space_restore_advance_v1",
        "UPDATE data.spaces SET version=$2, updated_at=$3 WHERE space_id=$1", [spaceId, nextVersion, at]);
      const commitSequence = await advanceHead(at);
      const deletedAccounts = await this.database.transaction({ requestId, operation: "space.restore-account-status" },
        (tx) => queryRows<{ user_id: string }>(tx, "space_restore_deleted_accounts_v2",
          `SELECT member.user_id FROM unnest($1::text[]) AS member(user_id) WHERE ${accountRevokedSql("member.user_id")}`,
          [[...new Set([deletion.owner_user_id, ...(deletion.members_json ?? []).map((member) => member.userId)])]], 10_000));
      if (deletedAccounts.some((row) => row.user_id === actorUserId)) {
        throw new SpaceControlError("forbidden", 403, "Deleted accounts cannot restore Spaces");
      }
      const members = await restoreSpaceDeletion(transaction, {
        deletedUserIds: deletedAccounts.map((row) => row.user_id), deletion, at, commitSequence,
        placement: { shardId: placement.shardId, placementEpoch: placement.placementEpoch },
      });
      return {
        aggregateId: spaceId, at,
        result: {
          commandId, kind: "space_restore", entityId: spaceId, entityVersion: nextVersion, reused: false,
          projectionMutations: [spaceProjection(spaceId, nextVersion, "upsert", current.search_rank_sequence)],
          recipientChanges: members.map((member) => ({
            userId: member.userId, visibilityScopeId: `space:${spaceId}`, change: "granted",
          })),
        },
      };
    });
  }

  /** Spaces this user deleted that they can still restore. */
  async listSpaceDeletions(input: {
    requestId: string; ownerUserId: string;
  }): Promise<Record<string, unknown>[]> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const ownerUserId = bounded(input.ownerUserId, "ownerUserId");
    return runControlCommand(this.database, {
      context: { requestId, operation: "space.deletions.list" }, singleRead: true,
    }, (transaction) => listScheduledSpaceDeletions(transaction, ownerUserId));
  }

  /**
   * One bounded step of a due Space purge. `objects` asks the caller to delete
   * those R2 keys and report back through {@link recordSpacePurgeObjects}.
   */
  async purgeSpaceStep(input: { requestId: string; spaceId: string; now: string }): Promise<SpacePurgeStep> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    const now = iso(input.now);
    const context = { isolation: "serializable" as const, requestId, operation: "space.purge" };
    const placement = await this.placements.resolve({ requestId, operation: "space.purge.placement" }, spaceId)
      .catch((error: unknown) => {
        if (missingPlacement(error)) return null;
        throw error;
      });
    if (!placement) {
      // Only a completed purge removes the placement; anything else is not ours to touch.
      const deletion = await this.transaction(context, (transaction) => readSpaceDeletion(transaction, spaceId));
      if (!deletion) return { status: "absent" };
      if (deletion.state === "completed") return { status: "completed", deletion };
      throw new SpaceControlError("space_placement_unavailable", 503, "Space placement is unavailable", true);
    }
    if (placement.state !== "active" || placement.targetShardId !== null) {
      throw new SpaceControlError("space_placement_unavailable", 503, "Space placement is not writable", true);
    }
    const fenced = { ...context, placement: {
      spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch,
    } };
    const step = await this.transaction(fenced, (transaction) => nextSpacePurgeStep(transaction, { spaceId, now }));
    if (step.status !== "finalize") return step;
    const completed = await this.transaction(fenced, (transaction) => finalizeSpacePurge(transaction, { spaceId, now }));
    if (!completed) return step;
    // The finalizing transaction removed the placement; no hint may outlive it.
    this.database.placementHints?.forget(spaceId);
    return { status: "completed", deletion: completed };
  }

  async recordSpacePurgeObjects(input: {
    requestId: string; spaceId: string; cursor: string; exhausted: boolean; deleted: number; now: string;
  }): Promise<boolean> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    if (!Number.isSafeInteger(input.deleted) || input.deleted < 0) {
      throw new SpaceControlError("invalid_command", 400, "deleted count is invalid");
    }
    return this.inSpace(requestId, "space.purge.objects", spaceId, (transaction) => recordSpacePurgeObjects(transaction, {
      spaceId, cursor: input.cursor === "" ? "" : bounded(input.cursor, "cursor", 2000),
      exhausted: input.exhausted,
      deleted: input.deleted, now: iso(input.now),
    }));
  }

  async updateSpaceMemberCreationPolicy(
    input: UpdatePostgresSpaceMemberCreationPolicy,
  ): Promise<Record<string, unknown>> {
    const { requestId, commandId, actorUserId, spaceId } = actorCommand(input);
    const at = iso(input.at);
    requireExpectedVersion(input.expectedVersion, 0);
    if (input.agentCreation === undefined && input.automationCreation === undefined) {
      throw new SpaceControlError("invalid_command", 400, "A member creation policy change is required");
    }
    const requestDigest = await digest(input);
    return this.inSpaceCommand({
      requestId, operation: "membership.creation-policy", space: spaceId,
      commandId, commandKind: "space_member_creation_policy_update", requestDigest,
      headName: "space_member_policy_head_v1", outboxName: "space_member_policy_outbox_v1", aggregateKind: "space",
    }, async (transaction) => {
      await requireSpaceAdmin(transaction, "space_member_policy_admin_v1", spaceId, actorUserId);
      const current = await queryOne<QueryResultRow & {
        agent_creation_policy: "members" | "admins";
        automation_creation_policy: "members" | "admins";
        version: string | number;
      }>(transaction, "space_member_policy_lock_v2", `SELECT agent_creation_policy,automation_creation_policy,version
        FROM data.space_member_creation_policies WHERE space_id=$1 FOR UPDATE`, [spaceId]);
      const expectedVersion = input.expectedVersion ?? Number(current?.version ?? 0);
      assertVersionMatch(current?.version, expectedVersion, "Member creation policy version conflict");
      const agentCreation = input.agentCreation ?? current?.agent_creation_policy ?? "members";
      const automationCreation = input.automationCreation ?? current?.automation_creation_policy ?? "members";
      if (current && agentCreation === current.agent_creation_policy &&
          automationCreation === current.automation_creation_policy) {
        throw new SpaceControlError("conflict", 409, "Member creation policy does not change");
      }
      const nextVersion = expectedVersion + 1;
      await queryRequired(transaction, "space_member_policy_upsert_v2", `INSERT INTO data.space_member_creation_policies
          (space_id,agent_creation_policy,automation_creation_policy,version,updated_by_user_id,created_at,updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$6) ON CONFLICT (space_id) DO UPDATE SET
            agent_creation_policy=EXCLUDED.agent_creation_policy,
            automation_creation_policy=EXCLUDED.automation_creation_policy,
            version=EXCLUDED.version,updated_by_user_id=EXCLUDED.updated_by_user_id,updated_at=EXCLUDED.updated_at
          WHERE data.space_member_creation_policies.version=$7 RETURNING space_id`,
        [spaceId, agentCreation, automationCreation, nextVersion, actorUserId, at, expectedVersion],
        errConflict("Member creation policy changed"));
      const spaceVersion = await advanceSpaceVersion(transaction, "space_member_policy_space_advance_v1", spaceId, at);
      return {
        aggregateId: spaceId, at,
        result: {
          commandId, kind: "space_member_creation_policy_update", entityId: spaceId,
          entityVersion: nextVersion, reused: false,
          projectionMutations: [spaceProjection(spaceId, spaceVersion, "upsert")], recipientChanges: [],
        },
      };
    });
  }

  async getSpace(input: {
    requestId: string;
    spaceId: string;
    principal: SpaceControlPrincipal;
  }): Promise<Record<string, unknown>> {
    const { requestId, spaceId, principalId } = principalScope(input);
    return this.inSpaceSingleRead(requestId, "space.get", spaceId, async (transaction) => {
      // Keep authorization, members, policies and admin pending-request count in
      // one snapshot, including on the single read's fresh-connection recovery.
      const row = await queryRequired<SpaceRow & {
        members_json: readonly MemberRow[] | null;
        agent_creation_policy: string | null;
        automation_creation_policy: string | null;
        pending_join_request_count: string | number | null;
      }>(transaction, "space_get_v5", `SELECT s.space_id, s.owner_user_id, s.name, s.metadata_json,
          s.created_at, s.updated_at,
          COALESCE((
            SELECT ${SPACE_MEMBER_JSONB_SQL}
            FROM (
              SELECT space_id, user_id, role, email, display_name, created_at
              FROM data.space_members WHERE space_id = s.space_id
              ORDER BY user_id LIMIT 10000
            ) m
            LEFT JOIN control.auth_users u ON u.id = m.user_id
          ), '[]'::jsonb) AS members_json,
          policy.agent_creation_policy, policy.automation_creation_policy,
          CASE WHEN $3 = 'user' AND EXISTS (
            SELECT 1 FROM data.space_members admin
            WHERE admin.space_id = s.space_id AND admin.user_id = $2
              AND admin.role IN ('owner','admin')
          ) THEN (
            SELECT COUNT(*)::bigint FROM data.space_join_requests req
            WHERE req.space_id = s.space_id AND req.status = 'pending'
          ) END AS pending_join_request_count
        FROM data.spaces s
        LEFT JOIN data.space_member_creation_policies policy ON policy.space_id = s.space_id
        WHERE s.space_id = $1 AND (
          ($3 = 'user' AND EXISTS (SELECT 1 FROM data.space_members m
            WHERE m.space_id = s.space_id AND m.user_id = $2))
          OR ($3 = 'agent' AND ${agentInSpacePredicate("s.space_id", "$2")})
        ) LIMIT 1`, [spaceId, principalId, input.principal.kind], errNotFound("space_not_found", "Space not found"));
      return serializeHydratedSpaceRow(row);
    });
  }

  async listSpaces(input: {
    requestId: string;
    principal: SpaceControlPrincipal;
    cursor?: string;
    limit?: number;
  }): Promise<{ spaces: Record<string, unknown>[]; cursor: string | null }> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const principalId = bounded(input.principal.id, "principal.id");
    if (input.principal.kind !== "user") {
      throw new SpaceControlError("forbidden", 403, "only users may list Spaces");
    }
    const cursor = input.cursor ? bounded(input.cursor, "cursor", 512) : "";
    const limit = pageLimit(input.limit);
    const routes = await this.membershipDirectory.list({
      requestId, operation: "space.list-directory",
    }, principalId, cursor, limit + 1);
    const page = routes.slice(0, limit);
    const byShard = new Map<string, typeof page>();
    for (const route of page) {
      const current = byShard.get(route.shardId) ?? [];
      current.push(route);
      byShard.set(route.shardId, current);
    }
    const hydrated = (await Promise.all([...byShard.values()].map(async (group) => {
      const anchor = group[0]!;
      return this.transaction({
        statement: "single_read", requestId, operation: "space.list-shard",
        placement: { spaceId: anchor.spaceId, shardId: anchor.shardId, placementEpoch: anchor.placementEpoch },
      }, async (transaction) => {
        const rows = await queryRows<SpaceRow & {
          members_json: MemberRow[];
          agent_creation_policy: string | null;
          automation_creation_policy: string | null;
          pending_join_request_count: number | null;
        }>(transaction, "space_list_shard_hydrated_v1", `WITH target_spaces AS (
              SELECT space.space_id, space.owner_user_id, space.name,
                space.metadata_json, space.created_at, space.updated_at
              FROM data.spaces space
              JOIN data.space_members member ON member.space_id = space.space_id
              WHERE member.user_id = $1 AND space.space_id = ANY($2::text[])
              ORDER BY space.space_id LIMIT $3
            ),
            members_by_space AS (
              SELECT m.space_id, ${SPACE_MEMBER_JSONB_SQL} AS members_json
              FROM data.space_members m
              LEFT JOIN control.auth_users u ON u.id = m.user_id
              WHERE m.space_id IN (SELECT space_id FROM target_spaces)
              GROUP BY m.space_id
            ),
            pending_by_space AS (
              SELECT member.space_id,
                COUNT(request.join_request_id)::int AS pending_join_request_count
              FROM data.space_members member
              LEFT JOIN data.space_join_requests request
                ON request.space_id = member.space_id AND request.status = 'pending'
              WHERE member.user_id = $1 AND member.role IN ('owner', 'admin')
                AND member.space_id IN (SELECT space_id FROM target_spaces)
              GROUP BY member.space_id
            )
            SELECT s.space_id, s.owner_user_id, s.name, s.metadata_json,
              s.created_at, s.updated_at,
              COALESCE(mb.members_json, '[]'::jsonb) AS members_json,
              p.agent_creation_policy, p.automation_creation_policy,
              pb.pending_join_request_count
            FROM target_spaces s
            LEFT JOIN members_by_space mb ON mb.space_id = s.space_id
            LEFT JOIN data.space_member_creation_policies p ON p.space_id = s.space_id
            LEFT JOIN pending_by_space pb ON pb.space_id = s.space_id
            ORDER BY s.space_id`, [principalId, group.map((route) => route.spaceId), group.length], group.length);
        return rows.map(serializeHydratedSpaceRow);
      });
    }))).flat();
    const bySpace = new Map(hydrated.map((space) => [String(space.id), space]));
    if (bySpace.size !== page.length) throw new SpaceControlError(
      "space_directory_inconsistent", 503, "Space directory is inconsistent", true,
    );
    return {
      spaces: page.map((route) => bySpace.get(route.spaceId)!),
      cursor: routes.length > limit ? page.at(-1)?.spaceId ?? null : null,
    };
  }

  private async hydrateSpaces(
    transaction: DatabaseTransaction,
    spaces: readonly SpaceRow[],
    viewerUserId?: string,
  ): Promise<Record<string, unknown>[]> {
    if (spaces.length === 0) return [];
    const ids = spaces.map((space) => space.space_id);
    const members = await queryRows<MemberRow>(transaction, "space_members_hydrate_v2", `SELECT
        m.space_id, m.user_id, m.role, m.email, m.display_name, m.created_at,
        u.name AS profile_name, u.handle AS profile_handle, u.image AS profile_avatar_url,
        u.bio AS profile_bio, u.time_zone AS profile_time_zone, u.profile_version
      FROM data.space_members m LEFT JOIN control.auth_users u ON u.id = m.user_id
      WHERE m.space_id = ANY($1::text[]) ORDER BY m.space_id, m.user_id LIMIT 10000`, [ids], 10_000);
    const policies = await queryRows(transaction, "space_member_policies_hydrate_v2", `SELECT
        space_id, agent_creation_policy, automation_creation_policy
      FROM data.space_member_creation_policies WHERE space_id = ANY($1::text[]) LIMIT 200`, [ids], 200);
    const pendingCounts = viewerUserId ? await queryRows<QueryResultRow & {
      space_id: string; pending_join_request_count: string | number;
    }>(transaction, "space_join_request_counts_hydrate_v1", `SELECT member.space_id,
        COUNT(request.join_request_id) AS pending_join_request_count
      FROM data.space_members member
      LEFT JOIN data.space_join_requests request ON request.space_id = member.space_id AND request.status = 'pending'
      WHERE member.user_id = $1 AND member.role IN ('owner','admin') AND member.space_id = ANY($2::text[])
      GROUP BY member.space_id ORDER BY member.space_id LIMIT $3`, [viewerUserId, ids, ids.length], ids.length) : [];
    const pendingCountBySpace = new Map(pendingCounts.map((row) => [
      row.space_id, Number(row.pending_join_request_count),
    ]));
    return spaces.map((space) => serializeSpace(
      space,
      members.filter((member) => member.space_id === space.space_id),
      policies.find((policy) => policy.space_id === space.space_id),
      pendingCountBySpace.get(space.space_id),
    ));
  }

  async createChannel(input: CreatePostgresChannel): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const commandId = bounded(input.commandId, "commandId");
    const channelId = bounded(input.channelId, "channelId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const name = bounded(input.name, "name");
    const principalId = bounded(input.principal.id, "principal.id");
    if (input.principal.kind !== "user") {
      throw new SpaceControlError("forbidden", 403, "only a Space member may create a channel");
    }
    // Direct messages are retired: someone is reached in a conversation.
    if (input.metadata?.kind === "direct") {
      throw new SpaceControlError("direct_conversation_retired", 400, "direct conversations are retired");
    }
    const requestedMetadata = input.metadata;
    const creatorAgentInstanceId = input.creatorAgentInstanceId === undefined
      ? undefined : bounded(input.creatorAgentInstanceId, "creatorAgentInstanceId");
    const requestDigest = await digest({
      commandId, channelId, spaceId, parentChannelId: null,
      name, mode: input.mode, principal: input.principal, metadata: requestedMetadata ?? null,
      threadRootAuthority: null, threadRootPayloadBundleBase64: null,
      ...(creatorAgentInstanceId ? { creatorAgentInstanceId } : {}),
    });
    const placement = await this.placement(requestId, "channel.create", spaceId);
    const result = await this.inSpaceCommand({
      requestId, operation: "channel.create", space: placement,
      commandId, commandKind: "create-channel", requestDigest,
      headName: "space_control_head_advance_v1", outboxName: "channel_create_outbox_v1", aggregateKind: "channel",
    }, async (transaction, advanceHead) => {
      const check = await queryRequired<QueryResultRow & { role: string; space_id: string | null; channel_exists: boolean }>(
        transaction, "channel_create_checks_v2", `SELECT m.role, s.space_id,
            EXISTS (SELECT 1 FROM data.channels WHERE channel_id = $3) AS channel_exists
          FROM data.space_members m LEFT JOIN data.spaces s ON s.space_id = m.space_id
          WHERE m.space_id = $1 AND m.user_id = $2 LIMIT 1`, [spaceId, principalId, channelId],
        () => new SpaceControlError("forbidden", 403, "only a Space member may create a channel"));
      if (!check.space_id) throw new SpaceControlError("space_not_found", 404, "Space not found");
      if (check.channel_exists) throw new SpaceControlError("channel_exists", 409, "channel id already exists");
      // A participant's conversation is their intake: the project's triage
      // reads it; nobody else is interrupted (open-project-governance.md §3).
      const participant = check.role === "participant";
      // Whose intake a conversation is, is the Space's fact, never a caller's.
      const { intakeOf: _intakeOf, ...requested } = requestedMetadata ?? {};
      const metadata = { ...requested, xmatrixCreatedByUserId: principalId,
        ...(participant ? { intakeOf: principalId } : {}) };
      const nameKey = channelNameStorageKey(name, channelId);
      const initialPublicId = generatePublicShareId();
      const now = new Date().toISOString();
      // Only a freshly allocated channel has no legacy content to verify.
      // Seed its document from RETURNING so a losing insert cannot cut over a live channel.
      const inserted = await queryRequired<QueryResultRow & { channel_id: string; search_rank_sequence: string; public_id: string | null }>(
        transaction, "channel_create_v6", `WITH created AS (
            INSERT INTO data.channels
              (channel_id, space_id, name, name_key, mode, public_id,
               search_rank_sequence, version, metadata_json, created_at, updated_at, activity_at)
            VALUES ($1, $2, $3, $4, $5, $6,
              'pg:' || lpad(nextval('data.search_rank_sequence_v1')::text, 20, '0'),
              1, $7::jsonb, $8, $8, $8)
            ON CONFLICT DO NOTHING
            RETURNING space_id, channel_id, created_at, search_rank_sequence, public_id
          ), document_head AS (
            INSERT INTO data.channel_documents
              (space_id, channel_id, storage_mode, content_revision, cutover_revision, cutover_at, updated_at)
            SELECT space_id, channel_id, 'document', 0, 0, created_at, created_at FROM created
          )
          SELECT channel_id, search_rank_sequence, public_id FROM created`,
        [channelId, spaceId, name, nameKey, input.mode, initialPublicId, JSON.stringify(metadata), now],
        errConflict("channel id already exists", "channel_exists"));
      const searchRankSeq = inserted.search_rank_sequence;
      await execQuery(transaction, "channel_space_directory_create_v1",
        "INSERT INTO control.channel_space_directory (channel_id, space_id, updated_at) VALUES ($1, $2, $3)",
        [channelId, spaceId, now]);
      if (input.mode === "closed") {
        await execQuery(transaction, "channel_access_create_v1", `INSERT INTO data.channel_access
            (space_id, channel_id, subject_kind, subject_id, grant_version, created_at, updated_at)
            VALUES ($1, $2, $3, $4, 1, $5, $5)`, [spaceId, channelId, "user", principalId, now]);
        // An Agent that creates a closed Channel can use it: its Instance is
        // granted with its owner, only while that Instance runs a registered
        // Run of this owner in this Space.
        if (creatorAgentInstanceId) {
          await queryRequired(transaction, "channel_access_create_agent_v1", `INSERT INTO data.channel_access
              (space_id, channel_id, subject_kind, subject_id, grant_version, created_at, updated_at)
              SELECT $1, $2, 'agent', i.instance_id, 1, $5, $5 FROM data.instances i
              JOIN data.runs r ON r.run_id=i.run_id
              JOIN data.run_agent_registrations b ON b.run_id=r.run_id AND b.space_id=$1
              WHERE i.instance_id=$3 AND r.owner_user_id=$4 AND r.status IN ('starting','running')
              RETURNING subject_id`, [spaceId, channelId, creatorAgentInstanceId, principalId, now],
            () => new SpaceControlError("forbidden", 403,
              "the creating Agent Instance is not a live Run of this owner in this Space"));
        }
      }
      const commitSequence = await advanceHead(now);
      const channelRow: ChannelRow = {
        channel_id: channelId, space_id: spaceId,
        name, mode: input.mode, public_id: inserted.public_id ?? initialPublicId, public_slug: null,
        metadata_json: metadata, version: 1, created_at: now, updated_at: now,
      };
      const visibleHumanIds = input.mode === "closed"
        ? await this.visibleHumanIds(transaction, channelRow) : [];
      return {
        aggregateId: channelId, at: now,
        result: compact({
          id: channelId, spaceId, parentChannelId: null, name, mode: input.mode,
          metadata: requestedMetadata, version: 1, searchRankSeq, changeSeq: commitSequence,
          createdAt: now, updatedAt: now, channel: serializeChannel(channelRow, visibleHumanIds),
        }),
      };
    });
    await this.channelDirectory.publish({ requestId, operation: "channel.directory-publish" }, {
      channelId, spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch,
      entityVersion: 1, state: "active",
      updatedAt: typeof result.updatedAt === "string" ? result.updatedAt : new Date().toISOString(),
    });
    if (typeof this.database?.transaction === "function") {
      const createdChannel = result.channel as Record<string, unknown> | undefined;
      const preferredPublicId = typeof createdChannel?.publicId === "string" ? createdChannel.publicId : null;
      const ensuredPublicId = await this.publicShareRoutes.ensureRoute(
        { requestId, operation: "channel.public_route.ensure" },
        { kind: "channel", spaceId, targetId: channelId, preferredPublicId },
      );
      if (ensuredPublicId !== preferredPublicId) {
        await runControlCommitCheck(this.database, {
          requestId, operation: "channel.public_id.sync",
          placement: { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
        }, async (transaction, confirmWith) => {
          await transaction.query({
            name: "channel_create_public_id_sync_v1",
            text: "UPDATE data.channels SET public_id = $3 WHERE space_id = $1 AND channel_id = $2",
            values: [spaceId, channelId, ensuredPublicId], maxRows: 0,
          });
          confirmWith({
            name: "channel_create_public_id_sync_confirm_v1",
            text: `SELECT EXISTS (
                SELECT 1 FROM data.channels
                WHERE space_id = $1 AND channel_id = $2 AND public_id = $3
              ) AS confirmed`,
            values: [spaceId, channelId, ensuredPublicId], maxRows: 1,
          });
        });
        if (createdChannel) createdChannel.publicId = ensuredPublicId;
      }
    }
    return result;
  }

  /**
   * Live Agents this principal may see in one Space, from Instance rows.
   * High-frequency activity is not on this read; presence frames fill it.
   */
  async listLiveAgentPresence(input: {
    requestId: string;
    spaceId: string;
    principal: SpaceControlPrincipal;
  }): Promise<Awaited<ReturnType<typeof loadVisibleLiveAgentPresence>>> {
    const { requestId, spaceId } = principalScope(input);
    return this.inSpaceSingleRead(requestId, "channel.live-agents", spaceId, (transaction) =>
      loadVisibleLiveAgentPresence(transaction, spaceId, input.principal));
  }

  async getChannel(input: {
    requestId: string;
    channelId: string;
    spaceId: string;
    principal: SpaceControlPrincipal;
    /** Names the read path for observation; `channel.get` unless a caller narrows it. */
    operation?: `channel.get${string}`;
    /** Instance ids the reader holds for this Channel: each is answered exactly, ended ones included. */
    knownInstanceIds?: readonly string[];
  }): Promise<Record<string, unknown>> {
    const { requestId, spaceId, principalId } = principalScope(input);
    const channelId = bounded(input.channelId, "channelId");
    const operation = input.operation ?? "channel.get";
    const placement = await this.placement(requestId, operation, spaceId);
    // Like the catalog, this is a sequence of lock-free reads. Each statement
    // retains its placement fence and can recover a lost response once.
    const result = await this.inSpaceSingleReadStatements(requestId, operation, placement, async (transaction) => {
      // The shared predicate checks current Space membership and Channel grants
      // in the same statement as the row, without a list cursor or catalog head.
      const row = await queryRequired<ChannelRow>(transaction, "channel_get_v8",
        `SELECT c.channel_id,c.space_id,c.name,c.mode,c.public_id,c.public_slug,c.published_at,
            c.metadata_json,c.version,c.created_at,c.updated_at,
            s.owner_user_id AS created_by_fallback,
            COALESCE((SELECT counter.content_revision FROM data.channel_content_counters counter
              WHERE counter.space_id=c.space_id AND counter.channel_id=c.channel_id),0) AS content_revision,
            (${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
              principalKindSql: "$3", principalIdSql: "$4" })}) AS can_read,
            (${channelCapabilityPredicate({ capability: "message_active_command_preflight", channelAlias: "c",
              principalKindSql: "$3", principalIdSql: "$4" })}) AS can_write
          FROM data.channels c JOIN data.spaces s ON s.space_id=c.space_id
          WHERE c.space_id=$1 AND c.channel_id=$2
            AND ${channelCapabilityPredicate({ capability: "catalog_read", channelAlias: "c",
              principalKindSql: "$3", principalIdSql: "$4" })}
          LIMIT 1`, [spaceId, channelId, input.principal.kind, principalId],
        errNotFound("channel_not_found", "Channel not found"));
      const instances = await readChannelInstances(transaction, spaceId, [channelId], input.knownInstanceIds);
      const channel = withChannelInstanceRecords(serializeChannel(row,
        row.mode === "closed" ? await this.visibleHumanIds(transaction, row) : [],
        instances.memberPresence.get(channelId)), instances, channelId);
      const openChannelHumanMemberIdsBySpaceResult = await openChannelHumanMemberIdsBySpace(
        transaction, spaceId, [row], "open_channel_space_members_v1",
      );
      return {
        channel,
        canRead: row.can_read === true,
        canWrite: row.can_write === true,
        openChannelHumanMemberIdsBySpace: openChannelHumanMemberIdsBySpaceResult,
      };
    });
    if (!result.channel.publicId && typeof this.database?.transaction === "function") {
      try {
        const minted = await this.publicShareRoutes.ensureRoute(
          { requestId, operation: "channel.public_id.ensure" },
          { kind: "channel", spaceId, targetId: channelId },
        );
        const persisted = await runControlCommand(this.database, {
          context: {
            requestId, operation: "channel.public_id.persist",
            placement: { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
          },
        }, async (tx) => (await queryOne<QueryResultRow & { public_id: string | null }>(tx, "channel_public_id_persist_v1",
          "UPDATE data.channels SET public_id = COALESCE(public_id, $3) WHERE space_id = $1 AND channel_id = $2 RETURNING public_id",
          [spaceId, channelId, minted]))?.public_id ?? null);
        await this.publicShareRoutes.reconcilePersistedRoutes(
          { requestId, operation: "channel.public_route" },
          {
            kind: "channel", spaceId,
            minted: new Map([[channelId, minted]]),
            persisted: persisted ? new Map([[channelId, persisted]]) : new Map(),
          },
        );
        if (persisted) result.channel.publicId = persisted;
      } catch {
        // Non-fatal: legacy app fallback remains valid if write unavailable.
      }
    }
    return result;
  }

  async metadataHistory(input: { requestId: string; spaceId: string; channelId: string;
    principal: SpaceControlPrincipal; beforeRevision?: number; revision?: number; limit?: number }) {
    const { requestId, spaceId, principalId } = principalScope(input);
    const limit = input.limit ?? 20;
    if ([input.beforeRevision,input.revision].filter(value => value !== undefined).length > 1 ||
        !Number.isSafeInteger(limit) || limit < 1 || limit > 100 ||
        [input.beforeRevision,input.revision].some((n) => n !== undefined && (!Number.isSafeInteger(n) || n < 0))) {
      throw new SpaceControlError("invalid_command", 400, "Invalid metadata history bounds");
    }
    return this.inSpaceSingleRead(requestId, "channel.metadata-history", spaceId, async (tx) => {
      const rows = await queryRows<QueryResultRow & {
        __channel_metadata_json: Record<string, unknown> | null;
        revision: string | number | null;
      }>(tx, "channel_metadata_history_read_v2", `WITH visible_channel AS (
            SELECT c.channel_id, c.metadata_json FROM data.channels c
            WHERE c.space_id=$1 AND c.channel_id=$2
              AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
                principalKindSql: "$3", principalIdSql: "$4" })}
            LIMIT 1
          )
          SELECT v.metadata_json AS __channel_metadata_json, r.*
          FROM visible_channel v
          LEFT JOIN LATERAL (
            SELECT * FROM data.channel_metadata_revisions
            WHERE channel_id=v.channel_id
              AND ($5::bigint IS NULL OR revision<$5) AND ($6::bigint IS NULL OR revision=$6)
            ORDER BY revision DESC LIMIT $7
          ) r ON TRUE
          ORDER BY r.revision DESC NULLS LAST`,
        [spaceId, input.channelId, input.principal.kind, principalId,
          input.beforeRevision ?? null, input.revision ?? null, limit + 1], limit + 1);
      if (!rows[0]) throw new SpaceControlError("channel_not_found", 404, "Channel not found");
      const revisions = rows.flatMap(({ __channel_metadata_json: _meta, ...row }) =>
        row.revision === null ? [] : [row]);
      return { currentRevision: metadataRevision(rows[0].__channel_metadata_json),
        revisions: revisions.slice(0, limit), hasMore: revisions.length > limit };
    });
  }

  async resolveChannelSpaceRoute(
    input: { requestId: string; channelId: string; operation?: `channel.resolve-space${string}` },
  ): Promise<ChannelSpaceRoute> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const channelId = bounded(input.channelId, "channelId");
    const route = await this.channelDirectory.resolve({
      requestId, operation: input.operation ?? "channel.resolve-space",
    }, channelId);
    if (!route) throw new SpaceControlError("channel_not_found", 404, "Channel not found");
    return route;
  }

  async resolveChannelSpaceId(input: {
    requestId: string; channelId: string; operation?: `channel.resolve-space${string}`;
  }): Promise<string> {
    return (await this.resolveChannelSpaceRoute(input)).spaceId;
  }

  /**
   * The Channel's Space and that Space's current placement in one directory
   * read. Fails exactly as `resolveChannelSpaceId` followed by a placement
   * lookup would: an unrouted Channel is not found, and a routed Space without
   * a placement row is a contract failure. It only selects a shard; the reader
   * still takes that shard's placement fence.
   */
  async resolveChannelSpacePlacement(
    input: { requestId: string; channelId: string },
  ): Promise<{ spaceId: string; placement: SpacePlacement }> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const channelId = bounded(input.channelId, "channelId");
    const resolved = await this.channelDirectory.resolveWithPlacement({
      requestId, operation: "channel.resolve-space",
    }, channelId);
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
    const spaceId = "spaceId" in input
      ? bounded(input.spaceId, "spaceId")
      : await this.resolveChannelSpaceId({ requestId, channelId: channelId! });
    const requestDigest = await digest(input);
    const placement = await this.placement(requestId, `membership.${input.kind}`, spaceId);
    const result = await this.inSpaceCommand({
      requestId, operation: `membership.${input.kind}`, space: placement,
      commandId, commandKind: input.kind, requestDigest,
      headName: "membership_head_advance_v1", outboxName: "membership_outbox_v1", aggregateKind: "membership",
    }, async (transaction) => {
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
        const current = await queryOne<QueryResultRow & { role: string; version: string | number }>(
          transaction, "space_membership_lock_v1",
          "SELECT role, version FROM data.space_members WHERE space_id = $1 AND user_id = $2 FOR UPDATE",
          [spaceId, userId]);
        const expectedVersion = input.expectedVersion ?? Number(current?.version ?? 0);
        if (current?.role === "owner") throw new SpaceControlError("forbidden", 403, "owner membership cannot be changed");
        if (input.kind === "space_member_put") {
          assertVersionMatch(current?.version, expectedVersion, "membership version conflict");
          if (!(current && !readsOnly(current.role)) && !readsOnly(input.role)) {
            rejectBilling(await this.billing.seatAdmission(transaction, { spaceId, now: at }));
          }
          entityVersion = expectedVersion + 1;
          const email = input.email === undefined ? null : bounded(input.email, "email", 320);
          const displayName = input.name === undefined ? null : bounded(input.name, "name", 200);
          const avatarUrl = input.avatarUrl === undefined ? null : bounded(input.avatarUrl, "avatarUrl", 2048);
          if (current) {
            await queryRequired(transaction, "space_membership_update_v1", `UPDATE data.space_members SET role = $3,
                email = COALESCE($4, email), display_name = COALESCE($5, display_name),
                avatar_url = COALESCE($6, avatar_url), version = $7, updated_at = $8
              WHERE space_id = $1 AND user_id = $2 AND version = $9 RETURNING user_id`,
              [spaceId, userId, input.role, email, displayName, avatarUrl, entityVersion, at, expectedVersion],
              errConflict("membership changed"));
            await upsertMembershipDirectory(transaction, "user_space_membership_upsert_v1",
              userId, spaceId, input.role, entityVersion, at);
          } else {
            await addSpaceMember(transaction, {
              memberName: "space_membership_insert_v1", directoryName: "user_space_membership_upsert_v1",
              spaceId, userId, role: input.role, email, displayName, avatarUrl, at, upsertDirectory: true,
            });
          }
          recipientChanges = [{ userId, visibilityScopeId: `space:${spaceId}`,
            change: current ? "entitlement_changed" : "granted" }];
        } else {
          if (!current) throw new SpaceControlError("not_found", 404, "membership not found");
          assertVersionMatch(current.version, expectedVersion, "membership version conflict");
          await execQuery(transaction, "space_membership_locale_remove_v1",
            "DELETE FROM data.user_space_locale_preferences WHERE space_id = $1 AND user_id = $2", [spaceId, userId]);
          await queryRequired(transaction, "space_membership_remove_v1",
            "DELETE FROM data.space_members WHERE space_id = $1 AND user_id = $2 AND version = $3 RETURNING user_id",
            [spaceId, userId, expectedVersion], errConflict("membership changed"));
          await execQuery(transaction, "user_space_membership_remove_v1",
            "DELETE FROM control.user_space_memberships WHERE user_id = $1 AND space_id = $2", [userId, spaceId]);
          // When a program's author leaves the Space, their running (or draining) programs stop immediately and cancel open requests.
          const stoppedPrograms = await queryRows<QueryResultRow & { channel_id: string }>(transaction,
            "space_membership_stop_norn_programs_v2", `UPDATE data.norn_programs SET stop_reason = $3, updated_at = clock_timestamp()
              WHERE space_id = $1 AND authority_user_id = $2 AND state = 'running'
                AND (stop_reason IS NULL OR stop_reason = $4) RETURNING channel_id`,
            [spaceId, userId, NORN_AUTHORITY_LEFT_SPACE, NORN_REMOVED_FROM_PAGE], 1_000);
          stoppedProgramChannels = [...new Set(stoppedPrograms.map((row) => String(row.channel_id)))];
          entityVersion = expectedVersion + 1;
          recipientChanges = [{ userId, visibilityScopeId: `space:${spaceId}`, change: "revoked" }];
        }
        const spaceVersion = await advanceSpaceVersion(transaction, "space_membership_space_advance_v1", spaceId, at);
        projectionMutations = [spaceProjection(spaceId, spaceVersion, "upsert")];
        entityId = `${spaceId}:${userId}`;
      } else {
        const subjectId = bounded(input.subjectId, "subjectId");
        const channel = await queryRequired<ChannelRow>(transaction, "channel_access_channel_lock_v2",
          `SELECT channel_id,space_id,name,mode,metadata_json,version,search_rank_sequence,created_at,updated_at
            FROM data.channels WHERE channel_id = $1 FOR UPDATE`, [channelId],
          errNotFound("not_found", "channel not found"));
        const selfRemove = input.kind === "channel_access_remove" &&
          input.subjectKind === "user" && subjectId === actorUserId;
        const actorRole = await spaceMemberRole(transaction, "channel_access_actor_v1", spaceId, actorUserId);
        if (!actorRole || (!selfRemove && !["owner", "admin"].includes(actorRole))) {
          throw new SpaceControlError("forbidden", 403, selfRemove ? "space membership required" : "Space admin required");
        }
        if (channel.mode !== "closed") throw new SpaceControlError("conflict", 409, "ACL mutations require a closed channel");
        await queryRequired(transaction, "channel_access_subject_v2",
          input.subjectKind === "user"
            ? "SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1"
            : `SELECT 1 AS present WHERE ${agentInSpacePredicate("$1", "$2")}`,
          [spaceId, subjectId],
          errNotFound("not_found", input.subjectKind === "user" ? "subject is not a Space member" : "Agent not found in Space"));
        const grant = await queryOne<QueryResultRow & { grant_version: string | number }>(transaction, "channel_access_lock_v1",
          `SELECT grant_version FROM data.channel_access WHERE space_id = $1
            AND channel_id = $2 AND subject_kind = $3 AND subject_id = $4 FOR UPDATE`,
          [spaceId, channelId, input.subjectKind, subjectId]);
        const expectedVersion = input.expectedVersion ?? Number(grant?.grant_version ?? 0);
        entityVersion = expectedVersion + 1;
        if (input.kind === "channel_access_put") {
          assertVersionMatch(grant?.grant_version, expectedVersion, "grant version conflict");
          if (grant) await execQuery(transaction, "channel_access_update_v1",
            `UPDATE data.channel_access SET grant_version = $5, updated_at = $6
              WHERE space_id = $1 AND channel_id = $2 AND subject_kind = $3 AND subject_id = $4`,
            [spaceId, channelId, input.subjectKind, subjectId, entityVersion, at]);
          else await execQuery(transaction, "channel_access_insert_v1",
            `INSERT INTO data.channel_access (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at)
              VALUES ($1,$2,$3,$4,1,$5,$5)`, [spaceId, channelId, input.subjectKind, subjectId, at]);
        } else {
          if (!grant) throw new SpaceControlError("not_found", 404, "grant not found");
          assertVersionMatch(grant.grant_version, expectedVersion, "grant version conflict");
          await execQuery(transaction, "channel_access_remove_v1",
            `DELETE FROM data.channel_access WHERE space_id = $1 AND channel_id = $2
              AND subject_kind = $3 AND subject_id = $4 AND grant_version = $5`,
            [spaceId, channelId, input.subjectKind, subjectId, expectedVersion]);
        }
        const updated = await queryOne<QueryResultRow & { version: string | number }>(transaction, "channel_access_channel_advance_v1",
          `UPDATE data.channels SET version = version + 1, updated_at = $2,
            activity_at=GREATEST(COALESCE(activity_at,updated_at),$2::timestamptz) WHERE channel_id = $1 RETURNING version`,
          [channelId, at]);
        projectionMutations = [projectionMutation(channel, Number(updated!.version), "upsert")];
        recipientChanges = input.subjectKind === "user" ? [{ userId: subjectId,
          visibilityScopeId: `channel:${channelId}`,
          change: input.kind === "channel_access_put" ? "granted" : "revoked" }] : [];
        entityId = `${channelId}:${input.subjectKind}:${subjectId}`;
      }
      return {
        aggregateId: entityId, at,
        result: compact({
          commandId, kind: input.kind, entityId, entityVersion, reused: false,
          projectionMutations, recipientChanges,
          stoppedProgramChannels: stoppedProgramChannels.length ? stoppedProgramChannels : undefined,
        }),
      };
    });
    if (input.kind === "space_member_put" || input.kind === "space_member_remove") {
      await this.publishCurrentMembershipRoute(requestId, placement, bounded(input.userId, "userId"));
    }
    return result;
  }

  async createSpaceInvite(input: CreatePostgresSpaceInvite): Promise<Record<string, unknown>> {
    const { requestId, commandId, actorUserId, spaceId } = actorCommand(input);
    if ((input.expiresInHours !== undefined && (!Number.isSafeInteger(input.expiresInHours) ||
        input.expiresInHours < 1 || input.expiresInHours > 24 * 30)) ||
        (input.maxUses !== null && (!Number.isSafeInteger(input.maxUses) ||
          input.maxUses < 1 || input.maxUses > 10_000))) {
      throw new SpaceControlError("invalid_invite", 400, "invite limits are invalid");
    }
    const requestDigest = await digest(input);
    const now = new Date().toISOString();
    const placement = await this.placement(requestId, "space-invite.create", spaceId);
    const result = await this.inSpaceCommand({
      requestId, operation: "space-invite.create", space: placement,
      commandId, commandKind: "create-space-invite", requestDigest,
      headName: "space_invite_head_advance_v1", outboxName: "space_invite_outbox_v1", aggregateKind: "space-invite",
    }, async (transaction) => {
      const space = await queryRequired<QueryResultRow & { name: string; owner_user_id: string }>(
        transaction, "space_invite_space_v2",
        "SELECT name, owner_user_id FROM data.spaces WHERE space_id = $1 LIMIT 1", [spaceId],
        errNotFound("space_not_found", "Space not found"));
      if (!input.admin) await requireSpaceAdmin(transaction, "space_invite_admin_v1", spaceId, actorUserId);
      const token = `${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`;
      const tokenHash = await sha256Hex(token);
      const inviteId = crypto.randomUUID();
      const createdBy = input.admin ? space.owner_user_id : actorUserId;
      const expiresAt = input.expiresInHours
        ? new Date(Date.parse(now) + input.expiresInHours * 60 * 60_000).toISOString() : null;
      await execQuery(transaction, "space_invite_insert_v1", `INSERT INTO data.space_invites
          (invite_id,token_hash,space_id,role,created_by_user_id,status,accepted_by_user_id,
           version,max_uses,use_count,requires_approval,created_at,expires_at,accepted_at)
          VALUES ($1,$2,$3,$4,$5,'active',NULL,1,$6,0,$7,$8,$9,NULL)`,
        [inviteId, tokenHash, spaceId, input.role, createdBy, input.maxUses, input.requiresApproval, now, expiresAt]);
      return {
        aggregateId: inviteId, at: now,
        payload: { inviteId, spaceId, role: input.role, createdBy, expiresAt, maxUses: input.maxUses, requiresApproval: input.requiresApproval },
        result: {
          invite: compact({
            token, spaceId, spaceName: space.name, role: input.role, createdBy, createdAt: now,
            maxUses: input.maxUses, useCount: 0, requiresApproval: input.requiresApproval,
            expiresAt: expiresAt ?? undefined,
          }),
        },
      };
    });
    const invite = result.invite && typeof result.invite === "object"
      ? result.invite as Record<string, unknown> : null;
    if (typeof invite?.token !== "string") throw new SpaceControlError(
      "entity_directory_source_incomplete", 503,
      "Entity directory source is incomplete", true,
    );
    await this.publishInviteRoute(requestId, placement, await sha256Hex(invite.token));
    return result;
  }

  private async locateEntitySpace(
    requestId: string, kind: EntitySpaceRouteKind, entityId: string,
    operation: string, legacyName: string, legacyText: string, singleReadLegacy = true,
  ): Promise<string | undefined> {
    const route = await this.entityDirectory.resolve({ requestId, operation }, kind, entityId);
    if (route) return route.spaceId;
    const read = (tx: DatabaseTransaction) => queryOne<QueryResultRow & { space_id: string }>(tx, legacyName, legacyText, [entityId]);
    const legacy = await (singleReadLegacy
      ? runControlCommand(this.database, { context: { requestId, operation: `${operation}-legacy` }, singleRead: true }, read)
      : this.transaction({ requestId, operation: `${operation}-legacy` }, read));
    return legacy?.space_id;
  }

  async getSpaceInvite(input: { requestId: string; tokenHash: string }): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const tokenHash = bounded(input.tokenHash, "tokenHash", 64);
    if (!/^[0-9a-f]{64}$/u.test(tokenHash)) {
      throw new SpaceControlError("invalid_request", 400, "tokenHash is invalid");
    }
    const spaceId = await this.locateEntitySpace(requestId, "space-invite", tokenHash, "space-invite.locate",
      "space_invite_locate_legacy_v1", "SELECT space_id FROM data.space_invites WHERE token_hash = $1 LIMIT 1");
    if (!spaceId) throw new SpaceControlError("invite_not_found", 404, "Invite not found or expired");
    return this.inSpaceSingleRead(requestId, "space-invite.get", spaceId, async (transaction) => {
      const row = await queryRequired(transaction, "space_invite_get_v1", `SELECT i.*, s.name AS space_name
          FROM data.space_invites i JOIN data.spaces s ON s.space_id = i.space_id
          WHERE i.token_hash = $1 AND i.status = 'active'
            AND (i.expires_at IS NULL OR i.expires_at > clock_timestamp()) LIMIT 1`, [tokenHash],
        errNotFound("invite_not_found", "Invite not found or expired"));
      return {
        invite: compact({
          spaceId: row.space_id, spaceName: row.space_name, role: row.role,
          createdBy: row.created_by_user_id, createdAt: iso(row.created_at as Date | string),
          maxUses: row.max_uses === null ? null : Number(row.max_uses),
          useCount: Number(row.use_count), requiresApproval: row.requires_approval === true,
          expiresAt: row.expires_at ? iso(row.expires_at as Date | string) : undefined,
        }),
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
    if (!/^[0-9a-f]{64}$/u.test(tokenHash)) throw new SpaceControlError("invalid_request", 400, "tokenHash is invalid");
    const spaceId = await this.locateEntitySpace(requestId, "space-invite", tokenHash, "space-invite.locate-for-accept",
      "space_invite_accept_locate_legacy_v1", "SELECT space_id FROM data.space_invites WHERE token_hash = $1 LIMIT 1");
    if (!spaceId) throw new SpaceControlError("invite_not_found", 404, "Invite not found");
    const requestDigest = await digest(input);
    const now = new Date().toISOString();
    const placement = await this.placement(requestId, "space-invite.accept", spaceId);
    const result = await this.inSpaceCommand({
      requestId, operation: "space-invite.accept", space: placement,
      commandId, commandKind: "accept-space-invite", requestDigest,
      headName: "space_invite_accept_head_v1", outboxName: "space_invite_accept_outbox_v1", aggregateKind: "space-invite",
    }, async (transaction) => {
      const invite = await queryRequired(transaction, "space_invite_accept_lock_v1",
        "SELECT * FROM data.space_invites WHERE token_hash = $1 FOR UPDATE", [tokenHash],
        errNotFound("invite_not_found", "Invite not found"));
      const expiresAt = invite.expires_at ? new Date(invite.expires_at as Date | string).getTime() : null;
      const maxUses = invite.max_uses === null ? null : Number(invite.max_uses);
      const useCount = Number(invite.use_count ?? 0);
      if (expiresAt !== null && expiresAt <= Date.parse(now)) {
        throw new SpaceControlError("invite_expired", 410, "This invite link has expired");
      }
      if (invite.status === "expired") {
        throw new SpaceControlError("invite_expired", 410, "This invite link is no longer active");
      }
      if ((maxUses !== null && useCount >= maxUses) ||
          (maxUses === null && invite.status !== "active" && invite.accepted_by_user_id !== actorUserId)) {
        throw new SpaceControlError("invite_exhausted", 410, "This invite link has been used up");
      }
      const member = await queryOne<QueryResultRow & { role: string; version: string | number }>(
        transaction, "space_invite_accept_member_lock_v1",
        "SELECT role, version FROM data.space_members WHERE space_id = $1 AND user_id = $2 FOR UPDATE",
        [spaceId, actorUserId]);
      let result: Record<string, unknown>;
      if (invite.requires_approval === true && !member) {
        ({ result } = await upsertJoinRequest(transaction, {
          name: "space_join_request_upsert_v1", spaceId, inviteId: String(invite.invite_id),
          userId: actorUserId, role: String(invite.role), email: input.email, nameText: input.name,
          avatarUrl: input.avatarUrl, now, updateInviteAndRole: true,
        }));
      } else {
        if (!member) {
          await this.assertPostgresSeatAdmission(transaction, spaceId, String(invite.role), now);
          await addSpaceMember(transaction, {
            memberName: "space_invite_accept_member_insert_v1",
            directoryName: "space_invite_accept_directory_insert_v1",
            spaceAdvanceName: "space_invite_accept_space_advance_v1",
            spaceId, userId: actorUserId, role: String(invite.role),
            email: input.email ?? null, displayName: input.name ?? null, avatarUrl: input.avatarUrl ?? null,
            at: now, upsertDirectory: true,
          });
        } else if (input.email !== undefined || input.name !== undefined || input.avatarUrl !== undefined) {
          await execQuery(transaction, "space_invite_accept_member_profile_v1", `UPDATE data.space_members SET
              email = COALESCE($3,email), display_name = COALESCE($4,display_name),
              avatar_url = COALESCE($5,avatar_url), version = version + 1, updated_at = $6
            WHERE space_id = $1 AND user_id = $2`,
            [spaceId, actorUserId, input.email ?? null, input.name ?? null, input.avatarUrl ?? null, now]);
          await execQuery(transaction, "space_invite_accept_space_advance_v1",
            "UPDATE data.spaces SET version = version + 1, updated_at = $2 WHERE space_id = $1", [spaceId, now]);
        }
        const nextUseCount = useCount + 1;
        await execQuery(transaction, "space_invite_accept_advance_v1", `UPDATE data.space_invites SET
            status = $2, use_count = $3, accepted_by_user_id = $4, accepted_at = $5, version = version + 1
          WHERE invite_id = $1 AND version = $6`,
          [invite.invite_id, maxUses !== null && nextUseCount >= maxUses ? "accepted" : "active",
            nextUseCount, actorUserId, now, invite.version]);
        const spaces = await queryRows<SpaceRow>(transaction, "space_invite_accept_space_read_v2",
          `SELECT ${SPACE_COLUMNS_SQL} FROM data.spaces WHERE space_id = $1 LIMIT 1`, [spaceId], 1);
        result = { space: (await this.hydrateSpaces(transaction, spaces, actorUserId))[0]! };
      }
      return { aggregateId: String(invite.invite_id), at: now, result };
    });
    await this.publishInviteRoute(requestId, placement, tokenHash);
    await this.publishJoinRoutes(requestId, placement, result, actorUserId);
    return result;
  }

  /** Publishes the routes a join changed: the join request it opened, if any, and the joiner's membership. */
  private async publishJoinRoutes(requestId: string, placement: SpacePlacement, result: Record<string, unknown>,
    actorUserId: string): Promise<void> {
    const joinRequest = result.joinRequest && typeof result.joinRequest === "object"
      ? result.joinRequest as Record<string, unknown> : null;
    if (typeof joinRequest?.id === "string") {
      await this.publishJoinRequestRoute(requestId, placement, joinRequest.id);
    }
    await this.publishCurrentMembershipRoute(requestId, placement, actorUserId);
  }

  private async assertPostgresSeatAdmission(
    transaction: DatabaseTransaction, spaceId: string, nextRole: string, now: string,
  ): Promise<void> {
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
    const result = await this.inSpaceCommand({
      requestId, operation: "space-join.open", space: placement,
      commandId, commandKind: "join-open-space", requestDigest,
      headName: "space_join_open_head_v1", outboxName: "space_join_open_outbox_v1", aggregateKind: "space-join",
    }, async (transaction) => {
      const space = await queryOne<SpaceRow>(transaction, "space_join_open_space_lock_v2",
        `SELECT ${SPACE_COLUMNS_SQL} FROM data.spaces WHERE space_id = $1 FOR UPDATE`, [spaceId]);
      if (!space || await isSpaceDeletionPending(transaction, spaceId)) {
        throw new SpaceControlError("space_not_found", 404, "Space not found");
      }
      const policy = space.metadata_json?.joinPolicy;
      if (policy !== "open" && policy !== "approval") {
        throw new SpaceControlError("space_not_joinable", 403, "This Space is invite-only");
      }
      if (await queryOne(transaction, "space_join_open_member_v1",
        "SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1", [spaceId, actorUserId])) {
        return { skipStore: true, result: { space: (await this.hydrateSpaces(transaction, [space], actorUserId))[0]! } };
      }
      if (policy === "approval") {
        const { joinRequestId, result } = await upsertJoinRequest(transaction, {
          name: "space_join_open_request_upsert_v1", spaceId, inviteId: `space-policy:${spaceId}`.slice(0, 300),
          userId: actorUserId, role: "member", email: input.email, nameText: input.name,
          avatarUrl: input.avatarUrl, now, updateInviteAndRole: false,
        });
        return { aggregateId: joinRequestId, at: now, result };
      }
      await this.assertPostgresSeatAdmission(transaction, spaceId, "member", now);
      await addSpaceMember(transaction, {
        memberName: "space_join_open_member_insert_v1", directoryName: "space_join_open_directory_insert_v1",
        spaceAdvanceName: "space_join_open_space_advance_v1", spaceId, userId: actorUserId, role: "member",
        email: input.email ?? null, displayName: input.name ?? null, avatarUrl: input.avatarUrl ?? null, at: now,
      });
      space.updated_at = now;
      return {
        aggregateId: `${spaceId}:${actorUserId}`, at: now,
        result: { space: (await this.hydrateSpaces(transaction, [space], actorUserId))[0]! },
      };
    });
    await this.publishJoinRoutes(requestId, placement, result, actorUserId);
    return result;
  }

  async decideSpaceJoinRequest(input: {
    requestId: string; commandId: string; joinRequestId: string;
    actorUserId: string; approve: boolean;
  }): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const commandId = bounded(input.commandId, "commandId");
    const joinRequestId = bounded(input.joinRequestId, "joinRequestId");
    const actorUserId = bounded(input.actorUserId, "actorUserId");
    const spaceId = await this.locateEntitySpace(requestId, "space-join-request", joinRequestId,
      "space-join-request.locate", "space_join_request_locate_legacy_v1",
      "SELECT space_id FROM data.space_join_requests WHERE join_request_id = $1 LIMIT 1", false);
    if (!spaceId) throw new SpaceControlError("join_request_not_found", 404, "No pending join request");
    const requestDigest = await digest(input);
    const now = new Date().toISOString();
    const placement = await this.placement(requestId, "space-join-request.decide", spaceId);
    const result = await this.inSpaceCommand({
      requestId, operation: "space-join-request.decide", space: placement,
      commandId, commandKind: "decide-space-join-request", requestDigest,
      headName: "space_join_request_decide_head_v1", outboxName: "space_join_request_decide_outbox_v1",
      aggregateKind: "space-join",
    }, async (transaction) => {
      await requireSpaceAdmin(transaction, "space_join_request_decide_admin_v1", spaceId, actorUserId);
      const join = await queryRequired(transaction, "space_join_request_decide_lock_v1",
        "SELECT * FROM data.space_join_requests WHERE join_request_id = $1 AND status = 'pending' FOR UPDATE",
        [joinRequestId], errNotFound("join_request_not_found", "No pending join request"));
      const subjectUserId = String(join.user_id);
      if (input.approve && !await queryOne(transaction, "space_join_request_member_v1",
        "SELECT user_id FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1", [spaceId, subjectUserId])) {
        await this.assertPostgresSeatAdmission(transaction, spaceId, String(join.role), now);
        await addSpaceMember(transaction, {
          memberName: "space_join_request_member_insert_v1", directoryName: "space_join_request_directory_insert_v1",
          spaceAdvanceName: "space_join_request_space_advance_v1", spaceId, userId: subjectUserId, role: String(join.role),
          email: join.email ?? null, displayName: join.display_name ?? null, avatarUrl: join.avatar_url ?? null, at: now,
        });
      }
      await queryRequired(transaction, "space_join_request_decide_v1", `UPDATE data.space_join_requests SET
          status = $2, decided_by_user_id = $3, decided_at = $4, version = version + 1
        WHERE join_request_id = $1 AND status = 'pending' RETURNING join_request_id`,
        [joinRequestId, input.approve ? "approved" : "denied", actorUserId, now], errConflict("join request changed"));
      return {
        aggregateId: joinRequestId, at: now,
        result: { requestId: joinRequestId, spaceId, userId: subjectUserId, status: input.approve ? "approved" : "denied" },
      };
    });
    if (typeof result.userId !== "string") throw new SpaceControlError(
      "membership_directory_source_incomplete", 503,
      "Membership directory source is incomplete", true,
    );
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
      const rows = await queryRows<QueryResultRow & { is_admin: boolean }>(transaction, "space_join_request_list_v2",
        `WITH admin_check AS (
            SELECT EXISTS (
              SELECT 1 FROM data.space_members
              WHERE space_id = $1 AND user_id = $2 AND role IN ('owner','admin')
            ) AS is_admin
          )
          SELECT a.is_admin, r.join_request_id, r.user_id, r.role, r.email,
            r.display_name, r.avatar_url, r.created_at
          FROM admin_check a
          LEFT JOIN LATERAL (
            SELECT join_request_id, user_id, role, email, display_name, avatar_url, created_at
            FROM data.space_join_requests
            WHERE a.is_admin AND space_id = $1 AND status = 'pending' AND join_request_id > $3
            ORDER BY join_request_id LIMIT $4
          ) r ON TRUE
          ORDER BY r.join_request_id NULLS FIRST`,
        [spaceId, actorUserId, cursor, limit + 1], limit + 1);
      if (!rows[0]?.is_admin) {
        throw new SpaceControlError("forbidden", 403, "Space admin required");
      }
      const pending = rows.filter((row) => row.join_request_id !== null);
      const page = pending.slice(0, limit);
      return {
        cursor: pending.length > limit ? String(page.at(-1)!.join_request_id) : null,
        joinRequests: page.map((row) => compact({
          id: row.join_request_id, spaceId, userId: row.user_id, role: row.role,
          email: optStr(row.email), name: optStr(row.display_name), avatarUrl: optStr(row.avatar_url),
          requestedAt: iso(row.created_at as Date | string),
        })),
      };
    });
  }

  async listChannels(input: {
    requestId: string;
    spaceId: string;
    principal: SpaceControlPrincipal;
    channelId?: string;
    /**
     * One Channel and its direct children: rows whose id is this Channel or
     * whose parent is it. A single-Channel read (its Summary, archival and
     * opened threads) needs exactly this, not the whole Space catalog.
     */
    familyOfChannelId?: string;
    /**
     * Words a Channel's name, topic or summary must all hold, whatever the
     * case. Finding a conversation then reads the few rows that match, not
     * every Channel of the Space for the caller to filter.
     */
    find?: readonly string[];
    cursor?: string;
    limit?: number;
  }): Promise<{
    catalogRevision: number;
    channels: Record<string, unknown>[];
    openChannelHumanMemberIdsBySpace: Record<string, string[]>;
    cursor: string | null;
  }> {
    const { requestId, spaceId, principalId } = principalScope(input);
    const cursor = input.cursor ? bounded(input.cursor, "cursor", 512) : "";
    const limit = pageLimit(input.limit);
    const channelId = input.channelId ? bounded(input.channelId, "channelId") : null;
    const familyOfChannelId = input.familyOfChannelId
      ? bounded(input.familyOfChannelId, "familyOfChannelId") : null;
    const words = (input.find ?? []).map((word) => bounded(word, "find", 200).toLowerCase());
    if (words.length > 20) throw new SpaceControlError("invalid_request", 400, "find holds too many words");
    // Like `getChannel` and the paged catalog, channel listing is a sequence of
    // lock-free reads. Each statement retains its placement fence and replays
    // once on a fresh connection after an origin disconnect (XMATRIX-HUB-J7).
    let activePlacement: SpacePlacement | undefined;
    const listed = await this.inSpaceSingleReadStatements(requestId, "channel.list", spaceId, async (transaction, placement) => {
      activePlacement = placement;
      const role = await requireSpacePrincipal(transaction, "channel_list", spaceId, input.principal.kind,
        principalId);
      const rows = await queryRows<ChannelRow>(transaction, "channel_list_v13",
        `SELECT c.channel_id, c.space_id, c.name, c.mode, c.public_id, c.public_slug, c.published_at,
            c.metadata_json, c.version, c.created_at, c.updated_at,
            $3::text AS creator_role, s.owner_user_id AS created_by_fallback,
            EXISTS (SELECT 1 FROM data.channel_access a
              WHERE a.space_id = c.space_id AND a.channel_id = c.channel_id
                AND a.subject_kind = $7 AND a.subject_id = $2) AS explicit_access,
            COALESCE((SELECT counter.content_revision FROM data.channel_content_counters counter
              WHERE counter.space_id=c.space_id AND counter.channel_id=c.channel_id),0) AS content_revision,
            head.timeline_sequence AS history_head_sequence,
            head.sent_at AS last_message_at,
            CASE WHEN c.mode = 'closed' THEN ARRAY(${CLOSED_CHANNEL_VISIBLE_HUMANS_SQL("c.space_id", "c.channel_id")})
              ELSE ARRAY[]::text[] END AS visible_human_ids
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
            AND ${channelCapabilityPredicate({ capability: "catalog_read", channelAlias: "c",
              principalKindSql: "$7", principalIdSql: "$2" })}
          ORDER BY c.channel_id LIMIT $6`,
        [spaceId, principalId, role, cursor, channelId, limit + 1, input.principal.kind, familyOfChannelId, words],
        limit + 1);
      const page = rows.slice(0, limit);
      const singleChannelRead = Boolean(channelId || familyOfChannelId);
      // Space-wide catalog lists span thousands of Channels inside a 128 MB
      // Worker: keep live Instances' catalogs, omit the ~7 KB/instance runtime
      // catalogs from historical resting Instances, and omit the redundant
      // `instanceRecords` duplicate while keeping every `memberPresence` row.
      // Single-Channel/family reads stay full.
      const instances = await readChannelInstances(
        transaction,
        spaceId,
        page.map((row) => row.channel_id),
        undefined,
        { includeCatalogs: singleChannelRead ? true : "live-only" },
      );
      const serialized: Record<string, unknown>[] = [];
      for (const row of page) {
        const channel = serializeChannel(
          row,
          row.visible_human_ids ?? [],
          instances.memberPresence.get(row.channel_id),
        );
        serialized.push(
          singleChannelRead ? withChannelInstanceRecords(channel, instances, row.channel_id) : channel,
        );
      }
      const openChannelHumanMembers = await openChannelHumanMemberIdsBySpace(
        transaction, spaceId, page, "open_channel_space_members_v1",
      );
      const head = await queryRequired<QueryResultRow & { commit_sequence: string | number }>(
        transaction, "space_control_head_read_v1",
        "SELECT commit_sequence FROM data.space_control_heads WHERE space_id = $1 LIMIT 1", [spaceId],
        () => new SpaceControlError("space_control_head_missing", 500, "Space control head is unavailable"));
      return {
        catalogRevision: Number(head.commit_sequence),
        channels: serialized,
        openChannelHumanMemberIdsBySpace: openChannelHumanMembers,
        cursor: rows.length > limit ? page.at(-1)?.channel_id ?? null : null,
      };
    });
    if (listed.channels.some((ch) => !ch.publicId) && typeof this.database?.transaction === "function") {
      const placement = activePlacement ?? await this.placement(requestId, "channel.public_id.placement", spaceId);
      await hydrateMissingChannelPublicIds(this.database, this.publicShareRoutes, {
        requestId, spaceId, channels: listed.channels, placement,
      });
    }
    return listed;
  }

  async getChannelCatalogRevision(input: {
    requestId: string; spaceId: string; principal: SpaceControlPrincipal;
  }): Promise<{ revision: number }> {
    const { requestId, spaceId, principalId } = userScope(
      input, "only users may incrementally sync Channel catalogs",
    );
    return this.inSpaceSingleRead(requestId, "channel.catalog-revision", spaceId, async (transaction) => {
      const row = await queryRequired<QueryResultRow & { commit_sequence: string | number }>(
        transaction, "channel_catalog_revision_v1", `SELECT h.commit_sequence FROM data.space_control_heads h
          JOIN data.space_members m ON m.space_id = h.space_id
          WHERE h.space_id = $1 AND m.user_id = $2 LIMIT 1`, [spaceId, principalId],
        errNotFound("space_not_found", "Space not found"));
      return { revision: Number(row.commit_sequence) };
    });
  }

  /**
   * Read the post-commit catalog watermarks and exact Space-member audiences.
   * This is acceleration metadata only: recipients must still re-read the
   * catalog, whose row-level ACL remains authoritative.
   */
  async channelCatalogChangeAudiences(input: {
    requestId: string;
    spaceIds: readonly string[];
  }): Promise<ChannelCatalogChangeAudience[]> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceIds = [...new Set(input.spaceIds.map((value) => bounded(value, "spaceId")))];
    if (spaceIds.length < 1 || spaceIds.length > 2) {
      throw new SpaceControlError(
        "invalid_request", 400, "Catalog change audience requires one or two Spaces",
      );
    }
    const audiences: ChannelCatalogChangeAudience[] = [];
    for (const spaceId of spaceIds) {
      const rows = await this.inSpaceSingleReadStatements(
        requestId, "channel.catalog-change-audience", spaceId,
        async (tx) => {
          const collected: Array<QueryResultRow & { commit_sequence: string | number; user_id: string }> = [];
          let after: string | null = null;
          // Keep the existing 100k fanout bound without violating the database
          // client's 10k per-query limit; each keyset page runs as a lock-free
          // placed single_read so a transient origin drop retries cleanly.
          while (collected.length <= 100_000) {
            const page: ReadonlyArray<QueryResultRow & { commit_sequence: string | number; user_id: string }> =
              await queryRows(tx, "channel_catalog_change_audience_v2", `SELECT h.commit_sequence, m.user_id
                FROM data.space_control_heads h JOIN data.space_members m ON m.space_id=h.space_id
                WHERE h.space_id=$1 AND ($2::text IS NULL OR m.user_id>$2)
                ORDER BY m.user_id LIMIT 10000`, [spaceId, after], 10_000);
            collected.push(...page);
            if (page.length < 10_000) break;
            after = page[page.length - 1]!.user_id;
          }
          return collected;
        },
      );
      if (rows.length === 0) throw new SpaceControlError("space_not_found", 404, "Space not found");
      if (rows.length > 100_000) throw new SpaceControlError(
        "catalog_change_audience_too_large", 503,
        "Catalog change audience exceeds the realtime fanout bound", true,
      );
      const revision = Number(rows[0]!.commit_sequence);
      if (!Number.isSafeInteger(revision) || revision < 1) {
        throw new SpaceControlError("space_control_head_invalid", 500, "Space control head is invalid");
      }
      audiences.push({ spaceId, revision, recipientUserIds: rows.map((row) => row.user_id) });
    }
    return audiences;
  }

  /**
   * Recent open, non-subscriber Flows in `spaceId` used to seed a newly
   * subscribed Channel's Space Flow feed slip.
   */
  async listRecentOpenSpaceFlows(input: {
    requestId: string;
    spaceId: string;
    excludeChannelId: string;
    limit: number;
  }): Promise<Array<{ channelId: string; name: string; summary?: string; updatedAt: string }>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    const excludeChannelId = bounded(input.excludeChannelId, "excludeChannelId");
    const limit = Math.max(1, Math.min(20, Math.floor(input.limit)));
    return this.inSpaceSingleRead(requestId, "channel.recent-open-space-flows", spaceId, async (transaction) => {
      const rows = await queryRows(transaction, "channel_list_recent_open_space_flows_v4", `SELECT
          channel_id, name, metadata_json, activity_at, updated_at FROM data.channels
        WHERE space_id = $1 AND mode = 'open' AND channel_id <> $2
          AND NOT EXISTS (SELECT 1 FROM data.app_source_relations r
            WHERE r.connection_id=$4 AND r.space_id=$1 AND r.channel_id=channels.channel_id
              AND r.source_kind='repository' AND r.source_ref=$5)
        ORDER BY GREATEST(COALESCE(activity_at, updated_at), updated_at) DESC LIMIT $3`,
        [spaceId, excludeChannelId, limit, `${spaceId}:${SPACE_CONNECTOR.id}`, SPACE_FLOW_SOURCE], limit);
      return rows.map((row) => compact({
        channelId: String(row.channel_id), name: String(row.name),
        summary: optTrimmed((row.metadata_json as Record<string, unknown> | null)?.summary),
        updatedAt: iso((row.activity_at ?? row.updated_at) as Date | string),
      }));
    });
  }

  /**
   * Recently active closed Flows in `spaceId` readable by `userId` (owner/admin
   * or explicit channel access), used for the per-reader restricted overlay
   * beside a Space's open Live Overview document.
   */
  async listPersonalClosedFlows(input: {
    requestId: string;
    spaceId: string;
    userId: string;
    sinceIso: string;
    limit?: number;
  }): Promise<Array<{ channelId: string; name: string; summary: string | null; updatedAt: string }>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    const userId = bounded(input.userId, "userId");
    const limit = Math.max(1, Math.min(20, Math.trunc(input.limit ?? 8) || 8));
    const sinceIso = Number.isFinite(Date.parse(input.sinceIso)) ? input.sinceIso : new Date(0).toISOString();
    return this.inSpaceSingleRead(requestId, "channel.personal-closed-overview", spaceId, async (transaction) => {
      const rows = await queryRows(transaction, "channel_list_personal_closed_overview_v1", `SELECT
          c.channel_id, c.name, c.metadata_json, c.activity_at, c.updated_at FROM data.channels c
        WHERE c.space_id = $1 AND c.mode = 'closed'
          AND GREATEST(COALESCE(c.activity_at, c.updated_at), c.updated_at) >= $3::timestamptz
          AND ${channelCapabilityPredicate({ capability: "catalog_read", channelAlias: "c",
            principalKindSql: "'user'", principalIdSql: "$2" })}
        ORDER BY GREATEST(COALESCE(c.activity_at, c.updated_at), c.updated_at) DESC LIMIT $4`,
        [spaceId, userId, sinceIso, limit], limit);
      return rows.map((row) => ({
        channelId: String(row.channel_id), name: String(row.name),
        summary: optTrimmed((row.metadata_json as Record<string, unknown> | null)?.summary) ?? null,
        updatedAt: iso((row.activity_at ?? row.updated_at) as Date | string),
      }));
    });
  }

  async createTransferProposal(input: { requestId: string; proposalId: string; channelId: string;
    targetSpaceId: string; principal: SpaceControlPrincipal;
    ownerUserId?: string }): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const proposalId = bounded(input.proposalId, "proposalId");
    const channelId = bounded(input.channelId, "channelId");
    const targetSpaceId = bounded(input.targetSpaceId, "targetSpaceId");
    const sourceSpaceId = await this.resolveChannelSpaceId({ requestId, channelId });
    // Establish source access before looking up the supplied opaque target coordinate.
    await this.getChannel({ requestId, spaceId: sourceSpaceId, channelId, principal: input.principal });
    if (sourceSpaceId === targetSpaceId) throw new SpaceControlError("same_space_transfer", 400,
      "Use the ordinary parent change for a move within one Space");
    const source = await this.placement(requestId, "transfer.source", sourceSpaceId);
    const target = await this.placement(requestId, "transfer.target", targetSpaceId);
    if (source.shardId !== target.shardId) throw new SpaceControlError(
      "cross_shard_move_requires_copy", 409, "cross-shard Channel moves require copy-and-fence migration");
    return this.inSpace(requestId, "transfer.propose", source, async (tx) => {
      await assertTargetPlacementFence(tx, "transfer_draft_target_fence_v1", targetSpaceId, target.shardId, target.placementEpoch);
      const snapshot = await transferSnapshot(tx, sourceSpaceId, targetSpaceId, channelId);
      if (input.principal.kind === "user") requireTransferAdmin(snapshot, sourceSpaceId, input.principal.id);
      else await queryRequired(tx, "transfer_draft_agent_access_v4", `SELECT c.channel_id FROM data.channels c
        WHERE c.space_id = $2 AND c.channel_id = $3
          AND ${channelCapabilityPredicate({ capability: "space_transfer_propose", channelAlias: "c",
            principalKindSql: "'agent'", principalIdSql: "$1" })} LIMIT 1`,
        [input.principal.id, sourceSpaceId, channelId], errNotFound("channel_not_found", "Channel not found"));
      const existing = await queryOne<TransferRow>(tx, "transfer_replay_v1",
        "SELECT * FROM data.channel_transfer_proposals WHERE space_id = $1 AND proposal_id = $2", [sourceSpaceId, proposalId]);
      if (existing && (existing.channel_id !== channelId || existing.target_space_id !== targetSpaceId ||
          existing.target_parent_id !== null || existing.created_by_id !== input.principal.id ||
          existing.created_by_kind !== input.principal.kind)) throw new SpaceControlError(
        "transfer_id_conflict", 409, "Proposal id belongs to a different request");
      const row: TransferRow = existing ?? {
        space_id: sourceSpaceId, proposal_id: proposalId, target_space_id: targetSpaceId,
        channel_id: channelId, target_parent_id: null, created_by_kind: input.principal.kind,
        created_by_id: input.principal.id, snapshot_json: snapshot, outbound_user_id: null,
        outbound_at: null, inbound_user_id: null, inbound_at: null, status: "pending",
        created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      };
      if (!existing) {
        const pending = await queryRows(tx, "transfer_capacity_v1", `SELECT proposal_id
          FROM data.channel_transfer_proposals WHERE (space_id = ANY($1::text[]) OR target_space_id = ANY($1::text[]))
            AND status='pending' AND expires_at>clock_timestamp() LIMIT 100`, [[sourceSpaceId, targetSpaceId]], 100);
        if (pending.length >= 100) throw new SpaceControlError("transfer_capacity", 409,
          "Too many pending transfers for these Spaces; resolve existing proposals first");
        await execQuery(tx, "transfer_create_v1", `INSERT INTO data.channel_transfer_proposals
          (space_id, proposal_id, target_space_id, channel_id, target_parent_id, created_by_kind, created_by_id,
           snapshot_json, status, created_at, expires_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,'pending',$9,$10)`,
          [sourceSpaceId, proposalId, targetSpaceId, channelId, null, input.principal.kind,
            input.principal.id, JSON.stringify(snapshot), row.created_at, row.expires_at]);
      }
      // Agent drafts do not disclose target membership, other Spaces' metadata, or acknowledgement capabilities.
      return { proposal: input.principal.kind === "agent"
        ? { id: proposalId, sourceSpaceId, targetSpaceId, channelId, status: row.status,
            instruction: "Ask human admins to confirm outbound and inbound in Web. Agents cannot acknowledge." }
        : transferView(row, input.principal.id) };
    });
  }

  async listTransferProposals(input: { requestId: string; spaceId: string; principal: SpaceControlPrincipal;
    channelId?: string }): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    if (input.principal.kind !== "user") throw new SpaceControlError(
      "human_required", 403, "Only human admins may review transfer proposals");
    return this.inSpaceSingleRead(requestId, "transfer.list", spaceId, async (tx) => {
      // Keep current admin authority in the same snapshot as the proposals,
      // including on the single read's fresh-connection recovery.
      const rows = await queryRows<TransferRow>(tx, "transfer_list_v2", `SELECT p.*
        FROM (SELECT user_id FROM data.space_members
          WHERE space_id=$1 AND user_id=$3 AND role IN ('owner','admin') LIMIT 1) admin
        LEFT JOIN LATERAL (SELECT * FROM data.channel_transfer_proposals
          WHERE (space_id=$1 OR target_space_id=$1) AND ($2::text IS NULL OR channel_id=$2)
            AND ((status='pending' AND expires_at>clock_timestamp()) OR
              (status='completed' AND completed_at>clock_timestamp()-interval '1 day'))
          ORDER BY (status='pending') DESC, created_at DESC, proposal_id DESC LIMIT 100
        ) p ON true
        ORDER BY (p.status='pending') DESC, p.created_at DESC, p.proposal_id DESC`,
        [spaceId, input.channelId ?? null, input.principal.id], 100);
      if (!rows[0]) throw new SpaceControlError("transfer_admin_required", 403, "Space admin required");
      // The outer join keeps an authorized empty queue distinct from no access.
      return { proposals: rows.filter((row) => row.proposal_id !== null)
        .map((row) => transferView(row, input.principal.id)) };
    });
  }

  async acknowledgeTransferProposal(input: { requestId: string; sourceSpaceId: string; proposalId: string;
    role: TransferRole; principal: SpaceControlPrincipal }): Promise<Record<string, unknown>> {
    if (input.principal.kind !== "user") throw new SpaceControlError(
      "human_required", 403, "Only humans may acknowledge a transfer; use Web outbound/inbound confirmation");
    if (input.role !== "outbound" && input.role !== "inbound") throw new SpaceControlError(
      "invalid_transfer_role", 400, "Confirm exactly one role: outbound or inbound");
    const requestId = bounded(input.requestId, "requestId", 200);
    const sourceSpaceId = bounded(input.sourceSpaceId, "sourceSpaceId");
    const proposalId = bounded(input.proposalId, "proposalId");
    const row = await this.inSpace(requestId, "transfer.acknowledge", sourceSpaceId, async (tx) => {
      const row = await lockTransfer(tx, sourceSpaceId, proposalId);
      const roleSpace = input.role === "outbound" ? row.space_id : row.target_space_id;
      await requireSpaceAdmin(tx, "transfer_ack_admin_v1", roleSpace, input.principal.id,
        "transfer_admin_required", "This role requires its Space admin");
      if (row.status === "completed") return row;
      await validateTransfer(tx, row);
      const userField = input.role === "outbound" ? "outbound_user_id" : "inbound_user_id";
      const timeField = input.role === "outbound" ? "outbound_at" : "inbound_at";
      if (!row[userField]) {
        row[userField] = input.principal.id;
        row[timeField] = new Date().toISOString();
        await execQuery(tx, `transfer_ack_${input.role}_v1`,
          `UPDATE data.channel_transfer_proposals SET ${userField} = $3, ${timeField} = $4 WHERE space_id = $1 AND proposal_id = $2`,
          [sourceSpaceId, proposalId, input.principal.id, row[timeField]]);
      }
      return row;
    });
    let stopTargets: unknown[] = [];
    if (row.status !== "completed" && row.outbound_user_id && row.inbound_user_id) {
      const moved = await this.mutateChannel({ requestId, commandId: `transfer:${proposalId}`, kind: "channel_configure",
        channelId: row.channel_id, spaceId: row.target_space_id,
        actorUserId: input.principal.id, at: new Date().toISOString(),
        moveTree: row.snapshot_json.tree.map((channel) => ({ channelId: channel.channel_id,
          expectedVersion: Number(channel.version) })),
      }, { sourceSpaceId, proposalId });
      if (Array.isArray(moved.archiveStopTargets)) stopTargets = moved.archiveStopTargets;
      row.status = "completed";
    }
    return compact({ proposal: transferView(row, input.principal.id),
      stopTargets: stopTargets.length > 0 ? stopTargets : undefined });
  }

  /** Human confirmation is checked at the HTTP boundary; PostgreSQL owns admission and retirement. */
  async deleteChannel(input: { requestId: string; spaceId: string; channelId: string;
    actorUserId: string; name: string; at: string }): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const spaceId = bounded(input.spaceId, "spaceId");
    const channelId = bounded(input.channelId, "channelId");
    const actorUserId = bounded(input.actorUserId, "actorUserId");
    const at = iso(input.at);
    return this.inSpace(requestId, "channel.delete", spaceId, async tx => {
      await requireSpaceAdmin(tx, "channel_deletion_admin_v1", spaceId, actorUserId);
      const result = await retireChannel(tx, { ...input, spaceId, channelId, actorUserId, at });
      // An idempotent repeat still advances the catalog, recovering a lost invalidation.
      await requiredControlHead(tx, { name: "channel_deletion_head_v1", spaceId, at });
      return { ...result, channelId, spaceId };
    });
  }

  async mutateChannel(
    input: PostgresChannelMutation,
    transfer?: { sourceSpaceId: string; proposalId: string },
    resolvedSourceSpaceId?: string,
  ): Promise<Record<string, unknown>> {
    const requestId = bounded(input.requestId, "requestId", 200);
    const commandId = bounded(input.commandId, "commandId");
    const channelId = bounded(input.channelId, "channelId");
    const actorUserId = bounded(input.actorUserId, "actorUserId");
    requireExpectedVersion(input.expectedVersion, 1);
    const at = iso(input.at);
    const sourceSpaceId = transfer?.sourceSpaceId ??
      (resolvedSourceSpaceId ? bounded(resolvedSourceSpaceId, "sourceSpaceId")
        : await this.resolveChannelSpaceId({ requestId, channelId }));
    const placement = await this.placement(requestId, `channel.${input.kind}`, sourceSpaceId);
    const targetPlacement = input.kind === "channel_configure" && input.spaceId &&
        input.spaceId !== sourceSpaceId
      ? await this.placement(requestId, "channel.cross-space-move", input.spaceId)
      : null;
    if (targetPlacement && targetPlacement.shardId !== placement.shardId) {
      throw new SpaceControlError(
        "cross_shard_move_requires_copy", 409,
        "cross-shard Channel moves require copy-and-fence migration",
      );
    }
    const requestDigest = await digest(input);
    const needsSerializable = Boolean(transfer)
      || (input.spaceId !== undefined && input.spaceId !== sourceSpaceId);
    const context: DatabaseRequestContext = {
      ...(needsSerializable ? { isolation: "serializable" as const } : {}),
      requestId, operation: `channel.${input.kind}`,
      placement: {
        spaceId: sourceSpaceId,
        shardId: placement.shardId,
        placementEpoch: placement.placementEpoch,
      },
    };
    const runMutation = () => this.transaction(context, async (transaction) => {
      if (transfer) {
        const proposal = await lockTransfer(transaction, transfer.sourceSpaceId, transfer.proposalId);
        if (proposal.status === "completed") {
          return { entityId: proposal.channel_id,
            affectedChannelIds: proposal.snapshot_json.tree.map((row) => row.channel_id) };
        }
      }
      // Lock the Channel row before reading the idempotency ledger so same-Space
      // READ COMMITTED configures serialize concurrent retries of the same commandId
      // behind the in-flight writer and advance space_control_heads via row lock
      // instead of aborting with 40001 under Space-wide head bursts (XMATRIX-HUB-7N).
      const root = await queryOne<ChannelRow>(transaction, "channel_mutation_root_lock_v2",
        `SELECT channel_id, space_id, name, mode, metadata_json, version, search_rank_sequence, created_at, updated_at
          FROM data.channels WHERE channel_id = $1 FOR UPDATE`, [channelId]);
      const replay = await idempotentReplay(transaction, sourceSpaceId, commandId, input.kind, requestDigest);
      if (replay) return replay;
      if (!root || root.mode === "deleted") throw new SpaceControlError("not_found", 404, "channel not found");
      const expectedVersion = input.expectedVersion ?? Number(root.version);
      assertVersionMatch(root.version, expectedVersion, "channel version conflict");
      const actorRole = await spaceMemberRole(transaction, "channel_mutation_actor_role_v1", root.space_id, actorUserId);
      // xMatrix writes a task's About itself; the task ran on a member's Machine, as that member.
      const admitted = actorRole && (["owner", "admin"].includes(actorRole) || input.summaryAuthor !== undefined);
      if (!admitted && !transfer) throw new SpaceControlError("forbidden", 403, "Space admin required");

      if (input.actorRunId) {
        await queryRequired(transaction, "channel_metadata_actor_run_v2",
          `SELECT 1 FROM data.runs WHERE run_id=$1 AND owner_user_id=$2 AND status IN (${ACTIVE_RUN_STATUS_SQL}) FOR SHARE`,
          [input.actorRunId, actorUserId], () => new SpaceControlError("agent_run_forbidden", 403, "The acting Agent Run is not live"));
      }
      if (input.summaryAuthor && (input.mode !== undefined || input.topic !== undefined ||
          input.spaceId !== undefined ||
          input.restoreRevision !== undefined || (input.name !== undefined && !input.automaticName))) {
        throw new SpaceControlError("channel_about_scope_invalid", 403, "About may only update its summary and automatic name");
      }
      if (input.expectedRevision !== undefined && metadataRevision(root.metadata_json) !== input.expectedRevision) {
        throw new SpaceControlError("metadata_revision_conflict", 409, "Channel metadata revision conflict");
      }
      if (input.restoreRevision !== undefined) {
        if (!Number.isSafeInteger(input.restoreRevision) || input.restoreRevision < 0 ||
            input.expectedRevision === undefined || input.name !== undefined || input.summary !== undefined ||
            input.spaceId !== undefined || input.summaryAuthor) throw new SpaceControlError(
          "invalid_command", 400, "Restore requires restoreRevision and expectedRevision only");
      }
      let entityVersion = Number(root.version);
      let affected: ChannelRow[] = [];
      let movedToSpaceId: string | null = null;
      let explicitProjectionMutations: Record<string, unknown>[] | null = null;
      let archiveStopTargets: Record<string, unknown>[] = [];
      let instancesKilled = 0;
      if (input.kind === "channel_configure") {
        if (input.spaceId !== undefined && input.spaceId !== root.space_id) {
          if (!transfer) throw new SpaceControlError("transfer_proposal_required", 409,
            "Cross-Space moves require a proposal and separate human outbound and inbound confirmations");
          await assertTargetPlacementFence(transaction, "transfer_target_placement_fence_v1",
            input.spaceId, targetPlacement?.shardId, targetPlacement?.placementEpoch);
          const proposal = await lockTransfer(transaction, transfer.sourceSpaceId, transfer.proposalId);
          if (proposal.status !== "pending" || proposal.channel_id !== channelId ||
              proposal.space_id !== root.space_id || proposal.target_space_id !== input.spaceId ||
              !proposal.outbound_user_id || !proposal.inbound_user_id) {
            throw new SpaceControlError("transfer_confirmation_required", 403, "Both human confirmations are required");
          }
          const snapshot = await validateTransfer(transaction, proposal);
          if (!snapshot.members.some((member) => member.user_id === actorUserId &&
              ["owner", "admin"].includes(member.role))) throw new SpaceControlError(
            "transfer_admin_required", 403, "Current Space admin required");
          requireTransferAdmin(snapshot, proposal.space_id, proposal.outbound_user_id);
          requireTransferAdmin(snapshot, proposal.target_space_id, proposal.inbound_user_id);
          const targetSpaceId = bounded(input.spaceId, "spaceId");
          if (input.moveTree && (input.moveTree.length === 0 || input.moveTree.length > 10_000)) {
            throw new SpaceControlError(
              "invalid_command", 400, "cross-Space Channel move requires a bounded exact tree snapshot",
            );
          }
          await requireSpaceAdmin(transaction, "channel_move_target_admin_v1", targetSpaceId,
            proposal.inbound_user_id, "forbidden", "target Space admin required");
          // A conversation moves alone: whatever once sat under it stays where it is.
          const moveRows = [root];
          if (moveRows.some((row) => row.space_id !== root.space_id)) {
            throw new SpaceControlError("conflict", 409, "Channel tree changed while move was prepared");
          }
          const actual = moveRows.map((row) => ({
            channelId: row.channel_id, expectedVersion: Number(row.version),
          })).sort((left, right) => left.channelId.localeCompare(right.channelId));
          if (input.moveTree) {
            const expected = input.moveTree.map((row) => ({
              channelId: bounded(row.channelId, "moveTree.channelId"),
              expectedVersion: row.expectedVersion,
            })).sort((left, right) => left.channelId.localeCompare(right.channelId));
            if (JSON.stringify(actual) !== JSON.stringify(expected)) {
              throw new SpaceControlError("conflict", 409, "Channel tree changed while move was prepared");
            }
          }
          const ids = moveRows.map((row) => row.channel_id);
          // Live work and Channel-bound authority end with the move, as live
          // work does on archive; the blocker query below still fails closed
          // on live work the move could not account for.
          const stopped = await terminalizeArchivedChannelTree(transaction, ids, at);
          archiveStopTargets = stopped.archiveStopTargets;
          instancesKilled = stopped.instancesKilled;
          await releaseChannelTreeForMove(transaction, ids, at);
          const blocker = await queryOne<QueryResultRow & { blocker_kind: string }>(transaction, "channel_move_blockers_v3",
            `SELECT 'live run' AS blocker_kind FROM data.runs
                WHERE channel_id = ANY($1::text[]) AND status IN (${ACTIVE_RUN_STATUS_SQL})
              UNION ALL SELECT 'live instance' AS blocker_kind FROM data.instances i
                WHERE i.channel_id = ANY($1::text[]) AND i.status <> 'offline'
                  AND NOT EXISTS (SELECT 1 FROM data.runs r
                    WHERE r.run_id = i.run_id AND r.channel_id = i.channel_id
                      AND r.status IN (${TERMINAL_RUN_STATUS_SQL}))
              LIMIT 1`, [ids]);
          if (blocker) throw new SpaceControlError("conflict", 409, `resolve ${blocker.blocker_kind} before moving`);
          const nextName = input.name === undefined ? root.name : bounded(input.name, "name");
          const nextMode = input.mode ?? root.mode;
          await execQuery(transaction, "channel_move_prune_acl_v2", `DELETE FROM data.channel_access a WHERE a.channel_id = ANY($1::text[]) AND (
              (a.subject_kind = 'user' AND NOT EXISTS (SELECT 1 FROM data.space_members m
                WHERE m.space_id = $2 AND m.user_id = a.subject_id)) OR
              (a.subject_kind = 'agent' AND NOT ${agentInSpacePredicate("$2", "a.subject_id")}))`, [ids, targetSpaceId]);
          const rootMetadata = { ...root.metadata_json };
          applyChannelTopicSummaryPatch(rootMetadata, input, at);
          delete rootMetadata.spaceFlowSubscription;
          explicitProjectionMutations = [];
          for (const row of moveRows) {
            const isRoot = row.channel_id === channelId;
            const version = Number(row.version) + 1;
            const childMetadata = row.metadata_json ? { ...row.metadata_json } : null;
            if (childMetadata) delete childMetadata.spaceFlowSubscription;
            const nextRow: ChannelRow = {
              ...row, space_id: targetSpaceId, name: isRoot ? nextName : row.name,
              mode: isRoot ? nextMode : row.mode, metadata_json: isRoot ? rootMetadata : childMetadata,
              version, updated_at: at,
            };
            if (isRoot && (input.name !== undefined || input.summary !== undefined)) {
              await appendMetadataRevision(transaction, root, nextRow, input);
            }
            await queryRequired(transaction, "channel_move_row_v2", `UPDATE data.channels SET space_id = $2,
                name = $3, name_key = $4, mode = $5, metadata_json = $6::jsonb, version = $7, updated_at = $8,
                activity_at=GREATEST(COALESCE(activity_at,updated_at),$8::timestamptz)
              WHERE channel_id = $1 AND version = $9 RETURNING channel_id`,
              [row.channel_id, targetSpaceId, nextRow.name, channelNameStorageKey(nextRow.name, row.channel_id),
                nextRow.mode, JSON.stringify(nextRow.metadata_json), version, at, row.version],
              errConflict("Channel tree changed"));
            await execQuery(transaction, "channel_move_acl_scope_v1",
              "UPDATE data.channel_access SET space_id = $2, updated_at = $3 WHERE channel_id = $1",
              [row.channel_id, targetSpaceId, at]);
            await execQuery(transaction, "channel_move_directory_v1",
              "UPDATE control.channel_space_directory SET space_id = $2, updated_at = $3 WHERE channel_id = $1",
              [row.channel_id, targetSpaceId, at]);
            if (channelScope(row) !== channelScope(nextRow)) {
              explicitProjectionMutations.push(projectionMutation(row, version, "tombstone"));
            }
            explicitProjectionMutations.push(projectionMutation(nextRow, version, "upsert"));
            affected.push(nextRow);
            if (isRoot) entityVersion = version;
          }
          await moveChannelSpaceFacts(transaction, root.space_id, targetSpaceId, ids);
          await execQuery(transaction, "transfer_complete_v1", `UPDATE data.channel_transfer_proposals
            SET status = 'completed', completed_at = $3 WHERE space_id = $1 AND proposal_id = $2`,
            [proposal.space_id, proposal.proposal_id, at]);
          movedToSpaceId = targetSpaceId;
        } else {
          if (input.moveTree) {
            throw new SpaceControlError("invalid_command", 400, "moveTree is only valid for a cross-Space move");
          }
          let nextName = input.name === undefined ? root.name : bounded(input.name, "name");
          const nextMode = input.mode ?? root.mode;
          const nextMetadata = { ...root.metadata_json };
          if (input.restoreRevision !== undefined) {
            const restored = await queryRequired<QueryResultRow & { name: string; summary: string | null; auto_name: boolean; summary_source_json: unknown }>(
              transaction, "channel_metadata_restore_read_v1",
              "SELECT name,summary,auto_name,summary_source_json FROM data.channel_metadata_revisions WHERE channel_id=$1 AND revision=$2",
              [channelId, input.restoreRevision], errNotFound("not_found", "Metadata revision not found"));
            nextName = restored.name;
            if (restored.summary === null) delete nextMetadata.summary;
            else nextMetadata.summary = restored.summary;
            if (restored.auto_name) nextMetadata.autoName = true;
            else delete nextMetadata.autoName;
            delete nextMetadata.autoNameSettled;
            if (restored.summary_source_json === null) delete nextMetadata.summarySource;
            else nextMetadata.summarySource = restored.summary_source_json;
          }
          if (input.name !== undefined) {
            if (input.automaticName && nextMetadata.autoName !== true) {
              throw new SpaceControlError("channel_named_by_person", 409, "Someone named this conversation");
            }
            if (!input.automaticName) {
              delete nextMetadata.autoName;
              delete nextMetadata.autoNameSettled;
            }
          }
          if (input.settleAutomaticName === true && nextMetadata.autoName === true) {
            nextMetadata.autoNameSettled = true;
          }
          applyChannelTopicSummaryPatch(nextMetadata, input, at);
          if (input.name !== undefined || input.summary !== undefined || input.restoreRevision !== undefined) {
            await appendMetadataRevision(transaction, root, { ...root, name: nextName, metadata_json: nextMetadata }, input);
          }
          entityVersion += 1;
          const legacyLockedSlug = derivePublicSlugFromTitle(root.name) ?? "";
          const updated = await queryRequired<ChannelRow>(transaction, "channel_configure_v7",
            `UPDATE data.channels SET name = $2, name_key = $3, mode = $4, metadata_json = $5::jsonb,
                public_slug = CASE WHEN $9::text IS NOT NULL AND published_at IS NOT NULL AND public_slug IS NULL AND name <> $2 THEN $9 ELSE public_slug END,
                public_history_enabled = CASE WHEN $4 <> 'open' THEN FALSE ELSE public_history_enabled END,
                version = $6, updated_at = $7,
                activity_at=GREATEST(COALESCE(activity_at,updated_at),$7::timestamptz)
              WHERE channel_id = $1 AND version = $8
              RETURNING ${CHANNEL_CORE_COLUMNS_SQL}, search_rank_sequence`,
            [channelId, nextName, channelNameStorageKey(nextName, channelId), nextMode,
              JSON.stringify(nextMetadata), entityVersion, at, expectedVersion, legacyLockedSlug],
            errConflict("channel changed"));
          affected = [updated];
        }
      }

      const commitSequence = await requiredControlHead(transaction, {
        name: "channel_mutation_head_advance_v1", spaceId: root.space_id, at,
      });
      if (movedToSpaceId) {
        await requiredControlHead(transaction, {
          name: "channel_move_target_head_advance_v1", spaceId: movedToSpaceId, at,
        }, "target Space control head is unavailable");
      }
      const projectionMutations = explicitProjectionMutations ??
        affected.map((row) => projectionMutation(row, Number(row.version), "upsert"));
      const members = await queryRows<QueryResultRow & { user_id: string }>(transaction,
        "channel_mutation_recipients_v1", `SELECT DISTINCT user_id FROM data.space_members
          WHERE space_id = ANY($1::text[]) ORDER BY user_id LIMIT 10000`,
        [[root.space_id, ...(movedToSpaceId ? [movedToSpaceId] : [])]], 10_000);
      const result: Record<string, unknown> = {
        entityId: channelId,
        entityVersion,
        affectedChannelIds: affected.map((row) => row.channel_id),
        ...(movedToSpaceId ? { archiveStopTargets, instancesKilled } : {}),
        projectionMutations,
        recipientChanges: members.map((member) => ({
          userId: member.user_id,
          visibilityScopeId: `channel:${channelId}`,
          change: "entitlement_changed",
        })),
      };
      await commitSpaceCommand(transaction, {
        name: "channel_mutation_outbox_v1", spaceId: root.space_id, commitSequence, aggregateKind: "channel",
        aggregateId: channelId, commandId, commandKind: input.kind, requestDigest, result, at,
      });
      return result;
    });
    const result = needsSerializable
      ? await runMutation()
      : await retryBeforeCommit(runMutation, { lockTimeout: true });
    const deletedChannelIds = Array.isArray(result.deletedChannelIds)
      ? result.deletedChannelIds.filter((value): value is string => typeof value === "string") : [];
    if (deletedChannelIds.length > 0) {
      const versions = new Map<string, number>();
      if (Array.isArray(result.projectionMutations)) {
        for (const value of result.projectionMutations) {
          if (value && typeof value === "object") {
            const mutation = value as Record<string, unknown>;
            if (typeof mutation.entityId === "string" &&
                Number.isSafeInteger(Number(mutation.entityVersion))) {
              versions.set(mutation.entityId, Number(mutation.entityVersion));
            }
          }
        }
      }
      await this.channelDirectory.publishMany({
        requestId,
        operation: "channel.directory-publish",
      }, deletedChannelIds.map((deletedId) => ({
        channelId: deletedId,
        spaceId: sourceSpaceId,
        shardId: placement.shardId,
        placementEpoch: placement.placementEpoch,
        entityVersion: versions.get(deletedId) ?? Number(result.entityVersion),
        state: "deleted" as const,
        updatedAt: at,
      })));
    } else {
      const affectedChannelIds = Array.isArray(result.affectedChannelIds)
        ? result.affectedChannelIds.filter((value): value is string => typeof value === "string") : [];
      await this.publishCurrentChannelRoutes(requestId, placement, affectedChannelIds);
    }
    return result;
  }

  private async visibleHumanIds(transaction: DatabaseTransaction, channel: ChannelRow): Promise<string[]> {
    const rows = await queryRows<QueryResultRow & { user_id: string }>(transaction,
      "closed_channel_visible_members_v1", CLOSED_CHANNEL_VISIBLE_HUMANS_SQL("$1", "$2"),
      [channel.space_id, channel.channel_id], 10_000);
    return rows.map((row) => row.user_id);
  }
}
