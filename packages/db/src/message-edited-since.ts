import { createHash } from "node:crypto";
import type { QueryResultRow } from "pg";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { requireAuthorizedChannel } from "./channel-capability-policy.js";
import { DatabaseContractError } from "./errors.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { channelCapabilityInputCte, isPlainRecord, isoWith, runInSpaceTransaction } from "./message-control-shared.js";
import { hydrateHistoryAttachmentVersions } from "./message-history-attachments.js";
import { MESSAGE_ROW_SELECT_COLUMNS_ALIASED, serializeMessageRow, type MessageRow } from "./message-row.js";
import { compact, parseBoundedLimit } from "./row-codec.js";

const DEFAULT_EDITED_SINCE_LIMIT = 20;
const MAX_EDITED_SINCE_LIMIT = 50;
const formatIso = isoWith("corrupt_message_timestamp", "PostgreSQL timestamp is invalid");

/** Serialize the replay evidence consumed below for single and multi-block edits. */
export function editMutationPayload(
  recordDigest: string, bodyHash: string,
  input: { wakeMentionScope?: string | null; nextBody?: string | null; editedBy?: Record<string, unknown> | null },
) {
  const hasWake = typeof input.wakeMentionScope === "string" && typeof input.nextBody === "string";
  return compact({
    recordDigest,
    wakeMentionScope: input.wakeMentionScope ?? null,
    wakeBody: hasWake ? input.nextBody! : undefined,
    wakeBodyHash: hasWake ? bodyHash : undefined,
    wakeEditedBy: hasWake && input.editedBy ? input.editedBy : undefined,
  });
}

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
  editedBy?: Record<string, unknown> | null;
}

export interface ChannelEditedMessageRecord {
  message: Record<string, unknown>;
  /** Highest `entity_version` edited since `editedAfter` with a wake for existing peers. `null` for context-only mutations. */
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
    if (!isPlainRecord(item)) continue;
    const version = Number(item.version);
    const occurredAt = typeof item.occurredAt === "string" ? item.occurredAt : "";
    if (!Number.isSafeInteger(version) || version < 2 || !Number.isFinite(Date.parse(occurredAt))) continue;
    parsed.push({
      version,
      mentionScope: typeof item.mentionScope === "string" ? item.mentionScope : null,
      occurredAt: new Date(Date.parse(occurredAt)).toISOString(),
      body: typeof item.body === "string" ? item.body : null,
      bodyHash: typeof item.bodyHash === "string" ? item.bodyHash : null,
      editedBy: isPlainRecord(item.editedBy) ? item.editedBy : null,
    });
  }
  return parsed;
}

const badReq = (msg: string) => new MessageAuthorityError("invalid_request", 400, msg);

function requireId(value: unknown, field: string): string {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed || trimmed.length > 300) throw badReq(`${field} is invalid`);
  return trimmed;
}

function requireNonNegInt(value: unknown, field: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw badReq(`${field} is invalid`);
  return parsed;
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
  if (principalKind !== "user" && principalKind !== "agent") throw badReq("principal.kind is invalid");
  const principalId = requireId(input.principal.id, "principal.id");
  const editedAfterMs = Date.parse(input.editedAfter);
  if (!Number.isFinite(editedAfterMs)) throw badReq("editedAfter is invalid");
  const maxSequence = requireNonNegInt(input.maxSequence, "maxSequence");
  const limit = parseBoundedLimit(input.limit, DEFAULT_EDITED_SINCE_LIMIT, MAX_EDITED_SINCE_LIMIT,
    () => badReq(`limit must be between 1 and ${MAX_EDITED_SINCE_LIMIT}`));
  if (maxSequence === 0) return { entries: [], hasMore: false };

  let afterEditedAtIso: string | null = null;
  let afterSequenceVal: number | null = null;
  if (input.afterEditedAt !== undefined || input.afterSequence !== undefined) {
    const cursorMs = typeof input.afterEditedAt === "string" ? Date.parse(input.afterEditedAt) : Number.NaN;
    const cursorSeq = Number(input.afterSequence);
    if (!Number.isFinite(cursorMs) || !Number.isSafeInteger(cursorSeq) || cursorSeq < 0) {
      throw badReq("afterEditedAt/afterSequence cursor is invalid");
    }
    afterEditedAtIso = new Date(cursorMs).toISOString();
    afterSequenceVal = cursorSeq;
  }
  const snapshotFromSequence = input.snapshotFromSequence === undefined
    ? null : requireNonNegInt(input.snapshotFromSequence, "snapshotFromSequence");
  let seenVersionsJson: string | null = null;
  if (input.editedVersions !== undefined) {
    if (!isPlainRecord(input.editedVersions)) throw badReq("editedVersions is invalid");
    const entries = Object.entries(input.editedVersions);
    if (entries.length > 256) throw badReq("editedVersions exceeds limit");
    const clean: Record<string, number> = {};
    for (const [messageId, version] of entries) {
      const id = messageId.trim(), parsedVersion = Number(version);
      if (id && id.length <= 300 && Number.isSafeInteger(parsedVersion) && parsedVersion >= 1) clean[id] = parsedVersion;
    }
    seenVersionsJson = JSON.stringify(clean);
  }

  const read = <T>(callback: (transaction: DatabaseTransaction) => Promise<T>) =>
    runInSpaceTransaction(database, {
      requestId, operation: "message.edited_since", spaceId,
      resolvedPlacement: input.resolvedPlacement, singleRead: true,
    }, callback);

  const rows = await read((transaction) => transaction.query<EditedSinceRow>({
    name: "message_edited_since_v4",
    text: `WITH ${channelCapabilityInputCte("edited_input", "$1", "$2", "$3", "$4")},
      classified_edits AS (
        SELECT mm.message_id,
          mm.entity_version,
          mm.occurred_at,
          mm.actor_kind,
          mm.actor_id,
          mm.mutation_json->>'wakeMentionScope' AS wake_mention_scope,
          mm.mutation_json->>'wakeBody' AS wake_body,
          mm.mutation_json->>'wakeBodyHash' AS wake_body_hash,
          mm.mutation_json->'wakeEditedBy' AS wake_edited_by,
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
            WHEN mm.mutation_json ? 'wakeMentionScope'
              THEN (mm.mutation_json->>'wakeMentionScope') IS NOT NULL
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
                'bodyHash', ce.wake_body_hash,
                'editedBy', COALESCE(
                  ce.wake_edited_by,
                  CASE
                    WHEN ce.actor_kind IS NOT NULL THEN jsonb_build_object(
                      'kind', ce.actor_kind,
                      'label', ce.actor_id,
                      CASE WHEN ce.actor_kind = 'agent' THEN 'identityId' ELSE 'userId' END,
                      ce.actor_id
                    )
                  END
                )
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
  const entries = matched.map((row) => {
    const notifyMax = row.notify_agents_max_version == null ? null : Number(row.notify_agents_max_version);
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
  return compact({
    entries, hasMore,
    nextCursor: hasMore && lastEditedAt && Number.isSafeInteger(lastSequence)
      ? { editedAt: lastEditedAt, sequence: lastSequence } : undefined,
  });
}

const RUN_LAUNCH_WATERMARK_TOPIC = "runtime.run_launch_watermark";

function runLaunchWatermarkOutboxId(spaceId: string, runId: string): string {
  return `run-launch-wm:${createHash("sha256").update(`${spaceId}\x1f${runId}`, "utf8").digest("hex")}`;
}

/**
 * Records the exact launch-context snapshot watermark in lock-free `data.outbox`
 * (avoiding row-lock contention on `data.runs`) so legacy CLIs still catch up
 * from the true launch snapshot boundary instead of `run.createdAt`.
 */
export async function recordRunLaunchContextWatermark(
  database: AuthorityDatabase,
  input: { requestId: string; spaceId: string; runId: string; watermark: RunLaunchContextWatermark },
): Promise<void> {
  const requestId = requireId(input.requestId, "requestId"), spaceId = requireId(input.spaceId, "spaceId");
  const runId = requireId(input.runId, "runId");
  const snapshotMs = Date.parse(input.watermark.snapshotAt);
  if (!Number.isFinite(snapshotMs)) return;
  const validNonNeg = (value: unknown) =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  const payload = compact({
    snapshotAt: new Date(snapshotMs).toISOString(),
    contentRevision: validNonNeg(input.watermark.contentRevision),
    snapshotFromSequence: validNonNeg(input.watermark.snapshotFromSequence),
    editedVersions: input.watermark.editedVersions && Object.keys(input.watermark.editedVersions).length > 0
      ? input.watermark.editedVersions : undefined,
  });
  const now = new Date().toISOString();
  await runInSpaceTransaction(database, {
    requestId, operation: "runtime.run_launch_watermark", spaceId, retry: false,
  }, (transaction) => transaction.query({
    name: "delivered_outbox_record_upsert_v1",
    text: `INSERT INTO data.outbox
        (outbox_id, space_id, topic, aggregate_kind, aggregate_id, aggregate_sequence,
         payload_json, status, attempts, available_at, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'delivered', 0, $8::timestamptz, $8::timestamptz, $8::timestamptz)
      ON CONFLICT (outbox_id) DO UPDATE
      SET payload_json = EXCLUDED.payload_json, updated_at = EXCLUDED.updated_at`,
    values: [
      runLaunchWatermarkOutboxId(spaceId, runId), spaceId, RUN_LAUNCH_WATERMARK_TOPIC,
      "run_launch_watermark", runId, 1, JSON.stringify(payload), now,
    ],
    maxRows: 0,
  }));
}

/** Reads the launch-context snapshot watermark previously recorded for `runId` via PK lookup on `data.outbox`. */
export async function readRunLaunchContextWatermark(
  database: AuthorityDatabase,
  input: { requestId: string; spaceId: string; runId: string },
): Promise<RunLaunchContextWatermark | undefined> {
  const requestId = requireId(input.requestId, "requestId"), spaceId = requireId(input.spaceId, "spaceId");
  const runId = requireId(input.runId, "runId");
  const [row] = await runInSpaceTransaction(database, {
    requestId, operation: "runtime.run_launch_watermark_read", spaceId, singleRead: true,
  }, (transaction) => transaction.query<QueryResultRow & { payload_json: unknown }>({
    name: "runtime_run_launch_context_watermark_read_v1",
    text: `SELECT payload_json FROM data.outbox
      WHERE outbox_id = $1 AND space_id = $2 AND topic = $3 LIMIT 1`,
    values: [runLaunchWatermarkOutboxId(spaceId, runId), spaceId, RUN_LAUNCH_WATERMARK_TOPIC],
    maxRows: 1,
  }));
  const raw = row?.payload_json;
  if (!isPlainRecord(raw) || typeof raw.snapshotAt !== "string" || !Number.isFinite(Date.parse(raw.snapshotAt))) {
    return undefined;
  }
  return raw as unknown as RunLaunchContextWatermark;
}
