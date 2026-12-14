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
  mutationCandidate: {
    matchSql: /channel_capability|data\.channels/u,
    matchWrite: /FROM data\.messages m/u,
    run: (database) => new PostgresMessageRepository(database).mutationCandidate({
      requestId: "candidate-1",
      spaceId: "space-1",
      channelId: "channel-1",
      messageId: "message-1",
      principal: { kind: "user", id: "author-1" },
      family: "github-fact-update",
    }),
    assertValue: (value) => {
      assert.equal(value.messageId, "message-1");
      assert.equal(value.entityVersion, 1);
    },
  },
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

test("message.acknowledge and message.mutationCandidate acquire fresh sessions even when given a request session (HUB-EZ)", async () => {
  for (const name of ["acknowledge", "mutationCandidate"]) {
    const spec = commands[name];
    const { database, pools } = messageFixture(spec, "sql", [originLost()]);
    const scoped = {
      cacheMode: "disabled",
      health: (context) => database.health(context),
      openSession: () => database.openSession(),
      close: async () => {},
      transaction: (context, callback) => {
        if (context.statement === "single_read") return database.transaction(context, callback);
        throw new Error(`request session transaction must not be reused for retried ${name}`);
      },
    };
    const value = await spec.run(scoped);
    spec.assertValue(value);
    assert.equal(pools.length, 2, name);
    assert.ok(pools.every((pool) => pool.ended), name);
  }
});
