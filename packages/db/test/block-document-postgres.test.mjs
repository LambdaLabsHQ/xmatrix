import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS } from "@xmatrix/protocol";
import { eraseAccountMessageProfiles } from "../dist/account-message-profile-erasure.js";
import { purgeChannelRows } from "../dist/channel-deletion.js";
import {
  normalizeDocumentRecoveryOpIds,
  PostgresDocumentSettledOpsRepository,
} from "../dist/document-settled-ops.js";
import {
  BlockPlacementError,
  MessageAuthorityError,
  PostgresBlockPlacementRepository,
  PostgresMessageRepository,
  PostgresPageRepository,
} from "../dist/index.js";
import { queryMessageAgentTargets } from "../dist/message-agent-targets.js";
import { resolveMessageWorkTarget } from "../dist/message-work-target.js";
import { assertControlError, seedSpaceGraph, withIsolatedDb } from "./pg-seed.fixture.mjs";
import { integration } from "./postgres-database.fixture.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function preparedRecord(body, author = "Ada") {
  const bundle = Buffer.from(JSON.stringify({ body, senderSnapshot: { kind: "user", label: author } })).toString("base64url");
  return {
    codecId: "relay-v2-cbor-v1",
    payloadSchemaVersion: 1,
    fieldPresenceBase64: "AQ==",
    payloadBundleBase64: bundle,
    bodyHash: sha256(`doc:${body}`),
    senderSnapshotDigest: sha256(`author:${author}`),
    recordDigest: sha256(`rec:${body}:${author}`),
    recordEncodedBytes: Buffer.byteLength(bundle),
    preview: { bodyPreview: body, senderSnapshot: { kind: "user", label: author } },
  };
}

async function appendMsg(repo, { spaceId, channelId, userId, messageId, body, sentAt = "2026-12-11T03:00:00.000Z" }) {
  const actor = { kind: "user", id: userId };
  const pre = await repo.prepareAppend({ requestId: `pre:${messageId}`, spaceId, channelId, principal: actor, senderPrincipal: actor });
  const res = await repo.reserveAppendSequence({
    requestId: `res:${messageId}`, commandId: `cmd:append:${messageId}`, spaceId, channelId, observedPostgresHead: pre.sequence,
  });
  return repo.append({
    requestId: `app:${messageId}`, commandId: `cmd:append:${messageId}`, spaceId, channelId, messageId,
    sequence: res.sequence, principal: actor, senderKind: "user", senderId: userId,
    messageKind: "xmatrix.message.text", sentAt,
    requestDigest: sha256(`append:${messageId}:${body}`),
    prepared: preparedRecord(body),
    senderSnapshot: { kind: "user", userId, label: "Ada" },
  });
}

async function seedChannelBlock(client, { spaceId, channelId, messageId, seq, authorId, blockKind = "prose", body }) {
  await client.query(
    `INSERT INTO data.messages (
       space_id, message_id, channel_id, timeline_sequence, entity_version,
       author_kind, author_id, message_kind, payload_kind, container_kind, block_kind, home_container_id,
       content_hash, body_hash, payload_ref, preview_json, sent_at, created_at, updated_at, search_rank_sequence
     ) VALUES ($1,$2,$3,$4,1,'user',$5,'xmatrix.message.text','hot-inline','channel',$6,$3,
       encode(sha256(convert_to($7,'UTF8')),'hex'), encode(sha256(convert_to($7,'UTF8')),'hex'),
       'inline:' || encode(sha256(convert_to($7,'UTF8')),'hex'),
       jsonb_build_object('body', $7::text, 'bodyPreview', left($7::text, 500)),
       now(), now(), now(), 'msg:' || $2)`,
    [spaceId, messageId, channelId, seq, authorId, blockKind, body],
  );
}

async function seedRegisteredAgentRun(client, { spaceId, ownerUserId, channelId, suffix, execKey }) {
  const instanceId = `${channelId}:${suffix}`;
  const runId = `${instanceId}#1`;
  const machineId = `mach-${suffix}`;
  const limits = JSON.stringify({ workspaces: [], models: [], secrets: [], capabilities: [] });
  await client.query(
    `INSERT INTO data.runs (run_id, owner_user_id, channel_id, status, version, metadata_json, created_at, updated_at)
     VALUES ($1,$2,$3,'running',1,jsonb_build_object('executionKey',$4::text),now(),now())`,
    [runId, ownerUserId, channelId, execKey],
  );
  await client.query(
    `INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, version, created_at, updated_at)
     VALUES ($1,$2,$3,$4,'online',1,now(),now())`,
    [instanceId, runId, channelId, Number(suffix)],
  );
  await client.query(
    `INSERT INTO control.entity_space_routes
       (entity_kind, entity_id, space_id, shard_id, placement_epoch, entity_version, route_version, state, updated_at)
     VALUES ('run',$1,$2,'shard-0',1,1,1,'active',now())`,
    [runId, spaceId],
  );
  await client.query(
    `INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at)
     VALUES ($1,$2,'claude',1,now(),now()) ON CONFLICT DO NOTHING`,
    [ownerUserId, machineId],
  );
  await client.query(
    `INSERT INTO data.space_agent_registrations
       (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at)
     VALUES ($1,$2,$3,'claude','claude','{}',1,now(),now()) ON CONFLICT DO NOTHING`,
    [spaceId, ownerUserId, machineId],
  );
  await client.query(
    `INSERT INTO data.space_agent_registration_access
       (space_id, owner_user_id, machine_id, harness, grant_state, grant_revision, grant_limits,
        policy_state, policy_revision, policy_limits, updated_at)
     VALUES ($1,$2,$3,'claude','active',1,$4::jsonb,'enabled',1,$4::jsonb,now()) ON CONFLICT DO NOTHING`,
    [spaceId, ownerUserId, machineId, limits],
  );
  await client.query(
    `INSERT INTO data.run_agent_registrations
       (run_id, space_id, owner_user_id, machine_id, harness, actor_user_id, allocation_id, authorization_digest,
        grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, requested_json)
     VALUES ($1,$2,$3,$4,'claude',$3,$5,repeat('a',64),1,1,1,1,$6::jsonb)`,
    [runId, spaceId, ownerUserId, machineId, `alloc-${suffix}`, limits],
  );
  return { kind: "agent", id: instanceId, label: `agent-${suffix}`, runProof: { runId, instanceId, executionKey: execKey } };
}

// ── Phase 2: document_settled_ops ─────────────────────────────────────────────

integration("Phase 2 document_settled_ops: atomic commit, 409 rollback, duplicate op rejection, reopen query, and tenant isolation", async () => {
  await withIsolatedDb("settled_ops", async ({ client, db }) => {
    const id = randomUUID().slice(0, 8);
    const spaceId = `space-ops-${id}`;
    const otherSpaceId = `space-other-${id}`;
    const openChannelId = `ch-open-ops-${id}`;
    const closedChannelId = `ch-closed-ops-${id}`;
    const ownerId = `u-owner-ops-${id}`;
    const outsiderId = `u-outsider-ops-${id}`;

    await seedSpaceGraph(client, {
      spaceId, ownerUserId: ownerId, spaceName: "Ops",
      members: [{ userId: outsiderId, role: "member", displayName: "Eve", email: "eve@ops.test" }],
      channels: [{ channelId: openChannelId, mode: "open" }, { channelId: closedChannelId, mode: "closed" }],
    });
    await seedSpaceGraph(client, { spaceId: otherSpaceId, ownerUserId: outsiderId, spaceName: "Other" });

    const repo = new PostgresMessageRepository(db);
    const settledOpsRepo = new PostgresDocumentSettledOpsRepository(db);
    const owner = { kind: "user", id: ownerId };
    const outsider = { kind: "user", id: outsiderId };
    const msgId = `msg-ops-${id}`;
    await appendMsg(repo, { spaceId, channelId: closedChannelId, userId: ownerId, messageId: msgId, body: "abef" });

    const edit = (tag, ver, prev, next, editedAt, extra = {}) => ({
      requestId: `${tag}:${msgId}`, commandId: `cmd:${tag}:${msgId}`, requestDigest: sha256(`${tag}:${msgId}:${next}`),
      spaceId, channelId: closedChannelId, messageId: msgId, expectedEntityVersion: ver,
      principal: owner, editedAt, prepared: preparedRecord(next), previousBody: prev, nextBody: next, ...extra,
    });

    const commit1Input = edit("edit1", 1, "abef", "ab字ef", "2026-12-11T03:01:00.000Z", { recoveryOpIds: ["orph-1", "orph-2", "orph-1"] });
    const commit1 = await repo.updatePrepared(commit1Input);
    assert.equal(commit1.entityVersion, 2);
    assert.deepEqual(commit1.settledRecoveryOpIds, ["orph-1", "orph-2"]);

    await assertControlError(
      () => repo.updatePrepared(edit("edit-stale", 1, "abef", "stale", "2026-12-11T03:01:30.000Z", { recoveryOpIds: ["orph-rolled-back"] })),
      { ErrorClass: MessageAuthorityError, code: "message_version_conflict" },
    );

    const queried = await settledOpsRepo.listSettledDocumentOpIds({
      requestId: `query1:${msgId}`, spaceId, channelId: closedChannelId, blockId: msgId, principal: owner,
      opIds: ["orph-1", "orph-rolled-back", "orph-undone", "orph-2"],
    });
    assert.equal(queried.currentVersion, 2);
    assert.deepEqual(queried.settledRecoveryOpIds, ["orph-1", "orph-2"]);

    const commit2 = await repo.updatePrepared(edit("edit2", 2, "ab字ef", "ab字ef.", "2026-12-11T03:02:00.000Z"));
    assert.equal(commit2.settledRecoveryOpIds, undefined);

    const replayed = await repo.updatePrepared({ ...commit1Input, requestId: `edit1-replay:${msgId}` });
    assert.deepEqual(replayed.settledRecoveryOpIds, ["orph-1", "orph-2"]);

    await assertControlError(
      () => repo.updatePrepared(edit("edit3-dup", 3, "ab字ef.", "ab字字ef.", "2026-12-11T03:03:00.000Z", { recoveryOpIds: ["orph-1"] })),
      { ErrorClass: MessageAuthorityError, code: "recovery_op_already_settled", status: 409 },
    );

    const queriedAfter = await settledOpsRepo.listSettledDocumentOpIds({
      requestId: `query2:${msgId}`, spaceId, channelId: closedChannelId, blockId: msgId, principal: owner,
      opIds: ["orph-1", "orph-undone"],
    });
    assert.equal(queriedAfter.currentVersion, 3);
    assert.deepEqual(queriedAfter.settledRecoveryOpIds, ["orph-1"]);

    await assert.rejects(
      () => settledOpsRepo.listSettledDocumentOpIds({
        requestId: `query-denied:${msgId}`, spaceId, channelId: closedChannelId, blockId: msgId, principal: outsider, opIds: ["orph-1"],
      }),
      (err) => err instanceof MessageAuthorityError && (err.status === 403 || err.status === 404),
    );

    assert.throws(() => normalizeDocumentRecoveryOpIds("not-an-array"), /must be an array/u);
    assert.throws(() => normalizeDocumentRecoveryOpIds([""]), /1\.\.200/u);
    assert.throws(() => normalizeDocumentRecoveryOpIds(Array.from({ length: 65 }, (_, i) => `op-${i}`)), /at most 64/u);
  });
});

// ── Phase 3a: container_kind isolation ────────────────────────────────────────

integration("Phase 3a PostgreSQL container_kind isolation: page blocks never leak into message append, history, or work-target selection", async () => {
  await withIsolatedDb("container_kind_iso", async ({ client, db }) => {
    const suffix = randomUUID().slice(0, 8);
    const spaceId = `space-iso-${suffix}`;
    const channelId = `channel-iso-${suffix}`;
    const pageId = `page-iso-${suffix}`;
    const userId = `user-iso-${suffix}`;
    const instanceId = `${channelId}:1`;
    const runId = `${instanceId}#1`;
    const pageBlockId = `blk-page-${suffix}`;
    const roguePageBlockInChannelId = `blk-rogue-${suffix}`;

    await seedSpaceGraph(client, { spaceId, ownerUserId: userId, spaceName: "Isolation", channels: [channelId] });
    await client.query(
      `INSERT INTO data.pages (space_id,page_id,position,access_mode,head_revision,version,created_by_user_id,created_at,updated_at)
       VALUES ($1,$2,'a0','open',1,1,$3,now(),now())`,
      [spaceId, pageId, userId],
    );
    await client.query(
      `INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
       VALUES ($1,$2,$3,'exited',1,'{}',now(),now())`,
      [runId, userId, channelId],
    );
    await client.query(
      `INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,rest_state,version,presentation_json,created_at,updated_at)
       VALUES ($1,$2,$3,'1','offline','sleeping',1,'{}',now(),now())`,
      [instanceId, runId, channelId],
    );

    const hash = sha256("page-block");
    await client.query(
      `INSERT INTO data.messages
        (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
         message_kind,content_hash,payload_kind,payload_ref,sent_at,created_at,updated_at,search_rank_sequence,
         container_kind,block_kind,home_container_id)
       VALUES
        ($1,$2,$3,1,1,'agent',$4,'xmatrix.message.text',$5,'hot-inline',$6,now(),now(),now(),'0001','page','prose',$2),
        ($1,$7,$8,1,1,'agent',$4,'xmatrix.message.text',$5,'hot-inline',$6,now(),now(),now(),'0002','page','prose',$2)`,
      [spaceId, pageId, pageBlockId, instanceId, hash, `inline:${hash}`, channelId, roguePageBlockInChannelId],
    );

    const repo = new PostgresMessageRepository(db);
    const userPrincipal = { kind: "user", id: userId };
    await assertControlError(
      () => repo.prepareAppend({ requestId: "prep-page", spaceId, channelId: pageId, principal: userPrincipal, senderPrincipal: userPrincipal }),
      { ErrorClass: MessageAuthorityError, code: "channel_not_found", status: 404 },
    );
    await assertControlError(
      () => repo.history({ requestId: "hist-page", spaceId, channelId: pageId, principal: userPrincipal, limit: 20 }),
      { ErrorClass: MessageAuthorityError, code: "channel_not_found", status: 404 },
    );

    const workTarget = await db.transaction(
      { requestId: "wt-page", operation: "test.work-target" },
      (tx) => resolveMessageWorkTarget(tx, {
        spaceId, channelId, body: "Agent note replying to a page block id",
        senderKind: "agent", senderInstanceId: "other-agent-inst", replyToMessageId: roguePageBlockInChannelId,
      }),
    );
    assert.deepEqual(workTarget, { mode: "all_live", targetInstanceId: null });

    const pageTargetJson = JSON.stringify({
      entityVersion: 1, bodyHash: hash,
      targets: [{ id: "t-1", sourceMention: "@claude:1", targetName: "claude", channelInstanceId: "1", resolution: "resolved", instanceId, runId }],
    });
    await client.query(
      `UPDATE data.messages SET body_hash=$3, agent_invocation_targets_json=$4::jsonb WHERE space_id=$1 AND message_id=$2`,
      [spaceId, roguePageBlockInChannelId, hash, pageTargetJson],
    );
    const targets = await db.transaction(
      { requestId: "targets-page", operation: "test.agent-targets" },
      (tx) => queryMessageAgentTargets(tx, { spaceId, channelId, messageIds: [roguePageBlockInChannelId], limit: 10 }),
    );
    assert.deepEqual(targets.records, []);

    const userPageBlockId = `blk-user-page-${suffix}`;
    await client.query(
      `INSERT INTO data.messages
        (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
         message_kind,content_hash,payload_kind,payload_ref,sent_at,created_at,updated_at,search_rank_sequence,
         container_kind,block_kind,home_container_id,preview_json)
       VALUES
        ($1,$2,$3,2,1,'user',$4,'xmatrix.message.text',$5,'hot-inline',$6,now(),now(),now(),'0003','page','prose',$2,
         '{"bodyPreview":"Page note","senderSnapshot":{"kind":"user","id":"u","label":"Ada"}}'::jsonb)`,
      [spaceId, pageId, userPageBlockId, userId, hash, `inline:${hash}`],
    );
    await client.query(
      `INSERT INTO data.account_deletion_fences (user_id,request_id,committed,cleaned)
       VALUES ($1,$2,TRUE,FALSE) ON CONFLICT (user_id) DO UPDATE SET committed=TRUE`,
      [userId, `del-${suffix}`],
    );
    assert.equal(await eraseAccountMessageProfiles(db, db, "shard-0", userId, async () => null), true);
    assert.ok((await client.query(`SELECT sender_profile_erased_at FROM data.messages WHERE space_id=$1 AND message_id=$2`, [spaceId, userPageBlockId])).rows[0]?.sender_profile_erased_at);
    assert.equal((await client.query(`SELECT 1 FROM data.channel_content_counters WHERE space_id=$1 AND channel_id=$2`, [spaceId, pageId])).rows.length, 0);
    assert.equal((await client.query(`SELECT 1 FROM data.message_mutations WHERE space_id=$1 AND channel_id=$2`, [spaceId, pageId])).rows.length, 0);
    assert.equal((await client.query(`SELECT 1 FROM data.outbox WHERE space_id=$1 AND aggregate_id=$2`, [spaceId, userPageBlockId])).rows.length, 0);

    const channelOwnedMsgId = `msg-chan-owned-${suffix}`;
    const sharedFromPageMsgId = `msg-shared-page-${suffix}`;
    await client.query(
      `INSERT INTO data.messages
        (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
         message_kind,content_hash,payload_kind,payload_ref,sent_at,created_at,updated_at,search_rank_sequence,
         container_kind,block_kind,home_container_id)
       VALUES
        ($1,$2,$3,2,1,'agent',$4,'xmatrix.message.text',$5,'hot-inline',$6,now(),now(),now(),'0004','channel','turn',NULL),
        ($1,$2,$7,3,1,'agent',$4,'xmatrix.message.text',$5,'hot-inline',$6,now(),now(),now(),'0005','channel','prose',$8)`,
      [spaceId, channelId, channelOwnedMsgId, instanceId, hash, `inline:${hash}`, sharedFromPageMsgId, pageId],
    );
    await client.query(`UPDATE data.channels SET mode='deleted', version=version+1 WHERE space_id=$1 AND channel_id=$2`, [spaceId, channelId]);
    await client.query(
      `INSERT INTO data.channel_deletions (space_id,channel_id,requested_by,requested_at,updated_at,state,objects_done)
       VALUES ($1,$2,$3,now(),now(),'purging',TRUE)`,
      [spaceId, channelId, userId],
    );
    for (let pass = 0; pass < 10; pass++) {
      if (await db.transaction({ requestId: `purge-${pass}`, operation: "test.channel-purge" }, (tx) => purgeChannelRows(tx, { spaceId, channelId, at: new Date().toISOString() }))) break;
    }
    const surviving = (await client.query(`SELECT message_id FROM data.messages WHERE space_id=$1`, [spaceId])).rows.map((r) => r.message_id);
    assert.equal(surviving.includes(channelOwnedMsgId), false);
    assert.equal(surviving.includes(pageBlockId), true);
    assert.equal(surviving.includes(roguePageBlockInChannelId), true);
    assert.equal(surviving.includes(sharedFromPageMsgId), true);
  });
});

// ── Phase 2: block_revisions ──────────────────────────────────────────────────

integration("Phase 2 block_revisions: flag off, copy-on-first-edit, coalescing boundaries, recall/delete, undo conflict & home permission", async () => {
  await withIsolatedDb("block_revisions_phase2", async ({ client, db }) => {
    const suffix = randomUUID().slice(0, 8);
    const spaceId = `space-rev-${suffix}`;
    const openChannel = `channel-open-${suffix}`;
    const privateChannel = `channel-priv-${suffix}`;
    const owner = `user-owner-${suffix}`;
    const member = `user-member-${suffix}`;
    await seedSpaceGraph(client, {
      spaceId, ownerUserId: owner, spaceName: "Revisions",
      members: [{ userId: member, role: "member", displayName: "Bob", email: "bob@example.com" }],
      channels: [{ channelId: openChannel, mode: "open" }, { channelId: privateChannel, mode: "closed" }],
    });

    const repo = new PostgresMessageRepository(db);
    const revCount = async (blockId) => Number((await client.query(
      `SELECT COUNT(*)::int AS count FROM data.block_revisions WHERE space_id=$1 AND block_id=$2`,
      [spaceId, blockId],
    )).rows[0].count);
    const edit = (tag, messageId, ver, userId, editedAt, body, extra = {}) => repo.updatePrepared({
      requestId: tag, commandId: `cmd-${tag}`, requestDigest: sha256(tag),
      spaceId, channelId: openChannel, messageId, expectedEntityVersion: ver,
      principal: { kind: "user", id: userId }, editedAt, prepared: preparedRecord(body), ...extra,
    });

    // 1. Flag OFF writes zero revision rows.
    const flagOffId = `msg-flag-off-${suffix}`;
    await appendMsg(repo, { spaceId, channelId: openChannel, userId: owner, messageId: flagOffId, body: "original off", sentAt: "2026-12-02T09:00:00.000Z" });
    assert.equal(await revCount(flagOffId), 0);
    await edit("edit-off-1", flagOffId, 1, owner, "2026-12-02T09:00:10.000Z", "edited off", { recordBlockRevision: false });
    assert.equal(await revCount(flagOffId), 0);

    // 2. Copy-on-first-edit + coalescing boundaries.
    const msgId = `msg-coal-${suffix}`;
    await appendMsg(repo, { spaceId, channelId: openChannel, userId: owner, messageId: msgId, body: "v1 original", sentAt: "2026-12-02T09:00:00.000Z" });
    assert.equal(await revCount(msgId), 0);

    const steps = [
      ["edit-1", 1, "2026-12-02T09:00:10.000Z", "v1 original", "v2 exec-1 step 1", { sourceExecutionId: "exec-1" }, 2],
      ["edit-2", 2, "2026-12-02T09:03:00.000Z", "v2 exec-1 step 1", "v2 exec-1 folded", { sourceExecutionId: "exec-1" }, 2],
      ["edit-3", 3, "2026-12-02T09:03:05.000Z", "v2 exec-1 folded", "v4 exec-2", { sourceExecutionId: "exec-2" }, 3],
      ["edit-4", 4, "2026-12-02T09:04:00.000Z", "v4 exec-2", "v5 human 0s", {}, 4],
      ["edit-5", 5, "2026-12-02T09:05:00.000Z", "v5 human 0s", "v5 human +60000ms folded", {}, 4],
      ["edit-6", 6, "2026-12-02T09:06:00.001Z", "v5 human +60000ms folded", "v7 human +60001ms new row", {}, 5],
    ];
    for (const [tag, ver, at, prev, next, extra, expectedRows] of steps) {
      await edit(tag, msgId, ver, owner, at, next, { recordBlockRevision: true, previousBody: prev, nextBody: next, ...extra });
      assert.equal(await revCount(msgId), expectedRows, tag);
    }

    // 3. Undo one step & concurrent edit conflict detection.
    const ownerP = { kind: "user", id: owner };
    const memberP = { kind: "user", id: member };
    const preflight = await repo.readBlockUndoTarget({ requestId: "undo-pre-1", spaceId, channelId: openChannel, blockId: msgId, principal: ownerP });
    assert.equal(preflight.currentVersion, 7);
    assert.equal(preflight.targetRevision?.body, "v5 human +60000ms folded");

    await edit("edit-concurrent", msgId, 7, owner, "2026-12-02T09:08:00.000Z", "v8 concurrent edit", {
      recordBlockRevision: true, previousBody: "v7 human +60001ms new row", nextBody: "v8 concurrent edit",
    });

    await assertControlError(
      () => repo.undoBlockRevision({
        requestId: "undo-stale", commandId: "cmd-undo-stale", requestDigest: sha256("undo-stale"),
        spaceId, channelId: openChannel, messageId: msgId, expectedEntityVersion: 7, principal: ownerP,
        prepared: preparedRecord("v5 human +60000ms folded"), restoredAt: "2026-12-02T09:08:05.000Z",
        targetRevisionNumber: preflight.targetRevision.revision, previousBody: "v7 human +60001ms new row", restoredBody: "v5 human +60000ms folded",
      }),
      { ErrorClass: MessageAuthorityError, code: "block_undo_conflict", status: 409 },
    );

    const freshPre = await repo.readBlockUndoTarget({ requestId: "undo-pre-2", spaceId, channelId: openChannel, blockId: msgId, principal: ownerP });
    assert.equal(freshPre.currentVersion, 8);
    assert.equal(freshPre.targetRevision?.body, "v7 human +60001ms new row");

    const restored = await repo.undoBlockRevision({
      requestId: "undo-fresh", commandId: "cmd-undo-fresh", requestDigest: sha256("undo-fresh"),
      spaceId, channelId: openChannel, messageId: msgId, expectedEntityVersion: 8, principal: ownerP,
      prepared: preparedRecord(freshPre.targetRevision.body), restoredAt: "2026-12-02T09:08:10.000Z",
      targetRevisionNumber: freshPre.targetRevision.revision, previousBody: "v8 concurrent edit", restoredBody: freshPre.targetRevision.body,
    });
    assert.equal(restored.entityVersion, 9);
    assert.equal(restored.restoredFromRevision, freshPre.targetRevision.revision);

    const history = await repo.listBlockRevisions({ requestId: "list-undo", spaceId, channelId: openChannel, blockId: msgId, principal: ownerP, limit: 10 });
    assert.equal(history.revisions[0].kind, "restore");
    assert.equal(history.revisions[0].basedOnRevision, freshPre.targetRevision.revision);
    assert.equal(history.revisions[0].body, "v7 human +60001ms new row");

    // 4. Recall writes revisions; only original author can undo a recalled block.
    const recallId = `msg-recall-${suffix}`;
    await appendMsg(repo, { spaceId, channelId: openChannel, userId: member, messageId: recallId, body: "before recall", sentAt: "2026-12-02T09:10:00.000Z" });
    await repo.tombstone({
      requestId: "recall-1", commandId: "cmd-recall-1", requestDigest: sha256("recall-1"),
      spaceId, channelId: openChannel, messageId: recallId, expectedEntityVersion: 1,
      principal: memberP, kind: "recall", redactedContentHash: sha256("redacted"),
      recordBlockRevision: true, previousBody: "before recall",
    });
    const recallHistory = await repo.listBlockRevisions({ requestId: "list-recall", spaceId, channelId: openChannel, blockId: recallId, principal: ownerP });
    assert.ok(recallHistory.recalledAt);
    assert.deepEqual(recallHistory.revisions.map((r) => ({ kind: r.kind, body: r.body })), [
      { kind: "recall", body: null }, { kind: "create", body: "before recall" },
    ]);
    await assertControlError(
      () => repo.readBlockUndoTarget({ requestId: "recall-undo-owner", spaceId, channelId: openChannel, blockId: recallId, principal: ownerP }),
      { ErrorClass: MessageAuthorityError, code: "forbidden", status: 403 },
    );
    assert.equal((await repo.readBlockUndoTarget({ requestId: "recall-undo-author", spaceId, channelId: openChannel, blockId: recallId, principal: memberP })).targetRevision?.body, "before recall");

    // 5. Home container write permission enforcement on undo.
    const homeProtectedId = `msg-home-${suffix}`;
    await appendMsg(repo, { spaceId, channelId: openChannel, userId: member, messageId: homeProtectedId, body: "member block v1", sentAt: "2026-12-02T09:12:00.000Z" });
    await edit("home-edit-1", homeProtectedId, 1, member, "2026-12-02T09:12:10.000Z", "member block v2", {
      recordBlockRevision: true, previousBody: "member block v1", nextBody: "member block v2",
    });
    await client.query(`UPDATE data.messages SET home_container_id=$3 WHERE space_id=$1 AND message_id=$2`, [spaceId, homeProtectedId, privateChannel]);
    await assertControlError(
      () => repo.readBlockUndoTarget({ requestId: "home-undo-denied", spaceId, channelId: openChannel, blockId: homeProtectedId, principal: memberP }),
      { ErrorClass: MessageAuthorityError, code: "forbidden", status: 403 },
    );
    const ownerPre = await repo.readBlockUndoTarget({ requestId: "home-undo-owner", spaceId, channelId: openChannel, blockId: homeProtectedId, principal: ownerP });
    assert.equal(ownerPre.homeContainerId, privateChannel);
    assert.equal(ownerPre.targetRevision?.body, "member block v1");
  });
});

// ── Phase 4: block placement matrix, cap, and transfer_home ───────────────────

integration("Phase 4 PostgreSQL five-subject §2.2 permission matrix, write-only move/unplace, suggest-only, and instant revocation", async () => {
  await withIsolatedDb("block_place_matrix", async ({ client, db }) => {
    const suffix = randomUUID().slice(0, 8);
    const seedPhase4Space = async (prefix, closedName, openName, extraMembers = []) => {
      const spaceId = `sp-${prefix}-${suffix}`;
      const ownerId = `u-own-${prefix}-${suffix}`;
      const memberAId = `u-ma-${prefix}-${suffix}`;
      const memberBId = `u-mb-${prefix}-${suffix}`;
      const chClosed = `ch-${closedName}-${suffix}`;
      const chOpen = `ch-${openName}-${suffix}`;
      await seedSpaceGraph(client, {
        spaceId, ownerUserId: ownerId, spaceName: "Phase4",
        members: [
          { userId: memberAId, role: "member", displayName: "MemberA", email: `${prefix}-ma@example.com` },
          { userId: memberBId, role: "member", displayName: "MemberB", email: `${prefix}-mb@example.com` },
          ...extraMembers,
        ],
        channels: [{ channelId: chClosed, mode: "closed" }, { channelId: chOpen, mode: "open" }],
        channelRoutes: true,
        channelAccess: [{ channelId: chClosed, subjectId: memberAId }],
      });
      return {
        spaceId, ownerId, memberAId, memberBId, chClosed, chOpen,
        owner: { kind: "user", id: ownerId, label: "Owner" },
        memberA: { kind: "user", id: memberAId, label: "MemberA" },
        memberB: { kind: "user", id: memberBId, label: "MemberB" },
      };
    };

    const viewerId = `u-view-${suffix}`;
    const { spaceId, ownerId, memberAId, memberBId, chClosed, chOpen, owner, memberA, memberB } = await seedPhase4Space(
      "p4m", "closed", "open", [{ userId: viewerId, role: "viewer", displayName: "Viewer", email: "viewer@example.com" }],
    );
    const guest = { kind: "guest", email: "guest@example.com" };
    const anonPublic = { kind: "public" };

    const agentUnauth = await seedRegisteredAgentRun(client, { spaceId, ownerUserId: memberBId, channelId: chOpen, suffix: "1", execKey: "ek-unauth" });
    const agentAuth = await seedRegisteredAgentRun(client, { spaceId, ownerUserId: ownerId, channelId: chClosed, suffix: "2", execKey: "ek-auth" });

    const pageRepo = new PostgresPageRepository(db, { creditsWaivedSpaceId: spaceId, isBlockStorageEnabled: () => true, mirrorPageRevisions: false });
    const restrictedPage = (await pageRepo.create({ requestId: "create-restricted", spaceId, principal: owner, body: "# Secret Spec\n\nRestricted secret spec paragraph.\n" })).page.pageId;
    await pageRepo.update({
      requestId: "restrict-page", spaceId, pageId: restrictedPage, principal: owner,
      accessMode: "restricted", agentSuggestOnly: true, access: [{ userId: memberAId, access: "read" }],
    });
    const publicPage = (await pageRepo.create({ requestId: "create-public", spaceId, principal: owner, body: "# Public Guide\n\nPublic visible guidance paragraph.\n" })).page.pageId;
    await pageRepo.publish({ requestId: "pub-page", spaceId, pageId: publicPage, principal: owner, published: true });
    const sharedPage = (await pageRepo.create({ requestId: "create-shared", spaceId, principal: owner, body: "# Guest Shared Page\n\nShared overview for external reader.\n" })).page.pageId;
    await client.query(`INSERT INTO data.page_guests (space_id, page_id, email, invited_by_user_id, created_at) VALUES ($1,$2,'guest@example.com',$3,now())`, [spaceId, sharedPage, ownerId]);

    const secondBlockId = async (containerId) => (await client.query(
      `SELECT block_id FROM data.container_blocks WHERE space_id=$1 AND container_id=$2 AND removed_at IS NULL ORDER BY local_sequence ASC`,
      [spaceId, containerId],
    )).rows[1].block_id;
    const restrictedBlockId = await secondBlockId(restrictedPage);
    const publicBlockId = await secondBlockId(publicPage);

    const closedBlockId = `blk-closed-${suffix}`;
    const turnBlockId = `blk-turn-${suffix}`;
    await seedChannelBlock(client, { spaceId, channelId: chClosed, messageId: closedBlockId, seq: 1, authorId: ownerId, blockKind: "prose", body: "CONFIDENTIAL_CLOSED_CHANNEL_FACT" });
    await seedChannelBlock(client, { spaceId, channelId: chOpen, messageId: turnBlockId, seq: 1, authorId: ownerId, blockKind: "turn", body: "Original speaker turn statement" });

    const repo = new PostgresBlockPlacementRepository(db);
    await assertControlError(
      repo.placeBlock({ requestId: "blind-place", spaceId, principal: memberB, blockId: closedBlockId, targetContainerId: chOpen }),
      { ErrorClass: BlockPlacementError, code: "block_not_found", status: 404 },
    );

    for (const targetContainerId of [publicPage, sharedPage, chOpen]) {
      await repo.placeBlock({ requestId: `place-c-${targetContainerId}`, spaceId, principal: owner, blockId: closedBlockId, targetContainerId });
      await repo.placeBlock({ requestId: `place-r-${targetContainerId}`, spaceId, principal: owner, blockId: restrictedBlockId, targetContainerId });
    }
    await repo.placeBlock({ requestId: "place-pub-shared", spaceId, principal: owner, blockId: publicBlockId, targetContainerId: sharedPage });
    await repo.placeBlock({ requestId: "place-pub-open", spaceId, principal: owner, blockId: publicBlockId, targetContainerId: chOpen });
    await repo.placeBlock({ requestId: "place-turn-pub", spaceId, principal: owner, blockId: turnBlockId, targetContainerId: publicPage });

    // Five-subject joint read checks
    const idsIn = async (req, p, containerId) => new Set((await repo.listContainerBlocks({ requestId: req, spaceId, principal: p, containerId })).blocks.map((b) => b.blockId));
    const publicIds = await idsIn("list-public", anonPublic, publicPage);
    assert.equal(publicIds.has(publicBlockId), true);
    assert.equal(publicIds.has(closedBlockId), false);
    assert.equal(publicIds.has(restrictedBlockId), false);
    assert.equal(publicIds.has(turnBlockId), false);

    const pubDoc = await pageRepo.publicRead({ requestId: "pub-read-body", spaceId, pageId: publicPage });
    assert.equal(pubDoc.page.body.includes("Restricted secret spec"), false);
    assert.equal(pubDoc.page.body.includes("CONFIDENTIAL_CLOSED_CHANNEL_FACT"), false);

    const guestIds = await idsIn("list-guest", guest, sharedPage);
    assert.equal(guestIds.has(publicBlockId), true);
    assert.equal(guestIds.has(closedBlockId), false);
    assert.equal(guestIds.has(restrictedBlockId), false);

    const unauthAgentIds = await idsIn("list-agent-unauth", agentUnauth, chOpen);
    assert.equal(unauthAgentIds.has(publicBlockId), true);
    assert.equal(unauthAgentIds.has(closedBlockId), false);
    assert.equal(unauthAgentIds.has(restrictedBlockId), false);

    const membSearch = await repo.searchContainerBlocks({ requestId: "search-memb", spaceId, principal: memberB, containerId: chOpen, query: "CONFIDENTIAL_CLOSED_CHANNEL_FACT" });
    assert.equal(membSearch.blocks.length, 0);

    const restrictedInOpen = (await repo.listContainerBlocks({ requestId: "list-mema", spaceId, principal: memberA, containerId: chOpen })).blocks.find((b) => b.blockId === restrictedBlockId);
    assert.ok(restrictedInOpen);
    assert.equal(restrictedInOpen.canEditContent, false);
    assert.equal(restrictedInOpen.canMoveOrUnplace, true);

    // Write-only on placement container: cannot edit content, CAN move & unplace without touching home.
    await assertControlError(
      repo.editPlacedBlockContent({ requestId: "mema-edit-forbidden", spaceId, principal: memberA, containerId: chOpen, blockId: restrictedBlockId, body: "Attempted overwrite" }),
      { ErrorClass: BlockPlacementError, code: "block_home_write_forbidden", status: 403 },
    );
    assert.equal((await repo.movePlacedBlock({ requestId: "mema-move-ok", spaceId, principal: memberA, containerId: chOpen, blockId: restrictedBlockId, afterBlockId: closedBlockId })).event.eventKind, "move");
    assert.equal((await repo.unplaceBlock({ requestId: "mema-unplace-ok", spaceId, principal: memberA, containerId: chOpen, blockId: restrictedBlockId })).event.eventKind, "remove");
    assert.match((await repo.readContainerBlock({ requestId: "home-still-intact", spaceId, principal: owner, containerId: restrictedPage, blockId: restrictedBlockId })).block.body, /Restricted secret spec paragraph/);

    // Turn author-only & agent_suggest_only
    await assertControlError(
      repo.editPlacedBlockContent({ requestId: "turn-non-author", spaceId, principal: memberA, containerId: publicPage, blockId: turnBlockId, body: "Tampered turn" }),
      { ErrorClass: BlockPlacementError, code: "block_turn_author_only", status: 403 },
    );
    const suggestion = await repo.editPlacedBlockContent({ requestId: "agent-suggest", spaceId, principal: agentAuth, containerId: publicPage, blockId: restrictedBlockId, body: "Agent proposed refinement" });
    assert.equal(suggestion.kind, "suggestion");
    assert.equal(suggestion.entityVersion, 1);
    const revRow = (await client.query(`SELECT kind, body, source_container_id FROM data.block_revisions WHERE space_id=$1 AND block_id=$2 ORDER BY revision DESC LIMIT 1`, [spaceId, restrictedBlockId])).rows[0];
    assert.deepEqual(revRow, { kind: "suggestion", body: "Agent proposed refinement", source_container_id: publicPage });

    // Instant revocation
    assert.equal((await repo.readContainerBlock({ requestId: "before-revoke", spaceId, principal: memberA, containerId: chOpen, blockId: closedBlockId })).block.blockId, closedBlockId);
    await client.query(`DELETE FROM data.channel_access WHERE space_id=$1 AND channel_id=$2 AND subject_id=$3`, [spaceId, chClosed, memberAId]);
    await assertControlError(
      repo.readContainerBlock({ requestId: "after-revoke", spaceId, principal: memberA, containerId: chOpen, blockId: closedBlockId }),
      { ErrorClass: BlockPlacementError, code: "block_not_found", status: 404 },
    );
  });
});

integration("Phase 4 PostgreSQL transfer_home exposure-widening confirmation, 32-placement cap, and delivery_cursors/fanout isolation", async () => {
  await withIsolatedDb("block_place_cap", async ({ client, db }) => {
    const suffix = randomUUID().slice(0, 8);
    const spaceId = `sp-p4c-${suffix}`;
    const ownerId = `u-own-${suffix}`;
    const memberAId = `u-ma-${suffix}`;
    const memberBId = `u-mb-${suffix}`;
    const chClosed = `ch-priv-${suffix}`;
    const chOpen = `ch-pub-${suffix}`;
    const members = [
      { userId: memberAId, role: "member", displayName: "MemberA", email: "ma@example.com" },
      { userId: memberBId, role: "member", displayName: "MemberB", email: "mb@example.com" },
    ];
    await seedSpaceGraph(client, {
      spaceId, ownerUserId: ownerId, spaceName: "Phase4", members,
      channels: [{ channelId: chClosed, mode: "closed" }, { channelId: chOpen, mode: "open" }],
      channelRoutes: true, channelAccess: [{ channelId: chClosed, subjectId: memberAId }],
    });
    const [owner, memberA, memberB] = [
      [ownerId, "Owner"], [memberAId, "MemberA"], [memberBId, "MemberB"],
    ].map(([id, label]) => ({ kind: "user", id, label }));

    await client.query(
      `INSERT INTO data.delivery_cursors (space_id, subject_id, channel_id, acknowledged_sequence, version, updated_at)
       VALUES ($1,$2,$3,42,1,now())`,
      [spaceId, `user:${memberAId}`, chOpen],
    );
    const blockId = `blk-main-${suffix}`;
    await seedChannelBlock(client, { spaceId, channelId: chClosed, messageId: blockId, seq: 1, authorId: ownerId, blockKind: "prose", body: "Initial home content" });

    const repo = new PostgresBlockPlacementRepository(db);
    await repo.placeBlock({ requestId: "p-open", spaceId, principal: owner, blockId, targetContainerId: chOpen });
    const fanout = await repo.resolveNonHomeFanoutTargets({ requestId: "fanout-1", spaceId, blockId });
    assert.equal(fanout?.targets.length, 1);
    assert.equal(fanout.targets[0].containerId, chOpen);
    assert.deepEqual([...fanout.targets[0].recipientUserIds].sort(), [memberAId, ownerId].sort());
    assert.equal(fanout.targets[0].recipientUserIds.includes(memberBId), false);

    for (let i = 1; i <= 10; i++) {
      const edited = await repo.editPlacedBlockContent({
        requestId: `edit-${i}`, spaceId, principal: owner, containerId: chOpen, blockId, body: `Updated content iteration ${i}`,
      });
      assert.equal(edited.entityVersion, i + 1);
      assert.equal(edited.nonHomeTargets.length, 1);
    }
    const cursorAfter = (await client.query(`SELECT acknowledged_sequence FROM data.delivery_cursors WHERE space_id=$1 AND channel_id=$2`, [spaceId, chOpen])).rows[0];
    assert.equal(Number(cursorAfter.acknowledged_sequence), 42);

    // 32-placement hard cap
    const extraChannels = [];
    for (let idx = 2; idx <= MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS + 1; idx++) {
      const cid = `ch-cap-${idx}-${suffix}`;
      extraChannels.push(cid);
      await client.query(
        `INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
         VALUES ($1,$2,$1,$1,'open',$1,1,'{}'::jsonb,now(),now())`,
        [cid, spaceId],
      );
      await client.query(
        `INSERT INTO control.channel_space_routes (channel_id,space_id,shard_id,placement_epoch,entity_version,state,updated_at)
         VALUES ($1,$2,'shard-0',1,1,'active',now())`,
        [cid, spaceId],
      );
    }
    for (let i = 0; i < MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS - 1; i++) {
      await repo.placeBlock({ requestId: `cap-place-${i}`, spaceId, principal: owner, blockId, targetContainerId: extraChannels[i] });
    }
    const overflowChannel = extraChannels[MAX_BLOCK_CROSS_CONTAINER_PLACEMENTS - 1];
    await assertControlError(
      repo.placeBlock({ requestId: "cap-overflow", spaceId, principal: owner, blockId, targetContainerId: overflowChannel }),
      { ErrorClass: BlockPlacementError, code: "block_placement_limit_exceeded", status: 409 },
    );
    await repo.unplaceBlock({ requestId: "cap-free", spaceId, principal: owner, containerId: extraChannels[0], blockId });
    await repo.placeBlock({ requestId: "cap-retry-ok", spaceId, principal: owner, blockId, targetContainerId: overflowChannel });

    // transfer_home widening & narrowing
    await assertControlError(
      repo.transferHome({ requestId: "xfer-nonadmin", spaceId, principal: memberA, blockId, targetContainerId: chOpen, confirmExposureWidening: true }),
      { ErrorClass: BlockPlacementError, code: "transfer_home_admin_required", status: 403 },
    );
    await assertControlError(
      repo.transferHome({ requestId: "xfer-unconfirmed", spaceId, principal: owner, blockId, targetContainerId: chOpen }),
      { ErrorClass: BlockPlacementError, code: "transfer_home_confirmation_required", status: 409 },
    );
    const transferred = await repo.transferHome({ requestId: "xfer-confirmed", spaceId, principal: owner, blockId, targetContainerId: chOpen, confirmExposureWidening: true });
    assert.equal(transferred.transferred, true);
    assert.equal(transferred.widensExposure, true);
    assert.equal(transferred.newHomeContainerId, chOpen);
    assert.equal((await repo.readContainerBlock({ requestId: "memb-after-xfer", spaceId, principal: memberB, containerId: chOpen, blockId })).block.homeContainerId, chOpen);

    const narrowed = await repo.transferHome({ requestId: "xfer-narrow", spaceId, principal: memberA, blockId, targetContainerId: chClosed });
    assert.equal(narrowed.transferred, true);
    assert.equal(narrowed.widensExposure, false);
    assert.equal(narrowed.newHomeContainerId, chClosed);
    await assertControlError(
      repo.readContainerBlock({ requestId: "memb-after-narrow", spaceId, principal: memberB, containerId: chOpen, blockId }),
      { ErrorClass: BlockPlacementError, code: "block_not_found", status: 404 },
    );
  });
});
