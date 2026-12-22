import { spaceBilling, type SpaceBillingPolicy } from "@xmatrix/billing";
import { RELAY_V2_BLOB_MAX_BYTES, RELAY_V2_BLOB_MAX_PARTS } from "@xmatrix/protocol/relay-v2/message-attachment";
import { ControlError } from "./control-error.js";
import { storedIso } from "./stored-values.js";
import { requireAgentChannelAccess, type AgentChannelRunProof } from "./agent-channel-access.js";
import { initialMessageSource } from "./runtime-initial-input.js";
import {
  CHANNEL_MEDIA_OWNER_KIND, channelMediaRefId, channelVisibilityScope, COMMAND_RESULT_ANNOTATION_NAMESPACE, lowercaseHex,
  immutableContentObjectKey, pageMediaRefId, PAGE_MEDIA_OWNER_KIND, parseRestrictedChannelContentScope, restrictedChannelContentScope,
  uploadScopeCoversRefScope } from "@xmatrix/protocol";
import { commandDigest as digest, commandJson as stable } from "./command-digest.js";
import type { QueryResultRow } from "pg";

import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { writeOutbox } from "./outbox.js";
import { advanceSpaceControlHead } from "./space-control-head.js";
import {
  requireChannelCapability,
  type ChannelCapability,
  type ChannelCapabilityFailure,
} from "./channel-capability-policy.js";
import { PostgresEntitySpaceDirectory, type EntitySpaceRouteKind } from "./entity-directory.js";
import {
  PostgresChannelSpaceDirectory,
  WritableSpacePlacements,
  type SpacePlacement,
} from "./placement.js";
import { commandFields } from "./command-fields.js";
import { readSpaceCommandReplay, storeSpaceCommandReplay } from "./command-replay.js";
import { BLOB_STORAGE_CATEGORY, meterBlobStorage } from "./storage-usage.js";
import { expireAppAuthoredMessages } from "./message-maintenance-sql.js";
import { expireAppConnectorReceiptAnnotations } from "./app-result-retention.js";


const MAX_BLOB_BYTES = RELAY_V2_BLOB_MAX_BYTES;
const MAX_INTENT_TTL_MS = 24 * 60 * 60 * 1_000;
/** Each multipart step keeps its intent live at least this long, however long the whole upload takes. */
const MULTIPART_STEP_TTL_MS = 60 * 60 * 1_000;
/** R2's part size bounds: 5 MiB, and one Worker request (100 MB). */
const MULTIPART_MIN_PART_BYTES = 5 * 1024 * 1024;
const MULTIPART_MAX_PART_BYTES = 100 * 1024 * 1024;
const GC_SAFETY_MS = 31 * 24 * 60 * 60 * 1_000;
const DECISION_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;
const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1_000;
const EMPTY_CHILDREN_DIGEST = "724809a3b6b987bfe99046f9337504fc07d77ab9b4e889f2b3f828fd05c76177";

export type ContentPrincipal = { kind: "user" | "agent"; id: string };

export class ContentControlError extends ControlError {
  override name = "ContentControlError";
}

function channelCapabilityError(failure: ChannelCapabilityFailure): ContentControlError {
  return new ContentControlError(failure.code, failure.status, failure.message);
}

const { text, hexDigest: hash, positive } = commandFields((field) =>
  new ContentControlError("invalid_command", 400, `${field} is invalid`));

/** A private record's object lives at its restricted scope's immutable key, or nothing is deleted. */
function requireRestrictedRecordObject(row: QueryResultRow): void {
  if (!parseRestrictedChannelContentScope(String(row.root_set_id)) ||
      row.storage_key !== immutableContentObjectKey(String(row.root_set_id), String(row.checksum))) {
    throw new ContentControlError("invalid_decision_storage", 409, "Decision storage scope is invalid");
  }
}

/** A provider keeps results for its retention while connected; once disconnected or removed, for none. */
function retentionCutoffTimestamp(now: string, retentionDays: number): string {
  return new Date(Date.parse(now) - retentionDays * 86_400_000).toISOString();
}

function command(input: { requestId: string; commandId: string }) {
  return { requestId: text(input.requestId, "requestId", 200), commandId: text(input.commandId, "commandId") };
}

function spaceRequest(input: { requestId: string; spaceId: string }) {
  return { requestId: text(input.requestId, "requestId", 200), spaceId: text(input.spaceId, "spaceId") };
}

/** A bounded maintenance pass over rows older than `retentionMs`. */
function maintenancePass(input: { requestId: string; spaceId: string; limit?: number }, retentionMs: number) {
  const now = new Date().toISOString();
  return { ...spaceRequest(input), limit: positive(input.limit ?? 50, "limit", 100), now,
    cutoff: new Date(Date.parse(now) - retentionMs).toISOString() };
}

/** A multipart upload's progress: its R2 upload, part size, recorded parts and running SHA-256 state. */
function serializeMultipart(row: QueryResultRow): Record<string, unknown> | undefined {
  if (!row.multipart_upload_id) return undefined;
  const state = row.multipart_sha256_state as Uint8Array | null;
  const rawParts = row.multipart_parts as Record<string, { etag?: unknown; in?: unknown; out?: unknown }> | null | undefined;
  let parts: Record<string, { etag: string; inState: string; outState: string }> | undefined;
  if (rawParts && typeof rawParts === "object" && !Array.isArray(rawParts)) {
    const entries = Object.entries(rawParts);
    if (entries.length > 0) {
      parts = {};
      for (const [key, value] of entries) {
        if (value && typeof value.etag === "string" && typeof value.in === "string" && typeof value.out === "string") {
          parts[key] = { etag: value.etag, inState: value.in, outState: value.out };
        }
      }
      if (Object.keys(parts).length === 0) parts = undefined;
    }
  }
  return {
    uploadId: row.multipart_upload_id, partBytes: Number(row.multipart_part_bytes),
    etags: [...(row.multipart_etags as string[] | null ?? [])],
    sha256State: state ? lowercaseHex(state) : null,
    ...(parts ? { parts } : {}),
  };
}

function serializeIntent(row: QueryResultRow): Record<string, unknown> {
  const multipart = serializeMultipart(row);
  return {
    intentId: row.intent_id, scopeId: row.scope_id, contentHash: row.content_hash,
    objectKey: row.object_key, encodedBytes: Number(row.encoded_bytes), checksum: row.checksum,
    state: row.status, version: Number(row.version), createdAt: storedIso(row.created_at),
    expiresAt: storedIso(row.expires_at), ...(multipart ? { multipart } : {}),
  };
}

function serializeRef(row: QueryResultRow): Record<string, unknown> {
  return {
    refId: row.ref_id, scopeId: row.root_set_id, ownerKind: row.owner_kind,
    ownerId: row.owner_id, contentHash: row.checksum, objectKey: row.storage_key,
    encodedBytes: Number(row.byte_length), checksum: row.checksum, version: 1,
    createdAt: storedIso(row.created_at),
  };
}

/**
 * The row the owner already holds for this object, or a conflict when that hold
 * is not the object this commit verified. `content_refs_owner_object_idx` allows
 * one generation-0 ref per owner and object, so a second ref id must reuse it.
 */
function heldOwnerRef(rows: readonly QueryResultRow[], expected: {
  scopeId: string; objectKey: string; checksum: string; encodedBytes: number;
}): Record<string, unknown> {
  if (rows.length !== 1) throw new ContentControlError(
    "blob_ref_conflict", 409, rows.length ? "owner already holds this object more than once" : "blob reference changed during commit",
  );
  const row = rows[0]!;
  if (row.root_set_id !== expected.scopeId || row.storage_key !== expected.objectKey ||
      row.checksum !== expected.checksum || Number(row.byte_length) !== expected.encodedBytes) {
    throw new ContentControlError("blob_ref_conflict", 409, "owner already holds this object differently");
  }
  return serializeRef(row);
}

type CommitContentRef = {
    requestId: string; commandId: string; intentId: string; expectedIntentVersion: number;
    refId: string; ownerKind: string; ownerId: string; scopeId: string; objectKey: string;
    checksum: string; encodedBytes: number; verifiedAt: string; principal: ContentPrincipal;
  };

export class PostgresContentRepository {
  private readonly spaces: WritableSpacePlacements;
  private readonly channelDirectory: PostgresChannelSpaceDirectory;
  private readonly entityDirectory: PostgresEntitySpaceDirectory;
  private readonly channelSpaceCache = new Map<string, string>();
  private readonly shardId: string;

  constructor(
    private readonly database: AuthorityDatabase,
    shardId: string,
    private readonly billing: SpaceBillingPolicy = spaceBilling,
  ) {
    if (database.cacheMode !== "disabled") throw new ContentControlError(
      "cached_authority_forbidden", 500, "Content authority requires uncached PostgreSQL",
    );
    this.shardId = text(shardId, "shardId");
    this.spaces = new WritableSpacePlacements(
      database,
      () => new ContentControlError("space_placement_unavailable", 503, "Space placement is unavailable", true),
      () => new ContentControlError("not_found", 404, "Content scope is unavailable"),
    );
    this.channelDirectory = new PostgresChannelSpaceDirectory(database);
    this.entityDirectory = new PostgresEntitySpaceDirectory(database);
  }

  private async resolveScope(requestId: string, scopeId: string): Promise<{
    spaceId: string; channelId: string | null; readerUserId?: string;
  }> {
    let restricted: ReturnType<typeof parseRestrictedChannelContentScope>;
    try { restricted = parseRestrictedChannelContentScope(text(scopeId, "scopeId")); }
    catch { throw new ContentControlError("invalid_command", 400, "scopeId is invalid"); }
    if (restricted) {
      let spaceId = this.channelSpaceCache.get(restricted.channelId);
      if (spaceId === undefined) {
        const route = await this.channelDirectory.resolve(
          { requestId, operation: "content.scope.resolve" }, restricted.channelId);
        if (!route) throw new ContentControlError("not_found", 404, "Content scope is unavailable");
        spaceId = route.spaceId;
        this.channelSpaceCache.set(restricted.channelId, spaceId);
      }
      return { spaceId, ...restricted };
    }
    const match = /^(space|channel):(.+)$/u.exec(text(scopeId, "scopeId"));
    if (!match) throw new ContentControlError("invalid_command", 400, "scopeId is invalid");
    if (match[1] === "space") return { spaceId: match[2]!, channelId: null };
    let spaceId = this.channelSpaceCache.get(match[2]!);
    if (spaceId === undefined) {
      const route = await this.channelDirectory.resolve(
        { requestId, operation: "content.scope.resolve" }, match[2]!,
      );
      if (!route) throw new ContentControlError("not_found", 404, "Content scope is unavailable");
      spaceId = route.spaceId;
      this.channelSpaceCache.set(match[2]!, spaceId);
    }
    return { spaceId, channelId: match[2]! };
  }

  private async readRouteSource(
    requestId: string,
    placement: SpacePlacement,
    kind: EntitySpaceRouteKind,
  ): Promise<{ routeVersion: number; updatedAt: string }> {
    const rows = await this.database.transaction({
      requestId,
      operation: `${kind}.directory-source`,
      statement: "single_read",
      placement: { spaceId: placement.spaceId, shardId: placement.shardId,
        placementEpoch: placement.placementEpoch },
    }, (tx) => tx.query<QueryResultRow & { route_version: string | number; updated_at: Date | string }>({
      name: "content_entity_route_source_v1",
      text: `SELECT commit_sequence AS route_version,updated_at
        FROM data.space_control_heads WHERE space_id = $1 LIMIT 1`,
      values: [placement.spaceId], maxRows: 1,
    }));
    if (!rows[0]) throw new ContentControlError(
      "entity_directory_source_incomplete", 503, "Content directory source is incomplete", true,
    );
    return { routeVersion: Number(rows[0].route_version), updatedAt: storedIso(rows[0].updated_at) };
  }

  private async publishEntityRoutes(
    requestId: string,
    placement: SpacePlacement,
    kind: EntitySpaceRouteKind,
    entities: readonly { entityId: string; state: "active" | "deleted"; entityVersion: number }[],
    source?: { routeVersion: number; updatedAt: string },
  ): Promise<void> {
    if (!entities.length) return;
    const resolved = source ?? await this.readRouteSource(requestId, placement, kind);
    const unique = [...new Map(entities.map((entity) => [entity.entityId, entity])).values()];
    await this.entityDirectory.publishMany(
      { requestId, operation: `${kind}.directory-publish` },
      unique.map((entity) => ({
        kind, entityId: entity.entityId, spaceId: placement.spaceId, shardId: placement.shardId,
        placementEpoch: placement.placementEpoch, entityVersion: entity.entityVersion,
        routeVersion: resolved.routeVersion, state: entity.state, updatedAt: resolved.updatedAt,
      })),
    );
  }

  private async publishEntityRoute(
    requestId: string,
    placement: SpacePlacement,
    kind: EntitySpaceRouteKind,
    entityId: string,
    state: "active" | "deleted",
    entityVersion: number,
    source?: { routeVersion: number; updatedAt: string },
  ): Promise<void> {
    const resolved = source ?? await this.readRouteSource(requestId, placement, kind);
    await this.entityDirectory.publish({
      requestId, operation: `${kind}.directory-publish`,
    }, {
      kind, entityId, spaceId: placement.spaceId, shardId: placement.shardId,
      placementEpoch: placement.placementEpoch, entityVersion,
      routeVersion: resolved.routeVersion, state, updatedAt: resolved.updatedAt,
    });
  }

  private async lockRestrictedObject(tx: DatabaseTransaction, spaceId: string, objectKey: string): Promise<void> {
    await tx.query({ name: "content_restricted_object_fence_v1",
      text: "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
      values: [JSON.stringify([spaceId, objectKey])], maxRows: 1 });
  }

  private async requireUncollectedObject(tx: DatabaseTransaction, spaceId: string, objectKey: string): Promise<void> {
    await this.lockRestrictedObject(tx, spaceId, objectKey);
    const retired = await tx.query({ name: "content_restricted_retirement_v1",
      text: `SELECT object_id FROM data.content_gc_candidates WHERE space_id=$1 AND storage_key=$2
        AND reason IN ('decision-expired','decision-upload-expired') AND status IN ('leased','deleted','failed') LIMIT 1`,
      values: [spaceId, objectKey], maxRows: 1 });
    if (retired.length) throw new ContentControlError("content_object_retired", 409, "Content object was retired");
  }

  private async authorize(
    tx: DatabaseTransaction,
    scope: { spaceId: string; channelId: string | null; readerUserId?: string },
    principal: ContentPrincipal,
    capability: Extract<ChannelCapability,
      "content_history_read" | "content_new_work" | "content_terminalize">,
  ): Promise<void> {
    if (scope.readerUserId && (principal.kind !== "user" || principal.id !== scope.readerUserId)) {
      throw new ContentControlError("forbidden", 403, "Content scope access denied");
    }
    if (scope.channelId) {
      await requireChannelCapability(tx, { capability, channelId: scope.channelId,
        spaceId: scope.spaceId, principal, error: channelCapabilityError });
      return;
    }
    if (principal.kind === "user") {
      const rows = await tx.query<QueryResultRow & { role: string }>({
        name: "content_authorize_user_v2",
        text: "SELECT role FROM data.space_members WHERE space_id=$1 AND user_id=$2 LIMIT 1",
        values: [scope.spaceId, principal.id], maxRows: 1,
      });
      if (!rows[0]) throw new ContentControlError("forbidden", 403, "Content scope access denied");
      return;
    }
    const rows = await tx.query({
      name: "content_authorize_agent_v3",
      text: `SELECT instance.instance_id FROM data.instances instance
        JOIN data.run_agent_registrations binding ON binding.run_id = instance.run_id
        WHERE binding.space_id = $1 AND instance.instance_id = $2 LIMIT 1`,
      values: [scope.spaceId, principal.id], maxRows: 1,
    });
    if (!rows[0]) throw new ContentControlError("forbidden", 403, "Content scope access denied");
  }

  private replay(
    tx: DatabaseTransaction, spaceId: string, commandId: string, kind: string, requestDigest: string,
  ): Promise<Record<string, unknown> | null> {
    return readSpaceCommandReplay(tx, "content_idempotency_read_v1",
      { spaceId, commandId, commandKind: kind, requestDigest },
      () => new ContentControlError("idempotency_conflict", 409, "command id was reused"));
  }

  private async commitBatch(
    tx: DatabaseTransaction,
    input: { spaceId: string; commandId: string; kind: string; requestDigest: string;
      aggregateId: string; result: Record<string, unknown>; now: string },
  ): Promise<{ routeVersion: number; updatedAt: string }> {
    const rows = await tx.query<QueryResultRow & { commit_sequence: string | number; updated_at: Date | string }>({
      name: "content_commit_batch_v1",
      text: `WITH head AS MATERIALIZED (
          UPDATE data.space_control_heads
          SET commit_sequence = commit_sequence + 1, updated_at = $2
          WHERE space_id = $1
          RETURNING commit_sequence, updated_at
        ), outbox_row AS (
          INSERT INTO data.outbox
            (outbox_id,space_id,topic,aggregate_kind,aggregate_id,aggregate_sequence,
             payload_json,status,attempts,available_at,lease_until,created_at,updated_at)
          SELECT 'content:'||$1||':'||head.commit_sequence,$1,'content','content',$3,
            head.commit_sequence,$4::jsonb,'pending',0,$2,NULL,$2,$2
          FROM head
        ), replay_row AS (
          INSERT INTO data.idempotency_keys
            (space_id,idempotency_key,command_kind,request_digest,result_json,
             commit_sequence,created_at,expires_at)
          SELECT $1,$5,$6,$7,$4::jsonb,head.commit_sequence,$2,$8
          FROM head
        ) SELECT commit_sequence, updated_at FROM head`,
      values: [
        input.spaceId, input.now, input.aggregateId, JSON.stringify(input.result),
        input.commandId, input.kind, input.requestDigest,
        new Date(Date.parse(input.now) + IDEMPOTENCY_TTL_MS).toISOString(),
      ],
      maxRows: 1,
    });
    const head = rows[0];
    if (!head) throw new ContentControlError(
      "space_control_head_missing", 500, "Space control head is unavailable",
    );
    return { routeVersion: Number(head.commit_sequence), updatedAt: storedIso(head.updated_at) };
  }

  private async commit(
    tx: DatabaseTransaction,
    input: { spaceId: string; commandId: string; kind: string; requestDigest: string;
      aggregateId: string; result: Record<string, unknown>; now: string },
  ): Promise<void> {
    const sequence = await advanceSpaceControlHead(tx, {
      name: "content_head_advance_v1", spaceId: input.spaceId, at: input.now,
    });
    if (sequence === undefined) throw new ContentControlError(
      "space_control_head_missing", 500, "Space control head is unavailable",
    );
    await writeOutbox(tx, {
      name: "content_outbox_v1",
      outboxId: `content:${input.spaceId}:${sequence}`,
      spaceId: input.spaceId,
      topic: "content",
      aggregateKind: "content",
      aggregateId: input.aggregateId,
      aggregateSequence: sequence,
      payload: input.result,
      at: input.now,
    });
    await storeSpaceCommandReplay(tx, "content_idempotency_write_v1", { ...input, commandKind: input.kind,
      commitSequence: sequence, at: input.now, ttlMs: IDEMPOTENCY_TTL_MS });
  }

  /** Meters an object whose last ref this transaction removed. */
  private async releaseHeldObject(
    tx: DatabaseTransaction, spaceId: string, objectId: string, byteLength: number, now: string,
  ): Promise<boolean> {
    const remaining = await tx.query({
      name: "content_ref_remaining_v1",
      text: `SELECT ref_id FROM data.content_refs
        WHERE space_id = $1 AND child_object_id = $2 LIMIT 1`,
      values: [spaceId, objectId], maxRows: 1,
    });
    if (remaining[0]) return false;
    await meterBlobStorage(tx, this.billing, { spaceId, objects: -1, bytes: -byteLength, now });
    return true;
  }

  async createIntent(input: {
    requestId: string; commandId: string; intentId: string; scopeId: string;
    contentHash: string; encodedBytes: number; expiresAt: string; principal: ContentPrincipal; purpose?: "summon_decision" | "connector_result";
  }): Promise<Record<string, unknown>> {
    const { requestId, commandId } = command(input);
    const intentId = text(input.intentId, "intentId");
    const scopeId = text(input.scopeId, "scopeId");
    const contentHash = hash(input.contentHash, "contentHash");
    const encodedBytes = positive(input.encodedBytes, "encodedBytes", MAX_BLOB_BYTES);
    const expiresAt = new Date(input.expiresAt).toISOString();
    const now = new Date().toISOString();
    if (Date.parse(expiresAt) <= Date.parse(now) ||
        Date.parse(expiresAt) > Date.parse(now) + MAX_INTENT_TTL_MS) {
      throw new ContentControlError("invalid_blob_intent", 400, "blob expiry is invalid");
    }
    const scope = await this.resolveScope(requestId, scopeId);
    if (input.purpose !== undefined && (!["summon_decision", "connector_result"].includes(input.purpose) || !scope.readerUserId)) {
      throw new ContentControlError("invalid_decision_scope", 400, "Private record upload requires a restricted scope");
    }
    const requestDigest = await digest(input);
    const placement = await this.spaces.resolve(requestId, "content.intent.create", scope.spaceId);
    const { result, routeSource } = await this.spaces.retryTransaction(requestId, "content.intent.create", placement, async (tx) => {
      if (scope.readerUserId) {
        await this.authorize(tx, scope, input.principal, "content_new_work");
        await this.requireUncollectedObject(tx, scope.spaceId, immutableContentObjectKey(scopeId, contentHash));
      }
      const prior = await this.replay(
        tx, scope.spaceId, commandId, "create-blob-intent", requestDigest,
      );
      if (prior) return { result: prior, routeSource: undefined };
      if (!scope.readerUserId) await this.authorize(tx, scope, input.principal, "content_new_work");
      const objectKey = immutableContentObjectKey(scopeId, contentHash);
      const existing = await tx.query<QueryResultRow>({
        name: "content_intent_existing_v1",
        text: "SELECT * FROM data.blob_upload_intents WHERE intent_id = $1 FOR UPDATE",
        values: [intentId], maxRows: 1,
      });
      let result: Record<string, unknown>;
      if (existing[0]) {
        const row = existing[0];
        if (row.space_id !== scope.spaceId || row.scope_id !== scopeId ||
            row.content_hash !== contentHash || row.object_key !== objectKey ||
            (row.purpose ?? undefined) !== input.purpose || Number(row.encoded_bytes) !== encodedBytes || row.status !== "pending" ||
            new Date(row.expires_at as Date | string).toISOString() !== expiresAt) {
          throw new ContentControlError(
            "blob_intent_conflict", 409, "intentId was reused with another payload",
          );
        }
        result = serializeIntent(row);
      } else {
        await tx.query({
          name: "content_intent_gc_cancel_v1",
          text: "DELETE FROM data.content_gc_candidates WHERE space_id = $1 AND storage_key = $2",
          values: [scope.spaceId, objectKey], maxRows: 0,
        });
        await tx.query({
          name: "content_intent_insert_v1",
          text: `INSERT INTO data.blob_upload_intents
            (space_id,intent_id,scope_id,content_hash,object_key,encoded_bytes,checksum,
             status,version,created_at,expires_at)
            VALUES ($1,$2,$3,$4,$5,$6,$4,'pending',1,$7,$8)`,
          values: [scope.spaceId, intentId, scopeId, contentHash, objectKey,
            encodedBytes, now, expiresAt], maxRows: 0,
        });
        if (!input.purpose) {
          const refused = await this.billing.storageUpload(tx, { spaceId: scope.spaceId, now,
            category: BLOB_STORAGE_CATEGORY, bytes: encodedBytes });
          if (refused) throw new ContentControlError(refused.code, refused.status, refused.message, refused.retryable);
        }
        if (input.purpose) await tx.query({ name: "content_decision_intent_mark_v1",
          text: "UPDATE data.blob_upload_intents SET purpose=$3 WHERE space_id=$1 AND intent_id=$2",
          values: [scope.spaceId, intentId, input.purpose], maxRows: 0 });
        result = { intentId, scopeId, contentHash, objectKey, encodedBytes,
          checksum: contentHash, state: "pending", version: 1, createdAt: now, expiresAt };
      }
      const routeSource = await this.commitBatch(tx, { spaceId: scope.spaceId, commandId, kind: "create-blob-intent",
        requestDigest, aggregateId: intentId, result, now });
      return { result, routeSource };
    });
    await this.publishEntityRoute(
      requestId, placement, "content-intent", intentId, "active", Number(result.version ?? 1), routeSource,
    );
    return result;
  }

  /** The scope of an upload intent, found through its directory route or, before one, on the legacy path. */
  private async intentScope(requestId: string, intentId: string) {
    const route = await this.entityDirectory.resolve(
      { requestId, operation: "content.intent.locate" }, "content-intent", intentId,
    );
    const routedPlacement = route
      ? await this.spaces.resolve(requestId, "content.intent.locate-routed", route.spaceId) : null;
    const located = await this.database.transaction(
      route && routedPlacement ? {
        requestId, operation: "content.intent.locate-routed", statement: "single_read",
        placement: { spaceId: route.spaceId, shardId: routedPlacement.shardId,
          placementEpoch: routedPlacement.placementEpoch },
      } : { requestId, operation: "content.intent.locate-legacy", statement: "single_read" },
      (tx) => tx.query<QueryResultRow>({
        name: route ? "content_intent_locate_routed_v1" : "content_intent_locate_legacy_v1",
        text: `SELECT space_id,scope_id FROM data.blob_upload_intents
          WHERE intent_id = $1${route ? " AND space_id = $2" : ""} LIMIT 1`,
        values: route ? [intentId, route.spaceId] : [intentId], maxRows: 1,
      }),
    );
    if (!located[0]) throw new ContentControlError(
      "blob_intent_unavailable", 404, "live pending upload intent is required",
    );
    return this.resolveScope(requestId, String(located[0].scope_id));
  }

  /** A live pending intent the principal may use; private records only through their internal writer. */
  private async liveIntent(
    tx: DatabaseTransaction, spaceId: string, intentId: string, lock: boolean,
  ): Promise<QueryResultRow> {
    const rows = await tx.query<QueryResultRow>({
      name: lock ? "content_intent_lock_live_v1" : "content_intent_read_v1",
      text: `SELECT * FROM data.blob_upload_intents WHERE space_id = $1 AND intent_id = $2
        AND status = 'pending' AND expires_at > clock_timestamp() LIMIT 1${lock ? " FOR UPDATE" : ""}`,
      values: [spaceId, intentId], maxRows: 1,
    });
    if (!rows[0]) throw new ContentControlError(
      "blob_intent_unavailable", 404, "live pending upload intent is required",
    );
    if (["summon_decision", "connector_result"].includes(String(rows[0].purpose))) throw new ContentControlError(
      rows[0].purpose === "summon_decision" ? "decision_writer_required" : "private_record_writer_required",
      403, "Private records require their internal writer");
    return rows[0];
  }

  async readIntent(input: {
    requestId: string; intentId: string; principal: ContentPrincipal;
  }): Promise<Record<string, unknown>> {
    const requestId = text(input.requestId, "requestId", 200);
    const intentId = text(input.intentId, "intentId");
    const scope = await this.intentScope(requestId, intentId);
    return this.spaces.read(requestId, "content.intent.read", scope.spaceId, async (tx) => {
      await this.authorize(tx, scope, input.principal, "content_history_read");
      return serializeIntent(await this.liveIntent(tx, scope.spaceId, intentId, false));
    });
  }

  /**
   * One step of an intent's multipart upload, on the live intent locked for it.
   * `step` returns the update to apply, or null when the intent already shows
   * it. Every step keeps the intent live for another `MULTIPART_STEP_TTL_MS`,
   * so an upload may take as long as its parts keep coming.
   */
  private async multipartStep(
    input: { requestId: string; intentId: string; principal: ContentPrincipal },
    operation: string,
    step: (row: QueryResultRow) => { set: string; values: unknown[] } | null,
  ): Promise<Record<string, unknown>> {
    const requestId = text(input.requestId, "requestId", 200);
    const intentId = text(input.intentId, "intentId");
    const scope = await this.intentScope(requestId, intentId);
    return this.spaces.retryTransaction(requestId, operation, scope.spaceId, async (tx) => {
      await this.authorize(tx, scope, input.principal, "content_new_work");
      const row = await this.liveIntent(tx, scope.spaceId, intentId, true);
      const change = step(row);
      if (!change) return serializeIntent(row);
      const now = new Date().toISOString();
      const updated = await tx.query<QueryResultRow>({
        name: `${operation.replaceAll(".", "_")}_v1`,
        text: `UPDATE data.blob_upload_intents SET ${change.set},
            expires_at=GREATEST(expires_at,$3::timestamptz)
          WHERE space_id=$1 AND intent_id=$2 RETURNING *`,
        values: [scope.spaceId, intentId, new Date(Date.parse(now) + MULTIPART_STEP_TTL_MS).toISOString(),
          ...change.values],
        maxRows: 1,
      });
      // Progress is a Space write: a Space move copies it with everything else.
      await advanceSpaceControlHead(tx, { name: "content_multipart_head_v1", spaceId: scope.spaceId, at: now });
      return serializeIntent(updated[0]!);
    });
  }

  /**
   * Records the R2 multipart upload an intent's body goes to. An intent keeps
   * the first one recorded: a caller whose own upload lost that race sees the
   * winner and aborts its own.
   */
  async beginMultipartUpload(input: {
    requestId: string; intentId: string; principal: ContentPrincipal; uploadId: string; partBytes: number;
  }): Promise<Record<string, unknown>> {
    const uploadId = text(input.uploadId, "uploadId", 1024);
    const partBytes = positive(input.partBytes, "partBytes", MULTIPART_MAX_PART_BYTES);
    if (partBytes < MULTIPART_MIN_PART_BYTES || partBytes % 64 !== 0) {
      throw new ContentControlError("invalid_command", 400, "partBytes is invalid");
    }
    return this.multipartStep(input, "content.multipart.begin", (row) => {
      if (row.multipart_upload_id) return null;
      if (Math.ceil(Number(row.encoded_bytes) / partBytes) > RELAY_V2_BLOB_MAX_PARTS) {
        throw new ContentControlError("invalid_command", 400, "the upload needs more parts than storage takes");
      }
      return { set: `multipart_upload_id=$4,multipart_part_bytes=$5,multipart_etags='{}',
        multipart_sha256_state=NULL,multipart_parts=NULL`, values: [uploadId, partBytes] };
    });
  }

  /**
   * Records part `partNumber` of the intent's multipart upload: its R2 ETag and
   * the SHA-256 state after it. Legacy sequential uploads omit `inState` and
   * advance `multipart_etags` in order; parallel uploads pass `inState` and
   * record `(etag, in, out)` per part number in `multipart_parts` so concurrent
   * part requests never contend on ordering.
   */
  async recordMultipartPart(input: {
    requestId: string; intentId: string; principal: ContentPrincipal; uploadId: string;
    partNumber: number; etag: string; sha256State: string; inState?: string;
  }): Promise<Record<string, unknown>> {
    const uploadId = text(input.uploadId, "uploadId", 1024);
    const partNumber = positive(input.partNumber, "partNumber", RELAY_V2_BLOB_MAX_PARTS);
    const etag = text(input.etag, "etag", 200);
    const sha256State = hash(input.sha256State, "sha256State");
    if (input.inState !== undefined) {
      const inState = hash(input.inState, "inState");
      return this.multipartStep(input, "content.multipart.part.parallel", (row) => {
        if (row.multipart_upload_id !== uploadId) throw new ContentControlError(
          "multipart_upload_conflict", 409, "the intent's multipart upload changed");
        const partBytes = Number(row.multipart_part_bytes);
        const maxParts = Math.max(1, Math.ceil(Number(row.encoded_bytes) / partBytes));
        if (partNumber > maxParts) throw new ContentControlError(
          "invalid_command", 400, `partNumber must be from 1 to ${maxParts}`);
        const existing = (row.multipart_parts as Record<string, { etag?: string; in?: string; out?: string }> | null)?.[String(partNumber)];
        if (existing && existing.etag === etag && existing.in === inState && existing.out === sha256State) return null;
        return {
          set: `multipart_parts=COALESCE(multipart_parts,'{}'::jsonb)||jsonb_build_object($4::text,jsonb_build_object('etag',$5::text,'in',$6::text,'out',$7::text))`,
          values: [String(partNumber), etag, inState, sha256State],
        };
      });
    }
    return this.multipartStep(input, "content.multipart.part", (row) => {
      const etags = row.multipart_etags as string[] | null ?? [];
      if (row.multipart_upload_id !== uploadId) throw new ContentControlError(
        "multipart_upload_conflict", 409, "the intent's multipart upload changed");
      if (etags.length >= partNumber && etags[partNumber - 1] === etag) return null;
      if (etags.length !== partNumber - 1) throw new ContentControlError(
        "multipart_part_conflict", 409, `part ${partNumber} is out of order; ${etags.length} parts are recorded`, true);
      return { set: `multipart_etags=array_append(multipart_etags,$4::text),
        multipart_sha256_state=decode($5,'hex')`, values: [etag, sha256State] };
    });
  }

  /** Forgets the intent's multipart upload (its R2 upload was aborted), so the body can be sent again. */
  async resetMultipartUpload(input: {
    requestId: string; intentId: string; principal: ContentPrincipal; uploadId: string;
  }): Promise<Record<string, unknown>> {
    const uploadId = text(input.uploadId, "uploadId", 1024);
    return this.multipartStep(input, "content.multipart.reset", (row) => row.multipart_upload_id !== uploadId ? null : {
      set: `multipart_upload_id=NULL,multipart_part_bytes=NULL,multipart_etags=NULL,
        multipart_sha256_state=NULL,multipart_parts=NULL`, values: [] });
  }

  async commitRef(input: CommitContentRef): Promise<Record<string, unknown>> {
    if (input.ownerKind === "document_comment") throw new ContentControlError(
      "forbidden", 403, "Use the document comment transaction",
    );
    const prepared = await this.prepareRef(input);
    const receipt = await this.spaces.retryTransaction(input.requestId, "content.ref.commit", prepared.placement, prepared.commit);
    await receipt.publish();
    return receipt.result;
  }

  /** A comment and its private holds commit together on the Channel shard. */
  async prepareCommentRef(input: Omit<CommitContentRef, "ownerKind">, spaceId: string) {
    const prepared = await this.prepareRef({ ...input, ownerKind: "document_comment" });
    if (prepared.placement.spaceId !== spaceId || !input.scopeId.startsWith("channel:")) {
      throw new ContentControlError("forbidden", 403, "Invalid comment media placement");
    }
    return prepared.commit;
  }

  private async prepareRef(input: CommitContentRef) {
    const { requestId, commandId } = command(input);
    const intentId = text(input.intentId, "intentId");
    const refId = text(input.refId, "refId");
    const ownerKind = text(input.ownerKind, "ownerKind", 80);
    const ownerId = text(input.ownerId, "ownerId");
    const scopeId = text(input.scopeId, "scopeId");
    const checksum = hash(input.checksum, "checksum");
    const encodedBytes = positive(input.encodedBytes, "encodedBytes", MAX_BLOB_BYTES);
    positive(input.expectedIntentVersion, "expectedIntentVersion");
    const verifiedAt = new Date(input.verifiedAt).toISOString();
    const now = new Date().toISOString();
    if (Date.parse(verifiedAt) > Date.parse(now) + 60_000 ||
        Date.parse(verifiedAt) < Date.parse(now) - 5 * 60_000) {
      throw new ContentControlError("stale_blob_verification", 409, "gateway verification is stale");
    }
    if (input.objectKey !== immutableContentObjectKey(scopeId, checksum)) throw new ContentControlError(
      "blob_object_mismatch", 409, "verified object metadata is not canonical",
    );
    const scope = await this.resolveScope(requestId, scopeId);
    const requestDigest = await digest(input);
    const placement = await this.spaces.resolve(requestId, "content.ref.commit", scope.spaceId);
    const commit = async (tx: DatabaseTransaction) => {
      if (scope.readerUserId) {
        await this.authorize(tx, scope, input.principal, "content_terminalize");
        await this.requireUncollectedObject(tx, scope.spaceId, input.objectKey);
      }
      if (ownerKind === CHANNEL_MEDIA_OWNER_KIND) {
        if (refId !== channelMediaRefId(ownerId, checksum) || (scope.channelId && scope.channelId !== ownerId) || scope.readerUserId) {
          throw new ContentControlError("invalid_command", 400, "Channel media requires a matching channel, hash and scope");
        }
        await requireChannelCapability(tx, {
          channelId: ownerId, spaceId: scope.spaceId, principal: input.principal,
          capability: "message_active_command", error: channelCapabilityError,
        });
      }
      const prior = await this.replay(tx, scope.spaceId, commandId, "commit-blob-ref", requestDigest);
      if (prior) return { result: prior, publish: () => publish(prior) };
      if (!scope.readerUserId) await this.authorize(tx, scope, input.principal, "content_terminalize");
      const existing = await tx.query<QueryResultRow>({
        name: "content_ref_existing_v1",
        text: `SELECT r.*,o.storage_key,o.checksum,o.byte_length FROM data.content_refs r
          JOIN data.content_objects o ON o.space_id = r.space_id AND o.object_id = r.child_object_id
          WHERE r.space_id = $1 AND r.generation = 0 AND r.ref_id = $2 LIMIT 2 FOR UPDATE OF r`,
        values: [scope.spaceId, refId], maxRows: 2,
      });
      if (existing.length > 1) throw new ContentControlError(
        "blob_ref_conflict", 409, "refId is ambiguous",
      );
      let result: Record<string, unknown>;
      if (existing[0]) {
        const row = existing[0];
        if (row.root_set_id !== scopeId || row.owner_kind !== ownerKind || row.owner_id !== ownerId ||
            row.storage_key !== input.objectKey || row.checksum !== checksum ||
            Number(row.byte_length) !== encodedBytes) {
          throw new ContentControlError("blob_ref_conflict", 409, "refId was reused with another object");
        }
        result = serializeRef(row);
      } else {
        const intents = await tx.query<QueryResultRow>({
          name: "content_ref_intent_lock_v1",
          text: `SELECT * FROM data.blob_upload_intents WHERE space_id = $1
            AND intent_id = $2 FOR UPDATE`,
          values: [scope.spaceId, intentId], maxRows: 1,
        });
        const intent = intents[0];
        if (!intent || intent.status !== "pending" ||
            new Date(intent.expires_at as Date | string).getTime() <= Date.parse(now)) {
          throw new ContentControlError(
            "blob_intent_unavailable", 409, "live pending upload intent is required",
          );
        }
        if (Number(intent.version) !== input.expectedIntentVersion) throw new ContentControlError(
          "blob_intent_version_conflict", 409, "upload intent version changed",
        );
        // The intent was found in this Space; a Space-scope upload may be
        // referenced into any of its Channels, whose visibility this ref sets.
        if (!uploadScopeCoversRefScope(String(intent.scope_id), scopeId, scope.spaceId) ||
            intent.object_key !== input.objectKey ||
            intent.checksum !== checksum || Number(intent.encoded_bytes) !== encodedBytes) {
          throw new ContentControlError(
            "blob_object_mismatch", 409, "verified object metadata does not match intent",
          );
        }
        const objectId = scope.readerUserId ? `scoped:${scopeId}:sha256:${checksum}` : `sha256:${checksum}`;
        // Elect the immutable object before reading it. A row lock cannot lock
        // an absent object: concurrent first uploads used to race its insert.
        await tx.query({
          name: "content_object_insert_v1",
          text: `INSERT INTO data.content_objects
            (space_id,object_id,object_kind,storage_key,checksum,byte_length,
             direct_child_count,direct_child_bytes,direct_children_digest,created_at,gc_not_before)
            VALUES ($1,$2,'xmatrix.blob.v1',$3,$4,$5,0,0,$6,$7,$8)
            ON CONFLICT DO NOTHING`,
          values: [scope.spaceId, objectId, input.objectKey, checksum, encodedBytes,
            EMPTY_CHILDREN_DIGEST, now, new Date(Date.parse(now) + GC_SAFETY_MS).toISOString()],
          maxRows: 0,
        });
        const objects = await tx.query<QueryResultRow>({
          name: "content_object_lock_v1",
          text: `SELECT * FROM data.content_objects WHERE space_id = $1 AND object_id = $2 FOR UPDATE`,
          values: [scope.spaceId, objectId], maxRows: 1,
        });
        if (!objects[0] || objects[0].object_kind !== "xmatrix.blob.v1" ||
            objects[0].storage_key !== input.objectKey || objects[0].checksum !== checksum ||
            Number(objects[0].byte_length) !== encodedBytes ||
            Number(objects[0].direct_child_count) !== 0) {
          throw new ContentControlError(
            "blob_object_mismatch", 409, "content object identity is immutable",
          );
        }
        // One owner/object hold, whether this upload inserts it or adopts it.
        const inserted = await tx.query<QueryResultRow>({
          name: "content_ref_insert_v1",
          text: `INSERT INTO data.content_refs
            (space_id,root_set_id,generation,ref_id,owner_kind,owner_id,parent_object_id,
             child_object_id,edge_ordinal,edge_key,parent_manifest_digest,child_checksum,
             child_bytes,logical_bytes,owner_descriptor,created_at)
            VALUES ($1,$2,0,$3,$4,$5,NULL,$6,NULL,NULL,NULL,$7,$8,$8,NULL,$9)
            ON CONFLICT DO NOTHING RETURNING ref_id`,
          values: [scope.spaceId, scopeId, refId, ownerKind, ownerId, objectId,
            checksum, encodedBytes, now], maxRows: 1,
        });
        if (inserted.length === 1) {
          const holders = await tx.query({
            name: "content_object_holders_v1",
            text: `SELECT ref_id FROM data.content_refs WHERE space_id = $1 AND child_object_id = $2 LIMIT 2`,
            values: [scope.spaceId, objectId], maxRows: 2,
          });
          // The first ref to an object makes the Space hold its bytes.
          if (holders.length === 1) await meterBlobStorage(tx, this.billing,
            { spaceId: scope.spaceId, objects: 1, bytes: encodedBytes, now });
          result = { refId, scopeId, ownerKind, ownerId, contentHash: checksum,
            objectKey: input.objectKey, encodedBytes, checksum, version: 1, createdAt: now };
        } else {
          const held = await tx.query<QueryResultRow>({
            name: "content_ref_owner_hold_v1",
            text: `SELECT r.*,o.storage_key,o.checksum,o.byte_length FROM data.content_refs r
              JOIN data.content_objects o ON o.space_id = r.space_id AND o.object_id = r.child_object_id
              WHERE r.space_id = $1 AND r.generation = 0 AND r.child_object_id = $2
                AND r.owner_kind = $3 AND r.owner_id = $4
              LIMIT 2 FOR UPDATE OF r`,
            values: [scope.spaceId, objectId, ownerKind, ownerId], maxRows: 2,
          });
          result = heldOwnerRef(held, { scopeId, objectKey: input.objectKey, checksum, encodedBytes });
        }
        // Both successful resolutions finish this verified upload. Choosing an
        // existing ref must not leave a live intent behind its deleted route.
        await tx.query({
          name: "content_ref_intent_consume_v1",
          text: "DELETE FROM data.blob_upload_intents WHERE space_id = $1 AND intent_id = $2",
          values: [scope.spaceId, intentId], maxRows: 0,
        });
        await tx.query({
          name: "content_ref_gc_cancel_v1",
          text: "DELETE FROM data.content_gc_candidates WHERE space_id = $1 AND object_id = $2",
          values: [scope.spaceId, objectId], maxRows: 0,
        });
      }
      const routeSource = await this.commitBatch(tx, { spaceId: scope.spaceId, commandId, kind: "commit-blob-ref",
        requestDigest, aggregateId: String(result.refId), result, now });
      return { result, publish: () => publish(result, routeSource) };
    };
    const publish = async (result: Record<string, unknown>, routeSource?: Awaited<ReturnType<typeof this.readRouteSource>>) => {
      const resolved = routeSource ?? await this.readRouteSource(requestId, placement, "content-ref");
      // Always retire the consumed upload intent and repair the canonical ref route in one batch.
      await this.entityDirectory.publishMany(
        { requestId, operation: "content-intent.directory-publish" },
        [
          {
            kind: "content-intent", entityId: intentId, spaceId: placement.spaceId, shardId: placement.shardId,
            placementEpoch: placement.placementEpoch, entityVersion: input.expectedIntentVersion + 1,
            routeVersion: resolved.routeVersion, state: "deleted", updatedAt: resolved.updatedAt,
          },
          {
            kind: "content-ref", entityId: String(result.refId), spaceId: placement.spaceId, shardId: placement.shardId,
            placementEpoch: placement.placementEpoch, entityVersion: 1,
            routeVersion: resolved.routeVersion, state: "active", updatedAt: resolved.updatedAt,
          },
        ],
      );
    };
    return { placement, commit };
  }

  private async locateRef(requestId: string, refId: string): Promise<QueryResultRow> {
    const route = await this.entityDirectory.resolve(
      { requestId, operation: "content.ref.locate" }, "content-ref", refId,
    );
    const routedPlacement = route
      ? await this.spaces.resolve(requestId, "content.ref.locate-routed", route.spaceId) : null;
    const rows = await this.database.transaction(
      route && routedPlacement ? {
        requestId, operation: "content.ref.locate-routed", statement: "single_read",
        placement: { spaceId: route.spaceId, shardId: routedPlacement.shardId,
          placementEpoch: routedPlacement.placementEpoch },
      } : { requestId, operation: "content.ref.locate-legacy", statement: "single_read" },
      (tx) => tx.query<QueryResultRow>({
        name: route ? "content_ref_locate_routed_v1" : "content_ref_locate_legacy_v1",
        text: `SELECT r.space_id,r.root_set_id FROM data.content_refs r
          WHERE r.generation = 0 AND r.ref_id = $1${route ? " AND r.space_id = $2" : ""} LIMIT 2`,
        values: route ? [refId, route.spaceId] : [refId], maxRows: 2,
      }),
    );
    if (rows.length !== 1) throw new ContentControlError(
      rows.length ? "blob_ref_conflict" : "blob_ref_not_found",
      rows.length ? 409 : 404,
      rows.length ? "blob reference is ambiguous" : "blob reference not found",
    );
    return rows[0]!;
  }

  async readRef(input: {
    requestId: string; refId: string; principal: ContentPrincipal;
  }): Promise<Record<string, unknown>> {
    const requestId = text(input.requestId, "requestId", 200);
    const refId = text(input.refId, "refId");
    const located = await this.locateRef(requestId, refId);
    const scope = await this.resolveScope(requestId, String(located.root_set_id));
    return this.spaces.read(requestId, "content.ref.read", scope.spaceId, async (tx) => {
      await this.authorize(tx, scope, input.principal, "content_history_read");
      const rows = await tx.query<QueryResultRow>({
        name: "content_ref_read_v1",
        text: `SELECT r.*,o.storage_key,o.checksum,o.byte_length
          FROM data.content_refs r JOIN data.content_objects o
            ON o.space_id = r.space_id AND o.object_id = r.child_object_id
          WHERE r.space_id = $1 AND r.root_set_id = $2 AND r.generation = 0
            AND r.ref_id = $3 LIMIT 1`,
        values: [scope.spaceId, located.root_set_id, refId], maxRows: 1,
      });
      if (!rows[0]) throw new ContentControlError("blob_ref_not_found", 404, "blob reference not found");
      // Decision evidence has additional source-publication and expiry checks.
      // Generic blob reads must not bypass the dedicated forensic reader.
      if (["summon_decision", "connector_result", "document_comment"].includes(String(rows[0].owner_kind))) throw new ContentControlError(
        rows[0].owner_kind === "summon_decision" ? "decision_reader_required" : "private_record_reader_required",
        403, "Private records require their dedicated reader",
      );
      return serializeRef(rows[0]);
    });
  }

  /**
   * Whether the Space holds a file as page media, and whether it holds it for
   * this page. The caller has already proved it may read the page; this only
   * says the bytes are the Space's own, so a page can never name another
   * Space's file into view by its hash.
   */
  async pageMediaHolding(input: {
    requestId: string; spaceId: string; pageId: string; contentHash: string;
  }): Promise<{ held: boolean; heldForPage: boolean; heldByOpenPage: boolean }> {
    const { requestId, spaceId } = spaceRequest(input);
    const pageId = text(input.pageId, "pageId");
    if (!/^[0-9a-f]{64}$/u.test(input.contentHash)) {
      throw new ContentControlError("invalid_command", 400, "contentHash is invalid");
    }
    return this.spaces.read(requestId, "content.page-media.read", spaceId, async (tx) => {
      const rows = await tx.query<QueryResultRow>({
        name: "content_page_media_holding_v2",
        text: `WITH RECURSIVE held_refs AS (
            SELECT owner_id FROM data.content_refs
            WHERE space_id=$1 AND child_object_id=$2 AND owner_kind=$4 AND generation=0
          ),
          lineage AS (
            SELECT p.page_id AS holder_id, p.page_id, p.parent_page_id,
              (p.access_mode = 'restricted') AS restricted, 0 AS depth
            FROM data.pages p
            WHERE p.space_id=$1
              AND p.page_id IN (SELECT owner_id FROM held_refs)
            UNION ALL
            SELECT l.holder_id, parent.page_id, parent.parent_page_id,
              (l.restricted OR parent.access_mode = 'restricted') AS restricted, l.depth + 1
            FROM lineage l
            JOIN data.pages parent
              ON parent.space_id=$1 AND parent.page_id = l.parent_page_id
            WHERE l.depth < 64
          ),
          holder_status AS (
            SELECT holder_id, bool_or(restricted) AS restricted
            FROM lineage
            GROUP BY holder_id
          )
          SELECT
            EXISTS (SELECT 1 FROM held_refs) AS held,
            EXISTS (SELECT 1 FROM held_refs WHERE owner_id=$3) AS held_for_page,
            EXISTS (SELECT 1 FROM holder_status WHERE NOT restricted) AS held_by_open_page`,
        values: [spaceId, `sha256:${input.contentHash}`, pageId, PAGE_MEDIA_OWNER_KIND], maxRows: 1,
      });
      return {
        held: rows[0]?.held === true,
        heldForPage: rows[0]?.held_for_page === true,
        heldByOpenPage: rows[0]?.held_by_open_page === true,
      };
    });
  }

  /** A hash in the body does not grant access to another Channel's or Page's blob. */
  async channelMediaHolding(input: {
    requestId: string; spaceId: string; channelId: string; contentHash: string; principal: ContentPrincipal;
  }): Promise<string | null> {
    const { requestId, spaceId } = spaceRequest(input);
    const channelId = text(input.channelId, "channelId");
    if (!/^[0-9a-f]{64}$/u.test(input.contentHash)) {
      throw new ContentControlError("invalid_command", 400, "contentHash is invalid");
    }
    return this.spaces.read(requestId, "content.channel-media.read", spaceId, async (tx) => {
      await requireChannelCapability(tx, {
        channelId, spaceId, principal: input.principal, capability: "message_content_read", error: channelCapabilityError,
      });
      const rows = await tx.query<QueryResultRow>({
        name: "content_channel_media_holding_v2",
        text: `SELECT o.storage_key FROM data.content_refs r
          JOIN data.content_objects o ON o.space_id = r.space_id AND o.object_id = r.child_object_id
          WHERE r.space_id=$1 AND r.child_object_id=$2 AND r.owner_id=$3 AND r.owner_kind=$4
            AND r.ref_id=$5 AND r.generation=0 LIMIT 1`,
        values: [spaceId, `sha256:${input.contentHash}`, channelId, CHANNEL_MEDIA_OWNER_KIND,
          channelMediaRefId(channelId, input.contentHash)], maxRows: 1,
      });
      return rows[0]?.storage_key ? String(rows[0].storage_key) : null;
    });
  }

  /** The original calling Human retains access while the Channel and receipt remain readable.
   * Agent tokens and public blob routes cannot collect another invocation's result. */
  private async readConnectorResultRefs(input: {
    requestId: string; channelId: string; messageIds: readonly string[]; principal: ContentPrincipal;
  }): Promise<Record<string, Record<string, unknown>>> {
    if (input.principal.kind !== "user") throw new ContentControlError("forbidden", 403, "Private results require their Human owner");
    const requestId = text(input.requestId, "requestId", 200);
    const channelId = text(input.channelId, "channelId");
    const uniqueIds = [...new Set(input.messageIds.map(id => text(id, "messageId")))];
    if (uniqueIds.length === 0 || uniqueIds.length > 50) {
      throw new ContentControlError("invalid_command", 400, "messageIds must list between 1 and 50 message ids");
    }
    const scopeId = restrictedChannelContentScope(channelId, input.principal.id);
    const scope = await this.resolveScope(requestId, scopeId);
    return this.spaces.read(requestId, "content.connector-result.read", scope.spaceId, async tx => {
      await this.authorize(tx, scope, input.principal, "content_history_read");
      const rows = await tx.query<QueryResultRow>({ name: "content_connector_result_refs_v1",
        text: `SELECT r.*,o.storage_key,o.checksum,o.byte_length FROM data.content_refs r
          JOIN data.content_objects o ON o.space_id=r.space_id AND o.object_id=r.child_object_id
          JOIN data.messages m ON m.space_id=r.space_id AND m.channel_id=$2 AND m.message_id=r.owner_id
            AND m.container_kind='channel'
          WHERE r.space_id=$1 AND r.root_set_id=$3 AND r.generation=0
            AND r.owner_kind='connector_result' AND r.owner_id = ANY($4::text[]) AND r.ref_id='connector-result:'||r.owner_id
            AND m.author_kind='app' AND m.deleted_at IS NULL AND m.recalled_at IS NULL
            AND r.created_at > $5::timestamptz`,
        values: [scope.spaceId, channelId, scopeId, uniqueIds,
          new Date(Date.now() - DECISION_RETENTION_MS).toISOString()], maxRows: uniqueIds.length });
      return Object.fromEntries(rows.map(row => [String(row.owner_id), serializeRef(row)]));
    });
  }

  async connectorResultRef(input: {
    requestId: string; channelId: string; messageId: string; principal: ContentPrincipal;
  }): Promise<Record<string, unknown>> {
    const messageId = text(input.messageId, "messageId");
    const refs = await this.readConnectorResultRefs({ ...input, messageIds: [messageId] });
    const ref = refs[messageId];
    if (!ref) throw new ContentControlError("not_found", 404, "Private result is unavailable");
    return ref;
  }

  async connectorResultRefs(input: {
    requestId: string; channelId: string; messageIds: readonly string[]; principal: ContentPrincipal;
  }): Promise<Record<string, Record<string, unknown>>> {
    return this.readConnectorResultRefs(input);
  }

  /** Dedicated forensic access; generic private blob reads remain owner-only. */
  async summonDecisionRefs(input: {
    requestId: string; channelId: string; sourceMessageId: string; principal: ContentPrincipal;
    refId?: string; afterRefId?: string; limit?: number; runProof?: AgentChannelRunProof;
  }): Promise<{ refs: Record<string, unknown>[]; nextCursor: string | null }> {
    if (input.principal.kind === "agent" && !input.runProof) throw new ContentControlError("forbidden", 403, "Decision inputs require an exact Agent Run");
    const requestId = text(input.requestId, "requestId", 200);
    const channelId = text(input.channelId, "channelId");
    const sourceMessageId = text(input.sourceMessageId, "sourceMessageId");
    const scope = await this.resolveScope(requestId, `channel:${channelId}`);
    const limit = positive(input.limit ?? 50, "limit", 50);
    const refId = input.refId === undefined ? null : text(input.refId, "refId");
    const after = input.afterRefId === undefined ? null : text(input.afterRefId, "afterRefId");
    return this.spaces.read(requestId, "content.summon-decisions.read", scope.spaceId, async tx => {
      let actorUserId = input.principal.id;
      if (input.principal.kind === "agent") {
        await requireAgentChannelAccess(tx, { spaceId: scope.spaceId, channelId,
          agentId: input.principal.id, runProof: input.runProof!, capability: "content_history_read" });
        // Derive the restricted root from the persisted source, never request metadata.
        const source = (await tx.query({ name: "content_decision_source_owner_v5", text: `SELECT
            CASE WHEN m.agent_invocation_targets_json->>'editorUserId' IS NOT NULL
              AND m.agent_invocation_targets_json->>'bodyHash'=m.body_hash
              AND m.agent_invocation_targets_json->>'entityVersion'=COALESCE(m.invocation_input_version,m.entity_version)::text
              THEN m.agent_invocation_targets_json->>'editorUserId'
              WHEN m.author_kind='user' THEN m.author_id WHEN m.author_kind='system' THEN choice.author_user_id
              ELSE binding.owner_user_id END AS owner_user_id
          FROM data.messages m
          LEFT JOIN data.instances author ON m.author_kind='agent' AND author.instance_id=m.author_id
          LEFT JOIN data.run_agent_registrations binding ON binding.run_id=author.run_id AND binding.space_id=m.space_id
          LEFT JOIN data.first_message_launch_choices choice ON m.author_kind='system' AND m.author_id='xmatrix'
            AND choice.space_id=m.space_id AND choice.channel_id=m.channel_id
            AND m.message_id='xmatrix-summon:'||choice.message_id AND choice.choice='start'
          WHERE m.space_id=$1 AND m.channel_id=$2 AND m.message_id=$3
            AND m.container_kind='channel'
            AND m.author_kind IN ('user','agent','system') LIMIT 1`,
          values: [scope.spaceId, channelId, sourceMessageId], maxRows: 1 }))[0];
        if (typeof source?.owner_user_id !== "string") throw new ContentControlError("not_found", 404, "Decision source is unavailable");
        actorUserId = source.owner_user_id;
      } else {
        await this.authorize(tx, scope, input.principal, "content_history_read");
      }
      const scopeId = restrictedChannelContentScope(channelId, actorUserId);
      if (!await initialMessageSource(tx, { spaceId: scope.spaceId, channelId,
        messageId: sourceMessageId, actorUserId })) {
        throw new ContentControlError("not_found", 404, "Decision source is unavailable");
      }
      const rows = await tx.query<QueryResultRow>({ name: "content_summon_decision_refs_v1",
        text: `SELECT r.*,o.storage_key,o.checksum,o.byte_length FROM data.content_refs r
          JOIN data.content_objects o ON o.space_id=r.space_id AND o.object_id=r.child_object_id
          WHERE r.space_id=$1 AND r.root_set_id=$2 AND r.generation=0
            AND r.owner_kind='summon_decision' AND r.owner_id=$3
            AND r.created_at > $4::timestamptz
            AND ($5::text IS NULL OR r.ref_id=$5) AND ($6::text IS NULL OR r.ref_id>$6)
          ORDER BY r.ref_id LIMIT $7`,
        values: [scope.spaceId, scopeId, sourceMessageId, new Date(Date.now() - DECISION_RETENTION_MS).toISOString(),
          refId, after, limit + 1], maxRows: limit + 1,
      });
      return { refs: rows.slice(0, limit).map(serializeRef),
        nextCursor: rows.length > limit ? String(rows[limit - 1]!.ref_id) : null };
    });
  }

  /** Retire only server-owned abandoned decision uploads after the safety window. */
  async retireDecisionUploads(input: { requestId: string; spaceId: string; limit?: number }): Promise<number> {
    const { requestId, spaceId, limit, now, cutoff } = maintenancePass(input, GC_SAFETY_MS);
    const placement = await this.spaces.resolve(requestId, "content.decisions.orphans", spaceId);
    const retired = await this.spaces.retryTransaction(requestId, "content.decisions.orphans", placement, async tx => {
      const candidates = await tx.query<QueryResultRow>({ name: "content_decision_orphan_scan_v1",
        text: `SELECT intent_id,scope_id,object_key,checksum FROM data.blob_upload_intents
          WHERE space_id=$1 AND purpose IN ('summon_decision','connector_result') AND expires_at <= $2::timestamptz
          ORDER BY expires_at,intent_id LIMIT $3`, values: [spaceId, cutoff, limit], maxRows: limit });
      const retired: Array<{ intentId: string; version: number }> = [];
      for (const row of candidates) {
        const scopeId = String(row.scope_id), objectKey = String(row.object_key), checksum = String(row.checksum);
        if (!parseRestrictedChannelContentScope(scopeId) || immutableContentObjectKey(scopeId, checksum) !== objectKey) {
          throw new ContentControlError("invalid_decision_storage", 409, "Decision storage scope is invalid");
        }
        await this.lockRestrictedObject(tx, spaceId, objectKey);
        const current = await tx.query<QueryResultRow>({ name: "content_decision_orphan_lock_v1",
          text: `SELECT version FROM data.blob_upload_intents WHERE space_id=$1 AND intent_id=$2
            AND purpose IN ('summon_decision','connector_result') AND expires_at <= $3::timestamptz FOR UPDATE SKIP LOCKED`,
          values: [spaceId, row.intent_id, cutoff], maxRows: 1 });
        if (!current[0]) continue;
        await tx.query({ name: "content_decision_orphan_retire_v1",
          text: "DELETE FROM data.blob_upload_intents WHERE space_id=$1 AND intent_id=$2",
          values: [spaceId, row.intent_id], maxRows: 0 });
        const objectId = `scoped:${scopeId}:sha256:${checksum}`;
        const referenced = await tx.query({ name: "content_decision_orphan_referenced_v1",
          text: "SELECT 1 FROM data.content_refs WHERE space_id=$1 AND child_object_id=$2 LIMIT 1",
          values: [spaceId, objectId], maxRows: 1 });
        if (!referenced.length) await tx.query({ name: "content_decision_orphan_nominate_v1",
          text: `INSERT INTO data.content_gc_candidates
            (space_id,object_id,storage_key,content_hash,reason,unreferenced_at,not_before,
             status,version,lease_until,attempts,last_checked_at,created_at,updated_at)
            VALUES ($1,$2,$3,$4,'decision-upload-expired',$5,$6,'pending',1,NULL,0,NULL,$5,$5)
            ON CONFLICT (space_id,object_id) DO NOTHING`,
          values: [spaceId,objectId,objectKey,checksum,now,new Date(Date.parse(now)+GC_SAFETY_MS).toISOString()], maxRows: 0 });
        retired.push({ intentId: String(row.intent_id), version: Number(current[0].version) + 1 });
      }
      if (retired.length) await this.commit(tx, { spaceId, commandId: `decision-orphans:${crypto.randomUUID()}`,
        kind: "retire-decision-uploads", requestDigest: await digest({ spaceId, cutoff, retired }), aggregateId: spaceId,
        result: { retired }, now });
      return retired;
    });
    for (const row of retired) await this.publishEntityRoute(requestId, placement, "content-intent", row.intentId, "deleted", row.version);
    return retired.length;
  }

  async nextDecisionMaintenance(input: { requestId: string; spaceId: string }): Promise<number | null> {
    const { requestId, spaceId } = spaceRequest(input);
    return this.spaces.read(requestId, "content.decisions.next", spaceId, async tx => {
      const rows = await tx.query<QueryResultRow>({ name: "content_decision_next_maintenance_v2",
        text: `SELECT MIN(due_at) AS due_at FROM (
          SELECT MIN(created_at)+interval '30 days' AS due_at FROM data.content_refs
            WHERE space_id=$1 AND generation=0 AND owner_kind='summon_decision'
          UNION ALL SELECT MIN(created_at)+interval '30 days' AS due_at FROM data.content_refs
            WHERE space_id=$1 AND generation=0 AND owner_kind='connector_result'
          UNION ALL SELECT MIN(GREATEST(not_before,COALESCE(lease_until,not_before))) AS due_at
            FROM data.content_gc_candidates WHERE space_id=$1 AND reason IN ('decision-expired','decision-upload-expired')
              AND status IN ('pending','leased') AND attempts < 100
          UNION ALL SELECT MIN(expires_at)+interval '31 days' AS due_at FROM data.blob_upload_intents
            WHERE space_id=$1 AND purpose='summon_decision'
          UNION ALL SELECT MIN(expires_at)+interval '31 days' AS due_at FROM data.blob_upload_intents
            WHERE space_id=$1 AND purpose='connector_result'
        ) due`, values: [spaceId], maxRows: 1 });
      return rows[0]?.due_at ? new Date(rows[0].due_at as string | Date).getTime() : null;
    });
  }

  async dueDecisionObjects(input: { requestId: string; spaceId: string; limit?: number }): Promise<string[]> {
    const { requestId, spaceId } = spaceRequest(input);
    const limit = positive(input.limit ?? 10, "limit", 100);
    return this.spaces.read(requestId, "content.decisions.due", spaceId, async tx => (await tx.query<QueryResultRow>({
      name: "content_decision_gc_due_v2",
      text: `SELECT storage_key FROM data.content_gc_candidates WHERE space_id=$1
        AND reason IN ('decision-expired','decision-upload-expired')
        AND status IN ('pending','leased') AND attempts < 100
        AND GREATEST(not_before,COALESCE(lease_until,not_before)) <= now()
        AND (status='pending' OR (status='leased' AND lease_until <= now()))
        ORDER BY GREATEST(not_before,COALESCE(lease_until,not_before)),object_id LIMIT $2`,
      values: [spaceId, limit], maxRows: limit,
    })).map(row => String(row.storage_key)));
  }

  /** Internal collector lease. Retirement is irreversible for this immutable key;
   * retries may delete the same bytes, but cannot race with a new reference. */
  async claimDecisionObject(input: { requestId: string; spaceId: string; objectKey: string }):
    Promise<{ objectKey: string; objectId: string; version: number } | null> {
    const { requestId, spaceId } = spaceRequest(input);
    const objectKey = text(input.objectKey, "objectKey", 1024);
    const parts = /^restricted\/([^/]+)\/objects\/([a-f0-9]{64})$/.exec(objectKey);
    if (!parts || !parseRestrictedChannelContentScope(decodeURIComponent(parts[1]!)) ||
        immutableContentObjectKey(decodeURIComponent(parts[1]!), parts[2]!) !== objectKey) {
      throw new ContentControlError("invalid_decision_storage", 400, "Decision storage scope is invalid");
    }
    return this.spaces.retryTransaction(requestId, "content.decisions.collect", spaceId, async tx => {
      await this.lockRestrictedObject(tx, spaceId, objectKey);
      const rows = await tx.query<QueryResultRow>({ name: "content_decision_gc_claim_v1",
        text: `SELECT g.* FROM data.content_gc_candidates g LEFT JOIN data.content_objects o
          ON o.space_id=g.space_id AND o.object_id=g.object_id
          WHERE g.space_id=$1 AND g.storage_key=$2
          AND ((o.object_id IS NULL AND g.reason='decision-upload-expired') OR
            (o.storage_key=g.storage_key AND o.checksum=g.content_hash AND o.gc_not_before <= clock_timestamp()))
          AND g.reason IN ('decision-expired','decision-upload-expired') AND g.not_before <= clock_timestamp() AND g.attempts < 100
          AND (g.status='pending' OR (g.status='leased' AND g.lease_until <= clock_timestamp()))
          FOR UPDATE OF g`, values: [spaceId, objectKey], maxRows: 1 });
      const row = rows[0];
      if (!row) return null;
      if (row.content_hash !== parts[2] || row.object_id !== `scoped:${decodeURIComponent(parts[1]!)}:sha256:${parts[2]}`) {
        throw new ContentControlError("invalid_decision_storage", 409, "Decision object identity is invalid");
      }
      const retained = await tx.query({ name: "content_decision_gc_retained_v1",
        text: `SELECT 1 WHERE EXISTS (SELECT 1 FROM data.content_refs WHERE space_id=$1 AND child_object_id=$2)
          OR EXISTS (SELECT 1 FROM data.blob_upload_intents WHERE space_id=$1 AND object_key=$3)`,
        values: [spaceId, row.object_id, objectKey], maxRows: 1 });
      if (retained.length) return null;
      const claimed = await tx.query<QueryResultRow>({ name: "content_decision_gc_lease_v1",
        text: `UPDATE data.content_gc_candidates SET status='leased', version=version+1,
          lease_until=clock_timestamp()+interval '5 minutes', attempts=attempts+1,
          last_checked_at=clock_timestamp(),updated_at=clock_timestamp()
          WHERE space_id=$1 AND object_id=$2 RETURNING version`,
        values: [spaceId, row.object_id], maxRows: 1 });
      const result = { objectKey, objectId: String(row.object_id), version: Number(claimed[0]!.version) };
      await this.commit(tx, { spaceId, commandId: `decision-gc:${crypto.randomUUID()}`, kind: "claim-decision-object",
        requestDigest: await digest(result), aggregateId: result.objectId,
        result: { objectId: result.objectId, version: result.version, status: "leased" }, now: new Date().toISOString() });
      return result;
    });
  }

  async completeDecisionObject(input: { requestId: string; spaceId: string; objectId: string; version: number }): Promise<boolean> {
    const { requestId, spaceId } = spaceRequest(input);
    const objectId = text(input.objectId, "objectId");
    const version = positive(input.version, "version");
    return this.spaces.retryTransaction(requestId, "content.decisions.collected", spaceId, async tx => {
      const rows = await tx.query({ name: "content_decision_gc_complete_v1",
        text: `UPDATE data.content_gc_candidates SET status='deleted',version=version+1,
          lease_until=NULL,last_checked_at=clock_timestamp(),updated_at=clock_timestamp()
          WHERE space_id=$1 AND object_id=$2 AND version=$3 AND status='leased'
            AND reason IN ('decision-expired','decision-upload-expired') RETURNING object_id`, values: [spaceId, objectId, version], maxRows: 1 });
      if (!rows.length) return false;
      await this.commit(tx, { spaceId, commandId: `decision-gc-done:${crypto.randomUUID()}`, kind: "complete-decision-object",
        requestDigest: await digest({ objectId, version }), aggregateId: objectId,
        result: { objectId, version: version + 1, status: "deleted" }, now: new Date().toISOString() });
      return true;
    });
  }

  /** Delete locked restricted refs in one batch, nominate newly unreferenced objects, and meter storage once. */
  private async expireRestrictedRefsBatch(
    tx: DatabaseTransaction,
    input: {
      spaceId: string;
      rows: readonly QueryResultRow[];
      now: string;
      mode: "decision" | "app_result";
      cutoff?: string;
    },
  ): Promise<void> {
    for (const row of input.rows) requireRestrictedRecordObject(row);
    if (!input.rows.length) return;
    const isDecision = input.mode === "decision";
    const targets = input.rows.map((row) => ({
      root_set_id: String(row.root_set_id),
      ref_id: String(row.ref_id),
      child_object_id: String(row.child_object_id),
      storage_key: String(row.storage_key),
      checksum: String(row.checksum),
      byte_length: Number(row.byte_length),
      not_before: isDecision
        ? new Date(Math.max(Date.parse(input.now) + GC_SAFETY_MS,
            new Date(row.gc_not_before as Date | string).getTime())).toISOString()
        : input.now,
    }));
    const deletePredicate = isDecision
      ? "AND r.owner_kind IN ('summon_decision','connector_result') AND r.created_at <= $4::timestamptz"
      : "AND r.owner_kind='connector_result'";
    const updateObjectsCte = isDecision
      ? ""
      : `, updated_objects AS (
          UPDATE data.content_objects o SET gc_not_before=$3
          FROM unreferenced u
          WHERE o.space_id=$1 AND o.object_id=u.child_object_id
        )`;
    const gcConflict = isDecision
      ? "DO NOTHING"
      : "DO UPDATE SET not_before=LEAST(data.content_gc_candidates.not_before,EXCLUDED.not_before)";
    const values = isDecision
      ? [input.spaceId, JSON.stringify(targets), input.now, input.cutoff]
      : [input.spaceId, JSON.stringify(targets), input.now];
    const released = (await tx.query<QueryResultRow & {
      released_objects: string | number; released_bytes: string | number;
    }>({
      name: isDecision ? "content_decision_ref_expire_batch_v1" : "content_app_results_ref_expire_batch_v1",
      text: `WITH targets AS MATERIALIZED (
          SELECT * FROM jsonb_to_recordset($2::jsonb) AS t(
            root_set_id text,ref_id text,child_object_id text,
            storage_key text,checksum text,byte_length bigint,not_before timestamptz
          )
        ), deleted_refs AS MATERIALIZED (
          DELETE FROM data.content_refs r USING targets t
          WHERE r.space_id=$1 AND r.root_set_id=t.root_set_id AND r.generation=0 AND r.ref_id=t.ref_id
            ${deletePredicate}
          RETURNING r.root_set_id,r.ref_id,r.child_object_id
        ), unreferenced AS MATERIALIZED (
          SELECT DISTINCT ON (t.child_object_id)
            t.child_object_id,t.storage_key,t.checksum,t.byte_length,t.not_before
          FROM targets t
          JOIN deleted_refs d ON d.root_set_id=t.root_set_id AND d.ref_id=t.ref_id
          WHERE NOT EXISTS (
            SELECT 1 FROM data.content_refs r
            WHERE r.space_id=$1 AND r.child_object_id=t.child_object_id
              AND NOT (r.generation=0 AND EXISTS (
                SELECT 1 FROM deleted_refs dd
                WHERE dd.root_set_id=r.root_set_id AND dd.ref_id=r.ref_id
              ))
          )
          ORDER BY t.child_object_id
        )${updateObjectsCte}, nominated AS (
          INSERT INTO data.content_gc_candidates
            (space_id,object_id,storage_key,content_hash,reason,unreferenced_at,not_before,
             status,version,lease_until,attempts,last_checked_at,created_at,updated_at)
          SELECT $1,u.child_object_id,u.storage_key,u.checksum,'decision-expired',$3,u.not_before,
            'pending',1,NULL,0,NULL,$3,$3
          FROM unreferenced u
          ON CONFLICT (space_id,object_id) ${gcConflict}
        )
        SELECT COUNT(*)::int AS released_objects,
          COALESCE(SUM(byte_length),0)::bigint AS released_bytes
        FROM unreferenced`,
      values,
      maxRows: 1,
    }))[0];
    const releasedObjects = Number(released?.released_objects ?? 0);
    if (releasedObjects > 0) await meterBlobStorage(tx, this.billing, {
      spaceId: input.spaceId, objects: -releasedObjects, bytes: -Number(released?.released_bytes ?? 0), now: input.now,
    });
  }

  private async publishDeletedRefRoutes(
    requestId: string,
    placement: SpacePlacement,
    refIds: readonly string[],
    source?: { routeVersion: number; updatedAt: string },
  ): Promise<void> {
    if (!refIds.length) return;
    await this.publishEntityRoutes(
      requestId, placement, "content-ref",
      refIds.map(refId => ({ entityId: refId, state: "deleted" as const, entityVersion: 2 })),
      source,
    );
  }

  /** Internal maintenance only: expire bounded decision refs, retaining GC safety.
   * This does not delete payload bytes; the content collector owns that step. */
  async expireDecisionRefs(input: { requestId: string; spaceId: string; limit?: number }):
    Promise<{ expired: number; refIds: string[] }> {
    const { requestId, spaceId, limit, now, cutoff } = maintenancePass(input, DECISION_RETENTION_MS);
    const placement = await this.spaces.resolve(requestId, "content.decisions.expire", spaceId);
    const result = await this.spaces.retryTransaction(requestId, "content.decisions.expire", placement, async tx => {
      const rows = await tx.query<QueryResultRow>({ name: "content_decision_expiry_lock_v1",
        text: `SELECT r.ref_id,r.root_set_id,r.child_object_id,o.storage_key,o.checksum,o.gc_not_before,o.byte_length
          FROM data.content_refs r JOIN data.content_objects o
            ON o.space_id=r.space_id AND o.object_id=r.child_object_id
          WHERE r.space_id=$1 AND r.generation=0 AND r.owner_kind IN ('summon_decision','connector_result')
            AND r.created_at <= $2::timestamptz
          ORDER BY r.created_at,r.ref_id LIMIT $3 FOR UPDATE OF r,o SKIP LOCKED`,
        values: [spaceId, cutoff, limit], maxRows: limit,
      });
      await this.expireRestrictedRefsBatch(tx, { spaceId, rows, now, mode: "decision", cutoff });
      const refIds = rows.map(row => String(row.ref_id));
      const payload = { expired: rows.length, refIds };
      const routeSource = rows.length ? await this.commitBatch(tx, {
        spaceId, commandId: `decision-expiry:${crypto.randomUUID()}`,
        kind: "expire-decision-refs", requestDigest: await digest({ spaceId, cutoff, refIds }),
        aggregateId: spaceId, result: payload, now }) : undefined;
      return { ...payload, routeSource };
    });
    await this.publishDeletedRefRoutes(requestId, placement, result.refIds, result.routeSource);
    return { expired: result.expired, refIds: result.refIds };
  }

  /**
   * A provider whose terms bound how long its results may be stored (Google
   * Cloud: 30 days, after which or on disconnect nothing may remain). Its
   * receipts and inbound events become tombstones, its execution summaries
   * and reasons are cleared, and its private originals lose their ref and
   * reach the collector at once, without the 31-day upload safety window:
   * an object still referenced or uploading is never claimed. A connection
   * no longer connected expires everything it left.
   */
  async expireAppResults(input: { requestId: string; spaceId: string; appId: string; retentionDays: number; limit?: number }):
    Promise<{ messages: number; annotations: number; executions: number; refs: number; cutoff: string }> {
    const { requestId, spaceId } = spaceRequest(input);
    const appId = text(input.appId, "appId", 80);
    const retentionDays = positive(input.retentionDays, "retentionDays", 3_650);
    const limit = positive(input.limit ?? 50, "limit", 100);
    const placement = await this.spaces.resolve(requestId, "content.app-results.expire", spaceId);
    const result = await this.spaces.retryTransaction(requestId, "content.app-results.expire", placement, async tx => {
      const now = new Date().toISOString();
      const retainedCutoff = retentionCutoffTimestamp(now, retentionDays);
      const executionPass = (await tx.query<QueryResultRow & { cutoff: Date | string; executions: string | number }>({
        name: "content_app_results_execution_clear_v2",
        text: `WITH cutoff_row AS MATERIALIZED (
            SELECT CASE WHEN EXISTS (
              SELECT 1 FROM data.app_connector_connections
              WHERE space_id=$1 AND provider_id=$2 AND status<>'disconnected'
            ) THEN $3::timestamptz ELSE $4::timestamptz END AS cutoff
          ), cleared AS (
            UPDATE data.app_connector_executions SET result_summary=NULL,reason=NULL,version=version+1,updated_at=$4
            WHERE execution_id IN (SELECT e.execution_id FROM data.app_connector_executions e, cutoff_row c
              WHERE e.space_id=$1 AND e.provider_id=$2 AND e.created_at <= c.cutoff
                AND e.status IN ('completed','failed','blocked') AND (e.result_summary IS NOT NULL OR e.reason IS NOT NULL)
              LIMIT $5 FOR UPDATE SKIP LOCKED) RETURNING execution_id
          ) SELECT (SELECT cutoff FROM cutoff_row) AS cutoff,
              (SELECT COUNT(*)::int FROM cleared) AS executions`,
        values: [spaceId, appId, retainedCutoff, now, limit], maxRows: 1 }))[0];
      const cutoff = executionPass?.cutoff ? storedIso(executionPass.cutoff) : now;
      const executions = Number(executionPass?.executions ?? 0);
      const messages = await expireAppAuthoredMessages(tx, { spaceId, appId, cutoff, now, limit });
      const annotations = await expireAppConnectorReceiptAnnotations(tx, { spaceId, appId, cutoff, now, limit });
      // Private originals are owned by the receipt (`…:<app>`) or the inbound event (`app:<app>:…`).
      const rows = await tx.query<QueryResultRow>({ name: "content_app_results_ref_lock_v2",
        text: `SELECT r.ref_id,r.root_set_id,r.child_object_id,o.storage_key,o.checksum,o.byte_length
          FROM data.content_refs r JOIN data.content_objects o
            ON o.space_id=r.space_id AND o.object_id=r.child_object_id
          WHERE r.space_id=$1 AND r.generation=0 AND r.owner_kind='connector_result'
            AND (right(r.owner_id, length($2)+1)=':'||$2 OR left(r.owner_id, length($2)+5)='app:'||$2||':')
            AND r.created_at <= $3::timestamptz
          ORDER BY r.created_at,r.ref_id LIMIT $4 FOR UPDATE OF r,o SKIP LOCKED`,
        values: [spaceId, appId, cutoff, limit], maxRows: limit });
      await this.expireRestrictedRefsBatch(tx, { spaceId, rows, now, mode: "app_result" });
      const refIds = rows.map(row => String(row.ref_id));
      const routeSource = refIds.length ? await this.commitBatch(tx, {
        spaceId, commandId: `app-results-expiry:${crypto.randomUUID()}`,
        kind: "expire-app-results", requestDigest: await digest({ spaceId, appId, cutoff, refIds }),
        aggregateId: spaceId, result: { expired: refIds.length, refIds }, now }) : undefined;
      return { messages, annotations, executions, refIds, cutoff, routeSource };
    });
    await this.publishDeletedRefRoutes(requestId, placement, result.refIds, result.routeSource);
    return {
      messages: result.messages, annotations: result.annotations,
      executions: result.executions, refs: result.refIds.length, cutoff: result.cutoff,
    };
  }

  /** When `expireAppResults` next has work for this provider, or null. */
  async nextAppResultsExpiry(input: { requestId: string; spaceId: string; appId: string; retentionDays: number }):
    Promise<number | null> {
    const { requestId, spaceId } = spaceRequest(input);
    const appId = text(input.appId, "appId", 80);
    const retentionDays = positive(input.retentionDays, "retentionDays", 3_650);
    return this.spaces.read(requestId, "content.app-results.next", spaceId, async tx => {
      const now = new Date().toISOString();
      const retainedCutoff = retentionCutoffTimestamp(now, retentionDays);
      const rows = await tx.query<QueryResultRow>({ name: "content_app_results_next_v5",
        text: `WITH cutoff_row AS MATERIALIZED (
            SELECT CASE WHEN EXISTS (
              SELECT 1 FROM data.app_connector_connections
              WHERE space_id=$1 AND provider_id=$2 AND status<>'disconnected'
            ) THEN $3::timestamptz ELSE $4::timestamptz END AS cutoff
          )
          SELECT (SELECT cutoff FROM cutoff_row) AS cutoff, MIN(created_at) AS oldest FROM (
            SELECT MIN(created_at) AS created_at FROM data.messages
              WHERE space_id=$1 AND container_kind='channel' AND author_kind='app' AND author_id=$2 AND deleted_at IS NULL
            UNION ALL SELECT MIN(created_at) FROM data.message_annotations
              WHERE space_id=$1 AND namespace=$5 AND payload_json->'connectorReceipt'->>'appId'=$2
            UNION ALL SELECT MIN(created_at) FROM data.app_connector_executions
              WHERE space_id=$1 AND provider_id=$2 AND status IN ('completed','failed','blocked')
                AND (result_summary IS NOT NULL OR reason IS NOT NULL)
            UNION ALL SELECT MIN(created_at) FROM data.content_refs
              WHERE space_id=$1 AND generation=0 AND owner_kind='connector_result'
                AND (right(owner_id, length($2)+1)=':'||$2 OR left(owner_id, length($2)+5)='app:'||$2||':')
          ) oldest`, values: [spaceId, appId, retainedCutoff, now, COMMAND_RESULT_ANNOTATION_NAMESPACE], maxRows: 1 });
      if (!rows[0]?.oldest) return null;
      const cutoff = rows[0].cutoff ? storedIso(rows[0].cutoff) : now;
      const oldest = new Date(rows[0].oldest as string | Date).getTime();
      // The cutoff trails now by the retention; whatever is older is due now.
      return Math.max(Date.parse(now), oldest + (Date.parse(now) - Date.parse(cutoff)));
    });
  }

  /** Active Spaces on this shard that currently have due retained-provider results. */
  async listSpacesWithDueAppResults(input: {
    requestId: string;
    providers: ReadonlyMap<string, number>;
    limit?: number;
  }): Promise<string[]> {
    const requestId = text(input.requestId, "requestId", 200);
    const limit = positive(input.limit ?? 25, "limit", 100);
    const entries = [...input.providers.entries()].map(([appId, retentionDays]) => ({
      app_id: text(appId, "appId", 80),
      retention_days: positive(retentionDays, "retentionDays", 3_650),
    }));
    if (entries.length === 0) return [];
    const now = new Date().toISOString();
    const rows = await this.database.transaction(
      { requestId, operation: "content.app-results.due-spaces", statement: "single_read" },
      (tx) => tx.query<QueryResultRow & { space_id: string }>({
        name: "content_app_results_due_spaces_v1",
        text: `WITH providers AS (
            SELECT p.app_id, p.retention_days,
              ($1::timestamptz - (p.retention_days::text || ' days')::interval) AS retained_cutoff
            FROM jsonb_to_recordset($2::jsonb) AS p(app_id text, retention_days int)
          ),
          candidates AS (
            SELECT c.space_id, c.provider_id AS app_id,
              CASE WHEN c.status <> 'disconnected' THEN p.retained_cutoff ELSE $1::timestamptz END AS cutoff
            FROM data.app_connector_connections c
            JOIN providers p ON p.app_id = c.provider_id
            UNION
            SELECT DISTINCT m.space_id, m.author_id AS app_id,
              CASE WHEN EXISTS (
                SELECT 1 FROM data.app_connector_connections c
                WHERE c.space_id = m.space_id AND c.provider_id = m.author_id AND c.status <> 'disconnected'
              ) THEN p.retained_cutoff ELSE $1::timestamptz END AS cutoff
            FROM providers p
            JOIN data.messages m ON m.container_kind = 'channel' AND m.author_kind = 'app' AND m.author_id = p.app_id
              AND m.deleted_at IS NULL AND m.created_at <= p.retained_cutoff
          )
          SELECT DISTINCT cand.space_id
          FROM candidates cand
          JOIN control.space_placement pl ON pl.space_id = cand.space_id
            AND pl.state = 'active' AND pl.target_shard_id IS NULL AND pl.shard_id = $3
          WHERE EXISTS (
              SELECT 1 FROM data.messages m
              WHERE m.space_id = cand.space_id AND m.container_kind = 'channel' AND m.author_kind = 'app' AND m.author_id = cand.app_id
                AND m.deleted_at IS NULL AND m.created_at <= cand.cutoff
            )
            OR EXISTS (
              SELECT 1 FROM data.message_annotations a
              WHERE a.space_id = cand.space_id AND a.namespace = $4
                AND a.payload_json->'connectorReceipt'->>'appId' = cand.app_id
                AND a.created_at <= cand.cutoff
            )
            OR EXISTS (
              SELECT 1 FROM data.app_connector_executions e
              WHERE e.space_id = cand.space_id AND e.provider_id = cand.app_id
                AND e.status IN ('completed','failed','blocked')
                AND (e.result_summary IS NOT NULL OR e.reason IS NOT NULL)
                AND e.created_at <= cand.cutoff
            )
            OR EXISTS (
              SELECT 1 FROM data.content_refs r
              WHERE r.space_id = cand.space_id AND r.generation = 0 AND r.owner_kind = 'connector_result'
                AND (right(r.owner_id, length(cand.app_id)+1) = ':' || cand.app_id
                     OR left(r.owner_id, length(cand.app_id)+5) = 'app:' || cand.app_id || ':')
                AND r.created_at <= cand.cutoff
            )
          ORDER BY cand.space_id
          LIMIT $5`,
        values: [now, JSON.stringify(entries), this.shardId, COMMAND_RESULT_ANNOTATION_NAMESPACE, limit],
        maxRows: limit,
      }),
    );
    return rows.map((row) => String(row.space_id));
  }

  private async removeHeldRef(tx: DatabaseTransaction, spaceId: string, rootSetId: string,
    refId: string, row: QueryResultRow, now: string, requestedAt?: string) {
    await tx.query({
      name: "content_ref_release_v1",
      text: `DELETE FROM data.content_refs WHERE space_id = $1 AND root_set_id = $2
        AND generation = 0 AND ref_id = $3`,
      values: [spaceId, rootSetId, refId], maxRows: 0,
    });
    const released = await this.releaseHeldObject(
      tx, spaceId, String(row.child_object_id), Number(row.byte_length), now);
    const requested = requestedAt ? new Date(requestedAt).getTime() : 0;
    const notBefore = new Date(Math.max(requested, Date.parse(now) + GC_SAFETY_MS,
      new Date(row.gc_not_before as Date | string).getTime())).toISOString();
    if (released) await tx.query({
      name: "content_gc_nominate_v1",
      text: `INSERT INTO data.content_gc_candidates
        (space_id,object_id,storage_key,content_hash,reason,unreferenced_at,not_before,
         status,version,lease_until,attempts,last_checked_at,created_at,updated_at)
        VALUES ($1,$2,$3,$4,'blob-unreferenced',$5,$6,'pending',1,NULL,0,NULL,$5,$5)
        ON CONFLICT (space_id,object_id) DO UPDATE SET
          not_before = GREATEST(data.content_gc_candidates.not_before,EXCLUDED.not_before),
          status = 'pending',version = data.content_gc_candidates.version + 1,
          lease_until = NULL,updated_at = EXCLUDED.updated_at`,
      values: [spaceId, row.child_object_id, row.storage_key, row.checksum, now, notBefore],
      maxRows: 0,
    });
    return notBefore;
  }

  /** Called only after the author/version checked discussion delete, in that same transaction. */
  async releaseCommentFilesInTx(tx: DatabaseTransaction, input: {
    requestId: string; spaceId: string; channelId: string; refIds: readonly string[]; now: string;
  }) {
    const { requestId, spaceId, channelId, refIds, now } = input;
    const scope = `channel:${channelId}`;
    const rows = await tx.query<QueryResultRow>({
      name: "document_comment_files_release_lock_v1",
      text: `SELECT r.ref_id, r.child_object_id, o.byte_length, o.storage_key, o.checksum, o.gc_not_before
        FROM data.content_refs r JOIN data.content_objects o
          ON o.space_id=r.space_id AND o.object_id=r.child_object_id
        WHERE r.space_id=$1 AND r.root_set_id=$2 AND r.generation=0
          AND r.owner_kind='document_comment' AND r.ref_id=ANY($3::text[])
        ORDER BY r.child_object_id, r.ref_id FOR UPDATE OF r,o`,
      values: [spaceId, scope, refIds], maxRows: refIds.length,
    });
    for (const row of rows) await this.removeHeldRef(tx, spaceId, scope, String(row.ref_id), row, now);
    return async () => {
      const placement = await this.spaces.resolve(requestId, "content.ref.release", spaceId);
      await this.publishEntityRoutes(requestId, placement, "content-ref",
        rows.map(row => ({ entityId: String(row.ref_id), state: "deleted", entityVersion: 2 })));
    };
  }

  async releaseRef(input: {
    requestId: string; commandId: string; refId: string; expectedRefVersion: number;
    notBefore?: string; principal: ContentPrincipal;
  }): Promise<Record<string, unknown>> {
    const { requestId, commandId } = command(input);
    const refId = text(input.refId, "refId");
    if (input.expectedRefVersion !== 1) throw new ContentControlError(
      "blob_ref_version_conflict", 409, "blob reference version changed",
    );
    const located = await this.locateRef(requestId, refId);
    const scope = await this.resolveScope(requestId, String(located.root_set_id));
    const requestDigest = await digest(input);
    const now = new Date().toISOString();
    const placement = await this.spaces.resolve(requestId, "content.ref.release", scope.spaceId);
    const result = await this.spaces.retryTransaction(requestId, "content.ref.release", placement, async (tx) => {
      if (scope.readerUserId) await this.authorize(tx, scope, input.principal, "content_terminalize");
      const prior = await this.replay(tx, scope.spaceId, commandId, "release-blob-ref", requestDigest);
      if (prior) return prior;
      await this.authorize(tx, scope, input.principal, "content_terminalize");
      const rows = await tx.query<QueryResultRow>({
        name: "content_ref_release_lock_v1",
        text: `SELECT r.*,o.storage_key,o.checksum,o.gc_not_before,o.byte_length
          FROM data.content_refs r JOIN data.content_objects o
            ON o.space_id = r.space_id AND o.object_id = r.child_object_id
          WHERE r.space_id = $1 AND r.root_set_id = $2 AND r.generation = 0
            AND r.ref_id = $3 FOR UPDATE OF r,o`,
        values: [scope.spaceId, located.root_set_id, refId], maxRows: 1,
      });
      const row = rows[0];
      if (row?.owner_kind === "document_comment") throw new ContentControlError(
        "forbidden", 403, "Comment attachments belong to the discussion",
      );
      if (!row) throw new ContentControlError("blob_ref_not_found", 404, "blob reference not found");
      const notBefore = await this.removeHeldRef(tx, scope.spaceId, String(located.root_set_id), refId, row, now, input.notBefore);
      const result = { released: true, refId, objectKey: row.storage_key,
        contentHash: row.checksum, notBefore };
      await this.commit(tx, { spaceId: scope.spaceId, commandId, kind: "release-blob-ref",
        requestDigest, aggregateId: refId, result, now });
      return result;
    });
    await this.publishEntityRoute(requestId, placement, "content-ref", refId, "deleted", 2);
    return result;
  }

  async sealAttachments(input: {
    requestId: string; channelId: string; messageId: string; actorUserId: string;
    attachments: Array<{ attachmentId: string; objectKey: string; contentHash: string;
      encodedBytes: number; mimeType: string; name: string;
      presentationResidual?: Record<string, unknown> }>;
  }): Promise<Record<string, unknown>[]> {
    const requestId = text(input.requestId, "requestId", 200);
    const channelId = text(input.channelId, "channelId");
    const messageId = text(input.messageId, "messageId");
    const actorUserId = text(input.actorUserId, "actorUserId");
    if (!Array.isArray(input.attachments) || input.attachments.length < 1) {
      throw new ContentControlError("invalid_command", 400, "Attachment count is invalid");
    }
    const scope = await this.resolveScope(requestId, `channel:${channelId}`);
    const now = new Date().toISOString();
    return this.spaces.retryTransaction(requestId, "content.attachment.seal", scope.spaceId, async (tx) => {
      await this.authorize(tx, scope, { kind: "user", id: actorUserId }, "content_new_work");
      const channels = await tx.query<QueryResultRow & { mode: string }>({
        name: "content_attachment_channel_v1",
        text: "SELECT mode FROM data.channels WHERE space_id = $1 AND channel_id = $2 LIMIT 1",
        values: [scope.spaceId, channelId], maxRows: 1,
      });
      if (!channels[0]) throw new ContentControlError("not_found", 404, "Channel not found");
      const rootSetId = channelVisibilityScope({ mode: channels[0].mode, channelId, spaceId: scope.spaceId });
      const seen = new Set<string>();
      const results: Record<string, unknown>[] = [];
      for (const attachment of input.attachments) {
        const attachmentId = text(attachment.attachmentId, "attachmentId");
        if (seen.has(attachmentId)) throw new ContentControlError(
          "invalid_command", 400, "Attachment IDs must be unique",
        );
        seen.add(attachmentId);
        const contentHash = hash(attachment.contentHash, "contentHash");
        const encodedBytes = positive(attachment.encodedBytes, "encodedBytes", MAX_BLOB_BYTES);
        if (attachment.objectKey !== `objects/${contentHash}`) throw new ContentControlError(
          "invalid_command", 400, "Attachment object metadata is invalid",
        );
        const refs = await tx.query<QueryResultRow>({
          name: "content_attachment_ref_lock_v1",
          text: `SELECT r.*,o.storage_key,o.checksum,o.byte_length FROM data.content_refs r
            JOIN data.content_objects o ON o.space_id = r.space_id AND o.object_id = r.child_object_id
            WHERE r.space_id = $1 AND r.root_set_id = $2 AND r.generation = 0
              AND r.owner_id = $3 AND r.owner_kind IN ('message_attachment','message-attachment')
              AND r.ref_id = $4 LIMIT 1 FOR UPDATE OF r`,
          values: [scope.spaceId, rootSetId, messageId, attachmentId], maxRows: 1,
        });
        const ref = refs[0];
        if (!ref || ref.storage_key !== attachment.objectKey || ref.checksum !== contentHash ||
            Number(ref.byte_length) !== encodedBytes) {
          throw new ContentControlError(
            "attachment_authority_conflict", 409, "Verified attachment ownership is unavailable",
          );
        }
        let descriptor = { attachmentId, channelId, messageId, ownerUserId: actorUserId,
          name: text(attachment.name, "name", 512), mimeType: text(attachment.mimeType, "mimeType", 200),
          version: 1, createdAt: now, updatedAt: now,
          ...(attachment.presentationResidual
            ? { presentationResidual: attachment.presentationResidual } : {}) };
        const encoded = new TextEncoder().encode(stable(descriptor));
        if (ref.owner_descriptor) {
          let existing: typeof descriptor;
          try {
            existing = JSON.parse(new TextDecoder().decode(
              ref.owner_descriptor as Uint8Array,
            )) as typeof descriptor;
          } catch {
            throw new ContentControlError(
              "attachment_authority_conflict", 409, "Attachment ownership descriptor is invalid",
            );
          }
          if (existing.attachmentId !== attachmentId || existing.channelId !== channelId ||
              existing.messageId !== messageId || existing.ownerUserId !== actorUserId ||
              existing.name !== descriptor.name || existing.mimeType !== descriptor.mimeType) {
            throw new ContentControlError(
            "attachment_authority_conflict", 409, "Attachment ownership is already bound differently",
            );
          }
          descriptor = existing;
        } else await tx.query({
          name: "content_attachment_bind_v1",
          text: `UPDATE data.content_refs SET owner_descriptor = $5
            WHERE space_id = $1 AND root_set_id = $2 AND generation = 0
              AND ref_id = $3 AND owner_id = $4 AND owner_descriptor IS NULL`,
          values: [scope.spaceId, rootSetId, attachmentId, messageId, encoded], maxRows: 0,
        });
        results.push({ id: attachmentId, channelId, messageId,
          kind: attachment.mimeType.startsWith("image/") ? "image"
            : attachment.mimeType.startsWith("video/") ? "video"
              : attachment.mimeType.startsWith("audio/") ? "audio" : "file",
          objectKey: attachment.objectKey, contentHash, size: encodedBytes,
          mimeType: descriptor.mimeType, name: descriptor.name, version: 1,
          ...descriptor.presentationResidual });
      }
      return results;
    });
  }
}

// Called inside the owning document transaction, after both selected ranges
// have passed authorization and revision checks. Never acquire from a bare hash.
export async function copySelectedDocumentMediaInTx(tx: DatabaseTransaction, input: {
  spaceId: string; pageId: string; channelId: string; hash: string; toPage: boolean;
}): Promise<boolean> {
  const { spaceId, pageId, channelId, hash, toPage } = input;
  const page = [PAGE_MEDIA_OWNER_KIND, pageId, pageMediaRefId(pageId, hash)];
  const flow = [CHANNEL_MEDIA_OWNER_KIND, channelId, channelMediaRefId(channelId, hash)];
  const rows = await tx.query<QueryResultRow>({
    name: "content_document_media_copy_v1",
    text: `WITH held AS (
      SELECT * FROM data.content_refs WHERE space_id=$1 AND generation=0
        AND (root_set_id=$2 OR ($10 AND root_set_id=$11))
        AND child_object_id=$3 AND owner_kind=$4 AND owner_id=$5 AND ref_id=$6 FOR SHARE
    ), acquired AS (
      INSERT INTO data.content_refs (space_id,root_set_id,generation,ref_id,owner_kind,owner_id,
        child_object_id,child_checksum,child_bytes,logical_bytes,created_at)
      SELECT space_id, CASE WHEN $10 OR NOT EXISTS (
        SELECT 1 FROM data.channels WHERE space_id=$1 AND channel_id=$8 AND mode='closed'
      ) THEN $2 ELSE $11 END,0,$9,$7,$8,child_object_id,child_checksum,child_bytes,logical_bytes,now()
      FROM held ON CONFLICT DO NOTHING RETURNING ref_id
    ) SELECT ref_id FROM acquired UNION ALL
      SELECT ref_id FROM data.content_refs WHERE space_id=$1 AND generation=0
        AND (root_set_id=$2 OR (NOT $10 AND root_set_id=$11))
        AND child_object_id=$3 AND owner_kind=$7 AND owner_id=$8 AND ref_id=$9 AND EXISTS (SELECT 1 FROM held)`,
    values: [spaceId, `space:${spaceId}`, `sha256:${hash}`, ...(toPage ? flow : page), ...(toPage ? page : flow),
      toPage, `channel:${channelId}`],
    maxRows: 1,
  });
  return rows.length === 1;
}
