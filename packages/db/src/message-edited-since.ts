import { createHash } from "node:crypto";
import type { QueryResultRow } from "pg";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { channelCapabilityCte, requireAuthorizedChannel } from "./channel-capability-policy.js";
import { DatabaseContractError } from "./errors.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { hydrateHistoryAttachmentVersions } from "./message-history-attachments.js";
import {
  MESSAGE_ROW_SELECT_COLUMNS_ALIASED,
  serializeMessageRow,
  type MessageRow,
} from "./message-row.js";
import { PostgresSpacePlacementDirectory } from "./placement.js";
import { checkedStoredIso } from "./stored-values.js";

const DEFAULT_EDITED_SINCE_LIMIT = 20;
const MAX_EDITED_SINCE_LIMIT = 50;

export interface ChannelEditedMessagesSinceInput {
  requestId: string;
  spaceId: string;
  channelId: string;
  principal: { kind: "user" | "agent"; id: string };
  editedAfter: string;
  maxSequence: number;
  limit?: number;
  /** Lowest sequence covered by the caller's launch snapshot (for SQL pre-LIMIT filtering). */
  snapshotFromSequence?: number;
  /** Already-seen `entityVersion` per messageId in the caller's snapshot (for SQL pre-LIMIT filtering). */
  editedVersions?: Record<string, number>;
  /** Exclusive keyset cursor from the previous page's `nextCursor` (`editedAt`, `sequence`). */
  afterEditedAt?: string;
  afterSequence?: number;
  resolvedPlacement?: { shardId: string; placementEpoch: number };
}

export interface ChannelEditedMessagesCursor {
  editedAt: string;
  sequence: number;
}

export interface ChannelEditedMessagesSinceResult {
  entries: ChannelEditedMessageRecord[];
  hasMore: boolean;
  nextCursor?: ChannelEditedMessagesCursor;
}

export interface RunLaunchContextWatermark {
  snapshotAt: string;
  contentRevision?: number;
  snapshotFromSequence?: number;
  editedVersions?: Record<string, number>;
}

export interface ChannelEditedMessageNotifyVersion {
  version: number;
  mentionScope: string | null;
  occurredAt: string;
  body: string | null;
  bodyHash: string | null;
}

export interface ChannelEditedMessageRecord {
  message: Record<string, unknown>;
  /** Highest `entity_version` edited since `editedAfter` whose mutation requested Agent notification (`notifyAgents !== false`). `null` if only silent edits occurred. */
  notifyAgentsMaxVersion: number | null;
  /** Delta mention scope recorded on the highest waking edit (`wakeMentionScope`), or `null` when unscoped. */
  notifyMentionScope: string | null;
  /** All notifying edit versions since `editedAfter` in ascending version order, preserving earlier recipients when a later edit adds new mentions. */
  notifyingEdits: readonly ChannelEditedMessageNotifyVersion[];
}

type EditedSinceRow = Partial<MessageRow> & QueryResultRow & {
  history_authorized: boolean;
  notify_agents_max_version: string | number | null;
  notify_mention_scope: string | null;
  notifying_edits: unknown;
};

function parseNotifyingEdits(raw: unknown): ChannelEditedMessageNotifyVersion[] {
  if (!Array.isArray(raw)) return [];
  const parsed: ChannelEditedMessageNotifyVersion[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    const version = Number(record.version);
    const occurredAt = typeof record.occurredAt === "string" ? record.occurredAt : "";
    if (!Number.isSafeInteger(version) || version < 2 || !Number.isFinite(Date.parse(occurredAt))) continue;
    parsed.push({
      version,
      mentionScope: typeof record.mentionScope === "string" ? record.mentionScope : null,
      occurredAt: new Date(Date.parse(occurredAt)).toISOString(),
      body: typeof record.body === "string" ? record.body : null,
      bodyHash: typeof record.bodyHash === "string" ? record.bodyHash : null,
    });
  }
  return parsed;
}

function requireId(value: unknown, field: string): string {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed || trimmed.length > 300) {
    throw new MessageAuthorityError("invalid_request", 400, `${field} is invalid`);
  }
  return trimmed;
}

/**
 * Reads Channel messages at or below `maxSequence` that were edited at or after
 * `editedAfter`, using the covering `message_mutations_channel_idx` index.
 */
export async function readChannelEditedMessagesSince(
  database: AuthorityDatabase,
  input: ChannelEditedMessagesSinceInput,
): Promise<ChannelEditedMessagesSinceResult> {
  if (database.cacheMode !== "disabled") {
    throw new DatabaseContractError("Edited message catch-up requires uncached PostgreSQL");
  }
  const requestId = requireId(input.requestId, "requestId");
  const spaceId = requireId(input.spaceId, "spaceId");
  const channelId = requireId(input.channelId, "channelId");
  const principalKind = input.principal.kind;
  const principalId = principalKind === "user" || principalKind === "agent"
    ? requireId(input.principal.id, "principal.id")
    : (() => { throw new MessageAuthorityError("invalid_request", 400, "principal.kind is invalid"); })();
  const editedAfterMs = Date.parse(input.editedAfter);
  if (!Number.isFinite(editedAfterMs)) {
    throw new MessageAuthorityError("invalid_request", 400, "editedAfter is invalid");
  }
  const maxSequence = Number(input.maxSequence);
  if (!Number.isSafeInteger(maxSequence) || maxSequence < 0) {
    throw new MessageAuthorityError("invalid_request", 400, "maxSequence is invalid");
  }
  const limit = input.limit === undefined ? DEFAULT_EDITED_SINCE_LIMIT : Number(input.limit);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_EDITED_SINCE_LIMIT) {
    throw new MessageAuthorityError("invalid_request", 400, `limit must be between 1 and ${MAX_EDITED_SINCE_LIMIT}`);
  }
  if (maxSequence === 0) return { entries: [], hasMore: false };

  let afterEditedAtIso: string | null = null;
  let afterSequenceVal: number | null = null;
  if (input.afterEditedAt !== undefined || input.afterSequence !== undefined) {
    const cursorMs = typeof input.afterEditedAt === "string" ? Date.parse(input.afterEditedAt) : Number.NaN;
    const cursorSeq = Number(input.afterSequence);
    if (!Number.isFinite(cursorMs) || !Number.isSafeInteger(cursorSeq) || cursorSeq < 0) {
      throw new MessageAuthorityError("invalid_request", 400, "afterEditedAt/afterSequence cursor is invalid");
    }
    afterEditedAtIso = new Date(cursorMs).toISOString();
    afterSequenceVal = cursorSeq;
  }

  let snapshotFromSequence: number | null = null;
  if (input.snapshotFromSequence !== undefined) {
    const parsed = Number(input.snapshotFromSequence);
    if (!Number.isSafeInteger(parsed) || parsed < 0) {
      throw new MessageAuthorityError("invalid_request", 400, "snapshotFromSequence is invalid");
    }
    snapshotFromSequence = parsed;
  }
  let sanitizedEditedVersions: Record<string, number> | null = null;
  if (input.editedVersions !== undefined) {
    if (!input.editedVersions || typeof input.editedVersions !== "object" || Array.isArray(input.editedVersions)) {
      throw new MessageAuthorityError("invalid_request", 400, "editedVersions is invalid");
    }
    const entries = Object.entries(input.editedVersions);
    if (entries.length > 256) {
      throw new MessageAuthorityError("invalid_request", 400, "editedVersions exceeds limit");
    }
    const clean: Record<string, number> = {};
    for (const [messageId, version] of entries) {
      const id = messageId.trim();
      const parsedVersion = Number(version);
      if (id && id.length <= 300 && Number.isSafeInteger(parsedVersion) && parsedVersion >= 1) {
        clean[id] = parsedVersion;
      }
    }
    sanitizedEditedVersions = clean;
  }
  const seenVersionsJson = sanitizedEditedVersions !== null ? JSON.stringify(sanitizedEditedVersions) : null;

  const placement = input.resolvedPlacement ?? await new PostgresSpacePlacementDirectory(database).resolve(
    { requestId, operation: "message.edited_since.placement" },
    spaceId,
  );

  const read = <T>(callback: (transaction: DatabaseTransaction) => Promise<T>) =>
    database.transaction({
      requestId,
      operation: "message.edited_since",
      statement: "single_read",
      placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
    }, callback);

  const rows = await read((transaction) => transaction.query<EditedSinceRow>({
    name: "message_edited_since_v4",
    text: `WITH edited_input AS (
        SELECT $1::text AS space_id, $2::text AS channel_id,
          $3::text AS principal_kind, $4::text AS principal_id
      ), ${channelCapabilityCte({ capability: "message_content_read", inputCte: "edited_input" })},
      classified_edits AS (
        SELECT mm.message_id,
          mm.entity_version,
          mm.occurred_at,
          mm.mutation_json->>'wakeMentionScope' AS wake_mention_scope,
          mm.mutation_json->>'wakeBody' AS wake_body,
          mm.mutation_json->>'wakeBodyHash' AS wake_body_hash,
          CASE
            WHEN EXISTS (
              SELECT 1 FROM data.outbox o
              WHERE o.outbox_id = 'edit-notify:' || encode(
                  sha256(convert_to($1 || E'\x1f' || mm.message_id || E'\x1f' || mm.entity_version::text, 'UTF8')),
                  'hex'
                )
                AND o.space_id = $1
                AND o.topic = 'message.edit_notify_promote'
            ) THEN TRUE
            WHEN mm.mutation_json ? 'notifyAgents'
              THEN COALESCE((mm.mutation_json->>'notifyAgents')::boolean, FALSE)
            ELSE mm.actor_kind = 'user'
          END AS should_notify
        FROM data.message_mutations mm
        WHERE EXISTS (SELECT 1 FROM authorized_channel)
          AND mm.space_id = $1 AND mm.channel_id = $2
          AND mm.mutation_kind = 'edit'
          AND mm.occurred_at >= $5::timestamptz
      ),
      recent_edits AS MATERIALIZED (
        SELECT ce.message_id,
          MAX(ce.entity_version) FILTER (WHERE ce.should_notify) AS notify_agents_max_version,
          COALESCE(
            jsonb_agg(
              jsonb_build_object(
                'version', ce.entity_version,
                'mentionScope', ce.wake_mention_scope,
                'occurredAt', ce.occurred_at,
                'body', ce.wake_body,
                'bodyHash', ce.wake_body_hash
              ) ORDER BY ce.entity_version ASC
            ) FILTER (WHERE ce.should_notify),
            '[]'::jsonb
          ) AS notifying_edits
        FROM classified_edits ce
        GROUP BY ce.message_id
      ),
      matched_messages AS MATERIALIZED (
        SELECT re.notify_agents_max_version,
          re.notifying_edits,
          (SELECT nm.mutation_json->>'wakeMentionScope'
            FROM data.message_mutations nm
            WHERE re.notify_agents_max_version IS NOT NULL
              AND nm.space_id = $1 AND nm.message_id = re.message_id
              AND nm.entity_version = re.notify_agents_max_version
            LIMIT 1) AS notify_mention_scope,
          ${MESSAGE_ROW_SELECT_COLUMNS_ALIASED}
        FROM recent_edits re
        JOIN data.messages m
          ON m.space_id = $1 AND m.channel_id = $2 AND m.message_id = re.message_id
        WHERE m.deleted_at IS NULL
          AND m.recalled_at IS NULL
          AND m.timeline_sequence <= $6::bigint
          AND m.edited_at IS NOT NULL
          AND (
            $8::bigint IS NULL
            OR m.timeline_sequence < $8::bigint
            OR m.entity_version > COALESCE(NULLIF($9::jsonb ->> m.message_id, '')::bigint, 1)
          )
          AND (
            $8::bigint IS NOT NULL
            OR $9::jsonb IS NULL
            OR m.entity_version > COALESCE(NULLIF($9::jsonb ->> m.message_id, '')::bigint, 0)
          )
          AND (
            $10::timestamptz IS NULL
            OR (m.edited_at, m.timeline_sequence) > ($10::timestamptz, $11::bigint)
          )
        ORDER BY m.edited_at ASC, m.timeline_sequence ASC
        LIMIT $7
      ),
      edited_meta AS MATERIALIZED (
        SELECT COALESCE(granted.authorized, FALSE) AS history_authorized
        FROM (SELECT 1) one
        LEFT JOIN authorized_channel granted ON TRUE
      )
      SELECT meta.history_authorized, mm.*
      FROM edited_meta meta
      LEFT JOIN matched_messages mm ON meta.history_authorized
      ORDER BY mm.edited_at ASC, mm.timeline_sequence ASC`,
    values: [
      spaceId,
      channelId,
      principalKind,
      principalId,
      new Date(editedAfterMs).toISOString(),
      maxSequence,
      limit + 1,
      snapshotFromSequence,
      seenVersionsJson,
      afterEditedAtIso,
      afterSequenceVal,
    ],
    maxRows: limit + 2,
  }));

  requireAuthorizedChannel(
    rows[0]?.history_authorized,
    () => new MessageAuthorityError("forbidden", 403, "Channel message read is not authorized"),
  );
  const allMatched = rows.filter((row): row is EditedSinceRow & MessageRow => typeof row.message_id === "string");
  const hasMore = allMatched.length > limit;
  const matched = hasMore ? allMatched.slice(0, limit) : allMatched;
  if (matched.length > 0) {
    await read((transaction) => hydrateHistoryAttachmentVersions(transaction, spaceId, channelId, matched));
  }
  const formatIso = (value: Date | string | null): string | null =>
    value === null
      ? null
      : checkedStoredIso(value, () => new MessageAuthorityError("corrupt_message_timestamp", 500, "PostgreSQL timestamp is invalid"));

  const entries = matched.map((row) => {
    const notifyMax = row.notify_agents_max_version === null || row.notify_agents_max_version === undefined
      ? null
      : Number(row.notify_agents_max_version);
    return {
      message: serializeMessageRow(row, formatIso),
      notifyAgentsMaxVersion: notifyMax !== null && Number.isSafeInteger(notifyMax) && notifyMax > 0 ? notifyMax : null,
      notifyMentionScope: typeof row.notify_mention_scope === "string" ? row.notify_mention_scope : null,
      notifyingEdits: parseNotifyingEdits(row.notifying_edits),
    };
  });
  const lastRow = matched.at(-1);
  const lastEditedAt = lastRow ? formatIso(lastRow.edited_at) : null;
  const lastSequence = lastRow ? Number(lastRow.timeline_sequence) : Number.NaN;
  return {
    entries,
    hasMore,
    ...(hasMore && lastEditedAt && Number.isSafeInteger(lastSequence)
      ? { nextCursor: { editedAt: lastEditedAt, sequence: lastSequence } }
      : {}),
  };
}

const EDIT_NOTIFY_PROMOTE_TOPIC = "message.edit_notify_promote";
const RUN_LAUNCH_WATERMARK_TOPIC = "runtime.run_launch_watermark";

function hashedOutboxId(prefix: string, parts: readonly (string | number)[]): string {
  const digest = createHash("sha256").update(parts.join("\x1f"), "utf8").digest("hex");
  return `${prefix}:${digest}`;
}

function editNotifyOutboxId(spaceId: string, messageId: string, entityVersion: number): string {
  return hashedOutboxId("edit-notify", [spaceId, messageId, entityVersion]);
}

function runLaunchWatermarkOutboxId(spaceId: string, runId: string): string {
  return hashedOutboxId("run-launch-wm", [spaceId, runId]);
}

async function resolveEditMutationTarget(
  database: AuthorityDatabase,
  operation: string,
  input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    messageId: string;
    entityVersion: number;
  },
) {
  const requestId = requireId(input.requestId, "requestId");
  const spaceId = requireId(input.spaceId, "spaceId");
  const channelId = requireId(input.channelId, "channelId");
  const messageId = requireId(input.messageId, "messageId");
  const entityVersion = Number(input.entityVersion);
  if (!Number.isSafeInteger(entityVersion) || entityVersion < 2) return null;
  const placement = await new PostgresSpacePlacementDirectory(database).resolve(
    { requestId, operation: `${operation}.placement` },
    spaceId,
  );
  return { requestId, spaceId, channelId, messageId, entityVersion, placement };
}

async function writeDeliveredOutboxRecord(
  database: AuthorityDatabase,
  input: {
    requestId: string;
    operation: string;
    spaceId: string;
    outboxId: string;
    topic: string;
    aggregateKind: string;
    aggregateId: string;
    aggregateSequence: number;
    payload: Record<string, unknown>;
    placement: { shardId: string; placementEpoch: number };
  },
): Promise<void> {
  const now = new Date().toISOString();
  await database.transaction({
    requestId: input.requestId,
    operation: input.operation,
    placement: {
      spaceId: input.spaceId,
      shardId: input.placement.shardId,
      placementEpoch: input.placement.placementEpoch,
    },
  }, (transaction) => transaction.query({
    name: "delivered_outbox_record_upsert_v1",
    text: `INSERT INTO data.outbox
        (outbox_id, space_id, topic, aggregate_kind, aggregate_id, aggregate_sequence,
         payload_json, status, attempts, available_at, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'delivered', 0, $8::timestamptz, $8::timestamptz, $8::timestamptz)
      ON CONFLICT (outbox_id) DO UPDATE
      SET payload_json = EXCLUDED.payload_json, updated_at = EXCLUDED.updated_at`,
    values: [
      input.outboxId,
      input.spaceId,
      input.topic,
      input.aggregateKind,
      input.aggregateId,
      input.aggregateSequence,
      JSON.stringify(input.payload),
      now,
    ],
    maxRows: 0,
  }));
}

/**
 * Updates the persisted `notifyAgents` intent on an exact edit mutation row
 * (for example promoting a `defer_to_jev` edit from `false` to `true` once Jev
 * approves waking, before live broadcast).
 */
export async function setEditMutationNotify(
  database: AuthorityDatabase,
  input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    messageId: string;
    entityVersion: number;
    notifyAgents: boolean;
  },
): Promise<void> {
  const target = await resolveEditMutationTarget(database, "message.edit_set_notify", input);
  if (!target) return;
  await database.transaction({
    requestId: target.requestId,
    operation: "message.edit_set_notify",
    placement: {
      spaceId: target.spaceId,
      shardId: target.placement.shardId,
      placementEpoch: target.placement.placementEpoch,
    },
  }, (transaction) => transaction.query({
    name: "message_mutation_set_notify_v1",
    text: `UPDATE data.message_mutations
      SET mutation_json = mutation_json || jsonb_build_object('notifyAgents', $5::boolean)
      WHERE space_id = $1 AND channel_id = $2 AND message_id = $3
        AND entity_version = $4 AND mutation_kind = 'edit'`,
    values: [target.spaceId, target.channelId, target.messageId, target.entityVersion, input.notifyAgents === true],
    maxRows: 0,
  }));
}

/**
 * Persists a lock-free durable edit-notify promotion fallback in `data.outbox`
 * when `UPDATE data.message_mutations` exhausts retries (e.g. row lock timeout).
 * `readChannelEditedMessagesSince` checks this PK alongside `mutation_json`.
 */
export async function recordEditMutationNotifyFallback(
  database: AuthorityDatabase,
  input: {
    requestId: string;
    spaceId: string;
    channelId: string;
    messageId: string;
    entityVersion: number;
  },
): Promise<void> {
  const target = await resolveEditMutationTarget(database, "message.edit_notify_fallback", input);
  if (!target) return;
  await writeDeliveredOutboxRecord(database, {
    requestId: target.requestId,
    operation: "message.edit_notify_fallback",
    spaceId: target.spaceId,
    outboxId: editNotifyOutboxId(target.spaceId, target.messageId, target.entityVersion),
    topic: EDIT_NOTIFY_PROMOTE_TOPIC,
    aggregateKind: "message_edit_notify",
    aggregateId: target.messageId,
    aggregateSequence: target.entityVersion,
    payload: {
      channelId: target.channelId,
      messageId: target.messageId,
      entityVersion: target.entityVersion,
      notifyAgents: true,
    },
    placement: target.placement,
  });
}

/**
 * Records the exact launch-context snapshot watermark in lock-free `data.outbox`
 * (avoiding row-lock contention on `data.runs`) so legacy CLIs still catch up
 * from the true launch snapshot boundary instead of `run.createdAt`.
 */
export async function recordRunLaunchContextWatermark(
  database: AuthorityDatabase,
  input: {
    requestId: string;
    spaceId: string;
    runId: string;
    watermark: RunLaunchContextWatermark;
  },
): Promise<void> {
  const requestId = requireId(input.requestId, "requestId");
  const spaceId = requireId(input.spaceId, "spaceId");
  const runId = requireId(input.runId, "runId");
  const snapshotMs = Date.parse(input.watermark.snapshotAt);
  if (!Number.isFinite(snapshotMs)) return;
  const payload: RunLaunchContextWatermark = {
    snapshotAt: new Date(snapshotMs).toISOString(),
    ...(typeof input.watermark.contentRevision === "number" && Number.isSafeInteger(input.watermark.contentRevision) && input.watermark.contentRevision >= 0
      ? { contentRevision: input.watermark.contentRevision } : {}),
    ...(typeof input.watermark.snapshotFromSequence === "number" && Number.isSafeInteger(input.watermark.snapshotFromSequence) && input.watermark.snapshotFromSequence >= 0
      ? { snapshotFromSequence: input.watermark.snapshotFromSequence } : {}),
    ...(input.watermark.editedVersions && Object.keys(input.watermark.editedVersions).length > 0
      ? { editedVersions: input.watermark.editedVersions } : {}),
  };
  const placement = await new PostgresSpacePlacementDirectory(database).resolve(
    { requestId, operation: "runtime.run_launch_watermark.placement" },
    spaceId,
  );
  await writeDeliveredOutboxRecord(database, {
    requestId,
    operation: "runtime.run_launch_watermark",
    spaceId,
    outboxId: runLaunchWatermarkOutboxId(spaceId, runId),
    topic: RUN_LAUNCH_WATERMARK_TOPIC,
    aggregateKind: "run_launch_watermark",
    aggregateId: runId,
    aggregateSequence: 1,
    payload: payload as unknown as Record<string, unknown>,
    placement,
  });
}

/**
 * Reads the launch-context snapshot watermark previously recorded for `runId`
 * via PK lookup on `data.outbox`.
 */
export async function readRunLaunchContextWatermark(
  database: AuthorityDatabase,
  input: {
    requestId: string;
    spaceId: string;
    runId: string;
  },
): Promise<RunLaunchContextWatermark | undefined> {
  const requestId = requireId(input.requestId, "requestId");
  const spaceId = requireId(input.spaceId, "spaceId");
  const runId = requireId(input.runId, "runId");
  const placement = await new PostgresSpacePlacementDirectory(database).resolve(
    { requestId, operation: "runtime.run_launch_watermark_read.placement" },
    spaceId,
  );
  const rows = await database.transaction({
    requestId,
    operation: "runtime.run_launch_watermark_read",
    statement: "single_read",
    placement: { spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
  }, (transaction) => transaction.query<QueryResultRow & { payload_json: unknown }>({
    name: "runtime_run_launch_context_watermark_read_v1",
    text: `SELECT payload_json
      FROM data.outbox
      WHERE outbox_id = $1 AND space_id = $2 AND topic = $3
      LIMIT 1`,
    values: [runLaunchWatermarkOutboxId(spaceId, runId), spaceId, RUN_LAUNCH_WATERMARK_TOPIC],
    maxRows: 1,
  }));
  const raw = rows[0]?.payload_json;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const candidate = raw as Record<string, unknown>;
  if (typeof candidate.snapshotAt !== "string" || !Number.isFinite(Date.parse(candidate.snapshotAt))) {
    return undefined;
  }
  return candidate as unknown as RunLaunchContextWatermark;
}
