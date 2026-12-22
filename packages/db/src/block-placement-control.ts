import crypto from "node:crypto";
import type { QueryResultRow } from "pg";
import {
  defaultMessagePosition,
  MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS,
  messagePositionBetween,
  PAGE_BODY_SAFETY_MAX_BYTES,
  PAGE_BODY_SAFETY_MAX_MIB,
  sha256Hex,
  utf8ByteLength,
  type ContainerBlockEventKind,
  type ContainerBlockRole,
  type ContainerKind,
  type UnifiedBlockKind,
} from "@xmatrix/protocol";
import { inActiveSpace, readInActiveSpace } from "./active-space.js";
import { requireAgentChannelAccess, type AgentChannelRunProof } from "./agent-channel-access.js";
import { recordBlockRevisionMutation } from "./block-revision-control.js";
import type { BlockActorRef, ContainerBlockEventRecord, ContainerBlockPlacement } from "./block-store.js";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { requireRow } from "./control-error.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import {
  accessibleTree,
  guestEmail,
  isPublic,
  openToEveryMember,
  pageActor,
  readerTree,
  sharedThrough,
  type PageActor,
} from "./page-control.js";
import { compact, nullIso, optTrimmed } from "./row-codec.js";
import { storedIso as iso } from "./stored-values.js";

/**
 * Phase 4 Cross-Container Block Placement authority (design page `bdc4bf6c`
 * §2.2 / §3 / §4 Risk 2): fail-closed joint permissions, 32-placement cap,
 * home-scoped content writes, exposure-widening transfer guards, and read-only
 * Human-only fan-out audience resolution without mutating `delivery_cursors`.
 */

const MAX_LIST_BLOCKS = 500;
const MAX_EVENTS_LIMIT = 100;
const MAX_SEARCH_TERMS = 8;
const MAX_RECIPIENT_USERS = 2_000;

export class BlockPlacementError extends MessageAuthorityError {
  constructor(
    code: string,
    status: number,
    message = code,
    readonly detail?: Record<string, unknown>,
  ) {
    super(code, status, message);
  }
}

export type BlockPlacementPrincipal =
  | { kind: "user"; id: string; label?: string }
  | { kind: "agent"; id: string; label?: string; runProof: AgentChannelRunProof }
  | { kind: "guest"; userId?: string; email: string }
  | { kind: "public" };

export type ContainerExposureLevel = "restricted" | "open" | "guest_shared" | "public";

export interface ContainerExposureProfile {
  containerId: string;
  containerKind: ContainerKind;
  level: ContainerExposureLevel;
  isRestricted: boolean;
  isPublished: boolean;
  hasGuests: boolean;
  granteeKeys: readonly string[];
}

export interface ExposureWideningDecision {
  widens: boolean;
  reason: string | null;
}

export interface PlacedBlockView {
  blockId: string;
  containerId: string;
  containerKind: ContainerKind;
  homeContainerId: string;
  homeContainerKind: ContainerKind;
  isExternalPlacement: boolean;
  blockKind: UnifiedBlockKind;
  entityVersion: number;
  contentHash: string;
  body: string;
  payloadBundleBase64: string | null;
  authorKind: BlockActorRef["kind"];
  authorId: string;
  position: string;
  parentBlockId: string | null;
  role: ContainerBlockRole;
  localSequence: number;
  headingSlug: string | null;
  placedAt: string;
  updatedAt: string;
  editedAt: string | null;
  recalledAt: string | null;
  canEditContent: boolean;
  canMoveOrUnplace: boolean;
}

export interface NonHomeBlockFanoutTarget {
  containerId: string;
  containerKind: ContainerKind;
  recipientUserIds: string[];
}

export interface TransferHomeResult {
  blockId: string;
  transferred: boolean;
  oldHomeContainerId: string;
  oldHomeContainerKind: ContainerKind;
  newHomeContainerId: string;
  newHomeContainerKind: ContainerKind;
  widensExposure: boolean;
  placement: ContainerBlockPlacement | null;
  event: ContainerBlockEventRecord | null;
}

export interface EditPlacedBlockResult {
  kind: "edit" | "suggestion";
  blockId: string;
  homeContainerId: string;
  homeContainerKind: ContainerKind;
  entityVersion: number;
  revision: number;
  contentHash: string;
  body: string;
  previousBody?: string;
  updatedAt: string;
  nonHomeTargets: readonly { containerId: string; containerKind: ContainerKind }[];
}

interface ContainerAccess {
  containerId: string;
  containerKind: ContainerKind;
  canRead: boolean;
  canWrite: boolean;
  isAdmin: boolean;
  agentSuggestOnly: boolean;
  memberUserId: string | null;
}

type PrincipalScopeInput = { requestId: string; spaceId: string; principal: BlockPlacementPrincipal };
type ContainerScopeInput = PrincipalScopeInput & { containerId: string };
type ContainerBlockScopeInput = ContainerScopeInput & { blockId: string };
type AnchorInput = { afterBlockId?: string; underBlockId?: string };
type PlacementMutationResult = { placement: ContainerBlockPlacement; event: ContainerBlockEventRecord };
type GrantRow = QueryResultRow & { subject_kind: string; subject_id: string };
type SqlSpec = { name: string; text: string; values: unknown[] };

interface ComputedPosition {
  position: string;
  parentBlockId: string | null;
  localSequence: number;
  targetKind: "after" | "under" | null;
  targetBlockId: string | null;
}

const HEAD_REVISION_BODY_SUBQUERY = `(SELECT br.body FROM data.block_revisions br
   WHERE br.space_id = m.space_id AND br.block_id = m.message_id AND br.revision = m.entity_version
   LIMIT 1) AS head_revision_body`;

const JOINED_PLACED_BLOCK_SELECT = `SELECT cb.*,
  m.container_kind AS block_container_kind, m.block_kind, m.entity_version,
  m.content_hash, m.payload_bundle_base64, m.preview_json,
  m.author_kind, m.author_id, m.edited_at, m.recalled_at,
  ${HEAD_REVISION_BODY_SUBQUERY}
FROM data.container_blocks cb
JOIN data.messages m ON m.space_id = cb.space_id AND m.message_id = cb.block_id`;

const CONTAINER_BLOCK_INSERT_COLUMNS = `space_id, container_id, block_id, container_kind, home_container_id,
  position, parent_block_id, role, local_sequence, heading_slug, placed_at, updated_at, removed_at`;

const UNIFIED_BLOCK_KINDS = new Set<UnifiedBlockKind>([
  "prose", "heading", "turn", "fact", "ask", "command", "program",
]);
const EXPOSURE_RANK: Record<ContainerExposureLevel, number> = {
  restricted: 0, open: 1, guest_shared: 2, public: 3,
};

async function queryOne<T extends QueryResultRow = QueryResultRow>(
  tx: DatabaseTransaction,
  query: SqlSpec,
): Promise<T | undefined> {
  return (await tx.query<T>({ ...query, maxRows: 1 }))[0];
}

async function queryRequired<T extends QueryResultRow = QueryResultRow>(
  tx: DatabaseTransaction,
  query: SqlSpec,
  onMissing: () => Error,
): Promise<T> {
  return requireRow(await tx.query<T>({ ...query, maxRows: 1 }), onMissing);
}

const queryExec = (tx: DatabaseTransaction, query: SqlSpec) => tx.query({ ...query, maxRows: 0 });

function bounded(value: unknown, field: string, max = 300): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new BlockPlacementError("invalid_request", 400, `${field} is invalid`);
  }
  return value.trim();
}

const clampLimit = (value: number | undefined, fallback: number, max: number) =>
  Math.max(1, Math.min(max, Math.trunc(value ?? fallback)));

const limitExceededError = (message: string) =>
  new BlockPlacementError("block_placement_limit_exceeded", 409, message, {
    limit: MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS,
  });

function normalizeRole(role: unknown, containerKind: ContainerKind): ContainerBlockRole {
  if (role === undefined || role === null) return containerKind === "page" ? "body" : "stream";
  if (role === "body" || role === "stream" || role === "pinned") return role;
  throw new BlockPlacementError("invalid_request", 400, "role is invalid");
}

const normalizeContainerKind = (value: unknown): ContainerKind =>
  value === "page" ? "page" : "channel";

const normalizeAuthorKind = (value: unknown): BlockActorRef["kind"] =>
  value === "agent" || value === "app" || value === "system" ? value : "user";

function normalizeBlockKind(value: unknown, containerKind: ContainerKind): UnifiedBlockKind {
  if (typeof value === "string" && UNIFIED_BLOCK_KINDS.has(value as UnifiedBlockKind)) {
    return value as UnifiedBlockKind;
  }
  return containerKind === "page" ? "prose" : "turn";
}

function extractBodyText(row: QueryResultRow): string {
  if (typeof row.head_revision_body === "string") return row.head_revision_body;
  const preview = row.preview_json as Record<string, unknown> | null;
  if (preview && typeof preview === "object") {
    if (typeof preview.body === "string") return preview.body;
    if (typeof preview.bodyPreview === "string") return preview.bodyPreview;
  }
  return "";
}

function makeAccess(
  containerId: string,
  containerKind: ContainerKind,
  overrides: Partial<Omit<ContainerAccess, "containerId" | "containerKind">> = {},
): ContainerAccess {
  return {
    containerId, containerKind,
    canRead: false, canWrite: false, isAdmin: false, agentSuggestOnly: false, memberUserId: null,
    ...overrides,
  };
}

function assertContainerAccess(
  access: ContainerAccess | undefined,
  opts: {
    readCode: string;
    readMessage: string;
    writeCode?: string;
    writeMessage?: string;
    writeDetail?: Record<string, unknown>;
  },
): ContainerAccess {
  if (!access || !access.canRead) throw new BlockPlacementError(opts.readCode, 404, opts.readMessage);
  if (opts.writeCode && !access.canWrite) {
    throw new BlockPlacementError(opts.writeCode, 403, opts.writeMessage ?? opts.writeCode, opts.writeDetail);
  }
  return access;
}

function serializePlacement(row: QueryResultRow): ContainerBlockPlacement {
  return {
    spaceId: String(row.space_id),
    containerId: String(row.container_id),
    containerKind: normalizeContainerKind(row.container_kind),
    blockId: String(row.block_id),
    homeContainerId: String(row.home_container_id),
    position: String(row.position),
    parentBlockId: (row.parent_block_id as string | null) ?? null,
    role: row.role as ContainerBlockRole,
    localSequence: Number(row.local_sequence),
    headingSlug: (row.heading_slug as string | null) ?? null,
    placedAt: iso(row.placed_at),
    updatedAt: iso(row.updated_at),
    removedAt: nullIso(row.removed_at),
  };
}

function serializeEvent(row: QueryResultRow): ContainerBlockEventRecord {
  return {
    spaceId: String(row.space_id),
    eventId: String(row.event_id),
    containerId: String(row.container_id),
    containerKind: normalizeContainerKind(row.container_kind),
    blockId: String(row.block_id),
    eventKind: row.event_kind as ContainerBlockEventKind,
    actorKind: row.actor_kind as "user" | "agent" | "system",
    actorId: String(row.actor_id),
    fromPosition: (row.from_position as string | null) ?? null,
    fromParentBlockId: (row.from_parent_block_id as string | null) ?? null,
    toPosition: (row.to_position as string | null) ?? null,
    toParentBlockId: (row.to_parent_block_id as string | null) ?? null,
    targetKind: (row.target_kind as "after" | "under" | "revert" | null) ?? null,
    targetBlockId: (row.target_block_id as string | null) ?? null,
    revertedEventId: (row.reverted_event_id as string | null) ?? null,
    movedChildren: Array.isArray(row.moved_children_json) ? row.moved_children_json : null,
    occurredAt: iso(row.occurred_at),
  };
}

const hasAddedGrantee = (fromKeys: readonly string[], toKeys: readonly string[]): boolean => {
  const fromSet = new Set(fromKeys);
  return toKeys.some((key) => !fromSet.has(key));
};

/** Pure fail-closed exposure widening evaluator for `transfer_home` (design §2.2). */
export function doesTransferWidenExposure(
  from: ContainerExposureProfile,
  to: ContainerExposureProfile,
): ExposureWideningDecision {
  if (EXPOSURE_RANK[to.level] > EXPOSURE_RANK[from.level]) {
    return { widens: true, reason: `${from.level}_to_${to.level}` };
  }
  if (from.level === "restricted" && to.level === "restricted") {
    if (from.containerKind !== to.containerKind) {
      return { widens: true, reason: "restricted_cross_kind_model_change" };
    }
    if (to.isPublished || to.hasGuests) {
      return { widens: true, reason: "restricted_to_external_audience" };
    }
    if (hasAddedGrantee(from.granteeKeys, to.granteeKeys)) {
      return { widens: true, reason: "restricted_grantee_set_widened" };
    }
    return { widens: false, reason: null };
  }
  if (from.level === "guest_shared" && to.level === "guest_shared" &&
      hasAddedGrantee(from.granteeKeys, to.granteeKeys)) {
    return { widens: true, reason: "guest_audience_widened" };
  }
  return { widens: false, reason: null };
}

async function detectContainerKinds(
  tx: DatabaseTransaction,
  spaceId: string,
  containerIds: readonly string[],
): Promise<Map<string, ContainerKind>> {
  const ids = [...new Set(containerIds.filter(Boolean))];
  const map = new Map<string, ContainerKind>();
  if (ids.length === 0) return map;

  const channelRows = await tx.query<QueryResultRow & { channel_id: string }>({
    name: "block_placement_detect_channels_v1",
    text: `SELECT channel_id FROM data.channels
      WHERE space_id = $1 AND channel_id = ANY($2::text[]) AND mode IN ('open', 'closed')`,
    values: [spaceId, ids],
    maxRows: ids.length,
  });
  for (const row of channelRows) map.set(row.channel_id, "channel");

  const remaining = ids.filter((id) => !map.has(id));
  if (remaining.length > 0) {
    const pageRows = await tx.query<QueryResultRow & { page_id: string }>({
      name: "block_placement_detect_pages_v1",
      text: "SELECT page_id FROM data.pages WHERE space_id = $1 AND page_id = ANY($2::text[])",
      values: [spaceId, remaining],
      maxRows: remaining.length,
    });
    for (const row of pageRows) map.set(row.page_id, "page");
  }
  return map;
}

/** Batch-resolve fail-closed container permissions for all 5 subjects across Channels and Pages. */
async function resolveContainersAccess(
  tx: DatabaseTransaction,
  spaceId: string,
  principal: BlockPlacementPrincipal,
  containerIds: readonly string[],
  requireWriteRunProof: boolean,
): Promise<Map<string, ContainerAccess>> {
  const kinds = await detectContainerKinds(tx, spaceId, containerIds);
  const channelIds: string[] = [];
  const pageIds: string[] = [];
  for (const [id, kind] of kinds) (kind === "channel" ? channelIds : pageIds).push(id);
  const result = new Map<string, ContainerAccess>();

  if (principal.kind === "public" || principal.kind === "guest") {
    // Channels are NEVER readable by public anonymous readers or external guests.
    for (const channelId of channelIds) result.set(channelId, makeAccess(channelId, "channel"));
    if (pageIds.length > 0) {
      const tree = await readerTree(tx, spaceId);
      const email = principal.kind === "guest" ? guestEmail(principal.email) : null;
      const guestPages = email
        ? new Set((await tx.query<QueryResultRow & { page_id: string }>({
            name: "block_placement_guest_pages_v1",
            text: "SELECT page_id FROM data.page_guests WHERE space_id = $1 AND email = $2",
            values: [spaceId, email],
            maxRows: 500,
          })).map((row) => row.page_id))
        : new Set<string>();
      for (const pageId of pageIds) {
        const canRead = isPublic(tree, pageId) ||
          (principal.kind === "guest" && sharedThrough(tree, pageId, guestPages) !== null);
        result.set(pageId, makeAccess(pageId, "page", { canRead }));
      }
    }
    return result;
  }

  let actor: PageActor | null = null;
  if (principal.kind === "agent") {
    const run = await queryRequired<QueryResultRow & { owner_user_id: string; channel_id: string }>(
      tx,
      {
        name: "block_placement_agent_run_v1",
        text: "SELECT owner_user_id, channel_id FROM data.runs WHERE run_id = $1 LIMIT 1",
        values: [bounded(principal.runProof?.runId, "runId")],
      },
      () => new BlockPlacementError("agent_run_forbidden", 403, "Agent run is not authorized"),
    );
    await requireAgentChannelAccess(tx, {
      spaceId,
      channelId: run.channel_id,
      agentId: principal.id,
      runProof: principal.runProof,
      capability: requireWriteRunProof ? "message_active_command" : "content_history_read",
    });
    actor = await pageActor(tx, spaceId, {
      kind: "agent", id: principal.id, label: principal.label, runProof: principal.runProof,
    }, requireWriteRunProof);
  } else {
    const member = await queryOne<QueryResultRow & { role: PageActor["role"] }>(tx, {
      name: "block_placement_user_member_v1",
      text: "SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1",
      values: [spaceId, principal.id],
    });
    if (member) {
      actor = {
        userId: principal.id,
        role: member.role,
        isAgent: false,
        author: { kind: "user", id: principal.id, label: (principal.label ?? principal.id).slice(0, 200) },
      };
    }
  }

  const base = {
    isAdmin: actor !== null && !actor.isAgent && (actor.role === "owner" || actor.role === "admin"),
    memberUserId: actor?.userId ?? null,
  };

  if (channelIds.length > 0) {
    const principalKind = principal.kind === "agent" ? "agent" : "user";
    const principalId = principal.kind === "agent" ? principal.runProof.instanceId : principal.id;
    const rows = await tx.query<QueryResultRow>({
      name: "block_placement_channel_access_v2",
      text: `SELECT c.channel_id, c.agent_suggest_only,
          (${channelCapabilityPredicate({
            capability: "message_content_read", channelAlias: "c", principalKindSql: "$3", principalIdSql: "$4",
          })}) AS can_read,
          (${channelCapabilityPredicate({
            capability: "message_active_command", channelAlias: "c", principalKindSql: "$3", principalIdSql: "$4",
          })}) AS can_write
        FROM data.channels c
        WHERE c.space_id = $1 AND c.channel_id = ANY($2::text[])`,
      values: [spaceId, channelIds, principalKind, principalId],
      maxRows: channelIds.length,
    });
    const byId = new Map(rows.map((row) => [String(row.channel_id), row]));
    for (const channelId of channelIds) {
      const row = byId.get(channelId);
      result.set(channelId, makeAccess(channelId, "channel", {
        ...base,
        canRead: row?.can_read === true,
        canWrite: row?.can_write === true,
        agentSuggestOnly: row?.agent_suggest_only === true,
      }));
    }
  }

  if (pageIds.length > 0) {
    const accessible = actor ? await accessibleTree(tx, spaceId, actor, [], pageIds) : [];
    const byId = new Map(accessible.map((row) => [row.page_id, row]));
    for (const pageId of pageIds) {
      const row = byId.get(pageId);
      result.set(pageId, makeAccess(pageId, "page", {
        ...base,
        canRead: row?.canRead === true,
        canWrite: row?.canEdit === true,
        agentSuggestOnly: row?.agent_suggest_only === true,
      }));
    }
  }

  return result;
}

async function loadPageRestrictionContext(tx: DatabaseTransaction, spaceId: string, pageId: string) {
  const tree = await readerTree(tx, spaceId);
  const byId = new Map(tree.map((row) => [row.page_id, row]));
  if (!byId.has(pageId)) return null;
  const openChain: string[] = [];
  let nearestRestrictedId: string | null = null;
  for (let cur = byId.get(pageId), depth = 0; cur && depth <= 64; depth++) {
    openChain.push(cur.page_id);
    if (cur.access_mode === "restricted") {
      nearestRestrictedId = cur.page_id;
      break;
    }
    cur = cur.parent_page_id ? byId.get(cur.parent_page_id) : undefined;
  }
  return { tree, openChain, nearestRestrictedId };
}

async function requireSingleContainerAccess(
  tx: DatabaseTransaction,
  spaceId: string,
  principal: BlockPlacementPrincipal,
  containerId: string,
  mode: "read" | "write",
): Promise<ContainerAccess> {
  const access = (await resolveContainersAccess(tx, spaceId, principal, [containerId], mode === "write")).get(containerId);
  return assertContainerAccess(access, {
    readCode: "container_not_found",
    readMessage: "Container not found",
    ...(mode === "write"
      ? { writeCode: "container_write_forbidden", writeMessage: "Write permission on container is required" }
      : {}),
  });
}

function exposureProfile(
  containerId: string,
  containerKind: ContainerKind,
  level: ContainerExposureLevel,
  opts: Partial<Pick<ContainerExposureProfile, "isRestricted" | "isPublished" | "hasGuests" | "granteeKeys">> = {},
): ContainerExposureProfile {
  return {
    containerId, containerKind, level,
    isRestricted: opts.isRestricted ?? false,
    isPublished: opts.isPublished ?? false,
    hasGuests: opts.hasGuests ?? false,
    granteeKeys: opts.granteeKeys ?? [],
  };
}

const formatGrantKeys = (rows: readonly GrantRow[]) => rows.map((g) => `${g.subject_kind}:${g.subject_id}`);

async function loadContainerExposureProfile(
  tx: DatabaseTransaction,
  spaceId: string,
  containerId: string,
  containerKind: ContainerKind,
): Promise<ContainerExposureProfile> {
  if (containerKind === "channel") {
    const row = await queryOne<QueryResultRow & { mode: string }>(tx, {
      name: "block_placement_channel_exposure_v1",
      text: "SELECT mode FROM data.channels WHERE space_id = $1 AND channel_id = $2 LIMIT 1",
      values: [spaceId, containerId],
    });
    if (!row || (row.mode !== "open" && row.mode !== "closed")) {
      throw new BlockPlacementError("container_not_found", 404, "Container not found");
    }
    if (row.mode === "open") return exposureProfile(containerId, "channel", "open");
    const grants = await tx.query<GrantRow>({
      name: "block_placement_channel_grants_v1",
      text: `SELECT subject_kind, subject_id FROM data.channel_access
        WHERE space_id = $1 AND channel_id = $2
        ORDER BY subject_kind, subject_id LIMIT 1000`,
      values: [spaceId, containerId],
      maxRows: 1000,
    });
    return exposureProfile(containerId, "channel", "restricted", {
      isRestricted: true, granteeKeys: formatGrantKeys(grants),
    });
  }

  const pageCtx = await loadPageRestrictionContext(tx, spaceId, containerId);
  if (!pageCtx) throw new BlockPlacementError("container_not_found", 404, "Container not found");
  const { tree, openChain, nearestRestrictedId } = pageCtx;
  const open = openToEveryMember(tree, containerId);
  const isPublished = isPublic(tree, containerId);
  const guestRows = await tx.query<QueryResultRow & { email: string }>({
    name: "block_placement_page_guests_exposure_v1",
    text: `SELECT DISTINCT email FROM data.page_guests
      WHERE space_id = $1 AND page_id = ANY($2::text[])
      ORDER BY email LIMIT 1000`,
    values: [spaceId, openChain],
    maxRows: 1000,
  });
  const guestKeys = guestRows.map((g) => `guest:${g.email}`);
  const hasGuests = guestKeys.length > 0;
  if (!open && nearestRestrictedId) {
    const grants = await tx.query<GrantRow>({
      name: "block_placement_page_grants_v1",
      text: `SELECT subject_kind, subject_id FROM data.page_access
        WHERE space_id = $1 AND page_id = $2
        ORDER BY subject_kind, subject_id LIMIT 1000`,
      values: [spaceId, nearestRestrictedId],
      maxRows: 1000,
    });
    return exposureProfile(containerId, "page", "restricted", {
      isRestricted: true, hasGuests, granteeKeys: [...formatGrantKeys(grants), ...guestKeys],
    });
  }
  const level: ContainerExposureLevel = isPublished ? "public" : hasGuests ? "guest_shared" : "open";
  return exposureProfile(containerId, "page", level, { isPublished, hasGuests, granteeKeys: guestKeys });
}

function actorRefForEvent(principal: BlockPlacementPrincipal): { actorKind: "user" | "agent" | "system"; actorId: string } {
  if (principal.kind === "agent") return { actorKind: "agent", actorId: principal.id };
  if (principal.kind === "user") return { actorKind: "user", actorId: principal.id };
  throw new BlockPlacementError("forbidden", 403, "Authenticated user or agent required");
}

async function insertPlacementEvent(
  tx: DatabaseTransaction,
  input: {
    spaceId: string;
    containerId: string;
    containerKind: ContainerKind;
    blockId: string;
    eventKind: ContainerBlockEventKind;
    actorKind: "user" | "agent" | "system";
    actorId: string;
    from?: QueryResultRow;
    to?: Pick<ComputedPosition, "position" | "parentBlockId" | "targetKind" | "targetBlockId">;
    occurredAt: string;
  },
): Promise<ContainerBlockEventRecord> {
  const row = await queryOne(tx, {
    name: "block_placement_event_insert_v1",
    text: `INSERT INTO data.container_block_events (
        space_id, event_id, container_id, container_kind, block_id, event_kind,
        actor_kind, actor_id, from_position, from_parent_block_id,
        to_position, to_parent_block_id, target_kind, target_block_id,
        reverted_event_id, moved_children_json, occurred_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::timestamptz)
      RETURNING *`,
    values: [
      input.spaceId, `cbe_${crypto.randomUUID()}`, input.containerId, input.containerKind,
      input.blockId, input.eventKind, input.actorKind, input.actorId,
      input.from?.position ?? null, input.from?.parent_block_id ?? null,
      input.to?.position ?? null, input.to?.parentBlockId ?? null,
      input.to?.targetKind ?? null, input.to?.targetBlockId ?? null,
      null, null, input.occurredAt,
    ],
  });
  return serializeEvent(row!);
}

async function computeContainerPosition(
  tx: DatabaseTransaction,
  input: AnchorInput & { spaceId: string; containerId: string; excludeBlockId?: string },
): Promise<ComputedPosition> {
  if (input.afterBlockId && input.underBlockId) {
    throw new BlockPlacementError("invalid_request", 400, "Specify at most one of afterBlockId or underBlockId");
  }
  const seqRow = await queryOne(tx, {
    name: "block_placement_container_tail_v1",
    text: `SELECT COALESCE(MAX(local_sequence), 0) + 1 AS next_seq,
        MAX(position) FILTER (WHERE removed_at IS NULL AND ($3::text IS NULL OR block_id <> $3)) AS max_pos
      FROM data.container_blocks
      WHERE space_id = $1 AND container_id = $2`,
    values: [input.spaceId, input.containerId, input.excludeBlockId ?? null],
  });
  const localSequence = Number(seqRow?.next_seq ?? 1);
  const mode = input.underBlockId ? "under" : input.afterBlockId ? "after" : null;
  const targetId = input.underBlockId ?? input.afterBlockId ?? null;
  const tailPos = defaultMessagePosition(localSequence);
  if (!mode || !targetId) {
    const maxPos = (seqRow?.max_pos as string | null) ?? null;
    return {
      position: maxPos && maxPos >= tailPos ? `${maxPos}.5` : tailPos,
      parentBlockId: null, localSequence, targetKind: null, targetBlockId: null,
    };
  }

  const targetRow = await queryRequired(
    tx,
    {
      name: "block_placement_anchor_target_v1",
      text: `SELECT block_id, position, parent_block_id
        FROM data.container_blocks
        WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL
        LIMIT 1`,
      values: [input.spaceId, input.containerId, targetId],
    },
    () => new BlockPlacementError("invalid_position_target", 400, "Position target block is not active in container"),
  );
  const targetPos = String(targetRow.position);
  const targetParent = (targetRow.parent_block_id as string | null) ?? null;
  const parentBlockId = mode === "under" ? (targetParent ?? String(targetRow.block_id)) : targetParent;
  const nextNeighbor = await queryOne(tx, {
    name: "block_placement_anchor_next_v1",
    text: `SELECT position FROM data.container_blocks
      WHERE space_id = $1 AND container_id = $2 AND removed_at IS NULL
        AND ($4::text IS NULL OR block_id <> $4)
        AND (position COLLATE "C") > ($3 COLLATE "C")
      ORDER BY position COLLATE "C" ASC, block_id COLLATE "C" ASC
      LIMIT 1`,
    values: [input.spaceId, input.containerId, targetPos, input.excludeBlockId ?? null],
  });
  const position = nextNeighbor
    ? messagePositionBetween(targetPos, String(nextNeighbor.position)).position
    : (tailPos > targetPos ? tailPos : `${targetPos}.5`);
  return { position, parentBlockId, localSequence, targetKind: mode, targetBlockId: targetId };
}

async function placeBlockInContainer(
  tx: DatabaseTransaction,
  input: AnchorInput & {
    spaceId: string;
    containerId: string;
    containerKind: ContainerKind;
    blockId: string;
    homeContainerId: string;
    role?: ContainerBlockRole;
    headingSlug: string | null;
    actorKind: "user" | "agent" | "system";
    actorId: string;
    now: string;
  },
): Promise<{ placementRow: QueryResultRow; event: ContainerBlockEventRecord }> {
  const pos = await computeContainerPosition(tx, {
    spaceId: input.spaceId, containerId: input.containerId, excludeBlockId: input.blockId,
    afterBlockId: input.afterBlockId, underBlockId: input.underBlockId,
  });
  const role = normalizeRole(input.role, input.containerKind);
  const placementRow = (await queryOne(tx, {
    name: "block_placement_upsert_v1",
    text: `INSERT INTO data.container_blocks (${CONTAINER_BLOCK_INSERT_COLUMNS})
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::timestamptz,$11::timestamptz,NULL)
      ON CONFLICT (space_id, container_id, block_id) DO UPDATE
        SET container_kind = EXCLUDED.container_kind,
            home_container_id = EXCLUDED.home_container_id,
            position = EXCLUDED.position,
            parent_block_id = EXCLUDED.parent_block_id,
            role = EXCLUDED.role,
            heading_slug = COALESCE(EXCLUDED.heading_slug, data.container_blocks.heading_slug),
            updated_at = EXCLUDED.updated_at,
            removed_at = NULL
      RETURNING *`,
    values: [
      input.spaceId, input.containerId, input.blockId, input.containerKind, input.homeContainerId,
      pos.position, pos.parentBlockId, role, pos.localSequence, input.headingSlug, input.now,
    ],
  }))!;
  const event = await insertPlacementEvent(tx, {
    spaceId: input.spaceId, containerId: input.containerId, containerKind: input.containerKind,
    blockId: input.blockId, eventKind: "place", actorKind: input.actorKind, actorId: input.actorId,
    to: pos, occurredAt: input.now,
  });
  return { placementRow, event };
}

async function allocateHomeTimelineSequence(
  tx: DatabaseTransaction,
  spaceId: string,
  targetContainerId: string,
  targetContainerKind: ContainerKind,
  now: string,
): Promise<number> {
  if (targetContainerKind === "channel") {
    const seqRow = await queryOne(tx, {
      name: "block_placement_alloc_channel_seq_v1",
      text: `WITH current_max AS (
          SELECT COALESCE(MAX(timeline_sequence), 0) AS max_seq
          FROM data.messages
          WHERE space_id = $1 AND channel_id = $2
        )
        INSERT INTO data.channel_message_sequences
          (space_id, channel_id, allocated_sequence, confirmed_sequence, updated_at)
        SELECT $1, $2, max_seq + 1, max_seq + 1, $3::timestamptz FROM current_max
        ON CONFLICT (space_id, channel_id) DO UPDATE
          SET allocated_sequence = GREATEST(data.channel_message_sequences.allocated_sequence, (SELECT max_seq FROM current_max)) + 1,
              confirmed_sequence = GREATEST(data.channel_message_sequences.allocated_sequence, (SELECT max_seq FROM current_max)) + 1,
              updated_at = $3::timestamptz
        RETURNING allocated_sequence AS seq`,
      values: [spaceId, targetContainerId, now],
    });
    return Number(seqRow!.seq);
  }
  await queryOne(tx, {
    name: "block_placement_lock_page_seq_v1",
    text: "SELECT page_id FROM data.pages WHERE space_id = $1 AND page_id = $2 FOR UPDATE",
    values: [spaceId, targetContainerId],
  });
  const maxRow = await queryOne(tx, {
    name: "block_placement_alloc_page_seq_v1",
    text: "SELECT COALESCE(MAX(timeline_sequence), 0) + 1 AS next_seq FROM data.messages WHERE space_id = $1 AND channel_id = $2",
    values: [spaceId, targetContainerId],
  });
  return Number(maxRow?.next_seq ?? 1);
}

function parseWriteBase(input: PrincipalScopeInput & { blockId: string; now?: string }) {
  return {
    requestId: bounded(input.requestId, "requestId"),
    spaceId: bounded(input.spaceId, "spaceId"),
    blockId: bounded(input.blockId, "blockId"),
    now: input.now ?? new Date().toISOString(),
    ...actorRefForEvent(input.principal),
  };
}

export class PostgresBlockPlacementRepository {
  constructor(private readonly database: AuthorityDatabase) {
    if (database.cacheMode !== "disabled") {
      throw new BlockPlacementError("cached_authority_forbidden", 500);
    }
  }

  private withBlockWrite<T>(
    operation: string,
    input: PrincipalScopeInput & { blockId: string; now?: string },
    callback: (ctx: {
      tx: DatabaseTransaction;
      spaceId: string;
      blockId: string;
      block: QueryResultRow;
      homeContainerId: string;
      homeContainerKind: ContainerKind;
      now: string;
      actorKind: "user" | "agent" | "system";
      actorId: string;
    }) => Promise<T>,
  ): Promise<T> {
    const base = parseWriteBase(input);
    return inActiveSpace(this.database, { requestId: base.requestId, operation, spaceId: base.spaceId }, BlockPlacementError, async (tx) => {
      const block = await queryRequired(
        tx,
        {
          name: "block_placement_load_block_for_update_v1",
          text: `SELECT m.space_id, m.message_id, m.channel_id, m.timeline_sequence,
              m.entity_version, m.content_hash, m.payload_bundle_base64, m.preview_json,
              m.author_kind, m.author_id, m.container_kind, m.block_kind, m.home_container_id,
              m.position, m.parent_message_id, m.created_at, m.updated_at,
              m.edited_at, m.recalled_at, m.deleted_at,
              ${HEAD_REVISION_BODY_SUBQUERY}
            FROM data.messages m
            WHERE m.space_id = $1 AND m.message_id = $2 AND m.deleted_at IS NULL
            FOR UPDATE OF m`,
          values: [base.spaceId, base.blockId],
        },
        () => new BlockPlacementError("block_not_found", 404, "Block not found"),
      );
      return callback({
        tx, ...base, block,
        homeContainerId: String(block.home_container_id ?? block.channel_id),
        homeContainerKind: normalizeContainerKind(block.container_kind),
      });
    });
  }

  private withActivePlacementWrite<T>(
    operation: string,
    input: ContainerBlockScopeInput & { now?: string },
    callback: (ctx: {
      tx: DatabaseTransaction;
      spaceId: string;
      containerId: string;
      blockId: string;
      now: string;
      actorKind: "user" | "agent" | "system";
      actorId: string;
      access: ContainerAccess;
      existing: QueryResultRow;
    }) => Promise<T>,
  ): Promise<T> {
    const containerId = bounded(input.containerId, "containerId");
    const base = parseWriteBase(input);
    return inActiveSpace(this.database, { requestId: base.requestId, operation, spaceId: base.spaceId }, BlockPlacementError, async (tx) => {
      const access = await requireSingleContainerAccess(tx, base.spaceId, input.principal, containerId, "write");
      const existing = await queryRequired(
        tx,
        {
          name: "block_placement_lock_active_v1",
          text: `SELECT * FROM data.container_blocks
            WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL
            FOR UPDATE`,
          values: [base.spaceId, containerId, base.blockId],
        },
        () => new BlockPlacementError("block_placement_not_found", 404, "Block placement not found"),
      );
      return callback({ tx, ...base, containerId, access, existing });
    });
  }

  private withContainerRead<T>(
    operation: string,
    input: ContainerScopeInput,
    callback: (ctx: {
      tx: DatabaseTransaction;
      spaceId: string;
      containerId: string;
      containerAccess: ContainerAccess;
    }) => Promise<T>,
  ): Promise<T> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const containerId = bounded(input.containerId, "containerId");
    return readInActiveSpace(this.database, { requestId, operation, spaceId }, BlockPlacementError, async (tx) => {
      const containerAccess = await requireSingleContainerAccess(tx, spaceId, input.principal, containerId, "read");
      return callback({ tx, spaceId, containerId, containerAccess });
    });
  }

  /**
   * Place an existing block into `targetContainerId` without copying content (§2.2).
   * Enforces the 32 non-home placement cap and never mutates `data.delivery_cursors`.
   */
  async placeBlock(
    input: PrincipalScopeInput & AnchorInput & {
      blockId: string;
      targetContainerId: string;
      role?: ContainerBlockRole;
      headingSlug?: string | null;
      now?: string;
    },
  ): Promise<PlacementMutationResult> {
    const targetContainerId = bounded(input.targetContainerId, "targetContainerId");
    const headingSlug = optTrimmed(input.headingSlug)?.slice(0, 200) ?? null;

    return this.withBlockWrite("block.placement.place", input, async ({
      tx, spaceId, blockId, homeContainerId, now, actorKind, actorId,
    }) => {
      const accessMap = await resolveContainersAccess(tx, spaceId, input.principal, [homeContainerId, targetContainerId], true);
      assertContainerAccess(accessMap.get(homeContainerId), { readCode: "block_not_found", readMessage: "Block not found" });
      const targetAccess = assertContainerAccess(accessMap.get(targetContainerId), {
        readCode: "container_not_found",
        readMessage: "Target container not found",
        writeCode: "container_write_forbidden",
        writeMessage: "Write permission on target container is required",
      });

      if (targetContainerId !== homeContainerId) {
        const capRow = await queryOne(tx, {
          name: "block_placement_cap_check_v1",
          text: `SELECT COUNT(*)::int AS active_count,
              COALESCE(BOOL_OR(container_id = $3), false) AS already_active
            FROM data.container_blocks
            WHERE space_id = $1 AND block_id = $2
              AND removed_at IS NULL AND container_id <> home_container_id`,
          values: [spaceId, blockId, targetContainerId],
        });
        if (!capRow?.already_active && Number(capRow?.active_count ?? 0) >= MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS) {
          throw limitExceededError(`A block can be placed in at most ${MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS} non-home containers`);
        }
      }

      const { placementRow, event } = await placeBlockInContainer(tx, {
        spaceId, containerId: targetContainerId, containerKind: targetAccess.containerKind,
        blockId, homeContainerId, role: input.role, afterBlockId: input.afterBlockId,
        underBlockId: input.underBlockId, headingSlug, actorKind, actorId, now,
      });
      return { placement: serializePlacement(placementRow), event };
    });
  }

  /** Remove a block's placement from `containerId` (soft-marks `removed_at`; §2.2). */
  async unplaceBlock(input: ContainerBlockScopeInput & { now?: string }): Promise<PlacementMutationResult> {
    return this.withActivePlacementWrite(
      "block.placement.unplace",
      input,
      async ({ tx, spaceId, containerId, blockId, now, actorKind, actorId, access, existing }) => {
        if (existing.home_container_id === containerId) {
          throw new BlockPlacementError(
            "cannot_unplace_home_block",
            409,
            "Cannot unplace a block from its home container; delete the block or transfer_home first",
          );
        }
        const updated = (await queryOne(tx, {
          name: "block_placement_mark_removed_v1",
          text: `UPDATE data.container_blocks
            SET removed_at = $4::timestamptz, updated_at = $4::timestamptz
            WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL
            RETURNING *`,
          values: [spaceId, containerId, blockId, now],
        }))!;
        const event = await insertPlacementEvent(tx, {
          spaceId, containerId, containerKind: access.containerKind,
          blockId, eventKind: "remove", actorKind, actorId, from: existing, occurredAt: now,
        });
        return { placement: serializePlacement(updated), event };
      },
    );
  }

  /** Reorder / reposition a placed block within `containerId` (§2.2). */
  async movePlacedBlock(
    input: ContainerBlockScopeInput & AnchorInput & { role?: ContainerBlockRole; now?: string },
  ): Promise<PlacementMutationResult> {
    return this.withActivePlacementWrite(
      "block.placement.move",
      input,
      async ({ tx, spaceId, containerId, blockId, now, actorKind, actorId, access, existing }) => {
        const pos = await computeContainerPosition(tx, {
          spaceId, containerId, excludeBlockId: blockId,
          afterBlockId: input.afterBlockId, underBlockId: input.underBlockId,
        });
        const nextRole = input.role !== undefined
          ? normalizeRole(input.role, access.containerKind)
          : (existing.role as ContainerBlockRole);
        const updated = (await queryOne(tx, {
          name: "block_placement_move_update_v1",
          text: `UPDATE data.container_blocks
            SET position = $4, parent_block_id = $5, role = $6, updated_at = $7::timestamptz
            WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL
            RETURNING *`,
          values: [spaceId, containerId, blockId, pos.position, pos.parentBlockId, nextRole, now],
        }))!;
        const event = await insertPlacementEvent(tx, {
          spaceId, containerId, containerKind: access.containerKind,
          blockId, eventKind: "move", actorKind, actorId, from: existing, to: pos, occurredAt: now,
        });
        return { placement: serializePlacement(updated), event };
      },
    );
  }

  /**
   * Transfer a block's authoritative `home_container_id` from old home A to
   * new home B (§2.2). Widening transfers require old-home admin confirmation.
   */
  async transferHome(
    input: PrincipalScopeInput & AnchorInput & {
      blockId: string;
      targetContainerId: string;
      confirmExposureWidening?: boolean;
      keepInOldHome?: boolean;
      role?: ContainerBlockRole;
      now?: string;
    },
  ): Promise<TransferHomeResult> {
    const targetContainerId = bounded(input.targetContainerId, "targetContainerId");
    const keepInOldHome = input.keepInOldHome !== false;

    return this.withBlockWrite("block.placement.transfer_home", input, async ({
      tx, spaceId, blockId, block, homeContainerId: oldHomeId, homeContainerKind: oldHomeKind,
      now, actorKind, actorId,
    }) => {
      const accessMap = await resolveContainersAccess(tx, spaceId, input.principal, [oldHomeId, targetContainerId], true);
      const oldHomeAccess = assertContainerAccess(accessMap.get(oldHomeId), {
        readCode: "block_not_found",
        readMessage: "Block not found",
        writeCode: "home_write_forbidden",
        writeMessage: "Write permission on current home container is required",
      });
      const newHomeAccess = assertContainerAccess(accessMap.get(targetContainerId), {
        readCode: "container_not_found",
        readMessage: "Target home container not found",
        writeCode: "target_write_forbidden",
        writeMessage: "Write permission on target home container is required",
      });
      const resultBase = { blockId, oldHomeContainerId: oldHomeId, oldHomeContainerKind: oldHomeKind };

      if (targetContainerId === oldHomeId) {
        return {
          ...resultBase, transferred: false, newHomeContainerId: oldHomeId,
          newHomeContainerKind: oldHomeKind, widensExposure: false, placement: null, event: null,
        };
      }

      const [fromExposure, toExposure] = await Promise.all([
        loadContainerExposureProfile(tx, spaceId, oldHomeId, oldHomeKind),
        loadContainerExposureProfile(tx, spaceId, targetContainerId, newHomeAccess.containerKind),
      ]);
      const widening = doesTransferWidenExposure(fromExposure, toExposure);
      if (widening.widens) {
        const detail = {
          widensExposure: true, reason: widening.reason,
          fromLevel: fromExposure.level, toLevel: toExposure.level,
        };
        if (!oldHomeAccess.isAdmin) {
          throw new BlockPlacementError(
            "transfer_home_admin_required",
            403,
            "Transferring this block to a wider-access container requires confirmation by a home container admin",
            detail,
          );
        }
        if (input.confirmExposureWidening !== true) {
          throw new BlockPlacementError(
            "transfer_home_confirmation_required",
            409,
            "Transferring this block widens its access surface; pass confirmExposureWidening: true to confirm",
            detail,
          );
        }
      }

      if (keepInOldHome) {
        const capRow = await queryOne(tx, {
          name: "block_placement_transfer_cap_check_v1",
          text: `SELECT
              COUNT(*) FILTER (WHERE removed_at IS NULL AND container_id <> $4)::int AS active_count,
              COALESCE(BOOL_OR(removed_at IS NULL AND container_id = $4), false) AS target_was_non_home,
              COALESCE(BOOL_OR(removed_at IS NULL AND container_id = $3), false) AS old_has_row
            FROM data.container_blocks
            WHERE space_id = $1 AND block_id = $2`,
          values: [spaceId, blockId, oldHomeId, targetContainerId],
        });
        const projectedNonHome = Number(capRow?.active_count ?? 0) + (capRow?.old_has_row ? 0 : 1);
        if (projectedNonHome > MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS) {
          throw limitExceededError(
            `Transferring home while keeping old placement exceeds the ${MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS}-placement cap`,
          );
        }
        const oldPos = typeof block.position === "string" && block.position.length > 0
          ? block.position
          : defaultMessagePosition(Number(block.timeline_sequence));
        const oldSeq = await computeContainerPosition(tx, { spaceId, containerId: oldHomeId, excludeBlockId: blockId });
        await queryExec(tx, {
          name: "block_placement_preserve_old_home_v1",
          text: `INSERT INTO data.container_blocks (${CONTAINER_BLOCK_INSERT_COLUMNS})
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NULL,$10::timestamptz,$10::timestamptz,NULL)
            ON CONFLICT (space_id, container_id, block_id) DO UPDATE
              SET home_container_id = EXCLUDED.home_container_id,
                  updated_at = EXCLUDED.updated_at,
                  removed_at = NULL`,
          values: [
            spaceId, oldHomeId, blockId, oldHomeKind, targetContainerId, oldPos,
            block.parent_message_id ?? null, oldHomeKind === "page" ? "body" : "stream", oldSeq.localSequence, now,
          ],
        });
      } else {
        await queryExec(tx, {
          name: "block_placement_remove_old_home_v1",
          text: `UPDATE data.container_blocks
            SET removed_at = $4::timestamptz, updated_at = $4::timestamptz
            WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL`,
          values: [spaceId, oldHomeId, blockId, now],
        });
      }

      const { placementRow: newPlacementRow, event } = await placeBlockInContainer(tx, {
        spaceId, containerId: targetContainerId, containerKind: newHomeAccess.containerKind,
        blockId, homeContainerId: targetContainerId, role: input.role,
        afterBlockId: input.afterBlockId, underBlockId: input.underBlockId,
        headingSlug: null, actorKind, actorId, now,
      });

      await queryExec(tx, {
        name: "block_placement_sync_home_v1",
        text: `UPDATE data.container_blocks
          SET home_container_id = $3, updated_at = $4::timestamptz
          WHERE space_id = $1 AND block_id = $2`,
        values: [spaceId, blockId, targetContainerId, now],
      });

      // Maintain invariant: `data.messages.channel_id === home_container_id`.
      const nextSequence = await allocateHomeTimelineSequence(
        tx, spaceId, targetContainerId, newHomeAccess.containerKind, now,
      );
      await queryExec(tx, {
        name: "block_placement_transfer_message_home_v1",
        text: `UPDATE data.messages
          SET channel_id = $3, container_kind = $4, home_container_id = $3,
              timeline_sequence = $5, updated_at = $6::timestamptz
          WHERE space_id = $1 AND message_id = $2`,
        values: [spaceId, blockId, targetContainerId, newHomeAccess.containerKind, nextSequence, now],
      });

      return {
        ...resultBase, transferred: true,
        newHomeContainerId: targetContainerId, newHomeContainerKind: newHomeAccess.containerKind,
        widensExposure: widening.widens, placement: serializePlacement(newPlacementRow), event,
      };
    });
  }

  /** Edit a placed block's content from any viewing container `containerId` (§2.2). */
  async editPlacedBlockContent(
    input: ContainerBlockScopeInput & {
      body: string;
      payloadBundleBase64?: string | null;
      expectedVersion?: number;
      sourceExecutionId?: string | null;
      now?: string;
    },
  ): Promise<EditPlacedBlockResult> {
    const containerId = bounded(input.containerId, "containerId");
    if (typeof input.body !== "string" || utf8ByteLength(input.body) > PAGE_BODY_SAFETY_MAX_BYTES) {
      throw new BlockPlacementError(
        "invalid_request", 400, `Block body is invalid or exceeds ${PAGE_BODY_SAFETY_MAX_MIB} MiB`,
      );
    }

    return this.withBlockWrite("block.placement.edit_content", input, async ({
      tx, spaceId, blockId, block, homeContainerId, homeContainerKind, now, actorKind, actorId,
    }) => {
      const accessMap = await resolveContainersAccess(tx, spaceId, input.principal, [containerId, homeContainerId], true);
      assertContainerAccess(accessMap.get(containerId), { readCode: "container_not_found", readMessage: "Container not found" });
      const homeAccess = assertContainerAccess(accessMap.get(homeContainerId), {
        readCode: "block_not_found", readMessage: "Block not found",
      });

      if (containerId !== homeContainerId) {
        const present = await queryOne(tx, {
          name: "block_placement_check_member_v1",
          text: `SELECT 1 AS present FROM data.container_blocks
            WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL
            LIMIT 1`,
          values: [spaceId, containerId, blockId],
        });
        if (!present) {
          throw new BlockPlacementError("block_placement_not_found", 404, "Block is not placed in this container");
        }
      }

      if (!homeAccess.canWrite) {
        throw new BlockPlacementError(
          "block_home_write_forbidden",
          403,
          "Block content is read-only in this container; write permission on home container is required",
          { homeContainerId, homeContainerKind },
        );
      }

      const blockKind = normalizeBlockKind(block.block_kind, homeContainerKind);
      if (blockKind === "turn" && (block.author_kind !== actorKind || block.author_id !== actorId)) {
        throw new BlockPlacementError(
          "block_turn_author_only", 403, "Only the original author may edit a dialogue turn block",
        );
      }

      const currentVersion = Number(block.entity_version);
      if (input.expectedVersion !== undefined && input.expectedVersion !== currentVersion) {
        throw new BlockPlacementError(
          "block_version_conflict", 409, "Block version changed since you read it", { currentVersion },
        );
      }

      const contentHash = await sha256Hex(input.body);
      const actorRef: BlockActorRef = compact({
        kind: actorKind,
        id: actorId,
        label: (input.principal.kind === "user" || input.principal.kind === "agent") && input.principal.label
          ? input.principal.label.slice(0, 200)
          : undefined,
        ownerUserId: input.principal.kind === "agent" && homeAccess.memberUserId
          ? homeAccess.memberUserId
          : undefined,
      });
      const resultBase = {
        blockId, homeContainerId, homeContainerKind, contentHash, body: input.body, updatedAt: now,
      };

      // §2.2: Agent edits on `agent_suggest_only` home Pages land as `kind = 'suggestion'`.
      if (input.principal.kind === "agent" && homeContainerKind === "page" && homeAccess.agentSuggestOnly) {
        const revRow = await queryOne(tx, {
          name: "block_placement_next_suggestion_rev_v1",
          text: `SELECT GREATEST($3::bigint, COALESCE(MAX(revision), 0)) + 1 AS next_rev
            FROM data.block_revisions
            WHERE space_id = $1 AND block_id = $2`,
          values: [spaceId, blockId, currentVersion],
        });
        const suggestionRevision = Number(revRow?.next_rev ?? currentVersion + 1);
        await queryExec(tx, {
          name: "block_placement_insert_suggestion_v1",
          text: `INSERT INTO data.block_revisions (
              space_id, block_id, revision, kind, body, payload_bundle_base64,
              content_hash, based_on_revision, authors_json, source_container_id,
              source_execution_id, created_at, updated_at
            )
            VALUES ($1,$2,$3,'suggestion',$4,$5,$6,$7,$8::jsonb,$9,$10,$11::timestamptz,$11::timestamptz)`,
          values: [
            spaceId, blockId, suggestionRevision, input.body, input.payloadBundleBase64 ?? null,
            contentHash, currentVersion, JSON.stringify([actorRef]), containerId,
            input.sourceExecutionId ?? null, now,
          ],
        });
        return {
          ...resultBase, kind: "suggestion", entityVersion: currentVersion,
          revision: suggestionRevision, nonHomeTargets: [],
        };
      }

      const nextVersion = currentVersion + 1;
      const previousBody = extractBodyText(block);
      const prevPayload = (block.payload_bundle_base64 as string | null) ?? null;
      const nextPayloadBundle = input.payloadBundleBase64 !== undefined ? input.payloadBundleBase64 : prevPayload;

      await queryExec(tx, {
        name: "block_placement_update_message_content_v1",
        text: `UPDATE data.messages
          SET entity_version = $3, content_hash = $4, body_hash = $4,
              payload_ref = 'inline:' || $4, payload_bundle_base64 = $5,
              preview_json = jsonb_build_object('bodyPreview', left($6::text, 500)),
              edited_at = $7::timestamptz, updated_at = $7::timestamptz
          WHERE space_id = $1 AND message_id = $2`,
        values: [spaceId, blockId, nextVersion, contentHash, nextPayloadBundle, input.body, now],
      });

      const revOutcome = await recordBlockRevisionMutation(tx, {
        spaceId, blockId, sourceContainerId: containerId,
        previousVersion: currentVersion, nextVersion, kind: "edit",
        previousAuthor: { kind: normalizeAuthorKind(block.author_kind), id: String(block.author_id) },
        previousCreatedAt: iso(block.created_at),
        previousSnapshot: { body: previousBody, payloadBundleBase64: prevPayload, contentHash: String(block.content_hash) },
        nextSnapshot: { body: input.body, payloadBundleBase64: nextPayloadBundle, contentHash },
        actor: actorRef, sourceExecutionId: input.sourceExecutionId ?? null, blockKind, occurredAt: now,
      });

      const nonHomeRows = await tx.query<QueryResultRow>({
        name: "block_placement_list_non_home_v1",
        text: `SELECT container_id, container_kind
          FROM data.container_blocks
          WHERE space_id = $1 AND block_id = $2
            AND container_id <> home_container_id AND removed_at IS NULL
          ORDER BY local_sequence ASC
          LIMIT ${MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS}`,
        values: [spaceId, blockId],
        maxRows: MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS,
      });

      return {
        ...resultBase, kind: "edit", entityVersion: nextVersion, revision: revOutcome.revision,
        previousBody,
        nonHomeTargets: nonHomeRows.map((row) => ({
          containerId: String(row.container_id),
          containerKind: normalizeContainerKind(row.container_kind),
        })),
      };
    });
  }

  /** List active placed blocks in `containerId` with §2.2 joint fail-closed filtering. */
  async listContainerBlocks(
    input: ContainerScopeInput & { order?: "position" | "sequence"; limit?: number },
  ): Promise<{ containerId: string; containerKind: ContainerKind; blocks: PlacedBlockView[] }> {
    const limit = clampLimit(input.limit, 200, MAX_LIST_BLOCKS);
    const orderBySequence = input.order === "sequence";

    return this.withContainerRead("block.placement.list", input, async ({ tx, spaceId, containerId, containerAccess }) => {
      const rows = await tx.query<QueryResultRow>({
        name: orderBySequence ? "block_placement_list_seq_v1" : "block_placement_list_pos_v1",
        text: `${JOINED_PLACED_BLOCK_SELECT}
          WHERE cb.space_id = $1 AND cb.container_id = $2
            AND cb.removed_at IS NULL AND m.deleted_at IS NULL
          ORDER BY ${orderBySequence
            ? "cb.local_sequence ASC, cb.block_id COLLATE \"C\" ASC"
            : "cb.position COLLATE \"C\" ASC, cb.block_id COLLATE \"C\" ASC"}
          LIMIT $3`,
        values: [spaceId, containerId, limit],
        maxRows: limit,
      });
      const blocks = await this.resolveAndProjectBlocks(tx, spaceId, rows, containerAccess, input.principal);
      return { containerId, containerKind: containerAccess.containerKind, blocks };
    });
  }

  /** Read a single placed block from `containerId` (joint fail-closed check). */
  async readContainerBlock(input: ContainerBlockScopeInput): Promise<{ block: PlacedBlockView }> {
    const blockId = bounded(input.blockId, "blockId");

    return this.withContainerRead("block.placement.read", input, async ({ tx, spaceId, containerId, containerAccess }) => {
      const rows = await tx.query<QueryResultRow>({
        name: "block_placement_read_one_v1",
        text: `${JOINED_PLACED_BLOCK_SELECT}
          WHERE cb.space_id = $1 AND cb.container_id = $2 AND cb.block_id = $3
            AND cb.removed_at IS NULL AND m.deleted_at IS NULL
          LIMIT 1`,
        values: [spaceId, containerId, blockId],
        maxRows: 1,
      });
      if (rows.length === 0) throw new BlockPlacementError("block_not_found", 404, "Block not found");
      const projected = await this.resolveAndProjectBlocks(tx, spaceId, rows, containerAccess, input.principal);
      return { block: requireRow(projected, () => new BlockPlacementError("block_not_found", 404, "Block not found")) };
    });
  }

  /** Search placed blocks inside `containerId` with joint fail-closed filtering. */
  async searchContainerBlocks(
    input: ContainerScopeInput & { query: string; limit?: number },
  ): Promise<{ blocks: PlacedBlockView[] }> {
    const terms = input.query.trim().toLowerCase().split(/\s+/u).filter(Boolean).slice(0, MAX_SEARCH_TERMS);
    if (terms.length === 0) return { blocks: [] };
    const { blocks } = await this.listContainerBlocks({ ...input, limit: MAX_LIST_BLOCKS });
    const limit = clampLimit(input.limit, 50, 100);
    return {
      blocks: blocks.filter((block) => {
        const hay = block.body.toLowerCase();
        return terms.every((term) => hay.includes(term));
      }).slice(0, limit),
    };
  }

  /** List placement audit events (`data.container_block_events`) for `containerId`. */
  async listContainerBlockEvents(
    input: ContainerScopeInput & { blockId?: string; limit?: number },
  ): Promise<{ events: ContainerBlockEventRecord[] }> {
    const limit = clampLimit(input.limit, 50, MAX_EVENTS_LIMIT);
    const blockId = input.blockId ? bounded(input.blockId, "blockId") : null;

    return this.withContainerRead("block.placement.events", input, async ({ tx, spaceId, containerId }) => {
      const rows = await tx.query<QueryResultRow>({
        name: "block_placement_events_list_v1",
        text: `SELECT * FROM data.container_block_events
          WHERE space_id = $1 AND container_id = $2
            AND ($3::text IS NULL OR block_id = $3)
          ORDER BY occurred_at DESC, event_id DESC
          LIMIT $4`,
        values: [spaceId, containerId, blockId, limit],
        maxRows: limit,
      });
      return { events: rows.map(serializeEvent) };
    });
  }

  /**
   * Resolve read-only Human-only fan-out audiences for active non-home placements
   * of `blockId` (design §4 Risk 2). Never returns Agent instances or writes cursors.
   */
  async resolveNonHomeFanoutTargets(input: {
    requestId: string;
    spaceId: string;
    blockId: string;
  }): Promise<{
    homeContainerId: string;
    homeContainerKind: ContainerKind;
    targets: NonHomeBlockFanoutTarget[];
  } | null> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const blockId = bounded(input.blockId, "blockId");

    return readInActiveSpace(this.database, { requestId, operation: "block.placement.fanout", spaceId }, BlockPlacementError, async (tx) => {
      const placements = await tx.query<QueryResultRow>({
        name: "block_placement_fanout_targets_v1",
        text: `SELECT cb.container_id, cb.container_kind, cb.home_container_id,
            m.container_kind AS home_container_kind
          FROM data.container_blocks cb
          JOIN data.messages m ON m.space_id = cb.space_id AND m.message_id = cb.block_id
          WHERE cb.space_id = $1 AND cb.block_id = $2
            AND cb.container_id <> cb.home_container_id AND cb.removed_at IS NULL
          ORDER BY cb.local_sequence ASC
          LIMIT ${MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS}`,
        values: [spaceId, blockId],
        maxRows: MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS,
      });
      if (placements.length === 0) return null;

      const homeContainerId = String(placements[0]!.home_container_id);
      const homeContainerKind = normalizeContainerKind(placements[0]!.home_container_kind);
      const homeReadableUsers = await loadReadableHumanUserIds(tx, spaceId, homeContainerId, homeContainerKind);

      const targets: NonHomeBlockFanoutTarget[] = [];
      for (const row of placements) {
        const containerId = String(row.container_id);
        const containerKind = normalizeContainerKind(row.container_kind);
        if (containerKind === "page") {
          targets.push({ containerId, containerKind: "page", recipientUserIds: [...homeReadableUsers] });
          continue;
        }
        const channelReadableUsers = await loadReadableHumanUserIds(tx, spaceId, containerId, "channel");
        targets.push({
          containerId,
          containerKind: "channel",
          recipientUserIds: [...channelReadableUsers].filter((id) => homeReadableUsers.has(id)),
        });
      }
      return { homeContainerId, homeContainerKind, targets };
    });
  }

  private async resolveAndProjectBlocks(
    tx: DatabaseTransaction,
    spaceId: string,
    rows: readonly QueryResultRow[],
    containerAccess: ContainerAccess,
    principal: BlockPlacementPrincipal,
  ): Promise<PlacedBlockView[]> {
    const homeIds = [...new Set(rows.map((r) => String(r.home_container_id)))];
    const homeAccessMap = await resolveContainersAccess(tx, spaceId, principal, homeIds, false);
    const out: PlacedBlockView[] = [];
    for (const row of rows) {
      const homeAccess = homeAccessMap.get(String(row.home_container_id));
      if (!homeAccess || !homeAccess.canRead) continue;

      const { spaceId: _s, removedAt: _r, ...placement } = serializePlacement(row);
      const homeKind = normalizeContainerKind(row.block_container_kind ?? homeAccess.containerKind);
      const blockKind = normalizeBlockKind(row.block_kind, homeKind);
      const isAuthor = (principal.kind === "user" || principal.kind === "agent") &&
        row.author_kind === principal.kind &&
        row.author_id === principal.id;

      out.push({
        ...placement,
        headingSlug: placement.headingSlug ?? null,
        homeContainerKind: homeKind,
        isExternalPlacement: placement.homeContainerId !== placement.containerId,
        blockKind,
        entityVersion: Number(row.entity_version),
        contentHash: String(row.content_hash),
        body: extractBodyText(row),
        payloadBundleBase64: (row.payload_bundle_base64 as string | null) ?? null,
        authorKind: normalizeAuthorKind(row.author_kind),
        authorId: String(row.author_id),
        editedAt: nullIso(row.edited_at),
        recalledAt: nullIso(row.recalled_at),
        canEditContent: homeAccess.canWrite && (blockKind !== "turn" || isAuthor),
        canMoveOrUnplace: containerAccess.canWrite,
      });
    }
    return out;
  }
}

async function loadReadableHumanUserIds(
  tx: DatabaseTransaction,
  spaceId: string,
  containerId: string,
  containerKind: ContainerKind,
): Promise<Set<string>> {
  let rows: readonly (QueryResultRow & { user_id: string })[];
  if (containerKind === "channel") {
    rows = await tx.query<QueryResultRow & { user_id: string }>({
      name: "block_placement_channel_human_readers_v1",
      text: `SELECT m.user_id
        FROM data.space_members m
        JOIN data.channels c ON c.space_id = m.space_id AND c.channel_id = $2
        WHERE m.space_id = $1
          AND ${channelCapabilityPredicate({
            capability: "message_content_read", channelAlias: "c",
            principalKindSql: "'user'", principalIdSql: "m.user_id",
          })}
        LIMIT ${MAX_RECIPIENT_USERS}`,
      values: [spaceId, containerId],
      maxRows: MAX_RECIPIENT_USERS,
    });
  } else {
    const pageCtx = await loadPageRestrictionContext(tx, spaceId, containerId);
    if (!pageCtx) return new Set();
    rows = pageCtx.nearestRestrictedId
      ? await tx.query<QueryResultRow & { user_id: string }>({
          name: "block_placement_restricted_page_human_readers_v1",
          text: `SELECT m.user_id FROM data.space_members m
            WHERE m.space_id = $1
              AND (
                m.role IN ('owner', 'admin')
                OR EXISTS (
                  SELECT 1 FROM data.page_access a
                  WHERE a.space_id = m.space_id AND a.page_id = $2
                    AND a.subject_kind = 'user' AND a.subject_id = m.user_id
                )
              )
            LIMIT ${MAX_RECIPIENT_USERS}`,
          values: [spaceId, pageCtx.nearestRestrictedId],
          maxRows: MAX_RECIPIENT_USERS,
        })
      : await tx.query<QueryResultRow & { user_id: string }>({
          name: "block_placement_open_page_human_readers_v1",
          text: `SELECT user_id FROM data.space_members WHERE space_id = $1 LIMIT ${MAX_RECIPIENT_USERS}`,
          values: [spaceId],
          maxRows: MAX_RECIPIENT_USERS,
        });
  }
  return new Set(rows.map((r) => r.user_id));
}
