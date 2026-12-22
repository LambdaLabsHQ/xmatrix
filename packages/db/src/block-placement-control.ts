import crypto from "node:crypto";
import { storedIso as iso } from "./stored-values.js";
import type { QueryResultRow } from "pg";
import {
  defaultMessagePosition, MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS, messagePositionBetween,
  PAGE_BODY_SAFETY_MAX_BYTES, PAGE_BODY_SAFETY_MAX_MIB, reassemblePageMarkdownFromBlocks,
  sha256Hex, utf8ByteLength,
  type ContainerBlockEventKind, type ContainerBlockRole, type ContainerKind, type UnifiedBlockKind,
} from "@xmatrix/protocol";
import {
  clampBlockQueryLimit, classifyPageExposureProfile,
  decideBlockActorRef, decideContainerPosition, decideEditBlockContentPolicy,
  decidePlaceBlockPolicy, decideTransferHomeAccess, decideTransferHomeWideningAndCap,
  evaluateTransferExposureWidening, extractBlockBodyText, filterBlockSearchIndices,
  intersectUserIds, normalizeBlockAuthorKind, normalizeBlockContainerKind,
  normalizeBlockHeadingSlug, normalizeBlockRole, normalizeUnifiedBlockKind,
  parseBlockSearchTerms, projectAuthorizedBlocksJson, projectEventRowJson,
  projectPlacementRowJson, resolvePageRestrictionChain, validateBlockBoundedText,
} from "#mbt/control_models";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { execQuery, queryOne, queryRows } from "./space-members.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";
import { requireAgentChannelAccess, type AgentChannelRunProof } from "./agent-channel-access.js";
import {
  accessibleTree, guestEmail, isPublic, openToEveryMember, pageActor, readerTree,
  sharedThrough, type PageActor,
} from "./page-control.js";
import { inActiveSpace, readInActiveSpace } from "./active-space.js";
import { recordBlockRevisionMutation } from "./block-revision-control.js";
import type { BlockActorRef, ContainerBlockEventRecord, ContainerBlockPlacement } from "./block-store.js";
import { syncChannelDocumentBlockInTx } from "./document-comment-control.js";
import { openDocumentCrdt } from "./document-crdt.js";
import { reanchorSourceSpansInTx } from "./document-source-spans.js";
import { bumpChannelContentRevision } from "./message-move.js";
import { readActivePageBlocks } from "./page-block-storage.js";
import { reanchorPageCommentsInTx } from "./page-comments.js";

const MAX_LIST_BLOCKS = 500;
const MAX_EVENTS_LIMIT = 100;
const MAX_SEARCH_TERMS = 8;
const MAX_RECIPIENT_USERS = 2_000;

export class BlockPlacementError extends MessageAuthorityError {
  readonly detail?: Record<string, unknown>;
  constructor(code: string, status: number, message = code, detail?: Record<string, unknown>) {
    super(code, status, message);
    this.detail = detail;
  }
}

export type BlockPlacementPrincipal =
  | { kind: "public" }
  | { kind: "guest"; userId?: string; email: string }
  | { kind: "user"; id: string; label?: string }
  | { kind: "agent"; id: string; label?: string; runProof: AgentChannelRunProof };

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
  blockId: string; containerId: string; containerKind: ContainerKind;
  homeContainerId: string; homeContainerKind: ContainerKind; isExternalPlacement: boolean;
  blockKind: UnifiedBlockKind; entityVersion: number; contentHash: string; body: string;
  payloadBundleBase64: string | null; authorKind: "user" | "agent" | "app" | "system";
  authorId: string; position: string; parentBlockId: string | null; role: ContainerBlockRole;
  localSequence: number; headingSlug: string | null; placedAt: string; updatedAt: string;
  editedAt: string | null; recalledAt: string | null; canEditContent: boolean; canMoveOrUnplace: boolean;
}

export interface NonHomeBlockFanoutTarget {
  containerId: string; containerKind: ContainerKind; recipientUserIds: string[];
}

export interface TransferHomeResult {
  blockId: string; transferred: boolean;
  oldHomeContainerId: string; oldHomeContainerKind: ContainerKind;
  newHomeContainerId: string; newHomeContainerKind: ContainerKind;
  widensExposure: boolean; placement: ContainerBlockPlacement | null; event: ContainerBlockEventRecord | null;
}

export interface EditPlacedBlockResult {
  kind: "edit" | "suggestion"; blockId: string;
  homeContainerId: string; homeContainerKind: ContainerKind;
  entityVersion: number; revision: number; contentHash: string; body: string;
  previousBody?: string; updatedAt: string;
  nonHomeTargets: readonly { containerId: string; containerKind: ContainerKind }[];
}

interface ContainerAccess {
  containerId: string; containerKind: ContainerKind;
  canRead: boolean; canWrite: boolean; isAdmin: boolean;
  agentSuggestOnly: boolean; memberUserId: string | null;
}

interface BlockEntityRow extends QueryResultRow {
  space_id: string; message_id: string; channel_id: string; timeline_sequence: string | number;
  entity_version: string | number; content_hash: string; payload_bundle_base64: string | null;
  preview_json: Record<string, unknown> | null; author_kind: string; author_id: string;
  container_kind: string | null; block_kind: string | null; home_container_id: string | null;
  position: string | null; parent_message_id: string | null;
  created_at: Date | string; updated_at: Date | string;
  edited_at: Date | string | null; recalled_at: Date | string | null; deleted_at: Date | string | null;
  head_revision_body: string | null;
}

interface PlacementRow extends QueryResultRow {
  space_id: string; container_id: string; container_kind: string; block_id: string;
  home_container_id: string; position: string; parent_block_id: string | null; role: string;
  local_sequence: string | number; heading_slug: string | null;
  placed_at: Date | string; updated_at: Date | string; removed_at: Date | string | null;
}

interface JoinedPlacedBlockRow extends PlacementRow {
  block_container_kind: string | null; block_kind: string | null; entity_version: string | number;
  content_hash: string; payload_bundle_base64: string | null; preview_json: Record<string, unknown> | null;
  author_kind: string; author_id: string; edited_at: Date | string | null;
  recalled_at: Date | string | null; head_revision_body: string | null;
}

interface EventRow extends QueryResultRow {
  space_id: string; event_id: string; container_id: string; container_kind: string;
  block_id: string; event_kind: string; actor_kind: string; actor_id: string;
  from_position: string | null; from_parent_block_id: string | null;
  to_position: string | null; to_parent_block_id: string | null;
  target_kind: string | null; target_block_id: string | null; reverted_event_id: string | null;
  moved_children_json: unknown; occurred_at: Date | string;
}

function throwGate(res: {
  ok: boolean; error_code?: string; error_status: number; error_message?: string; detail_json?: string;
}): void {
  if (res.ok) return;
  const detail = res.detail_json ? (JSON.parse(res.detail_json) as Record<string, unknown>) : undefined;
  throw new BlockPlacementError(res.error_code ?? "invalid_request", res.error_status, res.error_message, detail);
}

function bounded(value: unknown, field: string, max = 300): string {
  const res = typeof value === "string" ? validateBlockBoundedText(value, max) : undefined;
  if (res === undefined) throw new BlockPlacementError("invalid_request", 400, `${field} is invalid`);
  return res;
}

function normalizeRole(role: unknown, containerKind: ContainerKind): ContainerBlockRole {
  const hasRole = role !== undefined && role !== null;
  const res = normalizeBlockRole(hasRole, typeof role === "string" ? role : undefined, containerKind);
  if (!res) throw new BlockPlacementError("invalid_request", 400, "role is invalid");
  return res as ContainerBlockRole;
}

const normalizeContainerKind = (value: string | null | undefined): ContainerKind =>
  normalizeBlockContainerKind(value ?? undefined) as ContainerKind;

const normalizeBlockKind = (value: string | null | undefined, containerKind: ContainerKind): UnifiedBlockKind =>
  normalizeUnifiedBlockKind(value ?? undefined, containerKind) as UnifiedBlockKind;

const normalizeAuthorKind = (value: string | null | undefined): "user" | "agent" | "app" | "system" =>
  normalizeBlockAuthorKind(value ?? undefined) as "user" | "agent" | "app" | "system";

function extractBodyText(row: { head_revision_body: string | null; preview_json: Record<string, unknown> | null }): string {
  const p = row.preview_json && typeof row.preview_json === "object" ? row.preview_json : null;
  return extractBlockBodyText(
    typeof row.head_revision_body === "string" ? row.head_revision_body : undefined,
    typeof p?.body === "string" ? p.body : undefined,
    typeof p?.bodyPreview === "string" ? p.bodyPreview : undefined,
  );
}

const serializePlacement = (row: PlacementRow): ContainerBlockPlacement =>
  JSON.parse(projectPlacementRowJson(
    JSON.stringify({ ...row, local_sequence: Number(row.local_sequence) }),
    iso(row.placed_at), iso(row.updated_at), row.removed_at ? iso(row.removed_at) : undefined,
  )) as ContainerBlockPlacement;

const serializeEvent = (row: EventRow): ContainerBlockEventRecord =>
  JSON.parse(projectEventRowJson(JSON.stringify(row), iso(row.occurred_at))) as ContainerBlockEventRecord;

export function doesTransferWidenExposure(
  from: ContainerExposureProfile,
  to: ContainerExposureProfile,
): ExposureWideningDecision {
  const res = evaluateTransferExposureWidening(
    from.level, from.containerKind, to.level, to.containerKind,
    to.isPublished, to.hasGuests, [...from.granteeKeys], [...to.granteeKeys],
  );
  return { widens: res.widens, reason: res.reason ?? null };
}

async function detectContainerKinds(
  tx: DatabaseTransaction, spaceId: string, containerIds: readonly string[],
): Promise<Map<string, ContainerKind>> {
  const ids = [...new Set(containerIds.filter(Boolean))];
  const map = new Map<string, ContainerKind>();
  if (ids.length === 0) return map;
  const channelRows = await queryRows<QueryResultRow & { channel_id: string }>(tx, "block_placement_detect_channels_v1", `SELECT channel_id FROM data.channels
      WHERE space_id = $1 AND channel_id = ANY($2::text[]) AND mode IN ('open', 'closed')`, [spaceId, ids], ids.length);
  for (const row of channelRows) map.set(row.channel_id, "channel");
  const remaining = ids.filter((id) => !map.has(id));
  if (remaining.length > 0) {
    const pageRows = await queryRows<QueryResultRow & { page_id: string }>(tx, "block_placement_detect_pages_v1", `SELECT page_id FROM data.pages WHERE space_id = $1 AND page_id = ANY($2::text[])`, [spaceId, remaining], remaining.length);
    for (const row of pageRows) map.set(row.page_id, "page");
  }
  return map;
}

async function resolveContainersAccess(
  tx: DatabaseTransaction, spaceId: string, principal: BlockPlacementPrincipal,
  containerIds: readonly string[], requireWriteRunProof: boolean,
): Promise<Map<string, ContainerAccess>> {
  const kinds = await detectContainerKinds(tx, spaceId, containerIds);
  const channelIds: string[] = [];
  const pageIds: string[] = [];
  for (const [id, kind] of kinds) (kind === "channel" ? channelIds : pageIds).push(id);
  const result = new Map<string, ContainerAccess>();

  if (principal.kind === "public" || principal.kind === "guest") {
    for (const containerId of channelIds) {
      result.set(containerId, {
        containerId, containerKind: "channel", canRead: false, canWrite: false,
        isAdmin: false, agentSuggestOnly: false, memberUserId: null,
      });
    }
    if (pageIds.length > 0) {
      const tree = await readerTree(tx, spaceId);
      const email = principal.kind === "guest" ? guestEmail(principal.email) : null;
      const guestPages = email
        ? new Set((await queryRows<QueryResultRow & { page_id: string }>(tx, "block_placement_guest_pages_v1", "SELECT page_id FROM data.page_guests WHERE space_id = $1 AND email = $2", [spaceId, email], 500)).map((row) => row.page_id))
        : new Set<string>();
      for (const pageId of pageIds) {
        result.set(pageId, {
          containerId: pageId, containerKind: "page",
          canRead: isPublic(tree, pageId) || (principal.kind === "guest" && sharedThrough(tree, pageId, guestPages) !== null),
          canWrite: false, isAdmin: false, agentSuggestOnly: false, memberUserId: null,
        });
      }
    }
    return result;
  }

  let actor: PageActor | null = null;
  if (principal.kind === "agent") {
    const run = await queryOne<QueryResultRow & { owner_user_id: string; channel_id: string }>(tx, "block_placement_agent_run_v1", "SELECT owner_user_id, channel_id FROM data.runs WHERE run_id = $1 LIMIT 1", [bounded(principal.runProof?.runId, "runId")]);
    if (!run) throw new BlockPlacementError("agent_run_forbidden", 403, "Agent run is not authorized");
    await requireAgentChannelAccess(tx, {
      spaceId, channelId: run.channel_id, agentId: principal.id, runProof: principal.runProof,
      capability: requireWriteRunProof ? "message_active_command" : "content_history_read",
    });
    actor = await pageActor(tx, spaceId, {
      kind: "agent", id: principal.id, label: principal.label, runProof: principal.runProof,
    }, requireWriteRunProof);
  } else {
    const member = await queryOne<QueryResultRow & { role: PageActor["role"] }>(tx, "block_placement_user_member_v1", "SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1", [spaceId, principal.id]);
    if (member) {
      actor = {
        userId: principal.id, role: member.role, isAgent: false,
        author: { kind: "user", id: principal.id, label: (principal.label ?? principal.id).slice(0, 200) },
      };
    }
  }

  const isHumanAdmin = actor !== null && !actor.isAgent && (actor.role === "owner" || actor.role === "admin");

  if (channelIds.length > 0) {
    const rows = await queryRows<QueryResultRow & { channel_id: string; can_read: boolean; can_write: boolean; agent_suggest_only: boolean }>(tx, "block_placement_channel_access_v2", `SELECT c.channel_id, c.agent_suggest_only,
          (${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c", principalKindSql: "$3", principalIdSql: "$4" })}) AS can_read,
          (${channelCapabilityPredicate({ capability: "message_active_command", channelAlias: "c", principalKindSql: "$3", principalIdSql: "$4" })}) AS can_write
        FROM data.channels c WHERE c.space_id = $1 AND c.channel_id = ANY($2::text[])`, [spaceId, channelIds, principal.kind === "agent" ? "agent" : "user", principal.kind === "agent" ? principal.runProof.instanceId : principal.id], channelIds.length);
    const byId = new Map(rows.map((row) => [row.channel_id, row]));
    for (const channelId of channelIds) {
      const row = byId.get(channelId);
      result.set(channelId, {
        containerId: channelId, containerKind: "channel",
        canRead: row?.can_read === true, canWrite: row?.can_write === true,
        isAdmin: isHumanAdmin, agentSuggestOnly: row?.agent_suggest_only === true, memberUserId: actor?.userId ?? null,
      });
    }
  }

  if (pageIds.length > 0) {
    const accessible = actor ? await accessibleTree(tx, spaceId, actor, [], pageIds) : [];
    const byId = new Map(accessible.map((row) => [row.page_id, row]));
    for (const pageId of pageIds) {
      const row = byId.get(pageId);
      result.set(pageId, {
        containerId: pageId, containerKind: "page",
        canRead: row?.canRead === true, canWrite: row?.canEdit === true,
        isAdmin: isHumanAdmin, agentSuggestOnly: row?.agent_suggest_only === true, memberUserId: actor?.userId ?? null,
      });
    }
  }
  return result;
}

async function loadPageRestrictionContext(tx: DatabaseTransaction, spaceId: string, pageId: string) {
  const tree = await readerTree(tx, spaceId);
  const res = resolvePageRestrictionChain(
    tree.map((r) => r.page_id),
    tree.map((r) => r.parent_page_id ?? ""),
    tree.map((r) => r.access_mode),
    pageId,
  );
  if (!res.found) return null;
  return { tree, openChain: res.open_chain, nearestRestrictedId: res.nearest_restricted_id ?? null };
}

async function requireSingleContainerAccess(
  tx: DatabaseTransaction, spaceId: string, principal: BlockPlacementPrincipal,
  containerId: string, mode: "read" | "write",
): Promise<ContainerAccess> {
  const access = (await resolveContainersAccess(tx, spaceId, principal, [containerId], mode === "write")).get(containerId);
  if (!access || !access.canRead) throw new BlockPlacementError("container_not_found", 404, "Container not found");
  if (mode === "write" && !access.canWrite) {
    throw new BlockPlacementError("container_write_forbidden", 403, "Write permission on container is required");
  }
  return access;
}

async function loadContainerExposureProfile(
  tx: DatabaseTransaction, spaceId: string, containerId: string, containerKind: ContainerKind,
): Promise<ContainerExposureProfile> {
  if (containerKind === "channel") {
    const row = await queryOne<QueryResultRow & { mode: string }>(tx, "block_placement_channel_exposure_v1", "SELECT mode FROM data.channels WHERE space_id = $1 AND channel_id = $2 LIMIT 1", [spaceId, containerId]);
    if (!row || (row.mode !== "open" && row.mode !== "closed")) {
      throw new BlockPlacementError("container_not_found", 404, "Container not found");
    }
    if (row.mode === "open") {
      return { containerId, containerKind: "channel", level: "open", isRestricted: false, isPublished: false, hasGuests: false, granteeKeys: [] };
    }
    const grants = await queryRows<QueryResultRow & { subject_kind: string; subject_id: string }>(tx, "block_placement_channel_grants_v1", `SELECT subject_kind, subject_id FROM data.channel_access
        WHERE space_id = $1 AND channel_id = $2 ORDER BY subject_kind, subject_id LIMIT 1000`, [spaceId, containerId], 1000);
    return {
      containerId, containerKind: "channel", level: "restricted", isRestricted: true, isPublished: false,
      hasGuests: false, granteeKeys: grants.map((g) => `${g.subject_kind}:${g.subject_id}`),
    };
  }

  const pageCtx = await loadPageRestrictionContext(tx, spaceId, containerId);
  if (!pageCtx) throw new BlockPlacementError("container_not_found", 404, "Container not found");
  const { tree, openChain, nearestRestrictedId } = pageCtx;
  const open = openToEveryMember(tree, containerId);
  const published = isPublic(tree, containerId);
  const guestRows = await queryRows<QueryResultRow & { email: string }>(tx, "block_placement_page_guests_exposure_v1", `SELECT DISTINCT email FROM data.page_guests WHERE space_id = $1 AND page_id = ANY($2::text[]) ORDER BY email LIMIT 1000`, [spaceId, openChain], 1000);
  const grantKeys = !open && nearestRestrictedId
    ? (await queryRows<QueryResultRow & { subject_kind: string; subject_id: string }>(tx, "block_placement_page_grants_v1", `SELECT subject_kind, subject_id FROM data.page_access
          WHERE space_id = $1 AND page_id = $2 ORDER BY subject_kind, subject_id LIMIT 1000`, [spaceId, nearestRestrictedId], 1000)).map((g) => `${g.subject_kind}:${g.subject_id}`)
    : [];
  const profile = classifyPageExposureProfile(open, published, nearestRestrictedId !== null, grantKeys, guestRows.map((g) => g.email));
  return {
    containerId, containerKind: "page", level: profile.level as ContainerExposureLevel,
    isRestricted: profile.is_restricted, isPublished: profile.is_published,
    hasGuests: profile.has_guests, granteeKeys: profile.grantee_keys,
  };
}

function actorRefForEvent(principal: BlockPlacementPrincipal): { actorKind: "user" | "agent" | "system"; actorId: string; label?: string } {
  const id = principal.kind === "user" || principal.kind === "agent" ? principal.id : undefined;
  const label = principal.kind === "user" || principal.kind === "agent" ? principal.label : undefined;
  const dec = decideBlockActorRef(principal.kind, id, label);
  throwGate(dec);
  return { actorKind: dec.actor_kind as "user" | "agent" | "system", actorId: dec.actor_id, ...(dec.label ? { label: dec.label } : {}) };
}

async function insertPlacementEvent(
  tx: DatabaseTransaction,
  input: {
    spaceId: string; containerId: string; containerKind: ContainerKind; blockId: string;
    eventKind: ContainerBlockEventKind; actorKind: "user" | "agent" | "system"; actorId: string;
    fromPosition?: string | null; fromParentBlockId?: string | null;
    toPosition?: string | null; toParentBlockId?: string | null;
    targetKind?: "after" | "under" | "revert" | null; targetBlockId?: string | null;
    revertedEventId?: string | null; movedChildren?: unknown[] | null; occurredAt: string;
  },
): Promise<ContainerBlockEventRecord> {
  const rows = await queryRows<EventRow>(tx, "block_placement_event_insert_v1", `INSERT INTO data.container_block_events (
        space_id, event_id, container_id, container_kind, block_id, event_kind,
        actor_kind, actor_id, from_position, from_parent_block_id,
        to_position, to_parent_block_id, target_kind, target_block_id,
        reverted_event_id, moved_children_json, occurred_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::timestamptz)
      RETURNING *`, [
      input.spaceId, `cbe_${crypto.randomUUID()}`, input.containerId, input.containerKind, input.blockId,
      input.eventKind, input.actorKind, input.actorId, input.fromPosition ?? null, input.fromParentBlockId ?? null,
      input.toPosition ?? null, input.toParentBlockId ?? null, input.targetKind ?? null, input.targetBlockId ?? null,
      input.revertedEventId ?? null, input.movedChildren ? JSON.stringify(input.movedChildren) : null, input.occurredAt,
    ], 1);
  return serializeEvent(rows[0]!);
}

async function computeContainerPosition(
  tx: DatabaseTransaction,
  input: { spaceId: string; containerId: string; excludeBlockId?: string; afterBlockId?: string; underBlockId?: string },
): Promise<{ position: string; parentBlockId: string | null; localSequence: number; targetKind: "after" | "under" | null; targetBlockId: string | null }> {
  if (input.afterBlockId && input.underBlockId) {
    throwGate(decideContainerPosition(input.afterBlockId, input.underBlockId, 1, undefined, "", false, undefined, undefined, undefined, undefined));
  }
  const seqRow = await queryOne<QueryResultRow & { next_seq: string | number; max_pos: string | null }>(tx, "block_placement_container_tail_v1", `SELECT COALESCE(MAX(local_sequence), 0) + 1 AS next_seq,
        MAX(position) FILTER (WHERE removed_at IS NULL AND ($3::text IS NULL OR block_id <> $3)) AS max_pos
      FROM data.container_blocks WHERE space_id = $1 AND container_id = $2`, [input.spaceId, input.containerId, input.excludeBlockId ?? null]);
  const localSequence = Number(seqRow?.next_seq ?? 1);
  const tailPos = defaultMessagePosition(localSequence);
  const targetId = input.underBlockId ?? input.afterBlockId;

  let targetRow: (QueryResultRow & { block_id: string; position: string; parent_block_id: string | null }) | undefined;
  let betweenPos: string | undefined;
  if (targetId) {
    targetRow = await queryOne<QueryResultRow & { block_id: string; position: string; parent_block_id: string | null }>(tx, "block_placement_anchor_target_v1", `SELECT block_id, position, parent_block_id FROM data.container_blocks
        WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL LIMIT 1`, [input.spaceId, input.containerId, targetId]);
    if (targetRow) {
      const nextNeighbor = await queryOne<QueryResultRow & { position: string }>(tx, "block_placement_anchor_next_v1", `SELECT position FROM data.container_blocks
          WHERE space_id = $1 AND container_id = $2 AND removed_at IS NULL
            AND ($4::text IS NULL OR block_id <> $4) AND (position COLLATE "C") > ($3 COLLATE "C")
          ORDER BY position COLLATE "C" ASC, block_id COLLATE "C" ASC LIMIT 1`, [input.spaceId, input.containerId, targetRow.position, input.excludeBlockId ?? null]);
      if (nextNeighbor) betweenPos = messagePositionBetween(targetRow.position, nextNeighbor.position).position;
    }
  }
  const dec = decideContainerPosition(
    input.afterBlockId, input.underBlockId, localSequence, seqRow?.max_pos ?? undefined, tailPos,
    Boolean(targetRow), targetRow?.position, targetRow?.parent_block_id ?? undefined, targetRow?.block_id, betweenPos,
  );
  throwGate(dec);
  return {
    position: dec.position, parentBlockId: dec.parent_block_id ?? null, localSequence: dec.local_sequence,
    targetKind: (dec.target_kind as "after" | "under" | undefined) ?? null, targetBlockId: dec.target_block_id ?? null,
  };
}

const JOINED_PLACED_BLOCK_SELECT = `SELECT cb.*,
  m.container_kind AS block_container_kind, m.block_kind, m.entity_version, m.content_hash,
  m.payload_bundle_base64, m.preview_json, m.author_kind, m.author_id, m.edited_at, m.recalled_at,
  (SELECT br.body FROM data.block_revisions br
   WHERE br.space_id = m.space_id AND br.block_id = m.message_id AND br.revision = m.entity_version
   LIMIT 1) AS head_revision_body
FROM data.container_blocks cb
JOIN data.messages m ON m.space_id = cb.space_id AND m.message_id = cb.block_id`;

async function upsertContainerBlockPlacement(
  tx: DatabaseTransaction,
  input: {
    spaceId: string; containerId: string; blockId: string; containerKind: ContainerKind;
    homeContainerId: string; position: string; parentBlockId: string | null;
    role: ContainerBlockRole; localSequence: number; headingSlug: string | null; now: string;
  },
): Promise<PlacementRow> {
  const rows = await queryRows<PlacementRow>(tx, "block_placement_upsert_v1", `INSERT INTO data.container_blocks (
        space_id, container_id, block_id, container_kind, home_container_id,
        position, parent_block_id, role, local_sequence, heading_slug,
        placed_at, updated_at, removed_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::timestamptz,$11::timestamptz,NULL)
      ON CONFLICT (space_id, container_id, block_id) DO UPDATE
        SET container_kind = EXCLUDED.container_kind, home_container_id = EXCLUDED.home_container_id,
            position = EXCLUDED.position, parent_block_id = EXCLUDED.parent_block_id, role = EXCLUDED.role,
            heading_slug = COALESCE(EXCLUDED.heading_slug, data.container_blocks.heading_slug),
            updated_at = EXCLUDED.updated_at, removed_at = NULL
      RETURNING *`, [
      input.spaceId, input.containerId, input.blockId, input.containerKind, input.homeContainerId,
      input.position, input.parentBlockId, input.role, input.localSequence, input.headingSlug, input.now,
    ], 1);
  return rows[0]!;
}

async function lockActiveContainerPlacement(
  tx: DatabaseTransaction, spaceId: string, containerId: string, blockId: string,
): Promise<PlacementRow> {
  const existing = await queryOne<PlacementRow>(tx, "block_placement_lock_active_v1", `SELECT * FROM data.container_blocks
      WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL FOR UPDATE`, [spaceId, containerId, blockId]);
  if (!existing) throw new BlockPlacementError("block_placement_not_found", 404, "Block placement not found");
  return existing;
}

async function allocateHomeTimelineSequence(
  tx: DatabaseTransaction, spaceId: string, targetContainerId: string,
  targetContainerKind: ContainerKind, now: string,
): Promise<number> {
  if (targetContainerKind === "channel") {
    const seqRows = await queryRows<QueryResultRow & { seq: string | number }>(tx, "block_placement_alloc_channel_seq_v1", `WITH current_max AS (
          SELECT COALESCE(MAX(timeline_sequence), 0) AS max_seq FROM data.messages
          WHERE space_id = $1 AND channel_id = $2
        )
        INSERT INTO data.channel_message_sequences
          (space_id, channel_id, allocated_sequence, confirmed_sequence, updated_at)
        SELECT $1, $2, max_seq + 1, max_seq + 1, $3::timestamptz FROM current_max
        ON CONFLICT (space_id, channel_id) DO UPDATE
          SET allocated_sequence = GREATEST(data.channel_message_sequences.allocated_sequence, (SELECT max_seq FROM current_max)) + 1,
              confirmed_sequence = GREATEST(data.channel_message_sequences.allocated_sequence, (SELECT max_seq FROM current_max)) + 1,
              updated_at = $3::timestamptz
        RETURNING allocated_sequence AS seq`, [spaceId, targetContainerId, now], 1);
    return Number(seqRows[0]!.seq);
  }
  await queryRows(tx, "block_placement_lock_page_seq_v1", "SELECT page_id FROM data.pages WHERE space_id = $1 AND page_id = $2 FOR UPDATE", [spaceId, targetContainerId], 1);
  const maxRow = await queryOne<QueryResultRow & { next_seq: string | number }>(tx, "block_placement_alloc_page_seq_v1", `SELECT COALESCE(MAX(timeline_sequence), 0) + 1 AS next_seq FROM data.messages WHERE space_id = $1 AND channel_id = $2`, [spaceId, targetContainerId]);
  return Number(maxRow?.next_seq ?? 1);
}

export class PostgresBlockPlacementRepository {
  constructor(private readonly database: AuthorityDatabase) {
    if (database.cacheMode !== "disabled") throw new BlockPlacementError("cached_authority_forbidden", 500);
  }

  private inSpace<T>(requestId: string, operation: string, spaceId: string, callback: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    return inActiveSpace(this.database, { requestId, operation, spaceId }, BlockPlacementError, callback);
  }

  private readInSpace<T>(requestId: string, operation: string, spaceId: string, callback: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    return readInActiveSpace(this.database, { requestId, operation, spaceId }, BlockPlacementError, callback);
  }

  private async loadBlockForUpdate(tx: DatabaseTransaction, spaceId: string, blockId: string): Promise<BlockEntityRow> {
    const row = await queryOne<BlockEntityRow>(tx, "block_placement_load_block_for_update_v1", `SELECT m.space_id, m.message_id, m.channel_id, m.timeline_sequence,
          m.entity_version, m.content_hash, m.payload_bundle_base64, m.preview_json,
          m.author_kind, m.author_id, m.container_kind, m.block_kind, m.home_container_id,
          m.position, m.parent_message_id, m.created_at, m.updated_at,
          m.edited_at, m.recalled_at, m.deleted_at,
          (SELECT br.body FROM data.block_revisions br
           WHERE br.space_id = m.space_id AND br.block_id = m.message_id AND br.revision = m.entity_version
           LIMIT 1) AS head_revision_body
        FROM data.messages m
        WHERE m.space_id = $1 AND m.message_id = $2 AND m.deleted_at IS NULL FOR UPDATE OF m`, [spaceId, blockId]);
    if (!row) throw new BlockPlacementError("block_not_found", 404, "Block not found");
    return row;
  }

  async placeBlock(input: {
    requestId: string; spaceId: string; principal: BlockPlacementPrincipal; blockId: string;
    targetContainerId: string; role?: ContainerBlockRole; afterBlockId?: string;
    underBlockId?: string; headingSlug?: string | null; now?: string;
  }): Promise<{ placement: ContainerBlockPlacement; event: ContainerBlockEventRecord }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const blockId = bounded(input.blockId, "blockId");
    const targetContainerId = bounded(input.targetContainerId, "targetContainerId");
    const now = input.now ?? new Date().toISOString();
    const { actorKind, actorId } = actorRefForEvent(input.principal);

    return this.inSpace(requestId, "block.placement.place", spaceId, async (tx) => {
      const block = await this.loadBlockForUpdate(tx, spaceId, blockId);
      const homeContainerId = block.home_container_id ?? block.channel_id;
      const accessMap = await resolveContainersAccess(tx, spaceId, input.principal, [homeContainerId, targetContainerId], true);
      const homeAccess = accessMap.get(homeContainerId);
      const targetAccess = accessMap.get(targetContainerId);
      const isSameAsHome = targetContainerId === homeContainerId;
      let alreadyActive = false;
      let activeCount = 0;
      if (homeAccess?.canRead && targetAccess?.canRead && targetAccess.canWrite && !isSameAsHome) {
        const capRow = await queryOne<QueryResultRow & { active_count: number; already_active: boolean }>(tx, "block_placement_cap_check_v1", `SELECT COUNT(*)::int AS active_count, COALESCE(BOOL_OR(container_id = $3), false) AS already_active
            FROM data.container_blocks
            WHERE space_id = $1 AND block_id = $2 AND removed_at IS NULL AND container_id <> home_container_id`, [spaceId, blockId, targetContainerId]);
        alreadyActive = Boolean(capRow?.already_active);
        activeCount = Number(capRow?.active_count ?? 0);
      }
      throwGate(decidePlaceBlockPolicy(
        Boolean(homeAccess?.canRead), Boolean(targetAccess?.canRead), Boolean(targetAccess?.canWrite),
        isSameAsHome, alreadyActive, activeCount, MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS,
      ));
      const role = normalizeRole(input.role, targetAccess!.containerKind);
      const headingSlug = normalizeBlockHeadingSlug(typeof input.headingSlug === "string" ? input.headingSlug : undefined) ?? null;
      const pos = await computeContainerPosition(tx, {
        spaceId, containerId: targetContainerId, excludeBlockId: blockId,
        afterBlockId: input.afterBlockId, underBlockId: input.underBlockId,
      });
      const placementRow = await upsertContainerBlockPlacement(tx, {
        spaceId, containerId: targetContainerId, blockId, containerKind: targetAccess!.containerKind,
        homeContainerId, position: pos.position, parentBlockId: pos.parentBlockId, role,
        localSequence: pos.localSequence, headingSlug, now,
      });
      const event = await insertPlacementEvent(tx, {
        spaceId, containerId: targetContainerId, containerKind: targetAccess!.containerKind, blockId,
        eventKind: "place", actorKind, actorId, toPosition: pos.position, toParentBlockId: pos.parentBlockId,
        targetKind: pos.targetKind, targetBlockId: pos.targetBlockId, occurredAt: now,
      });
      return { placement: serializePlacement(placementRow), event };
    });
  }

  private withActivePlacementWrite<T>(
    operation: string,
    input: { requestId: string; spaceId: string; principal: BlockPlacementPrincipal; containerId: string; blockId: string; now?: string },
    callback: (ctx: {
      tx: DatabaseTransaction; spaceId: string; containerId: string; blockId: string; now: string;
      actorKind: "user" | "agent" | "system"; actorId: string; access: ContainerAccess; existing: PlacementRow;
    }) => Promise<T>,
  ): Promise<T> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const containerId = bounded(input.containerId, "containerId");
    const blockId = bounded(input.blockId, "blockId");
    const now = input.now ?? new Date().toISOString();
    const { actorKind, actorId } = actorRefForEvent(input.principal);
    return this.inSpace(bounded(input.requestId, "requestId"), operation, spaceId, async (tx) => {
      const access = await requireSingleContainerAccess(tx, spaceId, input.principal, containerId, "write");
      const existing = await lockActiveContainerPlacement(tx, spaceId, containerId, blockId);
      return callback({ tx, spaceId, containerId, blockId, now, actorKind, actorId, access, existing });
    });
  }

  async unplaceBlock(input: {
    requestId: string; spaceId: string; principal: BlockPlacementPrincipal;
    containerId: string; blockId: string; now?: string;
  }): Promise<{ placement: ContainerBlockPlacement; event: ContainerBlockEventRecord }> {
    return this.withActivePlacementWrite("block.placement.unplace", input,
      async ({ tx, spaceId, containerId, blockId, now, actorKind, actorId, access, existing }) => {
        if (existing.home_container_id === containerId) {
          throw new BlockPlacementError(
            "cannot_unplace_home_block", 409,
            "Cannot unplace a block from its home container; delete the block or transfer_home first",
          );
        }
        const updated = (await queryOne<PlacementRow>(tx, "block_placement_mark_removed_v1", `UPDATE data.container_blocks SET removed_at = $4::timestamptz, updated_at = $4::timestamptz
            WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL RETURNING *`, [spaceId, containerId, blockId, now]))!;
        const event = await insertPlacementEvent(tx, {
          spaceId, containerId, containerKind: access.containerKind, blockId, eventKind: "remove",
          actorKind, actorId, fromPosition: existing.position, fromParentBlockId: existing.parent_block_id, occurredAt: now,
        });
        return { placement: serializePlacement(updated), event };
      });
  }

  async movePlacedBlock(input: {
    requestId: string; spaceId: string; principal: BlockPlacementPrincipal; containerId: string;
    blockId: string; afterBlockId?: string; underBlockId?: string; role?: ContainerBlockRole; now?: string;
  }): Promise<{ placement: ContainerBlockPlacement; event: ContainerBlockEventRecord }> {
    return this.withActivePlacementWrite("block.placement.move", input,
      async ({ tx, spaceId, containerId, blockId, now, actorKind, actorId, access, existing }) => {
        const pos = await computeContainerPosition(tx, {
          spaceId, containerId, excludeBlockId: blockId, afterBlockId: input.afterBlockId, underBlockId: input.underBlockId,
        });
        const nextRole = input.role !== undefined ? normalizeRole(input.role, access.containerKind) : (existing.role as ContainerBlockRole);
        const updated = (await queryOne<PlacementRow>(tx, "block_placement_move_update_v1", `UPDATE data.container_blocks SET position = $4, parent_block_id = $5, role = $6, updated_at = $7::timestamptz
            WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL RETURNING *`, [spaceId, containerId, blockId, pos.position, pos.parentBlockId, nextRole, now]))!;
        const event = await insertPlacementEvent(tx, {
          spaceId, containerId, containerKind: access.containerKind, blockId, eventKind: "move",
          actorKind, actorId, fromPosition: existing.position, fromParentBlockId: existing.parent_block_id,
          toPosition: pos.position, toParentBlockId: pos.parentBlockId,
          targetKind: pos.targetKind, targetBlockId: pos.targetBlockId, occurredAt: now,
        });
        return { placement: serializePlacement(updated), event };
      });
  }

  async transferHome(input: {
    requestId: string; spaceId: string; principal: BlockPlacementPrincipal; blockId: string;
    targetContainerId: string; confirmExposureWidening?: boolean; keepInOldHome?: boolean;
    role?: ContainerBlockRole; afterBlockId?: string; underBlockId?: string; now?: string;
  }): Promise<TransferHomeResult> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const blockId = bounded(input.blockId, "blockId");
    const targetContainerId = bounded(input.targetContainerId, "targetContainerId");
    const keepInOldHome = input.keepInOldHome !== false;
    const now = input.now ?? new Date().toISOString();
    const actor = actorRefForEvent(input.principal);

    return this.inSpace(bounded(input.requestId, "requestId"), "block.placement.transfer_home", spaceId, async (tx) => {
      const block = await this.loadBlockForUpdate(tx, spaceId, blockId);
      const oldHomeId = block.home_container_id ?? block.channel_id;
      const oldHomeKind = normalizeContainerKind(block.container_kind);
      const accessMap = await resolveContainersAccess(tx, spaceId, input.principal, [oldHomeId, targetContainerId], true);
      const oldHomeAccess = accessMap.get(oldHomeId);
      const newHomeAccess = accessMap.get(targetContainerId);
      const accessDec = decideTransferHomeAccess(
        Boolean(oldHomeAccess?.canRead), Boolean(oldHomeAccess?.canWrite),
        Boolean(newHomeAccess?.canRead), Boolean(newHomeAccess?.canWrite), targetContainerId === oldHomeId,
      );
      throwGate(accessDec);
      if (accessDec.noop) {
        return {
          blockId, transferred: false, oldHomeContainerId: oldHomeId, oldHomeContainerKind: oldHomeKind,
          newHomeContainerId: oldHomeId, newHomeContainerKind: oldHomeKind, widensExposure: false, placement: null, event: null,
        };
      }

      const [fromExposure, toExposure] = await Promise.all([
        loadContainerExposureProfile(tx, spaceId, oldHomeId, oldHomeKind),
        loadContainerExposureProfile(tx, spaceId, targetContainerId, newHomeAccess!.containerKind),
      ]);
      const widening = doesTransferWidenExposure(fromExposure, toExposure);
      let activeCount = 0;
      let oldHasRow = false;
      if (keepInOldHome && (!widening.widens || (oldHomeAccess!.isAdmin && input.confirmExposureWidening === true))) {
        const capRow = await queryOne<QueryResultRow & { active_count: number; target_was_non_home: boolean; old_has_row: boolean }>(tx, "block_placement_transfer_cap_check_v1", `SELECT
              COUNT(*) FILTER (WHERE removed_at IS NULL AND container_id <> $4)::int AS active_count,
              COALESCE(BOOL_OR(removed_at IS NULL AND container_id = $4), false) AS target_was_non_home,
              COALESCE(BOOL_OR(removed_at IS NULL AND container_id = $3), false) AS old_has_row
            FROM data.container_blocks WHERE space_id = $1 AND block_id = $2`, [spaceId, blockId, oldHomeId, targetContainerId]);
        activeCount = Number(capRow?.active_count ?? 0);
        oldHasRow = Boolean(capRow?.old_has_row);
      }
      throwGate(decideTransferHomeWideningAndCap(
        widening.widens, widening.reason ?? undefined, fromExposure.level, toExposure.level,
        oldHomeAccess!.isAdmin, input.confirmExposureWidening === true,
        keepInOldHome, activeCount, oldHasRow, MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS,
      ));

      if (keepInOldHome) {
        const oldPos = block.position && block.position.length > 0 ? block.position : defaultMessagePosition(Number(block.timeline_sequence));
        const oldSeq = await computeContainerPosition(tx, { spaceId, containerId: oldHomeId, excludeBlockId: blockId });
        await execQuery(tx, "block_placement_preserve_old_home_v1", `INSERT INTO data.container_blocks (
              space_id, container_id, block_id, container_kind, home_container_id,
              position, parent_block_id, role, local_sequence, heading_slug, placed_at, updated_at, removed_at
            )
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NULL,$10::timestamptz,$10::timestamptz,NULL)
            ON CONFLICT (space_id, container_id, block_id) DO UPDATE
              SET home_container_id = EXCLUDED.home_container_id, updated_at = EXCLUDED.updated_at, removed_at = NULL`, [spaceId, oldHomeId, blockId, oldHomeKind, targetContainerId, oldPos, block.parent_message_id,
            oldHomeKind === "page" ? "body" : "stream", oldSeq.localSequence, now]);
      } else {
        await execQuery(tx, "block_placement_remove_old_home_v1", `UPDATE data.container_blocks SET removed_at = $4::timestamptz, updated_at = $4::timestamptz
            WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL`, [spaceId, oldHomeId, blockId, now]);
      }

      const newPos = await computeContainerPosition(tx, {
        spaceId, containerId: targetContainerId, excludeBlockId: blockId,
        afterBlockId: input.afterBlockId, underBlockId: input.underBlockId,
      });
      const newPlacementRow = await upsertContainerBlockPlacement(tx, {
        spaceId, containerId: targetContainerId, blockId, containerKind: newHomeAccess!.containerKind,
        homeContainerId: targetContainerId, position: newPos.position, parentBlockId: newPos.parentBlockId,
        role: normalizeRole(input.role, newHomeAccess!.containerKind), localSequence: newPos.localSequence, headingSlug: null, now,
      });
      await execQuery(tx, "block_placement_sync_home_v1", `UPDATE data.container_blocks SET home_container_id = $3, updated_at = $4::timestamptz
          WHERE space_id = $1 AND block_id = $2`, [spaceId, blockId, targetContainerId, now]);
      const nextSequence = await allocateHomeTimelineSequence(tx, spaceId, targetContainerId, newHomeAccess!.containerKind, now);
      await execQuery(tx, "block_placement_transfer_message_home_v1", `UPDATE data.messages
          SET channel_id = $3, container_kind = $4, home_container_id = $3, timeline_sequence = $5, updated_at = $6::timestamptz
          WHERE space_id = $1 AND message_id = $2`, [spaceId, blockId, targetContainerId, newHomeAccess!.containerKind, nextSequence, now]);

      const transferredBody = extractBodyText(block);
      const transferAuthorKind = normalizeAuthorKind(block.author_kind);
      const transferActorRef: BlockActorRef = {
        kind: actor.actorKind, id: actor.actorId, ...(actor.label ? { label: actor.label } : {}),
      };
      if (oldHomeKind === "channel") {
        await execQuery(tx, "block_placement_transfer_delete_old_doc_block_v1", `DELETE FROM data.channel_document_blocks WHERE space_id = $1 AND channel_id = $2 AND block_id = $3`, [spaceId, oldHomeId, blockId]);
        await bumpChannelContentRevision(tx, { name: "block_placement_transfer_old_channel_rev_v1", spaceId, channelId: oldHomeId, delta: 1, now });
      }
      if (newHomeAccess!.containerKind === "channel") {
        await syncChannelDocumentBlockInTx(tx, {
          spaceId, channelId: targetContainerId, blockId, position: newPos.position, legacySequence: nextSequence,
          blockKind: normalizeBlockKind(block.block_kind, "channel"), body: transferredBody,
          entityVersion: Number(block.entity_version), authorKind: transferAuthorKind, authorId: block.author_id, archivedAt: null, now,
        });
        await bumpChannelContentRevision(tx, { name: "block_placement_transfer_new_channel_rev_v1", spaceId, channelId: targetContainerId, delta: 1, now });
      }
      if (newHomeAccess!.containerKind === "page") {
        await execQuery(tx, "block_placement_transfer_seed_block_revision_v1", `INSERT INTO data.block_revisions (
              space_id, block_id, revision, kind, body, payload_bundle_base64, content_hash,
              based_on_revision, authors_json, source_container_id, source_execution_id, created_at, updated_at
            )
            VALUES ($1,$2,$3,'create',$4,$5,$6,NULL,$7::jsonb,$8,NULL,$9::timestamptz,$9::timestamptz)
            ON CONFLICT (space_id, block_id, revision) DO NOTHING`, [spaceId, blockId, Number(block.entity_version), transferredBody, block.payload_bundle_base64,
            block.content_hash, JSON.stringify([{ kind: transferAuthorKind, id: block.author_id }]), targetContainerId, now]);
        await this.syncHomePageRevisionInTx(tx, { spaceId, pageId: targetContainerId, actor: transferActorRef, now });
      }
      if (oldHomeKind === "page" && !keepInOldHome) {
        await this.syncHomePageRevisionInTx(tx, { spaceId, pageId: oldHomeId, actor: transferActorRef, now });
      }
      const event = await insertPlacementEvent(tx, {
        spaceId, containerId: targetContainerId, containerKind: newHomeAccess!.containerKind, blockId,
        eventKind: "place", actorKind: actor.actorKind, actorId: actor.actorId,
        toPosition: newPos.position, toParentBlockId: newPos.parentBlockId,
        targetKind: newPos.targetKind, targetBlockId: newPos.targetBlockId, occurredAt: now,
      });
      return {
        blockId, transferred: true, oldHomeContainerId: oldHomeId, oldHomeContainerKind: oldHomeKind,
        newHomeContainerId: targetContainerId, newHomeContainerKind: newHomeAccess!.containerKind,
        widensExposure: widening.widens, placement: serializePlacement(newPlacementRow), event,
      };
    });
  }

  async editPlacedBlockContent(input: {
    requestId: string; spaceId: string; principal: BlockPlacementPrincipal; containerId: string;
    blockId: string; body: string; payloadBundleBase64?: string | null;
    expectedVersion?: number; sourceExecutionId?: string | null; now?: string;
  }): Promise<EditPlacedBlockResult> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const containerId = bounded(input.containerId, "containerId");
    const blockId = bounded(input.blockId, "blockId");
    if (typeof input.body !== "string" || utf8ByteLength(input.body) > PAGE_BODY_SAFETY_MAX_BYTES) {
      throw new BlockPlacementError("invalid_request", 400, `Block body is invalid or exceeds ${PAGE_BODY_SAFETY_MAX_MIB} MiB`);
    }
    const now = input.now ?? new Date().toISOString();
    const actor = actorRefForEvent(input.principal);

    return this.inSpace(bounded(input.requestId, "requestId"), "block.placement.edit_content", spaceId, async (tx) => {
      const block = await this.loadBlockForUpdate(tx, spaceId, blockId);
      const homeContainerId = block.home_container_id ?? block.channel_id;
      const homeContainerKind = normalizeContainerKind(block.container_kind);
      const accessMap = await resolveContainersAccess(tx, spaceId, input.principal, [containerId, homeContainerId], true);
      const viewAccess = accessMap.get(containerId);
      const homeAccess = accessMap.get(homeContainerId);
      const isHomeContainer = containerId === homeContainerId;
      let isPlacedInView = isHomeContainer;
      if (viewAccess?.canRead && homeAccess?.canRead && !isHomeContainer) {
        const present = await queryRows<QueryResultRow & { present: number }>(tx, "block_placement_check_member_v1", `SELECT 1 AS present FROM data.container_blocks
            WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL LIMIT 1`, [spaceId, containerId, blockId], 1);
        isPlacedInView = present.length > 0;
      }
      const blockKind = normalizeBlockKind(block.block_kind, homeContainerKind);
      const currentVersion = Number(block.entity_version);
      const policy = decideEditBlockContentPolicy(
        Boolean(viewAccess?.canRead), Boolean(homeAccess?.canRead), isHomeContainer, isPlacedInView,
        Boolean(homeAccess?.canWrite), homeContainerId, homeContainerKind, blockKind,
        block.author_kind, block.author_id, actor.actorKind, actor.actorId,
        input.expectedVersion !== undefined, input.expectedVersion ?? 0, currentVersion,
        input.principal.kind, Boolean(homeAccess?.agentSuggestOnly),
      );
      throwGate(policy);

      const contentHash = await sha256Hex(input.body);
      const actorRef: BlockActorRef = {
        kind: actor.actorKind, id: actor.actorId,
        ...(actor.label ? { label: actor.label } : {}),
        ...(input.principal.kind === "agent" && homeAccess!.memberUserId ? { ownerUserId: homeAccess!.memberUserId } : {}),
      };

      if (policy.mode === "suggestion") {
        const revRow = await queryOne<QueryResultRow & { next_rev: string | number }>(tx, "block_placement_next_suggestion_rev_v1", `SELECT GREATEST($3::bigint, COALESCE(MAX(revision), 0)) + 1 AS next_rev
            FROM data.block_revisions WHERE space_id = $1 AND block_id = $2`, [spaceId, blockId, currentVersion]);
        const suggestionRevision = Number(revRow?.next_rev ?? currentVersion + 1);
        await execQuery(tx, "block_placement_insert_suggestion_v1", `INSERT INTO data.block_revisions (
              space_id, block_id, revision, kind, body, payload_bundle_base64, content_hash,
              based_on_revision, authors_json, source_container_id, source_execution_id, created_at, updated_at
            )
            VALUES ($1,$2,$3,'suggestion',$4,$5,$6,$7,$8::jsonb,$9,$10,$11::timestamptz,$11::timestamptz)`, [spaceId, blockId, suggestionRevision, input.body, input.payloadBundleBase64 ?? null,
            contentHash, currentVersion, JSON.stringify([actorRef]), containerId, input.sourceExecutionId ?? null, now]);
        return {
          kind: "suggestion", blockId, homeContainerId, homeContainerKind,
          entityVersion: currentVersion, revision: suggestionRevision, contentHash, body: input.body, updatedAt: now, nonHomeTargets: [],
        };
      }

      const nextVersion = currentVersion + 1;
      const previousBody = extractBodyText(block);
      const nextPayloadBundle = input.payloadBundleBase64 !== undefined ? input.payloadBundleBase64 : block.payload_bundle_base64;
      const authorKind = normalizeAuthorKind(block.author_kind);
      await execQuery(tx, "block_placement_update_message_content_v1", `UPDATE data.messages
          SET entity_version = $3, content_hash = $4, body_hash = $4, payload_ref = 'inline:' || $4,
              payload_bundle_base64 = $5, preview_json = jsonb_build_object('bodyPreview', left($6::text, 500)),
              edited_at = $7::timestamptz, updated_at = $7::timestamptz
          WHERE space_id = $1 AND message_id = $2`, [spaceId, blockId, nextVersion, contentHash, nextPayloadBundle, input.body, now]);
      const revOutcome = await recordBlockRevisionMutation(tx, {
        spaceId, blockId, sourceContainerId: containerId, previousVersion: currentVersion, nextVersion, kind: "edit",
        previousAuthor: { kind: authorKind, id: block.author_id }, previousCreatedAt: iso(block.created_at),
        previousSnapshot: { body: previousBody, payloadBundleBase64: block.payload_bundle_base64, contentHash: block.content_hash },
        nextSnapshot: { body: input.body, payloadBundleBase64: nextPayloadBundle, contentHash },
        actor: actorRef, sourceExecutionId: input.sourceExecutionId ?? null, blockKind, occurredAt: now,
      });
      if (homeContainerKind === "page") {
        await this.syncHomePageRevisionInTx(tx, { spaceId, pageId: homeContainerId, actor: actorRef, now });
      } else {
        await syncChannelDocumentBlockInTx(tx, {
          spaceId, channelId: homeContainerId, blockId,
          position: block.position && block.position.length > 0 ? block.position : defaultMessagePosition(Number(block.timeline_sequence)),
          legacySequence: Number(block.timeline_sequence), blockKind, body: input.body, entityVersion: nextVersion,
          authorKind, authorId: block.author_id, archivedAt: null, now,
        });
        await bumpChannelContentRevision(tx, { name: "block_placement_edit_channel_rev_v1", spaceId, channelId: homeContainerId, delta: 1, now });
      }
      const nonHomeRows = await queryRows<QueryResultRow & { container_id: string; container_kind: string }>(tx, "block_placement_list_non_home_v1", `SELECT container_id, container_kind FROM data.container_blocks
          WHERE space_id = $1 AND block_id = $2 AND container_id <> home_container_id AND removed_at IS NULL
          ORDER BY local_sequence ASC LIMIT ${MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS}`, [spaceId, blockId], MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS);
      return {
        kind: "edit", blockId, homeContainerId, homeContainerKind, entityVersion: nextVersion,
        revision: revOutcome.revision, contentHash, body: input.body, previousBody, updatedAt: now,
        nonHomeTargets: nonHomeRows.map((row) => ({ containerId: row.container_id, containerKind: normalizeContainerKind(row.container_kind) })),
      };
    });
  }

  async listContainerBlocks(input: {
    requestId: string; spaceId: string; principal: BlockPlacementPrincipal;
    containerId: string; order?: "position" | "sequence"; limit?: number;
  }): Promise<{ containerId: string; containerKind: ContainerKind; blocks: PlacedBlockView[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const containerId = bounded(input.containerId, "containerId");
    const limit = clampBlockQueryLimit(input.limit !== undefined, input.limit ?? 0, 200, MAX_LIST_BLOCKS);
    const orderBySequence = input.order === "sequence";

    return this.readInSpace(bounded(input.requestId, "requestId"), "block.placement.list", spaceId, async (tx) => {
      const containerAccess = await requireSingleContainerAccess(tx, spaceId, input.principal, containerId, "read");
      const rows = await queryRows<JoinedPlacedBlockRow>(tx, orderBySequence ? "block_placement_list_seq_v1" : "block_placement_list_pos_v1", `${JOINED_PLACED_BLOCK_SELECT}
          WHERE cb.space_id = $1 AND cb.container_id = $2 AND cb.removed_at IS NULL AND m.deleted_at IS NULL
          ORDER BY ${orderBySequence ? "cb.local_sequence ASC, cb.block_id COLLATE \"C\" ASC" : "cb.position COLLATE \"C\" ASC, cb.block_id COLLATE \"C\" ASC"}
          LIMIT $3`, [spaceId, containerId, limit], limit);
      const homeAccessMap = await resolveContainersAccess(tx, spaceId, input.principal, [...new Set(rows.map((r) => r.home_container_id))], false);
      return { containerId, containerKind: containerAccess.containerKind, blocks: this.projectAuthorizedBlocks(rows, containerAccess, homeAccessMap, input.principal) };
    });
  }

  async readContainerBlock(input: {
    requestId: string; spaceId: string; principal: BlockPlacementPrincipal; containerId: string; blockId: string;
  }): Promise<{ block: PlacedBlockView }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const containerId = bounded(input.containerId, "containerId");
    const blockId = bounded(input.blockId, "blockId");

    return this.readInSpace(bounded(input.requestId, "requestId"), "block.placement.read", spaceId, async (tx) => {
      const containerAccess = await requireSingleContainerAccess(tx, spaceId, input.principal, containerId, "read");
      const rows = await queryRows<JoinedPlacedBlockRow>(tx, "block_placement_read_one_v1", `${JOINED_PLACED_BLOCK_SELECT}
          WHERE cb.space_id = $1 AND cb.container_id = $2 AND cb.block_id = $3 AND cb.removed_at IS NULL AND m.deleted_at IS NULL LIMIT 1`, [spaceId, containerId, blockId], 1);
      if (rows.length === 0) throw new BlockPlacementError("block_not_found", 404, "Block not found");
      const homeAccessMap = await resolveContainersAccess(tx, spaceId, input.principal, [rows[0]!.home_container_id], false);
      const projected = this.projectAuthorizedBlocks(rows, containerAccess, homeAccessMap, input.principal);
      if (projected.length === 0) throw new BlockPlacementError("block_not_found", 404, "Block not found");
      return { block: projected[0]! };
    });
  }

  async searchContainerBlocks(input: {
    requestId: string; spaceId: string; principal: BlockPlacementPrincipal; containerId: string; query: string; limit?: number;
  }): Promise<{ blocks: PlacedBlockView[] }> {
    const terms = parseBlockSearchTerms(input.query, MAX_SEARCH_TERMS);
    if (terms.length === 0) return { blocks: [] };
    const { blocks } = await this.listContainerBlocks({
      requestId: input.requestId, spaceId: input.spaceId, principal: input.principal,
      containerId: input.containerId, limit: MAX_LIST_BLOCKS,
    });
    const limit = clampBlockQueryLimit(input.limit !== undefined, input.limit ?? 0, 50, 100);
    const indices = filterBlockSearchIndices(blocks.map((b) => b.body), terms, limit);
    return { blocks: indices.map((idx) => blocks[idx]!) };
  }

  async listContainerBlockEvents(input: {
    requestId: string; spaceId: string; principal: BlockPlacementPrincipal;
    containerId: string; blockId?: string; limit?: number;
  }): Promise<{ events: ContainerBlockEventRecord[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const containerId = bounded(input.containerId, "containerId");
    const limit = clampBlockQueryLimit(input.limit !== undefined, input.limit ?? 0, 50, MAX_EVENTS_LIMIT);
    return this.readInSpace(bounded(input.requestId, "requestId"), "block.placement.events", spaceId, async (tx) => {
      await requireSingleContainerAccess(tx, spaceId, input.principal, containerId, "read");
      const rows = await queryRows<EventRow>(tx, "block_placement_events_list_v1", `SELECT * FROM data.container_block_events
          WHERE space_id = $1 AND container_id = $2 AND ($3::text IS NULL OR block_id = $3)
          ORDER BY occurred_at DESC, event_id DESC LIMIT $4`, [spaceId, containerId, input.blockId ? bounded(input.blockId, "blockId") : null, limit], limit);
      return { events: rows.map(serializeEvent) };
    });
  }

  async resolveNonHomeFanoutTargets(input: {
    requestId: string; spaceId: string; blockId: string;
  }): Promise<{ homeContainerId: string; homeContainerKind: ContainerKind; targets: NonHomeBlockFanoutTarget[] } | null> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const blockId = bounded(input.blockId, "blockId");

    return this.readInSpace(requestId, "block.placement.fanout", spaceId, async (tx) => {
      const placements = await queryRows<QueryResultRow & {
        container_id: string; container_kind: string; home_container_id: string; home_container_kind: string | null;
      }>(tx, "block_placement_fanout_targets_v1", `SELECT cb.container_id, cb.container_kind, cb.home_container_id, m.container_kind AS home_container_kind
          FROM data.container_blocks cb
          JOIN data.messages m ON m.space_id = cb.space_id AND m.message_id = cb.block_id
          WHERE cb.space_id = $1 AND cb.block_id = $2 AND cb.container_id <> cb.home_container_id AND cb.removed_at IS NULL
          ORDER BY cb.local_sequence ASC LIMIT ${MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS}`, [spaceId, blockId], MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS);
      if (placements.length === 0) return null;
      const homeContainerId = placements[0]!.home_container_id;
      const homeContainerKind = normalizeContainerKind(placements[0]!.home_container_kind);
      const homeReadableUsers = await loadReadableHumanUserIds(tx, spaceId, homeContainerId, homeContainerKind);
      const targets: NonHomeBlockFanoutTarget[] = [];
      for (const row of placements) {
        const containerKind = normalizeContainerKind(row.container_kind);
        if (containerKind === "page") {
          targets.push({ containerId: row.container_id, containerKind: "page", recipientUserIds: [...homeReadableUsers] });
          continue;
        }
        const channelReadableUsers = await loadReadableHumanUserIds(tx, spaceId, row.container_id, "channel");
        targets.push({
          containerId: row.container_id, containerKind: "channel",
          recipientUserIds: intersectUserIds(channelReadableUsers, homeReadableUsers),
        });
      }
      return { homeContainerId, homeContainerKind, targets };
    });
  }

  async resolveContainerFanoutAudience(input: {
    requestId: string; spaceId: string; containerId: string; containerKind: ContainerKind;
    homeContainerId?: string; homeContainerKind?: ContainerKind;
  }): Promise<string[]> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const containerId = bounded(input.containerId, "containerId");
    const homeContainerId = input.homeContainerId ? bounded(input.homeContainerId, "homeContainerId") : undefined;
    return this.readInSpace(requestId, "block.placement.container_audience", spaceId, async (tx) => {
      const containerUsers = await loadReadableHumanUserIds(tx, spaceId, containerId, input.containerKind);
      if (!homeContainerId || homeContainerId === containerId || !input.homeContainerKind) return containerUsers;
      const homeUsers = await loadReadableHumanUserIds(tx, spaceId, homeContainerId, input.homeContainerKind);
      return intersectUserIds(containerUsers, homeUsers);
    });
  }

  private async syncHomePageRevisionInTx(
    tx: DatabaseTransaction,
    input: { spaceId: string; pageId: string; actor: BlockActorRef; now: string },
  ): Promise<number | null> {
    const pageRow = await queryOne<QueryResultRow & { head_revision: string | number; storage_mode: string | null; crdt_state: Buffer | null }>(tx, "block_placement_sync_page_lock_v1", `SELECT head_revision, storage_mode, crdt_state FROM data.pages WHERE space_id = $1 AND page_id = $2 FOR UPDATE`, [input.spaceId, input.pageId]);
    if (!pageRow) return null;
    const headRevision = Number(pageRow.head_revision);
    const prevRevRows = await queryRows<QueryResultRow & { body: string }>(tx, "block_placement_sync_page_prev_rev_v1", `SELECT body FROM data.page_revisions WHERE space_id = $1 AND page_id = $2 AND revision = $3 LIMIT 1`, [input.spaceId, input.pageId, headRevision], 1);
    const previousBody = typeof prevRevRows[0]?.body === "string" ? prevRevRows[0].body : null;
    const nextBody = reassemblePageMarkdownFromBlocks(await readActivePageBlocks(tx, input.spaceId, input.pageId));
    const nextRevRow = (await queryOne<QueryResultRow & { next: string }>(tx, "block_placement_sync_page_next_rev_v1", `SELECT (COALESCE(MAX(revision), 0) + 1)::text AS next FROM data.page_revisions WHERE space_id = $1 AND page_id = $2`, [input.spaceId, input.pageId]))!;
    const nextRevision = Math.max(headRevision + 1, Number(nextRevRow.next));
    const authorEntry = {
      kind: input.actor.kind === "agent" ? "agent" : "user", id: input.actor.id,
      label: input.actor.label ?? input.actor.id,
      ...(input.actor.ownerUserId ? { ownerUserId: input.actor.ownerUserId } : {}),
    };
    await execQuery(tx, "block_placement_sync_page_insert_rev_v1", `INSERT INTO data.page_revisions (
          space_id, page_id, revision, body, authors_json, conversation_ids,
          kind, based_on_revision, created_at, changed_blocks, cursor_anchor_json
        )
        VALUES ($1,$2,$3,$4,$5::jsonb,'{}'::text[],'edit',$6,$7,NULL,NULL)`, [input.spaceId, input.pageId, nextRevision, nextBody, JSON.stringify([authorEntry]), headRevision, input.now]);
    const previousDoc = previousBody !== null ? openDocumentCrdt(previousBody, pageRow.crdt_state) : undefined;
    const document = previousDoc?.advance(nextBody) ?? openDocumentCrdt(nextBody);
    await execQuery(tx, "block_placement_sync_page_head_v1", `UPDATE data.pages SET head_revision = $3, crdt_state = $4, version = version + 1, updated_at = $5
        WHERE space_id = $1 AND page_id = $2`, [input.spaceId, input.pageId, nextRevision, document.encode(), input.now]);
    if (previousBody !== null && previousBody !== nextBody) {
      const change = {
        spaceId: input.spaceId, pageId: input.pageId, previousBody, nextBody, document,
        previousRevision: headRevision, revision: nextRevision, now: input.now,
      };
      await reanchorPageCommentsInTx(tx, change);
      await reanchorSourceSpansInTx(tx, change);
    }
    return nextRevision;
  }

  private projectAuthorizedBlocks(
    rows: readonly JoinedPlacedBlockRow[], containerAccess: ContainerAccess,
    homeAccessMap: ReadonlyMap<string, ContainerAccess>, principal: BlockPlacementPrincipal,
  ): PlacedBlockView[] {
    const principalId = principal.kind === "user" || principal.kind === "agent" ? principal.id : undefined;
    const normalizedRows = rows.map((row) => ({
      ...row,
      entity_version: Number(row.entity_version), local_sequence: Number(row.local_sequence),
      placed_at: iso(row.placed_at), updated_at: iso(row.updated_at),
      edited_at: row.edited_at ? iso(row.edited_at) : null,
      recalled_at: row.recalled_at ? iso(row.recalled_at) : null,
    }));
    const accessObj: Record<string, ContainerAccess> = {};
    for (const [k, v] of homeAccessMap) accessObj[k] = v;
    return JSON.parse(projectAuthorizedBlocksJson(
      JSON.stringify(normalizedRows), containerAccess.canWrite,
      JSON.stringify(accessObj), principal.kind, principalId,
    )) as PlacedBlockView[];
  }
}

async function loadReadableHumanUserIds(
  tx: DatabaseTransaction, spaceId: string, containerId: string, containerKind: ContainerKind,
): Promise<string[]> {
  if (containerKind === "channel") {
    const rows = await queryRows<QueryResultRow & { user_id: string }>(tx, "block_placement_channel_human_readers_v1", `SELECT m.user_id FROM data.space_members m
        JOIN data.channels c ON c.space_id = m.space_id AND c.channel_id = $2
        WHERE m.space_id = $1 AND ${channelCapabilityPredicate({
          capability: "message_content_read", channelAlias: "c", principalKindSql: "'user'", principalIdSql: "m.user_id",
        })} LIMIT ${MAX_RECIPIENT_USERS}`, [spaceId, containerId], MAX_RECIPIENT_USERS);
    return [...new Set(rows.map((r) => r.user_id))];
  }
  const pageCtx = await loadPageRestrictionContext(tx, spaceId, containerId);
  if (!pageCtx) return [];
  if (!pageCtx.nearestRestrictedId) {
    const members = await queryRows<QueryResultRow & { user_id: string }>(tx, "block_placement_open_page_human_readers_v1", `SELECT user_id FROM data.space_members WHERE space_id = $1 LIMIT ${MAX_RECIPIENT_USERS}`, [spaceId], MAX_RECIPIENT_USERS);
    return [...new Set(members.map((r) => r.user_id))];
  }
  const restrictedReaders = await queryRows<QueryResultRow & { user_id: string }>(tx, "block_placement_restricted_page_human_readers_v1", `SELECT m.user_id FROM data.space_members m
      WHERE m.space_id = $1 AND (
        m.role IN ('owner', 'admin')
        OR EXISTS (SELECT 1 FROM data.page_access a
          WHERE a.space_id = m.space_id AND a.page_id = $2 AND a.subject_kind = 'user' AND a.subject_id = m.user_id)
      ) LIMIT ${MAX_RECIPIENT_USERS}`, [spaceId, pageCtx.nearestRestrictedId], MAX_RECIPIENT_USERS);
  return [...new Set(restrictedReaders.map((r) => r.user_id))];
}
