import assert from "node:assert/strict";

import { PostgresChannelSharingRepository } from "../dist/channel-sharing-control.js";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

integration("Flow sharing uses current Channel access and reserves suggest-only changes for contributors", async (t) => {
  const pg = await isolatedPostgres("channel_sharing", { shard: true });
  t.after(() => pg.close());
  const sql = (statement) => pg.client.query(statement);
  await sql(`INSERT INTO control.space_placement
    (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at)
    VALUES ('sharing-test','shard-0',1,'active','standard',now(),now())`);
  await sql(`INSERT INTO data.spaces
    (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
    VALUES ('sharing-test','owner','Sharing test','sharing-test',1,'{}',now(),now())`);
  await sql(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at)
    SELECT 'sharing-test', actor, role, 1, now(), now()
    FROM (VALUES ('owner','owner'), ('member','member'), ('participant','participant'),
                 ('viewer','viewer')) AS roles(actor, role)`);
  await sql(`INSERT INTO data.channels
    (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
    VALUES ('private','sharing-test','Private','private','closed','private',1,'{}',now(),now()),
           ('intake','sharing-test','Intake','intake','open','intake',1,'{"intakeOf":"participant"}',now(),now())`);
  await sql(`INSERT INTO data.channel_access
    (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at)
    VALUES ('sharing-test','private','user','viewer',1,now(),now())`);

  const repo = new PostgresChannelSharingRepository(pg.session);
  const input = (actorUserId, channelId = "private") => ({
    requestId: crypto.randomUUID(), spaceId: "sharing-test", channelId, actorUserId,
  });
  const missing = { code: "channel_not_found", status: 404 };
  const set = (actor, channel, agentSuggestOnly) =>
    repo.setAgentSuggestOnly({ ...input(actor, channel), agentSuggestOnly });

  await t.test("private sharing metadata requires a current grant or administrator role", async () => {
    await assert.rejects(repo.sharing(input("member")), missing);
    assert.equal((await repo.sharing(input("viewer"))).mode, "closed");
    assert.equal((await repo.sharing(input("owner"))).mode, "closed");
  });

  await t.test("only a contributor with Channel access can change suggest-only", async () => {
    await assert.rejects(set("member", "private", true), missing);
    await assert.rejects(set("viewer", "private", true), missing);
    assert.equal((await repo.sharing(input("participant", "intake"))).mode, "open");
    await assert.rejects(set("participant", "intake", true), missing);
    assert.equal((await repo.sharing(input("owner"))).agentSuggestOnly, false);
    assert.equal((await set("owner", "private", true)).agentSuggestOnly, true);
    await sql(`INSERT INTO data.channel_access
      (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at)
      VALUES ('sharing-test','private','user','member',1,now(),now())`);
    assert.equal((await set("member", "private", false)).agentSuggestOnly, false);
  });
});
