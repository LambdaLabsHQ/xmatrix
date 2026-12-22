import { AGENT_INBOX_INSTRUCTIONS, QUESTIONNAIRE_ANSWER_WAKE_KIND, type AgentInstructionKind } from "@xmatrix/protocol";
import { requireChannelCapability } from "./channel-capability-policy.js";
import type { QueryResultRow } from "pg";
import type { DatabasePlacementContext } from "./context.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";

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

/** Direct instruction ids are disjoint from the old message mirrors, which
 * were never consumed from this table. Do not replay or acknowledge mirrors. */
const directInstructions = Object.keys(AGENT_INBOX_INSTRUCTIONS.kinds);
const directWakeSql = `(wake_kind = '${QUESTIONNAIRE_ANSWER_WAKE_KIND}' OR
  starts_with(inbox_id, '${AGENT_INBOX_INSTRUCTIONS.idPrefix}'))`;

function replayKinds(wakeKind?: string): string[] {
  return wakeKind === undefined ? [QUESTIONNAIRE_ANSWER_WAKE_KIND, ...directInstructions]
    : [boundedField(wakeKind, "wakeKind", 160)];
}

export async function authorizeInstruction(tx: DatabaseTransaction, spaceId: string, channelId: string, actorUserId: string) {
  await requireChannelCapability(tx, {
    spaceId, channelId, principal: { kind: "user", id: boundedField(actorUserId, "actorUserId") },
    capability: "message_append", error: f => new MessageAuthorityError(f.code, f.status, f.message),
  });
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
    const context = {
      requestId,
      operation,
      ...(statement ? { statement } : {}),
      ...(placement ? { placement } : {}),
    };
    if (statement === "single_read") return this.#database.transaction(context, fn);
    return retryTransactionBeforeCommit(this.#database, context, fn);
  }

  async enqueue(input: EnqueueAgentInboxInput): Promise<{ inserted: boolean }> {
    return this.#run(boundedField(input.requestId, "requestId", 200), "agent_inbox.enqueue", input.placement, undefined,
      (tx) => enqueueAgentInboxWakeInTransaction(tx, input));
  }

  /** The caller supplies a server-derived target, never an address parsed
   * from prose. Co-writing is conversation-wide, with one ack per Instance. */
  async issue(input: EnqueueAgentInboxInput & {
    readonly actorUserId: string;
    readonly wakeKind: AgentInstructionKind;
    readonly ownerUserId?: string;
    readonly runId?: string;
  }): Promise<AgentInboxEntry[]> {
    const { spaceId, channelId, requestId } = validateChannelScope(input);
    const inboxId = boundedField(input.inboxId, "inboxId", 240);
    const coWrite = input.wakeKind === "page-co-write";
    if (!inboxId.startsWith(AGENT_INBOX_INSTRUCTIONS.idPrefix) || !directInstructions.includes(input.wakeKind) ||
        (!input.targetInstanceId && !coWrite)) {
      throw new MessageAuthorityError("invalid_command", 400, "Invalid Agent Inbox instruction");
    }
    const target = coWrite ? null : boundedField(input.targetInstanceId!, "targetInstanceId");
    const source = input.sourceBlockId ? boundedField(input.sourceBlockId, "sourceBlockId") : null;
    const payload = JSON.stringify(input.payload ?? {});
    return this.#run(requestId, "agent_inbox.issue", input.placement, undefined, async tx => {
      await authorizeInstruction(tx, spaceId, channelId, input.actorUserId);
      if (coWrite) {
        // Preserve the current launch instruction even if no Run exists yet.
        await tx.query({
          name: "agent_inbox_co_write_state_v1",
          text: `INSERT INTO data.agent_inbox
            (space_id,channel_id,inbox_id,wake_kind,body,payload_json,created_at,acknowledged_at)
            VALUES ($1,$2,'page-co-write:current','page-co-write','',$3::jsonb,now(),now())
            ON CONFLICT (space_id,channel_id,inbox_id) DO UPDATE
              SET payload_json=EXCLUDED.payload_json,created_at=now(),acknowledged_at=now()`,
          values: [spaceId, channelId, payload], maxRows: 0,
        });
      }
      const rows = await tx.query<StoredAgentInboxRow>({
        name: "agent_inbox_issue_v1",
        text: `INSERT INTO data.agent_inbox
          (space_id,channel_id,inbox_id,target_instance_id,wake_kind,source_block_id,body,payload_json,created_at)
          SELECT $1,$2,CASE WHEN $4::text IS NULL THEN $3 || ':' || i.channel_instance_id::text ELSE $3 END,
            i.instance_id,$5,$6,$7,$8::jsonb,clock_timestamp()
          FROM data.instances i JOIN data.runs r ON r.run_id=i.run_id AND r.channel_id=i.channel_id
          WHERE i.channel_id=$2 AND ($4::text IS NULL OR i.instance_id=$4)
            AND ($9::text IS NULL OR r.owner_user_id=$9) AND ($10::text IS NULL OR i.run_id=$10)
            AND ($4::text IS NOT NULL OR i.rest_state IS DISTINCT FROM 'stopped')
          ON CONFLICT (space_id,channel_id,inbox_id) DO NOTHING
          RETURNING *`,
        values: [spaceId, channelId, inboxId, target, input.wakeKind, source, input.body, payload,
          input.ownerUserId ?? null, input.runId ?? null],
        maxRows: coWrite ? MAX_PENDING_LIMIT : 1,
      });
      return rows.map(decodeAgentInboxRow);
    });
  }

  async coWriteState(input: { requestId: string; placement: DatabasePlacementContext; channelId: string }) {
    return this.#run(input.requestId, "agent_inbox.co_write", input.placement, "single_read", async tx => {
      const [row] = await tx.query<QueryResultRow>({
        name: "agent_inbox_co_write_read_v1",
        text: `SELECT payload_json->'xmatrixPageCoWrite' AS instruction FROM data.agent_inbox
          WHERE space_id=$1 AND channel_id=$2 AND inbox_id='page-co-write:current' AND wake_kind='page-co-write'`,
        values: [input.placement.spaceId, input.channelId], maxRows: 1,
      });
      return row?.instruction as unknown;
    });
  }

  async listPendingForInstance(input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly channelId: string;
    readonly instanceId: string;
    readonly wakeKind?: string;
    readonly limit?: number;
    readonly inboxId?: string;
    readonly afterInboxId?: string;
    readonly placement?: DatabasePlacementContext;
  }): Promise<AgentInboxEntry[]> {
    const { requestId, spaceId, channelId } = validateChannelScope(input);
    const instanceId = boundedField(input.instanceId, "instanceId");
    const limit = Math.max(1, Math.min(MAX_PENDING_LIMIT, Math.trunc(input.limit ?? DEFAULT_PENDING_LIMIT)));
    return this.#run(requestId, "agent_inbox.list_pending", input.placement, "single_read", async (tx) => {
      const rows = await tx.query<StoredAgentInboxRow>({
        name: "agent_inbox_list_pending_v3",
        text: `SELECT space_id, channel_id, inbox_id, target_instance_id, wake_kind, source_block_id,
            body, payload_json, created_at, acknowledged_at
          FROM data.agent_inbox
          WHERE space_id = $1 AND channel_id = $2
            AND target_instance_id = $3 AND wake_kind = ANY($5::text[]) AND ${directWakeSql}
            AND acknowledged_at IS NULL AND ($6::text IS NULL OR inbox_id=$6)
            AND ($7::text IS NULL OR (created_at, inbox_id) > (
              SELECT a.created_at, a.inbox_id FROM data.agent_inbox a
              WHERE a.space_id=$1 AND a.channel_id=$2 AND a.target_instance_id=$3 AND a.inbox_id=$7))
          ORDER BY created_at ASC, inbox_id ASC
          LIMIT $4`,
        values: [spaceId, channelId, instanceId, limit, replayKinds(input.wakeKind),
          input.inboxId ? boundedField(input.inboxId, "inboxId") : null,
          input.afterInboxId ? boundedField(input.afterInboxId, "afterInboxId") : null],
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
    readonly wakeKind?: string;
    readonly acknowledgedAt?: string;
    readonly placement?: DatabasePlacementContext;
  }): Promise<boolean> {
    const { requestId, spaceId, channelId } = validateChannelScope(input);
    const inboxId = boundedField(input.inboxId, "inboxId");
    const acknowledgedAt = input.acknowledgedAt ?? new Date().toISOString();
    return this.#run(requestId, "agent_inbox.acknowledge", input.placement, undefined, async (tx) => {
      const rows = await tx.query<{ inbox_id: string }>({
        name: "agent_inbox_acknowledge_v3",
        text: `UPDATE data.agent_inbox
          SET acknowledged_at = GREATEST(created_at, $4::timestamptz)
          WHERE space_id = $1 AND channel_id = $2 AND inbox_id = $3 AND acknowledged_at IS NULL
            AND target_instance_id = $5 AND wake_kind = ANY($6::text[]) AND ${directWakeSql}
          RETURNING inbox_id`,
        values: [spaceId, channelId, inboxId, acknowledgedAt,
          boundedField(input.instanceId, "instanceId"), replayKinds(input.wakeKind)],
        maxRows: 1,
      });
      return rows.length > 0;
    });
  }
}
