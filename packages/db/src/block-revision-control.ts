import type { QueryResultRow } from "pg";
import type { BlockRevisionKind } from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import type { BlockActorRef, BlockRevisionRecord } from "./block-store.js";
import { DEFAULT_BLOCK_REVISION_RETENTION_POLICY } from "./block-store.js";

/**
 * Phase 2 `data.block_revisions` write coalescing, retention, and read/undo
 * helpers (design page `bdc4bf6c` §2.5).
 *
 * Rules:
 *   - Copy-on-first-edit: on a block's first edit/recall/delete, atomically
 *     record both the pre-mutation `v1` (`kind = 'create'`) snapshot and the
 *     new mutation row so untouched blocks consume zero rows.
 *   - Same-execution coalescing: consecutive `edit` mutations by the same
 *     author carrying the same non-empty `sourceExecutionId` update the active
 *     revision row in place.
 *   - 60-second window coalescing: consecutive `edit` mutations by the same
 *     author with no `sourceExecutionId` fold in place when elapsed time from
 *     the active revision's `updated_at` is `<= 60_000 ms`.
 *   - `create`, `recall`, `delete`, `restore`, cross-author, and
 *     cross-execution boundaries NEVER coalesce.
 *   - `fact` blocks retain at most 50 newest revision rows.
 */

export interface BlockRevisionCoalesceLatest {
  revision: number;
  kind: BlockRevisionKind;
  authors: readonly BlockActorRef[];
  sourceExecutionId: string | null;
  updatedAt: string;
}

export interface BlockRevisionCoalesceIncoming {
  kind: BlockRevisionKind;
  actor: BlockActorRef;
  sourceExecutionId: string | null;
  occurredAt: string;
}

interface StoredBlockRevisionRow extends QueryResultRow {
  space_id: string;
  block_id: string;
  revision: string | number;
  kind: string;
  body: string | null;
  payload_bundle_base64: string | null;
  content_hash: string;
  based_on_revision: string | number | null;
  authors_json: unknown;
  source_container_id: string | null;
  source_execution_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface BlockRevisionWriteSnapshot {
  body: string | null;
  payloadBundleBase64: string | null;
  contentHash: string;
}

export interface RecordBlockRevisionMutationInput {
  spaceId: string;
  blockId: string;
  sourceContainerId: string;
  previousVersion: number;
  nextVersion: number;
  kind: Extract<BlockRevisionKind, "edit" | "recall" | "delete" | "restore">;
  previousAuthor: BlockActorRef;
  previousCreatedAt: string;
  previousSnapshot: BlockRevisionWriteSnapshot;
  nextSnapshot: BlockRevisionWriteSnapshot;
  actor: BlockActorRef;
  sourceExecutionId?: string | null;
  basedOnRevision?: number | null;
  blockKind?: string | null;
  occurredAt: string;
  coalesceWindowMs?: number;
  maxFactRevisions?: number;
}

export interface RecordBlockRevisionOutcome {
  action: "copy_on_first_edit" | "coalesced" | "inserted";
  revision: number;
  seededInitialRevision: boolean;
}

const DEFAULT_COALESCE_WINDOW_MS =
  DEFAULT_BLOCK_REVISION_RETENTION_POLICY.coalesceWindowSeconds * 1_000;
const DEFAULT_MAX_FACT_REVISIONS =
  DEFAULT_BLOCK_REVISION_RETENTION_POLICY.maxFactBlockRevisions;

function isoTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function parseAuthors(value: unknown): BlockActorRef[] {
  if (!Array.isArray(value)) return [];
  const authors: BlockActorRef[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    const kind = record.kind;
    if ((kind !== "user" && kind !== "agent" && kind !== "app" && kind !== "system") ||
        typeof record.id !== "string" || !record.id) {
      continue;
    }
    authors.push({
      kind,
      id: record.id,
      ...(typeof record.label === "string" && record.label ? { label: record.label } : {}),
      ...(typeof record.ownerUserId === "string" && record.ownerUserId
        ? { ownerUserId: record.ownerUserId } : {}),
    });
  }
  return authors;
}

function sameAuthor(authors: readonly BlockActorRef[], actor: BlockActorRef): boolean {
  if (authors.length !== 1) return false;
  const first = authors[0]!;
  return first.kind === actor.kind && first.id === actor.id;
}

function normalizeExecutionId(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 300 ? trimmed : null;
}

function serializeBlockRevisionRow(row: StoredBlockRevisionRow): BlockRevisionRecord {
  return {
    spaceId: String(row.space_id),
    blockId: String(row.block_id),
    revision: Number(row.revision),
    kind: row.kind as BlockRevisionKind,
    contentHash: String(row.content_hash),
    body: row.body,
    payloadBundleBase64: row.payload_bundle_base64,
    basedOnRevision: row.based_on_revision === null ? null : Number(row.based_on_revision),
    authors: parseAuthors(row.authors_json),
    sourceContainerId: row.source_container_id,
    sourceExecutionId: row.source_execution_id,
    createdAt: isoTimestamp(row.created_at),
    updatedAt: isoTimestamp(row.updated_at),
  };
}

/**
 * Pure coalescing predicate for `data.block_revisions` (design §2.5).
 *
 * Returns `true` iff the incoming edit should update `latest` in place instead
 * of appending a new revision row.
 */
export function shouldCoalesceBlockRevision(
  latest: BlockRevisionCoalesceLatest,
  incoming: BlockRevisionCoalesceIncoming,
  windowMs = DEFAULT_COALESCE_WINDOW_MS,
): boolean {
  if (latest.kind !== "edit" || incoming.kind !== "edit") return false;
  if (!sameAuthor(latest.authors, incoming.actor)) return false;

  const latestExec = normalizeExecutionId(latest.sourceExecutionId);
  const incomingExec = normalizeExecutionId(incoming.sourceExecutionId);
  if (latestExec !== null || incomingExec !== null) {
    return latestExec !== null && incomingExec !== null && latestExec === incomingExec;
  }

  const latestMs = Date.parse(latest.updatedAt);
  const incomingMs = Date.parse(incoming.occurredAt);
  if (!Number.isFinite(latestMs) || !Number.isFinite(incomingMs)) return false;
  const elapsedMs = incomingMs - latestMs;
  return elapsedMs >= 0 && elapsedMs <= windowMs;
}

async function insertBlockRevisionRow(
  tx: DatabaseTransaction,
  input: {
    spaceId: string;
    blockId: string;
    revision: number;
    kind: BlockRevisionKind;
    snapshot: BlockRevisionWriteSnapshot;
    basedOnRevision: number | null;
    authors: readonly BlockActorRef[];
    sourceContainerId: string;
    sourceExecutionId: string | null;
    createdAt: string;
    updatedAt: string;
  },
): Promise<void> {
  await tx.query({
    name: "block_revision_insert_v1",
    text: `INSERT INTO data.block_revisions
      (space_id, block_id, revision, kind, body, payload_bundle_base64, content_hash,
       based_on_revision, authors_json, source_container_id, source_execution_id,
       created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12::timestamptz, $13::timestamptz)`,
    values: [
      input.spaceId,
      input.blockId,
      input.revision,
      input.kind,
      input.snapshot.body,
      input.snapshot.payloadBundleBase64,
      input.snapshot.contentHash,
      input.basedOnRevision,
      JSON.stringify(input.authors),
      input.sourceContainerId,
      input.sourceExecutionId,
      input.createdAt,
      input.updatedAt,
    ],
    maxRows: 0,
  });
}

async function insertBlockRevisionPair(
  tx: DatabaseTransaction,
  first: Parameters<typeof insertBlockRevisionRow>[1],
  second: Parameters<typeof insertBlockRevisionRow>[1],
): Promise<void> {
  await tx.query({
    name: "block_revision_insert_pair_v1",
    text: `INSERT INTO data.block_revisions
      (space_id, block_id, revision, kind, body, payload_bundle_base64, content_hash,
       based_on_revision, authors_json, source_container_id, source_execution_id,
       created_at, updated_at)
      VALUES
        ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12::timestamptz, $13::timestamptz),
        ($1, $2, $14, $15, $16, $17, $18, $19, $20::jsonb, $10, $21, $22::timestamptz, $23::timestamptz)`,
    values: [
      first.spaceId,
      first.blockId,
      first.revision,
      first.kind,
      first.snapshot.body,
      first.snapshot.payloadBundleBase64,
      first.snapshot.contentHash,
      first.basedOnRevision,
      JSON.stringify(first.authors),
      first.sourceContainerId,
      first.sourceExecutionId,
      first.createdAt,
      first.updatedAt,
      second.revision,
      second.kind,
      second.snapshot.body,
      second.snapshot.payloadBundleBase64,
      second.snapshot.contentHash,
      second.basedOnRevision,
      JSON.stringify(second.authors),
      second.sourceExecutionId,
      second.createdAt,
      second.updatedAt,
    ],
    maxRows: 0,
  });
}

/**
 * Record a block content mutation into `data.block_revisions` inside the
 * caller's row-locked message mutation transaction.
 */
export async function recordBlockRevisionMutation(
  tx: DatabaseTransaction,
  input: RecordBlockRevisionMutationInput,
): Promise<RecordBlockRevisionOutcome> {
  const sourceExecutionId = normalizeExecutionId(input.sourceExecutionId);
  const windowMs = input.coalesceWindowMs ?? DEFAULT_COALESCE_WINDOW_MS;
  const maxFactRevisions = input.maxFactRevisions ?? DEFAULT_MAX_FACT_REVISIONS;

  const latestRows = await tx.query<StoredBlockRevisionRow>({
    name: "block_revision_latest_v1",
    text: `SELECT space_id, block_id, revision, kind, body, payload_bundle_base64,
        content_hash, based_on_revision, authors_json, source_container_id,
        source_execution_id, created_at, updated_at
      FROM data.block_revisions
      WHERE space_id = $1 AND block_id = $2
      ORDER BY revision DESC
      LIMIT 1`,
    values: [input.spaceId, input.blockId],
    maxRows: 1,
  });
  const latest = latestRows[0] ? serializeBlockRevisionRow(latestRows[0]) : undefined;

  let outcome: RecordBlockRevisionOutcome;
  if (!latest) {
    // Copy-on-first-edit: seed the pre-mutation baseline and the new revision
    // in one round trip so undo can always step back to the original content.
    const nextRevision = Math.max(input.nextVersion, input.previousVersion + 1);
    await insertBlockRevisionPair(tx, {
      spaceId: input.spaceId,
      blockId: input.blockId,
      revision: input.previousVersion,
      kind: "create",
      snapshot: input.previousSnapshot,
      basedOnRevision: null,
      authors: [input.previousAuthor],
      sourceContainerId: input.sourceContainerId,
      sourceExecutionId: null,
      createdAt: input.previousCreatedAt,
      updatedAt: input.previousCreatedAt,
    }, {
      spaceId: input.spaceId,
      blockId: input.blockId,
      revision: nextRevision,
      kind: input.kind,
      snapshot: input.nextSnapshot,
      basedOnRevision: input.basedOnRevision ?? input.previousVersion,
      authors: [input.actor],
      sourceContainerId: input.sourceContainerId,
      sourceExecutionId,
      createdAt: input.occurredAt,
      updatedAt: input.occurredAt,
    });
    outcome = { action: "copy_on_first_edit", revision: nextRevision, seededInitialRevision: true };
  } else if (
    shouldCoalesceBlockRevision(
      {
        revision: latest.revision,
        kind: latest.kind,
        authors: latest.authors,
        sourceExecutionId: latest.sourceExecutionId ?? null,
        updatedAt: latest.updatedAt,
      },
      {
        kind: input.kind,
        actor: input.actor,
        sourceExecutionId,
        occurredAt: input.occurredAt,
      },
      windowMs,
    )
  ) {
    await tx.query({
      name: "block_revision_coalesce_update_v1",
      text: `UPDATE data.block_revisions
        SET body = $4,
            payload_bundle_base64 = $5,
            content_hash = $6,
            updated_at = GREATEST(created_at, updated_at, $7::timestamptz)
        WHERE space_id = $1 AND block_id = $2 AND revision = $3`,
      values: [
        input.spaceId,
        input.blockId,
        latest.revision,
        input.nextSnapshot.body,
        input.nextSnapshot.payloadBundleBase64,
        input.nextSnapshot.contentHash,
        input.occurredAt,
      ],
      maxRows: 0,
    });
    outcome = { action: "coalesced", revision: latest.revision, seededInitialRevision: false };
  } else {
    const nextRevision = Math.max(input.nextVersion, latest.revision + 1);
    await insertBlockRevisionRow(tx, {
      spaceId: input.spaceId,
      blockId: input.blockId,
      revision: nextRevision,
      kind: input.kind,
      snapshot: input.nextSnapshot,
      basedOnRevision: input.basedOnRevision ?? latest.revision,
      authors: [input.actor],
      sourceContainerId: input.sourceContainerId,
      sourceExecutionId,
      createdAt: input.occurredAt,
      updatedAt: input.occurredAt,
    });
    outcome = { action: "inserted", revision: nextRevision, seededInitialRevision: false };
  }

  if (input.blockKind === "fact" && maxFactRevisions >= 1) {
    await tx.query({
      name: "block_revision_prune_fact_cap_v1",
      text: `DELETE FROM data.block_revisions
        WHERE space_id = $1 AND block_id = $2
          AND revision NOT IN (
            SELECT revision FROM data.block_revisions
            WHERE space_id = $1 AND block_id = $2
            ORDER BY revision DESC
            LIMIT $3
          )`,
      values: [input.spaceId, input.blockId, maxFactRevisions],
      maxRows: 0,
    });
  }

  return outcome;
}

/** Read newest-first revisions of a single block from `data.block_revisions`. */
export async function listStoredBlockRevisions(
  tx: DatabaseTransaction,
  input: { spaceId: string; blockId: string; limit: number },
): Promise<BlockRevisionRecord[]> {
  const limit = Math.min(Math.max(1, Math.trunc(input.limit)), 100);
  const rows = await tx.query<StoredBlockRevisionRow>({
    name: "block_revision_list_v1",
    text: `SELECT space_id, block_id, revision, kind, body, payload_bundle_base64,
        content_hash, based_on_revision, authors_json, source_container_id,
        source_execution_id, created_at, updated_at
      FROM data.block_revisions
      WHERE space_id = $1 AND block_id = $2
      ORDER BY revision DESC
      LIMIT $3`,
    values: [input.spaceId, input.blockId, limit],
    maxRows: limit,
  });
  return rows.map(serializeBlockRevisionRow);
}
