import assert from "node:assert/strict";
import { createAuthorityDatabase, PostgresSpaceControlRepository } from "../dist/index.js";
import { listTargetInlineCommentCandidates } from "../dist/message-comment-reanchor.js";
import { integration, isolatedPostgres, seedMessageSpace } from "./postgres-database.fixture.mjs";

// The cutover dropped channels.archived_at. A hand-built table can accidentally
// keep it or invent messages.metadata_json, masking errors on the deployed schema.
integration("Space Flow subscriptions and comment lookup on the migrated schema", async t => {
  const f = await isolatedPostgres("flow_queries", { shard: true });
  try {
    const database = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });
    const repository = new PostgresSpaceControlRepository(database, "shard-0");
    const at = "2026-09-01T00:00:00.000Z";
    await seedMessageSpace(f.client, { space: "space", channel: "source", at, tables: [] });
    await seedMessageSpace(f.client, { space: "other", channel: "foreign", at, tables: [] });
    const subscription = { enabled: true, scope: "open", subscribedAt: at, subscribedByUserId: "owner" };
    await f.run(`INSERT INTO data.channels
      (space_id,channel_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ('space','feed','Feed','feed','open','feed',1,$1,$2,$2),
             ('space','private','Private','private','closed','private',1,'{}',$2,$2),
             ('other','other-feed','Feed','other-feed','open','other-feed',1,$1,$2,$2)`,
    [{ spaceFlowSubscription: subscription }, at]);
    const query = { requestId: "test", spaceId: "space", limit: 20 };

    await t.test("the initial feed lists only open, non-subscribing Flows in its Space", async () => {
      const rows = await repository.listRecentOpenSpaceFlows({ ...query, excludeChannelId: "feed" });
      assert.deepEqual(rows.map(row => row.channelId), ["source"]);
      assert.deepEqual(await repository.listRecentOpenSpaceFlows({ ...query, excludeChannelId: "source" }), []);
    });

    await t.test("fanout reaches only subscribers in the source Space", async () => {
      const rows = await repository.listSpaceFlowSubscribers({ ...query, excludeChannelId: "source" });
      assert.deepEqual(rows.map(row => [row.channelId, row.subscribedByUserId]), [["feed", "owner"]]);
      assert.deepEqual(await repository.listSpaceFlowSubscribers({ ...query, excludeChannelId: "feed" }), []);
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
