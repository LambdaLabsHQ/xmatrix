import crypto from "node:crypto";
import { storedIso as iso } from "./stored-values.js";
import type { QueryResultRow } from "pg";
import {
  defaultMessagePosition,
  MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS,
  messagePositionBetween,
  PAGE_BODY_SAFETY_MAX_BYTES,
  PAGE_BODY_SAFETY_MAX_MIB,
  reassemblePageMarkdownFromBlocks,
  sha256Hex,
  utf8ByteLength,
  type ContainerBlockEventKind,
  type ContainerBlockRole,
  type ContainerKind,
  type UnifiedBlockKind,
} from "@xmatrix/protocol";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";
import { requireAgentChannelAccess, type AgentChannelRunProof } from "./agent-channel-access.js";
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
import { inActiveSpace, readInActiveSpace } from "./active-space.js";
import { recordBlockRevisionMutation } from "./block-revision-control.js";
import type { BlockActorRef, ContainerBlockEventRecord, ContainerBlockPlacement } from "./block-store.js";
import { syncChannelDocumentBlockInTx } from "./document-comment-control.js";
import { openDocumentCrdt } from "./document-crdt.js";
import { reanchorSourceSpansInTx } from "./document-source-spans.js";
import { bumpChannelContentRevision } from "./message-move.js";
import { readActivePageBlocks } from "./page-block-storage.js";
import { reanchorPageCommentsInTx } from "./page-comments.js";

/**
 * Phase 4 Cross-Container Block Placement authority (design page `bdc4bf6c`
 * §2.2 / §3 / §4 Risk 2).
 *
 * Allows a single block (`data.messages`) to appear in multiple containers
 * (Channels and Pages) via `data.container_blocks` + `data.container_block_events`
 * without copying content, enforcing:
 *   - Fail-closed §2.2 joint permission matrix across all 5 subjects
 *     (private Channel, restricted Page, public Page, external guest, Agent Run);
 *   - Hard cap of `MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS` (32) non-home placements
 *     per block;
 *   - Home-container write authority for content edits (including `turn`
 *     author-only and `agent_suggest_only` -> `suggestion`), while `move` and
 *     `unplace` require only placement-container write permission;
 *   - `transfer_home` dual-write authority plus old-home admin + explicit
 *     confirmation whenever moving home widens the access surface;
 *   - Zero writes to `data.delivery_cursors` and read-only Human-only fan-out
 *     audience resolution for non-home containers.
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
  /** Non-admin explicit grants (e.g. `user:<id>`, `agent:<id>`, `guest:<email>`). */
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
  authorKind: "user" | "agent" | "app" | "system";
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
  /** Human user IDs holding joint read permission on BOTH this container and home. */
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
  /** Previous persisted body before this edit (omitted on suggestion writes). */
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
  /** Resolved Space member userId (for user or agent's owner), if applicable. */
  memberUserId: string | null;
}

interface BlockEntityRow extends QueryResultRow {
  space_id: string;
  message_id: string;
  channel_id: string;
  timeline_sequence: string | number;
  entity_version: string | number;
  content_hash: string;
  payload_bundle_base64: string | null;
  preview_json: Record<string, unknown> | null;
  author_kind: string;
  author_id: string;
  container_kind: string | null;
  block_kind: string | null;
  home_container_id: string | null;
  position: string | null;
  parent_message_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  edited_at: Date | string | null;
  recalled_at: Date | string | null;
  deleted_at: Date | string | null;
  head_revision_body: string | null;
}

interface PlacementRow extends QueryResultRow {
  space_id: string;
  container_id: string;
  container_kind: string;
  block_id: string;
  home_container_id: string;
  position: string;
  parent_block_id: string | null;
  role: string;
  local_sequence: string | number;
  heading_slug: string | null;
  placed_at: Date | string;
  updated_at: Date | string;
  removed_at: Date | string | null;
}

interface JoinedPlacedBlockRow extends PlacementRow {
  block_container_kind: string | null;
  block_kind: string | null;
  entity_version: string | number;
  content_hash: string;
  payload_bundle_base64: string | null;
  preview_json: Record<string, unknown> | null;
  author_kind: string;
  author_id: string;
  edited_at: Date | string | null;
  recalled_at: Date | string | null;
  head_revision_body: string | null;
}

interface EventRow extends QueryResultRow {
  space_id: string;
  event_id: string;
  container_id: string;
  container_kind: string;
  block_id: string;
  event_kind: string;
  actor_kind: string;
  actor_id: string;
  from_position: string | null;
  from_parent_block_id: string | null;
  to_position: string | null;
  to_parent_block_id: string | null;
  target_kind: string | null;
  target_block_id: string | null;
  reverted_event_id: string | null;
  moved_children_json: unknown;
  occurred_at: Date | string;
}

function bounded(value: unknown, field: string, max = 300): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new BlockPlacementError("invalid_request", 400, `${field} is invalid`);
  }
  return value.trim();
}

function normalizeRole(role: unknown, containerKind: ContainerKind): ContainerBlockRole {
  if (role === undefined || role === null) return containerKind === "page" ? "body" : "stream";
  if (role === "body" || role === "stream" || role === "pinned") return role;
  throw new BlockPlacementError("invalid_request", 400, "role is invalid");
}

function normalizeContainerKind(value: string | null | undefined): ContainerKind {
  return value === "page" ? "page" : "channel";
}

function normalizeBlockKind(value: string | null | undefined, containerKind: ContainerKind): UnifiedBlockKind {
  if (value === "prose" || value === "heading" || value === "turn" ||
      value === "fact" || value === "ask" || value === "command" || value === "program") {
    return value;
  }
  return containerKind === "page" ? "prose" : "turn";
}

function extractBodyText(row: {
  head_revision_body: string | null;
  preview_json: Record<string, unknown> | null;
}): string {
  if (typeof row.head_revision_body === "string") return row.head_revision_body;
  const preview = row.preview_json;
  if (preview && typeof preview === "object") {
    if (typeof preview.body === "string") return preview.body;
    if (typeof preview.bodyPreview === "string") return preview.bodyPreview;
  }
  return "";
}

function serializePlacement(row: PlacementRow): ContainerBlockPlacement {
  return {
    spaceId: row.space_id,
    containerId: row.container_id,
    containerKind: normalizeContainerKind(row.container_kind),
    blockId: row.block_id,
    homeContainerId: row.home_container_id,
    position: row.position,
    parentBlockId: row.parent_block_id,
    role: row.role as ContainerBlockRole,
    localSequence: Number(row.local_sequence),
    headingSlug: row.heading_slug,
    placedAt: iso(row.placed_at),
    updatedAt: iso(row.updated_at),
    removedAt: row.removed_at ? iso(row.removed_at) : null,
  };
}

function serializeEvent(row: EventRow): ContainerBlockEventRecord {
  return {
    spaceId: row.space_id,
    eventId: row.event_id,
    containerId: row.container_id,
    containerKind: normalizeContainerKind(row.container_kind),
    blockId: row.block_id,
    eventKind: row.event_kind as ContainerBlockEventKind,
    actorKind: row.actor_kind as "user" | "agent" | "system",
    actorId: row.actor_id,
    fromPosition: row.from_position,
    fromParentBlockId: row.from_parent_block_id,
    toPosition: row.to_position,
    toParentBlockId: row.to_parent_block_id,
    targetKind: row.target_kind as "after" | "under" | "revert" | null,
    targetBlockId: row.target_block_id,
    revertedEventId: row.reverted_event_id,
    movedChildren: Array.isArray(row.moved_children_json) ? row.moved_children_json : null,
    occurredAt: iso(row.occurred_at),
  };
}

/**
 * Pure fail-closed exposure widening evaluator for `transfer_home` (design §2.2).
 *
 * Returns `{ widens: true }` whenever moving a block's home container from
 * `from` to `to` could expose the block to any principal not already permitted
 * to read `from`, so old-home admin confirmation is required to prevent
 * privilege laundering.
 */
export function doesTransferWidenExposure(
  from: ContainerExposureProfile,
  to: ContainerExposureProfile,
): ExposureWideningDecision {
  const rank: Record<ContainerExposureLevel, number> = {
    restricted: 0,
    open: 1,
    guest_shared: 2,
    public: 3,
  };
  if (rank[to.level] > rank[from.level]) {
    return {
      widens: true,
      reason: `${from.level}_to_${to.level}`,
    };
  }
  if (from.level === "restricted" && to.level === "restricted") {
    if (from.containerKind !== to.containerKind) {
      return { widens: true, reason: "restricted_cross_kind_model_change" };
    }
    if (to.isPublished || to.hasGuests) {
      return { widens: true, reason: "restricted_to_external_audience" };
    }
    const fromSet = new Set(from.granteeKeys);
    for (const key of to.granteeKeys) {
      if (!fromSet.has(key)) {
        return { widens: true, reason: "restricted_grantee_set_widened" };
      }
    }
    return { widens: false, reason: null };
  }
  if (from.level === "guest_shared" && to.level === "guest_shared") {
    const fromGuests = new Set(from.granteeKeys);
    for (const key of to.granteeKeys) {
      if (!fromGuests.has(key)) {
        return { widens: true, reason: "guest_audience_widened" };
      }
    }
  }
  return { widens: false, reason: null };
}

/** Determine whether `containerId` is a Channel or Page inside `spaceId`. */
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
      text: `SELECT page_id FROM data.pages
        WHERE space_id = $1 AND page_id = ANY($2::text[])`,
      values: [spaceId, remaining],
      maxRows: remaining.length,
    });
    for (const row of pageRows) map.set(row.page_id, "page");
  }
  return map;
}

/**
 * Batch-resolve fail-closed container permissions for any of the 5 subjects
 * (`user`, `agent`, `guest`, `public`) across Channels and Pages.
 */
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
  for (const [id, kind] of kinds) {
    if (kind === "channel") channelIds.push(id);
    else pageIds.push(id);
  }
  const result = new Map<string, ContainerAccess>();

  if (principal.kind === "public" || principal.kind === "guest") {
    // Channels are NEVER readable by public anonymous readers or external guests.
    for (const channelId of channelIds) {
      result.set(channelId, {
        containerId: channelId,
        containerKind: "channel",
        canRead: false,
        canWrite: false,
        isAdmin: false,
        agentSuggestOnly: false,
        memberUserId: null,
      });
    }
    if (pageIds.length > 0) {
      const tree = await readerTree(tx, spaceId);
      const email = principal.kind === "guest" ? guestEmail(principal.email) : null;
      const guestPages = email
        ? new Set(
            (
              await tx.query<QueryResultRow & { page_id: string }>({
                name: "block_placement_guest_pages_v1",
                text: "SELECT page_id FROM data.page_guests WHERE space_id = $1 AND email = $2",
                values: [spaceId, email],
                maxRows: 500,
              })
            ).map((row) => row.page_id),
          )
        : new Set<string>();
      for (const pageId of pageIds) {
        const readable = isPublic(tree, pageId) ||
          (principal.kind === "guest" && sharedThrough(tree, pageId, guestPages) !== null);
        result.set(pageId, {
          containerId: pageId,
          containerKind: "page",
          canRead: readable,
          canWrite: false,
          isAdmin: false,
          agentSuggestOnly: false,
          memberUserId: null,
        });
      }
    }
    return result;
  }

  // Authenticated Space member (`user`) or live Agent Run (`agent`).
  let actor: PageActor | null = null;
  if (principal.kind === "agent") {
    const run = (
      await tx.query<QueryResultRow & { owner_user_id: string; channel_id: string }>({
        name: "block_placement_agent_run_v1",
        text: "SELECT owner_user_id, channel_id FROM data.runs WHERE run_id = $1 LIMIT 1",
        values: [bounded(principal.runProof?.runId, "runId")],
        maxRows: 1,
      })
    )[0];
    if (!run) throw new BlockPlacementError("agent_run_forbidden", 403, "Agent run is not authorized");
    await requireAgentChannelAccess(tx, {
      spaceId,
      channelId: run.channel_id,
      agentId: principal.id,
      runProof: principal.runProof,
      capability: requireWriteRunProof ? "message_active_command" : "content_history_read",
    });
    actor = await pageActor(tx, spaceId, {
      kind: "agent",
      id: principal.id,
      label: principal.label,
      runProof: principal.runProof,
    }, requireWriteRunProof);
  } else {
    const member = (
      await tx.query<QueryResultRow & { role: PageActor["role"] }>({
        name: "block_placement_user_member_v1",
        text: "SELECT role FROM data.space_members WHERE space_id = $1 AND user_id = $2 LIMIT 1",
        values: [spaceId, principal.id],
        maxRows: 1,
      })
    )[0];
    if (member) {
      actor = {
        userId: principal.id,
        role: member.role,
        isAgent: false,
        author: { kind: "user", id: principal.id, label: (principal.label ?? principal.id).slice(0, 200) },
      };
    }
  }

  const isHumanAdmin = actor !== null && !actor.isAgent &&
    (actor.role === "owner" || actor.role === "admin");

  if (channelIds.length > 0) {
    const channelPrincipalKind = principal.kind === "agent" ? "agent" : "user";
    const channelPrincipalId = principal.kind === "agent" ? principal.runProof.instanceId : principal.id;
    const rows = await tx.query<QueryResultRow & { channel_id: string; can_read: boolean; can_write: boolean; agent_suggest_only: boolean }>({
      name: "block_placement_channel_access_v2",
      text: `SELECT c.channel_id,
          c.agent_suggest_only,
          (${channelCapabilityPredicate({
            capability: "message_content_read",
            channelAlias: "c",
            principalKindSql: "$3",
            principalIdSql: "$4",
          })}) AS can_read,
          (${channelCapabilityPredicate({
            capability: "message_active_command",
            channelAlias: "c",
            principalKindSql: "$3",
            principalIdSql: "$4",
          })}) AS can_write
        FROM data.channels c
        WHERE c.space_id = $1 AND c.channel_id = ANY($2::text[])`,
      values: [spaceId, channelIds, channelPrincipalKind, channelPrincipalId],
      maxRows: channelIds.length,
    });
    const byId = new Map(rows.map((row) => [row.channel_id, row]));
    for (const channelId of channelIds) {
      const row = byId.get(channelId);
      result.set(channelId, {
        containerId: channelId,
        containerKind: "channel",
        canRead: row?.can_read === true,
        canWrite: row?.can_write === true,
        isAdmin: isHumanAdmin,
        agentSuggestOnly: row?.agent_suggest_only === true,
        memberUserId: actor?.userId ?? null,
      });
    }
  }

  if (pageIds.length > 0) {
    const accessible = actor ? await accessibleTree(tx, spaceId, actor, [], pageIds) : [];
    const byId = new Map(accessible.map((row) => [row.page_id, row]));
    for (const pageId of pageIds) {
      const row = byId.get(pageId);
      result.set(pageId, {
        containerId: pageId,
        containerKind: "page",
        canRead: row?.canRead === true,
        canWrite: row?.canEdit === true,
        isAdmin: isHumanAdmin,
        agentSuggestOnly: row?.agent_suggest_only === true,
        memberUserId: actor?.userId ?? null,
      });
    }
  }

  return result;
}

async function loadPageRestrictionContext(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
) {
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
  if (!access || !access.canRead) {
    throw new BlockPlacementError("container_not_found", 404, "Container not found");
  }
  if (mode === "write" && !access.canWrite) {
    throw new BlockPlacementError("container_write_forbidden", 403, "Write permission on container is required");
  }
  return access;
}

/** Build the exposure profile of a Channel or Page for `transfer_home` widening checks. */
async function loadContainerExposureProfile(
  tx: DatabaseTransaction,
  spaceId: string,
  containerId: string,
  containerKind: ContainerKind,
): Promise<ContainerExposureProfile> {
  if (containerKind === "channel") {
    const row = (
      await tx.query<QueryResultRow & { mode: string }>({
        name: "block_placement_channel_exposure_v1",
        text: "SELECT mode FROM data.channels WHERE space_id = $1 AND channel_id = $2 LIMIT 1",
        values: [spaceId, containerId],
        maxRows: 1,
      })
    )[0];
    if (!row || (row.mode !== "open" && row.mode !== "closed")) {
      throw new BlockPlacementError("container_not_found", 404, "Container not found");
    }
    if (row.mode === "open") {
      return {
        containerId,
        containerKind: "channel",
        level: "open",
        isRestricted: false,
        isPublished: false,
        hasGuests: false,
        granteeKeys: [],
      };
    }
    const grants = await tx.query<QueryResultRow & { subject_kind: string; subject_id: string }>({
      name: "block_placement_channel_grants_v1",
      text: `SELECT subject_kind, subject_id FROM data.channel_access
        WHERE space_id = $1 AND channel_id = $2
        ORDER BY subject_kind, subject_id LIMIT 1000`,
      values: [spaceId, containerId],
      maxRows: 1000,
    });
    return {
      containerId,
      containerKind: "channel",
      level: "restricted",
      isRestricted: true,
      isPublished: false,
      hasGuests: false,
      granteeKeys: grants.map((g) => `${g.subject_kind}:${g.subject_id}`),
    };
  }

  const pageCtx = await loadPageRestrictionContext(tx, spaceId, containerId);
  if (!pageCtx) {
    throw new BlockPlacementError("container_not_found", 404, "Container not found");
  }
  const { tree, openChain, nearestRestrictedId } = pageCtx;
  const open = openToEveryMember(tree, containerId);
  const published = isPublic(tree, containerId);
  const guestRows = await tx.query<QueryResultRow & { email: string }>({
    name: "block_placement_page_guests_exposure_v1",
    text: `SELECT DISTINCT email FROM data.page_guests
      WHERE space_id = $1 AND page_id = ANY($2::text[])
      ORDER BY email LIMIT 1000`,
    values: [spaceId, openChain],
    maxRows: 1000,
  });
  const hasGuests = guestRows.length > 0;
  if (!open && nearestRestrictedId) {
    const grants = await tx.query<QueryResultRow & { subject_kind: string; subject_id: string }>({
      name: "block_placement_page_grants_v1",
      text: `SELECT subject_kind, subject_id FROM data.page_access
        WHERE space_id = $1 AND page_id = $2
        ORDER BY subject_kind, subject_id LIMIT 1000`,
      values: [spaceId, nearestRestrictedId],
      maxRows: 1000,
    });
    const keys = [
      ...grants.map((g) => `${g.subject_kind}:${g.subject_id}`),
      ...guestRows.map((g) => `guest:${g.email}`),
    ];
    return {
      containerId,
      containerKind: "page",
      level: "restricted",
      isRestricted: true,
      isPublished: false,
      hasGuests,
      granteeKeys: keys,
    };
  }
  return {
    containerId,
    containerKind: "page",
    level: published ? "public" : hasGuests ? "guest_shared" : "open",
    isRestricted: false,
    isPublished: published,
    hasGuests,
    granteeKeys: guestRows.map((g) => `guest:${g.email}`),
  };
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
    fromPosition?: string | null;
    fromParentBlockId?: string | null;
    toPosition?: string | null;
    toParentBlockId?: string | null;
    targetKind?: "after" | "under" | "revert" | null;
    targetBlockId?: string | null;
    revertedEventId?: string | null;
    movedChildren?: unknown[] | null;
    occurredAt: string;
  },
): Promise<ContainerBlockEventRecord> {
  const eventId = `cbe_${crypto.randomUUID()}`;
  const rows = await tx.query<EventRow>({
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
      input.spaceId,
      eventId,
      input.containerId,
      input.containerKind,
      input.blockId,
      input.eventKind,
      input.actorKind,
      input.actorId,
      input.fromPosition ?? null,
      input.fromParentBlockId ?? null,
      input.toPosition ?? null,
      input.toParentBlockId ?? null,
      input.targetKind ?? null,
      input.targetBlockId ?? null,
      input.revertedEventId ?? null,
      input.movedChildren ? JSON.stringify(input.movedChildren) : null,
      input.occurredAt,
    ],
    maxRows: 1,
  });
  return serializeEvent(rows[0]!);
}

/** Resolve fractional position + parent for placing/moving a block inside `containerId`. */
async function computeContainerPosition(
  tx: DatabaseTransaction,
  input: {
    spaceId: string;
    containerId: string;
    excludeBlockId?: string;
    afterBlockId?: string;
    underBlockId?: string;
  },
): Promise<{ position: string; parentBlockId: string | null; localSequence: number; targetKind: "after" | "under" | null; targetBlockId: string | null }> {
  if (input.afterBlockId && input.underBlockId) {
    throw new BlockPlacementError("invalid_request", 400, "Specify at most one of afterBlockId or underBlockId");
  }
  const seqRow = (
    await tx.query<QueryResultRow & { next_seq: string | number; max_pos: string | null }>({
      name: "block_placement_container_tail_v1",
      text: `SELECT COALESCE(MAX(local_sequence), 0) + 1 AS next_seq,
          MAX(position) FILTER (WHERE removed_at IS NULL AND ($3::text IS NULL OR block_id <> $3)) AS max_pos
        FROM data.container_blocks
        WHERE space_id = $1 AND container_id = $2`,
      values: [input.spaceId, input.containerId, input.excludeBlockId ?? null],
      maxRows: 1,
    })
  )[0];
  const localSequence = Number(seqRow?.next_seq ?? 1);
  const mode = input.underBlockId ? "under" : input.afterBlockId ? "after" : null;
  const targetId = input.underBlockId ?? input.afterBlockId ?? null;

  if (!mode || !targetId) {
    const tailPos = defaultMessagePosition(localSequence);
    const maxPos = seqRow?.max_pos ?? null;
    const position = maxPos && maxPos >= tailPos ? `${maxPos}.5` : tailPos;
    return { position, parentBlockId: null, localSequence, targetKind: null, targetBlockId: null };
  }

  const targetRow = (
    await tx.query<QueryResultRow & { block_id: string; position: string; parent_block_id: string | null }>({
      name: "block_placement_anchor_target_v1",
      text: `SELECT block_id, position, parent_block_id
        FROM data.container_blocks
        WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL
        LIMIT 1`,
      values: [input.spaceId, input.containerId, targetId],
      maxRows: 1,
    })
  )[0];
  if (!targetRow) {
    throw new BlockPlacementError("invalid_position_target", 400, "Position target block is not active in container");
  }
  const parentBlockId = mode === "under"
    ? (targetRow.parent_block_id ?? targetRow.block_id)
    : targetRow.parent_block_id;
  const nextNeighbor = (
    await tx.query<QueryResultRow & { position: string }>({
      name: "block_placement_anchor_next_v1",
      text: `SELECT position FROM data.container_blocks
        WHERE space_id = $1 AND container_id = $2 AND removed_at IS NULL
          AND ($4::text IS NULL OR block_id <> $4)
          AND (position COLLATE "C") > ($3 COLLATE "C")
        ORDER BY position COLLATE "C" ASC, block_id COLLATE "C" ASC
        LIMIT 1`,
      values: [input.spaceId, input.containerId, targetRow.position, input.excludeBlockId ?? null],
      maxRows: 1,
    })
  )[0];
  const position = nextNeighbor
    ? messagePositionBetween(targetRow.position, nextNeighbor.position).position
    : (defaultMessagePosition(localSequence) > targetRow.position
        ? defaultMessagePosition(localSequence)
        : `${targetRow.position}.5`);
  return { position, parentBlockId, localSequence, targetKind: mode, targetBlockId: targetId };
}

const JOINED_PLACED_BLOCK_SELECT = `SELECT cb.*,
  m.container_kind AS block_container_kind,
  m.block_kind,
  m.entity_version,
  m.content_hash,
  m.payload_bundle_base64,
  m.preview_json,
  m.author_kind,
  m.author_id,
  m.edited_at,
  m.recalled_at,
  (SELECT br.body FROM data.block_revisions br
   WHERE br.space_id = m.space_id AND br.block_id = m.message_id AND br.revision = m.entity_version
   LIMIT 1) AS head_revision_body
FROM data.container_blocks cb
JOIN data.messages m
  ON m.space_id = cb.space_id AND m.message_id = cb.block_id`;

async function upsertContainerBlockPlacement(
  tx: DatabaseTransaction,
  input: {
    spaceId: string;
    containerId: string;
    blockId: string;
    containerKind: ContainerKind;
    homeContainerId: string;
    position: string;
    parentBlockId: string | null;
    role: ContainerBlockRole;
    localSequence: number;
    headingSlug: string | null;
    now: string;
  },
): Promise<PlacementRow> {
  const rows = await tx.query<PlacementRow>({
    name: "block_placement_upsert_v1",
    text: `INSERT INTO data.container_blocks (
        space_id, container_id, block_id, container_kind, home_container_id,
        position, parent_block_id, role, local_sequence, heading_slug,
        placed_at, updated_at, removed_at
      )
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
      input.spaceId,
      input.containerId,
      input.blockId,
      input.containerKind,
      input.homeContainerId,
      input.position,
      input.parentBlockId,
      input.role,
      input.localSequence,
      input.headingSlug,
      input.now,
    ],
    maxRows: 1,
  });
  return rows[0]!;
}

async function lockActiveContainerPlacement(
  tx: DatabaseTransaction,
  spaceId: string,
  containerId: string,
  blockId: string,
): Promise<PlacementRow> {
  const existing = (
    await tx.query<PlacementRow>({
      name: "block_placement_lock_active_v1",
      text: `SELECT * FROM data.container_blocks
        WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL
        FOR UPDATE`,
      values: [spaceId, containerId, blockId],
      maxRows: 1,
    })
  )[0];
  if (!existing) {
    throw new BlockPlacementError("block_placement_not_found", 404, "Block placement not found");
  }
  return existing;
}

/** Allocate the next monotonic `timeline_sequence` when transferring home into a Container. */
async function allocateHomeTimelineSequence(
  tx: DatabaseTransaction,
  spaceId: string,
  targetContainerId: string,
  targetContainerKind: ContainerKind,
  now: string,
): Promise<number> {
  if (targetContainerKind === "channel") {
    const seqRows = await tx.query<QueryResultRow & { seq: string | number }>({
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
      maxRows: 1,
    });
    return Number(seqRows[0]!.seq);
  }
  await tx.query({
    name: "block_placement_lock_page_seq_v1",
    text: "SELECT page_id FROM data.pages WHERE space_id = $1 AND page_id = $2 FOR UPDATE",
    values: [spaceId, targetContainerId],
    maxRows: 1,
  });
  const maxRow = (
    await tx.query<QueryResultRow & { next_seq: string | number }>({
      name: "block_placement_alloc_page_seq_v1",
      text: `SELECT COALESCE(MAX(timeline_sequence), 0) + 1 AS next_seq
        FROM data.messages
        WHERE space_id = $1 AND channel_id = $2`,
      values: [spaceId, targetContainerId],
      maxRows: 1,
    })
  )[0];
  return Number(maxRow?.next_seq ?? 1);
}

export class PostgresBlockPlacementRepository {
  constructor(private readonly database: AuthorityDatabase) {
    if (database.cacheMode !== "disabled") {
      throw new BlockPlacementError("cached_authority_forbidden", 500);
    }
  }

  private inSpace<T>(
    requestId: string,
    operation: string,
    spaceId: string,
    callback: (tx: DatabaseTransaction) => Promise<T>,
  ): Promise<T> {
    return inActiveSpace(this.database, { requestId, operation, spaceId }, BlockPlacementError, callback);
  }

  private readInSpace<T>(
    requestId: string,
    operation: string,
    spaceId: string,
    callback: (tx: DatabaseTransaction) => Promise<T>,
  ): Promise<T> {
    return readInActiveSpace(this.database, { requestId, operation, spaceId }, BlockPlacementError, callback);
  }

  private async loadBlockForUpdate(
    tx: DatabaseTransaction,
    spaceId: string,
    blockId: string,
  ): Promise<BlockEntityRow> {
    const row = (
      await tx.query<BlockEntityRow>({
        name: "block_placement_load_block_for_update_v1",
        text: `SELECT m.space_id, m.message_id, m.channel_id, m.timeline_sequence,
            m.entity_version, m.content_hash, m.payload_bundle_base64, m.preview_json,
            m.author_kind, m.author_id, m.container_kind, m.block_kind, m.home_container_id,
            m.position, m.parent_message_id, m.created_at, m.updated_at,
            m.edited_at, m.recalled_at, m.deleted_at,
            (SELECT br.body FROM data.block_revisions br
             WHERE br.space_id = m.space_id AND br.block_id = m.message_id AND br.revision = m.entity_version
             LIMIT 1) AS head_revision_body
          FROM data.messages m
          WHERE m.space_id = $1 AND m.message_id = $2 AND m.deleted_at IS NULL
          FOR UPDATE OF m`,
        values: [spaceId, blockId],
        maxRows: 1,
      })
    )[0];
    if (!row) throw new BlockPlacementError("block_not_found", 404, "Block not found");
    return row;
  }

  /**
   * Place an existing block into `targetContainerId` without copying content.
   * Requires read permission on `home_container_id` + write permission on
   * `targetContainerId` (§2.2). Enforces the 32 non-home placement cap.
   * Never mutates `data.delivery_cursors`.
   */
  async placeBlock(input: {
    requestId: string;
    spaceId: string;
    principal: BlockPlacementPrincipal;
    blockId: string;
    targetContainerId: string;
    role?: ContainerBlockRole;
    afterBlockId?: string;
    underBlockId?: string;
    headingSlug?: string | null;
    now?: string;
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
      const accessMap = await resolveContainersAccess(
        tx, spaceId, input.principal, [homeContainerId, targetContainerId], true,
      );
      const homeAccess = accessMap.get(homeContainerId);
      const targetAccess = accessMap.get(targetContainerId);

      // Fail closed: hide unreadable private blocks as 404.
      if (!homeAccess || !homeAccess.canRead) {
        throw new BlockPlacementError("block_not_found", 404, "Block not found");
      }
      if (!targetAccess || !targetAccess.canRead) {
        throw new BlockPlacementError("container_not_found", 404, "Target container not found");
      }
      if (!targetAccess.canWrite) {
        throw new BlockPlacementError("container_write_forbidden", 403, "Write permission on target container is required");
      }

      const role = normalizeRole(input.role, targetAccess.containerKind);
      const headingSlug = typeof input.headingSlug === "string" && input.headingSlug.trim()
        ? input.headingSlug.trim().slice(0, 200)
        : null;

      // Enforce hard ceiling of 32 simultaneous non-home cross-container placements.
      if (targetContainerId !== homeContainerId) {
        const capRow = (
          await tx.query<QueryResultRow & { active_count: number; already_active: boolean }>({
            name: "block_placement_cap_check_v1",
            text: `SELECT COUNT(*)::int AS active_count,
                COALESCE(BOOL_OR(container_id = $3), false) AS already_active
              FROM data.container_blocks
              WHERE space_id = $1 AND block_id = $2
                AND removed_at IS NULL AND container_id <> home_container_id`,
            values: [spaceId, blockId, targetContainerId],
            maxRows: 1,
          })
        )[0];
        if (!capRow?.already_active && Number(capRow?.active_count ?? 0) >= MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS) {
          throw new BlockPlacementError(
            "block_placement_limit_exceeded",
            409,
            `A block can be placed in at most ${MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS} non-home containers`,
            { limit: MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS },
          );
        }
      }

      const pos = await computeContainerPosition(tx, {
        spaceId,
        containerId: targetContainerId,
        excludeBlockId: blockId,
        afterBlockId: input.afterBlockId,
        underBlockId: input.underBlockId,
      });

      const placementRow = await upsertContainerBlockPlacement(tx, {
        spaceId,
        containerId: targetContainerId,
        blockId,
        containerKind: targetAccess.containerKind,
        homeContainerId,
        position: pos.position,
        parentBlockId: pos.parentBlockId,
        role,
        localSequence: pos.localSequence,
        headingSlug,
        now,
      });

      const event = await insertPlacementEvent(tx, {
        spaceId,
        containerId: targetContainerId,
        containerKind: targetAccess.containerKind,
        blockId,
        eventKind: "place",
        actorKind,
        actorId,
        toPosition: pos.position,
        toParentBlockId: pos.parentBlockId,
        targetKind: pos.targetKind,
        targetBlockId: pos.targetBlockId,
        occurredAt: now,
      });

      return { placement: serializePlacement(placementRow), event };
    });
  }

  private withActivePlacementWrite<T>(
    operation: string,
    input: {
      requestId: string;
      spaceId: string;
      principal: BlockPlacementPrincipal;
      containerId: string;
      blockId: string;
      now?: string;
    },
    callback: (ctx: {
      tx: DatabaseTransaction;
      spaceId: string;
      containerId: string;
      blockId: string;
      now: string;
      actorKind: "user" | "agent" | "system";
      actorId: string;
      access: ContainerAccess;
      existing: PlacementRow;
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

  /**
   * Remove a block's placement from `containerId` (soft-marks `removed_at`).
   * Requires ONLY write permission on `containerId` (§2.2); never modifies
   * block content, other placements, or `data.delivery_cursors`.
   */
  async unplaceBlock(input: {
    requestId: string;
    spaceId: string;
    principal: BlockPlacementPrincipal;
    containerId: string;
    blockId: string;
    now?: string;
  }): Promise<{ placement: ContainerBlockPlacement; event: ContainerBlockEventRecord }> {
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

        const updated = (
          await tx.query<PlacementRow>({
            name: "block_placement_mark_removed_v1",
            text: `UPDATE data.container_blocks
              SET removed_at = $4::timestamptz, updated_at = $4::timestamptz
              WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL
              RETURNING *`,
            values: [spaceId, containerId, blockId, now],
            maxRows: 1,
          })
        )[0]!;

        const event = await insertPlacementEvent(tx, {
          spaceId,
          containerId,
          containerKind: access.containerKind,
          blockId,
          eventKind: "remove",
          actorKind,
          actorId,
          fromPosition: existing.position,
          fromParentBlockId: existing.parent_block_id,
          occurredAt: now,
        });

        return { placement: serializePlacement(updated), event };
      },
    );
  }

  /**
   * Reorder / reposition a placed block within `containerId`.
   * Requires ONLY write permission on `containerId` (§2.2) — a writer on B who
   * lacks write permission on `home_container_id` can still move it in B.
   */
  async movePlacedBlock(input: {
    requestId: string;
    spaceId: string;
    principal: BlockPlacementPrincipal;
    containerId: string;
    blockId: string;
    afterBlockId?: string;
    underBlockId?: string;
    role?: ContainerBlockRole;
    now?: string;
  }): Promise<{ placement: ContainerBlockPlacement; event: ContainerBlockEventRecord }> {
    return this.withActivePlacementWrite(
      "block.placement.move",
      input,
      async ({ tx, spaceId, containerId, blockId, now, actorKind, actorId, access, existing }) => {
        const pos = await computeContainerPosition(tx, {
          spaceId,
          containerId,
          excludeBlockId: blockId,
          afterBlockId: input.afterBlockId,
          underBlockId: input.underBlockId,
        });
        const nextRole = input.role !== undefined
          ? normalizeRole(input.role, access.containerKind)
          : (existing.role as ContainerBlockRole);

        const updated = (
          await tx.query<PlacementRow>({
            name: "block_placement_move_update_v1",
            text: `UPDATE data.container_blocks
              SET position = $4, parent_block_id = $5, role = $6, updated_at = $7::timestamptz
              WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL
              RETURNING *`,
            values: [spaceId, containerId, blockId, pos.position, pos.parentBlockId, nextRole, now],
            maxRows: 1,
          })
        )[0]!;

        const event = await insertPlacementEvent(tx, {
          spaceId,
          containerId,
          containerKind: access.containerKind,
          blockId,
          eventKind: "move",
          actorKind,
          actorId,
          fromPosition: existing.position,
          fromParentBlockId: existing.parent_block_id,
          toPosition: pos.position,
          toParentBlockId: pos.parentBlockId,
          targetKind: pos.targetKind,
          targetBlockId: pos.targetBlockId,
          occurredAt: now,
        });

        return { placement: serializePlacement(updated), event };
      },
    );
  }

  /**
   * Transfer a block's authoritative `home_container_id` from old home A to
   * new home B (§2.2). Requires write permission on BOTH A and B; if moving
   * from A to B widens the access surface, requires an admin of A (human Space
   * owner/admin) AND explicit `confirmExposureWidening: true`.
   */
  async transferHome(input: {
    requestId: string;
    spaceId: string;
    principal: BlockPlacementPrincipal;
    blockId: string;
    targetContainerId: string;
    confirmExposureWidening?: boolean;
    keepInOldHome?: boolean;
    role?: ContainerBlockRole;
    afterBlockId?: string;
    underBlockId?: string;
    now?: string;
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

      const accessMap = await resolveContainersAccess(
        tx, spaceId, input.principal, [oldHomeId, targetContainerId], true,
      );
      const oldHomeAccess = accessMap.get(oldHomeId);
      const newHomeAccess = accessMap.get(targetContainerId);

      if (!oldHomeAccess || !oldHomeAccess.canRead) {
        throw new BlockPlacementError("block_not_found", 404, "Block not found");
      }
      if (!oldHomeAccess.canWrite) {
        throw new BlockPlacementError("home_write_forbidden", 403, "Write permission on current home container is required");
      }
      if (!newHomeAccess || !newHomeAccess.canRead) {
        throw new BlockPlacementError("container_not_found", 404, "Target home container not found");
      }
      if (!newHomeAccess.canWrite) {
        throw new BlockPlacementError("target_write_forbidden", 403, "Write permission on target home container is required");
      }

      if (targetContainerId === oldHomeId) {
        return {
          blockId,
          transferred: false,
          oldHomeContainerId: oldHomeId,
          oldHomeContainerKind: oldHomeKind,
          newHomeContainerId: oldHomeId,
          newHomeContainerKind: oldHomeKind,
          widensExposure: false,
          placement: null,
          event: null,
        };
      }

      const [fromExposure, toExposure] = await Promise.all([
        loadContainerExposureProfile(tx, spaceId, oldHomeId, oldHomeKind),
        loadContainerExposureProfile(tx, spaceId, targetContainerId, newHomeAccess.containerKind),
      ]);
      const widening = doesTransferWidenExposure(fromExposure, toExposure);
      if (widening.widens) {
        if (!oldHomeAccess.isAdmin) {
          throw new BlockPlacementError(
            "transfer_home_admin_required",
            403,
            "Transferring this block to a wider-access container requires confirmation by a home container admin",
            { widensExposure: true, reason: widening.reason, fromLevel: fromExposure.level, toLevel: toExposure.level },
          );
        }
        if (input.confirmExposureWidening !== true) {
          throw new BlockPlacementError(
            "transfer_home_confirmation_required",
            409,
            "Transferring this block widens its access surface; pass confirmExposureWidening: true to confirm",
            { widensExposure: true, reason: widening.reason, fromLevel: fromExposure.level, toLevel: toExposure.level },
          );
        }
      }

      // Check cross-container cap if old home stays as a non-home placement.
      if (keepInOldHome) {
        const capRow = (
          await tx.query<QueryResultRow & { active_count: number; target_was_non_home: boolean; old_has_row: boolean }>({
            name: "block_placement_transfer_cap_check_v1",
            text: `SELECT
                COUNT(*) FILTER (WHERE removed_at IS NULL AND container_id <> $4)::int AS active_count,
                COALESCE(BOOL_OR(removed_at IS NULL AND container_id = $4), false) AS target_was_non_home,
                COALESCE(BOOL_OR(removed_at IS NULL AND container_id = $3), false) AS old_has_row
              FROM data.container_blocks
              WHERE space_id = $1 AND block_id = $2`,
            values: [spaceId, blockId, oldHomeId, targetContainerId],
            maxRows: 1,
          })
        )[0];
        // Projected non-home active count after transfer: all active placements except target, plus oldHome if not already counted.
        const projectedNonHome = Number(capRow?.active_count ?? 0) + (capRow?.old_has_row ? 0 : 1);
        if (projectedNonHome > MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS) {
          throw new BlockPlacementError(
            "block_placement_limit_exceeded",
            409,
            `Transferring home while keeping old placement exceeds the ${MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS}-placement cap`,
            { limit: MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS },
          );
        }
      }

      // Ensure old home placement is preserved (or removed if keepInOldHome === false).
      if (keepInOldHome) {
        const oldPos = block.position && block.position.length > 0
          ? block.position
          : defaultMessagePosition(Number(block.timeline_sequence));
        const oldSeq = await computeContainerPosition(tx, {
          spaceId,
          containerId: oldHomeId,
          excludeBlockId: blockId,
        });
        await tx.query({
          name: "block_placement_preserve_old_home_v1",
          text: `INSERT INTO data.container_blocks (
              space_id, container_id, block_id, container_kind, home_container_id,
              position, parent_block_id, role, local_sequence, heading_slug,
              placed_at, updated_at, removed_at
            )
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NULL,$10::timestamptz,$10::timestamptz,NULL)
            ON CONFLICT (space_id, container_id, block_id) DO UPDATE
              SET home_container_id = EXCLUDED.home_container_id,
                  updated_at = EXCLUDED.updated_at,
                  removed_at = NULL`,
          values: [
            spaceId,
            oldHomeId,
            blockId,
            oldHomeKind,
            targetContainerId,
            oldPos,
            block.parent_message_id,
            oldHomeKind === "page" ? "body" : "stream",
            oldSeq.localSequence,
            now,
          ],
          maxRows: 0,
        });
      } else {
        await tx.query({
          name: "block_placement_remove_old_home_v1",
          text: `UPDATE data.container_blocks
            SET removed_at = $4::timestamptz, updated_at = $4::timestamptz
            WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL`,
          values: [spaceId, oldHomeId, blockId, now],
          maxRows: 0,
        });
      }

      // Upsert active placement in new home container.
      const newPos = await computeContainerPosition(tx, {
        spaceId,
        containerId: targetContainerId,
        excludeBlockId: blockId,
        afterBlockId: input.afterBlockId,
        underBlockId: input.underBlockId,
      });
      const role = normalizeRole(input.role, newHomeAccess.containerKind);
      const newPlacementRow = await upsertContainerBlockPlacement(tx, {
        spaceId,
        containerId: targetContainerId,
        blockId,
        containerKind: newHomeAccess.containerKind,
        homeContainerId: targetContainerId,
        position: newPos.position,
        parentBlockId: newPos.parentBlockId,
        role,
        localSequence: newPos.localSequence,
        headingSlug: null,
        now,
      });

      // Sync home_container_id across every placement row for this block.
      await tx.query({
        name: "block_placement_sync_home_v1",
        text: `UPDATE data.container_blocks
          SET home_container_id = $3, updated_at = $4::timestamptz
          WHERE space_id = $1 AND block_id = $2`,
        values: [spaceId, blockId, targetContainerId, now],
        maxRows: 0,
      });

      // Maintain invariant: `data.messages.channel_id === home_container_id` so
      // legacy Channel-only queries never bypass joint permission checks.
      const nextSequence = await allocateHomeTimelineSequence(
        tx, spaceId, targetContainerId, newHomeAccess.containerKind, now,
      );
      await tx.query({
        name: "block_placement_transfer_message_home_v1",
        text: `UPDATE data.messages
          SET channel_id = $3,
              container_kind = $4,
              home_container_id = $3,
              timeline_sequence = $5,
              updated_at = $6::timestamptz
          WHERE space_id = $1 AND message_id = $2`,
        values: [spaceId, blockId, targetContainerId, newHomeAccess.containerKind, nextSequence, now],
        maxRows: 0,
      });

      const transferredBody = extractBodyText(block);
      const transferAuthorKind: "user" | "agent" | "app" | "system" =
        block.author_kind === "agent" || block.author_kind === "app" || block.author_kind === "system"
          ? block.author_kind
          : "user";
      const transferActorRef: BlockActorRef = {
        kind: actor.actorKind,
        id: actor.actorId,
        ...((input.principal.kind === "user" || input.principal.kind === "agent") && input.principal.label
          ? { label: input.principal.label.slice(0, 200) }
          : {}),
      };

      // Keep unified `channel_document_blocks` and `channel_content_counters`/`channel_documents`
      // synchronized across home transfers.
      if (oldHomeKind === "channel") {
        await tx.query({
          name: "block_placement_transfer_delete_old_doc_block_v1",
          text: `DELETE FROM data.channel_document_blocks
            WHERE space_id = $1 AND channel_id = $2 AND block_id = $3`,
          values: [spaceId, oldHomeId, blockId],
          maxRows: 0,
        });
        await bumpChannelContentRevision(tx, {
          name: "block_placement_transfer_old_channel_rev_v1",
          spaceId,
          channelId: oldHomeId,
          delta: 1,
          now,
        });
      }
      if (newHomeAccess.containerKind === "channel") {
        await syncChannelDocumentBlockInTx(tx, {
          spaceId,
          channelId: targetContainerId,
          blockId,
          position: newPos.position,
          legacySequence: nextSequence,
          blockKind: normalizeBlockKind(block.block_kind, "channel"),
          body: transferredBody,
          entityVersion: Number(block.entity_version),
          authorKind: transferAuthorKind,
          authorId: block.author_id,
          archivedAt: null,
          now,
        });
        await bumpChannelContentRevision(tx, {
          name: "block_placement_transfer_new_channel_rev_v1",
          spaceId,
          channelId: targetContainerId,
          delta: 1,
          now,
        });
      }
      // Keep `data.pages` / `data.page_revisions` / `crdt_state` aligned when transferring
      // into or out of a Page home.
      if (newHomeAccess.containerKind === "page") {
        // Ensure a matching `block_revisions` row exists at `entity_version` so
        // `readActivePageBlocks` includes the newly homed block immediately.
        await tx.query({
          name: "block_placement_transfer_seed_block_revision_v1",
          text: `INSERT INTO data.block_revisions (
              space_id, block_id, revision, kind, body, payload_bundle_base64,
              content_hash, based_on_revision, authors_json, source_container_id,
              source_execution_id, created_at, updated_at
            )
            VALUES ($1,$2,$3,'create',$4,$5,$6,NULL,$7::jsonb,$8,NULL,$9::timestamptz,$9::timestamptz)
            ON CONFLICT (space_id, block_id, revision) DO NOTHING`,
          values: [
            spaceId,
            blockId,
            Number(block.entity_version),
            transferredBody,
            block.payload_bundle_base64,
            block.content_hash,
            JSON.stringify([{ kind: transferAuthorKind, id: block.author_id }]),
            targetContainerId,
            now,
          ],
          maxRows: 0,
        });
        await this.syncHomePageRevisionInTx(tx, {
          spaceId,
          pageId: targetContainerId,
          actor: transferActorRef,
          now,
        });
      }
      if (oldHomeKind === "page" && !keepInOldHome) {
        await this.syncHomePageRevisionInTx(tx, {
          spaceId,
          pageId: oldHomeId,
          actor: transferActorRef,
          now,
        });
      }

      const event = await insertPlacementEvent(tx, {
        spaceId,
        containerId: targetContainerId,
        containerKind: newHomeAccess.containerKind,
        blockId,
        eventKind: "place",
        actorKind: actor.actorKind,
        actorId: actor.actorId,
        toPosition: newPos.position,
        toParentBlockId: newPos.parentBlockId,
        targetKind: newPos.targetKind,
        targetBlockId: newPos.targetBlockId,
        occurredAt: now,
      });

      return {
        blockId,
        transferred: true,
        oldHomeContainerId: oldHomeId,
        oldHomeContainerKind: oldHomeKind,
        newHomeContainerId: targetContainerId,
        newHomeContainerKind: newHomeAccess.containerKind,
        widensExposure: widening.widens,
        placement: serializePlacement(newPlacementRow),
        event,
      };
    });
  }

  /**
   * Edit a placed block's content from any viewing container `containerId`.
   * Enforces §2.2:
   *   - Caller must be able to read `containerId` AND write `home_container_id`;
   *   - `block_kind = 'turn'` may only be edited by its original author;
   *   - When `home_container_id` is a Page with `agent_suggest_only = true`,
   *     an Agent edit writes `data.block_revisions` with `kind = 'suggestion'`
   *     instead of advancing `entity_version`.
   */
  async editPlacedBlockContent(input: {
    requestId: string;
    spaceId: string;
    principal: BlockPlacementPrincipal;
    containerId: string;
    blockId: string;
    body: string;
    payloadBundleBase64?: string | null;
    expectedVersion?: number;
    sourceExecutionId?: string | null;
    now?: string;
  }): Promise<EditPlacedBlockResult> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const containerId = bounded(input.containerId, "containerId");
    const blockId = bounded(input.blockId, "blockId");
    if (typeof input.body !== "string" || utf8ByteLength(input.body) > PAGE_BODY_SAFETY_MAX_BYTES) {
      throw new BlockPlacementError("invalid_request", 400, `Block body is invalid or exceeds ${PAGE_BODY_SAFETY_MAX_MIB} MiB`);
    }
    const now = input.now ?? new Date().toISOString();
    const { actorKind, actorId } = actorRefForEvent(input.principal);

    return this.inSpace(bounded(input.requestId, "requestId"), "block.placement.edit_content", spaceId, async (tx) => {
      const block = await this.loadBlockForUpdate(tx, spaceId, blockId);
      const homeContainerId = block.home_container_id ?? block.channel_id;
      const homeContainerKind = normalizeContainerKind(block.container_kind);

      const accessMap = await resolveContainersAccess(
        tx, spaceId, input.principal, [containerId, homeContainerId], true,
      );
      const viewAccess = accessMap.get(containerId);
      const homeAccess = accessMap.get(homeContainerId);

      if (!viewAccess || !viewAccess.canRead) {
        throw new BlockPlacementError("container_not_found", 404, "Container not found");
      }
      if (!homeAccess || !homeAccess.canRead) {
        throw new BlockPlacementError("block_not_found", 404, "Block not found");
      }

      // Verify block is actually present in `containerId` (either home or active placement).
      if (containerId !== homeContainerId) {
        const present = await tx.query<QueryResultRow & { present: number }>({
          name: "block_placement_check_member_v1",
          text: `SELECT 1 AS present FROM data.container_blocks
            WHERE space_id = $1 AND container_id = $2 AND block_id = $3 AND removed_at IS NULL
            LIMIT 1`,
          values: [spaceId, containerId, blockId],
          maxRows: 1,
        });
        if (present.length === 0) {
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
          "block_turn_author_only",
          403,
          "Only the original author may edit a dialogue turn block",
        );
      }

      const currentVersion = Number(block.entity_version);
      if (input.expectedVersion !== undefined && input.expectedVersion !== currentVersion) {
        throw new BlockPlacementError(
          "block_version_conflict",
          409,
          "Block version changed since you read it",
          { currentVersion },
        );
      }

      const contentHash = await sha256Hex(input.body);
      const actorLabel = (input.principal.kind === "user" || input.principal.kind === "agent") && input.principal.label
        ? input.principal.label.slice(0, 200)
        : undefined;
      const actorRef: BlockActorRef = {
        kind: actorKind,
        id: actorId,
        ...(actorLabel ? { label: actorLabel } : {}),
        ...(input.principal.kind === "agent" && homeAccess.memberUserId
          ? { ownerUserId: homeAccess.memberUserId }
          : {}),
      };

      // §2.2: If home container is a Page with `agent_suggest_only = true`, Agent edits
      // from ANY container land as `kind = 'suggestion'` without advancing head version.
      if (input.principal.kind === "agent" && homeContainerKind === "page" && homeAccess.agentSuggestOnly) {
        const revRow = (
          await tx.query<QueryResultRow & { next_rev: string | number }>({
            name: "block_placement_next_suggestion_rev_v1",
            text: `SELECT GREATEST($3::bigint, COALESCE(MAX(revision), 0)) + 1 AS next_rev
              FROM data.block_revisions
              WHERE space_id = $1 AND block_id = $2`,
            values: [spaceId, blockId, currentVersion],
            maxRows: 1,
          })
        )[0];
        const suggestionRevision = Number(revRow?.next_rev ?? currentVersion + 1);
        await tx.query({
          name: "block_placement_insert_suggestion_v1",
          text: `INSERT INTO data.block_revisions (
              space_id, block_id, revision, kind, body, payload_bundle_base64,
              content_hash, based_on_revision, authors_json, source_container_id,
              source_execution_id, created_at, updated_at
            )
            VALUES ($1,$2,$3,'suggestion',$4,$5,$6,$7,$8::jsonb,$9,$10,$11::timestamptz,$11::timestamptz)`,
          values: [
            spaceId,
            blockId,
            suggestionRevision,
            input.body,
            input.payloadBundleBase64 ?? null,
            contentHash,
            currentVersion,
            JSON.stringify([actorRef]),
            containerId,
            input.sourceExecutionId ?? null,
            now,
          ],
          maxRows: 0,
        });
        return {
          kind: "suggestion",
          blockId,
          homeContainerId,
          homeContainerKind,
          entityVersion: currentVersion,
          revision: suggestionRevision,
          contentHash,
          body: input.body,
          updatedAt: now,
          nonHomeTargets: [],
        };
      }

      const nextVersion = currentVersion + 1;
      const previousBody = extractBodyText(block);
      const nextPayloadBundle = input.payloadBundleBase64 !== undefined
        ? input.payloadBundleBase64
        : block.payload_bundle_base64;

      await tx.query({
        name: "block_placement_update_message_content_v1",
        text: `UPDATE data.messages
          SET entity_version = $3,
              content_hash = $4,
              body_hash = $4,
              payload_ref = 'inline:' || $4,
              payload_bundle_base64 = $5,
              preview_json = jsonb_build_object('bodyPreview', left($6::text, 500)),
              edited_at = $7::timestamptz,
              updated_at = $7::timestamptz
          WHERE space_id = $1 AND message_id = $2`,
        values: [spaceId, blockId, nextVersion, contentHash, nextPayloadBundle, input.body, now],
        maxRows: 0,
      });

      const revOutcome = await recordBlockRevisionMutation(tx, {
        spaceId,
        blockId,
        sourceContainerId: containerId,
        previousVersion: currentVersion,
        nextVersion,
        kind: "edit",
        previousAuthor: {
          kind: (block.author_kind === "agent" || block.author_kind === "app" || block.author_kind === "system")
            ? block.author_kind
            : "user",
          id: block.author_id,
        },
        previousCreatedAt: iso(block.created_at),
        previousSnapshot: {
          body: previousBody,
          payloadBundleBase64: block.payload_bundle_base64,
          contentHash: block.content_hash,
        },
        nextSnapshot: {
          body: input.body,
          payloadBundleBase64: nextPayloadBundle,
          contentHash,
        },
        actor: actorRef,
        sourceExecutionId: input.sourceExecutionId ?? null,
        blockKind,
        occurredAt: now,
      });

      // Keep `data.pages.head_revision`, `data.page_revisions`, `crdt_state`, and
      // anchored page comments consistent with `data.messages` in the same tx.
      if (homeContainerKind === "page") {
        await this.syncHomePageRevisionInTx(tx, {
          spaceId,
          pageId: homeContainerId,
          actor: actorRef,
          now,
        });
      } else {
        await syncChannelDocumentBlockInTx(tx, {
          spaceId,
          channelId: homeContainerId,
          blockId,
          position: block.position && block.position.length > 0
            ? block.position
            : defaultMessagePosition(Number(block.timeline_sequence)),
          legacySequence: Number(block.timeline_sequence),
          blockKind,
          body: input.body,
          entityVersion: nextVersion,
          authorKind: (block.author_kind === "agent" || block.author_kind === "app" || block.author_kind === "system")
            ? block.author_kind
            : "user",
          authorId: block.author_id,
          archivedAt: null,
          now,
        });
        await bumpChannelContentRevision(tx, {
          name: "block_placement_edit_channel_rev_v1",
          spaceId,
          channelId: homeContainerId,
          delta: 1,
          now,
        });
      }

      const nonHomeRows = await tx.query<QueryResultRow & { container_id: string; container_kind: string }>({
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
        kind: "edit",
        blockId,
        homeContainerId,
        homeContainerKind,
        entityVersion: nextVersion,
        revision: revOutcome.revision,
        contentHash,
        body: input.body,
        previousBody,
        updatedAt: now,
        nonHomeTargets: nonHomeRows.map((row) => ({
          containerId: row.container_id,
          containerKind: normalizeContainerKind(row.container_kind),
        })),
      };
    });
  }

  /**
   * List active placed blocks in `containerId`, enforcing §2.2 joint fail-closed
   * read permission (`canRead(containerId) && canRead(home_container_id)`) for
   * all 5 subjects (`user`, `agent`, `guest`, `public`).
   */
  async listContainerBlocks(input: {
    requestId: string;
    spaceId: string;
    principal: BlockPlacementPrincipal;
    containerId: string;
    order?: "position" | "sequence";
    limit?: number;
  }): Promise<{ containerId: string; containerKind: ContainerKind; blocks: PlacedBlockView[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const containerId = bounded(input.containerId, "containerId");
    const limit = Math.max(1, Math.min(MAX_LIST_BLOCKS, Math.trunc(input.limit ?? 200)));
    const orderBySequence = input.order === "sequence";

    return this.readInSpace(bounded(input.requestId, "requestId"), "block.placement.list", spaceId, async (tx) => {
      const containerAccess = await requireSingleContainerAccess(tx, spaceId, input.principal, containerId, "read");

      const rows = await tx.query<JoinedPlacedBlockRow>({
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

      const homeIds = [...new Set(rows.map((r) => r.home_container_id))];
      const homeAccessMap = await resolveContainersAccess(
        tx, spaceId, input.principal, homeIds, false,
      );

      const blocks = this.projectAuthorizedBlocks(
        rows, containerAccess, homeAccessMap, input.principal,
      );
      return {
        containerId,
        containerKind: containerAccess.containerKind,
        blocks,
      };
    });
  }

  /** Read a single placed block from `containerId` (joint fail-closed check). */
  async readContainerBlock(input: {
    requestId: string;
    spaceId: string;
    principal: BlockPlacementPrincipal;
    containerId: string;
    blockId: string;
  }): Promise<{ block: PlacedBlockView }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const containerId = bounded(input.containerId, "containerId");
    const blockId = bounded(input.blockId, "blockId");

    return this.readInSpace(bounded(input.requestId, "requestId"), "block.placement.read", spaceId, async (tx) => {
      const containerAccess = await requireSingleContainerAccess(tx, spaceId, input.principal, containerId, "read");

      const rows = await tx.query<JoinedPlacedBlockRow>({
        name: "block_placement_read_one_v1",
        text: `${JOINED_PLACED_BLOCK_SELECT}
          WHERE cb.space_id = $1 AND cb.container_id = $2 AND cb.block_id = $3
            AND cb.removed_at IS NULL AND m.deleted_at IS NULL
          LIMIT 1`,
        values: [spaceId, containerId, blockId],
        maxRows: 1,
      });
      if (rows.length === 0) {
        throw new BlockPlacementError("block_not_found", 404, "Block not found");
      }
      const homeAccessMap = await resolveContainersAccess(
        tx, spaceId, input.principal, [rows[0]!.home_container_id], false,
      );
      const projected = this.projectAuthorizedBlocks(
        rows, containerAccess, homeAccessMap, input.principal,
      );
      if (projected.length === 0) {
        throw new BlockPlacementError("block_not_found", 404, "Block not found");
      }
      return { block: projected[0]! };
    });
  }

  /**
   * Search placed blocks inside `containerId` with joint fail-closed filtering
   * (`canRead(containerId) && canRead(home_container_id)`).
   */
  async searchContainerBlocks(input: {
    requestId: string;
    spaceId: string;
    principal: BlockPlacementPrincipal;
    containerId: string;
    query: string;
    limit?: number;
  }): Promise<{ blocks: PlacedBlockView[] }> {
    const terms = input.query
      .trim()
      .toLowerCase()
      .split(/\s+/u)
      .filter(Boolean)
      .slice(0, MAX_SEARCH_TERMS);
    if (terms.length === 0) return { blocks: [] };
    const { blocks } = await this.listContainerBlocks({
      requestId: input.requestId,
      spaceId: input.spaceId,
      principal: input.principal,
      containerId: input.containerId,
      limit: MAX_LIST_BLOCKS,
    });
    const limit = Math.max(1, Math.min(100, Math.trunc(input.limit ?? 50)));
    return {
      blocks: blocks
        .filter((block) => {
          const hay = block.body.toLowerCase();
          return terms.every((term) => hay.includes(term));
        })
        .slice(0, limit),
    };
  }

  /** List placement audit events (`data.container_block_events`) for `containerId`. */
  async listContainerBlockEvents(input: {
    requestId: string;
    spaceId: string;
    principal: BlockPlacementPrincipal;
    containerId: string;
    blockId?: string;
    limit?: number;
  }): Promise<{ events: ContainerBlockEventRecord[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const containerId = bounded(input.containerId, "containerId");
    const limit = Math.max(1, Math.min(MAX_EVENTS_LIMIT, Math.trunc(input.limit ?? 50)));

    return this.readInSpace(bounded(input.requestId, "requestId"), "block.placement.events", spaceId, async (tx) => {
      await requireSingleContainerAccess(tx, spaceId, input.principal, containerId, "read");
      const rows = await tx.query<EventRow>({
        name: "block_placement_events_list_v1",
        text: `SELECT * FROM data.container_block_events
          WHERE space_id = $1 AND container_id = $2
            AND ($3::text IS NULL OR block_id = $3)
          ORDER BY occurred_at DESC, event_id DESC
          LIMIT $4`,
        values: [spaceId, containerId, input.blockId ? bounded(input.blockId, "blockId") : null, limit],
        maxRows: limit,
      });
      return { events: rows.map(serializeEvent) };
    });
  }

  /**
   * Resolve read-only fan-out audiences for all active non-home placements of
   * `blockId` (design §4 Risk 2).
   *
   * Security & isolation guarantees:
   *   - Bounded by `MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS` (32);
   *   - Returns ONLY Human `recipientUserIds` holding joint read access on BOTH
   *     the non-home Channel AND `home_container_id`;
   *   - NEVER returns Agent instances and NEVER writes `data.delivery_cursors`.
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

    return this.readInSpace(requestId, "block.placement.fanout", spaceId, async (tx) => {
      const placements = await tx.query<QueryResultRow & {
        container_id: string;
        container_kind: string;
        home_container_id: string;
        home_container_kind: string | null;
      }>({
        name: "block_placement_fanout_targets_v1",
        text: `SELECT cb.container_id, cb.container_kind, cb.home_container_id,
            m.container_kind AS home_container_kind
          FROM data.container_blocks cb
          JOIN data.messages m
            ON m.space_id = cb.space_id AND m.message_id = cb.block_id
          WHERE cb.space_id = $1 AND cb.block_id = $2
            AND cb.container_id <> cb.home_container_id
            AND cb.removed_at IS NULL
          ORDER BY cb.local_sequence ASC
          LIMIT ${MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS}`,
        values: [spaceId, blockId],
        maxRows: MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS,
      });
      if (placements.length === 0) return null;

      const homeContainerId = placements[0]!.home_container_id;
      const homeContainerKind = normalizeContainerKind(placements[0]!.home_container_kind);

      // Compute the exact set of Space Human userIds who can read `homeContainerId`.
      const homeReadableUsers = await loadReadableHumanUserIds(
        tx, spaceId, homeContainerId, homeContainerKind,
      );

      const targets: NonHomeBlockFanoutTarget[] = [];
      for (const row of placements) {
        const containerKind = normalizeContainerKind(row.container_kind);
        if (containerKind === "page") {
          // RelayPageSession holds connected browser sockets (and skips coWriter sockets).
          targets.push({
            containerId: row.container_id,
            containerKind: "page",
            recipientUserIds: [...homeReadableUsers],
          });
          continue;
        }
        const channelReadableUsers = await loadReadableHumanUserIds(
          tx, spaceId, row.container_id, "channel",
        );
        const jointUsers: string[] = [];
        for (const userId of channelReadableUsers) {
          if (homeReadableUsers.has(userId)) jointUsers.push(userId);
        }
        targets.push({
          containerId: row.container_id,
          containerKind: "channel",
          recipientUserIds: jointUsers,
        });
      }

      return { homeContainerId, homeContainerKind, targets };
    });
  }

  /**
   * Resolves the joint-authorized Human audience for a container placement
   * structural change (`place`, `move`, `unplace`, `transfer_home`).
   * Never returns Agent instances and never writes `data.delivery_cursors`.
   */
  async resolveContainerFanoutAudience(input: {
    requestId: string;
    spaceId: string;
    containerId: string;
    containerKind: ContainerKind;
    homeContainerId?: string;
    homeContainerKind?: ContainerKind;
  }): Promise<string[]> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const containerId = bounded(input.containerId, "containerId");
    const homeContainerId = input.homeContainerId ? bounded(input.homeContainerId, "homeContainerId") : undefined;

    return this.readInSpace(requestId, "block.placement.container_audience", spaceId, async (tx) => {
      const containerUsers = await loadReadableHumanUserIds(
        tx, spaceId, containerId, input.containerKind,
      );
      if (!homeContainerId || homeContainerId === containerId || !input.homeContainerKind) {
        return [...containerUsers];
      }
      const homeUsers = await loadReadableHumanUserIds(
        tx, spaceId, homeContainerId, input.homeContainerKind,
      );
      const joint: string[] = [];
      for (const userId of containerUsers) {
        if (homeUsers.has(userId)) joint.push(userId);
      }
      return joint;
    });
  }

  /**
   * Advances `data.pages.head_revision`, mirrors `data.page_revisions`, refreshes
   * `crdt_state`, and reanchors page comments / source spans inside the caller's
   * transaction whenever a Page-homed block mutates via `block-placement-control`.
   */
  private async syncHomePageRevisionInTx(
    tx: DatabaseTransaction,
    input: {
      spaceId: string;
      pageId: string;
      actor: BlockActorRef;
      now: string;
    },
  ): Promise<number | null> {
    const pageRows = await tx.query<QueryResultRow & {
      head_revision: string | number;
      storage_mode: string | null;
      crdt_state: Buffer | null;
    }>({
      name: "block_placement_sync_page_lock_v1",
      text: `SELECT head_revision, storage_mode, crdt_state
        FROM data.pages
        WHERE space_id = $1 AND page_id = $2
        FOR UPDATE`,
      values: [input.spaceId, input.pageId],
      maxRows: 1,
    });
    const pageRow = pageRows[0];
    if (!pageRow) return null;

    const headRevision = Number(pageRow.head_revision);
    const prevRevRows = await tx.query<QueryResultRow & { body: string } | (QueryResultRow & { body: string })>({
      name: "block_placement_sync_page_prev_rev_v1",
      text: `SELECT body FROM data.page_revisions
        WHERE space_id = $1 AND page_id = $2 AND revision = $3
        LIMIT 1`,
      values: [input.spaceId, input.pageId, headRevision],
      maxRows: 1,
    });
    const previousBody = typeof prevRevRows[0]?.body === "string" ? prevRevRows[0].body : null;

    const activeBlocks = await readActivePageBlocks(tx, input.spaceId, input.pageId);
    const nextBody = reassemblePageMarkdownFromBlocks(activeBlocks);

    const nextRevRow = (
      await tx.query<QueryResultRow & { next: string }>({
        name: "block_placement_sync_page_next_rev_v1",
        text: `SELECT (COALESCE(MAX(revision), 0) + 1)::text AS next
          FROM data.page_revisions
          WHERE space_id = $1 AND page_id = $2`,
        values: [input.spaceId, input.pageId],
        maxRows: 1,
      })
    )[0]!;
    const nextRevision = Math.max(headRevision + 1, Number(nextRevRow.next));
    const authorEntry = {
      kind: input.actor.kind === "agent" ? "agent" : "user",
      id: input.actor.id,
      label: input.actor.label ?? input.actor.id,
      ...(input.actor.ownerUserId ? { ownerUserId: input.actor.ownerUserId } : {}),
    };
    await tx.query({
      name: "block_placement_sync_page_insert_rev_v1",
      text: `INSERT INTO data.page_revisions (
          space_id, page_id, revision, body, authors_json,
          conversation_ids, kind, based_on_revision, created_at, changed_blocks, cursor_anchor_json
        )
        VALUES ($1,$2,$3,$4,$5::jsonb,'{}'::text[],'edit',$6,$7,NULL,NULL)`,
      values: [
        input.spaceId,
        input.pageId,
        nextRevision,
        nextBody,
        JSON.stringify([authorEntry]),
        headRevision,
        input.now,
      ],
      maxRows: 0,
    });

    const previousDoc = previousBody !== null ? openDocumentCrdt(previousBody, pageRow.crdt_state) : undefined;
    const document = previousDoc?.advance(nextBody) ?? openDocumentCrdt(nextBody);
    await tx.query({
      name: "block_placement_sync_page_head_v1",
      text: `UPDATE data.pages
        SET head_revision = $3,
            crdt_state = $4,
            version = version + 1,
            updated_at = $5
        WHERE space_id = $1 AND page_id = $2`,
      values: [input.spaceId, input.pageId, nextRevision, document.encode(), input.now],
      maxRows: 0,
    });

    if (previousBody !== null && previousBody !== nextBody) {
      const change = {
        spaceId: input.spaceId,
        pageId: input.pageId,
        previousBody,
        nextBody,
        document,
        previousRevision: headRevision,
        revision: nextRevision,
        now: input.now,
      };
      await reanchorPageCommentsInTx(tx, change);
      await reanchorSourceSpansInTx(tx, change);
    }

    return nextRevision;
  }

  private projectAuthorizedBlocks(
    rows: readonly JoinedPlacedBlockRow[],
    containerAccess: ContainerAccess,
    homeAccessMap: ReadonlyMap<string, ContainerAccess>,
    principal: BlockPlacementPrincipal,
  ): PlacedBlockView[] {
    const out: PlacedBlockView[] = [];
    for (const row of rows) {
      const homeAccess = homeAccessMap.get(row.home_container_id);
      // Fail-closed §2.2 joint read check: hide if home container is not readable.
      if (!homeAccess || !homeAccess.canRead) continue;

      const homeKind = normalizeContainerKind(row.block_container_kind ?? homeAccess.containerKind);
      const blockKind = normalizeBlockKind(row.block_kind, homeKind);
      const isAuthor = (principal.kind === "user" && row.author_kind === "user" && row.author_id === principal.id) ||
        (principal.kind === "agent" && row.author_kind === "agent" && row.author_id === principal.id);
      const canEditContent = homeAccess.canWrite && (blockKind !== "turn" || isAuthor);

      out.push({
        blockId: row.block_id,
        containerId: row.container_id,
        containerKind: normalizeContainerKind(row.container_kind),
        homeContainerId: row.home_container_id,
        homeContainerKind: homeKind,
        isExternalPlacement: row.home_container_id !== row.container_id,
        blockKind,
        entityVersion: Number(row.entity_version),
        contentHash: row.content_hash,
        body: extractBodyText(row),
        payloadBundleBase64: row.payload_bundle_base64,
        authorKind: (row.author_kind === "agent" || row.author_kind === "app" || row.author_kind === "system")
          ? row.author_kind
          : "user",
        authorId: row.author_id,
        position: row.position,
        parentBlockId: row.parent_block_id,
        role: row.role as ContainerBlockRole,
        localSequence: Number(row.local_sequence),
        headingSlug: row.heading_slug,
        placedAt: iso(row.placed_at),
        updatedAt: iso(row.updated_at),
        editedAt: row.edited_at ? iso(row.edited_at) : null,
        recalledAt: row.recalled_at ? iso(row.recalled_at) : null,
        canEditContent,
        canMoveOrUnplace: containerAccess.canWrite,
      });
    }
    return out;
  }
}

/**
 * Load the set of Human Space member userIds permitted to read `containerId`.
 * Used exclusively for read-only `block_updated` view fan-out; never includes
 * Agent instances.
 */
async function loadReadableHumanUserIds(
  tx: DatabaseTransaction,
  spaceId: string,
  containerId: string,
  containerKind: ContainerKind,
): Promise<Set<string>> {
  if (containerKind === "channel") {
    const rows = await tx.query<QueryResultRow & { user_id: string }>({
      name: "block_placement_channel_human_readers_v1",
      text: `SELECT m.user_id
        FROM data.space_members m
        JOIN data.channels c ON c.space_id = m.space_id AND c.channel_id = $2
        WHERE m.space_id = $1
          AND ${channelCapabilityPredicate({
            capability: "message_content_read",
            channelAlias: "c",
            principalKindSql: "'user'",
            principalIdSql: "m.user_id",
          })}
        LIMIT ${MAX_RECIPIENT_USERS}`,
      values: [spaceId, containerId],
      maxRows: MAX_RECIPIENT_USERS,
    });
    return new Set(rows.map((r) => r.user_id));
  }

  const pageCtx = await loadPageRestrictionContext(tx, spaceId, containerId);
  if (!pageCtx) return new Set();
  const { nearestRestrictedId } = pageCtx;

  if (!nearestRestrictedId) {
    const members = await tx.query<QueryResultRow & { user_id: string }>({
      name: "block_placement_open_page_human_readers_v1",
      text: `SELECT user_id FROM data.space_members WHERE space_id = $1 LIMIT ${MAX_RECIPIENT_USERS}`,
      values: [spaceId],
      maxRows: MAX_RECIPIENT_USERS,
    });
    return new Set(members.map((r) => r.user_id));
  }

  const restrictedReaders = await tx.query<QueryResultRow & { user_id: string }>({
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
    values: [spaceId, nearestRestrictedId],
    maxRows: MAX_RECIPIENT_USERS,
  });
  return new Set(restrictedReaders.map((r) => r.user_id));
}
