import assert from "node:assert/strict";

import { PostgresChannelCatalogRepository } from "../dist/channel-catalog.js";
import { PostgresChannelSharingRepository } from "../dist/channel-sharing-control.js";
import { PostgresSpaceControlRepository } from "../dist/space-control.js";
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

  await t.test("bare-ID public_slug locking preserves CJK, cleared, and legacy NULL Flow URLs across renames and guest invites", async () => {
    const spaces = new PostgresSpaceControlRepository(pg.session, "shard-0");
    await sql(`INSERT INTO data.space_control_heads (space_id, commit_sequence, updated_at)
      VALUES ('sharing-test', 1, now())
      ON CONFLICT (space_id) DO NOTHING`);
    await sql(`INSERT INTO data.channels
      (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ('zh-flow','sharing-test','发布计划','zh-flow','open','zh-flow',1,'{}',now(),now()),
             ('legacy-zh-flow','sharing-test','旧计划','legacy-zh-flow','open','legacy-zh-flow',1,'{}',now(),now()),
             ('guest-flow','sharing-test','Guest Flow','guest-flow','open','guest-flow',1,'{}',now(),now())`);
    await sql(`INSERT INTO control.channel_space_directory (channel_id,space_id,updated_at)
      VALUES ('zh-flow','sharing-test',now()),
             ('legacy-zh-flow','sharing-test',now()),
             ('guest-flow','sharing-test',now())
      ON CONFLICT (channel_id) DO NOTHING`);

    // CJK first publish locks `public_slug = ""`; renaming to English keeps bare `<publicId>`.
    const pubZh = await repo.setPublication({ ...input("owner", "zh-flow"), published: true });
    assert.equal(pubZh.publicSlug, "");
    await spaces.mutateChannel({
      kind: "channel_configure",
      requestId: crypto.randomUUID(),
      commandId: crypto.randomUUID(),
      channelId: "zh-flow",
      actorUserId: "owner",
      expectedVersion: 2,
      at: new Date().toISOString(),
      name: "Launch Guide",
    });
    const zhHead = await repo.readPublicHeadByPublicId({ requestId: crypto.randomUUID(), publicId: pubZh.publicId });
    assert.equal(zhHead?.canonicalSegment, pubZh.publicId);

    // Setting a custom slug then clearing it persists `""`.
    const slugged = await repo.setPublication({ ...input("owner", "zh-flow"), publicSlug: "launch-2026" });
    assert.equal(slugged.publicSlug, "launch-2026");
    const cleared = await repo.setPublication({ ...input("owner", "zh-flow"), publicSlug: null });
    assert.equal(cleared.publicSlug, "");
    const clearedHead = await repo.readPublicHeadByPublicId({ requestId: crypto.randomUUID(), publicId: pubZh.publicId });
    assert.equal(clearedHead?.canonicalSegment, pubZh.publicId);

    // Legacy published CJK row (`public_slug IS NULL`) renamed to English locks `""`.
    const pubLegacy = await repo.setPublication({ ...input("owner", "legacy-zh-flow"), published: true });
    await sql("UPDATE data.channels SET public_slug = NULL WHERE channel_id = 'legacy-zh-flow'");
    await spaces.mutateChannel({
      kind: "channel_configure",
      requestId: crypto.randomUUID(),
      commandId: crypto.randomUUID(),
      channelId: "legacy-zh-flow",
      actorUserId: "owner",
      expectedVersion: 2,
      at: new Date().toISOString(),
      name: "Renamed Flow",
    });
    const legacyHead = await repo.readPublicHeadByPublicId({ requestId: crypto.randomUUID(), publicId: pubLegacy.publicId });
    assert.equal(legacyHead?.canonicalSegment, pubLegacy.publicId);

    // `addGuests` mints `publicId` when absent.
    const invited = await repo.addGuests({
      ...input("owner", "guest-flow"), emails: ["reader@example.com"],
    });
    assert.ok(invited.sharing.publicId && /^[a-z0-9]{12}$/u.test(invited.sharing.publicId));

    // Web sidebar `PostgresChannelCatalogRepository.page` & `.resolve` mint `publicId` for legacy Flows before `listChannels`/`getChannel`.
    const catalog = new PostgresChannelCatalogRepository(pg.session);
    await sql(`INSERT INTO data.channels
      (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ('legacy-cat-page','sharing-test','Legacy Page Flow','legacy-cat-page','open','legacy-cat-page',1,'{}',now(),now()),
             ('legacy-cat-resolve','sharing-test','Legacy Resolve Flow','legacy-cat-resolve','open','legacy-cat-resolve',1,'{}',now(),now())`);
    const paged = await catalog.page({
      requestId: crypto.randomUUID(), spaceId: "sharing-test",
      principal: { kind: "user", id: "owner" }, view: "flat", filter: "all", limit: 50, includeCounts: false,
    });
    const pagedLegacy = paged.rows.find((row) => row.channel.id === "legacy-cat-page")?.channel;
    assert.ok(pagedLegacy?.publicId && /^[a-z0-9]{12}$/u.test(pagedLegacy.publicId));
    await sql("DELETE FROM control.public_share_routes WHERE kind='channel' AND space_id='sharing-test' AND target_id='legacy-cat-resolve'");
    await sql("UPDATE data.channels SET public_id = NULL WHERE space_id='sharing-test' AND channel_id='legacy-cat-resolve'");
    const resolved = await catalog.resolve({
      requestId: crypto.randomUUID(), spaceId: "sharing-test",
      principal: { kind: "user", id: "owner" }, channelIds: ["legacy-cat-resolve"],
    });
    const resolvedLegacy = resolved.channels.find((ch) => ch.id === "legacy-cat-resolve");
    assert.ok(resolvedLegacy?.publicId && /^[a-z0-9]{12}$/u.test(resolvedLegacy.publicId));

    // PR 3: Flow public history is default OFF, requires publication, busts ETag on opt-in,
    // and resets to OFF on unpublish or switching mode to closed.
    await assert.rejects(
      repo.setPublication({ ...input("owner", "guest-flow"), publicHistoryEnabled: true }),
      /Publish the flow before making its version history public/,
    );
    const pubFlow = await repo.setPublication({ ...input("owner", "zh-flow"), published: true });
    assert.equal(pubFlow.publicHistoryEnabled, false);
    assert.equal(await repo.readPublicHistoryDataByPublicId({ requestId: crypto.randomUUID(), publicId: pubFlow.publicId }), null);
    const metaBefore = await repo.readPublicMetaByPublicId({ requestId: crypto.randomUUID(), publicId: pubFlow.publicId });
    assert.equal(metaBefore?.publicHistoryEnabled, false);

    const optIn = await repo.setPublication({ ...input("owner", "zh-flow"), publicHistoryEnabled: true });
    assert.equal(optIn.publicHistoryEnabled, true);
    const metaAfter = await repo.readPublicMetaByPublicId({ requestId: crypto.randomUUID(), publicId: pubFlow.publicId });
    const headAfter = await repo.readPublicHeadByPublicId({ requestId: crypto.randomUUID(), publicId: pubFlow.publicId });
    assert.equal(metaAfter?.publicHistoryEnabled, true);
    assert.notEqual(metaAfter?.etag, metaBefore?.etag);
    assert.equal(metaAfter?.etag, headAfter?.etag);
    const histData = await repo.readPublicHistoryDataByPublicId({ requestId: crypto.randomUUID(), publicId: pubFlow.publicId });
    assert.equal(histData?.channelId, "zh-flow");

    // Unpublishing resets public_history_enabled to FALSE on re-publish.
    await repo.setPublication({ ...input("owner", "zh-flow"), published: false });
    assert.equal(await repo.readPublicHistoryDataByPublicId({ requestId: crypto.randomUUID(), publicId: pubFlow.publicId }), null);
    const repubFlow = await repo.setPublication({ ...input("owner", "zh-flow"), published: true });
    assert.equal(repubFlow.publicHistoryEnabled, false);
    assert.equal(await repo.readPublicHistoryDataByPublicId({ requestId: crypto.randomUUID(), publicId: pubFlow.publicId }), null);

    // Switching channel mode to closed resets public_history_enabled even if later reopened.
    await repo.setPublication({ ...input("owner", "zh-flow"), publicHistoryEnabled: true });
    const verBeforeClose = Number((await sql("SELECT version FROM data.channels WHERE channel_id = 'zh-flow'")).rows[0].version);
    await spaces.mutateChannel({
      kind: "channel_configure",
      requestId: crypto.randomUUID(),
      commandId: crypto.randomUUID(),
      channelId: "zh-flow",
      actorUserId: "owner",
      expectedVersion: verBeforeClose,
      at: new Date().toISOString(),
      mode: "closed",
    });
    assert.equal(await repo.readPublicHistoryDataByPublicId({ requestId: crypto.randomUUID(), publicId: pubFlow.publicId }), null);
    await spaces.mutateChannel({
      kind: "channel_configure",
      requestId: crypto.randomUUID(),
      commandId: crypto.randomUUID(),
      channelId: "zh-flow",
      actorUserId: "owner",
      expectedVersion: verBeforeClose + 1,
      at: new Date().toISOString(),
      mode: "open",
    });
    const afterReopen = await repo.sharing(input("owner", "zh-flow"));
    assert.equal(afterReopen.published, true);
    assert.equal(afterReopen.publicHistoryEnabled, false);
    assert.equal(await repo.readPublicHistoryDataByPublicId({ requestId: crypto.randomUUID(), publicId: pubFlow.publicId }), null);
  });
});
