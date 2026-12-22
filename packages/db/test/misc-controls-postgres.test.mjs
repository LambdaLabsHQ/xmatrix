import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client } from "pg";

import {
  createAuthorityDatabase,
  DatabaseCommitUnknownError,
  PostgresAppRepository,
  PostgresAssistantMemoryRepository,
  PostgresBillingRepository,
  PostgresChannelCatalogRepository,
  PostgresEmailCampaignRepository,
  PostgresGovernanceRepository,
  PostgresPageRepository,
  PostgresPushDeviceRepository,
  PostgresRuntimeRepository,
  PostgresSharedMemoryRepository,
  PostgresSpaceControlRepository,
  PostgresUserPreferenceRepository,
} from "../dist/index.js";
import { requireChannelCapability } from "../dist/channel-capability-policy.js";
import { listTargetInlineCommentCandidates } from "../dist/message-comment-reanchor.js";
import { describePageConversations } from "../dist/page-conversations.js";
import { parseLifecycleOptions, runLifecycleMaintenance } from "../scripts/postgres-lifecycle-maintenance.mjs";
import { connectedAuthority, integration, isolatedPostgres, seedMessageSpace } from "./postgres-database.fixture.mjs";
import { recoveringDatabase, recoveringPageRepository, recoveringSpaceControl } from "./response-fault-postgres.fixture.mjs";
import { failingCommitDatabase, spaceSecretFixture } from "./space-secret-postgres.fixture.mjs";

async function assertReadRecovery(read, expected, clients, injectFault) {
  const before = clients.length;
  const fault = injectFault();
  assert.deepEqual(await read(), expected);
  assert.equal(fault.checkouts.length, 1);
  assert.ok(fault.checkouts[0].ended);
  assert.ok(clients.indexOf(fault.checkouts[0]) < clients.length - 1);
  assert.ok(clients.slice(before).every((e) => e.ended && !e.queries.some((sql) => sql.match(/^(BEGIN|COMMIT)/u))));
}

integration("catalog, page activity/awareness/blame, channel detail, billing, and transfer reads recover lost SELECTs on Postgres", async () => {
  // 1. Catalogs, page activity, search, tree, and closed-channel access recheck.
  const f = await spaceSecretFixture();
  let fault;
  const { database, clients } = recoveringDatabase(() => fault);
  const input = { requestId: randomUUID(), spaceId: f.ids.space, principal: { kind: "user", id: f.ids.owner } };
  try {
    await f.client.query("INSERT INTO data.space_control_heads(space_id,commit_sequence,updated_at) VALUES($1,0,now())", [f.ids.space]);
    const pages = new PostgresPageRepository(database);
    const { page } = await pages.create({ ...input, title: "Synthetic recovery audit", body: "Recovery" });
    const catalog = new PostgresChannelCatalogRepository(database);
    const catalogInput = { ...input, view: "flat", filter: "all" };
    for (const read of [
      () => catalog.page(catalogInput),
      () => catalog.page({ ...catalogInput, countsOnly: true }),
      () => catalog.resolve({ ...input, channelIds: [f.ids.channel] }),
    ]) {
      fault = { matches: /counts AS \(SELECT|requested_targets AS MATERIALIZED/u, remaining: 1, error: new Error("Query read timeout"), checkouts: [] };
      const res = await read();
      if (res.counts) assert.equal(res.counts.active, 1);
      else assert.ok(JSON.stringify(res).includes(f.ids.channel));
      assert.ok(fault.checkouts.length === 1 && fault.checkouts[0].ended && clients.indexOf(fault.checkouts[0]) < clients.length - 1);
    }

    await pages.read({ ...input, pageId: page.pageId, conversationId: f.ids.channel });
    await pages.link({ ...input, pageId: page.pageId, conversationId: f.ids.channel, source: "manual", anchor: { quote: "Recovery", from: { assoc: 0 }, to: { assoc: 0 } } });
    const activityReads = [
      () => pages.agentsOnPages({ ...input, describe: (tx, userId, ids) => describePageConversations(tx, f.ids.space, userId, ids) }),
      () => pages.links({ ...input, pageId: page.pageId, describe: (tx, userId, links) => describePageConversations(tx, f.ids.space, userId, links.map((l) => l.conversationId)) }),
    ];
    const readCases = [
      ...activityReads.map((read) => ({ read, evidence: f.ids.instance, matches: [/SELECT role FROM data\.space_members/u, /FROM data\.page_links/u, /SELECT c\.channel_id, c\.name, c\.activity_at/u], failureMatch: /FROM data\.page_links/u })),
      { read: () => pages.search({ ...input, query: "Recovery" }), evidence: page.pageId, matches: [/SELECT role FROM data\.space_members/u, /data\.page_title\(r.body\) AS title, r.body/u], failureMatch: /data\.page_title\(r.body\) AS title, r.body/u },
      { read: () => pages.tree(input), evidence: page.pageId, matches: [/SELECT role FROM data\.space_members/u, /FROM data\.page_reads/u], failureMatch: /FROM data\.page_reads/u },
    ];
    for (const { read, evidence, matches: stages, failureMatch } of readCases) {
      const expected = await read();
      assert.ok(JSON.stringify(expected).includes(evidence));
      for (const matches of stages) {
        await assertReadRecovery(read, expected, clients, () => (fault = { matches, remaining: 1, error: new Error("Query read timeout"), checkouts: [] }));
      }
      for (const [error, attempts] of [[new Error("Query read timeout"), 2], [Object.assign(new Error("statement timeout"), { code: "57014" }), 1]]) {
        fault = { matches: failureMatch, remaining: 3, error, checkouts: [] };
        await assert.rejects(read(), error);
        assert.equal(fault.checkouts.length, attempts);
      }
      fault = undefined;
    }
    await f.client.query("UPDATE data.channels SET mode='closed' WHERE channel_id=$1", [f.ids.channel]);
    for (const read of activityReads) {
      fault = { matches: /SELECT role FROM data\.space_members/u, remaining: 1, error: new Error("Connection terminated unexpectedly"), checkouts: [] };
      const hidden = await read();
      assert.deepEqual([hidden.described, hidden.pages ?? hidden.links, fault.checkouts.length], [[], [], 1]);
    }
    fault = undefined;

    // 2. Channel details recovery + stale placement + revoked access.
    const { spaces, clients: spaceClients } = recoveringSpaceControl(() => fault);
    const getCh = () => spaces.getChannel({ requestId: randomUUID(), spaceId: f.ids.space, channelId: f.ids.channel, principal: { kind: "user", id: f.ids.owner } });
    const channelRead = /FROM data\.channels c JOIN data\.spaces s/u;
    for (const mode of ["open", "closed"]) {
      await f.client.query("UPDATE data.channels SET mode=$2 WHERE channel_id=$1", [f.ids.channel, mode]);
      if (mode === "closed") {
        await f.client.query("INSERT INTO data.channel_access (channel_id,space_id,subject_kind,subject_id,grant_version,created_at,updated_at) VALUES($1,$2,'user',$3,1,now(),now()) ON CONFLICT DO NOTHING",
          [f.ids.channel, f.ids.space, f.ids.owner]);
      }
      const expected = await getCh();
      assert.ok(JSON.stringify(expected.channel.memberPresence).includes(f.ids.instance));
      const memberRead = mode === "open" ? /SELECT user_id FROM data\.space_members/u : /SELECT m\.user_id FROM data\.space_members m/u;
      for (const matches of [channelRead, /FROM data\.instances i/u, /resting_candidates/u, memberRead]) {
        await assertReadRecovery(getCh, expected, spaceClients, () => (fault = { matches, remaining: 1, error: new Error("Query read timeout"), checkouts: [] }));
      }
    }
    for (const [error, attempts] of [[new Error("Query read timeout"), 2], [Object.assign(new Error("statement timeout"), { code: "57014" }), 1]]) {
      fault = { matches: channelRead, remaining: 3, error, checkouts: [] };
      await assert.rejects(getCh(), error);
      assert.equal(fault.checkouts.length, attempts);
    }
    fault = { matches: channelRead, remaining: 1, error: new Error("Query read timeout"), checkouts: [], beforeThrow: () => f.client.query("UPDATE control.space_placement SET placement_epoch=2 WHERE space_id=$1", [f.ids.space]) };
    await assert.rejects(getCh(), /local Space placement fence is stale/u);
    fault = undefined;
    await f.client.query("UPDATE control.space_placement SET placement_epoch=1 WHERE space_id=$1", [f.ids.space]);
    fault = { matches: channelRead, remaining: 1, error: new Error("Query read timeout"), checkouts: [], beforeThrow: () => f.client.query("DELETE FROM data.channel_access WHERE channel_id=$1 AND subject_id=$2", [f.ids.channel, f.ids.owner]) };
    await assert.rejects(getCh(), { code: "channel_not_found" });
    fault = undefined;

    // 3. Transfer queues recovery + admin authority & placement recheck.
    const tInput = { requestId: randomUUID(), spaceId: f.ids.space, principal: { kind: "user", id: f.ids.admin } };
    const readTransfers = (extra = {}) => spaces.listTransferProposals({ ...tInput, ...extra });
    const tMatches = /FROM data\.channel_transfer_proposals/u;
    assert.deepEqual(await readTransfers(), { proposals: [] });
    await f.client.query(`INSERT INTO data.channel_transfer_proposals (space_id,proposal_id,target_space_id,channel_id,created_by_kind,created_by_id,snapshot_json,status,created_at,expires_at)
      SELECT $1,'proposal-'||n,$2,$3,'user',$4,$5::jsonb,'pending',now()+n*interval '1 second',now()+interval '1 hour' FROM generate_series(1,101) n`,
    [f.ids.space, `${f.ids.space}:target`, f.ids.channel, f.ids.admin, JSON.stringify({ spaces: [], members: [], tree: [], access: [], targetParent: [] })]);
    const expectedT = await readTransfers();
    assert.deepEqual([expectedT.proposals.length, expectedT.proposals[0].id], [100, "proposal-101"]);
    await assertReadRecovery(readTransfers, expectedT, spaceClients, () => (fault = { matches: tMatches, remaining: 1, error: new Error("Connection terminated unexpectedly"), checkouts: [] }));
    assert.deepEqual(await readTransfers({ channelId: "unrelated-channel" }), { proposals: [] });
    await assert.rejects(readTransfers({ principal: { kind: "user", id: f.ids.owner } }), { code: "transfer_admin_required" });
    await assert.rejects(readTransfers({ principal: { kind: "agent", id: f.ids.instance } }), { code: "human_required" });
    for (const [error, attempts] of [[new Error("Connection terminated unexpectedly"), 2], [Object.assign(new Error("statement timeout"), { code: "57014" }), 1]]) {
      fault = { matches: tMatches, remaining: 3, error, checkouts: [] };
      await assert.rejects(readTransfers(), error);
      assert.equal(fault.checkouts.length, attempts);
    }
    fault = { matches: tMatches, remaining: 1, error: new Error("Connection terminated unexpectedly"), checkouts: [], beforeThrow: () => f.client.query("UPDATE control.space_placement SET placement_epoch=2 WHERE space_id=$1", [f.ids.space]) };
    await assert.rejects(readTransfers(), /local Space placement fence is stale/u);
    fault = undefined;
    await f.client.query("UPDATE control.space_placement SET placement_epoch=1 WHERE space_id=$1", [f.ids.space]);
    fault = { matches: tMatches, remaining: 1, error: new Error("Connection terminated unexpectedly"), checkouts: [], beforeThrow: () => f.client.query("UPDATE data.space_members SET role='member' WHERE space_id=$1 AND user_id=$2", [f.ids.space, f.ids.admin]) };
    await assert.rejects(readTransfers(), { code: "transfer_admin_required" });
    fault = undefined;

    // 4. Billing read recovery + membership check.
    const billing = new PostgresBillingRepository(database, "shard-0");
    const readBill = () => billing.readSpaceBilling({ requestId: randomUUID(), spaceId: f.ids.space, actorUserId: f.ids.owner });
    const expectedBill = await readBill();
    assert.deepEqual([expectedBill.billing.plan, expectedBill.billing.seats], ["free", { used: 2, limit: 3 }]);
    for (const matches of [/SELECT role FROM data\.space_members/u, /SELECT COUNT\(\*\) AS count/u]) {
      const before = clients.length;
      fault = { matches, remaining: 1, error: new Error("Query read timeout"), checkouts: [] };
      assert.deepEqual(await readBill(), expectedBill);
      assert.ok(fault.checkouts.length === 1 && fault.checkouts[0].ended && clients.slice(before).every((c) => c.ended));
    }
    fault = { matches: /SELECT role FROM data\.space_members/u, remaining: 3, error: new Error("Query read timeout"), checkouts: [] };
    await assert.rejects(readBill(), /Query read timeout/u);
    assert.equal(fault.checkouts.length, 2);
    await f.client.query("DELETE FROM data.space_members WHERE space_id=$1 AND user_id=$2", [f.ids.space, f.ids.owner]);
    fault = { matches: /SELECT role FROM data\.space_members/u, remaining: 1, error: new Error("Query read timeout"), checkouts: [] };
    await assert.rejects(readBill(), { code: "forbidden" });
    fault = undefined;
  } finally {
    await f.client.query("DELETE FROM data.channel_transfer_proposals WHERE space_id=$1", [f.ids.space]).catch(() => {});
    await f.client.query("DELETE FROM data.channel_access WHERE channel_id=$1", [f.ids.channel]).catch(() => {});
    await f.client.query("DELETE FROM data.page_links WHERE space_id=$1", [f.ids.space]).catch(() => {});
    await f.close();
  }

  // 5. Page awareness (blockUpdates) and blame recovery + placement/access fences.
  let pageFault;
  const { f: pf, clients: pageClients, pages, input: pInput } = await recoveringPageRepository(() => pageFault);
  const accessRead = /SELECT p\.page_id,p\.parent_page_id/u;
  const bodyRead = /SELECT revision, body FROM data\.page_revisions/u;
  try {
    const { page } = await pages.create({ ...pInput, title: "Recovery", body: "# Recovery\n\nBefore\n" });
    await pages.edit({ ...pInput, pageId: page.pageId, baseRevision: 1, body: "# Recovery\n\nAfter\n", conversationIds: [pf.ids.channel] });
    const clearDerived = () => pf.client.query("UPDATE data.page_revisions SET changed_blocks=NULL, blame=NULL WHERE space_id=$1 AND page_id=$2", [pf.ids.space, page.pageId]);
    for (const [method, historyRead, extraReads] of [
      ["blockUpdates", /SELECT revision,kind,authors_json,conversation_ids,based_on_revision,created_at,changed_blocks/u, []],
      ["blame", /WITH line AS/u, [/SELECT revision,kind,authors_json,conversation_ids,based_on_revision,created_at\s+FROM/u, /SELECT c\.channel_id, c\.name FROM data\.channels c/u]],
    ]) {
      const read = () => pages[method]({ ...pInput, pageId: page.pageId });
      const expected = await read();
      assert.equal(method === "blockUpdates" ? expected.updates.get("recovery").revision : expected.revision, 2);
      for (const matches of [/SELECT role FROM data\.space_members/u, accessRead, historyRead, ...extraReads]) {
        await assertReadRecovery(read, expected, pageClients, () => (pageFault = { matches, remaining: 1, error: new Error("Query read timeout"), checkouts: [] }));
      }
      await clearDerived();
      pageFault = { matches: bodyRead, remaining: 1, error: new Error("Query read timeout"), checkouts: [] };
      assert.deepEqual(await read(), expected);
      assert.ok(pageFault.checkouts.length === 1 && !pageFault.checkouts[0].queries.some((s) => s.match(/^(BEGIN|COMMIT)/u)));
      for (const matches of [historyRead, bodyRead]) {
        for (const [error, attempts] of [[new Error("Query read timeout"), 2], [Object.assign(new Error("statement timeout"), { code: "57014" }), 1]]) {
          await clearDerived();
          pageFault = { matches, remaining: 3, error, checkouts: [] };
          await assert.rejects(read(), error);
          assert.equal(pageFault.checkouts.length, attempts);
        }
      }
      pageFault = { matches: historyRead, remaining: 1, error: new Error("Query read timeout"), checkouts: [], beforeThrow: () => pf.client.query("UPDATE control.space_placement SET placement_epoch=2 WHERE space_id=$1", [pf.ids.space]) };
      await assert.rejects(read(), /local Space placement fence is stale/u);
      await pf.client.query("UPDATE control.space_placement SET placement_epoch=1 WHERE space_id=$1", [pf.ids.space]);
      await pf.client.query("INSERT INTO data.page_access (space_id,page_id,subject_kind,subject_id,access,created_at) VALUES($1,$2,'user',$3,'read',now())", [pf.ids.space, page.pageId, pf.ids.owner]);
      pageFault = { matches: accessRead, remaining: 1, error: new Error("Query read timeout"), checkouts: [], beforeThrow: () => pf.client.query("DELETE FROM data.page_access WHERE space_id=$1 AND page_id=$2", [pf.ids.space, page.pageId]) };
      await pf.client.query("UPDATE data.pages SET access_mode='restricted' WHERE space_id=$1 AND page_id=$2", [pf.ids.space, page.pageId]);
      await assert.rejects(read(), { code: "page_not_found" });
      await pf.client.query("UPDATE data.pages SET access_mode='open' WHERE space_id=$1 AND page_id=$2", [pf.ids.space, page.pageId]);
      pageFault = undefined;
    }
  } finally {
    await pf.client.query("DELETE FROM data.page_links WHERE space_id=$1", [pf.ids.space]).catch(() => {});
    await pf.close();
  }
});

integration("lost presentation COMMIT reconciles exact xmin, proved rollback, and unordered uncertainty on Postgres (HUB-HW)", async () => {
  const f = await spaceSecretFixture();
  try {
    const { database, state } = failingCommitDatabase({
      applicationName: "xmatrix-presentation-commit-recovery-test",
      writePattern: /UPDATE data\.instances SET presentation_json=/u,
    });
    const repo = new PostgresRuntimeRepository(database);
    const input = {
      requestId: randomUUID(), actorUserId: f.ids.owner, spaceId: f.ids.space, instanceId: f.ids.instance,
      status: "busy", presentation: { model: "m" }, expectedVersion: 1, runId: f.ids.run, presenceSequence: 2, at: new Date().toISOString(),
    };
    const written = await repo.recordInstancePresentation(input);
    assert.deepEqual([written.recorded, written.record?.id, state.commits, state.writes], [true, f.ids.instance, 1, 1]);
    assert.deepEqual((await f.client.query("SELECT status, presentation_json->>'presenceVersion' AS pv, presentation_json->>'presenceSequence' AS ps FROM data.instances WHERE instance_id=$1", [f.ids.instance])).rows,
      [{ status: "busy", pv: "1", ps: "2" }]);

    // Rolled-back ordered write proves rollback via monotonic sequence and retries once.
    Object.assign(state, { commits: 0, rollback: true, writes: 0 });
    const retried = await repo.recordInstancePresentation({ ...input, requestId: randomUUID(), presenceSequence: 3, presentation: { model: "m3" } });
    assert.deepEqual([retried.recorded, state.writes], [true, 2]);
    assert.deepEqual((await f.client.query("SELECT presentation_json->>'model' AS model, presentation_json->>'presenceSequence' AS ps FROM data.instances WHERE instance_id=$1", [f.ids.instance])).rows,
      [{ model: "m3", ps: "3" }]);

    // Rolled-back unordered write keeps DatabaseCommitUnknownError without replaying.
    await f.client.query("UPDATE data.instances SET version = version + 1 WHERE instance_id = $1", [f.ids.instance]);
    Object.assign(state, { commits: 0, rollback: true, writes: 0 });
    await assert.rejects(() => repo.recordInstancePresentation({
      requestId: randomUUID(), actorUserId: f.ids.owner, spaceId: f.ids.space, instanceId: f.ids.instance,
      status: "idle", presentation: { model: "m-unordered" }, at: new Date().toISOString(),
    }), DatabaseCommitUnknownError);
    assert.deepEqual([state.commits, state.writes], [1, 1]);
  } finally {
    await f.close();
  }
});

integration("email campaigns, outbox retention, and unbound resource counts (pins, push devices, assistant/shared memory)", async () => {
  // 1. Email campaigns dedupe, unsubscribe, deleted accounts, and internal addresses.
  const fEmail = await isolatedPostgres("email_campaigns", { shard: true });
  const campaigns = new PostgresEmailCampaignRepository(createAuthorityDatabase({ connectionString: fEmail.url.toString(), shardId: "shard-0" }));
  try {
    await fEmail.run("INSERT INTO control.account_deletion_requests(user_id,request_id,state,receipt_hash,committed_at) VALUES('gone',$1,'committed',$2,now())", [randomUUID(), "b".repeat(64)]);
    await campaigns.unsubscribe(randomUUID(), "quiet");
    await campaigns.unsubscribe(randomUUID(), "quiet");
    assert.equal(await campaigns.unsubscribed(randomUUID(), "quiet"), true);
    const people = ["a", "b", "quiet", "gone", "a"];
    const dry = await campaigns.eligible(randomUUID(), "c1", people, false);
    assert.deepEqual([dry.eligible.sort(), dry.skipped], [["a", "b"], { unsubscribed: 1, deleted: 1, alreadySent: 0 }]);
    assert.deepEqual((await campaigns.eligible(randomUUID(), "c1", people, false)).eligible.sort(), ["a", "b"]);
    const [first, second] = await Promise.all([campaigns.eligible(randomUUID(), "c1", people, true), campaigns.eligible(randomUUID(), "c1", people, true)]);
    assert.deepEqual([...first.eligible, ...second.eligible].sort(), ["a", "b"]);
    await campaigns.record(randomUUID(), "c1", "a", "failed");
    const again = await campaigns.eligible(randomUUID(), "c1", people, true);
    assert.deepEqual([again.eligible, again.skipped.alreadySent], [[], 2]);
    assert.deepEqual((await campaigns.eligible(randomUUID(), "c2", ["a"], false)).eligible, ["a"]);
    await campaigns.addInternalAddress(randomUUID(), " Boss@Gmail.com ", "op");
    await campaigns.addInternalAddress(randomUUID(), "boss@gmail.com", "op");
    assert.deepEqual(await campaigns.internalAddresses(randomUUID()), ["boss@gmail.com"]);
    await campaigns.removeInternalAddress(randomUUID(), "BOSS@gmail.com");
    assert.deepEqual(await campaigns.internalAddresses(randomUUID()), []);
  } finally {
    await fEmail.close();
  }

  // 2. Outbox retention skips locked, leased, attempted, recent, and terminal rows.
  const fOut = await isolatedPostgres("outbox_retention");
  const locker = new Client({ connectionString: fOut.url.toString() });
  await locker.connect();
  try {
    for (const [id, status, attempts, lease, created, updated, available] of [
      ["old-a", "pending", 0, false, 36, 36, 36], ["old-b", "pending", 0, false, 36, 36, 36], ["locked", "pending", 0, false, 36, 36, 36],
      ["recent", "pending", 0, false, 1, 1, 1], ["updated", "pending", 0, false, 36, 1, 36], ["future", "pending", 0, false, 36, 36, -1],
      ["attempted", "pending", 1, false, 36, 36, 36], ["leased", "leased", 0, true, 36, 36, 36], ["pending-lease", "pending", 0, true, 36, 36, 36],
      ["failed", "failed", 0, false, 36, 36, 36], ["delivered", "delivered", 1, false, 36, 36, 36],
    ]) {
      await fOut.run(`INSERT INTO data.outbox (outbox_id,space_id,topic,aggregate_kind,aggregate_id,aggregate_sequence,payload_json,status,attempts,lease_until,created_at,updated_at,available_at)
        VALUES ($1,'space','message','message',$1,1,'{}',$2,$3,CASE WHEN $4 THEN now()+interval '1 hour' ELSE NULL END,now()-$5*interval '1 day',now()-$6*interval '1 day',now()-$7*interval '1 day')`,
      [id, status, attempts, lease, created, updated, available]);
    }
    const dry = await runLifecycleMaintenance(fOut.client, parseLifecycleOptions(["--dry-run"]));
    assert.deepEqual([dry.before.retainedOutboxRowsCapped, dry.deletedRetainedOutboxRows], [3, 0]);
    await locker.query("BEGIN; SELECT outbox_id FROM data.outbox WHERE outbox_id='locked' FOR UPDATE");
    const opts = parseLifecycleOptions(["--batch-size=1", "--max-rows=1"]);
    assert.deepEqual([
      (await runLifecycleMaintenance(fOut.client, opts)).deletedRetainedOutboxRows,
      (await runLifecycleMaintenance(fOut.client, opts)).deletedRetainedOutboxRows,
      (await runLifecycleMaintenance(fOut.client, opts)).deletedRetainedOutboxRows,
    ], [1, 1, 0]);
    await locker.query("COMMIT");
    assert.deepEqual([
      (await runLifecycleMaintenance(fOut.client, opts)).deletedRetainedOutboxRows,
      (await runLifecycleMaintenance(fOut.client, opts)).deletedRetainedOutboxRows,
    ], [1, 0]);
    assert.deepEqual((await fOut.run("SELECT outbox_id FROM data.outbox ORDER BY outbox_id")).map((r) => r.outbox_id),
      ["attempted", "delivered", "failed", "future", "leased", "pending-lease", "recent", "updated"]);
  } finally {
    await locker.query("ROLLBACK").catch(() => {});
    await locker.end();
    await fOut.close();
  }

  // 3. Unbounded pins (>200), push devices (>20 & >500 recipients), assistant (>80), and shared memory (>10000).
  const fRes = await spaceSecretFixture();
  const recipients = Array.from({ length: 501 }, (_, n) => `${fRes.ids.owner}:recipient:${n}`);
  try {
    const pinRows = await fRes.client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      SELECT $1||':pin:'||n,$1,'Pin '||n,'pin-'||n,'open',$1||':pin:'||n,1,'{}',now(),now() FROM generate_series(1,1001) n RETURNING channel_id`, [fRes.ids.space]);
    const pins = pinRows.rows.map((r) => r.channel_id);
    const prefs = new PostgresUserPreferenceRepository(fRes.database);
    const ctx = { requestId: randomUUID(), operation: "test.pins", placement: { spaceId: fRes.ids.space, shardId: "shard-0", placementEpoch: 1 } };
    await prefs.updateChannelView(ctx, { commandId: randomUUID(), spaceId: fRes.ids.space, userId: fRes.ids.owner, expectedVersion: 0, pinnedChannelIds: pins, at: new Date().toISOString() });
    assert.deepEqual((await prefs.readChannelView(ctx, fRes.ids.space, fRes.ids.owner)).pinnedChannelIds, pins);
    await assert.rejects(fRes.client.query("UPDATE data.user_space_channel_view_preferences SET pinned_channel_ids_json='{}' WHERE space_id=$1 AND user_id=$2", [fRes.ids.space, fRes.ids.owner]), (e) => e.code === "23514");
    await fRes.client.query("UPDATE data.channels SET mode='closed' WHERE channel_id=$1", [pins.at(-1)]);
    await assert.rejects(prefs.updateChannelView(ctx, { commandId: randomUUID(), spaceId: fRes.ids.space, userId: fRes.ids.owner, expectedVersion: 1, pinnedChannelIds: [...pins].reverse(), at: new Date().toISOString() }), /Channel the user cannot read/u);
    assert.deepEqual((await prefs.readChannelView(ctx, fRes.ids.space, fRes.ids.owner)).pinnedChannelIds, pins.slice(0, -1));

    const devices = new PostgresPushDeviceRepository(fRes.database);
    for (let n = 0; n < 121; n++) await devices.register({ requestId: randomUUID(), userId: fRes.ids.owner, platform: "fcm", token: `${fRes.ids.owner}:token:${n}` });
    assert.equal((await devices.listForUsers({ requestId: randomUUID(), userIds: [fRes.ids.owner] })).length, 121);
    await fRes.client.query("INSERT INTO control.push_devices(device_id,user_id,platform,token) SELECT md5(u)||md5(u),u,'fcm',u FROM unnest($1::text[]) u", [recipients]);
    assert.equal((await devices.listForUsers({ requestId: randomUUID(), userIds: recipients })).length, 501);

    const assistant = new PostgresAssistantMemoryRepository(fRes.database);
    await assistant.update({ commandId: randomUUID(), ownerUserId: fRes.ids.owner, update: { upsertEntries: Array.from({ length: 101 }, (_, n) => ({ id: `entry-${n}`, title: `Entry ${n}`, body: "Keep" })) } });
    assert.equal((await assistant.get({ requestId: randomUUID(), ownerUserId: fRes.ids.owner })).memory.entries.length, 101);
    await fRes.client.query("INSERT INTO data.shared_memory_workspace_entries (owner_user_id,workspace_id,memory_key,value_json,encoded_bytes,version,created_at,updated_at) SELECT $1,$1,'key-'||n,'1',1,1,now(),now() FROM generate_series(1,10000) n", [fRes.ids.owner]);
    await new PostgresSharedMemoryRepository(fRes.database).put({ commandId: randomUUID(), ownerUserId: fRes.ids.owner, key: "one-more", value: 1 });
    assert.equal((await fRes.client.query("SELECT count(*)::int AS n FROM data.shared_memory_workspace_entries WHERE owner_user_id=$1", [fRes.ids.owner])).rows[0].n, 10001);
  } finally {
    await fRes.client.query("DELETE FROM data.channels WHERE space_id=$1 AND channel_id<>$2", [fRes.ids.space, fRes.ids.channel]).catch(() => {});
    await fRes.client.query("DELETE FROM control.push_devices WHERE user_id=$1 OR user_id=ANY($2::text[])", [fRes.ids.owner, recipients]).catch(() => {});
    await fRes.client.query("DELETE FROM data.assistant_memory_snapshots WHERE owner_user_id=$1", [fRes.ids.owner]).catch(() => {});
    await fRes.client.query("DELETE FROM data.shared_memory_workspace_entries WHERE owner_user_id=$1", [fRes.ids.owner]).catch(() => {});
    await fRes.client.query("DELETE FROM control.scoped_control_command_replays WHERE scope_kind='user' AND scope_id=$1", [fRes.ids.owner]).catch(() => {});
    await fRes.database.close?.();
    await fRes.close();
  }
});

integration("participant intake scoping, governance page protection, Space Flow subscriptions, and comment reanchoring", async () => {
  // 1. Participant intake & governance page.
  const unique = randomUUID();
  const [spaceId, govSpaceId] = [`open-${unique}`, `governed-${unique}`];
  const [owner, participant, member] = [`owner-${unique}`, `participant-${unique}`, `member-${unique}`];
  const { client, session } = await connectedAuthority({ shard: true });
  try {
    const spaces = new PostgresSpaceControlRepository(session, "shard-0");
    await spaces.createSpace({ requestId: `sp-${unique}`, commandId: `sp-${unique}`, spaceId, ownerUserId: owner, kind: "workspace", name: "Open project" });
    await client.query("INSERT INTO data.space_members (space_id,user_id,role,version,email,display_name,created_at,updated_at) VALUES ($1,$2,'participant',1,'p@example.test','Participant',now(),now())", [spaceId, participant]);
    const mk = (principal, name, metadata) => spaces.createChannel({
      requestId: `c-${name}`, commandId: `c-${name}-${unique}`, channelId: `${name}-${unique}`, spaceId, name, mode: "open",
      principal: { kind: "user", id: principal }, ...(metadata ? { metadata } : {}),
    });
    await mk(owner, "roadmap");
    await mk(participant, "question", { intakeOf: owner });
    assert.equal((await client.query("SELECT metadata_json FROM data.channels WHERE channel_id=$1", [`question-${unique}`])).rows[0].metadata_json.intakeOf, participant);
    await mk(owner, "spoofed", { intakeOf: participant });
    assert.equal((await client.query("SELECT metadata_json FROM data.channels WHERE channel_id=$1", [`spoofed-${unique}`])).rows[0].metadata_json.intakeOf, undefined);

    const may = (userId, channel) => session.transaction({ requestId: `cap-${channel}-${userId}`, operation: "cap", placement: { spaceId, shardId: "shard-0", placementEpoch: 1 } },
      (tx) => requireChannelCapability(tx, { capability: "message_active_command", channelId: `${channel}-${unique}`, spaceId, principal: { kind: "user", id: userId }, error: (e) => Object.assign(new Error(e.code), e) })).then(() => true, () => false);
    assert.deepEqual([await may(participant, "question"), await may(participant, "roadmap"), await may(owner, "question")], [true, false, true]);

    const catalog = new PostgresChannelCatalogRepository(session, true);
    const list = (userId, view) => catalog.page({ requestId: `list-${view}-${userId}`, spaceId, principal: { kind: "user", id: userId }, view, filter: "all", limit: 50 }).then((p) => p.rows.map((r) => r.channel.name).sort());
    assert.deepEqual([await list(owner, "flat"), await list(owner, "intake"), await list(participant, "flat")],
      [["roadmap", "spoofed"], ["question"], ["question", "roadmap", "spoofed"]]);

    // Governance page edit protection.
    await spaces.createSpace({ requestId: `g-${unique}`, commandId: `g-${unique}`, spaceId: govSpaceId, ownerUserId: owner, kind: "workspace", name: "Governed" });
    await client.query("INSERT INTO data.space_members (space_id,user_id,role,version,email,display_name,created_at,updated_at) VALUES ($1,$2,'member',1,'m@example.test','Member',now(),now())", [govSpaceId, member]);
    const governance = new PostgresGovernanceRepository(session);
    const pages = new PostgresPageRepository(session);
    const rules = (await pages.create({ requestId: randomUUID(), spaceId: govSpaceId, principal: { kind: "user", id: owner, label: "Owner" }, title: "Governance", body: "# Governance\n\nBe kind.\n" })).page;
    await pages.create({ requestId: randomUUID(), spaceId: govSpaceId, principal: { kind: "user", id: owner, label: "Owner" }, title: "Roadmap", body: "# Roadmap\n" });
    assert.deepEqual(await governance.read({ requestId: randomUUID(), spaceId: govSpaceId }), { spaceId: govSpaceId, ownerUserId: owner, openParticipation: false, governancePageId: null });
    await assert.rejects(governance.update({ requestId: randomUUID(), spaceId: govSpaceId, userId: member, openParticipation: true }), (e) => e.code === "governance_maintainers_only");
    const set = await governance.update({ requestId: randomUUID(), spaceId: govSpaceId, userId: owner, openParticipation: true, governancePageId: rules.pageId });
    assert.deepEqual([set.openParticipation, set.governancePageId], [true, rules.pageId]);
    const tree = async (userId) => (await pages.tree({ requestId: randomUUID(), spaceId: govSpaceId, principal: { kind: "user", id: userId, label: userId } })).pages;
    const editable = async (userId) => Object.fromEntries((await tree(userId)).map((p) => [p.title, p.canEdit]));
    assert.deepEqual([await editable(member), await editable(owner)], [{ Governance: false, Roadmap: true }, { Governance: true, Roadmap: true }]);
    assert.deepEqual((await tree(member)).filter((p) => p.governance).map((p) => p.title), ["Governance"]);
    await governance.update({ requestId: randomUUID(), spaceId: govSpaceId, userId: owner, governancePageId: null });
    assert.deepEqual(await editable(member), { Governance: true, Roadmap: true });
    assert.ok((await tree(member)).every((p) => !p.governance));
  } finally {
    await session.close();
    await client.end();
  }

  // 2. Space Flow subscriptions migration (0324), removal, and inline comment candidates.
  const fFlow = await isolatedPostgres("flow_queries", { shard: true });
  try {
    const db = createAuthorityDatabase({ connectionString: fFlow.url.toString(), shardId: "shard-0" });
    const repo = new PostgresSpaceControlRepository(db, "shard-0");
    const apps = new PostgresAppRepository(db);
    const at = "2026-09-01T00:00:00.000Z";
    await seedMessageSpace(fFlow.client, { space: "space", channel: "source", at, members: [{ id: "owner", role: "owner" }], tables: [] });
    await seedMessageSpace(fFlow.client, { space: "other", channel: "foreign", at, members: [{ id: "owner", role: "owner" }], tables: [] });
    const sub = { enabled: true, scope: "open", subscribedAt: at, subscribedByUserId: "owner" };
    await fFlow.run(`INSERT INTO data.channels (space_id,channel_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
      VALUES ('space','feed','Feed','feed','open','feed',1,$1,$2,$2), ('space','private','Private','private','closed','private',1,'{}',$2,$2), ('other','other-feed','Feed','other-feed','open','other-feed',1,$1,$2,$2)`,
    [{ spaceFlowSubscription: sub }, at]);
    const mig0324 = await readFile(new URL("../migrations/0324_expand_space_flow_connector_relations.sql", import.meta.url), "utf8");
    await fFlow.client.query(mig0324);
    await fFlow.client.query(mig0324);

    const query = { requestId: "test", spaceId: "space", limit: 20 };
    assert.deepEqual((await repo.listRecentOpenSpaceFlows({ ...query, excludeChannelId: "feed" })).map((r) => r.channelId), ["source"]);
    assert.deepEqual(await repo.listRecentOpenSpaceFlows({ ...query, excludeChannelId: "source" }), []);
    const routes = (originChannelId) => apps.connectorEventRoutes({ requestId: "routes", connectionId: "space:space", sourceRef: "space:flows", originChannelId, limit: 5 });
    const subscriptions = async () => (await apps.listConnections({ ...query, channelId: "feed", actorUserId: "owner" })).connections.flatMap((c) => c.channelState.subscriptions);
    const current = await subscriptions();
    assert.deepEqual(current.map(({ kind, source, features, updatedAt }) => ({ kind, source, features, updatedAt })),
      [{ kind: "repository", source: "space:flows", features: ["updates"], updatedAt: at }]);
    assert.deepEqual((await routes("source")).map((r) => [r.channelId, r.authorityRootUserId]), [["feed", "owner"]]);
    for (const origin of ["private", "feed", "foreign"]) assert.deepEqual(await routes(origin), []);
    await fFlow.run("UPDATE data.space_members SET role='viewer' WHERE space_id='space' AND user_id='owner'");
    assert.deepEqual(await routes("source"), []);
    await fFlow.run("UPDATE data.space_members SET role='owner' WHERE space_id='space' AND user_id='owner'");

    const principal = { kind: "user", id: "owner" };
    const { relations } = await apps.listRelations({ requestId: "rel", channelId: "feed", principal, limit: 10 });
    await apps.command({ commandId: "unsubscribe", principal, relationId: relations[0].id }, "remove-relation");
    assert.deepEqual([await subscriptions(), await routes("source")], [[], []]);
    assert.deepEqual((await repo.listRecentOpenSpaceFlows({ ...query, excludeChannelId: "source" })).map((r) => r.channelId), ["feed"]);

    const annotations = [{ id: "marker" }];
    await fFlow.run(`INSERT INTO data.messages (space_id,channel_id,message_id,parent_message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,payload_bundle_base64,annotations_json)
      VALUES ('space','source','target',NULL,1,1,'user','owner','message','h','inline','ref',$1,$1,$1,'target','e30=','[]'),
             ('space','source','reply','target',2,1,'user','owner','message','h','inline','ref',$1,$1,$1,'reply','e30=',$2)`,
    [at, JSON.stringify(annotations)]);
    const candidates = await listTargetInlineCommentCandidates(db, { requestId: "anchors", spaceId: "space", channelId: "source", targetMessageId: "target" });
    assert.deepEqual([candidates.map((r) => r.messageId), candidates[0].annotations], [["reply"], annotations]);
  } finally {
    await fFlow.close();
  }
});
