import type { QueryResultRow } from "pg";
import type { DatabasePlacementContext } from "./context.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { MessageAuthorityError } from "./message-authority-error.js";

const DEFAULT_PENDING_LIMIT = 100;
const MAX_PENDING_LIMIT = 500;

interface StoredAgentInboxRow extends QueryResultRow {
  space_id: string;
  channel_id: string;
  inbox_id: string;
  target_instance_id: string | null;
  wake_kind: string;
  source_block_id: string | null;
  body: string;
  payload_json: unknown;
  created_at: Date | string;
  acknowledged_at: Date | string | null;
}

export interface AgentInboxEntry {
  readonly spaceId: string;
  readonly channelId: string;
  readonly inboxId: string;
  readonly targetInstanceId: string | null;
  readonly wakeKind: string;
  readonly sourceBlockId: string | null;
  readonly body: string;
  readonly payload: Record<string, unknown>;
  readonly createdAt: string;
  readonly acknowledgedAt: string | null;
}

export interface EnqueueAgentInboxInput {
  readonly requestId: string;
  readonly spaceId: string;
  readonly channelId: string;
  readonly inboxId: string;
  readonly targetInstanceId?: string | null;
  readonly wakeKind: string;
  readonly sourceBlockId?: string | null;
  readonly body: string;
  readonly payload?: Record<string, unknown>;
  readonly createdAt?: string;
  readonly placement?: DatabasePlacementContext;
}

function boundedField(value: string, field: string, maxLength = 300): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) {
    throw new MessageAuthorityError("invalid_command", 400, `${field} must be 1..${maxLength} characters`);
  }
  return trimmed;
}

function isoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function decodeAgentInboxRow(row: StoredAgentInboxRow): AgentInboxEntry {
  const payload = row.payload_json && typeof row.payload_json === "object" && !Array.isArray(row.payload_json)
    ? (row.payload_json as Record<string, unknown>)
    : {};
  return {
    spaceId: String(row.space_id),
    channelId: String(row.channel_id),
    inboxId: String(row.inbox_id),
    targetInstanceId: row.target_instance_id === null ? null : String(row.target_instance_id),
    wakeKind: String(row.wake_kind),
    sourceBlockId: row.source_block_id === null ? null : String(row.source_block_id),
    body: String(row.body),
    payload,
    createdAt: isoString(row.created_at),
    acknowledgedAt: row.acknowledged_at === null ? null : isoString(row.acknowledged_at),
  };
}

function validateChannelScope(input: {
  readonly requestId: string;
  readonly spaceId: string;
  readonly channelId: string;
}): { requestId: string; spaceId: string; channelId: string } {
  return {
    requestId: boundedField(input.requestId, "requestId", 200),
    spaceId: boundedField(input.spaceId, "spaceId"),
    channelId: boundedField(input.channelId, "channelId"),
  };
}

/** Reuse the caller's transaction when a block mutation owns the wake. */
export async function enqueueAgentInboxWakeInTransaction(
  tx: DatabaseTransaction,
  input: EnqueueAgentInboxInput,
): Promise<{ inserted: boolean }> {
  const { spaceId, channelId } = validateChannelScope(input);
  const inboxId = boundedField(input.inboxId, "inboxId");
  const wakeKind = boundedField(input.wakeKind, "wakeKind", 160);
  const targetInstanceId = input.targetInstanceId ? boundedField(input.targetInstanceId, "targetInstanceId") : null;
  const sourceBlockId = input.sourceBlockId ? boundedField(input.sourceBlockId, "sourceBlockId") : null;
  const createdAt = input.createdAt ?? new Date().toISOString();
  const payloadJson = JSON.stringify(input.payload ?? {});
  const rows = await tx.query<{ inbox_id: string }>({
    name: "agent_inbox_enqueue_v1",
    text: `INSERT INTO data.agent_inbox
      (space_id, channel_id, inbox_id, target_instance_id, wake_kind, source_block_id, body, payload_json, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::timestamptz)
      ON CONFLICT (space_id, channel_id, inbox_id) DO NOTHING
      RETURNING inbox_id`,
    values: [spaceId, channelId, inboxId, targetInstanceId, wakeKind, sourceBlockId, input.body, payloadJson, createdAt],
    maxRows: 1,
  });
  return { inserted: rows.length > 0 };
}

export class PostgresAgentInboxRepository {
  readonly #database: AuthorityDatabase;

  constructor(database: AuthorityDatabase) {
    this.#database = database;
  }

  #run<T>(
    requestId: string,
    operation: string,
    placement: DatabasePlacementContext | undefined,
    statement: "single_read" | undefined,
    fn: (tx: DatabaseTransaction) => Promise<T>,
  ): Promise<T> {
    return this.#database.transaction(
      {
        requestId,
        operation,
        ...(statement ? { statement } : {}),
        ...(placement ? { placement } : {}),
      },
      fn,
    );
  }

  async enqueue(input: EnqueueAgentInboxInput): Promise<{ inserted: boolean }> {
    return this.#run(boundedField(input.requestId, "requestId", 200), "agent_inbox.enqueue", input.placement, undefined,
      (tx) => enqueueAgentInboxWakeInTransaction(tx, input));
  }

  async listPendingForInstance(input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly instanceId: string;
    readonly wakeKind: string;
    readonly limit?: number;
    readonly placement?: DatabasePlacementContext;
  }): Promise<AgentInboxEntry[]> {
    const { requestId, spaceId, channelId } = validateChannelScope(input);
    const instanceId = boundedField(input.instanceId, "instanceId");
    const limit = Math.max(1, Math.min(MAX_PENDING_LIMIT, Math.trunc(input.limit ?? DEFAULT_PENDING_LIMIT)));
    return this.#run(requestId, "agent_inbox.list_pending", input.placement, "single_read", async (tx) => {
      const rows = await tx.query<StoredAgentInboxRow>({
        name: "agent_inbox_list_pending_v2",
        text: `SELECT space_id, channel_id, inbox_id, target_instance_id, wake_kind, source_block_id,
            body, payload_json, created_at, acknowledged_at
          FROM data.agent_inbox
          WHERE space_id = $1 AND channel_id = $2
            AND target_instance_id = $3 AND wake_kind = $5
            AND acknowledged_at IS NULL
          ORDER BY created_at ASC, inbox_id ASC
          LIMIT $4`,
        values: [spaceId, channelId, instanceId, limit, boundedField(input.wakeKind, "wakeKind", 160)],
        maxRows: limit,
      });
      return rows.map(decodeAgentInboxRow);
    });
  }

  async acknowledge(input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly inboxId: string;
    readonly instanceId: string;
    readonly wakeKind: string;
    readonly acknowledgedAt?: string;
    readonly placement?: DatabasePlacementContext;
  }): Promise<boolean> {
    const { requestId, spaceId, channelId } = validateChannelScope(input);
    const inboxId = boundedField(input.inboxId, "inboxId");
    const acknowledgedAt = input.acknowledgedAt ?? new Date().toISOString();
    return this.#run(requestId, "agent_inbox.acknowledge", input.placement, undefined, async (tx) => {
      const rows = await tx.query<{ inbox_id: string }>({
        name: "agent_inbox_acknowledge_v2",
        text: `UPDATE data.agent_inbox
          SET acknowledged_at = GREATEST(created_at, $4::timestamptz)
          WHERE space_id = $1 AND channel_id = $2 AND inbox_id = $3 AND acknowledged_at IS NULL
            AND target_instance_id = $5 AND wake_kind = $6
          RETURNING inbox_id`,
        values: [spaceId, channelId, inboxId, acknowledgedAt,
          boundedField(input.instanceId, "instanceId"), boundedField(input.wakeKind, "wakeKind", 160)],
        maxRows: 1,
      });
      return rows.length > 0;
    });
  }
}
