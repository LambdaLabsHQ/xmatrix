import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createAuthorityDatabase, PostgresAppRepository } from "../dist/index.js";
import { PostgresSpaceControlRepository } from "../dist/space-control.js";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

integration("same-Space channel_configure serializes space_control_heads via row lock without 40001 and Space Flow reads skip deleted Channels (XMATRIX-HUB-7N)", async (t) => {
  const pg = await isolatedPostgres("channel_configure_7n", { shard: true });
  t.after(() => pg.close());
  const sql = (text, values) => pg.client.query(text, values);
  const spaceId = `space-${randomUUID()}`;
  const channelId = `ch-${randomUUID()}`;
  const now = "2026-12-15T19:42:00.000Z";

  await sql(
    `INSERT INTO control.space_placement
      (space_id, shard_id, placement_epoch, state, plan_class, created_at, updated_at)
     VALUES ($1, 'shard-0', 1, 'active', 'standard', $2, $2)`,
    [spaceId, now],
  );
  await sql(
    `INSERT INTO data.spaces
      (space_id, owner_user_id, name, search_rank_sequence, version, metadata_json, created_at, updated_at)
     VALUES ($1, 'owner', 'Space 7N', $1, 1, '{}'::jsonb, $2, $2)`,
    [spaceId, now],
  );
  await sql(
    `INSERT INTO data.space_control_heads (space_id, commit_sequence, updated_at) VALUES ($1, 1, $2)`,
    [spaceId, now],
  );
  await sql(
    `INSERT INTO data.space_members (space_id, user_id, role, version, created_at, updated_at)
     VALUES ($1, 'owner', 'owner', 1, $2, $2)`,
    [spaceId, now],
  );
  await sql(
    `INSERT INTO data.channels
      (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
     VALUES ($1, $2, 'General', 'general', 'open', $1, 1, '{}'::jsonb, $3, $3)`,
    [channelId, spaceId, now],
  );
  await sql(
    `INSERT INTO control.channel_space_directory (channel_id, space_id, updated_at) VALUES ($1, $2, $3)`,
    [channelId, spaceId, now],
  );

  // Hold an uncommitted head update in another connection while channel_configure
  // starts; once committed, channel_configure must advance space_control_heads
  // monotonically on READ COMMITTED without throwing 40001.
  const headHolder = pg.client;
  await headHolder.query("BEGIN");
  await headHolder.query(
    "UPDATE data.space_control_heads SET commit_sequence = commit_sequence + 1, updated_at = $2 WHERE space_id = $1",
    [spaceId, now],
  );

  const db = createAuthorityDatabase({
    connectionString: pg.url.toString(),
    shardId: "shard-0",
    applicationName: "xmatrix-hub-7n-test",
    lockTimeoutMs: 4000,
  });
  const repo = new PostgresSpaceControlRepository(db, "shard-0");
  const configurePromise = repo.mutateChannel({
    kind: "channel_configure",
    requestId: randomUUID(),
    commandId: `cmd-${randomUUID()}`,
    channelId,
    actorUserId: "owner",
    expectedVersion: 1,
    at: "2026-12-15T19:42:24.000Z",
    summary: "Updated under head contention",
  }, undefined, spaceId);

  await new Promise((resolve) => setTimeout(resolve, 150));
  await headHolder.query("COMMIT");

  const result = await configurePromise;
  assert.equal(result.entityVersion, 2);
  const headSeq = Number((await headHolder.query(
    "SELECT commit_sequence FROM data.space_control_heads WHERE space_id = $1",
    [spaceId],
  )).rows[0].commit_sequence);
  assert.equal(headSeq, 3, "concurrent head advance and channel_configure both commit monotonically");

  // Two concurrent identical commandId configures serialize on data.channels FOR UPDATE
  // and return the exact same idempotent replay without 409 or 23505.
  const sharedCommandId = `dup-${randomUUID()}`;
  const input = {
    kind: "channel_configure",
    requestId: randomUUID(),
    commandId: sharedCommandId,
    channelId,
    actorUserId: "owner",
    at: "2026-12-15T19:42:25.000Z",
    summary: "Idempotent concurrent update",
  };
  const [first, second] = await Promise.all([
    repo.mutateChannel(input, undefined, spaceId),
    repo.mutateChannel({ ...input }, undefined, spaceId),
  ]);
  assert.equal(first.entityVersion, 3);
  assert.equal(second.entityVersion, 3);

  // Space events share the connector relation and its Channel lifecycle checks.
  const apps = new PostgresAppRepository(db);
  await sql(`INSERT INTO data.channels
    (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, created_at, updated_at)
    VALUES ('ch-sub', $1, 'Feed', 'feed', 'open', 'pg:feed', 1, $2, $2),
           ('ch-other', $1, 'Other', 'other', 'open', 'pg:other', 1, $2, $2)`, [spaceId, now]);
  const connectionId = await apps.ensureSpaceConnection({
    requestId: randomUUID(), channelId, spaceId, actorUserId: "owner",
  });
  const sourceRef = "space:flows";
  for (const id of ["ch-sub", "ch-other"]) {
    await apps.command({ commandId: randomUUID(), principal: { kind: "user", id: "owner" },
      connectionId, channelId: id, sourceKind: "repository", sourceRef, features: ["updates"] }, "put-relation");
  }
  const routes = originChannelId => apps.connectorEventRoutes({
    requestId: randomUUID(), connectionId, sourceRef, originChannelId, limit: 1,
  });
  assert.deepEqual(await routes("ch-sub"), [], "even a subscriber outside the first route page cannot cause a cycle");
  await sql("UPDATE data.channels SET mode='deleted' WHERE channel_id='ch-other'");
  assert.deepEqual((await routes(channelId)).map(r => r.channelId), ["ch-sub"]);
  const recentOpen = await repo.listRecentOpenSpaceFlows({
    requestId: randomUUID(),
    spaceId,
    excludeChannelId: "ch-sub",
    limit: 10,
  });
  assert.deepEqual(recentOpen.map((f) => f.channelId), [channelId]);
});
