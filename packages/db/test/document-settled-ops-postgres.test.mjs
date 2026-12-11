import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { isolatedPostgres, integration } from "./postgres-database.fixture.mjs";
import { createAuthorityDatabase } from "../dist/client.js";
import {
  MessageAuthorityError,
  PostgresMessageRepository,
} from "../dist/message-control.js";
import {
  PostgresDocumentSettledOpsRepository,
  normalizeDocumentRecoveryOpIds,
} from "../dist/document-settled-ops.js";

const hashHex = (text) => createHash("sha256").update(text).digest("hex");

function makePreparedRecord(body, author = "Ada") {
  const payload = Buffer.from(
    JSON.stringify({ body, senderSnapshot: { kind: "user", label: author } }),
  ).toString("base64url");
  return {
    codecId: "relay-v2-cbor-v1",
    payloadSchemaVersion: 1,
    fieldPresenceBase64: "AQ==",
    payloadBundleBase64: payload,
    bodyHash: hashHex(`doc:${body}`),
    senderSnapshotDigest: hashHex(`author:${author}`),
    recordDigest: hashHex(`rec:${body}:${author}`),
    recordEncodedBytes: Buffer.byteLength(payload),
    preview: { bodyPreview: body, senderSnapshot: { kind: "user", label: author } },
  };
}

integration("Phase 2 document_settled_ops: atomic commit, 409 rollback, duplicate op rejection, reopen query, and tenant isolation", async (t) => {
  const pg = await isolatedPostgres("settled_ops");
  t.after(() => pg.close());
  const { client, url } = pg;
  const id = randomUUID().slice(0, 8);
  const spaceId = `space-ops-${id}`;
  const otherSpaceId = `space-other-${id}`;
  const openChannelId = `ch-open-ops-${id}`;
  const closedChannelId = `ch-closed-ops-${id}`;
  const ownerId = `u-owner-ops-${id}`;
  const outsiderId = `u-outsider-ops-${id}`;

  await client.query(`INSERT INTO control.postgres_shards VALUES ('shard-0','active','shard-0',now(),now()) ON CONFLICT DO NOTHING`);
  await client.query(
    `INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at)
     VALUES ($1,'shard-0',1,'active','standard',now(),now()),($2,'shard-0',1,'active','standard',now(),now())`,
    [spaceId, otherSpaceId],
  );
  await client.query(
    `INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
     VALUES ($1,$3,'Ops',$1,1,'{}',now(),now()),($2,$4,'Other',$2,1,'{}',now(),now())`,
    [spaceId, otherSpaceId, ownerId, outsiderId],
  );
  await client.query(
    `INSERT INTO data.space_members (space_id,user_id,role,display_name,email,version,created_at,updated_at)
     VALUES ($1,$2,'owner','Ada','ada@ops.test',1,now(),now()),
            ($1,$3,'member','Eve','eve@ops.test',1,now(),now()),
            ($4,$3,'owner','Eve','eve@ops.test',1,now(),now())`,
    [spaceId, ownerId, outsiderId, otherSpaceId],
  );
  await client.query(
    `INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
     VALUES ($1,$3,'open','open','open',$1,1,'{}',now(),now()),
            ($2,$3,'closed','closed','closed',$2,1,'{}',now(),now())`,
    [openChannelId, closedChannelId, spaceId],
  );

  const db = createAuthorityDatabase({ connectionString: url.toString(), shardId: "shard-0" });
  t.after(() => db.close());
  const repo = new PostgresMessageRepository(db);
  const settledOpsRepo = new PostgresDocumentSettledOpsRepository(db);
  const owner = { kind: "user", id: ownerId };
  const outsider = { kind: "user", id: outsiderId };

  async function createDoc(channelId, messageId, body) {
    const pre = await repo.prepareAppend({
      requestId: `pre:${messageId}`, spaceId, channelId, principal: owner, senderPrincipal: owner,
    });
    const res = await repo.reserveAppendSequence({
      requestId: `res:${messageId}`, commandId: `cmd:append:${messageId}`, spaceId, channelId, observedPostgresHead: pre.sequence,
    });
    return repo.append({
      requestId: `app:${messageId}`,
      commandId: `cmd:append:${messageId}`,
      spaceId,
      channelId,
      messageId,
      sequence: res.sequence,
      principal: owner,
      senderKind: "user",
      senderId: ownerId,
      messageKind: "xmatrix.message.text",
      sentAt: "2026-12-11T03:00:00.000Z",
      requestDigest: hashHex(`append:${messageId}:${body}`),
      prepared: makePreparedRecord(body),
      senderSnapshot: { kind: "user", userId: ownerId, label: "Ada" },
    });
  }

  const msgId = `msg-ops-${id}`;
  await createDoc(closedChannelId, msgId, "abef");

  // 1) Atomic commit: body + entity_version + document_settled_ops commit in one PG transaction.
  const commit1Input = {
    requestId: `edit1:${msgId}`,
    commandId: `cmd:edit1:${msgId}`,
    requestDigest: hashHex(`edit1:${msgId}:ab字ef`),
    spaceId,
    channelId: closedChannelId,
    messageId: msgId,
    expectedEntityVersion: 1,
    principal: owner,
    editedAt: "2026-12-11T03:01:00.000Z",
    prepared: makePreparedRecord("ab字ef"),
    previousBody: "abef",
    nextBody: "ab字ef",
    recoveryOpIds: ["orph-1", "orph-2", "orph-1"],
  };
  const commit1 = await repo.updatePrepared(commit1Input);
  assert.equal(commit1.entityVersion, 2);
  assert.deepEqual(commit1.settledRecoveryOpIds, ["orph-1", "orph-2"]);

  // 2) Fail-closed rollback on 409 version conflict: stale edit MUST NOT insert settled ops.
  await assert.rejects(
    () => repo.updatePrepared({
      requestId: `edit-stale:${msgId}`,
      commandId: `cmd:edit-stale:${msgId}`,
      requestDigest: hashHex(`edit-stale:${msgId}`),
      spaceId,
      channelId: closedChannelId,
      messageId: msgId,
      expectedEntityVersion: 1,
      principal: owner,
      editedAt: "2026-12-11T03:01:30.000Z",
      prepared: makePreparedRecord("stale"),
      previousBody: "abef",
      nextBody: "stale",
      recoveryOpIds: ["orph-rolled-back"],
    }),
    (err) => err instanceof MessageAuthorityError && err.code === "message_version_conflict",
  );

  // 3) Lost-receipt reopen query: returns ONLY truly committed opIds (never rolled-back or unseen).
  const queried = await settledOpsRepo.listSettledDocumentOpIds({
    requestId: `query1:${msgId}`,
    spaceId,
    channelId: closedChannelId,
    blockId: msgId,
    principal: owner,
    opIds: ["orph-1", "orph-rolled-back", "orph-undone", "orph-2"],
  });
  assert.equal(queried.currentVersion, 2);
  assert.deepEqual(queried.settledRecoveryOpIds, ["orph-1", "orph-2"]);

  // 4) Unrelated edit without recoveryOpIds MUST NOT settle "orph-undone".
  const commit2 = await repo.updatePrepared({
    requestId: `edit2:${msgId}`,
    commandId: `cmd:edit2:${msgId}`,
    requestDigest: hashHex(`edit2:${msgId}:ab字ef.`),
    spaceId,
    channelId: closedChannelId,
    messageId: msgId,
    expectedEntityVersion: 2,
    principal: owner,
    editedAt: "2026-12-11T03:02:00.000Z",
    prepared: makePreparedRecord("ab字ef."),
    previousBody: "ab字ef",
    nextBody: "ab字ef.",
  });
  assert.equal(commit2.settledRecoveryOpIds, undefined);

  // 4b) Exact same commandId replay returns cached idempotent receipt without mutating body.
  const replayed = await repo.updatePrepared({
    ...commit1Input,
    requestId: `edit1-replay:${msgId}`,
  });
  assert.deepEqual(replayed.settledRecoveryOpIds, ["orph-1", "orph-2"]);

  // 4c) Different commandId retrying an already-settled recoveryOpId (in-flight reopen race!)
  //     MUST fail closed with 409 recovery_op_already_settled BEFORE mutating body or entity_version!
  await assert.rejects(
    () => repo.updatePrepared({
      requestId: `edit3-dup:${msgId}`,
      commandId: `cmd:edit3-dup:${msgId}`,
      requestDigest: hashHex(`edit3-dup:${msgId}:ab字字ef.`),
      spaceId,
      channelId: closedChannelId,
      messageId: msgId,
      expectedEntityVersion: 3,
      principal: owner,
      editedAt: "2026-12-11T03:03:00.000Z",
      prepared: makePreparedRecord("ab字字ef."),
      previousBody: "ab字ef.",
      nextBody: "ab字字ef.",
      recoveryOpIds: ["orph-1"],
    }),
    (err) => err instanceof MessageAuthorityError && err.code === "recovery_op_already_settled" && err.status === 409,
  );

  const queriedAfter = await settledOpsRepo.listSettledDocumentOpIds({
    requestId: `query2:${msgId}`,
    spaceId,
    channelId: closedChannelId,
    blockId: msgId,
    principal: owner,
    opIds: ["orph-1", "orph-undone"],
  });
  assert.equal(queriedAfter.currentVersion, 3, "rejected duplicate recovery op must not advance entity_version");
  assert.deepEqual(queriedAfter.settledRecoveryOpIds, ["orph-1"]);

  // 5) Closed-channel read-access isolation: non-member cannot inspect settled ops.
  await assert.rejects(
    () => settledOpsRepo.listSettledDocumentOpIds({
      requestId: `query-denied:${msgId}`,
      spaceId,
      channelId: closedChannelId,
      blockId: msgId,
      principal: outsider,
      opIds: ["orph-1"],
    }),
    (err) => err instanceof MessageAuthorityError && (err.status === 403 || err.status === 404),
  );

  // 6) Normalization rejects invalid/oversized payloads fail-closed.
  assert.throws(() => normalizeDocumentRecoveryOpIds("not-an-array"), /must be an array/u);
  assert.throws(() => normalizeDocumentRecoveryOpIds([""]), /1\.\.200/u);
  assert.throws(() => normalizeDocumentRecoveryOpIds(Array.from({ length: 65 }, (_, i) => `op-${i}`)), /at most 64/u);
});
