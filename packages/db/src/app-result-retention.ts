import { COMMAND_RESULT_ANNOTATION_NAMESPACE } from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import type { DatabaseTransaction } from "./contracts.js";

// Both expiry paths advance the existing document head from the same
// counters as the compatibility reader, without promoting legacy Channels.
export const RETENTION_DOCUMENT_HEAD_CTE = `document_heads AS (
        UPDATE data.channel_documents h SET content_revision = GREATEST(h.content_revision, c.content_revision),
          updated_at = GREATEST(h.updated_at, c.updated_at)
        FROM counters c WHERE h.space_id = c.space_id AND h.channel_id = c.channel_id
      )`;

/**
 * A provider's terms bound how long what it returned may be stored. Owned
 * `connectorReceipt` annotations on caller messages created at or before
 * `cutoff` are removed from `data.message_annotations` and
 * `data.messages.annotations_json`, and their recorded copies in
 * `data.message_mutations`, `data.outbox`, and `data.idempotency_keys` are
 * redacted in the same transaction so no provider payload remains.
 */
export async function expireAppConnectorReceiptAnnotations(transaction: DatabaseTransaction, input: {
  spaceId: string; appId: string; cutoff: string; now: string; limit: number;
}): Promise<number> {
  const rows = await transaction.query<QueryResultRow & { annotations: string | number }>({
    name: "message_app_retention_annotation_delete_batch_v2",
    text: `WITH due AS MATERIALIZED (
        SELECT a.annotation_id, a.channel_id, a.message_id, a.payload_json->'connectorReceipt'->>'id' AS receipt_id
        FROM data.message_annotations a
        WHERE a.space_id = $1
          AND a.namespace = $2
          AND a.payload_json->'connectorReceipt'->>'appId' = $3
          AND a.created_at <= $4::timestamptz
        ORDER BY a.created_at, a.annotation_id
        LIMIT $5
        FOR UPDATE OF a SKIP LOCKED
      ),
      cleared_inbox AS (
        UPDATE data.agent_inbox i
        SET body='',payload_json='{}'::jsonb,acknowledged_at=COALESCE(i.acknowledged_at,GREATEST(i.created_at,$6::timestamptz))
        FROM due
        WHERE i.space_id=$1 AND i.channel_id=due.channel_id AND i.source_block_id=due.message_id
          AND i.wake_kind='connector-receipt-wake'
          AND i.payload_json->'xmatrixConnectorReceiptWake'->>'receiptId'=due.receipt_id
      ),
      deleted_annotations AS (
        DELETE FROM data.message_annotations a
        USING due
        WHERE a.space_id = $1 AND a.annotation_id = due.annotation_id
        RETURNING due.annotation_id, due.channel_id, due.message_id
      ),
      affected_messages AS MATERIALIZED (
        SELECT channel_id, message_id, array_agg(annotation_id ORDER BY annotation_id) AS annotation_ids
        FROM deleted_annotations
        GROUP BY channel_id, message_id
      ),
      updated_messages AS (
        UPDATE data.messages m
        SET annotations_json = COALESCE((
              SELECT jsonb_agg(elem)
              FROM jsonb_array_elements(m.annotations_json) AS elem
              WHERE NOT (elem->>'id' = ANY(am.annotation_ids))
            ), '[]'::jsonb),
            entity_version = m.entity_version + 1,
            updated_at = $6
        FROM affected_messages am
        WHERE m.space_id = $1
          AND m.container_kind = 'channel'
          AND m.channel_id = am.channel_id
          AND m.message_id = am.message_id
        RETURNING m.channel_id, m.message_id, m.entity_version, am.annotation_ids
      ),
      document_blocks AS (
        UPDATE data.channel_document_blocks b SET entity_version = m.entity_version,
          updated_at = GREATEST(b.updated_at, $6)
        FROM updated_messages m
        WHERE b.space_id = $1 AND b.channel_id = m.channel_id AND b.block_id = m.message_id
      ),
      redacted_mutations AS (
        UPDATE data.message_mutations mm
        SET mutation_json = jsonb_build_object(
              'id', da.annotation_id,
              'namespace', $2::text,
              'redacted', true,
              'retention', $3::text
            )
        FROM deleted_annotations da
        WHERE mm.space_id = $1
          AND mm.message_id = da.message_id
          AND mm.mutation_kind = 'annotation'
          AND mm.mutation_json->>'id' = da.annotation_id
        RETURNING mm.message_id, mm.entity_version, da.annotation_id
      ),
      redacted_outbox AS (
        UPDATE data.outbox o
        SET payload_json = jsonb_build_object(
              'id', rm.annotation_id,
              'namespace', $2::text,
              'redacted', true,
              'retention', $3::text
            ),
            updated_at = $6
        FROM redacted_mutations rm
        WHERE o.outbox_id = 'message:' || $1 || ':' || rm.message_id || ':' || rm.entity_version
      ),
      redacted_idempotency AS (
        DELETE FROM data.idempotency_keys ik
        USING redacted_mutations rm
        WHERE ik.space_id = $1
          AND ik.idempotency_key = left('system-annotation:' || rm.annotation_id || ':' || rm.entity_version, 200)
      ),
      ledger_removed AS (
        INSERT INTO data.message_mutations
          (space_id, channel_id, message_id, entity_version, mutation_kind, mutation_json,
           actor_kind, actor_id, occurred_at)
        SELECT $1, um.channel_id, um.message_id, um.entity_version, 'annotation',
          jsonb_build_object(
            'removed', true, 'redacted', true, 'retention', $3::text,
            'namespace', $2::text, 'annotationIds', to_jsonb(um.annotation_ids)
          ),
          'system', 'xmatrix', $6
        FROM updated_messages um
      ),
      channel_deltas AS (
        SELECT channel_id, COUNT(*)::bigint AS delta
        FROM updated_messages
        GROUP BY channel_id
      ),
      counters AS (
        INSERT INTO data.channel_content_counters (space_id, channel_id, content_revision, updated_at)
        SELECT $1, cd.channel_id, cd.delta, $6 FROM channel_deltas cd
        ON CONFLICT (space_id, channel_id) DO UPDATE SET
          content_revision = data.channel_content_counters.content_revision + EXCLUDED.content_revision,
          updated_at = EXCLUDED.updated_at
        RETURNING space_id, channel_id, content_revision, updated_at
      ), ${RETENTION_DOCUMENT_HEAD_CTE}
      SELECT COUNT(*)::int AS annotations FROM deleted_annotations`,
    values: [input.spaceId, COMMAND_RESULT_ANNOTATION_NAMESPACE, input.appId, input.cutoff, input.limit, input.now],
    maxRows: 1,
  });
  return Number(rows[0]?.annotations ?? 0);
}
