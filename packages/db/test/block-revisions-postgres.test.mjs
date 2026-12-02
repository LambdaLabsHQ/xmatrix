import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { isolatedPostgres, integration } from "./postgres-database.fixture.mjs";
import { createAuthorityDatabase } from "../dist/client.js";
import { MessageAuthorityError, PostgresMessageRepository } from "../dist/message-control.js";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function preparedMessage(body, label = "Ada") {
  const bundle = Buffer.from(
    JSON.stringify({ body, senderSnapshot: { kind: "user", label } }),
  ).toString("base64url");
  const digest = sha256(`body:${body}`);
  return {
    codecId: "relay-v2-cbor-v1",
    payloadSchemaVersion: 1,
    fieldPresenceBase64: "AQ==",
    payloadBundleBase64: bundle,
    bodyHash: digest,
    senderSnapshotDigest: sha256(`sender:${label}`),
    recordDigest: sha256(`record:${body}:${label}`),
    recordEncodedBytes: Buffer.byteLength(bundle),
    preview: { bodyPreview: body, senderSnapshot: { kind: "user", label } },
  };
}

async function seedSpace(client, suffix) {
  const space = `space-rev-${suffix}`;
  const openChannel = `channel-open-${suffix}`;
  const privateChannel = `channel-priv-${suffix}`;
  const owner = `user-owner-${suffix}`;
  const member = `user-member-${suffix}`;

  await client.query(
    `INSERT INTO control.postgres_shards VALUES ('shard-0','active','shard-0',now(),now()) ON CONFLICT DO NOTHING`,
  );
  await client.query(
    `INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at)
     VALUES ($1,'shard-0',1,'active','standard',now(),now())`,
    [space],
  );
  await client.query(
    `INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
     VALUES ($1,$2,'Revisions',$1,1,'{}',now(),now())`,
    [space, owner],
  );
  await client.query(
    `INSERT INTO data.space_members (space_id,user_id,role,display_name,email,version,created_at,updated_at)
     VALUES ($1,$2,'owner','Ada','ada@example.com',1,now(),now()),
            ($1,$3,'member','Bob','bob@example.com',1,now(),now())`,
    [space, owner, member],
  );
  await client.query(
    `INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
     VALUES ($1,$3,'open','open','open',$1,1,'{}',now(),now()),
            ($2,$3,'priv','priv','closed',$2,1,'{}',now(),now())`,
    [openChannel, privateChannel, space],
  );
  return { space, openChannel, privateChannel, owner, member };
}

async function appendText(repo, args) {
  const actor = { kind: "user", id: args.user };
  const preflight = await repo.prepareAppend({
    requestId: `prep:${args.messageId}`,
    spaceId: args.space,
    channelId: args.channel,
    principal: actor,
    senderPrincipal: actor,
  });
  const seq = await repo.reserveAppendSequence({
    requestId: `res:${args.messageId}`,
    commandId: `append:${args.messageId}`,
    spaceId: args.space,
    channelId: args.channel,
    observedPostgresHead: preflight.sequence,
  });
  return repo.append({
    requestId: `app:${args.messageId}`,
    commandId: `append:${args.messageId}`,
    spaceId: args.space,
    channelId: args.channel,
    messageId: args.messageId,
    sequence: seq.sequence,
    principal: actor,
    senderKind: "user",
    senderId: args.user,
    messageKind: "xmatrix.message.text",
    sentAt: args.sentAt,
    requestDigest: sha256(`append:${args.messageId}:${args.body}`),
    prepared: preparedMessage(args.body),
    senderSnapshot: { kind: "user", userId: args.user, label: "Ada" },
  });
}

async function revisionCount(client, spaceId, blockId) {
  const result = await client.query(
    `SELECT COUNT(*)::int AS count FROM data.block_revisions WHERE space_id = $1 AND block_id = $2`,
    [spaceId, blockId],
  );
  return Number(result.rows[0].count);
}

integration("Phase 2 block_revisions: flag off, copy-on-first-edit, coalescing boundaries, recall/delete, undo conflict & home permission", async (t) => {
  const pg = await isolatedPostgres("block_revisions_phase2");
  t.after(() => pg.close());
  const database = createAuthorityDatabase({ connectionString: pg.url.toString(), shardId: "shard-0" });
  const repo = new PostgresMessageRepository(database);
  const env = await seedSpace(pg.client, randomUUID().slice(0, 8));

  // 1. Flag OFF (`recordBlockRevision: false`) writes zero rows while main edit path succeeds.
  const flagOffId = `msg-flag-off-${randomUUID().slice(0, 8)}`;
  await appendText(repo, {
    space: env.space,
    channel: env.openChannel,
    user: env.owner,
    messageId: flagOffId,
    body: "original off",
    sentAt: "2026-12-02T09:00:00.000Z",
  });
  assert.equal(await revisionCount(pg.client, env.space, flagOffId), 0);

  await repo.updatePrepared({
    requestId: `edit-off-1`,
    commandId: `cmd-edit-off-1`,
    requestDigest: sha256("edit-off-1"),
    spaceId: env.space,
    channelId: env.openChannel,
    messageId: flagOffId,
    expectedEntityVersion: 1,
    principal: { kind: "user", id: env.owner },
    editedAt: "2026-12-02T09:00:10.000Z",
    prepared: preparedMessage("edited off"),
    recordBlockRevision: false,
  });
  assert.equal(await revisionCount(pg.client, env.space, flagOffId), 0);

  // 2. Copy-on-first-edit + same-execution / cross-execution / exact 60s coalescing boundaries.
  const msgId = `msg-coal-${randomUUID().slice(0, 8)}`;
  await appendText(repo, {
    space: env.space,
    channel: env.openChannel,
    user: env.owner,
    messageId: msgId,
    body: "v1 original",
    sentAt: "2026-12-02T09:00:00.000Z",
  });
  assert.equal(await revisionCount(pg.client, env.space, msgId), 0);

  // First edit with sourceExecutionId = "exec-1" seeds v1 (create) + v2 (edit).
  await repo.updatePrepared({
    requestId: "edit-1",
    commandId: "cmd-edit-1",
    requestDigest: sha256("edit-1"),
    spaceId: env.space,
    channelId: env.openChannel,
    messageId: msgId,
    expectedEntityVersion: 1,
    principal: { kind: "user", id: env.owner },
    editedAt: "2026-12-02T09:00:10.000Z",
    prepared: preparedMessage("v2 exec-1 step 1"),
    recordBlockRevision: true,
    previousBody: "v1 original",
    nextBody: "v2 exec-1 step 1",
    sourceExecutionId: "exec-1",
  });
  assert.equal(await revisionCount(pg.client, env.space, msgId), 2);

  // Second edit in SAME execution (even >60s later) coalesces in place -> still 2 rows.
  await repo.updatePrepared({
    requestId: "edit-2",
    commandId: "cmd-edit-2",
    requestDigest: sha256("edit-2"),
    spaceId: env.space,
    channelId: env.openChannel,
    messageId: msgId,
    expectedEntityVersion: 2,
    principal: { kind: "user", id: env.owner },
    editedAt: "2026-12-02T09:03:00.000Z",
    prepared: preparedMessage("v2 exec-1 folded"),
    recordBlockRevision: true,
    previousBody: "v2 exec-1 step 1",
    nextBody: "v2 exec-1 folded",
    sourceExecutionId: "exec-1",
  });
  assert.equal(await revisionCount(pg.client, env.space, msgId), 2);

  // Third edit in DIFFERENT execution ("exec-2") -> creates a new revision row (3 rows).
  await repo.updatePrepared({
    requestId: "edit-3",
    commandId: "cmd-edit-3",
    requestDigest: sha256("edit-3"),
    spaceId: env.space,
    channelId: env.openChannel,
    messageId: msgId,
    expectedEntityVersion: 3,
    principal: { kind: "user", id: env.owner },
    editedAt: "2026-12-02T09:03:05.000Z",
    prepared: preparedMessage("v4 exec-2"),
    recordBlockRevision: true,
    previousBody: "v2 exec-1 folded",
    nextBody: "v4 exec-2",
    sourceExecutionId: "exec-2",
  });
  assert.equal(await revisionCount(pg.client, env.space, msgId), 3);

  // Fourth edit with NO sourceExecutionId -> creates a new row (4 rows) because latest had exec-2.
  await repo.updatePrepared({
    requestId: "edit-4",
    commandId: "cmd-edit-4",
    requestDigest: sha256("edit-4"),
    spaceId: env.space,
    channelId: env.openChannel,
    messageId: msgId,
    expectedEntityVersion: 4,
    principal: { kind: "user", id: env.owner },
    editedAt: "2026-12-02T09:04:00.000Z",
    prepared: preparedMessage("v5 human 0s"),
    recordBlockRevision: true,
    previousBody: "v4 exec-2",
    nextBody: "v5 human 0s",
  });
  assert.equal(await revisionCount(pg.client, env.space, msgId), 4);

  // Fifth edit at exact +60,000ms -> folds in place (still 4 rows!).
  await repo.updatePrepared({
    requestId: "edit-5",
    commandId: "cmd-edit-5",
    requestDigest: sha256("edit-5"),
    spaceId: env.space,
    channelId: env.openChannel,
    messageId: msgId,
    expectedEntityVersion: 5,
    principal: { kind: "user", id: env.owner },
    editedAt: "2026-12-02T09:05:00.000Z",
    prepared: preparedMessage("v5 human +60000ms folded"),
    recordBlockRevision: true,
    previousBody: "v5 human 0s",
    nextBody: "v5 human +60000ms folded",
  });
  assert.equal(await revisionCount(pg.client, env.space, msgId), 4);

  // Sixth edit at +60,001ms after folded updated_at -> starts a new revision row (5 rows!).
  await repo.updatePrepared({
    requestId: "edit-6",
    commandId: "cmd-edit-6",
    requestDigest: sha256("edit-6"),
    spaceId: env.space,
    channelId: env.openChannel,
    messageId: msgId,
    expectedEntityVersion: 6,
    principal: { kind: "user", id: env.owner },
    editedAt: "2026-12-02T09:06:00.001Z",
    prepared: preparedMessage("v7 human +60001ms new row"),
    recordBlockRevision: true,
    previousBody: "v5 human +60000ms folded",
    nextBody: "v7 human +60001ms new row",
  });
  assert.equal(await revisionCount(pg.client, env.space, msgId), 5);

  // 3. Undo one step & concurrent edit conflict detection.
  const preflight = await repo.readBlockUndoTarget({
    requestId: "undo-preflight-1",
    spaceId: env.space,
    channelId: env.openChannel,
    blockId: msgId,
    principal: { kind: "user", id: env.owner },
  });
  assert.equal(preflight.currentVersion, 7);
  assert.equal(preflight.targetRevision?.body, "v5 human +60000ms folded");

  // Simulate a concurrent edit landing BEFORE undo commits!
  await repo.updatePrepared({
    requestId: "edit-concurrent",
    commandId: "cmd-edit-concurrent",
    requestDigest: sha256("edit-concurrent"),
    spaceId: env.space,
    channelId: env.openChannel,
    messageId: msgId,
    expectedEntityVersion: 7,
    principal: { kind: "user", id: env.owner },
    editedAt: "2026-12-02T09:08:00.000Z",
    prepared: preparedMessage("v8 concurrent edit"),
    recordBlockRevision: true,
    previousBody: "v7 human +60001ms new row",
    nextBody: "v8 concurrent edit",
  });

  // Stale undo (expectedEntityVersion = 7) MUST fail with 409 block_undo_conflict, not overwrite v8!
  await assert.rejects(
    () =>
      repo.undoBlockRevision({
        requestId: "undo-stale",
        commandId: "cmd-undo-stale",
        requestDigest: sha256("undo-stale"),
        spaceId: env.space,
        channelId: env.openChannel,
        messageId: msgId,
        expectedEntityVersion: 7,
        principal: { kind: "user", id: env.owner },
        prepared: preparedMessage("v5 human +60000ms folded"),
        restoredAt: "2026-12-02T09:08:05.000Z",
        targetRevisionNumber: preflight.targetRevision.revision,
        previousBody: "v7 human +60001ms new row",
        restoredBody: "v5 human +60000ms folded",
      }),
    (error) =>
      error instanceof MessageAuthorityError &&
      error.code === "block_undo_conflict" &&
      error.status === 409,
  );

  // Fresh undo against v8 succeeds and appends a `restore` revision row!
  const freshPreflight = await repo.readBlockUndoTarget({
    requestId: "undo-preflight-2",
    spaceId: env.space,
    channelId: env.openChannel,
    blockId: msgId,
    principal: { kind: "user", id: env.owner },
  });
  assert.equal(freshPreflight.currentVersion, 8);
  assert.equal(freshPreflight.targetRevision?.body, "v7 human +60001ms new row");

  const restored = await repo.undoBlockRevision({
    requestId: "undo-fresh",
    commandId: "cmd-undo-fresh",
    requestDigest: sha256("undo-fresh"),
    spaceId: env.space,
    channelId: env.openChannel,
    messageId: msgId,
    expectedEntityVersion: 8,
    principal: { kind: "user", id: env.owner },
    prepared: preparedMessage(freshPreflight.targetRevision.body),
    restoredAt: "2026-12-02T09:08:10.000Z",
    targetRevisionNumber: freshPreflight.targetRevision.revision,
    previousBody: "v8 concurrent edit",
    restoredBody: freshPreflight.targetRevision.body,
  });
  assert.equal(restored.entityVersion, 9);
  assert.equal(restored.restoredFromRevision, freshPreflight.targetRevision.revision);

  const history = await repo.listBlockRevisions({
    requestId: "list-after-undo",
    spaceId: env.space,
    channelId: env.openChannel,
    blockId: msgId,
    principal: { kind: "user", id: env.owner },
    limit: 10,
  });
  assert.equal(history.revisions[0].kind, "restore");
  assert.equal(history.revisions[0].basedOnRevision, freshPreflight.targetRevision.revision);
  assert.equal(history.revisions[0].body, "v7 human +60001ms new row");

  // 4. Recall & delete write block_revisions when flag is ON, and ONLY the original
  // author (not even Space owner/admin) can undo a recalled block.
  const recallId = `msg-recall-${randomUUID().slice(0, 8)}`;
  await appendText(repo, {
    space: env.space,
    channel: env.openChannel,
    user: env.member,
    messageId: recallId,
    body: "before recall",
    sentAt: "2026-12-02T09:10:00.000Z",
  });
  await repo.tombstone({
    requestId: "recall-1",
    commandId: "cmd-recall-1",
    requestDigest: sha256("recall-1"),
    spaceId: env.space,
    channelId: env.openChannel,
    messageId: recallId,
    expectedEntityVersion: 1,
    principal: { kind: "user", id: env.member },
    kind: "recall",
    redactedContentHash: sha256("redacted"),
    recordBlockRevision: true,
    previousBody: "before recall",
  });
  const recallHistory = await repo.listBlockRevisions({
    requestId: "list-recall",
    spaceId: env.space,
    channelId: env.openChannel,
    blockId: recallId,
    principal: { kind: "user", id: env.owner },
  });
  assert.ok(recallHistory.recalledAt);
  assert.deepEqual(
    recallHistory.revisions.map((r) => ({ kind: r.kind, body: r.body })),
    [
      { kind: "recall", body: null },
      { kind: "create", body: "before recall" },
    ],
  );
  // Space owner MUST NOT be able to undo a member's recalled message.
  await assert.rejects(
    () =>
      repo.readBlockUndoTarget({
        requestId: "recall-undo-owner-denied",
        spaceId: env.space,
        channelId: env.openChannel,
        blockId: recallId,
        principal: { kind: "user", id: env.owner },
      }),
    (error) => error instanceof MessageAuthorityError && error.code === "forbidden" && error.status === 403,
  );
  // Original author CAN undo their own recall.
  const authorRecallPreflight = await repo.readBlockUndoTarget({
    requestId: "recall-undo-author-ok",
    spaceId: env.space,
    channelId: env.openChannel,
    blockId: recallId,
    principal: { kind: "user", id: env.member },
  });
  assert.equal(authorRecallPreflight.targetRevision?.body, "before recall");

  // 5. Home container write permission enforcement on undo.
  const homeProtectedId = `msg-home-${randomUUID().slice(0, 8)}`;
  await appendText(repo, {
    space: env.space,
    channel: env.openChannel,
    user: env.member,
    messageId: homeProtectedId,
    body: "member block v1",
    sentAt: "2026-12-02T09:12:00.000Z",
  });
  await repo.updatePrepared({
    requestId: "home-edit-1",
    commandId: "cmd-home-edit-1",
    requestDigest: sha256("home-edit-1"),
    spaceId: env.space,
    channelId: env.openChannel,
    messageId: homeProtectedId,
    expectedEntityVersion: 1,
    principal: { kind: "user", id: env.member },
    editedAt: "2026-12-02T09:12:10.000Z",
    prepared: preparedMessage("member block v2"),
    recordBlockRevision: true,
    previousBody: "member block v1",
    nextBody: "member block v2",
  });
  // Point `home_container_id` to `privateChannel` (where `member` has NO access, only `owner` does).
  await pg.client.query(
    `UPDATE data.messages SET home_container_id = $3 WHERE space_id = $1 AND message_id = $2`,
    [env.space, homeProtectedId, env.privateChannel],
  );
  await assert.rejects(
    () =>
      repo.readBlockUndoTarget({
        requestId: "home-undo-denied",
        spaceId: env.space,
        channelId: env.openChannel,
        blockId: homeProtectedId,
        principal: { kind: "user", id: env.member },
      }),
    (error) => error instanceof MessageAuthorityError && error.code === "forbidden" && error.status === 403,
  );
  // Owner (who DOES have write permission on `privateChannel`) CAN preflight undo.
  const ownerPreflight = await repo.readBlockUndoTarget({
    requestId: "home-undo-owner",
    spaceId: env.space,
    channelId: env.openChannel,
    blockId: homeProtectedId,
    principal: { kind: "user", id: env.owner },
  });
  assert.equal(ownerPreflight.homeContainerId, env.privateChannel);
  assert.equal(ownerPreflight.targetRevision?.body, "member block v1");
});
