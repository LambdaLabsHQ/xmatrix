import type { QueryResultRow } from "pg";
import type { BlockRevisionKind } from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import type { BlockActorRef, BlockRevisionRecord } from "./block-store.js";
import { DEFAULT_BLOCK_REVISION_RETENTION_POLICY } from "./block-store.js";
import { compact, optNum, optTrimmed } from "./row-codec.js";
import { storedIso } from "./stored-values.js";

/**
 * Phase 2 `data.block_revisions` write coalescing, retention, and read/undo
 * helpers (design page `bdc4bf6c` §2.5).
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

interface RevisionInsertSpec {
  revision: number;
  kind: BlockRevisionKind;
  snapshot: BlockRevisionWriteSnapshot;
  basedOnRevision: number | null;
  authors: readonly BlockActorRef[];
  sourceExecutionId: string | null;
  at: string;
}

const DEFAULT_COALESCE_WINDOW_MS =
  DEFAULT_BLOCK_REVISION_RETENTION_POLICY.coalesceWindowSeconds * 1_000;
const DEFAULT_MAX_FACT_REVISIONS =
  DEFAULT_BLOCK_REVISION_RETENTION_POLICY.maxFactBlockRevisions;

const BLOCK_REVISION_COLUMNS = `space_id, block_id, revision, kind, body, payload_bundle_base64,
  content_hash, based_on_revision, authors_json, source_container_id,
  source_execution_id, created_at, updated_at`;

const AUTHOR_KINDS = new Set(["user", "agent", "app", "system"]);
const nonEmptyStr = (value: unknown): string | undefined =>
  typeof value === "string" && value ? value : undefined;

function parseAuthors(value: unknown): BlockActorRef[] {
  if (!Array.isArray(value)) return [];
  const authors: BlockActorRef[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    const id = nonEmptyStr(record.id);
    if (typeof record.kind !== "string" || !AUTHOR_KINDS.has(record.kind) || !id) continue;
    authors.push(compact({
      kind: record.kind as BlockActorRef["kind"],
      id,
      label: nonEmptyStr(record.label),
      ownerUserId: nonEmptyStr(record.ownerUserId),
    }));
  }
  return authors;
}

function normalizeExecutionId(value: string | null | undefined): string | null {
  const trimmed = optTrimmed(value);
  return trimmed && trimmed.length <= 300 ? trimmed : null;
}

function serializeBlockRevisionRow(row: QueryResultRow): BlockRevisionRecord {
  return {
    spaceId: String(row.space_id),
    blockId: String(row.block_id),
    revision: Number(row.revision),
    kind: row.kind as BlockRevisionKind,
    contentHash: String(row.content_hash),
    body: (row.body as string | null) ?? null,
    payloadBundleBase64: (row.payload_bundle_base64 as string | null) ?? null,
    basedOnRevision: optNum(row.based_on_revision) ?? null,
    authors: parseAuthors(row.authors_json),
    sourceContainerId: (row.source_container_id as string | null) ?? null,
    sourceExecutionId: (row.source_execution_id as string | null) ?? null,
    createdAt: storedIso(row.created_at),
    updatedAt: storedIso(row.updated_at),
  };
}

/**
 * Pure coalescing predicate for `data.block_revisions` (design §2.5).
 * Returns `true` iff the incoming edit should update `latest` in place.
 */
export function shouldCoalesceBlockRevision(
  latest: BlockRevisionCoalesceLatest,
  incoming: BlockRevisionCoalesceIncoming,
  windowMs = DEFAULT_COALESCE_WINDOW_MS,
): boolean {
  if (latest.kind !== "edit" || incoming.kind !== "edit" || latest.authors.length !== 1) return false;
  const soleAuthor = latest.authors[0]!;
  if (soleAuthor.kind !== incoming.actor.kind || soleAuthor.id !== incoming.actor.id) return false;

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

const packRevisionCore = (row: RevisionInsertSpec): unknown[] => [
  row.revision, row.kind, row.snapshot.body, row.snapshot.payloadBundleBase64,
  row.snapshot.contentHash, row.basedOnRevision, JSON.stringify(row.authors),
];
const packRevisionTail = (row: RevisionInsertSpec): unknown[] => [
  row.sourceExecutionId, row.at, row.at,
];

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

  const latestRows = await tx.query<QueryResultRow>({
    name: "block_revision_latest_v1",
    text: `SELECT ${BLOCK_REVISION_COLUMNS}
      FROM data.block_revisions
      WHERE space_id = $1 AND block_id = $2
      ORDER BY revision DESC
      LIMIT 1`,
    values: [input.spaceId, input.blockId],
    maxRows: 1,
  });
  const latest = latestRows[0] ? serializeBlockRevisionRow(latestRows[0]) : undefined;

  const makeNext = (revision: number, baseRevision: number): RevisionInsertSpec => ({
    revision,
    kind: input.kind,
    snapshot: input.nextSnapshot,
    basedOnRevision: input.basedOnRevision ?? baseRevision,
    authors: [input.actor],
    sourceExecutionId,
    at: input.occurredAt,
  });

  let outcome: RecordBlockRevisionOutcome;
  if (!latest) {
    // Copy-on-first-edit: seed baseline + new revision atomically in one round trip.
    const nextRevision = Math.max(input.nextVersion, input.previousVersion + 1);
    const baseline: RevisionInsertSpec = {
      revision: input.previousVersion,
      kind: "create",
      snapshot: input.previousSnapshot,
      basedOnRevision: null,
      authors: [input.previousAuthor],
      sourceExecutionId: null,
      at: input.previousCreatedAt,
    };
    const nextRow = makeNext(nextRevision, input.previousVersion);
    await tx.query({
      name: "block_revision_insert_pair_v1",
      text: `INSERT INTO data.block_revisions (${BLOCK_REVISION_COLUMNS})
        VALUES
          ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12::timestamptz, $13::timestamptz),
          ($1, $2, $14, $15, $16, $17, $18, $19, $20::jsonb, $10, $21, $22::timestamptz, $23::timestamptz)`,
      values: [
        input.spaceId, input.blockId, ...packRevisionCore(baseline),
        input.sourceContainerId, ...packRevisionTail(baseline),
        ...packRevisionCore(nextRow), ...packRevisionTail(nextRow),
      ],
      maxRows: 0,
    });
    outcome = { action: "copy_on_first_edit", revision: nextRevision, seededInitialRevision: true };
  } else if (
    shouldCoalesceBlockRevision(
      { ...latest, sourceExecutionId: latest.sourceExecutionId ?? null },
      { kind: input.kind, actor: input.actor, sourceExecutionId, occurredAt: input.occurredAt },
      windowMs,
    )
  ) {
    await tx.query({
      name: "block_revision_coalesce_update_v1",
      text: `UPDATE data.block_revisions
        SET body = $4, payload_bundle_base64 = $5, content_hash = $6,
            updated_at = GREATEST(created_at, updated_at, $7::timestamptz)
        WHERE space_id = $1 AND block_id = $2 AND revision = $3`,
      values: [
        input.spaceId, input.blockId, latest.revision,
        input.nextSnapshot.body, input.nextSnapshot.payloadBundleBase64,
        input.nextSnapshot.contentHash, input.occurredAt,
      ],
      maxRows: 0,
    });
    outcome = { action: "coalesced", revision: latest.revision, seededInitialRevision: false };
  } else {
    const nextRevision = Math.max(input.nextVersion, latest.revision + 1);
    const nextRow = makeNext(nextRevision, latest.revision);
    await tx.query({
      name: "block_revision_insert_v1",
      text: `INSERT INTO data.block_revisions (${BLOCK_REVISION_COLUMNS})
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12::timestamptz, $13::timestamptz)`,
      values: [
        input.spaceId, input.blockId, ...packRevisionCore(nextRow),
        input.sourceContainerId, ...packRevisionTail(nextRow),
      ],
      maxRows: 0,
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
  const rows = await tx.query<QueryResultRow>({
    name: "block_revision_list_v1",
    text: `SELECT ${BLOCK_REVISION_COLUMNS}
      FROM data.block_revisions
      WHERE space_id = $1 AND block_id = $2
      ORDER BY revision DESC
      LIMIT $3`,
    values: [input.spaceId, input.blockId, limit],
    maxRows: limit,
  });
  return rows.map(serializeBlockRevisionRow);
}
