import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { CHANNEL_QUIET_MESSAGE_KIND } from "@xmatrix/protocol";
import { createAuthorityDatabase, PostgresMessageRepository } from "../dist/index.js";
import { preparedTestMessage, seedTestMessageChannel, TEST_MESSAGE_HASH } from "./message-postgres-channel.fixture.mjs";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

// Sequential replay sees an existing receipt. Here both append snapshots must
// start before either writer can commit the receipt.
integration("overlapping retries return one append receipt and mark only the quiet replay as reused", async () => {
  const fixture = await isolatedPostgres("append_replay");
  const { client, url } = fixture;
  try {
    const { space, channel, user } = await seedTestMessageChannel(client, {
      prefix: "replay", id: "1", spaceName: "Concurrent append",
    });
    const repo = new PostgresMessageRepository(createAuthorityDatabase({
      connectionString: url.toString(), shardId: "shard-0", applicationName: "append-replay-test",
      lockTimeoutMs: 5_000, statementTimeoutMs: 10_000, transactionTimeoutMs: 15_000,
    }));
    const scope = { spaceId: space, channelId: channel, commandId: "first", requestId: "original" };
    const { sequence } = await repo.reserveAppendSequence({ ...scope, observedPostgresHead: 0 });
    const input = {
      ...scope, sequence, messageId: "first-message", requestDigest: TEST_MESSAGE_HASH,
      principal: { kind: "user", id: user }, senderKind: "user", senderId: user,
      messageKind: CHANNEL_QUIET_MESSAGE_KIND, sentAt: new Date().toISOString(), prepared: preparedTestMessage(),
    };
    await client.query("BEGIN");
    await client.query("SELECT 1 FROM data.channels WHERE channel_id=$1 FOR UPDATE", [channel]);
    const attempts = [repo.append(input), repo.append({ ...input, requestId: "retry" })];
    const settled = Promise.allSettled(attempts);
    try {
      const deadline = Date.now() + 3_000;
      for (;;) {
        await client.query("SELECT pg_stat_clear_snapshot()");
        const { rows } = await client.query(`SELECT count(*)::int AS waiting FROM pg_stat_activity
          WHERE datname=current_database() AND cardinality(pg_blocking_pids(pid))>0`);
        if (rows[0].waiting === 2) break;
        assert.ok(Date.now() < deadline, "both appends must be blocked before releasing the Channel");
        await delay(10);
      }
    } finally {
      await client.query("ROLLBACK");
      await settled;
    }
    const results = await Promise.all(attempts);
    const receipt = await repo.append(input);
    assert.equal(receipt.reused, true);
    assert.equal(receipt.messageId, input.messageId);
    assert.equal(receipt.sequence, sequence);
    assert.deepEqual(results.filter(result => result.reused), [receipt]);
    for (const result of results) {
      assert.equal(result.messageId, input.messageId);
      assert.equal(result.sequence, sequence);
    }
    assert.equal((await client.query("SELECT count(*)::int AS n FROM data.messages")).rows[0].n, 1);
    await assert.rejects(repo.append({ ...input, commandId: "different" }), { code: "message_exists" });
    await assert.rejects(repo.append({ ...input, requestDigest: "b".repeat(64) }), { code: "idempotency_conflict" });
  } finally {
    await fixture.close();
  }
});
