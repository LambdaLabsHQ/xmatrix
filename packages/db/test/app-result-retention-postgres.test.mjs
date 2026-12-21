import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { COMMAND_RESULT_ANNOTATION_NAMESPACE } from "@xmatrix/protocol";
import { createAuthorityDatabase, PostgresContentRepository, PostgresMessageRepository } from "../dist/index.js";
import { integration, isolatedPostgres, seedOwnedTestSpace } from "./postgres-database.fixture.mjs";

const DAY = 86_400_000;
const sha = (text) => createHash("sha256").update(text).digest("hex");

// Google Cloud's Access Tools terms (and Workspace's AI Tools Addendum): what @gcp returned may stay stored at most
// 30 days, and not after the connection is disconnected. Only real PostgreSQL
// proves the tombstones, cleared summaries and released private objects together.
integration("a retained provider's results expire at their retention and at once after disconnect", async () => {
  const f = await isolatedPostgres("app_result_retention", { shard: true });
  const database = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });
  const content = new PostgresContentRepository(database, "shard-0");
  const messagesRepo = new PostgresMessageRepository(database, "shard-0");
  const spaceId = "retention-space", owner = "retention-owner", channelId = "chan";
  const scope = `channel-user:${channelId}:${owner}`;
  const message = (id, authorKind, authorId, ageDays, sequence) => f.run(`INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,
       legacy_body,preview_json,created_at)
      VALUES ($1,$2,$3,$4,1,$5,$6,'xmatrix.message.text','hash','hot-inline',$3,
        now()-($7::float8 * interval '1 day'),now()-($7::float8 * interval '1 day'),$3,'cost: 12.34 USD','{"text":"cost"}',
        now()-($7::float8 * interval '1 day'))`, [spaceId, channelId, id, sequence, authorKind, authorId, ageDays]);
  const ownedReceipt = async (callerMessageId, appId, ageDays, body) => {
    const receiptId = `system:${callerMessageId}:${appId}`;
    const annotationId = `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:${callerMessageId}:connector:${receiptId}`;
    await messagesRepo.patchSystemAnnotation({
      requestId: `ann-${callerMessageId}-${appId}`, spaceId, channelId, messageId: callerMessageId,
      namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE, annotationId,
      transform: () => ({ connectorReceipt: { id: receiptId, appId, appName: appId, body, at: new Date().toISOString() } }),
    });
    await f.run(
      `UPDATE data.message_annotations SET created_at = now() - ($3::float8 * interval '1 day')
       WHERE space_id = $1 AND annotation_id = $2`,
      [spaceId, annotationId, ageDays],
    );
    return annotationId;
  };
  const execution = (id, providerId, ageDays) => f.run(`INSERT INTO data.app_connector_executions
      (execution_id,space_id,channel_id,message_id,provider_id,provider_name,status,reason,result_summary,
       requested_by,version,created_at,updated_at)
      VALUES ($1,$2,$3,$1,$4,$4,'completed','why','12.34 USD',$5,1,now()-($6::float8 * interval '1 day'),now()-($6::float8 * interval '1 day'))`,
    [id, spaceId, channelId, providerId, owner, ageDays]);
  const privateResult = async (ownerId, ageDays) => {
    const hash = sha(ownerId);
    await f.run(`INSERT INTO data.content_objects
        (space_id,object_id,object_kind,storage_key,checksum,byte_length,direct_child_count,direct_child_bytes,
         direct_children_digest,created_at,gc_not_before)
        VALUES ($1,$2,'xmatrix.blob.v1',$3,$4,10,0,0,$5,now()-($6::float8 * interval '1 day'),now()-($6::float8 * interval '1 day')+interval '31 days')`,
      [spaceId, `scoped:${scope}:sha256:${hash}`, `restricted/${encodeURIComponent(scope)}/objects/${hash}`, hash, sha(""), ageDays]);
    await f.run(`INSERT INTO data.content_refs
        (space_id,root_set_id,generation,ref_id,owner_kind,owner_id,child_object_id,child_checksum,child_bytes,logical_bytes,created_at)
        VALUES ($1,$2,0,$3,'connector_result',$4,$5,$6,10,10,now()-($7::float8 * interval '1 day'))`,
      [spaceId, scope, `connector-result:${ownerId}`, ownerId, `scoped:${scope}:sha256:${hash}`, hash, ageDays]);
    return `restricted/${encodeURIComponent(scope)}/objects/${hash}`;
  };
  try {
    await seedOwnedTestSpace(f.client, spaceId, owner);
    await f.run(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ($1,$2,$1,$1,'open',$1,1,'{}',now(),now())`, [channelId, spaceId]);
    await f.run(`INSERT INTO data.app_connector_connections(space_id,connection_id,version,provider_id,provider_name,status,auth_mode,
      scopes_json,secret_refs_json,capabilities_json,channel_ids_json,created_by,search_rank_sequence,created_at,updated_at)
      VALUES($1,$1||':gcp',1,'gcp','Google Cloud','configured','oauth','[]','[]','[]','[]',$2,$1,now(),now())`, [spaceId, owner]);
    await message("system:old:gcp", "app", "gcp", 40, 1);
    await message("connector-event:gcp:old", "app", "gcp", 30, 2);
    await message("system:new:gcp", "app", "gcp", 2, 3);
    await message("user-old", "user", owner, 40, 4);
    await message("system:old:sentry", "app", "sentry", 40, 5);
    await message("user-new", "user", owner, 2, 6);
    await f.run(`INSERT INTO data.channel_documents (space_id, channel_id, storage_mode)
      VALUES ($1, $2, 'document')`, [spaceId, channelId]);
    await f.run(`INSERT INTO data.channel_document_blocks
        (space_id, channel_id, block_id, position, entity_version, author_kind, author_id, body, metadata_json, created_at, updated_at)
      SELECT space_id, channel_id, message_id, timeline_sequence::text, entity_version, author_kind, author_id,
        legacy_body, preview_json, created_at, updated_at
      FROM data.messages WHERE space_id=$1 AND channel_id=$2`, [spaceId, channelId]);
    // Owned connectorReceipt annotations (#2999): old GCP receipt + sibling controls/sentry on the same caller message,
    // plus a fresh GCP receipt on a newer caller message.
    const oldGcpAnn = await ownedReceipt("user-old", "gcp", 40, "GCP SECRET COST 99.99 USD");
    await f.run(`INSERT INTO data.agent_inbox
      (space_id,channel_id,inbox_id,target_instance_id,wake_kind,source_block_id,body,payload_json,created_at)
      VALUES ($1,$2,'instruction:old','chan:1','connector-receipt-wake','user-old','old result',
        '{"xmatrixConnectorReceiptWake":{"receiptId":"system:user-old:gcp"}}',now())`, [spaceId, channelId]);
    const oldSentryAnn = await ownedReceipt("user-old", "sentry", 40, "SENTRY ISSUE 42");
    await messagesRepo.patchSystemAnnotation({
      requestId: "ann-controls", spaceId, channelId, messageId: "user-old",
      namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE,
      annotationId: `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:user-old:controls`,
      transform: () => ({ controls: [{ target: "self", kind: "effort", selected: "high" }] }),
    });
    const newGcpAnn = await ownedReceipt("user-new", "gcp", 2, "GCP FRESH COST 1.23 USD");
    await execution("exec-old", "gcp", 40);
    await execution("exec-new", "gcp", 2);
    await execution("exec-sentry", "sentry", 40);
    const oldKey = await privateResult("system:old:gcp", 29.5);
    // An inbound event's private read (Gmail notifications) is owned by the event message id.
    const eventKey = await privateResult("app:gcp:evt-old:chan", 29.5);
    await privateResult("system:new:gcp", 2);
    await privateResult("system:old:sentry", 29.5);

    assert.deepEqual(
      await content.listSpacesWithDueAppResults({ requestId: "due-spaces-1", providers: new Map([["gcp", 29]]) }),
      [spaceId],
      "sweep discovers a Space with due retained-provider results",
    );

    const first = await content.expireAppResults({ requestId: "expire-1", spaceId, appId: "gcp", retentionDays: 29 });
    assert.deepEqual(await f.run(`SELECT body,payload_json,acknowledged_at IS NOT NULL AS cleared
      FROM data.agent_inbox WHERE space_id=$1`, [spaceId]), [{ body: "", payload_json: {}, cleared: true }]);
    assert.deepEqual({ messages: first.messages, annotations: first.annotations, executions: first.executions, refs: first.refs },
      { messages: 2, annotations: 1, executions: 1, refs: 2 });
    const messages = Object.fromEntries((await f.run(`SELECT message_id,deleted_at IS NOT NULL AS deleted,payload_kind,
        legacy_body,preview_json,annotations_json FROM data.messages WHERE space_id=$1`, [spaceId])).map(row => [row.message_id, row]));
    const expiredBlocks = await f.run(`SELECT block_id FROM data.channel_document_blocks WHERE space_id=$1
        AND archived_at IS NOT NULL AND body='' AND metadata_json='{}' AND entity_version=2 ORDER BY block_id`, [spaceId]);
    assert.deepEqual(expiredBlocks.map(row => row.block_id), ["connector-event:gcp:old", "system:old:gcp"]);
    assert.deepEqual(await f.run(`SELECT d.content_revision = c.content_revision AS current
        FROM data.channel_documents d JOIN data.channel_content_counters c USING (space_id,channel_id)
        WHERE d.space_id=$1 AND d.channel_id=$2`, [spaceId, channelId]), [{ current: true }]);
    for (const id of ["system:old:gcp", "connector-event:gcp:old"]) {
      assert.deepEqual([messages[id].deleted, messages[id].payload_kind, messages[id].legacy_body, messages[id].preview_json],
        [true, "redacted", null, null], `${id} is a tombstone`);
    }
    for (const id of ["system:new:gcp", "user-old", "user-new", "system:old:sentry"]) {
      assert.equal(messages[id].deleted, false, `${id} stays`);
    }
    assert.deepEqual(
      messages["user-old"].annotations_json.map(a => a.id).sort(),
      [oldSentryAnn, `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:user-old:controls`].sort(),
      "expired GCP connectorReceipt is removed from caller annotations_json while sibling annotations stay",
    );
    assert.deepEqual(
      messages["user-new"].annotations_json.map(a => a.id),
      [newGcpAnn],
      "fresh GCP connectorReceipt stays on caller message",
    );
    assert.deepEqual(
      (await f.run(`SELECT annotation_id FROM data.message_annotations WHERE space_id=$1 ORDER BY annotation_id`, [spaceId]))
        .map(row => row.annotation_id),
      [newGcpAnn, `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:user-old:controls`, oldSentryAnn].sort(),
    );
    // No copy of the expired GCP receipt body remains in message_mutations, outbox, or idempotency_keys.
    assert.equal((await f.run(
      `SELECT COUNT(*)::int AS n FROM data.message_mutations WHERE space_id=$1 AND mutation_json::text LIKE '%GCP SECRET COST%'`,
      [spaceId],
    ))[0].n, 0, "message_mutations scrubbed for expired connectorReceipt");
    assert.equal((await f.run(
      `SELECT COUNT(*)::int AS n FROM data.outbox WHERE space_id=$1 AND payload_json::text LIKE '%GCP SECRET COST%'`,
      [spaceId],
    ))[0].n, 0, "outbox scrubbed for expired connectorReceipt");
    assert.equal((await f.run(
      `SELECT COUNT(*)::int AS n FROM data.idempotency_keys WHERE space_id=$1 AND result_json::text LIKE '%GCP SECRET COST%'`,
      [spaceId],
    ))[0].n, 0, "idempotency_keys removed for expired connectorReceipt");
    assert.equal((await f.run(
      `SELECT COUNT(*)::int AS n FROM data.message_mutations WHERE space_id=$1 AND mutation_json::text LIKE '%SENTRY ISSUE 42%'`,
      [spaceId],
    ))[0].n, 1, "other provider annotation ledger stays untouched");

    const ledger = await f.run(`SELECT message_id,actor_kind FROM data.message_mutations
      WHERE space_id=$1 AND mutation_kind='delete' ORDER BY message_id`, [spaceId]);
    assert.deepEqual(ledger.map(row => [row.message_id, row.actor_kind]),
      [["connector-event:gcp:old", "system"], ["system:old:gcp", "system"]]);
    const executions = Object.fromEntries((await f.run(`SELECT execution_id,result_summary,reason
      FROM data.app_connector_executions WHERE space_id=$1`, [spaceId])).map(row => [row.execution_id, row]));
    assert.deepEqual([executions["exec-old"].result_summary, executions["exec-old"].reason], [null, null]);
    assert.equal(executions["exec-new"].result_summary, "12.34 USD");
    assert.equal(executions["exec-sentry"].result_summary, "12.34 USD");
    assert.deepEqual((await f.run(`SELECT owner_id FROM data.content_refs WHERE space_id=$1 ORDER BY owner_id`, [spaceId]))
      .map(row => row.owner_id), ["system:new:gcp", "system:old:sentry"]);
    // The released private original is collectable now, not 31 days later.
    assert.deepEqual((await content.dueDecisionObjects({ requestId: "due-1", spaceId })).sort(), [oldKey, eventKey].sort());
    assert.ok(await content.claimDecisionObject({ requestId: "claim-1", spaceId, objectKey: oldKey }));
    assert.deepEqual(
      await content.listSpacesWithDueAppResults({ requestId: "due-spaces-2", providers: new Map([["gcp", 29]]) }),
      [],
      "sweep returns nothing once all due results are drained",
    );

    const next = await content.nextAppResultsExpiry({ requestId: "next-1", spaceId, appId: "gcp", retentionDays: 29 });
    assert.ok(next !== null && Math.abs(next - (Date.now() + 27 * DAY)) < 60_000, "the 2-day-old result is next, at 29 days");
    assert.deepEqual(await content.expireAppResults({ requestId: "expire-2", spaceId, appId: "gcp", retentionDays: 29 })
      .then(({ messages, annotations, executions, refs }) => ({ messages, annotations, executions, refs })),
      { messages: 0, annotations: 0, executions: 0, refs: 0 });

    // Disconnected: nothing it returned may remain (including fresh owned connectorReceipt annotations).
    await f.run("UPDATE data.app_connector_connections SET status='disconnected' WHERE space_id=$1 AND provider_id='gcp'", [spaceId]);
    assert.deepEqual(
      await content.listSpacesWithDueAppResults({ requestId: "due-spaces-3", providers: new Map([["gcp", 29]]) }),
      [spaceId],
      "sweep discovers a disconnected Space with fresh retained results",
    );
    assert.ok((await content.nextAppResultsExpiry({ requestId: "next-2", spaceId, appId: "gcp", retentionDays: 29 })) <= Date.now());
    const gone = await content.expireAppResults({ requestId: "expire-3", spaceId, appId: "gcp", retentionDays: 29 });
    assert.deepEqual({ messages: gone.messages, annotations: gone.annotations, executions: gone.executions, refs: gone.refs },
      { messages: 1, annotations: 1, executions: 1, refs: 1 });
    assert.equal(await content.nextAppResultsExpiry({ requestId: "next-3", spaceId, appId: "gcp", retentionDays: 29 }), null);
    assert.deepEqual(
      await content.listSpacesWithDueAppResults({ requestId: "due-spaces-4", providers: new Map([["gcp", 29]]) }),
      [],
    );
    assert.equal((await f.run(
      `SELECT COUNT(*)::int AS n FROM data.message_mutations WHERE space_id=$1 AND mutation_json::text LIKE '%GCP FRESH COST%'`,
      [spaceId],
    ))[0].n, 0, "disconnected GCP annotation scrubbed from message_mutations");
    assert.equal((await f.run(
      `SELECT COUNT(*)::int AS n FROM data.outbox WHERE space_id=$1 AND payload_json::text LIKE '%GCP FRESH COST%'`,
      [spaceId],
    ))[0].n, 0, "disconnected GCP annotation scrubbed from outbox");
    assert.equal((await f.run(`SELECT count(*)::int AS n FROM data.messages WHERE space_id=$1 AND deleted_at IS NULL`, [spaceId]))[0].n, 3,
      "the person's messages and the other provider's receipt stay");
    assert.ok(oldGcpAnn !== newGcpAnn);
  } finally { await f.close(); }
});
