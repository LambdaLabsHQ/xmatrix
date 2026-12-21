import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { routingQuotaRecord } from "@xmatrix/protocol";
import {
  createAuthorityDatabase,
  PostgresAccountDeletionRepository,
  PostgresChannelSharingRepository,
  PostgresPageRepository,
  PostgresSpaceControlRepository,
  readRegistrationQuotaState,
  registrationQuotaKey,
  SpacePlacementHints,
} from "../dist/index.js";
import { upsertRegistrationQuotaObservation } from "../dist/agent-registration-quota-probe.js";
import { readPageEditWindow } from "../dist/page-control-shared.js";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";
import { registrationQuotaSchema } from "./registration-quota.fixture.mjs";
import { prepareErasedAccountMessageProfile } from "../../hub/src/account-message-profile-erasure.ts";

integration("Wave 3 migration 0342 validates all 7 historical NOT VALID constraints and adds schema parity columns", async (t) => {
  const pg = await isolatedPostgres("wave3_migration_0342", { shard: true });
  t.after(() => pg.close());

  const constraints = await pg.run(`SELECT conname, convalidated
    FROM pg_constraint
    WHERE conname = ANY($1::text[])
    ORDER BY conname`, [[
      "messages_block_kind_valid",
      "messages_container_kind_valid",
      "messages_home_container_id_bounded",
      "messages_parent_message_id_bounded",
      "messages_parent_not_self",
      "messages_position_bounded",
      "pages_storage_mode_valid",
    ]]);
  assert.equal(constraints.length, 7);
  for (const row of constraints) {
    assert.equal(row.convalidated, true, `${row.conname} must be validated`);
  }

  const cols = await pg.run(`SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'data'
      AND ((table_name = 'channel_document_blocks' AND column_name = 'parent_block_id')
        OR (table_name = 'page_links' AND column_name = 'last_edited_at'))
    ORDER BY table_name, column_name`);
  assert.deepEqual(cols, [
    { table_name: "channel_document_blocks", column_name: "parent_block_id" },
    { table_name: "page_links", column_name: "last_edited_at" },
  ]);
});

integration("Wave 3 page_links preserves monotonic priority read < reference < edit < manual and last_edited_at", async (t) => {
  const pg = await isolatedPostgres("wave3_page_links", { shard: true });
  t.after(() => pg.close());
  const db = createAuthorityDatabase({ connectionString: pg.url.toString(), shardId: "shard-0" });
  const spaces = new PostgresSpaceControlRepository(db, "shard-0");
  await spaces.createSpace({
    requestId: randomUUID(), commandId: randomUUID(), spaceId: "sp", ownerUserId: "owner", name: "Space",
  });
  await spaces.createChannel({
    requestId: randomUUID(), commandId: randomUUID(), channelId: "ch-1", spaceId: "sp",
    name: "General", mode: "open", principal: { kind: "user", id: "owner" },
  });
  const pages = new PostgresPageRepository(db);
  const { page } = await pages.create({
    requestId: randomUUID(), spaceId: "sp", principal: { kind: "user", id: "owner" },
    title: "Doc", body: "# Doc\n\nBody\n",
  });

  const principal = { kind: "user", id: "owner" };
  const inspect = async () => (await pg.run(
    "SELECT source, last_edited_at FROM data.page_links WHERE space_id='sp' AND conversation_id='ch-1' AND page_id=$1",
    [page.pageId],
  ))[0];

  await pg.run(`INSERT INTO data.page_links
    (space_id, link_id, conversation_id, page_id, block_id, source, created_by_kind, created_by_id, created_at, last_seen_at)
    VALUES ('sp', 'lnk-read', 'ch-1', $1, '', 'read', 'agent', 'ag-1', now(), now())`, [page.pageId]);
  assert.equal((await inspect()).source, "read");
  assert.equal((await inspect()).last_edited_at, null);

  await pages.link({ requestId: randomUUID(), spaceId: "sp", pageId: page.pageId, principal, conversationId: "ch-1", source: "reference" });
  assert.equal((await inspect()).source, "reference", "reference must upgrade read");
  assert.equal((await inspect()).last_edited_at, null);

  await pages.edit({
    requestId: randomUUID(), spaceId: "sp", pageId: page.pageId, principal,
    baseRevision: 1, body: "# Doc\n\nBody v2\n", conversationIds: ["ch-1"],
  });
  const afterEdit = await inspect();
  assert.equal(afterEdit.source, "edit", "edit must upgrade reference");
  assert.ok(afterEdit.last_edited_at, "edit must populate last_edited_at");
  const firstEditAt = new Date(afterEdit.last_edited_at).getTime();

  await pages.link({ requestId: randomUUID(), spaceId: "sp", pageId: page.pageId, principal, conversationId: "ch-1", source: "reference" });
  assert.equal((await inspect()).source, "edit", "lower priority reference must not downgrade edit");

  await pages.link({ requestId: randomUUID(), spaceId: "sp", pageId: page.pageId, principal, conversationId: "ch-1", source: "manual" });
  const afterManual = await inspect();
  assert.equal(afterManual.source, "manual", "manual must upgrade edit");
  assert.equal(new Date(afterManual.last_edited_at).getTime(), firstEditAt, "manual upgrade must retain last_edited_at");

  await new Promise((r) => setTimeout(r, 15));
  await pages.edit({
    requestId: randomUUID(), spaceId: "sp", pageId: page.pageId, principal,
    baseRevision: 2, body: "# Doc\n\nBody v3\n", conversationIds: ["ch-1"],
  });
  const afterSecondEdit = await inspect();
  assert.equal(afterSecondEdit.source, "manual", "edit must not downgrade manual");
  assert.ok(new Date(afterSecondEdit.last_edited_at).getTime() >= firstEditAt, "edit must keep/advance last_edited_at");

  const editWindow = await db.transaction({ requestId: randomUUID(), operation: "test.edit_window" }, (tx) =>
    readPageEditWindow(tx, "sp", "ch-1"));
  assert.ok(editWindow?.editedIds.includes(page.pageId), "readPageEditWindow must still recognize manual links that have last_edited_at");
});

integration("Wave 3 public share lifecycle syncs sitemap on close/reopen, space delete/restore, channel delete, and page remove", async (t) => {
  const pg = await isolatedPostgres("wave3_public_lifecycle", { shard: true });
  t.after(() => pg.close());
  const db = createAuthorityDatabase({ connectionString: pg.url.toString(), shardId: "shard-0" });
  const spaces = new PostgresSpaceControlRepository(db, "shard-0");
  const sharing = new PostgresChannelSharingRepository(db);
  const pages = new PostgresPageRepository(db);

  await spaces.createSpace({
    requestId: randomUUID(), commandId: randomUUID(), spaceId: "sp-pub", ownerUserId: "owner", name: "Pub Space",
  });
  await spaces.createChannel({
    requestId: randomUUID(), commandId: randomUUID(), channelId: "ch-pub", spaceId: "sp-pub",
    name: "Public Flow", mode: "open", principal: { kind: "user", id: "owner" },
  });
  const pubFlow = await sharing.setPublication({
    requestId: randomUUID(), spaceId: "sp-pub", channelId: "ch-pub", actorUserId: "owner", published: true,
  });
  const { page: pubPage } = await pages.create({
    requestId: randomUUID(), spaceId: "sp-pub", principal: { kind: "user", id: "owner" },
    title: "Public Page", body: "# Public Page\n\nHello\n",
  });
  const publishedPage = (await pages.publish({
    requestId: randomUUID(), spaceId: "sp-pub", pageId: pubPage.pageId,
    principal: { kind: "user", id: "owner" }, published: true,
  })).page;

  const routePublishedAt = async (kind, publicId) => (await pg.run(
    "SELECT published_at FROM control.public_share_routes WHERE kind=$1 AND public_id=$2",
    [kind, publicId],
  ))[0]?.published_at ?? null;

  assert.ok(await routePublishedAt("channel", pubFlow.publicId), "published Flow is listed in sitemap");
  assert.ok(await routePublishedAt("page", publishedPage.publicId), "published Page is listed in sitemap");

  // Switching open -> closed immediately clears sitemap route; reopening restores it.
  const verBefore = Number((await pg.run("SELECT version FROM data.channels WHERE channel_id='ch-pub'"))[0].version);
  await spaces.mutateChannel({
    kind: "channel_configure", requestId: randomUUID(), commandId: randomUUID(),
    channelId: "ch-pub", actorUserId: "owner", expectedVersion: verBefore,
    at: new Date().toISOString(), mode: "closed",
  });
  assert.equal(await routePublishedAt("channel", pubFlow.publicId), null, "closed Flow vanishes from sitemap");
  await spaces.mutateChannel({
    kind: "channel_configure", requestId: randomUUID(), commandId: randomUUID(),
    channelId: "ch-pub", actorUserId: "owner", expectedVersion: verBefore + 1,
    at: new Date().toISOString(), mode: "open",
  });
  assert.ok(await routePublishedAt("channel", pubFlow.publicId), "reopened Flow restores sitemap entry");

  // Scheduling Space deletion immediately hides public reads and clears sitemap; restoreSpace brings both back.
  await spaces.mutateSpace({
    kind: "space_delete", requestId: randomUUID(), commandId: randomUUID(),
    spaceId: "sp-pub", actorUserId: "owner", at: new Date().toISOString(),
  });
  assert.equal(await routePublishedAt("channel", pubFlow.publicId), null);
  assert.equal(await routePublishedAt("page", publishedPage.publicId), null);
  assert.equal(await sharing.readPublicHeadByPublicId({ requestId: randomUUID(), publicId: pubFlow.publicId }), null);
  await assert.rejects(
    pages.publicReadByPublicId({ requestId: randomUUID(), publicId: publishedPage.publicId }),
    (err) => err?.status === 404,
  );

  await spaces.restoreSpace({
    requestId: randomUUID(), commandId: randomUUID(), spaceId: "sp-pub",
    actorUserId: "owner", at: new Date().toISOString(),
  });
  assert.ok(await routePublishedAt("channel", pubFlow.publicId), "restored Space restores Flow sitemap");
  assert.ok(await routePublishedAt("page", publishedPage.publicId), "restored Space restores Page sitemap");

  // Deleting a published Channel or Page removes its public_share_routes AND public_page_* engagement rows.
  await pg.run(`INSERT INTO control.public_page_reactions (kind, public_id, reaction, viewer_hash, created_at)
    VALUES ('channel', $1, 'helpful', '0123456789abcdef', now()), ('page', $2, 'helpful', 'fedcba9876543210', now())`,
    [pubFlow.publicId, publishedPage.publicId]);
  await spaces.deleteChannel({
    requestId: randomUUID(), spaceId: "sp-pub", channelId: "ch-pub",
    actorUserId: "owner", name: "Public Flow", at: new Date().toISOString(),
  });
  assert.equal((await pg.run("SELECT count(*)::int AS n FROM control.public_share_routes WHERE kind='channel' AND public_id=$1", [pubFlow.publicId]))[0].n, 0);
  assert.equal((await pg.run("SELECT count(*)::int AS n FROM control.public_page_reactions WHERE kind='channel' AND public_id=$1", [pubFlow.publicId]))[0].n, 0);

  await pages.remove({
    requestId: randomUUID(), spaceId: "sp-pub", pageId: pubPage.pageId,
    principal: { kind: "user", id: "owner" },
  });
  assert.equal((await pg.run("SELECT count(*)::int AS n FROM control.public_share_routes WHERE kind='page' AND public_id=$1", [publishedPage.publicId]))[0].n, 0);
  assert.equal((await pg.run("SELECT count(*)::int AS n FROM control.public_page_reactions WHERE kind='page' AND public_id=$1", [publishedPage.publicId]))[0].n, 0);
});

integration("Wave 3 quota upsert unlocks expired remaining=0 on scoped update and presentedQuotaReading marks 100% provider exhausted", async () => {
  const { sql, rewrite, close } = await registrationQuotaSchema("wave3_quota_parity");
  try {
    const database = createAuthorityDatabase({ connectionString: process.env.XMATRIX_POSTGRES_DATABASE_URL, shardId: "shard-0" });
    await sql(`INSERT INTO control.machine_execution_capacity VALUES ('owner','m1',4,1,now())`);
    await sql(`INSERT INTO data.agent_registrations VALUES ('owner','m1','claude',1,now(),now())`);
    await sql(`INSERT INTO control.agent_registration_environments VALUES ('owner','m1','claude','{"enabled":true}'::jsonb,1,now())`);
    const key = { ownerUserId: "owner", machineId: "m1", harness: "claude" };
    const poolId = "registration:m1:claude";
    const future = new Date(Date.now() + 3_600_000).toISOString();

    // Seed an expired account row with remaining=0, then upsert a scoped-only reading.
    await sql(`INSERT INTO control.registration_quota_observations
      (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source,windows_json,account_json)
      VALUES ('owner',$1,0,now()-interval '2 hours',now()-interval '1 hour','provider',NULL,NULL)`, [poolId]);
    const scopedOnly = routingQuotaRecord({
      quotaSource: "provider_api",
      quotaObservedAt: new Date().toISOString(),
      quotaUsages: [],
      scopedQuotaUsages: [{ label: "1w", percent: 25, resetAt: future, scope: "Auto" }],
    }, Date.now(), "claude");
    const scopedDb = {
      ...database,
      transaction: (ctx, fn) => database.transaction(ctx, (tx) => fn({
        ...tx,
        query: (q) => tx.query({ ...q, text: rewrite(q.text) }),
      })),
    };
    await scopedDb.transaction({ requestId: "scoped-upsert", operation: "test.quota" }, (tx) =>
      upsertRegistrationQuotaObservation(tx, { ownerUserId: "owner", quotaPoolId: poolId, record: scopedOnly }));
    const recon = (await sql(`SELECT reconcile_needed_revision FROM control.registration_quota_pool_reconciliations
      WHERE owner_user_id='owner' AND quota_pool_id=$1`, [poolId])).rows[0];
    assert.ok(Number(recon?.reconcile_needed_revision ?? 0) > 0, "expired remaining=0 must not block poolOpen reconciliation");

    // A 100%-used provider reading without allowed:true must present quotaState="exhausted".
    const exhaustedRecord = routingQuotaRecord({
      quotaSource: "provider_api",
      quotaObservedAt: new Date(Date.now() + 1000).toISOString(),
      quotaUsages: [{ label: "5h", percent: 100, resetAt: future }],
    }, Date.now() + 1000, "claude");
    await scopedDb.transaction({ requestId: "exhausted-upsert", operation: "test.quota" }, (tx) =>
      upsertRegistrationQuotaObservation(tx, { ownerUserId: "owner", quotaPoolId: poolId, record: exhaustedRecord }));
    const presented = (await readRegistrationQuotaState(scopedDb, [key], "read-exhausted")).get(registrationQuotaKey(key));
    assert.equal(presented?.quotaState, "exhausted");
  } finally {
    await close();
  }
});

integration("Wave 3 account deletion cleans up per-user guest/read/cursor tables and scrubs PII labels across comments & revisions", async (t) => {
  const pg = await isolatedPostgres("wave3_account_erasure", { shard: true });
  t.after(() => pg.close());
  const db = createAuthorityDatabase({ connectionString: pg.url.toString(), shardId: "shard-0" });
  for (const id of ["gone", "other"]) {
    await pg.run(`INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at)
      VALUES($1,$1,$1||'@example.test',true,now(),now())`, [id]);
  }
  await pg.run(`INSERT INTO control.auth_sessions(id,token,user_id,expires_at,created_at,updated_at)
    VALUES('fresh','fresh','gone',now()+interval '1 day',now(),now())`);
  const spaces = new PostgresSpaceControlRepository(db, "shard-0");
  await spaces.createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId: "shared", ownerUserId: "other", name: "Shared" });
  await spaces.createChannel({
    requestId: randomUUID(), commandId: randomUUID(), channelId: "ch-1", spaceId: "shared",
    name: "General", mode: "open", principal: { kind: "user", id: "other" },
  });
  const pages = new PostgresPageRepository(db);
  const { page } = await pages.create({
    requestId: randomUUID(), spaceId: "shared", principal: { kind: "user", id: "other" },
    title: "P1", body: "# P1\n\nBody\n",
  });

  await pg.run(`INSERT INTO data.channel_guests(space_id,channel_id,email,invited_by_user_id,created_at)
    VALUES('shared','ch-1','gone@example.test','other',now()),('shared','ch-1','other@example.test','other',now())`);
  await pg.run(`INSERT INTO data.page_guests(space_id,page_id,email,invited_by_user_id,created_at)
    VALUES('shared',$1,'gone@example.test','other',now()),('shared',$1,'other@example.test','other',now())`, [page.pageId]);
  await pg.run(`INSERT INTO data.page_reads(space_id,page_id,user_id,revision,updated_at)
    VALUES('shared',$1,'gone',1,now())`, [page.pageId]);
  await pg.run(`INSERT INTO data.delivery_cursors(space_id,subject_id,channel_id,acknowledged_sequence,version,updated_at)
    VALUES('shared','user:gone','ch-1',1,1,now())`);
  await pg.run(`INSERT INTO data.document_comments(space_id,comment_id,channel_id,anchor_block_id,payload_json,status,author_user_id,author_label,version,created_at,updated_at)
    VALUES('shared','dc-1','ch-1','b-1','{"authorLabel":"Secret Name","body":"hi","replies":[{"id":"r1","authorKind":"user","authorId":"gone","authorLabel":"Secret Name","body":"reply"}]}'::jsonb,'open','gone','Secret Name',1,now(),now())`);
  await pg.run(`INSERT INTO data.page_comments(space_id,page_id,comment_id,block_id,body,status,author_kind,author_id,author_label,replies_json,created_at,updated_at)
    VALUES('shared',$1,'pc-1','b-1','hi','open','user','gone','Secret Name','[{"id":"r1","authorKind":"user","authorId":"gone","authorLabel":"Secret Name","body":"reply"}]'::jsonb,now(),now())`, [page.pageId]);
  await pg.run(`INSERT INTO data.message_reactions(space_id,channel_id,message_id,emoji,reactor_user_id,reactor_label,created_at,updated_at)
    VALUES('shared','ch-1','m-1','👍','gone','Secret Name',now(),now())`);

  const repo = new PostgresAccountDeletionRepository(db, [db], ["shard-0"], prepareErasedAccountMessageProfile);
  const proof = { userId: "gone", sessionId: "fresh", email: "gone@example.test", requestId: randomUUID(), receiptHash: "c".repeat(64) };
  await repo.begin(proof);
  for (let i = 0; i < 4; i++) {
    await repo.advance("gone", async () => true);
    const st = await repo.status(proof.requestId, proof.receiptHash);
    if (st?.state === "completed") break;
  }
  assert.deepEqual(await repo.status(proof.requestId, proof.receiptHash), { state: "completed" });
  assert.equal((await pg.run("SELECT count(*)::int AS n FROM data.channel_guests WHERE email='gone@example.test'"))[0].n, 0);
  assert.equal((await pg.run("SELECT count(*)::int AS n FROM data.channel_guests WHERE email='other@example.test'"))[0].n, 1, "other users' guest rows must remain untouched");
  assert.equal((await pg.run("SELECT count(*)::int AS n FROM data.page_guests WHERE email='gone@example.test'"))[0].n, 0);
  assert.equal((await pg.run("SELECT count(*)::int AS n FROM data.page_guests WHERE email='other@example.test'"))[0].n, 1, "other users' page_guests rows must remain untouched");
  assert.equal((await pg.run("SELECT count(*)::int AS n FROM data.page_reads WHERE user_id='gone'"))[0].n, 0);
  assert.equal((await pg.run("SELECT count(*)::int AS n FROM data.delivery_cursors WHERE subject_id='user:gone'"))[0].n, 0);

  const [dc] = await pg.run("SELECT author_label, payload_json FROM data.document_comments WHERE comment_id='dc-1'");
  assert.equal(dc.author_label, "Deleted account");
  assert.equal(dc.payload_json.authorLabel, "Deleted account");
  assert.equal(dc.payload_json.replies[0].authorLabel, "Deleted account");
  const [pc] = await pg.run("SELECT author_label, replies_json FROM data.page_comments WHERE comment_id='pc-1'");
  assert.equal(pc.author_label, "Deleted account");
  assert.equal(pc.replies_json[0].authorLabel, "Deleted account");
  const [rx] = await pg.run("SELECT reactor_label FROM data.message_reactions WHERE message_id='m-1'");
  assert.equal(rx.reactor_label, "Deleted account");
});

integration("Wave 3 stale channelRoutes placement hint auto-evicts and re-resolves on mutateChannel", async (t) => {
  const pg = await isolatedPostgres("wave3_stale_route_hint", { shard: true });
  t.after(() => pg.close());
  const hints = new SpacePlacementHints();
  const db = createAuthorityDatabase({ connectionString: pg.url.toString(), shardId: "shard-0", placementHints: hints });
  const spaces = new PostgresSpaceControlRepository(db, "shard-0");
  await spaces.createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId: "sp-a", ownerUserId: "owner", name: "A" });
  await spaces.createSpace({ requestId: randomUUID(), commandId: randomUUID(), spaceId: "sp-b", ownerUserId: "owner", name: "B" });
  await spaces.createChannel({
    requestId: randomUUID(), commandId: randomUUID(), channelId: "ch-moved", spaceId: "sp-b",
    name: "Moved", mode: "open", principal: { kind: "user", id: "owner" },
  });
  // Poison isolate hint cache with stale sp-a mapping (simulating another isolate after same-shard move).
  hints.rememberChannelRoute({
    channelId: "ch-moved", spaceId: "sp-a", shardId: "shard-0", placementEpoch: 1, entityVersion: 1,
  });
  const configured = await spaces.mutateChannel({
    kind: "channel_configure", requestId: randomUUID(), commandId: randomUUID(),
    channelId: "ch-moved", actorUserId: "owner", expectedVersion: 1,
    at: new Date().toISOString(), name: "Moved & Renamed",
  });
  assert.equal(configured.entityVersion, 2);
  assert.equal(hints.getChannelRoute("ch-moved")?.spaceId, "sp-b");
});
