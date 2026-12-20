import assert from "node:assert/strict";
import test from "node:test";
import {
  ConnectivityBreaker,
  databaseFailureEvidence,
  DatabaseCommitUnknownError,
  PostgresMessageRepository,
} from "../dist/index.js";
import { activePlacementRow, recordingDatabase, storedMessageRow } from "./recording-database.fixture.mjs";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const DIGEST = "2".repeat(64);
const NOW = "2026-11-30T14:00:00.000Z";
const CHANNEL_ROW = {
  channel_id: "channel-1",
  space_id: "space-1",
  mode: "open",
  metadata_json: {},
  version: 1,
  archived_at: null,
};

function originLost() {
  return Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
}

function lockTimeout() {
  return Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
}

const commands = {
  acknowledge: {
    matchSql: /channel_capability|data\.channels/u,
    matchWrite: /INSERT INTO data\.delivery_cursors/u,
    run: (database) => new PostgresMessageRepository(database).acknowledge({
      requestId: "ack-1",
      commandId: "agent-ack:instance-1:channel-1:4",
      requestDigest: DIGEST,
      spaceId: "space-1",
      channelId: "channel-1",
      principal: { kind: "agent", id: "instance-1" },
      sequence: 4,
    }),
    assertValue: (value) => {
      assert.equal(value.ackedSequence, 4);
      assert.equal(value.committedSequence, 9);
      assert.equal(value.advanced, true);
    },
  },
  tombstone: {
    matchSql: /FROM data\.messages m/u,
    matchWrite: /UPDATE data\.messages SET recalled_at/u,
    run: (database) => new PostgresMessageRepository(database).tombstone({
      requestId: "recall-1",
      commandId: "message-recall:message-1",
      requestDigest: DIGEST,
      spaceId: "space-1",
      channelId: "channel-1",
      messageId: "message-1",
      expectedEntityVersion: 1,
      principal: { kind: "user", id: "author-1" },
      kind: "recall",
      redactedContentHash: "f".repeat(64),
    }),
    assertValue: (value) => {
      assert.equal(value.messageId, "message-1");
      assert.equal(value.entityVersion, 2);
    },
  },
  settleQuestionnaire: {
    matchSql: /FROM data\.messages m/u,
    matchWrite: /INSERT INTO data\.message_annotations/u,
    run: (database) => new PostgresMessageRepository(database).settleQuestionnaire({
      requestId: "settle-1",
      spaceId: "space-1",
      channelId: "channel-1",
      messageId: "message-1",
      settlement: { status: "answered", at: NOW, by: "user-1" },
      requestDigest: DIGEST,
    }),
    assertValue: (value) => {
      assert.equal(value?.changed, true);
      assert.equal(value?.state?.status, "answered");
    },
  },
};

function messageFixture(spec, stage, failures, breaker = new ConnectivityBreaker("shard-0")) {
  const directory = recordingDatabase((query) =>
    query.name === "space_placement_resolve_v1" ? [activePlacementRow()] : []);
  const { database: wire, pools } = wireRecoveryDatabase(stage, failures, {
    shardId: "shard-0",
    breaker,
    phaseForQuery: (text) =>
      spec.matchWrite.test(text) ? "write" : spec.matchSql.test(text) ? "sql" : "other",
    rowsForQuery: (text) => {
      if (/FROM control\.space_placement/u.test(text)) return [activePlacementRow()];
      if (/^SELECT[\s\S]*FROM data\.messages m/u.test(text)) {
        return [{ ...storedMessageRow(NOW), space_id: "space-1", channel_mode: "open" }];
      }
      if (/FROM data\.channels/u.test(text)) return [CHANNEL_ROW];
      if (/MAX\(timeline_sequence\)/u.test(text)) return [{ sequence: 9 }];
      if (/UPDATE data\.messages SET[\s\S]*RETURNING/u.test(text)) return [{ message_id: "message-1" }];
      return [];
    },
  });
  return {
    pools,
    database: {
      ...wire,
      cacheMode: "disabled",
      openSession: () => wire.openSession(),
      transaction: (context, callback) =>
        context.statement === "single_read"
          ? directory.transaction(context, callback)
          : wire.transaction(context, callback),
    },
  };
}

for (const [name, spec] of Object.entries(commands)) {
  test(`message.${name} recovers pre-COMMIT 08006 loss, timeout, and 55P03 on a fresh session (HUB-EZ)`, async () => {
    for (const [stage, failure] of [
      ["sql", originLost()],
      ["write", new Error("Query read timeout")],
      ["write", lockTimeout()],
    ]) {
      const { database, pools } = messageFixture(spec, stage, [failure]);
      spec.assertValue(await spec.run(database));
      assert.deepEqual(
        pools.map((pool) => ({ ended: pool.ended, committed: pool.queries.at(-1) === "COMMIT", releases: pool.releases })),
        [
          { ended: true, committed: false, releases: [failure.code === "55P03" ? false : true] },
          { ended: true, committed: true, releases: [false] },
        ],
        `${name}:${stage}`,
      );
    }
  });

  test(`message.${name} stops after two pre-COMMIT losses and never replays COMMIT uncertainty`, async () => {
    const second = originLost();
    const twice = messageFixture(spec, "sql", [originLost(), second]);
    await assert.rejects(spec.run(twice.database), (error) => error === second);
    assert.deepEqual(twice.pools.map((pool) => pool.ended), [true, true]);
    assert.equal(databaseFailureEvidence(second).length, 2);

    const commitLost = messageFixture(spec, "commit", [originLost()]);
    await assert.rejects(spec.run(commitLost.database), DatabaseCommitUnknownError);
    assert.deepEqual(commitLost.pools.map((pool) => pool.releases), [[true]]);

    const answered = Object.assign(new Error("deadlock detected"), { code: "40P01" });
    const rejected = messageFixture(spec, "sql", [answered]);
    await assert.rejects(spec.run(rejected.database), (error) => error === answered);
    assert.deepEqual(rejected.pools.map((pool) => pool.queries.at(-1)), ["ROLLBACK"]);
  });
}

test("message.acknowledge acquires a fresh session even when given a request session (HUB-EZ)", async () => {
  const spec = commands.acknowledge;
  const { database, pools } = messageFixture(spec, "sql", [originLost()]);
  const scoped = {
    cacheMode: "disabled",
    health: (context) => database.health(context),
    openSession: () => database.openSession(),
    close: async () => {},
    transaction: (context, callback) => {
      if (context.statement === "single_read") return database.transaction(context, callback);
      throw new Error("request session transaction must not be reused for retried acknowledge");
    },
  };
  spec.assertValue(await spec.run(scoped));
  assert.equal(pools.length, 2);
  assert.ok(pools.every((pool) => pool.ended));
});

const candidateInput = {
  requestId: "candidate-1",
  spaceId: "space-1",
  channelId: "channel-1",
  messageId: "message-1",
  principal: { kind: "user", id: "author-1" },
  family: "github-fact-update",
};

function candidateWire(failures) {
  return wireRecoveryDatabase("sql", failures, {
    shardId: "shard-0",
    phaseForQuery: (text) =>
      /FROM data\.channels c|FROM data\.messages m/u.test(text) ? "sql" : "other",
    rowsForQuery: (text) => {
      if (/__xmatrix_fence_shard_id/u.test(text)) {
        const fence = {
          __xmatrix_fence_shard_id: "shard-0",
          __xmatrix_fence_placement_epoch: 1,
          __xmatrix_fence_state: "active",
          __xmatrix_fence_target_shard_id: null,
          __xmatrix_read_row: true,
        };
        if (/FROM data\.messages m/u.test(text)) {
          return [{ ...fence, ...storedMessageRow(NOW), space_id: "space-1", channel_mode: "open" }];
        }
        if (/FROM data\.channels c/u.test(text)) return [{ ...fence, ...CHANNEL_ROW }];
        return [];
      }
      if (/FROM control\.space_placement/u.test(text)) return [activePlacementRow()];
      return [];
    },
  });
}

// XMATRIX-HUB-HX: mutationCandidate only reads. It must run each statement as
// lock-free single_read on one request-local session, never BEGIN/COMMIT, so
// a lost origin reply retries once instead of surfacing DatabaseCommitUnknownError.
test("message.mutationCandidate reads through single_read statements on a request-local session (HUB-HX)", async () => {
  const calls = [];
  let opened = 0, closed = 0;
  const session = {
    cacheMode: "disabled",
    openSession() { opened += 1; return session; },
    async close() { closed += 1; },
    async transaction(context, callback) {
      calls.push({ context });
      return callback({ async query(query) {
        calls.push({ query });
        if (query.name === "space_placement_resolve_v1") return [activePlacementRow()];
        if (query.name?.startsWith("channel_capability_message_")) return [{
          channel_id: "channel-1", space_id: "space-1", mode: "open",
          metadata_json: {}, version: 1, archived_at: null,
        }];
        if (query.name === "message_mutation_candidate_read_v1") {
          return [{ ...storedMessageRow(NOW), space_id: "space-1", channel_mode: "open" }];
        }
        return [];
      } });
    },
  };
  const candidate = await new PostgresMessageRepository(session).mutationCandidate(candidateInput);
  assert.equal(candidate.messageId, "message-1");
  assert.equal(candidate.entityVersion, 1);
  assert.equal(opened, 1);
  assert.equal(closed, 1);
  const contexts = calls.filter((entry) => entry.context).map((entry) => entry.context);
  assert.ok(contexts.length >= 3, "placement, Channel capability and message read each run");
  assert.ok(contexts.every((context) => context.statement === "single_read"),
    "no explicit transaction is opened or committed");
  assert.ok(calls.some((entry) => entry.query?.name === "message_mutation_candidate_read_v1"));
});

test("message.mutationCandidate retries one lost read on a fresh checkout without any COMMIT (HUB-HX)", async () => {
  const { database, pools } = candidateWire([undefined, originLost()]);
  const candidate = await new PostgresMessageRepository(database).mutationCandidate(candidateInput);
  assert.equal(candidate.messageId, "message-1");
  assert.equal(pools.length, 2, "one placement read and one request-local read session");
  const queries = pools.flatMap((pool) => pool.queries);
  assert.ok(queries.every((text) => !/^(BEGIN|COMMIT)/u.test(text)), "lock-free read never opens or commits a transaction");
  assert.equal(pools[1].releases[0], true, "the lost checkout is destroyed");
  assert.ok(pools.every((pool) => pool.ended));

  const second = originLost();
  const twice = candidateWire([undefined, originLost(), second]);
  await assert.rejects(
    () => new PostgresMessageRepository(twice.database).mutationCandidate(candidateInput),
    (error) => error === second && !(error instanceof DatabaseCommitUnknownError),
  );
  assert.ok(twice.pools.flatMap((pool) => pool.queries).every((text) => !/^(BEGIN|COMMIT)/u.test(text)));
});

test("live recipients recheck placement and permissions once on a lost read, without a COMMIT", async () => {
  const input = { requestId: "recipients", spaceId: "space-1", channelId: "channel-1" };
  const recipients = /SELECT recipient\.user_id/u;
  const read = (failures) => wireRecoveryDatabase("recipients", [undefined, ...failures], {
    shardId: "shard-0",
    phaseForQuery: text => recipients.test(text) ? "recipients" : "other",
    rowsForQuery: text => recipients.test(text) ? [{
      __xmatrix_fence_shard_id: "shard-0", __xmatrix_fence_placement_epoch: 1,
      __xmatrix_fence_state: "active", __xmatrix_fence_target_shard_id: null, __xmatrix_read_row: true,
      user_id: "reader", recipient_count: "1",
    }] : [activePlacementRow()],
  });
  const { database, pools } = read([originLost()]);
  assert.deepEqual(await new PostgresMessageRepository(database).liveRecipientUserIds(input), ["reader"]);
  const statements = pools.flatMap(pool => pool.queries);
  assert.ok(statements.every(text => !/^(BEGIN|COMMIT)/u.test(text)));
  const attempts = statements.filter(text => recipients.test(text));
  assert.equal(attempts.length, 2);
  assert.ok(attempts.every(text => text.includes("__xmatrix_fence_shard_id") && text.includes("data.space_members")));
  assert.deepEqual(pools.at(-1).releases, [true, false]);
  assert.ok(pools.every(pool => pool.ended));

  const second = originLost();
  const twice = read([originLost(), second]);
  await assert.rejects(new PostgresMessageRepository(twice.database).liveRecipientUserIds(input), error => error === second);
  assert.equal(twice.pools.flatMap(pool => pool.queries).filter(text => recipients.test(text)).length, 2);
});

function ackCommitLossWire({ confirm = true, replay = false, confirmError = undefined } = {}) {
  const failures = [undefined, originLost()];
  if (confirmError) failures.push(confirmError, confirmError);
  return wireRecoveryDatabase("commit", failures, {
    shardId: "shard-0",
    phaseForQuery: (text) => (confirmError && /SELECT TRUE AS confirmed FROM data\.idempotency_keys/u.test(text) ? "commit" : "other"),
    rowsForQuery: (text) => {
      if (text.startsWith("BEGIN;SELECT settings.backend_pid")) {
        return [{ backend_pid: 42, shard_id: "shard-0", placement_epoch: 1,
          state: "active", target_shard_id: null }];
      }
      if (text.includes("__xmatrix_fence_shard_id")) {
        return [{
          __xmatrix_fence_shard_id: "shard-0",
          __xmatrix_fence_placement_epoch: 1,
          __xmatrix_fence_state: "active",
          __xmatrix_fence_target_shard_id: null,
          ...(confirm ? { __xmatrix_read_row: true, confirmed: true } : { __xmatrix_read_row: null }),
        }];
      }
      if (/FROM control\.space_placement/u.test(text)) return [activePlacementRow()];
      if (/FROM data\.channels/u.test(text)) return [CHANNEL_ROW];
      if (replay && /FROM data\.idempotency_keys/u.test(text)) {
        return [{
          command_kind: "message-acknowledge",
          request_digest: DIGEST,
          result_json: {
            subjectId: "agent:instance-1",
            channelId: "channel-1",
            ackedSequence: 4,
            advanced: true,
            committedSequence: 9,
            version: 1,
            updatedAt: NOW,
            freshInkUpdated: false,
            freshInkReadState: { seenAt: null, seenBlocks: {} },
          },
        }];
      }
      if (/MAX\(timeline_sequence\)/u.test(text)) return [{ sequence: 9 }];
      if (/INSERT INTO data\.idempotency_keys/u.test(text)) return [{ written_version: "777" }];
      return [];
    },
  });
}

// XMATRIX-HUB-HK: a lost COMMIT reply on message.acknowledge reconciles strictly
// by the exact idempotency_keys row version (xmin) written by this transaction,
// without replaying delivery cursor or idempotency writes.
test("message.acknowledge confirms a lost COMMIT reply by exact idempotency xmin without replaying (HUB-HK)", async () => {
  const { database, pools } = ackCommitLossWire({ confirm: true });
  const result = await commands.acknowledge.run(database);
  commands.acknowledge.assertValue(result);
  assert.equal(pools.length, 3, "placement read, write transaction, placed single-read confirmation");
  const cursorWrites = pools.flatMap((pool) => pool.queries.filter((text) => /INSERT INTO data\.delivery_cursors/u.test(text)));
  const idempotencyWrites = pools.flatMap((pool) => pool.queries.filter((text) => /INSERT INTO data\.idempotency_keys/u.test(text)));
  assert.equal(cursorWrites.length, 1, "COMMIT uncertainty never replays delivery cursor writes");
  assert.equal(idempotencyWrites.length, 1, "COMMIT uncertainty never replays idempotency writes");
  assert.ok(pools[1].queries.includes("COMMIT"));
  assert.equal(pools[2].queries.length, 1);
  assert.match(pools[2].queries[0], /SELECT TRUE AS confirmed FROM data\.idempotency_keys[\s\S]*xmin::text = \$4/u);
  assert.deepEqual(pools.map((pool) => pool.ended), [true, true, true]);

  const missing = ackCommitLossWire({ confirm: false });
  await assert.rejects(() => commands.acknowledge.run(missing.database), DatabaseCommitUnknownError);
  assert.equal(missing.pools.length, 3);
  assert.equal(
    missing.pools.flatMap((pool) => pool.queries.filter((text) => /INSERT INTO data\.delivery_cursors/u.test(text))).length,
    1,
    "missing confirmation keeps DatabaseCommitUnknownError without replaying",
  );

  const replayed = ackCommitLossWire({ confirm: true, replay: true });
  const replayResult = await commands.acknowledge.run(replayed.database);
  commands.acknowledge.assertValue(replayResult);
  assert.equal(replayed.pools.length, 3);
  assert.equal(
    replayed.pools.flatMap((pool) => pool.queries.filter((text) => /INSERT INTO data\.delivery_cursors/u.test(text))).length,
    0,
  );
  assert.match(replayed.pools[2].queries[0], /SELECT TRUE AS confirmed FROM data\.idempotency_keys/u);
});
