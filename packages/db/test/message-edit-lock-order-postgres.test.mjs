import assert from "node:assert/strict";
import { Client } from "pg";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import {
  createAuthorityDatabase,
  PostgresMessageRepository,
  updateInlineCommentAnchorMessage,
} from "../dist/index.js";
import { integration, isolatedPostgres, seedTestSpacePlacement } from "./postgres-database.fixture.mjs";

function makePrepared(body, bodyHash, suffix) {
  return {
    bodyHash,
    recordDigest: suffix.repeat(64).slice(0, 64),
    senderSnapshotDigest: "d".repeat(64),
    codecId: "canonical-clone-cbor-v1",
    payloadSchemaVersion: 1,
    recordEncodedBytes: Math.max(2, body.length),
    fieldPresenceBase64: "AA",
    payloadBundleBase64: "AA",
    preview: { bodyPreview: body.slice(0, 80), senderSnapshot: { kind: "user", label: "Owner" } },
    document: { body, metadata: {} },
  };
}

// XMATRIX-HUB-KF: human message edits with launch/invocationSelections, batch
// edits without expectedContentRevision, and appends with invocationSelections
// must take the exclusive Channel lock (runtime_new_work = FOR UPDATE) before
// locking data.messages, so they never upgrade a shared Channel lock into a
// 40P01 deadlock against concurrent edits on the same block.
integration(
  "XMATRIX-HUB-KF: launch/selection edits, selection appends, and reanchor preserve Channel-before-message lock order without 40P01 deadlocks",
  async () => {
    const fixture = await isolatedPostgres("message_edit_lock_order", { shard: true });
    const holder = fixture.client;
    const spaceId = "lock-space";
    const channelId = "lock-channel";
    const ownerId = "lock-owner";
    const messageId = "lock-msg-1";
    const now = new Date().toISOString();

    const queryLog = [];
    let pauseAfterFirstEditMessageLock = false;
    let releaseFirstEdit;
    let firstEditLockedMessage;
    const resetBarrier = () => {
      pauseAfterFirstEditMessageLock = true;
      firstEditLockedMessage = new Promise((resolve) => {
        releaseFirstEdit = resolve;
      });
    };
    let resumeFirstEdit;
    const armResume = () => new Promise((resolve) => {
      resumeFirstEdit = resolve;
    });

    const database = createAuthorityDatabase({
      connectionString: fixture.url.toString(),
      shardId: "shard-0",
      applicationName: "xmatrix-hub-lock-order-test",
      lockTimeoutMs: 5_000,
      observer: (obs) => {
        if (!obs.queryName.startsWith("database_phase_")) {
          queryLog.push({ op: obs.operation, queryName: obs.queryName });
        }
      },
      clientFactory: (config) => {
        const client = new Client(config);
        const origQuery = client.query.bind(client);
        client.query = async (input, values) => {
          const text = typeof input === "string" ? input : input.text;
          const result = await origQuery(input, values);
          if (
            pauseAfterFirstEditMessageLock
            && /FROM data\.messages m WHERE m\.space_id = \$1 AND m\.channel_id = \$2\s+AND m\.message_id = \$3 .*FOR UPDATE/u.test(text)
          ) {
            pauseAfterFirstEditMessageLock = false;
            releaseFirstEdit?.();
            await gatePromise;
          }
          return result;
        };
        return client;
      },
    });
    let gatePromise = Promise.resolve();
    const repository = new PostgresMessageRepository(database);
    const placement = { spaceId, shardId: "shard-0", placementEpoch: 1 };

    try {
      await seedTestSpacePlacement(holder, spaceId, now);
      await holder.query(
        `INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,created_at,updated_at)
         VALUES ($1,$2,'Lock Order',$1,1,now(),now())`,
        [spaceId, ownerId],
      );
      await holder.query(
        `INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at)
         VALUES ($1,$2,'owner',1,now(),now())`,
        [spaceId, ownerId],
      );
      await holder.query(
        `INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at)
         VALUES ($1,$2,'Lock Order',$1,'open',$1,1,now(),now())`,
        [channelId, spaceId],
      );
      await holder.query(
        `INSERT INTO data.machines (owner_user_id,machine_id,name) VALUES ($1,'m-1','M1')`,
        [ownerId],
      );
      await holder.query(
        `INSERT INTO data.agent_registrations (owner_user_id,machine_id,harness,version,created_at,updated_at)
         VALUES ($1,'m-1','codex',1,now(),now())`,
        [ownerId],
      );
      await holder.query(
        `INSERT INTO data.space_agent_registrations
         (space_id,owner_user_id,machine_id,harness,display_name,configuration_json,version,created_at,updated_at)
         VALUES ($1,$2,'m-1','codex','codex','{}'::jsonb,1,now(),now())`,
        [spaceId, ownerId],
      );
      await holder.query(
        `INSERT INTO data.space_agent_registration_access
         (space_id,owner_user_id,machine_id,harness,grant_state,grant_revision,grant_execution_revision,
          policy_state,policy_revision,policy_execution_revision,grant_limits,policy_limits,updated_at)
         VALUES ($1,$2,'m-1','codex','active',1,1,'enabled',1,1,'{}'::jsonb,'{}'::jsonb,now())`,
        [spaceId, ownerId],
      );

      const initialBody = "Initial draft";
      const initialHash = await digestCanonicalCloneCborV1(initialBody);
      await repository.reserveAppendSequence({
        requestId: "req-seed", commandId: "cmd-seed", spaceId, channelId, observedPostgresHead: 0, placement,
      });
      await repository.append({
        requestId: "req-seed", commandId: "cmd-seed", messageId, spaceId, channelId, sequence: 1,
        principal: { kind: "user", id: ownerId }, senderKind: "user", senderId: ownerId,
        messageKind: "xmatrix.message.text", sentAt: now, requestDigest: "1".repeat(64),
        prepared: makePrepared(initialBody, initialHash, "a"), placement,
      });

      // 1. Concurrent message.edit with launch:true vs plain message.edit on the same block.
      // Before the fix, Tx1 held channels FOR SHARE + messages FOR UPDATE then upgraded channels
      // to FOR UPDATE while Tx2 held channels FOR SHARE waiting on messages FOR UPDATE -> 40P01.
      const launchBody = "@codex please investigate";
      const launchHash = await digestCanonicalCloneCborV1(launchBody);
      const plainBody = "Plain concurrent edit";
      const plainHash = await digestCanonicalCloneCborV1(plainBody);
      queryLog.length = 0;
      resetBarrier();
      gatePromise = armResume();

      const txLaunch = repository.updatePrepared({
        requestId: "req-edit-launch", commandId: "cmd-edit-launch", requestDigest: "2".repeat(64),
        spaceId, channelId, messageId, expectedEntityVersion: 1,
        principal: { kind: "user", id: ownerId }, editedAt: new Date().toISOString(),
        prepared: makePrepared(launchBody, launchHash, "b"),
        previousBody: initialBody, nextBody: launchBody, launch: true,
      });
      await firstEditLockedMessage;

      const txPlain = repository.updatePrepared({
        requestId: "req-edit-plain", commandId: "cmd-edit-plain", requestDigest: "3".repeat(64),
        spaceId, channelId, messageId, expectedEntityVersion: 1,
        principal: { kind: "user", id: ownerId }, editedAt: new Date().toISOString(),
        prepared: makePrepared(plainBody, plainHash, "c"),
        previousBody: initialBody, nextBody: plainBody,
      });
      // Give Tx2 time to enter PostgreSQL and contend on the Channel lock.
      await new Promise((resolve) => setTimeout(resolve, 100));
      resumeFirstEdit?.();

      const [launchOutcome, plainOutcome] = await Promise.allSettled([txLaunch, txPlain]);
      assert.equal(launchOutcome.status, "fulfilled", `launch edit failed: ${launchOutcome.reason}`);
      assert.equal(launchOutcome.value.entityVersion, 2);
      assert.equal(plainOutcome.status, "rejected");
      assert.equal(plainOutcome.reason?.code, "message_version_conflict", `expected 409 conflict, not 40P01: ${plainOutcome.reason}`);

      const editQueries = queryLog.filter((entry) => entry.op === "message.edit").map((entry) => entry.queryName);
      const firstRuntimeLock = editQueries.indexOf("channel_capability_runtime_new_work_v3");
      const firstMsgLock = editQueries.indexOf("message_mutation_candidate_lock_v1");
      assert.ok(firstRuntimeLock >= 0, `expected runtime_new_work lock, got: ${editQueries.join(", ")}`);
      assert.ok(firstRuntimeLock < firstMsgLock, `runtime_new_work must precede message lock: ${editQueries.join(", ")}`);

      // 2. Concurrent message.edit with invocationSelections vs plain message.edit on v2.
      const makeSelectionEnvelope = (sourceRevision, sourceBodyHash) => ({
        schemaVersion: 1,
        sourceRevision,
        sourceBodyHash,
        selections: [{
          start: 0, end: selText.length, text: selText,
          target: { kind: "registration", key: { spaceId, ownerUserId: ownerId, machineId: "m-1", harness: "codex" } },
        }],
      });
      const selBody = "@codex:new check this";
      const selHash = await digestCanonicalCloneCborV1(selBody);
      const selText = "@codex:new";
      const selections = makeSelectionEnvelope(3, selHash);
      resetBarrier();
      gatePromise = armResume();
      const txSel = repository.updatePrepared({
        requestId: "req-edit-sel", commandId: "cmd-edit-sel", requestDigest: "4".repeat(64),
        spaceId, channelId, messageId, expectedEntityVersion: 2,
        principal: { kind: "user", id: ownerId }, editedAt: new Date().toISOString(),
        prepared: makePrepared(selBody, selHash, "e"),
        previousBody: launchBody, nextBody: selBody, launch: true, invocationSelections: selections,
      });
      await firstEditLockedMessage;
      const txPlain2 = repository.updatePrepared({
        requestId: "req-edit-plain-2", commandId: "cmd-edit-plain-2", requestDigest: "5".repeat(64),
        spaceId, channelId, messageId, expectedEntityVersion: 2,
        principal: { kind: "user", id: ownerId }, editedAt: new Date().toISOString(),
        prepared: makePrepared(plainBody, plainHash, "f"),
        previousBody: launchBody, nextBody: plainBody,
      });
      await new Promise((resolve) => setTimeout(resolve, 100));
      resumeFirstEdit?.();
      const [selOutcome, plain2Outcome] = await Promise.allSettled([txSel, txPlain2]);
      assert.equal(selOutcome.status, "fulfilled", `selection edit failed: ${selOutcome.reason}`);
      assert.equal(selOutcome.value.entityVersion, 3);
      assert.equal(plain2Outcome.status, "rejected");
      assert.equal(plain2Outcome.reason?.code, "message_version_conflict");

      // 3. applyDocumentPatchBatch without expectedContentRevision + launch:true takes runtime_new_work first.
      queryLog.length = 0;
      const batchBody = "@codex batch launch";
      const batchHash = await digestCanonicalCloneCborV1(batchBody);
      await repository.applyDocumentPatchBatch({
        requestId: "req-batch-launch", commandId: "cmd-batch-launch", requestDigest: "6".repeat(64),
        spaceId, channelId, principal: { kind: "user", id: ownerId },
        operations: [{
          kind: "edit", messageId, expectedEntityVersion: 3, editedAt: new Date().toISOString(),
          prepared: makePrepared(batchBody, batchHash, "7"),
          previousBody: selBody, nextBody: batchBody, launch: true,
        }],
      });
      const batchQueries = queryLog.filter((entry) => entry.op === "message.document-patch").map((entry) => entry.queryName);
      assert.ok(
        batchQueries.indexOf("channel_capability_runtime_new_work_v3") >= 0
        && batchQueries.indexOf("channel_capability_runtime_new_work_v3") < batchQueries.indexOf("message_mutation_candidates_lock_v1"),
        `batch launch must lock channel FOR UPDATE before messages: ${batchQueries.join(", ")}`,
      );

      // 4. message.append with invocationSelections uses message_append_preflight_launch_v1 (FOR UPDATE up front).
      queryLog.length = 0;
      const appendBody = "@codex:new appended task";
      const appendHash = await digestCanonicalCloneCborV1(appendBody);
      const appendSelections = makeSelectionEnvelope(1, appendHash);
      await repository.reserveAppendSequence({
        requestId: "req-append-sel", commandId: "cmd-append-sel", spaceId, channelId, observedPostgresHead: 1, placement,
      });
      await repository.append({
        requestId: "req-append-sel", commandId: "cmd-append-sel", messageId: "lock-msg-2",
        spaceId, channelId, sequence: 2,
        principal: { kind: "user", id: ownerId }, senderKind: "user", senderId: ownerId,
        messageKind: "xmatrix.message.text", sentAt: new Date().toISOString(), requestDigest: "8".repeat(64),
        prepared: makePrepared(appendBody, appendHash, "9"),
        attentionBody: appendBody, invocationSelections: appendSelections, placement,
      });
      const appendQueries = queryLog.filter((entry) => entry.op === "message.append").map((entry) => entry.queryName);
      assert.equal(appendQueries[0], "message_append_preflight_launch_v1", `expected launch preflight, got: ${appendQueries.join(", ")}`);

      // 5. updateInlineCommentAnchorMessage takes Channel share lock before message row lock.
      queryLog.length = 0;
      const reanchorBody = "Reanchored comment";
      const reanchorHash = await digestCanonicalCloneCborV1(reanchorBody);
      const reanchored = await updateInlineCommentAnchorMessage(database, {
        requestId: "req-reanchor", spaceId, channelId, messageId, expectedVersion: 4,
        prepared: makePrepared(reanchorBody, reanchorHash, "0"), editedAt: new Date().toISOString(),
      });
      assert.equal(reanchored.updated, true);
      const reanchorQueries = queryLog.filter((entry) => entry.op === "message.comment_reanchor_update").map((entry) => entry.queryName);
      assert.ok(
        reanchorQueries.indexOf("channel_lifecycle_lock_message_active_command_v1") >= 0
        && reanchorQueries.indexOf("channel_lifecycle_lock_message_active_command_v1") < reanchorQueries.indexOf("message_inline_comment_reanchor_lock_v2"),
        `reanchor must lock channel before message: ${reanchorQueries.join(", ")}`,
      );
    } finally {
      resumeFirstEdit?.();
      await holder.query("ROLLBACK").catch(() => {});
      await fixture.close();
    }
  },
);
