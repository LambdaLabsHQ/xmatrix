import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseCommitUnknownError, PostgresAppRepository } from "../dist/index.js";
import { integration } from "./postgres-database.fixture.mjs";
import { spaceSecretFixture } from "./space-secret-postgres.fixture.mjs";
import { recoveringDatabase } from "./response-fault-postgres.fixture.mjs";

integration("workflow cleanup recovers a lost replay read or COMMIT without duplicating deletion (HUB-HP)", async () => {
  const { client, ids, close } = await spaceSecretFixture();
  try {
    for (const stage of ["read", "commit", "mismatch"]) {
      const commit = stage !== "read";
      const relationId = randomUUID();
      await client.query(`INSERT INTO data.app_source_relations
        (relation_id,connection_id,space_id,channel_id,source_kind,source_ref,features_json,version,created_by,created_at,updated_at)
        VALUES ($1,$1,$2,$3,'workflow_run','acme/example:123','{}',1,$4,now(),now())`,
      [relationId, ids.space, ids.channel, ids.owner]);
      const fault = { matches: commit ? /^COMMIT$/u : /FROM control.scoped_control_command_replays/u,
        remaining: 1, error: Object.assign(new Error("lost"), { code: "08006" }), checkouts: [] };
      const { database, clients } = recoveringDatabase(() => fault);
      const apps = new PostgresAppRepository(database);
      const input = { commandId: randomUUID(), relationId, principal: { kind: "user", id: ids.owner } };
      if (stage === "mismatch") {
        // Even a stored result with the right actor and id cannot answer for a different request.
        fault.beforeThrow = () => client.query(`UPDATE control.scoped_control_command_replays
          SET request_digest=repeat('a',64) WHERE scope_kind='user' AND scope_id=$1 AND command_id=$2`,
        [ids.owner, input.commandId]);
        await assert.rejects(apps.command(input, "remove-relation"), DatabaseCommitUnknownError);
      } else {
        assert.deepEqual(await apps.command(input, "remove-relation"), { ok: true, reused: commit });
      }
      assert.equal(fault.remaining, 0);
      assert.equal(clients.length, 2);
      assert.ok(clients.every(c => c.ended));
      assert.equal(clients.flatMap(c => c.queries).filter(sql => /DELETE FROM data.app_source_relations/u.test(sql)).length, 1);
      if (commit) assert.equal(clients[1].queries.length, 1, "only read the existing receipt");
      if (stage !== "mismatch") assert.deepEqual(await apps.command(input, "remove-relation"), { ok: true, reused: true });
      await assert.rejects(apps.command({ ...input, relationId: randomUUID() }, "remove-relation"),
        { code: "idempotency_mismatch" });
    }
  } finally {
    await client.query("DELETE FROM control.scoped_control_command_replays WHERE scope_kind='user' AND scope_id=$1", [ids.owner]);
    await client.query("DELETE FROM data.app_source_relations WHERE space_id=$1", [ids.space]);
    await close();
  }
});

integration("listConnections runs lock-free single_read queries and recovers from a mid-read disconnect (HUB-HQ)", async () => {
  const { client, ids, close } = await spaceSecretFixture();
  try {
    let fault = {
      matches: /FROM data\.app_connector_connections/u,
      remaining: 1,
      error: Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" }),
      checkouts: [],
    };
    const { database, clients } = recoveringDatabase(() => fault);
    const apps = new PostgresAppRepository(database);
    const result = await apps.listConnections({
      requestId: randomUUID(),
      spaceId: ids.space,
      actorUserId: ids.owner,
      channelId: ids.channel,
      use: true,
      limit: 50,
    });
    assert.deepEqual(result.connections, []);
    assert.equal(fault.remaining, 0);
    assert.equal(clients.length, 2);
    assert.ok(clients.every((c) => c.ended));
    const queries = clients.flatMap((c) => c.queries);
    assert.equal(queries.some((sql) => /^BEGIN\b|^COMMIT$/u.test(sql)), false, "no explicit BEGIN/COMMIT");
    assert.equal(queries.some((sql) => /\bFOR\s+(?:UPDATE|SHARE)\b/u.test(sql)), false, "no row locks");
  } finally {
    await client.query("DELETE FROM data.app_source_relations WHERE space_id=$1", [ids.space]);
    await close();
  }
});
