import assert from "node:assert/strict";
import { createAuthorityDatabase, PostgresAgentInboxRepository } from "../dist/index.js";
import { integration, isolatedPostgres, seedOwnedTestSpace } from "./postgres-database.fixture.mjs";

// A socket adapter alone cannot catch a second writer or a replay query
// that accepts old mirrors, wrong Instances or another Run's retry.
integration("direct instructions are authorized, idempotent and independently consumed by their recipients", async () => {
  const fixture = await isolatedPostgres("agent_inbox_direct", { shard: true });
  const { client } = fixture;
  const db = createAuthorityDatabase({ connectionString: fixture.url.toString(), shardId: "shard-0" });
  const repo = new PostgresAgentInboxRepository(db);
  const scope = { spaceId: "s", channelId: "c", requestId: "request" };
  const target = "c:1", peer = "c:2";
  const pending = instanceId => repo.listPendingForInstance({ ...scope, instanceId });
  const ack = (instanceId, inboxId) => repo.acknowledge({ ...scope, instanceId, inboxId });
  try {
    await seedOwnedTestSpace(client, "s", "owner");
    await client.query(`INSERT INTO data.channels (space_id,channel_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at)
      VALUES ('s','c','Flow','flow','closed','rank',1,now(),now())`);
    await client.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,created_at,updated_at)
      SELECT 'c:'||n||'#1','owner','c','running',1,now(),now() FROM generate_series(1,2) n`);
    await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
      SELECT 'c:'||n,'c:'||n||'#1','c',n,'idle',1,now(),now() FROM generate_series(1,2) n`);
    const retry = { ...scope, actorUserId: "owner", inboxId: "instruction:capacity-retry:attempt",
      wakeKind: "capacity-retry", targetInstanceId: target, runId: "c:1#1", body: "continue", payload: { attempt: 1 } };
    await repo.enqueue({ ...retry, inboxId: "legacy-attempt" });
    assert.deepEqual(await pending(target), []);
    assert.equal(await ack(target, "legacy-attempt"), false);
    await assert.rejects(repo.issue({ ...retry, actorUserId: "outsider" }), e => e.status === 404);
    assert.deepEqual(await repo.issue({ ...retry, runId: "c:2#1" }), []);
    assert.deepEqual(await repo.issue({ ...retry, ownerUserId: "outsider" }), []);
    const delivered = await Promise.all([repo.issue(retry), repo.issue(retry)]);
    assert.equal(delivered.flat().length, 1);
    assert.equal((await pending(target))[0].body, "continue");
    assert.deepEqual(await pending(peer), []);
    assert.equal(await ack(peer, retry.inboxId), false);
    assert.equal(await ack(target, retry.inboxId), true);
    assert.deepEqual(await repo.issue(retry), []);
    assert.deepEqual(await pending(target), []);
    const page = { version: 1, pageId: "p", spaceId: "s", active: true };
    await repo.issue({ ...scope, actorUserId: "owner", wakeKind: "page-co-write", inboxId: "instruction:page-co-write:open",
      body: "join", payload: { xmatrixPageCoWrite: page } });
    const [a] = await pending(target), [b] = await pending(peer);
    assert.notEqual(a.inboxId, b.inboxId);
    assert.equal(await ack(target, a.inboxId), true);
    assert.deepEqual(await pending(peer), [b]);
    const next = { ...scope, actorUserId: "owner", wakeKind: "settings-ready", targetInstanceId: peer,
      inboxId: "instruction:settings-ready:test", body: "ready" };
    await repo.issue(next);
    const [first] = await repo.listPendingForInstance({ ...scope, instanceId: peer, limit: 1 });
    assert.equal(first.inboxId, b.inboxId);
    assert.equal(await ack(peer, first.inboxId), true);
    const [second] = await repo.listPendingForInstance({ ...scope, instanceId: peer, afterInboxId: first.inboxId });
    assert.equal(second.inboxId, next.inboxId);
    assert.deepEqual((await client.query("SELECT message_id FROM data.messages")).rows, []);
  } finally {
    await fixture.close();
  }
});
