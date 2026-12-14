import type { QueryResultRow } from "pg";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { requireChannelCapability } from "./channel-capability-policy.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { PostgresSpacePlacementDirectory } from "./placement.js";

const MAX_DOCUMENT_RECOVERY_OP_IDS = 64;
const MAX_DOCUMENT_RECOVERY_OP_ID_LENGTH = 200;

export interface DocumentReadPrincipal {
  readonly kind: "user" | "agent";
  readonly id: string;
}

export function normalizeDocumentRecoveryOpIds(raw: unknown): readonly string[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > MAX_DOCUMENT_RECOVERY_OP_IDS) {
    throw new MessageAuthorityError("invalid_command", 400, "recoveryOpIds must be an array of at most 64 IDs");
  }
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") {
      throw new MessageAuthorityError("invalid_command", 400, "recoveryOpIds entries must be non-empty strings");
    }
    const trimmed = entry.trim();
    if (!trimmed || trimmed.length > MAX_DOCUMENT_RECOVERY_OP_ID_LENGTH) {
      throw new MessageAuthorityError("invalid_command", 400, "recoveryOpIds entries must be 1..200 characters");
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      normalized.push(trimmed);
    }
  }
  return normalized;
}

export async function querySettledDocumentRecoveryOps(
  transaction: DatabaseTransaction,
  input: { readonly spaceId: string; readonly docId: string; readonly opIds: readonly string[] },
): Promise<string[]> {
  if (input.opIds.length === 0) return [];
  const rows = await transaction.query<{ op_id: string }>({
    name: "document_settled_ops_query_v1",
    text: `SELECT op_id
      FROM data.document_settled_ops
      WHERE space_id = $1 AND doc_id = $2 AND op_id = ANY($3::text[])
      ORDER BY op_id ASC`,
    values: [input.spaceId, input.docId, [...input.opIds]],
    maxRows: MAX_DOCUMENT_RECOVERY_OP_IDS,
  });
  return rows.map((row) => String(row.op_id));
}

/**
 * Enforces at-most-once recovery settlement across concurrent or reordered
 * in-flight requests (different `commandId`s): if any requested `opId` was
 * already committed in `data.document_settled_ops`, fails closed with 409
 * `recovery_op_already_settled` strictly BEFORE mutating `data.messages`.
 */
export async function assertNoDuplicateSettledRecoveryOps(
  transaction: DatabaseTransaction,
  input: { readonly spaceId: string; readonly docId: string; readonly opIds: readonly string[] },
): Promise<void> {
  if (input.opIds.length === 0) return;
  const alreadySettled = await querySettledDocumentRecoveryOps(transaction, input);
  if (alreadySettled.length > 0) {
    throw new MessageAuthorityError(
      "recovery_op_already_settled",
      409,
      "Recovery operation was already settled",
      false,
      "recovery_op_already_settled",
      { settledRecoveryOpIds: alreadySettled },
    );
  }
}

export async function settleDocumentRecoveryOpsInTx(
  transaction: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly docId: string;
    readonly opIds: readonly string[];
    readonly appliedVersion: number;
    readonly allowInsert: boolean;
  },
): Promise<string[] | undefined> {
  if (input.opIds.length === 0) return undefined;
  if (input.allowInsert) {
    await transaction.query({
      name: "document_settled_ops_insert_v1",
      text: `INSERT INTO data.document_settled_ops (space_id, doc_id, op_id, outcome, applied_version)
        SELECT $1, $2, op_id, 'applied', $3
        FROM unnest($4::text[]) AS t(op_id)
        ON CONFLICT (space_id, doc_id, op_id) DO NOTHING`,
      values: [input.spaceId, input.docId, input.appliedVersion, [...input.opIds]],
      maxRows: 0,
    });
  }
  const settled = await querySettledDocumentRecoveryOps(transaction, {
    spaceId: input.spaceId,
    docId: input.docId,
    opIds: input.opIds,
  });
  return settled.length > 0 ? settled : undefined;
}

interface ReadableBlockRow extends QueryResultRow {
  channel_id: string;
  home_container_id?: string | null;
  entity_version: string | number;
  recalled_at: Date | string | null;
}

export async function readReadableChannelBlockRow<T extends ReadableBlockRow>(
  transaction: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly blockId: string;
    readonly principal: DocumentReadPrincipal;
  },
): Promise<{ readonly row: T; readonly homeContainerId: string }> {
  const err = (failure: { readonly code: string; readonly status: number; readonly message: string }) =>
    new MessageAuthorityError(failure.code, failure.status, failure.message);
  await requireChannelCapability(transaction, {
    spaceId: input.spaceId,
    channelId: input.channelId,
    principal: input.principal,
    capability: "message_content_read",
    error: err,
  });
  const rows = await transaction.query<T>({
    name: "block_revision_message_read_v1",
    text: `SELECT m.* FROM data.messages m
      WHERE m.space_id = $1 AND m.channel_id = $2 AND m.message_id = $3
        AND m.container_kind = 'channel'
        AND m.deleted_at IS NULL
      LIMIT 1`,
    values: [input.spaceId, input.channelId, input.blockId],
    maxRows: 1,
  });
  const row = rows[0];
  if (!row) throw new MessageAuthorityError("message_not_found", 404, "Block not found");
  const homeContainerId = typeof row.home_container_id === "string" && row.home_container_id.length > 0
    ? row.home_container_id
    : row.channel_id;
  if (homeContainerId !== input.channelId) {
    await requireChannelCapability(transaction, {
      spaceId: input.spaceId,
      channelId: homeContainerId,
      principal: input.principal,
      capability: "message_content_read",
      error: err,
    });
  }
  return { row, homeContainerId };
}

export async function listSettledDocumentOpIdsInTx(
  transaction: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly channelId: string;
    readonly blockId: string;
    readonly principal: DocumentReadPrincipal;
    readonly opIds: readonly string[];
  },
): Promise<{
  blockId: string;
  channelId: string;
  currentVersion: number;
  settledRecoveryOpIds: string[];
}> {
  const { row } = await readReadableChannelBlockRow<ReadableBlockRow>(transaction, input);
  const settledRecoveryOpIds = input.opIds.length > 0
    ? await querySettledDocumentRecoveryOps(transaction, {
        spaceId: input.spaceId,
        docId: input.blockId,
        opIds: input.opIds,
      })
    : [];
  return {
    blockId: input.blockId,
    channelId: input.channelId,
    currentVersion: Number(row.entity_version),
    settledRecoveryOpIds,
  };
}

export class PostgresDocumentSettledOpsRepository {
  private readonly placements: PostgresSpacePlacementDirectory;

  constructor(private readonly database: AuthorityDatabase) {
    this.placements = new PostgresSpacePlacementDirectory(database);
  }

  async listSettledDocumentOpIds(input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly blockId: string;
    readonly principal: DocumentReadPrincipal;
    readonly opIds: readonly string[];
  }): Promise<{
    blockId: string;
    channelId: string;
    currentVersion: number;
    settledRecoveryOpIds: string[];
  }> {
    const requestId = input.requestId.trim();
    const spaceId = input.spaceId.trim();
    const channelId = input.channelId.trim();
    const blockId = input.blockId.trim();
    if (!requestId || !spaceId || !channelId || !blockId) {
      throw new MessageAuthorityError("invalid_command", 400, "Missing required document identifier");
    }
    const opIds = normalizeDocumentRecoveryOpIds(input.opIds);
    const placement = await this.placements.resolve({ requestId, operation: "message.settled-ops" }, spaceId);
    if (placement.state !== "active" || !placement.shardId) {
      throw new MessageAuthorityError("space_placement_unavailable", 503, "Space placement is unavailable", true);
    }
    return this.database.transaction(
      {
        requestId,
        operation: "message.settled-ops",
        placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
      },
      (transaction) =>
        listSettledDocumentOpIdsInTx(transaction, {
          spaceId,
          channelId,
          blockId,
          principal: input.principal,
          opIds,
        }),
    );
  }
}
