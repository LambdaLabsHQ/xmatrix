import assert from "node:assert/strict";
import test from "node:test";

import {
  classifyDatabaseErrorCode,
  classifyHyperdriveProviderReason,
  createAuthorityDatabase,
  DatabaseContractError,
  databaseFailureEvidence,
  isDatabaseConnectivityCode,
  isDatabaseRetryableEvidenceCode,
  isDatabaseTransportCode,
  lostBeforeCommit,
  PostgresMessageRepository,
  PostgresPublicEngagementRepository,
  PostgresSpaceControlRepository,
} from "../dist/index.js";
import { runMessageTombstoneRowUpdate } from "../dist/message-document-patch.js";
import { retryPool } from "./retry-pool.fixture.mjs";

function singleReadEnforcingDatabase(handler) {
  const calls = [];
  return {
    calls,
    async transaction(context, callback) {
      let used = false;
      const tx = {
        async query(query) {
          if (context.statement === "single_read") {
            if (used) throw new DatabaseContractError("a single read transaction allows one query");
            used = true;
          }
          calls.push({ operation: context.operation, statement: context.statement ?? "transaction", query });
          return handler(query, context);
        },
      };
      return callback(tx);
    },
  };
}

test("PostgresPublicEngagementRepository.read executes strictly one query under single_read", async () => {
  const db = singleReadEnforcingDatabase((query) => {
    assert.equal(query.name, "public_engagement_read_v1");
    return [{
      reactions_json: [{ reaction: "helpful", cnt: 3 }, { reaction: "insightful", cnt: 2 }],
      viewer_reactions_json: ["helpful"],
      polls_json: [{ poll_id: "p1", option_index: 1, cnt: 4 }],
      viewer_votes_json: [{ poll_id: "p1", option_index: 1 }],
      comments_json: [{
        comment_id: "c1",
        author_name: "Alice",
        body: "Great post",
        created_at: "2026-12-21T10:00:00.000Z",
      }],
    }];
  });
  const repo = new PostgresPublicEngagementRepository(db);
  const result = await repo.read({
    requestId: "req-1",
    kind: "page",
    publicId: "ab12cd34ef56",
    viewerHash: "a".repeat(32),
  });
  assert.equal(db.calls.length, 1);
  assert.deepEqual(result.reactions, { helpful: 3, insightful: 2 });
  assert.deepEqual(result.viewerReactions, ["helpful"]);
  assert.deepEqual(result.polls, { p1: { counts: [0, 4], total: 4, viewerOption: 1 } });
  assert.equal(result.comments.length, 1);
  assert.equal(result.comments[0].authorName, "Alice");
});

test("runMessageTombstoneRowUpdate aligns data.messages, message_attachment_refs, and channel_document_blocks attachments", async () => {
  const queries = [];
  const tx = {
    async query(q) {
      queries.push(q);
      return [{ message_id: "m1" }];
    },
  };
  await runMessageTombstoneRowUpdate(tx, {
    spaceId: "s1",
    channelId: "c1",
    messageId: "m1",
    expectedVersion: 1,
    entityVersion: 2,
    kind: "recall",
    now: "2026-12-21T10:00:00.000Z",
    redactedContentHash: "a".repeat(64),
    clearAttachments: false,
  });
  assert.equal(queries[0].values[8], false);
  assert.match(queries[0].text, /attachments_json = CASE WHEN \$9::boolean THEN '\[\]'::jsonb ELSE attachments_json END/u);
  assert.match(queries[0].text, /DELETE FROM data\.message_attachment_refs/u);
  assert.match(queries[0].text, /attachments_json = EXCLUDED\.attachments_json/u);

  await runMessageTombstoneRowUpdate(tx, {
    spaceId: "s1",
    channelId: "c1",
    messageId: "m2",
    expectedVersion: 1,
    entityVersion: 2,
    kind: "delete",
    now: "2026-12-21T10:00:00.000Z",
    redactedContentHash: "b".repeat(64),
  });
  assert.equal(queries[1].values[8], true, "delete defaults clearAttachments to true");
});

test("applyDocumentPatchBatchInTx does not issue redundant channel_document_block_upsert clobbering block_kind or body", async () => {
  const names = [];
  const repo = new PostgresMessageRepository({
    cacheMode: "disabled",
    async transaction(_ctx, cb) { return cb(tx); },
  });
  const tx = {
    async query(q) {
      names.push(q.name);
      if (q.name === "message_command_replay_v1") return [];
      if (q.name.includes("channel_capability")) {
        return [{
          channel_id: "c1",
          channel_mode: "open",
          space_id: "s1",
          space_role: "owner",
          member_role: "owner",
          allowed: true,
        }];
      }
      if (q.name === "message_mutation_candidates_lock_v1") {
        return [{
          message_id: "m1",
          channel_id: "c1",
          space_id: "s1",
          container_kind: "channel",
          home_container_id: "c1",
          channel_mode: "open",
          timeline_sequence: "1",
          position: "0000000000000000001",
          entity_version: "1",
          author_kind: "user",
          author_id: "u1",
          message_kind: "xmatrix.message.custom",
          recalled_at: null,
          deleted_at: null,
          payload_bundle_base64: "ZGF0YQ==",
          attachments_json: [],
        }];
      }
      if (q.name === "message_edit_update_v1") return [{ message_id: "m1" }];
      if (q.name.startsWith("channel_content_revision_bump")) return [{ content_revision: "2" }];
      return [];
    },
  };
  await repo.applyDocumentPatchBatchInTx(tx, {
    commandId: "cmd-1",
    requestDigest: "1".repeat(64),
    spaceId: "s1",
    channelId: "c1",
    principal: { kind: "user", id: "u1" },
    operations: [{
      kind: "edit",
      messageId: "m1",
      expectedEntityVersion: 1,
      editedAt: "2026-12-21T10:00:00.000Z",
      prepared: {
        codecId: "json-v1",
        payloadSchemaVersion: 1,
        fieldPresenceBase64: "AA==",
        payloadBundleBase64: "ZGF0YQ==",
        bodyHash: "2".repeat(64),
        senderSnapshotDigest: "3".repeat(64),
        recordDigest: "4".repeat(64),
        recordEncodedBytes: 4,
        preview: { bodyPreview: "hello", senderSnapshot: { kind: "user", id: "u1" } },
      },
      // Omit nextBody (metadata/attachment-only edit) — must not trigger wipe to "".
    }],
  });
  assert.ok(!names.some((n) => n.startsWith("channel_document_block_upsert")),
    `unexpected redundant channel_document_block_upsert in ${JSON.stringify(names)}`);
});

test("restoreSpace executes zero nested transactions (safe on max:1 single-connection pools)", async () => {
  let activeTransactions = 0;
  let maxConcurrentTransactions = 0;
  const db = {
    cacheMode: "disabled",
    shardId: "default",
    async transaction(ctx, cb) {
      activeTransactions += 1;
      maxConcurrentTransactions = Math.max(maxConcurrentTransactions, activeTransactions);
      assert.equal(activeTransactions, 1, `nested transaction detected during ${ctx.operation}`);
      let used = false;
      try {
        return await cb({
          async query(q) {
            if (ctx.statement === "single_read") {
              if (used) throw new DatabaseContractError("a single read transaction allows one query");
              used = true;
            }
            if (q.name === "space_placement_resolve_v1") {
              return [{
                space_id: "s1",
                shard_id: "default",
                placement_epoch: "1",
                state: "active",
                target_shard_id: null,
                plan_class: "standard",
              }];
            }
            if (q.name === "space_restore_preread_members_v1") {
              return [{ owner_user_id: "owner-1", members_json: [{ userId: "owner-1", role: "owner", joinedAt: "2026-01-01T00:00:00.000Z" }] }];
            }
            if (q.name === "space_restore_deleted_accounts_v2") return [];
            if (q.name === "account_space_closure_fence_v1") return [];
            if (q.name === "space_command_replay_v1") return [];
            if (q.name === "space_deletion_lock_v1") {
              return [{
                space_id: "s1",
                owner_user_id: "owner-1",
                state: "scheduled",
                scheduled_at: "2026-12-20T00:00:00.000Z",
                purge_after: "2026-12-27T00:00:00.000Z",
                members_json: [{ userId: "owner-1", role: "owner", joinedAt: "2026-01-01T00:00:00.000Z" }],
              }];
            }
            if (q.name === "space_restore_lock_v1") return [{ version: "1", search_rank_sequence: "1" }];
            if (q.name === "space_restore_head_v1") return [{ commit_sequence: "2" }];
            return [];
          },
        });
      } finally {
        activeTransactions -= 1;
      }
    },
  };
  const spaces = new PostgresSpaceControlRepository(db, "default");
  const res = await spaces.restoreSpace({
    requestId: "req-restore-1",
    commandId: "cmd-restore-1",
    actorUserId: "owner-1",
    spaceId: "s1",
    at: "2026-12-21T10:00:00.000Z",
  });
  assert.equal(res.kind, "space_restore");
  assert.equal(maxConcurrentTransactions, 1);
});

test("canonical database failure classification unifies Hyperdrive 58000 and connectivity codes", async () => {
  const poolAcquire = Object.assign(new Error("Failed to acquire a connection from the pool."), { code: "58000" });
  const connRefused = Object.assign(new Error("Server connection attempt failed: connection_refused"), { code: "58000" });
  const internalErr = Object.assign(new Error("Internal error."), { code: "58000" });

  assert.equal(classifyDatabaseErrorCode(poolAcquire), "CONNECT_TIMEOUT");
  assert.equal(classifyDatabaseErrorCode(connRefused), "ECONNREFUSED");
  assert.equal(classifyDatabaseErrorCode(internalErr), "58000");
  assert.equal(classifyHyperdriveProviderReason(poolAcquire), "hyperdrive_pool_acquire");
  assert.equal(classifyHyperdriveProviderReason(connRefused), "hyperdrive_connection_refused");
  assert.equal(classifyHyperdriveProviderReason(internalErr), "hyperdrive_internal");
  assert.equal(classifyHyperdriveProviderReason(Object.assign(new Error("Internal error."), { code: "42P01" })), undefined);

  assert.equal(isDatabaseTransportCode("ECONNREFUSED"), true);
  assert.equal(isDatabaseTransportCode("ENOTFOUND"), true);
  assert.equal(isDatabaseConnectivityCode("ECONNREFUSED"), true);
  assert.equal(isDatabaseRetryableEvidenceCode("QUERY_READ_TIMEOUT"), true);
  assert.equal(isDatabaseRetryableEvidenceCode("CONNECTION_UNUSABLE"), true);
  assert.equal(isDatabaseRetryableEvidenceCode("ECONNREFUSED"), true);
  assert.equal(lostBeforeCommit(connRefused), true);

  // Verify single_read retries once on Hyperdrive 58000 pool-acquire and captures CONNECT_TIMEOUT evidence.
  const fake = retryPool(/single_read/u, [
    Object.assign(new Error("Failed to acquire a connection from the pool."), { code: "58000" }),
    Object.assign(new Error("Failed to acquire a connection from the pool."), { code: "58000" }),
  ]);
  const caught = await createAuthorityDatabase({
    connectionString: "postgres://example.invalid/xmatrix",
    shardId: "shard-hyperdrive-58000",
    poolFactory: fake.factory,
  }).transaction(
    { requestId: "hd-1", operation: "read", statement: "single_read" },
    (tx) => tx.query({ name: "read_v1", text: "SELECT 1", maxRows: 1 }),
  ).catch((e) => e);
  const attempts = databaseFailureEvidence(caught);
  assert.equal(attempts.length, 2, "single_read must retry once on Hyperdrive pool-acquire");
  assert.equal(attempts[0].code, "CONNECT_TIMEOUT");
  assert.equal(attempts[1].code, "CONNECT_TIMEOUT");
});
