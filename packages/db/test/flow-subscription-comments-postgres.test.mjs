import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createAuthorityDatabase, PostgresAppRepository, PostgresSpaceControlRepository } from "../dist/index.js";
import { listTargetInlineCommentCandidates } from "../dist/message-comment-reanchor.js";
import { integration, isolatedPostgres, seedMessageSpace } from "./postgres-database.fixture.mjs";

// The cutover dropped channels.archived_at. A hand-built table can accidentally
// keep it or invent messages.metadata_json, masking errors on the deployed schema.
integration("Space Flow subscriptions and comment lookup on the migrated schema", async t => {
  const f = await isolatedPostgres("flow_queries", { shard: true });
  try {
    const database = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });
    const repository = new PostgresSpaceControlRepository(database, "shard-0");
    const apps = new PostgresAppRepository(database);
    const members = [{ id: "owner", role: "owner" }];
    const at = "2026-09-01T00:00:00.000Z";
    await seedMessageSpace(f.client, { space: "space", channel: "source", at, members, tables: [] });
    await seedMessageSpace(f.client, { space: "other", channel: "foreign", at, members, tables: [] });
    const subscription = { enabled: true, scope: "open", subscribedAt: at, subscribedByUserId: "owner" };
    await f.run(`INSERT INTO data.channels
      (space_id,channel_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ('space','feed','Feed','feed','open','feed',1,$1,$2,$2),
             ('space','private','Private','private','closed','private',1,'{}',$2,$2),
             ('other','other-feed','Feed','other-feed','open','other-feed',1,$1,$2,$2)`,
    [{ spaceFlowSubscription: subscription }, at]);
    const migration = await readFile(new URL("../migrations/0324_expand_space_flow_connector_relations.sql", import.meta.url), "utf8");
    await f.client.query(migration);
    await f.client.query(migration);
    const query = { requestId: "test", spaceId: "space", limit: 20 };

    await t.test("the initial feed lists only open, non-subscribing Flows in its Space", async () => {
      const rows = await repository.listRecentOpenSpaceFlows({ ...query, excludeChannelId: "feed" });
      assert.deepEqual(rows.map(row => row.channelId), ["source"]);
      assert.deepEqual(await repository.listRecentOpenSpaceFlows({ ...query, excludeChannelId: "source" }), []);
    });

    const routes = originChannelId => apps.connectorEventRoutes({ requestId: "routes", connectionId: "space:space",
      sourceRef: "space:flows", originChannelId, limit: 5 });
    const subscriptions = async () => (await apps.listConnections({
      ...query, channelId: "feed", actorUserId: "owner",
    })).connections.flatMap(connection => connection.channelState.subscriptions);
    await t.test("migration, details, and delivery use the same relation and enforce access", async () => {
      const current = await subscriptions();
      assert.equal(current.length, 1);
      assert.ok(typeof current[0].id === "string" && current[0].id.length > 0);
      assert.deepEqual(
        current.map(({ kind, source, features, updatedAt }) => ({ kind, source, features, updatedAt })),
        [{ kind: "repository", source: "space:flows", features: ["updates"], updatedAt: at }],
      );
      assert.deepEqual((await routes("source")).map(row => [row.channelId, row.authorityRootUserId]), [["feed", "owner"]]);
      for (const origin of ["private", "feed", "foreign"]) assert.deepEqual(await routes(origin), []);
      await f.run("UPDATE data.space_members SET role='viewer' WHERE space_id='space' AND user_id='owner'");
      assert.deepEqual(await routes("source"), []);
      await f.run("UPDATE data.space_members SET role='owner' WHERE space_id='space' AND user_id='owner'");
    });

    await t.test("removing a migrated source stays effective despite stale metadata", async () => {
      const principal = { kind: "user", id: "owner" };
      const { relations } = await apps.listRelations({ requestId: "relations", channelId: "feed", principal, limit: 10 });
      await apps.command({ commandId: "unsubscribe", principal, relationId: relations[0].id }, "remove-relation");
      assert.deepEqual(await subscriptions(), []);
      assert.deepEqual(await routes("source"), []);
      assert.deepEqual((await repository.listRecentOpenSpaceFlows({ ...query, excludeChannelId: "source" }))
        .map(row => row.channelId), ["feed"]);
    });

    await t.test("editing a message finds the reply and preserves its annotations", async () => {
      const annotations = [{ id: "marker" }];
      await f.run(`INSERT INTO data.messages
        (space_id,channel_id,message_id,parent_message_id,timeline_sequence,entity_version,author_kind,author_id,
         message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,
         payload_bundle_base64,annotations_json)
        VALUES ('space','source','target',NULL,1,1,'user','owner','message','h','inline','ref',$1,$1,$1,'target','e30=','[]'),
               ('space','source','reply','target',2,1,'user','owner','message','h','inline','ref',$1,$1,$1,'reply','e30=',$2)`,
      [at, JSON.stringify(annotations)]);
      const candidates = await listTargetInlineCommentCandidates(database, {
        requestId: "anchors", spaceId: "space", channelId: "source", targetMessageId: "target",
      });
      assert.deepEqual(candidates.map(row => row.messageId), ["reply"]);
      assert.deepEqual(candidates[0].annotations, annotations);
    });
  } finally {
    await f.close();
  }
});
