import { postgresDatabase as database, connectionString, integration } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import test from "node:test";

import { Client } from "pg";
import { PAGE_BODY_SAFETY_MAX_BYTES, pageChangedBlocks, pageTitleLine } from "@xmatrix/protocol";
import { createAuthorityDatabase } from "../dist/index.js";

import { dueBriefingReaders, pageBody, PageControlError, PostgresPageRepository, pagePositionBetween, renamedPageBody } from "../dist/page-control.js";
import { describePageConversations } from "../dist/page-conversations.js";
import { keepSectionChanges, walkSectionChanges } from "../dist/page-section-changes.js";
import { keepBlames, walkBlame } from "../dist/page-blame.js";



async function fixture(client, id) {
  const ids = {
    space: `${id}-space`, owner: `${id}-owner`, member: `${id}-member`, viewer: `${id}-viewer`,
    open: `${id}-open`, closed: `${id}-closed`, agent: `${id}-agent`,
  };
  ids.instance = `${ids.open}:1`;
  ids.run = `${ids.instance}#1`;
  await client.query(`INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at)
    VALUES ('shard-0','active','test',now(),now()) ON CONFLICT DO NOTHING`);
  await client.query(`INSERT INTO control.space_placement
    (space_id,shard_id,placement_epoch,state,target_shard_id,plan_class,created_at,updated_at)
    VALUES ($1,'shard-0',1,'active',NULL,'test',now(),now())`, [ids.space]);
  await client.query(`INSERT INTO data.spaces
    (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
    VALUES ($1,$2,'Pages test',$1,1,'{}',now(),now())`, [ids.space, ids.owner]);
  for (const [userId, role] of [[ids.owner, "owner"], [ids.member, "member"], [ids.viewer, "viewer"]]) {
    await client.query(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at)
      VALUES ($1,$2,$3,1,now(),now())`, [ids.space, userId, role]);
  }
  for (const [channelId, mode] of [[ids.open, "open"], [ids.closed, "closed"]]) {
    await client.query(`INSERT INTO data.channels
      (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,
       metadata_json,created_at,updated_at)
      VALUES ($1,$2,$1,$1,$3,$1,1,'{}'::jsonb,now(),now())`, [channelId, ids.space, mode]);
    await client.query(`INSERT INTO control.channel_space_routes
      (channel_id,space_id,shard_id,placement_epoch,entity_version,state,updated_at)
      VALUES ($1,$2,'shard-0',1,1,'active',now())`, [channelId, ids.space]);
  }
  await client.query(`INSERT INTO data.channel_access
    (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at)
    VALUES ($1,$2,'user',$3,1,now(),now())`, [ids.space, ids.closed, ids.owner]);
  await client.query(`INSERT INTO data.runs
    (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
    VALUES ($1,$2,$3,'running',1,'{"executionKey":"execution-1"}',now(),now())`,
  [ids.run, ids.member, ids.open]);
  await client.query(`INSERT INTO data.instances
    (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
    VALUES ($1,$2,$3,1,'online',1,now(),now())`, [ids.instance, ids.run, ids.open]);
  await client.query(`INSERT INTO control.entity_space_routes
    (entity_kind,entity_id,space_id,shard_id,placement_epoch,entity_version,route_version,state,updated_at)
    VALUES ('run',$1,$2,'shard-0',1,1,1,'active',now())`, [ids.run, ids.space]);
  // The Run executes under the member's Space Agent Registration.
  const key = [ids.space, ids.member, ids.machine = `${id}-machine`, "claude"];
  const limits = JSON.stringify({ workspaces: [], models: [], secrets: [], capabilities: [] });
  await client.query(`INSERT INTO data.agent_registrations (owner_user_id,machine_id,harness,version,created_at,updated_at)
    VALUES ($1,$2,$3,1,now(),now())`, key.slice(1));
  await client.query(`INSERT INTO data.space_agent_registrations
    (space_id,owner_user_id,machine_id,harness,display_name,configuration_json,version,created_at,updated_at)
    VALUES ($1,$2,$3,$4,'claude','{}',1,now(),now())`, key);
  await client.query(`INSERT INTO data.space_agent_registration_access
    (space_id,owner_user_id,machine_id,harness,grant_state,grant_revision,grant_limits,
     policy_state,policy_revision,policy_limits,updated_at)
    VALUES ($1,$2,$3,$4,'active',1,$5::jsonb,'enabled',1,$5::jsonb,now())`, [...key, limits]);
  await client.query(`INSERT INTO data.run_agent_registrations
    (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
     grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
    VALUES ($1,$2,$3,$4,$5,$3,'allocation',repeat('a',64),1,1,1,1,$6::jsonb)`, [ids.run, ...key, limits]);
  return ids;
}

/** A second Instance in the open conversation, asleep under its own ended Run. */
async function addSleepingInstance(client, ids) {
  const instance = `${ids.open}:2`;
  const run = `${instance}#1`;
  await client.query(`INSERT INTO data.runs
    (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
    VALUES ($1,$2,$3,'stopped',1,'{}',now() - interval '1 hour',now())`, [run, ids.member, ids.open]);
  await client.query(`INSERT INTO data.instances
    (instance_id,run_id,channel_id,channel_instance_id,status,rest_state,version,created_at,updated_at)
    VALUES ($1,$2,$3,2,'offline','sleeping',1,now() - interval '1 hour',now())`, [instance, run, ids.open]);
  await client.query(`INSERT INTO data.run_agent_registrations
    (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
     grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
    SELECT $1,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id || '-asleep',authorization_digest,
      grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json
    FROM data.run_agent_registrations WHERE run_id=$2`, [run, ids.run]);
}

async function cleanup(client, ids) {
  for (const table of ["space_dreams", "page_briefing_readers", "page_briefings", "page_overview_reads", "page_result_marks", "page_results", "page_reads", "page_co_writing", "page_comments", "page_guests",
    "page_links", "page_unlinks", "page_access", "page_revisions", "pages"]) {
    await client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [ids.space]).catch(() => {});
  }
  await client.query("DELETE FROM control.entity_space_routes WHERE entity_id=$1", [ids.run]).catch(() => {});
  await client.query("DELETE FROM data.run_agent_registrations WHERE run_id=$1 OR run_id=$2",
    [ids.run, `${ids.open}:2#1`]).catch(() => {});
  for (const table of ["space_agent_registration_access", "space_agent_registrations"]) {
    await client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [ids.space]).catch(() => {});
  }
  await client.query("DELETE FROM data.agent_registrations WHERE machine_id=$1", [ids.machine]).catch(() => {});
  await client.query("DELETE FROM data.instances WHERE channel_id=$1", [ids.open]).catch(() => {});
  await client.query("DELETE FROM data.runs WHERE channel_id=$1", [ids.open]).catch(() => {});
  await client.query("DELETE FROM control.channel_space_routes WHERE space_id=$1", [ids.space]).catch(() => {});
  for (const table of ["channel_access", "channels", "space_members", "spaces"]) {
    await client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [ids.space]).catch(() => {});
  }
  await client.query("DELETE FROM control.space_placement WHERE space_id=$1", [ids.space]).catch(() => {});
}

async function pageTest(prefix, observer) {
  assert.ok(connectionString, "XMATRIX_TEST_POSTGRES_URL is required");
  const client = new Client({ connectionString });
  await client.connect();
  try {
    const ids = await fixture(client, `${prefix}-${crypto.randomUUID()}`);
    const authority = observer
      ? createAuthorityDatabase({ connectionString, shardId: "shard-0", observer })
      : database(client);
    const pages = new PostgresPageRepository(authority);
    return { client, ids, pages,
      owner: { kind: "user", id: ids.owner, label: "Owner" },
      member: { kind: "user", id: ids.member, label: "Member" },
      viewer: { kind: "user", id: ids.viewer, label: "Viewer" },
      agent: { kind: "agent", id: ids.instance, label: "claude:1",
        runProof: { runId: ids.run, instanceId: ids.instance, executionKey: "execution-1" } },
    };
  } catch (error) { await client.end(); throw error; }
}

const code = (expected) => (error) => {
  assert.equal(error.code, expected, error.message);
  return true;
};

integration("pages: commits and discussion links accept generated slugs starting with separators", async () => {
  const { client, ids, pages, owner } = await pageTest("page-heading-slugs");
  try {
    const call = (method, input) => pages[method]({ spaceId: ids.space, principal: owner,
      ...input, requestId: crypto.randomUUID() });
    const before = "# Plan\n";
    const { page } = await call("create", { body: before });
    const body = `${before}\n## 🚀 Launch\n\nReady\n\n## _Private\n\nNotes\n\n## ---\n\nRule\n\n## 🚀 Launch\n\nAgain\n`;
    const blockIds = pageChangedBlocks(before, body);
    assert.deepEqual(blockIds, ["plan", "-launch", "_private", "---", "-launch-1"]);
    const result = await call("edit", { pageId: page.pageId, baseRevision: 1, body,
      blockIds, conversationIds: [ids.open] });
    assert.equal(result.page.headRevision, 2);
    const saved = await call("read", { pageId: page.pageId });
    assert.equal(saved.page.body, body);
    const links = (await call("links", { pageId: page.pageId })).links;
    assert.deepEqual(links.map((link) => link.blockId).sort(), [...blockIds].sort());
    const read = await call("read", { pageId: page.pageId, conversationId: ids.open, blockId: "-launch" });
    assert.equal(read.page.headRevision, 2);
    const linked = await call("link", { pageId: page.pageId, conversationId: ids.open,
      blockId: "_private", source: "manual" });
    assert.equal(linked.link.blockId, "_private");

    for (const blockId of ["with space", "a/b", "a?b", "a#b", "🚀", "-".repeat(201)]) {
      await assert.rejects(call("edit", { pageId: page.pageId, baseRevision: 2, body: `${body}\nRejected\n`,
        blockIds: [blockId] }), code("invalid_block_id"));
      await assert.rejects(call("link", { pageId: page.pageId, conversationId: ids.open,
        blockId, source: "manual" }), code("invalid_block_id"));
    }
    assert.equal((await call("read", { pageId: page.pageId })).page.headRevision, 2,
      "invalid block ids cannot write a revision");
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

test("sibling positions always sort strictly between their neighbours", () => {
  let before = null;
  const keys = [];
  for (let i = 0; i < 50; i++) {
    const key = pagePositionBetween(before, null);
    keys.push(key);
    before = key;
  }
  assert.deepEqual([...keys].sort(), keys);
  const middle = pagePositionBetween(keys[3], keys[4]);
  assert.ok(middle > keys[3] && middle < keys[4]);
  // A generated key never ends in the smallest digit, so there is always room before it.
  assert.ok(keys.every((key) => !key.endsWith("0")));
  assert.ok(pagePositionBetween(null, keys[0]) < keys[0]);
});

integration("pages: a summary is written for the page's head revision and stays with the revision it describes", async () => {
  const { client, ids, pages, owner, viewer, agent } = await pageTest("page-summary");
  try {
    const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: crypto.randomUUID() });
    const summaryOf = async () => (await call("tree", { principal: owner })).pages[0].summary;
    const { page } = await call("create", { principal: owner, title: "Plan", body: "# Plan\n" });
    assert.equal(await summaryOf(), null, "a page starts without one");

    const written = await call("setSummary", { principal: agent, pageId: page.pageId, baseRevision: 1,
      summary: "  Ready:\n 41 of 47  " });
    assert.equal(written.summary.text, "Ready: 41 of 47", "it is one line");
    assert.deepEqual(await summaryOf(), written.summary);

    await call("edit", { principal: owner, pageId: page.pageId, baseRevision: 1, body: "# Plan\n\nOne\n" });
    assert.equal((await summaryOf()).revision, 1, "an edit leaves the line with the revision it was written for");
    await assert.rejects(call("setSummary", { principal: agent, pageId: page.pageId, baseRevision: 1, summary: "Late" }),
      code("page_summary_stale"), "a summary of text the page no longer has is refused");
    assert.equal((await call("setSummary", { principal: owner, pageId: page.pageId, baseRevision: 2, summary: "One" }))
      .summary.revision, 2);

    await assert.rejects(call("setSummary", { principal: viewer, pageId: page.pageId, baseRevision: 2, summary: "No" }),
      code("page_edit_forbidden"), "only someone who may edit the page writes its summary");
    for (const summary of ["", "   ", "x".repeat(241)]) {
      await assert.rejects(call("setSummary", { principal: owner, pageId: page.pageId, baseRevision: 2, summary }),
        code("invalid_request"));
    }
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("pages: what a change resulted in is kept with its revision and makes each reader's Overview", async () => {
  const { client, ids, pages, owner, member, agent } = await pageTest("page-results");
  try {
    const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: crypto.randomUUID() });
    const overview = (principal = owner) => call("overview", { principal });
    const { page } = await call("create", { principal: owner, title: "Plan", body: "# Plan\n\n## Status\n\nPlanned\n" });
    const pageId = page.pageId;
    assert.deepEqual(await overview(), { seenAt: null, results: [], handled: [] });
    assert.deepEqual(await call("recordSummary", { pageId, revision: 1, summary: "Planned" }), { recorded: true });
    assert.deepEqual((await overview()).results, [], "a summary alone is no result");

    await call("edit", { principal: owner, pageId, baseRevision: 1, body: "# Plan\n\n## Status\n\nOn beta\n",
      conversationIds: [ids.open] });
    assert.deepEqual(await call("recordSummary", { pageId, revision: 1, summary: "Late",
      result: { kind: "shipped", text: "Late" } }), { recorded: false }, "an answer about a revision the page has left is dropped whole");
    assert.deepEqual((await overview()).results, []);
    for (const result of [{ kind: "none", text: "x" }, { kind: "shipped", text: "  " }, { kind: "shipped", text: "x".repeat(241) }]) {
      await assert.rejects(call("recordSummary", { pageId, revision: 2, summary: "On beta", result }), code("invalid_request"));
    }
    assert.deepEqual(await call("recordSummary", { pageId, revision: 2, summary: "On beta",
      result: { kind: "shipped", text: " Replay\n is on beta " } }), { recorded: true });
    // Reading that revision surfaces the Hub-recorded change result directly on `revisionInfo.result`.
    assert.deepEqual((await call("read", { principal: owner, pageId })).page.revisionInfo.result,
      { kind: "shipped", text: "Replay is on beta" });
    assert.equal((await call("read", { principal: owner, pageId, revision: 1 })).page.revisionInfo.result, undefined);
    // `tree()` carries head revision freshness, authors, and the newest recorded result for the Recent view.
    const treeAtRev2 = (await call("tree", { principal: owner })).pages.find((entry) => entry.pageId === pageId);
    assert.ok(treeAtRev2?.lastEditedAt, "tree exposes head content revision timestamp");
    assert.deepEqual(treeAtRev2?.lastEditedBy?.map((author) => author.id), [ids.owner]);
    assert.deepEqual(
      treeAtRev2?.latestResult ? { ...treeAtRev2.latestResult, createdAt: "" } : null,
      { revision: 2, kind: "shipped", text: "Replay is on beta", block: { id: "status", title: "Status" }, createdAt: "" },
    );
    const [result, ...more] = (await overview()).results;
    assert.deepEqual(more, []);
    assert.deepEqual({ ...result, createdAt: "", authors: result.authors.map((author) => author.id) }, { pageId, title: "Plan",
      revision: 2, kind: "shipped", text: "Replay is on beta", block: { id: "status", title: "Status" }, createdAt: "",
      authors: [ids.owner], conversationIds: [ids.open] }, "it carries the section the change is in and who made it, from where");
    assert.ok(Date.parse(result.createdAt) <= Date.now(), "at the time of the change");

    // How far a person has seen the results is theirs and only moves forward, never past now.
    const past = new Date(Date.parse(result.createdAt) - 60_000).toISOString();
    assert.equal((await call("markOverviewSeen", { principal: owner, through: result.createdAt })).seenAt, result.createdAt);
    assert.equal((await call("markOverviewSeen", { principal: owner, through: past })).seenAt, result.createdAt);
    const capped = (await call("markOverviewSeen", { principal: owner, through: "2999-01-01T00:00:00.000Z" })).seenAt;
    assert.ok(Date.parse(capped) <= Date.now() + 5_000);
    assert.equal((await overview()).seenAt, capped);
    await assert.rejects(call("markOverviewSeen", { principal: owner, through: "soon" }), code("invalid_request"));

    // A result is handled once: checked off, then answered in a conversation, which is kept.
    await call("markResultHandled", { principal: owner, pageId, revision: 2 });
    assert.deepEqual((await overview()).handled.map(({ at: _at, ...mark }) => mark), [{ pageId, revision: 2, conversationId: null }]);
    await call("markResultHandled", { principal: owner, pageId, revision: 2, conversationId: ids.open });
    await call("markResultHandled", { principal: owner, pageId, revision: 2 });
    assert.deepEqual((await overview()).handled.map(({ at: _at, ...mark }) => mark), [{ pageId, revision: 2, conversationId: ids.open }]);
    await assert.rejects(call("markResultHandled", { principal: owner, pageId, revision: 1 }), code("page_result_not_found"));

    // Another reader has the same results and their own place in them; an Agent Run has no Overview.
    const others = await overview(member);
    assert.deepEqual([others.seenAt, others.results.length, others.handled], [null, 1, []]);
    for (const method of ["overview", "markOverviewSeen", "markResultHandled"]) {
      await assert.rejects(call(method, { principal: agent, pageId, revision: 2, through: past }), code("page_overview_human_only"));
    }
    await call("update", { principal: owner, pageId, accessMode: "restricted" });
    assert.deepEqual((await overview(member)).results, [], "a page a reader cannot read gives them no results");
    await assert.rejects(call("markResultHandled", { principal: member, pageId, revision: 2 }), code("page_not_found"));

    // A later summary's result is its own row, newest first; results and marks go with their page.
    await call("edit", { principal: owner, pageId, baseRevision: 2, body: "# Plan\n\n## Status\n\nOn beta\n\n## Risks\n\nLate reviews\n" });
    await call("recordSummary", { pageId, revision: 3, summary: "On beta, one risk", result: { kind: "problem", text: "Reviews are late" } });
    assert.deepEqual((await overview()).results.map((item) => [item.revision, item.kind, item.block?.id]),
      [[3, "problem", "risks"], [2, "shipped", "status"]]);
    await call("remove", { principal: owner, pageId });
    const left = await client.query(`SELECT (SELECT count(*) FROM data.page_results WHERE space_id=$1)::int AS results,
      (SELECT count(*) FROM data.page_result_marks WHERE space_id=$1)::int AS marks`, [ids.space]);
    assert.deepEqual(left.rows[0], { results: 0, marks: 0 });
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("pages: a briefing is written from what changed on the pages its reader may read, and kept by what it was written from", async () => {
  const { client, ids, pages, owner, member, agent } = await pageTest("page-briefing");
  try {
    const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: crypto.randomUUID() });
    const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
    const changed = (principal, from = ago(60), to = ago(-1)) => call("briefingChanges", { principal, from, to });
    assert.deepEqual(await changed(owner), { changes: [], standing: [] }, "nothing changed, nothing to write from");

    const { page: plan } = await call("create", { principal: owner, title: "Plan", body: "# Plan\n\nPlanned\n" });
    const { page: budget } = await call("create", { principal: owner, parentPageId: plan.pageId, title: "Budget", body: "# Budget\n\n100\n" });
    await call("edit", { principal: owner, pageId: plan.pageId, baseRevision: 1, body: "# Plan\n\nOn beta\n" });
    await call("edit", { principal: owner, pageId: plan.pageId, baseRevision: 2, body: "# Plan\n\nOn beta\n\nTwo users\n" });
    await call("recordSummary", { pageId: plan.pageId, revision: 3, summary: "On beta, two users" });
    // The page was made two days ago and changed twice within the hour; its child was made within the hour.
    await client.query("UPDATE data.page_revisions SET created_at=now() - interval '2 days' WHERE space_id=$1 AND page_id=$2 AND revision=1",
      [ids.space, plan.pageId]);

    // Each page's whole stretch is one change: from the revision before it began to its last, the latest change first.
    const { changes, standing } = await changed(owner);
    assert.deepEqual(changes.map((change) => [change.path, change.fromRevision, change.revision, change.before.trim(), change.after.trim()]), [
      [["Plan"], 1, 3, "# Plan\n\nPlanned", "# Plan\n\nOn beta\n\nTwo users"],
      [["Plan", "Budget"], 0, 1, "", "# Budget\n\n100"],
    ]);
    assert.deepEqual(changes.map((change) => change.summary), ["On beta, two users", null]);
    assert.ok(Date.parse(changes[0].at) > Date.parse(changes[1].at) - 60_000);
    assert.deepEqual(standing, [{ path: ["Plan"], summary: "On beta, two users" }], "how the Space stands is its pages' own lines");
    // What a briefing is kept by is the same stretches without their text: asked whenever a briefing is.
    const spans = (principal, from = ago(60), to = ago(-1)) => call("briefingSpans", { principal, from, to });
    assert.deepEqual((await spans(owner)).map((span) => [span.pageId, span.title, span.fromRevision, span.revision, span.at]),
      changes.map((change) => [change.pageId, change.path.at(-1), change.fromRevision, change.revision, change.at]));
    assert.deepEqual(await spans(owner, ago(60 * 24 * 30 - 60), ago(60 * 24 * 29)), []);
    await assert.rejects(spans(owner, ago(0), ago(60)), code("invalid_request"));
    // The widest stretch the Overview tells is a year.
    assert.deepEqual((await changed(owner, ago(60 * 24 * 365), ago(-1))).changes.length, 2);
    // A stretch is a stretch of time: the week holds the page's making too, the future holds nothing.
    assert.deepEqual((await changed(owner, ago(60 * 24 * 3), ago(-1))).changes.map((change) => [change.path.at(-1), change.fromRevision, change.revision]),
      [["Plan", 0, 3], ["Budget", 0, 1]]);
    assert.deepEqual((await changed(owner, ago(60 * 24 * 3), ago(60 * 24))).changes.map((change) => [change.fromRevision, change.revision]), [[0, 1]]);
    for (const [from, to] of [["soon", ago(0)], [ago(0), ago(60)], [ago(60 * 24 * 400), ago(0)]]) {
      await assert.rejects(changed(owner, from, to), code("invalid_request"));
    }
    // A reader is briefed on what they may read, and an Agent Run is briefed on nothing.
    await call("update", { principal: owner, pageId: budget.pageId, accessMode: "restricted" });
    assert.deepEqual((await changed(member)).changes.map((change) => change.path), [["Plan"]]);
    assert.deepEqual((await spans(member)).map((span) => span.title), ["Plan"]);
    await assert.rejects(changed(agent), code("page_overview_human_only"));
    await assert.rejects(spans(agent), code("page_overview_human_only"));

    // It is kept by what it was written from: begun once, written once, and begun again only after it failed.
    const sourceHash = "a".repeat(64);
    // One moment for every end, so stretches of the same length are exactly that long.
    const base = Date.now();
    const at = (minutes) => new Date(base - minutes * 60_000).toISOString();
    const stretch = { readerUserId: ids.owner, from: at(60), to: at(-60) };
    const read = (hash = sourceHash, reader = ids.owner) => call("readBriefing", { ...stretch, sourceHash: hash, readerUserId: reader });
    const briefing = async () => (await read()).briefing;
    const begin = (staleAfterMs = 60_000, hash = sourceHash, retryAfterMs = 600_000) => call("startBriefing", { ...stretch,
      sourceHash: hash, source: [{ pageId: plan.pageId }], staleAfterMs, retryAfterMs });
    assert.deepEqual(await read(), { briefing: null, earlier: null });
    assert.deepEqual(await begin(), { started: true });
    assert.deepEqual(await begin(), { started: false }, "one is being written");
    assert.equal((await briefing()).state, "running");
    assert.deepEqual(await call("recordBriefing", { sourceHash, body: null }), { recorded: true });
    assert.equal((await briefing()).state, "failed");
    assert.deepEqual(await begin(), { started: true }, "one that failed is begun again");
    assert.deepEqual(await begin(0, sourceHash, 0), { started: true }, "and so is one a Machine never answered, once a while has passed");
    assert.deepEqual(await call("recordBriefing", { sourceHash, body: { text: "Two users on beta." } }), { recorded: true });
    assert.deepEqual([(await briefing()).state, (await briefing()).body], ["done", { text: "Two users on beta." }]);
    assert.deepEqual(await begin(0), { started: false }, "one that was written stays");
    assert.deepEqual(await call("recordBriefing", { sourceHash, body: { text: "Late." } }), { recorded: false });
    await assert.rejects(read("nope"), code("invalid_request"));
    // The stretch moves on and is written again from something else: until then its reader has their last one, and
    // nobody else has it.
    const moved = "b".repeat(64);
    assert.deepEqual((await read()).earlier, null, "what is written needs nothing earlier");
    const { earlier: { writtenAt, ...earlier }, ...first } = await read(moved);
    assert.deepEqual({ ...first, earlier }, { briefing: null, earlier: { body: { text: "Two users on beta." }, source: [{ pageId: plan.pageId }] } });
    assert.equal(writtenAt, (await briefing()).writtenAt, "each says when it was written");
    assert.ok(Date.now() - Date.parse(writtenAt) < 60_000);
    assert.deepEqual((await read(moved, ids.member)).earlier, null);
    // The Overview's stretches roll on by the hour: the one before is as long and ends earlier. One of another
    // length, or ending later, is another stretch.
    const readOf = (from, to) => call("readBriefing", { readerUserId: ids.owner, from, to, sourceHash: moved });
    assert.equal((await readOf(at(0), at(-120))).earlier.body.text, "Two users on beta.");
    assert.equal((await readOf(at(0), at(-60))).earlier, null);
    assert.equal((await readOf(at(120), at(0))).earlier, null);
    assert.deepEqual(await begin(60_000, moved), { started: true });
    assert.equal((await read(moved)).earlier.body.text, "Two users on beta.");
    await call("recordBriefing", { sourceHash: moved, body: { text: "Three users on beta." } });
    assert.deepEqual((await read(moved)).earlier, null);
    // A writer that keeps failing is begun twice, then left until a while has passed since.
    const failing = "c".repeat(64);
    for (const expected of [true, true, false, false]) {
      assert.deepEqual(await begin(60_000, failing), { started: expected });
      await call("recordBriefing", { sourceHash: failing, body: null });
    }
    assert.deepEqual(await begin(60_000, failing, 0), { started: true }, "after the while it is begun afresh");
    await call("recordBriefing", { sourceHash: failing, body: null });
    assert.deepEqual(await begin(60_000, failing), { started: true }, "and counted from one again");
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("pages: the Overview's readers are written for when a page changes, each taken once when due", async () => {
  const { client, ids, pages } = await pageTest("page-briefing-readers");
  try {
    const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: crypto.randomUUID() });
    const due = async () => (await dueBriefingReaders(database(client), { requestId: crypto.randomUUID(), shardId: "shard-0", limit: 100 }))
      .filter((reader) => reader.spaceId === ids.space);
    const row = async (userId) => (await client.query(`SELECT time_zone, due_at, due_at - now() AS wait, now() - opened_at AS opened
      FROM data.page_briefing_readers WHERE space_id=$1 AND user_id=$2`, [ids.space, userId])).rows[0];
    const soon = new Date(Date.now() + 5 * 60_000).toISOString();
    const reader = (userId, timeZone) => ({ spaceId: ids.space, userId, timeZone });

    // A change in a Space nobody reads the Overview of makes nobody due.
    await call("briefingsDue", { at: soon });
    assert.deepEqual(await due(), []);
    // Opening the Overview makes a person one of its readers, with where their days begin; it owes them nothing.
    await call("noteBriefingReader", { userId: ids.owner, timeZone: "Asia/Shanghai", behind: false });
    assert.deepEqual([(await row(ids.owner)).time_zone, (await row(ids.owner)).due_at], ["Asia/Shanghai", null]);
    await assert.rejects(call("noteBriefingReader", { userId: ids.owner, timeZone: "x".repeat(65), behind: false }), code("invalid_request"));
    // Asked again a moment later nothing is written; a zone that changed is, and so is one who has become behind.
    await client.query("UPDATE data.page_briefing_readers SET opened_at=now() - interval '5 minutes' WHERE space_id=$1", [ids.space]);
    await call("noteBriefingReader", { userId: ids.owner, timeZone: "Asia/Shanghai", behind: false });
    assert.ok((await row(ids.owner)).opened.minutes >= 4, "the row is left as it was");
    await call("noteBriefingReader", { userId: ids.owner, timeZone: "Europe/Berlin", behind: false });
    assert.deepEqual([(await row(ids.owner)).time_zone, (await row(ids.owner)).opened.minutes ?? 0], ["Europe/Berlin", 0]);
    await call("noteBriefingReader", { userId: ids.member, timeZone: "America/New_York", behind: true });
    assert.deepEqual(await due(), [reader(ids.member, "America/New_York")], "one shown a briefing that is behind is due now");

    // A page changed: every reader who is not yet due becomes due at the time given, and one already due stays so.
    await call("briefingsDue", { at: soon });
    assert.deepEqual([(await row(ids.owner)).due_at.toISOString(), (await row(ids.member)).wait.minutes ?? 0], [soon, 0]);
    assert.deepEqual(await due(), [reader(ids.member, "America/New_York")], "who is due later is not due yet");
    // Taken, a reader is no longer due, and nobody takes them twice; a change made meanwhile makes them due again.
    assert.deepEqual(await call("takeBriefingReader", { userId: ids.member }), reader(ids.member, "America/New_York"));
    assert.equal(await call("takeBriefingReader", { userId: ids.member }), null);
    assert.equal(await call("takeBriefingReader", { userId: ids.owner }), null, "one due later is not taken");
    assert.deepEqual(await due(), []);
    await call("briefingsDue", { at: soon });
    assert.equal((await row(ids.member)).due_at.toISOString(), soon);
    // Their briefings are looked at again at a time: the sooner of it and when they were already due.
    const sooner = new Date(Date.now() + 60_000).toISOString(), later = new Date(Date.now() + 3_600_000).toISOString();
    await call("briefingReaderDueAt", { userId: ids.member, at: later });
    assert.equal((await row(ids.member)).due_at.toISOString(), soon);
    await call("briefingReaderDueAt", { userId: ids.member, at: sooner });
    assert.equal((await row(ids.member)).due_at.toISOString(), sooner);
    await client.query("UPDATE data.page_briefing_readers SET due_at=NULL WHERE space_id=$1 AND user_id=$2", [ids.space, ids.member]);
    await call("briefingReaderDueAt", { userId: ids.member, at: later });
    assert.equal((await row(ids.member)).due_at.toISOString(), later);

    // The longest due comes first. One who has not opened the Overview for the week it covers is no longer written
    // for: a change does not make them due, and if they were, they are taken and left until they open it again.
    await client.query(`UPDATE data.page_briefing_readers SET due_at=now() - (CASE WHEN user_id=$2 THEN interval '2 minutes'
      ELSE interval '1 minute' END) WHERE space_id=$1`, [ids.space, ids.owner]);
    assert.deepEqual(await due(), [reader(ids.owner, "Europe/Berlin"), reader(ids.member, "America/New_York")]);
    await client.query("UPDATE data.page_briefing_readers SET opened_at=now() - interval '8 days' WHERE space_id=$1 AND user_id=$2",
      [ids.space, ids.owner]);
    assert.equal(await call("takeBriefingReader", { userId: ids.owner }), null);
    assert.equal((await row(ids.owner)).due_at, null);
    await call("briefingsDue", { at: soon });
    assert.equal((await row(ids.owner)).due_at, null);
    await call("noteBriefingReader", { userId: ids.owner, timeZone: "Europe/Berlin", behind: true });
    assert.equal((await row(ids.owner)).wait.minutes ?? 0, 0, "opening it again, behind, they are due at once");
    // A Space whose placement is not settled is left for the pass that finds it settled.
    assert.equal((await due()).length, 2);
    await client.query("UPDATE control.space_placement SET state='blocked' WHERE space_id=$1", [ids.space]);
    assert.deepEqual(await due(), []);
  } finally {
    await client.query("UPDATE control.space_placement SET state='active' WHERE space_id=$1", [ids.space]).catch(() => {});
    await cleanup(client, ids);
    await client.end();
  }
});

integration("pages: how far a person has read a page is theirs, only moves forward and goes with the page", async () => {
  const { client, ids, pages, owner, viewer, agent } = await pageTest("page-reads");
  try {
    const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: crypto.randomUUID() });
    const { page } = await call("create", { principal: owner, title: "Plan", body: "# Plan\n" });
    for (const body of ["# Plan\n\nOne\n", "# Plan\n\nTwo\n"]) {
      const { page: head } = await call("read", { principal: owner, pageId: page.pageId });
      await call("edit", { principal: owner, pageId: page.pageId, baseRevision: head.headRevision, body });
    }

    assert.deepEqual(await call("readState", { principal: viewer, pageId: page.pageId }), { revision: null },
      "nobody has read it before they open it");
    assert.deepEqual(await call("markRead", { principal: viewer, pageId: page.pageId, revision: 2 }), { revision: 2 });
    assert.deepEqual(await call("markRead", { principal: viewer, pageId: page.pageId, revision: 1 }), { revision: 2 },
      "it never moves back");
    assert.deepEqual(await call("markRead", { principal: viewer, pageId: page.pageId, revision: 99 }), { revision: 3 },
      "nor past the page's head");
    assert.deepEqual(await call("readState", { principal: owner, pageId: page.pageId }), { revision: null },
      "each person has their own");
    await call("markRead", { principal: owner, pageId: page.pageId, revision: 3 });
    assert.deepEqual(await call("readState", { principal: owner, pageId: page.pageId }), { revision: 3 });
    await call("markRead", { principal: owner, pageId: page.pageId, revision: 2 });
    const readIn = async (principal) => (await call("tree", { principal })).pages[0].readRevision;
    assert.deepEqual([await readIn(viewer), await readIn(owner), await readIn(agent)], [3, 3, null],
      "the tree carries how far its reader has read each page; a Run has read nothing");
    await assert.rejects(call("readState", { principal: agent, pageId: page.pageId }), code("page_read_state_human_only"));
    await assert.rejects(call("markRead", { principal: agent, pageId: page.pageId, revision: 1 }),
      code("page_read_state_human_only"));
    await assert.rejects(call("markRead", { principal: { kind: "user", id: "stranger" }, pageId: page.pageId, revision: 1 }),
      code("space_not_found"), "only someone who can read the page has read it");

    await call("remove", { principal: owner, pageId: page.pageId });
    const { rows } = await client.query("SELECT 1 FROM data.page_reads WHERE space_id=$1", [ids.space]);
    assert.equal(rows.length, 0, "removing the page removes how far anyone read it");
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("co-writing: a person starts it from a linked conversation, and the Agent's edits go straight in", async () => {
  const { client, ids, pages, owner, member, viewer, agent } = await pageTest("co-writing");
  try {
    const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: crypto.randomUUID() });
    const { page } = await call("create", { principal: owner, title: "Plan", body: "# Plan\n\nOne\n" });
    const pageId = page.pageId;
    await assert.rejects(call("startCoWriting", { principal: member, pageId, conversationId: ids.open }),
      code("page_link_not_found"), "only a conversation linked to the page co-writes it");
    await call("link", { principal: member, conversationId: ids.open, pageId, source: "manual" });
    await assert.rejects(call("startCoWriting", { principal: agent, pageId, conversationId: ids.open }),
      code("page_co_writing_human_only"));
    await assert.rejects(call("startCoWriting", { principal: viewer, pageId, conversationId: ids.open }),
      code("page_edit_forbidden"), "a person who cannot edit the page cannot write it with an Agent");
    await call("startCoWriting", { principal: member, pageId, conversationId: ids.open });

    // The Agent writes beside the person: its edit from that conversation is the page's next revision.
    const edited = await call("edit", { principal: agent, pageId, baseRevision: 1,
      body: "# Plan\n\nOne and two\n", conversationIds: [ids.open] });
    assert.equal(edited.revision.kind, "edit");
    assert.equal(edited.page.headRevision, 2);

    // A page that takes Agent edits as suggestions still does; a person reviews them.
    await call("update", { principal: owner, pageId, agentSuggestOnly: true });
    const suggested = await call("edit", { principal: agent, pageId, baseRevision: 2,
      body: "# Plan\n\nOne and two, maybe three\n", conversationIds: [ids.open] });
    assert.equal(suggested.revision.kind, "suggestion");
    assert.equal(suggested.page.headRevision, 2);
    const waiting = async () => (await call("suggestions", { principal: viewer, pageId })).suggestions
      .map((revision) => [revision.revision, revision.basedOnRevision]);
    assert.deepEqual(await waiting(), [[3, 2]]);
    await assert.rejects(call("reviewSuggestions", { principal: agent, pageId, through: 3 }),
      code("page_suggestion_review_human_only"));
    assert.deepEqual(await call("reviewSuggestions", { principal: member, pageId, through: 99 }), { reviewedThrough: 3 },
      "a review never runs past the page's last revision");
    assert.deepEqual(await waiting(), []);
    assert.deepEqual(await call("endCoWriting", { principal: member, pageId, conversationId: ids.open }), { ended: true });
    assert.equal((await client.query("SELECT stopped FROM data.page_co_writing WHERE space_id=$1 AND conversation_id=$2",
      [ids.space, ids.open])).rows[0].stopped, true);
    assert.deepEqual(await call("coWritersToWake", { pageId }), [], "a stop is not woken by typing");
    // An end from before stops were recorded, as the old leave timer wrote them.
    await client.query("UPDATE data.page_co_writing SET stopped=NULL, ended_at=now() WHERE space_id=$1 AND conversation_id=$2",
      [ids.space, ids.open]);
    assert.deepEqual((await call("coWritersToWake", { pageId })).map((row) => row.conversationId), [ids.open]);
    assert.deepEqual(await call("reopenCoWriting", { pageId, conversationId: ids.open }), { reopened: true });
    assert.equal((await client.query("SELECT ended_at FROM data.page_co_writing WHERE space_id=$1 AND conversation_id=$2",
      [ids.space, ids.open])).rows[0].ended_at, null);

    await call("remove", { principal: owner, pageId });
    const { rows } = await client.query("SELECT 1 FROM data.page_co_writing WHERE space_id=$1", [ids.space]);
    assert.equal(rows.length, 0, "removing the page removes its co-writing");
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

// Exploratory reads never implicitly link pages into a conversation; only edits, citations,
// and explicit links attach a page, and unlinking keeps it out until someone links it again.
integration("unlinking a page from a conversation keeps it out until someone links it again", async () => {
  const { client, ids, pages, owner, member, agent } = await pageTest("page-unlink");
  try {
    const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: crypto.randomUUID() });
    const linked = async () => (await pages.conversationPages({ requestId: crypto.randomUUID(),
      conversationId: ids.open, principal: member })).pages.map((page) => page.pageId);
    const { page } = await call("create", { principal: owner, title: "Plan", body: "# Plan\n\n## Status\n\nOne\n" });
    const pageId = page.pageId;
    // Exploratory read records cursor trail without polluting data.page_links or launch context.
    await call("read", { principal: agent, pageId, conversationId: ids.open, blockId: "status" });
    assert.deepEqual(await linked(), [], "reading alone must not implicitly link a page into the conversation");
    await call("link", { principal: member, conversationId: ids.open, pageId, source: "manual" });
    await call("startCoWriting", { principal: member, pageId, conversationId: ids.open });
    assert.deepEqual(await linked(), [pageId]);
    // Reading an unrelated background page does not attach it to conversationPages.
    const { page: looked } = await call("create", { principal: owner, title: "Background", body: "# Background\n" });
    await call("read", { principal: agent, pageId: looked.pageId, conversationId: ids.open });
    const afterRead = await pages.conversationPages({ requestId: crypto.randomUUID(), conversationId: ids.open, principal: member });
    assert.deepEqual(afterRead.pages.map((item) => item.pageId), [pageId]);
    assert.deepEqual(afterRead.readOnlyPageIds, []);
    await call("remove", { principal: owner, pageId: looked.pageId });

    assert.deepEqual(await call("unlinkPage", { principal: member, pageId, conversationId: ids.open }), { removed: 1 },
      "every link between the page and the conversation goes");
    assert.deepEqual(await linked(), []);
    assert.deepEqual(await call("coWritersToWake", { pageId }), [], "typing on the page no longer wakes its Agent");

    await call("read", { principal: agent, pageId, conversationId: ids.open });
    await call("edit", { principal: agent, pageId, baseRevision: 1, body: "# Plan\n\n## Status\n\nTwo\n",
      conversationIds: [ids.open], blockIds: ["status"] });
    assert.deepEqual(await pages.linkReferences({ requestId: crypto.randomUUID(), conversationId: ids.open,
      principal: agent, pageIds: [pageId] }), { linked: [] });
    assert.deepEqual(await linked(), [], "reading, editing or mentioning it there does not link it again");

    await call("link", { principal: member, conversationId: ids.open, pageId, source: "manual" });
    assert.deepEqual(await linked(), [pageId], "an explicit link brings it back");
    await call("read", { principal: agent, pageId, conversationId: ids.open, blockId: "status" });
    assert.equal((await call("links", { principal: member, conversationId: ids.open })).links.length, 1,
      "reading still does not add extra implicit links");
    await call("edit", { principal: agent, pageId, baseRevision: 2, body: "# Plan\n\n## Status\n\nThree\n",
      conversationIds: [ids.open], blockIds: ["status"] });
    const statusLink = (await call("links", { principal: member, conversationId: ids.open })).links
      .find((link) => link.pageId === pageId && link.blockId === "status");
    assert.equal(statusLink?.source, "edit", "editing a section records an edit link");

    await assert.rejects(call("unlinkPage", { principal: member, pageId, conversationId: ids.closed }),
      code("channel_not_found"), "only someone in the conversation unlinks a page from it");
    await call("unlinkPage", { principal: agent, pageId, conversationId: ids.open });
    await call("remove", { principal: owner, pageId });
    assert.equal((await client.query("SELECT 1 FROM data.page_unlinks WHERE space_id=$1", [ids.space])).rows.length, 0,
      "removing the page removes its unlinks");
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("pages: recent changes are the readable pages that changed last, each with its section and what it added", async () => {
  const { client, ids, pages, owner, member } = await pageTest("page-recent");
  try {
    const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: crypto.randomUUID() });
    const { page: plan } = await call("create", { principal: owner, title: "Plan", body: "# Plan\n\n## Goals\n- ship\n" });
    const { page: notes } = await call("create", { principal: owner, title: "Notes", body: "Hello\n" });
    await call("create", { principal: owner, title: "Finance", accessMode: "restricted" });
    await call("edit", { principal: owner, pageId: plan.pageId, baseRevision: 1,
      body: "# Plan\n\n## Goals\n- ship\n- **Sentry** native install [passed](https://example.com)\n" });
    const shown = (changes) => changes.map((change) => [change.title, change.block?.id ?? null, change.gist, change.created]);

    assert.deepEqual(shown((await call("recentChanges", { principal: member })).changes), [
      ["Plan", "goals", "Sentry native install passed", false],
      ["Notes", null, null, true],
    ], "newest first; a restricted page is not among a member's changes");
    assert.deepEqual(shown((await call("recentChanges", { principal: owner })).changes).map(([title]) => title),
      ["Plan", "Finance", "Notes"]);
    const [latest] = (await call("recentChanges", { principal: owner, limit: 1 })).changes;
    assert.equal(latest.revision, 2);
    assert.equal(latest.block.title, "Goals");
    assert.deepEqual(latest.authors.map((author) => author.id), [ids.owner]);

    const { page: styled } = await call("create", { principal: owner, title: "Styled",
      body: "## Goals\n* ship\n\n## Next\nIdle\n" });
    await call("edit", { principal: owner, pageId: styled.pageId, baseRevision: 1,
      body: "# Styled\n\n## Goals\n\n- ship\n\n## Next\n\nlaunch\n" });
    assert.deepEqual(shown((await call("recentChanges", { principal: owner, limit: 1 })).changes),
      [["Styled", "next", "launch", false]], "the gist is what the edit added, not the markdown style the page was created in");

    await call("edit", { principal: member, pageId: notes.pageId, baseRevision: 1, body: "# Notes\n" });
    assert.deepEqual(shown((await call("recentChanges", { principal: member, limit: 1 })).changes),
      [["Notes", "notes", null, false]], "a change that only removed text has no gist");
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("pages: search reads titles and section text, and skips pages the reader cannot open", async () => {
  const { client, ids, pages, owner, member } = await pageTest("page-search");
  try {
    const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: crypto.randomUUID() });
    await call("create", { principal: owner, title: "Plan", body: "# Plan\n\n## Goals\nship the ledger\n" });
    await call("create", { principal: owner, title: "Finance", body: "# Finance\nsecret ledger\n", accessMode: "restricted" });
    await call("create", { principal: owner, title: "Notes", body: "nothing\n" });
    const shown = (results) => results.map((hit) => [hit.title, hit.field, hit.blockId]).sort();

    assert.deepEqual(shown((await call("search", { principal: member, query: "LEDGER" })).results), [
      ["Plan", "body", "goals"],
    ]);
    assert.deepEqual(shown((await call("search", { principal: owner, query: "ledger" })).results), [
      ["Finance", "body", "finance"],
      ["Plan", "body", "goals"],
    ]);
    assert.deepEqual(shown((await call("search", { principal: member, query: "notes" })).results), [
      ["Notes", "title", ""],
    ]);
    assert.deepEqual((await call("search", { principal: member, query: "finance" })).results, []);
    // Words that are apart find the page that holds them all, at the section holding the most of them;
    // a page holding the query as typed comes first.
    await call("create", { principal: owner, title: "Roadmap",
      body: "# Roadmap\n\n## Now\nthe ledger is late\n\n## Next\nwe ship in May, ledger first\n" });
    assert.deepEqual((await call("search", { principal: member, query: "ledger  SHIP" })).results
      .map((hit) => [hit.title, hit.blockId]), [["Roadmap", "next"], ["Plan", "goals"]]);
    assert.deepEqual((await call("search", { principal: member, query: "ship the ledger" })).results
      .map((hit) => [hit.title, hit.blockId]), [["Plan", "goals"], ["Roadmap", "now"]]);
    assert.deepEqual((await call("search", { principal: member, query: "ledger absent" })).results, []);
    await assert.rejects(call("search", { principal: member, query: "  " }), code("invalid_request"));
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("pages: members co-edit with a freshness gate, structure is human, access is inherited", async () => {
  const { client, ids, pages, owner, member, viewer, agent } = await pageTest("pages");
  try {
    const r = () => crypto.randomUUID();
    const base = { requestId: "", spaceId: ids.space };
    const call = (method, input) => pages[method]({ ...base, ...input, requestId: r() });

    const { page: company } = await call("create", { principal: owner, title: "Company", body: "# Company\n\nStatus: new\n" });
    await assert.rejects(call("create", { principal: member, title: "Second root" }), code("page_root_admin_only"),
      "only owners and admins add top-level pages once one exists");
    const { page: project } = await call("create", { principal: member, parentPageId: company.pageId, title: "Project" });
    await assert.rejects(call("create", { principal: viewer, parentPageId: company.pageId, title: "Nope" }),
      code("page_edit_forbidden"));
    const { page: agentPage } = await call("create", { principal: agent, parentPageId: company.pageId, title: "Agent page" });
    assert.equal(agentPage.parentPageId, company.pageId, "an Agent adds pages as its owner may");
    assert.equal((await call("remove", { principal: agent, pageId: agentPage.pageId })).removed, true,
      "and removes them");

    const read = await call("read", { principal: viewer, pageId: project.pageId });
    assert.equal(read.page.canEdit, false);
    assert.equal(read.page.body, "# Project\n");

    const first = await call("edit", { principal: member, pageId: project.pageId, baseRevision: 1,
      body: "# Project\n\n## Status\n\nIn progress\n" });
    assert.equal(first.revision.revision, 2);
    const stale = await call("edit", { principal: owner, pageId: project.pageId, baseRevision: 1,
      body: "# Project\n\nOverwrite\n" }).then(() => null, (error) => error);
    assert.equal(stale.code, "page_revision_conflict");
    assert.equal(stale.detail.headRevision, 2);
    assert.match(stale.detail.body, /In progress/u, "a stale edit gets the current head to rebase on");
    await assert.rejects(call("edit", { principal: viewer, pageId: project.pageId, baseRevision: 2, body: "x" }),
      code("page_edit_forbidden"));

    // An Agent edits with its owner's access and links the page to its conversation.
    const agentEdit = await call("edit", { principal: agent, pageId: project.pageId, baseRevision: 2,
      body: "# Project\n\n## Status\n\nShipped\n", conversationIds: [ids.open], blockIds: ["status"] });
    assert.equal(agentEdit.revision.kind, "edit");
    assert.deepEqual(agentEdit.revision.authors.map((author) => [author.kind, author.ownerUserId]),
      [["agent", ids.member]]);
    const links = await call("links", { principal: owner, pageId: project.pageId });
    assert.deepEqual(links.links.map((link) => [link.conversationId, link.blockId, link.source]),
      [[ids.open, "status", "edit"]]);
    await assert.rejects(call("edit", { principal: agent, pageId: project.pageId, baseRevision: 3,
      body: "x", conversationIds: [ids.closed] }), (error) => error.status === 404,
    "an Agent cannot link a conversation its owner cannot read");

    // Suggest-only: the Agent's edit waits for a human.
    await call("update", { principal: owner, pageId: project.pageId, agentSuggestOnly: true });
    const suggestion = await call("edit", { principal: agent, pageId: project.pageId, baseRevision: 1,
      body: "# Project\n\n## Status\n\nSuggested\n" });
    assert.equal(suggestion.revision.kind, "suggestion");
    assert.equal(suggestion.page.headRevision, 3, "a suggestion never becomes the head by itself");
    await assert.rejects(call("promote", { principal: agent, pageId: project.pageId,
      revision: suggestion.revision.revision, baseRevision: 3 }), code("page_suggest_only"),
    "on a suggest-only page a person accepts the Agent's suggestion");
    const accepted = await call("promote", { principal: member, pageId: project.pageId,
      revision: suggestion.revision.revision, baseRevision: 3 });
    assert.equal(accepted.revision.kind, "accepted");
    assert.deepEqual(accepted.revision.authors.map((author) => author.kind).sort(), ["agent", "user"],
      "accepting keeps the Agent as a co-author");
    const history = await call("history", { principal: viewer, pageId: project.pageId });
    assert.deepEqual(history.revisions.map((rev) => rev.kind), ["accepted", "suggestion", "edit", "edit", "edit"]);

    // Restricted pages and inheritance.
    const { page: finance } = await call("create", { principal: owner, parentPageId: company.pageId,
      title: "Finance", accessMode: "restricted" });
    const { page: payroll } = await call("create", { principal: owner, parentPageId: finance.pageId, title: "Payroll" });
    const memberTree = await call("tree", { principal: member });
    assert.deepEqual(memberTree.pages.map((page) => page.title).sort(), ["Company", "Project"],
      "a restricted page and its descendants are invisible without a grant");
    await assert.rejects(call("update", { principal: member, pageId: project.pageId, accessMode: "restricted" }),
      code("page_access_admin_only"));
    await call("update", { principal: owner, pageId: finance.pageId, access: [{ userId: ids.member, access: "read" }] });
    const granted = await call("read", { principal: member, pageId: payroll.pageId });
    assert.equal(granted.page.canEdit, false, "descendants inherit the nearest restriction");
    await assert.rejects(call("edit", { principal: agent, pageId: payroll.pageId, baseRevision: 1, body: "x" }),
      code("page_edit_forbidden"), "an Agent has no more access than its owner");

    // Structure rules.
    await assert.rejects(call("update", { principal: owner, pageId: company.pageId, parentPageId: payroll.pageId }),
      code("page_move_cycle"));
    await assert.rejects(call("remove", { principal: owner, pageId: finance.pageId }), code("page_has_children"));
    await call("update", { principal: owner, pageId: payroll.pageId, parentPageId: company.pageId, afterPageId: project.pageId });
    const ordered = (await call("tree", { principal: owner })).pages
      .filter((page) => page.parentPageId === company.pageId).map((page) => page.title);
    assert.equal(ordered.indexOf("Payroll"), ordered.indexOf("Project") + 1, "afterPageId places a page right after its sibling");
    await call("update", { principal: owner, pageId: payroll.pageId, parentPageId: company.pageId, beforePageId: project.pageId });
    const leading = (await call("tree", { principal: owner })).pages
      .filter((page) => page.parentPageId === company.pageId).map((page) => page.title);
    assert.equal(leading.indexOf("Payroll") + 1, leading.indexOf("Project"), "beforePageId places a page immediately before its sibling");
    await assert.rejects(call("update", { principal: owner, pageId: payroll.pageId, beforePageId: project.pageId, afterPageId: project.pageId }),
      code("invalid_request"));

    // Purge redacts every revision in place.
    await call("edit", { principal: owner, pageId: project.pageId, baseRevision: accepted.page.headRevision,
      body: "# Project\n\ntoken sk-live-secret\n" });
    await assert.rejects(call("purge", { principal: member, pageId: project.pageId, needle: "sk-live-secret" }),
      code("page_purge_admin_only"));
    const purged = await call("purge", { principal: owner, pageId: project.pageId, needle: "sk-live-secret" });
    assert.equal(purged.redactedRevisions, 1);
    const clean = await call("read", { principal: owner, pageId: project.pageId });
    assert.doesNotMatch(clean.page.body, /sk-live-secret/u);

    // A message's page references link the pages its author may read, and nothing else.
    const referenced = await pages.linkReferences({ requestId: r(), conversationId: ids.open, principal: member,
      pageIds: [project.pageId, finance.pageId, crypto.randomUUID()] });
    assert.deepEqual(referenced.linked.sort(), [project.pageId, finance.pageId].sort(),
      "an unknown page id is ignored");
    const viewerReferenced = await pages.linkReferences({ requestId: r(), conversationId: ids.open, principal: viewer,
      pageIds: [finance.pageId] });
    assert.deepEqual(viewerReferenced.linked, [], "a page the author cannot read is never linked");
    const conversationLinks = await call("links", { principal: member, conversationId: ids.open });
    assert.ok(conversationLinks.links.some((link) => link.pageId === project.pageId));
    // A Run's mirror gets the same pages, whole at their heads, in one call; a reader sees only the pages
    // they may read, and a conversation they cannot read is refused.
    const mirrored = async (principal) => {
      const { spaceId, pages: documents } = await pages.conversationPages({ requestId: r(), conversationId: ids.open,
        principal });
      assert.equal(spaceId, ids.space);
      const pageIds = [...new Set((await call("links", { principal, conversationId: ids.open })).links
        .map((link) => link.pageId))];
      assert.deepEqual(documents.map((document) => document.pageId), pageIds, "most recently linked first");
      for (const document of documents) {
        assert.deepEqual(document, (await call("read", { principal, pageId: document.pageId })).page);
      }
      return documents.map((document) => document.title).sort();
    };
    assert.deepEqual(await mirrored(member), ["Finance", "Project"]);
    assert.deepEqual(await mirrored(viewer), ["Project"]);
    await assert.rejects(pages.conversationPages({ requestId: r(), conversationId: ids.closed, principal: viewer }),
      (error) => error.status === 403 || error.status === 404);

    assert.equal(await pages.exists({ requestId: r(), spaceId: ids.space, pageId: payroll.pageId }), true);
    const removed = await call("remove", { principal: owner, pageId: payroll.pageId });
    assert.equal(removed.removed, true);
    assert.equal(await pages.exists({ requestId: r(), spaceId: ids.space, pageId: payroll.pageId }), false);
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

/** Makes pages as an owner, each saying how it stands. */
const pageMaker = (pages, ids, owner) => (title, extra = {}) => pages.create({ requestId: crypto.randomUUID(),
  spaceId: ids.space, principal: owner, title, body: `# ${title}\n\nHow it stands.\n`, ...extra });

integration("public pages: an owner publishes a page every member reads, and anyone reads it until it is taken down", async () => {
  const { client, ids, pages, owner, member } = await pageTest("public");
  try {
    const r = () => crypto.randomUUID();
    const create = pageMaker(pages, ids, owner);
    const roadmap = (await create("Roadmap")).page;
    const q4 = (await create("Q4", { parentPageId: roadmap.pageId })).page;
    const draft = (await create("Draft", { parentPageId: roadmap.pageId })).page;
    const finance = (await create("Finance", { accessMode: "restricted" })).page;
    const budget = (await create("Budget", { parentPageId: finance.pageId })).page;
    const openToSpace = pageId => pages.isOpenToSpace({ requestId: r(), spaceId: ids.space, principal: owner, pageId });
    assert.equal(await openToSpace(q4.pageId), true);
    assert.equal(await openToSpace(finance.pageId), false);
    assert.equal(await openToSpace(budget.pageId), false, "even an owner's voice task must not expose a restricted subtree");
    const publish = (principal, pageId, published = true) => pages.publish({ requestId: r(), spaceId: ids.space,
      pageId, principal, published });
    const read = (pageId) => pages.publicRead({ requestId: r(), spaceId: ids.space, pageId });

    await assert.rejects(read(roadmap.pageId), code("page_not_found"), "nothing is public until published");
    await assert.rejects(publish(member, roadmap.pageId), code("page_publish_admin_only"));
    await assert.rejects(publish(owner, finance.pageId), code("page_not_publishable"));
    await assert.rejects(publish(owner, budget.pageId), code("page_not_publishable"),
      "a page below a restricted page is not open to every member either");

    const published = await publish(owner, roadmap.pageId);
    assert.equal(typeof published.page.publishedAt, "string");
    assert.match(published.page.publicId ?? "", /^[a-z0-9]{12}$/u);
    assert.equal(published.page.publicSlug, "roadmap");
    const q4Published = await publish(owner, q4.pageId);
    assert.match(q4Published.page.publicId ?? "", /^[a-z0-9]{12}$/u);
    assert.equal(q4Published.page.publicSlug, "q4");

    const { page } = await read(roadmap.pageId);
    assert.equal(page.title, "Roadmap");
    assert.equal(page.spaceName, "Pages test");
    assert.equal(page.body, "# Roadmap\n\nHow it stands.\n");
    assert.equal(page.publicId, published.page.publicId);
    assert.equal(page.publicSlug, "roadmap");
    assert.deepEqual(page.authors, [{ kind: "user", label: "Owner" }]);
    assert.deepEqual(
      page.children,
      [{ pageId: q4.pageId, title: "Q4", publicId: q4Published.page.publicId, publicSlug: "q4" }],
      "only published children are listed",
    );
    await assert.rejects(read(draft.pageId), code("page_not_found"));

    // Short-ID public resolution, identical GET/HEAD ETags, and optional custom slug validation.
    const byId = await pages.publicReadByPublicId({ requestId: r(), publicId: published.page.publicId });
    const head1 = await pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId });
    assert.equal(byId.page.pageId, roadmap.pageId);
    assert.equal(head1.etag, byId.etag, "HEAD and GET must compute identical strong ETags");
    assert.equal(head1.canonicalSegment, `roadmap-${published.page.publicId}`);
    assert.equal(byId.canonicalSegment, head1.canonicalSegment);

    // Editing the page body immediately invalidates both GET and HEAD ETags.
    await pages.edit({
      requestId: r(), spaceId: ids.space, pageId: roadmap.pageId, principal: owner,
      baseRevision: byId.page.headRevision, body: "# Roadmap\n\nUpdated body.\n",
    });
    const byIdEdited = await pages.publicReadByPublicId({ requestId: r(), publicId: published.page.publicId });
    const headEdited = await pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId });
    assert.notEqual(headEdited.etag, head1.etag, "body edit must change ETag immediately");
    assert.equal(headEdited.etag, byIdEdited.etag);

    // Publishing/unpublishing a direct child changes the parent ETag immediately.
    await publish(owner, q4.pageId, false);
    const headChildHidden = await pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId });
    const byIdChildHidden = await pages.publicReadByPublicId({ requestId: r(), publicId: published.page.publicId });
    assert.notEqual(headChildHidden.etag, headEdited.etag, "hiding a published child must change parent ETag");
    assert.equal(headChildHidden.etag, byIdChildHidden.etag);
    await publish(owner, q4.pageId, true);

    await assert.rejects(
      pages.publish({ requestId: r(), spaceId: ids.space, pageId: roadmap.pageId, principal: owner, publicSlug: "!!!" }),
      code("invalid_public_slug"),
    );
    const slugged = await pages.publish({
      requestId: r(), spaceId: ids.space, pageId: roadmap.pageId, principal: owner, publicSlug: "Roadmap 2026!",
    });
    assert.equal(slugged.page.publicSlug, "roadmap-2026");
    assert.equal(slugged.page.publicId, published.page.publicId);
    const byIdSlugged = await pages.publicReadByPublicId({ requestId: r(), publicId: published.page.publicId });
    const headSlugged = await pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId });
    assert.equal(byIdSlugged.page.publicSlug, "roadmap-2026");
    assert.equal(headSlugged.canonicalSegment, `roadmap-2026-${published.page.publicId}`);
    assert.equal(headSlugged.etag, byIdSlugged.etag);
    assert.notEqual(headSlugged.etag, headEdited.etag, "slug change must change ETag");

    // Phase 1 schema accepts `public_slug = ''` (bare-ID lock) for zero-downtime rollout;
    // Hub starts writing `''` in Phase 2 after Stable Web understands it.
    await client.query("UPDATE data.pages SET public_slug = '' WHERE space_id = $1 AND page_id = $2", [ids.space, roadmap.pageId]);
    const headBareLocked = await pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId });
    assert.equal(headBareLocked.canonicalSegment, published.page.publicId);
    await pages.publish({
      requestId: r(), spaceId: ids.space, pageId: roadmap.pageId, principal: owner, publicSlug: "Roadmap 2026!",
    });

    // Legacy published Latin rows (`public_slug IS NULL`) preserve their pre-rename URL on first title edit.
    const legacyEn = (await create("Agent Setup", { body: "# Agent Setup\n\nSteps.\n" })).page;
    await publish(owner, legacyEn.pageId);
    await client.query("UPDATE data.pages SET public_slug = NULL WHERE space_id = $1 AND page_id = $2", [ids.space, legacyEn.pageId]);
    await pages.edit({
      requestId: r(), spaceId: ids.space, pageId: legacyEn.pageId, principal: owner,
      baseRevision: legacyEn.headRevision, body: "# Agent Setup Guide\n\nSteps.\n",
    });
    const legacyEnHead = await pages.publicHeadByPublicId({ requestId: r(), publicId: legacyEn.publicId });
    assert.equal(legacyEnHead.canonicalSegment, `agent-setup-${legacyEn.publicId}`);
    await publish(owner, legacyEn.pageId, false);

    // Restricting the page later takes it off the public web without unpublishing it.
    await pages.update({ requestId: r(), spaceId: ids.space, pageId: roadmap.pageId, principal: owner,
      accessMode: "restricted" });
    await assert.rejects(read(roadmap.pageId), code("page_not_found"));
    await assert.rejects(pages.publicReadByPublicId({ requestId: r(), publicId: published.page.publicId }), code("page_not_found"));
    await assert.rejects(pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId }), code("page_not_found"));
    await assert.rejects(read(q4.pageId), code("page_not_found"), "a restricted page above hides it too");
    await assert.rejects(pages.publicHeadByPublicId({ requestId: r(), publicId: q4Published.page.publicId }), code("page_not_found"), "HEAD fails closed when ancestor is restricted");
    await pages.update({ requestId: r(), spaceId: ids.space, pageId: roadmap.pageId, principal: owner,
      accessMode: "open" });
    assert.equal((await read(roadmap.pageId)).page.title, "Roadmap");
    assert.equal((await pages.publicReadByPublicId({ requestId: r(), publicId: published.page.publicId })).page.title, "Roadmap");
    assert.equal((await pages.publicHeadByPublicId({ requestId: r(), publicId: q4Published.page.publicId })).publicId, q4Published.page.publicId);

    await publish(owner, roadmap.pageId, false);
    await assert.rejects(read(roadmap.pageId), code("page_not_found"), "taken down, it is gone");
    await assert.rejects(pages.publicReadByPublicId({ requestId: r(), publicId: published.page.publicId }), code("page_not_found"));
    await assert.rejects(pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId }), code("page_not_found"));
    assert.equal((await read(q4.pageId)).page.title, "Q4", "each page is published on its own");

    // Re-publishing preserves the immutable publicId, and legacy null public_id lazily mints on read.
    const republished = await publish(owner, roadmap.pageId, true);
    assert.equal(republished.page.publicId, published.page.publicId);
    await client.query("UPDATE data.pages SET public_id = NULL WHERE space_id=$1 AND page_id=$2", [ids.space, q4.pageId]);
    const lazyQ4 = await read(q4.pageId);
    assert.equal(lazyQ4.page.publicId, q4Published.page.publicId);
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("shared pages: an owner shares a page with an address, whose reader reads it and what is below it, until removed", async () => {
  const { client, ids, pages, owner, member, agent } = await pageTest("guests");
  try {
    const r = () => crypto.randomUUID();
    const create = pageMaker(pages, ids, owner);
    const client_ = (await create("Acme")).page;
    const status = (await create("Status", { parentPageId: client_.pageId })).page;
    const internal = (await create("Internal", { parentPageId: client_.pageId, accessMode: "restricted" })).page;
    const other = (await create("Other client")).page;
    const read = (pageId, email = "Maya@Acme.example", userId = "guest-user") => pages.sharedRead({ requestId: r(),
      spaceId: ids.space, pageId, userId, email });
    const add = (principal, emails) => pages.addGuests({ requestId: r(), spaceId: ids.space, pageId: client_.pageId,
      principal, emails });

    await assert.rejects(read(client_.pageId), code("page_not_found"), "nothing is shared yet");
    await assert.rejects(add(member, ["maya@acme.example"]), code("page_sharing_admin_only"));
    await assert.rejects(add(agent, ["maya@acme.example"]), code("page_sharing_admin_only"), "an Agent never shares");
    await assert.rejects(add(owner, ["not an address"]), code("invalid_guest_email"));

    const shared = await add(owner, ["maya@acme.example", " MAYA@acme.example "]);
    assert.deepEqual(shared.added, ["maya@acme.example"], "an address is kept once, lowercased");
    assert.equal(shared.title, "Acme");
    assert.equal(shared.spaceName, "Pages test");
    assert.deepEqual(shared.sharing.guests.map((guest) => [guest.email, guest.openedAt]), [["maya@acme.example", null]]);
    assert.deepEqual((await add(owner, ["maya@acme.example"])).added, [], "sharing again tells nobody again");

    const seen = await read(client_.pageId);
    assert.equal(seen.audience, "guest");
    assert.equal(seen.page.title, "Acme");
    assert.match(status.publicId ?? "", /^[a-z0-9]{12}$/u);
    assert.deepEqual(seen.page.children, [{ pageId: status.pageId, title: "Status", publicId: status.publicId, publicSlug: null }],
      "the pages below it are listed, a restricted one is not");
    assert.equal((await read(status.pageId)).audience, "guest", "a page below the shared one is read through it");
    // Unpublished short-ID reader & resolver enforce the exact same authorization boundaries.
    const guestByShortId = await pages.sharedReadByPublicId({
      requestId: r(), publicId: client_.publicId, userId: "guest-user", email: "maya@acme.example",
    });
    assert.equal(guestByShortId.audience, "guest");
    assert.equal(guestByShortId.page.pageId, client_.pageId);
    const memberResolved = await pages.resolveByPublicId({
      requestId: r(), publicId: other.publicId, principal: member, email: "member@example.com",
    });
    assert.equal(memberResolved.audience, "member");
    assert.equal(memberResolved.targetId, other.pageId);
    await assert.rejects(
      pages.resolveByPublicId({
        requestId: r(), publicId: other.publicId, principal: { kind: "user", id: "outsider" }, email: "outsider@example.com",
      }),
      code("page_not_found"),
      "unauthorized caller receives 404 for unpublished short link",
    );
    await assert.rejects(read(internal.pageId), code("page_not_found"), "a restricted page below stays restricted");
    await assert.rejects(read(other.pageId), code("page_not_found"), "nothing else of the Space");
    await assert.rejects(read(client_.pageId, "someone@else.example"), code("page_not_found"));
    const { sharing } = await pages.sharing({ requestId: r(), spaceId: ids.space, pageId: client_.pageId, principal: owner });
    assert.equal(typeof sharing.guests[0].openedAt, "string", "the share records when its reader read it");
    assert.equal(sharing.published, false);

    // A member reads what they read in the Space; a public page reads as public.
    assert.equal((await read(other.pageId, "member@example.com", ids.member)).audience, "member");
    await pages.publish({ requestId: r(), spaceId: ids.space, pageId: other.pageId, principal: owner, published: true });
    assert.equal((await read(other.pageId, "nobody@example.com", "nobody")).audience, "public");

    // Restricting the shared page keeps it shared: the share is its own grant.
    await pages.update({ requestId: r(), spaceId: ids.space, pageId: client_.pageId, principal: owner, accessMode: "restricted" });
    assert.equal((await read(client_.pageId)).audience, "guest");
    const restricted = await pages.sharing({ requestId: r(), spaceId: ids.space, pageId: status.pageId, principal: owner });
    assert.deepEqual(restricted.sharing.restrictedBy, { pageId: client_.pageId, title: "Acme" });

    await pages.removeGuest({ requestId: r(), spaceId: ids.space, pageId: client_.pageId, principal: owner,
      email: "MAYA@acme.example" });
    await assert.rejects(read(client_.pageId), code("page_not_found"), "removed, the next read is turned away");
    await assert.rejects(read(status.pageId), code("page_not_found"));
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("pages: a page's name is its document's first top-level heading, read alike in SQL", async () => {
  const { client, ids, pages, owner } = await pageTest("page-name");
  try {
    const r = () => crypto.randomUUID();
    const read = async (pageId) => (await pages.read({ requestId: r(), spaceId: ids.space, pageId,
      principal: owner })).page;
    const title = async (pageId) => (await read(pageId)).title;
    const edit = (pageId, baseRevision, body) => pages.edit({ requestId: r(), spaceId: ids.space, pageId,
      principal: owner, baseRevision, body });

    // A new page's name is written into its document; a document that names itself keeps its own.
    const { page } = await pages.create({ requestId: r(), spaceId: ids.space, principal: owner, title: "Untitled" });
    assert.equal((await read(page.pageId)).body, "# Untitled\n");
    const { page: notes } = await pages.create({ requestId: r(), spaceId: ids.space, principal: owner, title: "Notes",
      body: "## Search\n\nNext.\n" });
    assert.equal(notes.title, "Notes");
    const { page: roadmap } = await pages.create({ requestId: r(), spaceId: ids.space, principal: owner,
      title: "Plans", body: "> Moved from the wiki.\n\n# Roadmap\n\nNext.\n" });
    assert.equal(roadmap.title, "Roadmap");

    // Editing the heading is renaming the page, wherever it stands: what an Agent pasted above it on
    // 2026-11-04 left NomadCafe "Untitled". Code is not a heading; a document without one has no name.
    await edit(page.pageId, 1, "# 测试一下共同写作\n");
    assert.equal(await title(page.pageId), "测试一下共同写作");
    const pasted = "```\nworking: claude:1 (Agent) in conversation c-1\n```\n\nautomations:\n\n- a-1 · #市场与用户\n\n---\n\n";
    await edit(page.pageId, 2, `${pasted}# NomadCafe\n\n## 现状\n`);
    assert.equal(await title(page.pageId), "NomadCafe");
    await edit(page.pageId, 3, "```sh\n# install\n```\n\n## 现状\n");
    assert.equal(await title(page.pageId), "Untitled");

    // A rename rewrites that heading where it stands and keeps what is above it.
    await edit(page.pageId, 4, renamedPageBody(`${pasted}# NomadCafe\n\n## 现状\n`, "Nomad Cafe"));
    assert.deepEqual([(await read(page.pageId)).title, (await read(page.pageId)).body],
      ["Nomad Cafe", `${pasted}# Nomad Cafe\n\n## 现状\n`]);

    // SQL reads the name exactly as the Hub does.
    for (const body of ["# Plain\n", "\n\n#   Spaced   \nmore", "#NoSpace\n", "## Section\n", "Text\n# Later\n",
      "# \n", "# Windows\r\nline", "", "#\tTabbed\n", "> Note\n\n# Under a note\n", `${pasted}# Pasted over\n`,
      "```\n# not a title\n```\n# After code\n", "~~~~\n# in\n~~~\n# still in\n~~~~\n# out\n", "``` a`b\n# real\n",
      "```js\n# never closed\n", "    # indented code\n", "   # three spaces\n", "#\n\n# Second\n",
      "Intro\r\n# Windows below\r\n", "```\r\n# not a fence\r\n", "# Closing ##\n", `${"x".repeat(5000)}\n# Far\n`,
      `# ${"y".repeat(5000)}\n`]) {
      const [row] = (await client.query("SELECT data.page_title($1) AS name", [body])).rows;
      assert.equal(row.name, pageTitleLine(body)?.title || null, JSON.stringify(body.slice(0, 80)));
    }
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

// A large history used to parse synchronously while holding the transaction,
// expiring it before the read finished. Existing awareness checks use small
// documents and cannot catch that production failure (XMATRIX-HUB-82).
integration("page awareness finishes its database snapshot before comparing a large document", async () => {
  const { client, ids, pages, owner } = await pageTest("awareness-deadline");
  const database = createAuthorityDatabase({ connectionString, shardId: "shard-0",
    statementTimeoutMs: 250, transactionTimeoutMs: 250 });
  try {
    const body = `# Status\n\n## Inventory\n\n| Item | State |\n| --- | --- |\n${
      Array.from({ length: 800 }, (_, index) => `| item ${index} | waiting for delivery |\n`).join("")}`;
    const { page } = await pages.create({ requestId: crypto.randomUUID(), spaceId: ids.space, principal: owner,
      title: "Status", body });
    await pages.edit({ requestId: crypto.randomUUID(), spaceId: ids.space, pageId: page.pageId,
      principal: owner, baseRevision: 1, body: body.replace("item 0", "arrived 0") });
    const result = await new PostgresPageRepository(database).blockUpdates({ requestId: crypto.randomUUID(),
      spaceId: ids.space, pageId: page.pageId, principal: owner });
    assert.equal(result.headRevision, 2);
    assert.deepEqual(result.order, ["status", "inventory"]);
    assert.equal(result.updates.get("inventory").revision, 2);
    assert.equal(result.updates.get("status").revision, 1);
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

/** A page written as `bodies`, one revision each, by the Space's owner. */
async function writtenPage(fixture, bodies) {
  const { ids, pages, owner } = fixture;
  const base = { spaceId: ids.space, principal: owner };
  const { page } = await pages.create({ requestId: crypto.randomUUID(), ...base, title: "Launch", body: bodies[0] });
  for (const [index, body] of bodies.slice(1).entries()) {
    await pages.edit({ requestId: crypto.randomUUID(), ...base, pageId: page.pageId, baseRevision: index + 1, body });
  }
  return page;
}

integration("a section's last change reads the same once its revisions' changes are kept, and a purge forgets them", async () => {
  const fixture = await pageTest("section-changes");
  const { client, ids, pages, owner } = fixture;
  try {
    const r = () => crypto.randomUUID();
    const base = { spaceId: ids.space, principal: owner };
    const page = await writtenPage(fixture, [
      "# Launch\n\n## Secret plan\n\nShip in May.\n\n## Notes\n\n* none\n",
      "# Launch\n\n## Secret plan\n\nShip in June.\n\n## Notes\n\n* none\n",
      // Markdown style alone is no change: the list marker differs, the document does not.
      "# Launch\n\n## Secret plan\n\nShip in June.\n\n## Notes\n\n- none\n",
      "# Launch\n\n## Secret plan\n\nShip in June.\n\n## Notes\n\n- none\n- more\n",
    ]);
    const read = async () => {
      const result = await pages.blockUpdates({ requestId: r(), ...base, pageId: page.pageId });
      return { order: result.order, updated: Object.fromEntries([...result.updates].map(([id, update]) => [id, update.revision])) };
    };
    const kept = async () => (await client.query(`SELECT revision, changed_blocks FROM data.page_revisions
      WHERE space_id=$1 AND page_id=$2 ORDER BY revision`, [ids.space, page.pageId])).rows
      .map((row) => [Number(row.revision), row.changed_blocks]);
    const expected = { order: ["launch", "secret-plan", "notes"], updated: { "notes": 4, "secret-plan": 2, "launch": 1 } };
    assert.deepEqual(await kept(), [[1, null], [2, ["secret-plan"]], [3, []], [4, ["notes"]]],
      "each edited revision precomputes its changed sections at write time");
    assert.deepEqual(await read(), expected, "first awareness read uses precomputed changes");
    assert.deepEqual(await read(), expected, "read again from what was kept");

    await pages.purge({ requestId: r(), ...base, pageId: page.pageId, needle: "Secret plan", replacement: "Plan" });
    assert.deepEqual(await kept(), [[1, null], [2, null], [3, null], [4, null]],
      "a purge forgets every derivation, which may name the removed text's headings");
    assert.deepEqual(await read(), { order: ["launch", "plan", "notes"], updated: { "notes": 4, "plan": 2, "launch": 1 } },
      "derived again from the redacted bodies");
    assert.ok((await kept()).every(([, changed]) => !changed?.includes("secret-plan")));
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("a section change derived from a body that changed before it was kept is not kept", async () => {
  const fixture = await pageTest("section-changes-race");
  const { client, ids } = fixture;
  try {
    const r = () => crypto.randomUUID();
    const page = await writtenPage(fixture, ["# Launch\n\n## Plan\n\nShip in May.\n", "# Launch\n\n## Plan\n\nShip in June.\n"]);
    // Simulate a revision whose precomputed changed_blocks was cleared (e.g. after purge).
    await client.query(`UPDATE data.page_revisions SET changed_blocks=NULL WHERE space_id=$1 AND page_id=$2`,
      [ids.space, page.pageId]);
    const rows = [{ revision: 2, changed_blocks: null }, { revision: 1, changed_blocks: null }];
    const bodies = new Map();
    const { derived } = await walkSectionChanges(rows, ["launch", "plan"], async (revisions) => {
      const read = await client.query(`SELECT revision, body FROM data.page_revisions
        WHERE space_id=$1 AND page_id=$2 AND revision = ANY($3::bigint[])`, [ids.space, page.pageId, revisions]);
      for (const row of read.rows) bodies.set(Number(row.revision), row.body);
      return bodies;
    });
    assert.deepEqual(derived, [{ revision: 2, previous: 1, changed: ["plan"] }]);
    // A purge rewrites the earlier body between the read and the keep.
    await client.query(`UPDATE data.page_revisions SET body=replace(body, 'May', '[redacted]')
      WHERE space_id=$1 AND page_id=$2 AND revision=1`, [ids.space, page.pageId]);
    const db = database(client);
    const keep = () => db.transaction({ requestId: r(), operation: "test.keep" }, (tx) =>
      keepSectionChanges(tx, ids.space, page.pageId, derived, bodies));
    assert.equal(await keep(), 0, "a derivation from a body since rewritten is not kept");
    bodies.set(1, (await client.query(`SELECT body FROM data.page_revisions WHERE space_id=$1 AND page_id=$2
      AND revision=1`, [ids.space, page.pageId])).rows[0].body);
    assert.equal(await keep(), 1, "from the bodies as they are now, it is");
    assert.equal(await keep(), 0, "and kept once");
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

/** The body a blame covers, cut into `[text, revision]` at its runs. */
const blamed = ({ body, runs }) => {
  let start = 0;
  return Array.from({ length: runs.length / 2 }, (_, run) => [body.slice(start, start += runs[2 * run]), runs[2 * run + 1]]);
};

integration("who wrote each piece of a page reads the same once kept, and a purge forgets it", async () => {
  const fixture = await pageTest("blame");
  const page = await writtenPage(fixture, [
    "# Launch\n\nShip in May with Secret plan.\n",
    "# Launch\n\nShip in June with Secret plan.\n",
    "# Launch\n\nShip in June with Secret plan.\n\nThen measure.\n",
  ]);
  const { client, ids, pages, owner } = fixture;
  const base = { spaceId: ids.space, principal: owner };
  const r = () => crypto.randomUUID();
  try {
    const read = async () => blamed(await pages.blame({ requestId: r(), ...base, pageId: page.pageId }));
    const kept = async () => (await client.query(`SELECT revision, blame FROM data.page_revisions
      WHERE space_id=$1 AND page_id=$2 ORDER BY revision`, [ids.space, page.pageId])).rows
      .map((row) => [Number(row.revision), row.blame !== null]);
    const expected = [["# Launch\n\nShip in ", 1], ["June", 2], [" with Secret plan.\n", 1], ["\nThen measure.\n", 3]];
    assert.deepEqual(await read(), expected, "derived from the bodies");
    assert.deepEqual(await kept(), [[1, true], [2, true], [3, true]], "each revision's blame is kept");
    // Rewrite the oldest row last, as a re-derivation can do. Heap order is not revision order.
    await client.query(`UPDATE data.page_revisions SET blame=blame
      WHERE space_id=$1 AND page_id=$2 AND revision=1`, [ids.space, page.pageId]);
    const result = await pages.blame({ requestId: r(), ...base, pageId: page.pageId });
    assert.deepEqual(result.revisions.map((revision) => [revision.revision, revision.authors[0].id]),
      [[1, ids.owner], [2, ids.owner], [3, ids.owner]], "with who wrote each revision it names");
    assert.deepEqual(await read(), expected, "read again from what was kept");

    await pages.edit({ requestId: r(), ...base, pageId: page.pageId, baseRevision: 3,
      body: "# Launch\n\nShip in June with Secret plan.\n\nThen measure twice.\n" });
    assert.deepEqual((await read()).at(-2), [" twice", 4], "a new revision is derived from the kept one before it");

    await pages.purge({ requestId: r(), ...base, pageId: page.pageId, needle: "Secret plan", replacement: "the plan" });
    assert.deepEqual(await kept(), [[1, false], [2, false], [3, false], [4, false]],
      "a purge forgets every blame, which measures the text it rewrote");
    assert.deepEqual(await read(), [["# Launch\n\nShip in ", 1], ["June", 2], [" with the plan.\n", 1],
      ["\nThen measure", 3], [" twice", 4], [".\n", 3]], "derived again from the redacted bodies");
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("a blame derived from a body, or a base blame, that changed before it was kept is not kept", async () => {
  const fixture = await pageTest("blame-race");
  const { client, ids } = fixture;
  try {
    const r = () => crypto.randomUUID();
    const page = await writtenPage(fixture, ["# Plan\n\nShip in May.\n", "# Plan\n\nShip in June.\n"]);
    const readBodies = async (revisions) => {
      const read = await client.query(`SELECT revision, body FROM data.page_revisions
        WHERE space_id=$1 AND page_id=$2 AND revision = ANY($3::bigint[])`, [ids.space, page.pageId, revisions]);
      return new Map(read.rows.map((row) => [Number(row.revision), row.body]));
    };
    const batches = [];
    await walkBlame([{ revision: 1, blame: null }, { revision: 2, blame: null }], readBodies, async (derived) => {
      batches.push(derived);
    });
    assert.equal(batches.length, 1);
    const [derived] = batches;
    // A purge rewrites the earlier body between the read and the keep.
    await client.query(`UPDATE data.page_revisions SET body=replace(body, 'Plan', 'Goal')
      WHERE space_id=$1 AND page_id=$2 AND revision=1`, [ids.space, page.pageId]);
    const db = database(client);
    const keep = (item) => db.transaction({ requestId: r(), operation: "test.keep" }, (tx) =>
      keepBlames(tx, ids.space, page.pageId, item));
    assert.equal(await keep(derived), 0, "a blame derived from a body since rewritten is not kept");
    const bodies = await readBodies([1, 2]);
    assert.equal(await keep({ ...derived, bodies }), 2, "from the bodies as they are now, it is");
    // A base whose kept blame is no longer the one derived from: a purge forgot it, or it was derived again.
    await client.query(`UPDATE data.page_revisions SET blame=NULL WHERE space_id=$1 AND page_id=$2 AND revision=2`,
      [ids.space, page.pageId]);
    const next = { base: { revision: 1, runs: [999, 1] }, blames: [{ revision: 2, runs: [1, 2] }], bodies };
    assert.equal(await keep(next), 0, "not from a base blame that is not the kept one");
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("a revision's moment is its conversation's newest message by then, for readers of that conversation", async () => {
  const fixture = await pageTest("blame-moment");
  const { client, ids, pages, owner, agent } = fixture;
  try {
    const r = () => crypto.randomUUID();
    const { page } = await pages.create({ requestId: r(), spaceId: ids.space, principal: owner, title: "Goals",
      body: "# Goals\n\nNext.\n" });
    const message = (id, sequence, sentAt) => client.query(`INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,legacy_body,created_at)
      VALUES ($1,$2,$3,$4,1,'user',$5,'message','hash','inline','inline',$6,$6,$3,'hello',$6)`,
    [ids.space, ids.open, id, sequence, ids.member, sentAt]);
    await message("asked", 1, new Date(Date.now() - 60_000));
    await pages.edit({ requestId: r(), spaceId: ids.space, pageId: page.pageId, principal: agent, baseRevision: 1,
      conversationIds: [ids.open], body: "# Goals\n\nShipped.\n" });
    await message("later", 2, new Date(Date.now() + 60_000));
    const moment = (principal, conversationId, revision = 2) => pages.revisionMoment({ requestId: r(),
      spaceId: ids.space, pageId: page.pageId, principal, revision, conversationId });
    assert.deepEqual(await moment(owner, ids.open), { conversationId: ids.open, messageId: "asked", sequence: 1 });
    assert.equal(await moment(owner, ids.open, 1), null, "revision 1 did not come from that conversation");
    assert.equal(await moment(owner, ids.closed), null);
    const blame = await pages.blame({ requestId: r(), spaceId: ids.space, pageId: page.pageId, principal: owner });
    assert.deepEqual(blame.conversations, [{ conversationId: ids.open, name: ids.open }],
      "the blame names the conversations its revisions came from");
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("an Agent message shows the page revisions its Instance committed there since its previous message", async () => {
  const { client, ids, pages, owner, agent, viewer } = await pageTest("message-edits");
  try {
    const r = () => crypto.randomUUID();
    const { page } = await pages.create({ requestId: r(), spaceId: ids.space, principal: owner, title: "Plan",
      body: "# Plan\n\nDraft.\n" });
    const at = (seconds) => new Date(Date.now() + seconds * 1000);
    const message = (id, sequence, sentAt, authorKind = "agent", authorId = ids.instance, editedAt = null, legacyBody = "hello") => client.query(`INSERT INTO data.messages
      (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
       message_kind,content_hash,payload_kind,payload_ref,sent_at,edited_at,updated_at,search_rank_sequence,legacy_body,created_at)
      VALUES ($1,$2,$3,$4,1,$5,$6,'xmatrix.message.text','hash','inline','inline',$7::timestamptz,$8::timestamptz,COALESCE($8::timestamptz,$7::timestamptz),$3,$9,$7::timestamptz)`,
    [ids.space, ids.open, id, sequence, authorKind, authorId, sentAt, editedAt, legacyBody]);
    const edit = (baseRevision, body, cursorAnchor) => pages.edit({ requestId: r(), spaceId: ids.space, pageId: page.pageId,
      principal: agent, baseRevision, conversationIds: [ids.open], body,
      ...(cursorAnchor !== undefined ? { cursorAnchor } : {}) });
    await message("asked", 1, at(-120), "user", ids.member);
    await edit(1, "# Plan\n\nBudget.\n");
    await edit(2, "# Plan\n\nBudget 2.\n");
    await message("first-reply", 2, at(60));
    const edits = (principal, messageIds) => pages.conversationPageEdits({ requestId: r(), conversationId: ids.open,
      messageIds, principal });
    assert.deepEqual((await edits(owner, ["first-reply"])).edits, [{ messageId: "first-reply", pageId: page.pageId, title: "Plan",
      revisions: [{ revision: 2, basedOnRevision: 1 }, { revision: 3, basedOnRevision: 2 }] }]);
    await pages.recordSummary({ requestId: r(), spaceId: ids.space, pageId: page.pageId, revision: 3,
      summary: "Budget raised to 2", result: { kind: "decided", text: "Budget raised to 2" } });
    await pages.edit({ requestId: r(), spaceId: ids.space, pageId: page.pageId, principal: owner, baseRevision: 3,
      conversationIds: [ids.open], body: "# Plan\n\nBudget 3.\n" });
    await message("second-reply", 3, at(120));
    const { spaceId, edits: found } = await edits(owner, ["asked", "first-reply", "second-reply"]);
    assert.equal(spaceId, ids.space);
    assert.deepEqual(found, [{ messageId: "first-reply", pageId: page.pageId, title: "Plan",
      revisions: [{ revision: 2, basedOnRevision: 1 }, { revision: 3, basedOnRevision: 2 }],
      result: { kind: "decided", text: "Budget raised to 2" } }],
    "a person's message and a revision someone else made show nothing");
    // Live-evolved Agent block: an Agent opens its progress block first (`sent_at`), edits a page,
    // then updates the same block in place (`edited_at > sent_at`). Those edits must attach to it
    // without leaking into a subsequent Agent message.
    await message("live-reply", 4, at(150), "agent", ids.instance, at(210));
    await edit(4, "# Plan\n\nBudget 4.\n");
    await client.query(
      `UPDATE data.page_revisions SET created_at=$4 WHERE space_id=$1 AND page_id=$2 AND revision=$3`,
      [ids.space, page.pageId, 5, at(180)],
    );
    await edit(5, "# Plan\n\nBudget 5.\n");
    await client.query(
      `UPDATE data.page_revisions SET created_at=$4 WHERE space_id=$1 AND page_id=$2 AND revision=$3`,
      [ids.space, page.pageId, 6, at(240)],
    );
    await message("third-reply", 5, at(270));
    assert.deepEqual(
      (await edits(owner, ["live-reply", "third-reply"])).edits,
      [
        {
          messageId: "live-reply",
          pageId: page.pageId,
          title: "Plan",
          revisions: [{ revision: 5, basedOnRevision: 4 }],
        },
        {
          messageId: "third-reply",
          pageId: page.pageId,
          title: "Plan",
          revisions: [{ revision: 6, basedOnRevision: 5 }],
        },
      ],
      "in-place live block edits capture revisions through edited_at and stay disjoint from later Agent messages",
    );
    // Commit-time cursor anchor:
    // 1) When an Agent edits a page while its cursor rests on an earlier Agent block (`anchored-reply`),
    //    `page_revisions` captures `paragraphExcerpt` from that block and attributes the revision
    //    strictly to `anchored-reply` (Exact-1, never leaking onto a newer `later-reply`).
    const anchoredBody = "First summary line.\n\nSecond paragraph where cursor rested.\n\nTrailing CI line.";
    await message("anchored-reply", 6, at(300), "agent", ids.instance, at(360), anchoredBody);
    await message("later-reply", 7, at(330), "agent", ids.instance, at(420), "Later follow-up block.");
    const cursorPos = anchoredBody.indexOf("Second paragraph") + 5;
    await edit(6, "# Plan\n\nBudget 6.\n", { blockId: "anchored-reply", charOffset: cursorPos });
    await client.query(
      `UPDATE data.page_revisions SET created_at=$4 WHERE space_id=$1 AND page_id=$2 AND revision=$3`,
      [ids.space, page.pageId, 7, at(390)],
    );
    // 2) A cursor anchor pointing to a human message (`asked`) is ignored (never stored),
    //    so the revision falls back cleanly to the Agent's time-window message (`later-reply`) without a foreign anchor.
    await edit(7, "# Plan\n\nBudget 7.\n", { blockId: "asked", charOffset: 3 });
    await client.query(
      `UPDATE data.page_revisions SET created_at=$4 WHERE space_id=$1 AND page_id=$2 AND revision=$3`,
      [ids.space, page.pageId, 8, at(400)],
    );
    assert.deepEqual(
      (await edits(owner, ["anchored-reply", "later-reply"])).edits,
      [
        {
          messageId: "anchored-reply",
          pageId: page.pageId,
          title: "Plan",
          revisions: [{ revision: 7, basedOnRevision: 6 }],
          cursorAnchor: {
            blockId: "anchored-reply",
            charOffset: cursorPos,
            paragraphExcerpt: "Second paragraph where cursor rested.",
          },
        },
        {
          messageId: "later-reply",
          pageId: page.pageId,
          title: "Plan",
          revisions: [{ revision: 8, basedOnRevision: 7 }],
        },
      ],
      "own-message cursor anchors bind revisions strictly to the anchored Agent block with paragraph excerpt, while human-block anchors fall back cleanly to time windows",
    );
    assert.deepEqual((await edits(viewer, ["first-reply"])).edits.map((item) => item.pageId), [page.pageId]);
    // Verify page_message_edits_v5 can use the conversation_ids GIN index with materialized CTEs (no N× Seq Scan).
    await client.query("BEGIN READ ONLY");
    let planText;
    try {
      await client.query("SET LOCAL enable_seqscan = off");
      const explainTx = await client.query(`EXPLAIN (FORMAT JSON)
        WITH sent AS (
          SELECT message_id, author_id, sent_at, edited_at FROM data.messages
          WHERE space_id=$1 AND channel_id=$2 AND message_id = ANY($3::text[]) AND author_kind='agent'
            AND message_kind='xmatrix.message.text' AND deleted_at IS NULL AND recalled_at IS NULL
        ), spans AS MATERIALIZED (
          SELECT sent.message_id, sent.author_id,
            (SELECT LEAST(GREATEST(before.sent_at, COALESCE(before.edited_at, before.sent_at)), sent.sent_at)
              FROM data.messages before
              WHERE before.space_id=$1 AND before.author_kind='agent' AND before.author_id=sent.author_id
                AND before.sent_at < sent.sent_at AND before.channel_id=$2
                AND before.message_kind='xmatrix.message.text' AND before.deleted_at IS NULL
              ORDER BY before.sent_at DESC LIMIT 1) AS since,
            COALESCE(
              (SELECT LEAST(GREATEST(sent.sent_at, COALESCE(sent.edited_at, sent.sent_at)), after.sent_at)
                FROM data.messages after
                WHERE after.space_id=$1 AND after.author_kind='agent' AND after.author_id=sent.author_id
                  AND after.sent_at > sent.sent_at AND after.channel_id=$2
                  AND after.message_kind='xmatrix.message.text' AND after.deleted_at IS NULL
                ORDER BY after.sent_at ASC LIMIT 1),
              GREATEST(sent.sent_at, COALESCE(sent.edited_at, sent.sent_at))
            ) AS until
          FROM sent
        ), revs AS MATERIALIZED (
          SELECT r.space_id, r.page_id, r.revision, r.based_on_revision, r.created_at,
            r.authors_json, r.cursor_anchor_json
          FROM data.page_revisions r
          WHERE r.space_id=$1 AND r.page_id = ANY($4::text[])
            AND r.conversation_ids @> ARRAY[$2::text] AND r.kind IN ('edit', 'accepted', 'restore')
        )
        SELECT spans.message_id, r.page_id, r.revision::text, r.based_on_revision::text,
          pr.kind AS result_kind, pr.text AS result_text, r.cursor_anchor_json
        FROM spans JOIN revs r
          ON r.authors_json @> jsonb_build_array(jsonb_build_object('kind', 'agent', 'id', spans.author_id))
        LEFT JOIN data.page_results pr
          ON pr.space_id=r.space_id AND pr.page_id=r.page_id AND pr.revision=r.revision
        ORDER BY spans.message_id, r.page_id, r.revision
        LIMIT 64`, [ids.space, ids.open, ["first-reply", "live-reply"], [page.pageId]]);
      planText = JSON.stringify(explainTx.rows[0]["QUERY PLAN"]);
    } finally {
      await client.query("ROLLBACK");
    }
    assert.match(planText, /page_revisions_conversation_idx|page_revisions_pkey/u,
      "page_message_edits_v5 must use an index on data.page_revisions");
    assert.match(planText, /"Subplan Name":"CTE spans"/u, "spans CTE must stay materialized");
    assert.match(planText, /"Subplan Name":"CTE revs"/u, "revs CTE must stay materialized");
    await pages.update({ requestId: r(), spaceId: ids.space, pageId: page.pageId, principal: owner, accessMode: "restricted" });
    assert.deepEqual((await edits(viewer, ["first-reply"])).edits, [], "a page the reader cannot open is not named");
    await assert.rejects(pages.conversationPageEdits({ requestId: r(), conversationId: ids.closed, messageIds: [],
      principal: viewer }), (error) => error.status === 403 || error.status === 404);
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("a page's conversations are described to readers only, with their newest message and live Agents", async () => {
  const observations = [];
  const { client, ids, pages, owner } = await pageTest("page-conversations", (point) => observations.push(point));
  try {
    const { page } = await pages.create({ requestId: crypto.randomUUID(), spaceId: ids.space, principal: owner,
      title: "Margin" });
    // As a page's margin reads them: with its links, as the reader the links' transaction found.
    const read = async (userId, conversationIds) => (await pages.links({ requestId: crypto.randomUUID(),
      spaceId: ids.space, principal: { kind: "user", id: userId }, pageId: page.pageId,
      describe: (tx, reader) => describePageConversations(tx, ids.space, reader, conversationIds) })).described;
    for (const [sequence, body] of [[1, "First"], [2, "Ship it"]]) {
      await client.query(`INSERT INTO data.messages
        (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
         message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,
         legacy_body,created_at)
        VALUES ($1,$2,$3,$4,1,'user',$5,'message','hash','inline','inline',
          now() + $7::int * interval '1 second',now() + $7::int * interval '1 second',$3,$6,now())`,
      [ids.space, ids.open, `${ids.open}-m${sequence}`, sequence, ids.owner, body, sequence]);
    }
    await client.query(`INSERT INTO data.delivery_cursors
      (space_id,channel_id,subject_id,acknowledged_sequence,version,updated_at)
      VALUES ($1,$2,$3,1,1,now())`, [ids.space, ids.open, `user:${ids.member}`]);
    await addSleepingInstance(client, ids);
    // The margin must stay small even when the Instances have large catalogs.
    const models = Array.from({ length: 120 }, (_, index) => `model-${index}-${"x".repeat(76)}`);
    await client.query("UPDATE data.instances SET presentation_json=$2 WHERE channel_id=$1",
      [ids.open, { models }]);

    observations.length = 0;
    const [open, ...others] = await read(ids.member, [ids.open, ids.closed]);
    const bytes = observations.filter((point) => point.queryName)
      .reduce((total, point) => total + point.resultBytes, 0);
    assert.ok(bytes < 4_096, `describing one page's links transferred ${bytes} PostgreSQL result bytes`);
    assert.deepEqual(others, [], "a conversation the reader cannot open is not described");
    assert.equal(open.conversationId, ids.open);
    assert.equal(open.name, ids.open);
    assert.equal(open.headSequence, 2);
    assert.equal(open.readSequence, 1, "how far this reader has read");
    assert.deepEqual({ ...open.head, sentAt: undefined }, { messageId: `${ids.open}-m2`, sequence: 2,
      authorKind: "user", authorId: ids.owner, sentAt: undefined, recalledAt: null, preview: null,
      payloadBundleBase64: null, legacyBody: "Ship it" }, "the newest message");
    assert.deepEqual(open.agents, [{ instanceId: ids.instance, name: "claude:1", status: "online", harness: "claude" }]);
    assert.ok(Date.parse(open.activityAt) >= Date.parse(open.head.sentAt));

    const asOwner = await read(ids.owner, [ids.open, ids.closed]);
    assert.deepEqual(asOwner.map((conversation) => conversation.conversationId).sort(), [ids.closed, ids.open].sort());
    assert.equal(asOwner.find((conversation) => conversation.conversationId === ids.closed).head, null);
    assert.deepEqual(await read(ids.owner, []), []);
    await assert.rejects(read(ids.owner, Array.from({ length: 101 }, (_, index) => `c-${index}`)),
      code("invalid_request"));
    await assert.rejects(read(`${ids.space}-stranger`, [ids.open]), code("space_not_found"));
  } finally {
    await client.query("DELETE FROM data.delivery_cursors WHERE space_id=$1", [ids.space]).catch(() => {});
    await client.query("DELETE FROM data.messages WHERE space_id=$1", [ids.space]).catch(() => {});
    await cleanup(client, ids);
    await client.end();
  }
});

integration("the page tree shows each page's Agents: live in a conversation whose current Run read or edited it", async () => {
  const { client, ids, pages, owner, member, agent } = await pageTest("page-agents");
  try {
    const r = () => crypto.randomUUID();
    const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: r() });
    const onPages = async (principal) => Object.fromEntries((await call("agentsOnPages", { principal })).pages
      .filter(({ agents }) => agents.length > 0)
      .map(({ pageId, agents }) => [pageId, agents.map(({ instanceId, name, status, conversationId, activity, blockId,
        section }) => ({ instanceId, name, status, conversationId, activity, blockId, ...(section ? { section } : {}) }))]));

    const { page: company } = await call("create", { principal: owner, title: "Company" });
    const { page: project } = await call("create", { principal: owner, parentPageId: company.pageId, title: "Project" });
    const { page: quiet } = await call("create", { principal: owner, parentPageId: company.pageId, title: "Quiet" });
    assert.deepEqual(await onPages(member), {}, "nobody is on a page yet");

    await call("read", { principal: agent, pageId: company.pageId, conversationId: ids.open });
    await call("edit", { principal: agent, pageId: project.pageId, baseRevision: 1,
      body: "# Project\n\n## Status\n\nShipped\n", conversationIds: [ids.open], blockIds: ["status"] });
    // A conversation with no live Run shows nobody.
    await call("read", { principal: owner, pageId: quiet.pageId, conversationId: ids.closed });
    // A sleeping Instance in the same conversation is on no page.
    await addSleepingInstance(client, ids);
    const live = { instanceId: ids.instance, name: "claude:1", status: "online", conversationId: ids.open };
    assert.deepEqual(await onPages(member), {
      [company.pageId]: [{ ...live, activity: "viewing", blockId: "" }],
      [project.pageId]: [{ ...live, activity: "editing", blockId: "status", section: "Status" }],
    }, "an Agent's section is named by its heading");

    // Each page lists its open discussions this reader may open; a plain link or a resolved one is not one.
    const discussions = async (principal) => Object.fromEntries((await call("agentsOnPages", { principal })).pages
      .filter((page) => page.discussions.length > 0).map(({ pageId, discussions }) => [pageId, discussions]));
    assert.deepEqual(await discussions(member), {}, "reading or editing a page opens no discussion");
    const anchor = { quote: "Shipped", from: { assoc: 0 }, to: { assoc: 0 } };
    await call("link", { principal: owner, pageId: project.pageId, conversationId: ids.open, blockId: "status",
      source: "manual", anchor });
    const { link: closed } = await call("link", { principal: owner, pageId: quiet.pageId, conversationId: ids.closed,
      source: "manual", anchor });
    assert.deepEqual(await discussions(member), { [project.pageId]: [ids.open] },
      "a discussion in a conversation the member cannot open is not theirs to see");
    assert.deepEqual(await discussions(owner), { [project.pageId]: [ids.open], [quiet.pageId]: [ids.closed] });
    await call("resolveLink", { principal: owner, linkId: closed.linkId, resolved: true });
    assert.deepEqual(await discussions(owner), { [project.pageId]: [ids.open] }, "a resolved discussion is closed");

    await client.query("UPDATE data.instances SET status='busy' WHERE instance_id=$1", [ids.instance]);
    assert.equal((await onPages(member))[project.pageId][0].status, "busy");

    // A later Run in the same conversation has not read the pages its predecessor did.
    await client.query("UPDATE data.instances SET created_at=now() + interval '1 minute', updated_at=now() + interval '1 minute' WHERE instance_id=$1",
      [ids.instance]);
    assert.deepEqual(await onPages(member), {});
    await client.query("UPDATE data.instances SET created_at=now() - interval '1 minute', updated_at=now() WHERE instance_id=$1",
      [ids.instance]);
    await client.query("UPDATE data.runs SET status='stopped' WHERE run_id=$1", [ids.run]);
    assert.deepEqual(await onPages(member), {}, "an ended Run is on no page");

    await assert.rejects(onPages({ kind: "user", id: `${ids.space}-stranger` }), code("space_not_found"));
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

// Every page request checked access through the whole tree: first with every
// page's title, timestamps and summary, then with every page's access row.
// Access is inherited from ancestors alone, so one page's read carries its own
// chain and nothing of the Space's other pages. Those bytes are PlanetScale
// egress on each page read, section update and conversation edit.
integration("pages: one page's read carries its own ancestors' access, not the Space's other pages", async () => {
  const observations = [];
  const { client, ids, pages, owner } = await pageTest("page-tree-bytes", (point) => observations.push(point));
  try {
    const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: crypto.randomUUID() });
    const created = [];
    for (let index = 0; index < 40; index += 1) {
      const { page } = await call("create", { principal: owner, title: `Page ${index}`,
        body: `# Page ${index}\n\n${"x".repeat(4_000)}\n` });
      await call("setSummary", { principal: owner, pageId: page.pageId, baseRevision: 1, summary: "s".repeat(240) });
      created.push(page);
    }
    // A page two levels down, under a parent only the owner was let into.
    const { page: child } = await call("create", { principal: owner, title: "Child", body: "# Child\n",
      parentPageId: created[17].pageId });
    const { page: leaf } = await call("create", { principal: owner, title: "Leaf", body: "# Leaf\n",
      parentPageId: child.pageId });
    observations.length = 0;
    const { page } = await call("read", { principal: owner, pageId: created[17].pageId });
    assert.equal(page.title, "Page 17", "the page read still has its own title");
    assert.equal(page.summary.text, "s".repeat(240), "and its own summary");
    assert.equal(observations.some((point) => point.queryName.startsWith("page_tree_access_")), false,
      "one page's read never reads the Space's tree");
    const chain = observations.find((point) => point.queryName.startsWith("page_chain_access_"));
    assert.equal(chain.rowCount, 1, "a root page is its whole chain");
    assert.ok(chain.resultBytes < 700,
      `one root page's access read returned ${chain.resultBytes} bytes in a 42-page Space`);
    observations.length = 0;
    assert.equal((await call("read", { principal: owner, pageId: leaf.pageId })).page.title, "Leaf");
    assert.equal(observations.find((point) => point.queryName.startsWith("page_chain_access_")).rowCount, 3,
      "a nested page reads itself and its two ancestors");
    await call("link", { principal: owner, conversationId: ids.open, pageId: leaf.pageId, source: "manual" });
    observations.length = 0;
    const linked = (await call("links", { principal: owner, conversationId: ids.open })).links;
    assert.deepEqual(linked.map((link) => link.pageId), [leaf.pageId]);
    assert.equal(observations.find((point) => point.queryName.startsWith("page_chain_access_")).rowCount, 3);
    await call("update", { principal: owner, pageId: created[17].pageId, accessMode: "restricted" });
    const member = { kind: "user", id: ids.member };
    await assert.rejects(call("links", { principal: member, pageId: leaf.pageId }), code("page_not_found"));
    assert.deepEqual((await call("links", { principal: member, conversationId: ids.open })).links, []);
    const listed = (await call("tree", { principal: owner })).pages;
    assert.equal(listed.length, 42);
    assert.ok(listed.filter((item) => /^Page \d+$/u.test(item.title) && item.summary?.text === "s".repeat(240)).length === 40,
      "the tree view still names and summarizes every page");
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("pages: in-place comments persist on the page, support replies/resolve/promotion, and enforce page permissions", async () => {
  const { client, ids, pages, owner, member, viewer, agent } = await pageTest("page-comments");
  try {
    const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: crypto.randomUUID() });
    const { page } = await call("create", { principal: owner, title: "Spec", body: "# Spec\n\n## API\n\nStatus quo.\n" });
    const anchor = { quote: "Status quo.", from: { assoc: 0 }, to: { assoc: 0 } };

    // A reader (viewer) can create an in-place comment and reply without creating any Channel.
    const { comment: created } = await call("createComment", {
      principal: viewer, pageId: page.pageId, blockId: "api", anchor, body: "  Need latency target?  ",
    });
    assert.equal(created.body, "Need latency target?");
    assert.equal(created.status, "open");
    assert.equal(created.blockId, "api");
    assert.deepEqual(created.anchor, anchor);
    assert.equal(created.authorKind, "user");
    assert.equal(created.authorId, ids.viewer);
    assert.equal(created.promotedConversationId, null);
    assert.deepEqual(created.replies, []);

    const { comment: replied } = await call("replyComment", {
      principal: member, pageId: page.pageId, commentId: created.commentId, body: "Target is p99 < 150ms.",
    });
    assert.equal(replied.replies.length, 1);
    assert.equal(replied.replies[0].body, "Target is p99 < 150ms.");
    assert.equal(replied.replies[0].authorId, ids.member);

    // Viewer cannot resolve (requires edit permission), nor attach an unreadable Channel.
    await assert.rejects(
      call("updateComment", { principal: viewer, pageId: page.pageId, commentId: created.commentId, status: "resolved" }),
      code("page_edit_forbidden"),
    );
    await assert.rejects(
      call("updateComment", { principal: member, pageId: page.pageId, commentId: created.commentId, promotedConversationId: ids.closed }),
      code("channel_not_found"),
    );

    // Recording promotion to a readable Channel succeeds, and editors/agents can transition open -> resolving -> resolved.
    const { comment: promoted } = await call("updateComment", {
      principal: member, pageId: page.pageId, commentId: created.commentId, promotedConversationId: ids.open,
    });
    assert.equal(promoted.promotedConversationId, ids.open);
    assert.equal(promoted.status, "open");

    const { comment: resolving } = await call("updateComment", {
      principal: owner, pageId: page.pageId, commentId: created.commentId, status: "resolving",
    });
    assert.equal(resolving.status, "resolving");
    assert.equal(resolving.resolvedAt, null);

    const { comment: resolved } = await call("updateComment", {
      principal: agent, pageId: page.pageId, commentId: created.commentId, status: "resolved",
    });
    assert.equal(resolved.status, "resolved");
    assert.ok(resolved.resolvedAt);
    assert.equal(resolved.resolvedBy, "claude:1");

    // Default listing returns open/resolving only; includeResolved returns resolved too.
    assert.deepEqual((await call("listComments", { principal: owner, pageId: page.pageId })).comments, []);
    const all = (await call("listComments", { principal: owner, pageId: page.pageId, includeResolved: true })).comments;
    assert.equal(all.length, 1);
    assert.equal(all[0].commentId, created.commentId);

    // Removing the page cleans up its in-place comments.
    await call("remove", { principal: owner, pageId: page.pageId });
    const remaining = await client.query("SELECT 1 FROM data.page_comments WHERE space_id=$1 AND page_id=$2",
      [ids.space, page.pageId]);
    assert.equal(remaining.rowCount, 0);
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("memory cursor trail records outline/section/search/edit visits, enforces restricted page access, and respects unlinks", async () => {
  const { client, ids, pages, owner, member, viewer, agent } = await pageTest("page-cursor-trail");
  const call = (method, input) => pages[method]({ requestId: crypto.randomUUID(), spaceId: ids.space, ...input });
  try {
    // An untouched parent is present in the access chain without a projected timestamp.
    const { page: parent } = await call("create", { principal: owner, title: "Team" });
    const { page: openPage } = await call("create", {
      principal: owner,
      parentPageId: parent.pageId,
      title: "Architecture",
      body: "# Architecture\n\n## Alpha\n\nFirst section.\n\n## Beta\n\nSecond section.\n",
    });
    const { page: secretPage } = await call("create", {
      principal: owner,
      title: "Private Notes",
      body: "# Private Notes\n\n## Secret\n\nOwner only.\n",
      accessMode: "restricted",
    });

    // 1) Outline read records a trail entry with scope='outline' without polluting page_links.
    await call("read", {
      principal: agent,
      pageId: openPage.pageId,
      conversationId: ids.open,
      skipImplicitLink: true,
      cursorScope: "outline",
    });
    const linksAfterOutline = await call("links", { principal: member, conversationId: ids.open });
    assert.equal(linksAfterOutline.links.length, 0, "outline scan must not create a whole-page read link");

    // 2) Reading two distinct sections + editing one section preserves every cursor visit.
    await call("read", {
      principal: agent,
      pageId: openPage.pageId,
      conversationId: ids.open,
      blockId: "alpha",
      cursorScope: "section",
    });
    await call("read", {
      principal: agent,
      pageId: openPage.pageId,
      conversationId: ids.open,
      blockId: "beta",
      cursorScope: "section",
    });
    await call("edit", {
      principal: agent,
      pageId: openPage.pageId,
      baseRevision: 1,
      body: "# Architecture\n\n## Alpha\n\nFirst section.\n\n## Beta\n\nSecond section updated.\n",
      conversationIds: [ids.open],
      blockIds: ["beta"],
    });

    // 3) Owner records a trail event on a restricted page; viewer must not see it.
    await call("recordCursorTrail", {
      principal: owner,
      conversationId: ids.open,
      entries: [
        { pageId: secretPage.pageId, blockId: "secret", verb: "reading", scope: "search", focusText: "Owner" },
      ],
    });

    const ownerTrail = await call("conversationCursorTrail", { principal: owner, conversationId: ids.open });
    assert.equal(ownerTrail.entries[0].pageTitle, "Architecture");
    const context = await call("readConversationMemoryContext", { principal: owner, conversationId: ids.open });
    assert.deepEqual(context.entries, ownerTrail.entries);
    assert.equal(ownerTrail.entries.length, 5);
    assert.deepEqual(
      ownerTrail.entries.map((entry) => [entry.pageId === openPage.pageId ? "open" : "secret", entry.blockId, entry.verb, entry.scope]),
      [
        ["open", "", "reading", "outline"],
        ["open", "alpha", "reading", "section"],
        ["open", "beta", "reading", "section"],
        ["open", "beta", "editing", "section"],
        ["secret", "secret", "reading", "search"],
      ],
    );
    assert.equal(ownerTrail.entries[4].focusText, "Owner");

    // Restricted page must be filtered out for viewer (P0#1 server-side authorization).
    const viewerTrail = await call("conversationCursorTrail", { principal: viewer, conversationId: ids.open });
    assert.equal(viewerTrail.entries.some((entry) => entry.pageId === secretPage.pageId), false);
    assert.equal(viewerTrail.entries.length, 4);

    // Unlinking a page hides its trail entries from that conversation without deleting other pages.
    await call("unlinkPage", { principal: owner, conversationId: ids.open, pageId: openPage.pageId });
    const afterUnlink = await call("conversationCursorTrail", { principal: owner, conversationId: ids.open });
    assert.deepEqual(afterUnlink.entries.map((entry) => entry.pageId), [secretPage.pageId]);

    // Removing the page cleans up its cursor trail rows.
    await call("remove", { principal: owner, pageId: secretPage.pageId });
    const remaining = await client.query("SELECT 1 FROM data.page_cursor_trail WHERE space_id=$1 AND page_id=$2",
      [ids.space, secretPage.pageId]);
    assert.equal(remaining.rowCount, 0);
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

test("pageBody accepts >256 KiB markdown and enforces the 16 MiB UTF-8 safety ceiling", () => {
  const over256KiB = `# Big Page\n\n${"页".repeat(100_000)}\n`;
  assert.ok(Buffer.byteLength(over256KiB, "utf8") > 256 * 1024);
  assert.equal(pageBody(over256KiB), over256KiB);

  const overSafety = "页".repeat(Math.floor(PAGE_BODY_SAFETY_MAX_BYTES / 3) + 1);
  assert.ok(overSafety.length < PAGE_BODY_SAFETY_MAX_BYTES);
  assert.ok(Buffer.byteLength(overSafety, "utf8") > PAGE_BODY_SAFETY_MAX_BYTES);
  assert.throws(
    () => pageBody(overSafety),
    (error) => error instanceof PageControlError && error.code === "page_body_too_large" && error.status === 413,
  );
});

integration("pages over 256 KiB persist and edit cleanly in legacy and blocks storage modes after migration 0313", async () => {
  const { client, ids, pages, owner } = await pageTest("over-256k-body");
  try {
    const largeBlock = "页".repeat(100_000); // ~300 KiB UTF-8 (> 256 KiB)
    const body1 = `# Large Memory\n\n## Big Block\n\n${largeBlock}\n`;
    const body2 = `${body1}\n## Appendix\n\nAdded after 256 KiB.\n`;

    const verifyMode = async (repo, title, expectedStorageMode) => {
      const { page } = await repo.create({
        requestId: crypto.randomUUID(), spaceId: ids.space, principal: owner, title, body: body1,
      });
      await repo.edit({
        requestId: crypto.randomUUID(), spaceId: ids.space, principal: owner,
        pageId: page.pageId, baseRevision: 1, body: body2,
      });
      const read = await repo.read({
        requestId: crypto.randomUUID(), spaceId: ids.space, principal: owner, pageId: page.pageId,
      });
      assert.equal(read.storageMode, expectedStorageMode);
      assert.equal(read.page.body, body2);
    };

    await verifyMode(pages, "Large Memory", "legacy");
    await verifyMode(
      new PostgresPageRepository(database(client), { isBlockStorageEnabled: () => true, mirrorPageRevisions: true }),
      "Large Blocks",
      "blocks",
    );
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("pageRecentChanges returns paginated newest-first diff glimpses with recorded outcomes", async () => {
  const { client, ids, pages, owner } = await pageTest("recent-changes-feed");
  try {
    const r = () => crypto.randomUUID();
    const { page } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, title: "Design",
      body: "# Design\n\n## Lists\n\nInitial list rule.\n\n## Mobile\n\nKeep clean.\n",
    });
    await pages.edit({
      requestId: r(), spaceId: ids.space, principal: owner, pageId: page.pageId, baseRevision: 1,
      body: "# Design\n\n## Lists\n\nDefault to Recent flat list.\n\n## Mobile\n\nKeep clean.\n",
    });
    await pages.recordSummary({
      requestId: r(), spaceId: ids.space, pageId: page.pageId, revision: 2,
      summary: "Switched to Recent flat list.", result: { kind: "decided", text: "Default Memory to Recent" },
    });
    await pages.edit({
      requestId: r(), spaceId: ids.space, principal: owner, pageId: page.pageId, baseRevision: 2,
      body: "# Design\n\n## Lists\n\nDefault to Recent flat list.\n\n## Mobile\n\nKeep clean.\nOpen Recent in vertical change feed.\n",
    });

    const first = await pages.pageRecentChanges({
      requestId: r(), spaceId: ids.space, pageId: page.pageId, principal: owner, limit: 2,
    });
    assert.equal(first.headRevision, 3);
    assert.equal(first.hasMore, true);
    assert.equal(first.nextBeforeRevision, 2);
    assert.deepEqual(first.entries.map((entry) => entry.revision), [3, 2]);
    assert.equal(first.entries[0].addedLines, 1);
    assert.equal(first.entries[0].removedLines, 0);
    assert.equal(first.entries[0].glimpses[0].blockId, "mobile");
    assert.deepEqual(first.entries[1].result, { kind: "decided", text: "Default Memory to Recent" });
    assert.equal(first.entries[1].glimpses[0].blockId, "lists");

    const second = await pages.pageRecentChanges({
      requestId: r(), spaceId: ids.space, pageId: page.pageId, principal: owner, limit: 2, before: first.nextBeforeRevision,
    });
    assert.equal(second.hasMore, false);
    assert.equal(second.nextBeforeRevision, null);
    assert.deepEqual(second.entries.map((entry) => entry.revision), [1]);
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("pages: bare-ID public_slug locking preserves CJK, cleared, and legacy NULL URLs across renames", async () => {
  const { client, ids, pages, owner } = await pageTest("bare-slug-lock");
  try {
    const r = () => crypto.randomUUID();

    // 1) CJK page first published locks `public_slug = ""`; renaming to English keeps bare `/p/<id>`.
    const { page: zhPage } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, title: "手册", body: "# 手册\n\n初始正文。\n",
    });
    const pubZh = await pages.publish({
      requestId: r(), spaceId: ids.space, pageId: zhPage.pageId, principal: owner, published: true,
    });
    assert.equal(pubZh.page.publicSlug, "");
    await pages.edit({
      requestId: r(), spaceId: ids.space, pageId: zhPage.pageId, principal: owner, baseRevision: 1,
      body: "# Guide\n\nRenamed to English.\n",
    });
    const zhHead = await pages.publicHeadByPublicId({ requestId: r(), publicId: pubZh.page.publicId });
    assert.equal(zhHead.canonicalSegment, pubZh.page.publicId);

    // 2) Clearing a custom slug persists `""` so an English title does not re-derive a slug.
    const { page: enPage } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, title: "Roadmap", body: "# Roadmap\n\nPlan.\n",
    });
    const pubEn = await pages.publish({
      requestId: r(), spaceId: ids.space, pageId: enPage.pageId, principal: owner, published: true,
    });
    assert.equal(pubEn.page.publicSlug, "roadmap");
    const cleared = await pages.publish({
      requestId: r(), spaceId: ids.space, pageId: enPage.pageId, principal: owner, publicSlug: null,
    });
    assert.equal(cleared.page.publicSlug, "");
    const enHead = await pages.publicHeadByPublicId({ requestId: r(), publicId: pubEn.page.publicId });
    assert.equal(enHead.canonicalSegment, pubEn.page.publicId);

    // 3) Legacy published CJK row (`public_slug IS NULL`) edited to English locks `""` and keeps bare ID.
    const { page: legacyZh } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, title: "旧手册", body: "# 旧手册\n\nLegacy.\n",
    });
    const pubLegacyZh = await pages.publish({
      requestId: r(), spaceId: ids.space, pageId: legacyZh.pageId, principal: owner, published: true,
    });
    await client.query("UPDATE data.pages SET public_slug = NULL WHERE space_id=$1 AND page_id=$2", [ids.space, legacyZh.pageId]);
    await pages.edit({
      requestId: r(), spaceId: ids.space, pageId: legacyZh.pageId, principal: owner, baseRevision: 1,
      body: "# Legacy Guide\n\nRenamed.\n",
    });
    const legacyZhHead = await pages.publicHeadByPublicId({ requestId: r(), publicId: pubLegacyZh.page.publicId });
    assert.equal(legacyZhHead.canonicalSegment, pubLegacyZh.page.publicId);

    // 4) Legacy published English row (`public_slug IS NULL`) edited to new title locks original derived slug.
    const { page: legacyEn } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, title: "Alpha Spec", body: "# Alpha Spec\n\nV1.\n",
    });
    const pubLegacyEn = await pages.publish({
      requestId: r(), spaceId: ids.space, pageId: legacyEn.pageId, principal: owner, published: true,
    });
    await client.query("UPDATE data.pages SET public_slug = NULL WHERE space_id=$1 AND page_id=$2", [ids.space, legacyEn.pageId]);
    await pages.edit({
      requestId: r(), spaceId: ids.space, pageId: legacyEn.pageId, principal: owner, baseRevision: 1,
      body: "# Beta Spec\n\nV2.\n",
    });
    const legacyEnHead = await pages.publicHeadByPublicId({ requestId: r(), publicId: pubLegacyEn.page.publicId });
    assert.equal(legacyEnHead.canonicalSegment, `alpha-spec-${pubLegacyEn.page.publicId}`);

    // 5) `addGuests` guarantees `publicId` is minted even on rows lacking one, and `pullRequestPage` exposes share metadata.
    await client.query("UPDATE data.pages SET public_id = NULL WHERE space_id=$1 AND page_id=$2", [ids.space, enPage.pageId]);
    const guestAdded = await pages.addGuests({
      requestId: r(), spaceId: ids.space, pageId: enPage.pageId, principal: owner, emails: ["guest@example.com"],
    });
    assert.ok(guestAdded.sharing.publicId && /^[a-z0-9]{12}$/u.test(guestAdded.sharing.publicId));
    const prMeta = await pages.pullRequestPage({ requestId: r(), spaceId: ids.space, pageId: legacyEn.pageId });
    assert.equal(prMeta?.publicId, pubLegacyEn.page.publicId);
    assert.equal(prMeta?.publicSlug, "alpha-spec");
    assert.equal(prMeta?.published, true);

    // 6) Restricting a parent hides effective publication on published children across read/tree/search/sharing/pullRequestPage
    //    without erasing stored published_at or public_slug; lifting the restriction restores both.
    const { page: parent } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, title: "Parent Folder", body: "# Parent Folder\n\nRoot.\n",
    });
    const { page: child } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, parentPageId: parent.pageId,
      title: "Orchid Budget", body: "# Orchid Budget\n\nUnique orchid token.\n",
    });
    const pubChild = await pages.publish({
      requestId: r(), spaceId: ids.space, pageId: child.pageId, principal: owner, published: true,
    });
    assert.equal(pubChild.page.publicSlug, "orchid-budget");
    await pages.update({
      requestId: r(), spaceId: ids.space, pageId: parent.pageId, principal: owner, accessMode: "restricted",
    });
    const childReadRestricted = await pages.read({ requestId: r(), spaceId: ids.space, pageId: child.pageId, principal: owner });
    const childTreeRestricted = (await pages.tree({ requestId: r(), spaceId: ids.space, principal: owner }))
      .pages.find((p) => p.pageId === child.pageId);
    const childSearchRestricted = (await pages.search({ requestId: r(), spaceId: ids.space, principal: owner, query: "orchid token" }))
      .results.find((hit) => hit.pageId === child.pageId);
    const childSharingRestricted = (await pages.sharing({ requestId: r(), spaceId: ids.space, pageId: child.pageId, principal: owner })).sharing;
    const childPrRestricted = await pages.pullRequestPage({ requestId: r(), spaceId: ids.space, pageId: child.pageId });
    assert.equal(childReadRestricted.page.publishedAt, null);
    assert.equal(childTreeRestricted?.publishedAt, null);
    assert.equal(Boolean(childSearchRestricted?.published), false);
    assert.equal(childSharingRestricted.published, false);
    assert.equal(childPrRestricted?.published, false);
    assert.equal(childSharingRestricted.publicSlug, "orchid-budget");
    // Unrestrict parent -> original published state and slug immediately return.
    await pages.update({
      requestId: r(), spaceId: ids.space, pageId: parent.pageId, principal: owner, accessMode: "open",
    });
    const childReadOpen = await pages.read({ requestId: r(), spaceId: ids.space, pageId: child.pageId, principal: owner });
    const childTreeOpen = (await pages.tree({ requestId: r(), spaceId: ids.space, principal: owner }))
      .pages.find((p) => p.pageId === child.pageId);
    const childSearchOpen = (await pages.search({ requestId: r(), spaceId: ids.space, principal: owner, query: "orchid token" }))
      .results.find((hit) => hit.pageId === child.pageId);
    const childSharingOpen = (await pages.sharing({ requestId: r(), spaceId: ids.space, pageId: child.pageId, principal: owner })).sharing;
    const childPrOpen = await pages.pullRequestPage({ requestId: r(), spaceId: ids.space, pageId: child.pageId });
    assert.notEqual(childReadOpen.page.publishedAt, null);
    assert.notEqual(childTreeOpen?.publishedAt, null);
    assert.equal(childSearchOpen?.published, true);
    assert.equal(childSharingOpen.published, true);
    assert.equal(childPrOpen?.published, true);
    assert.equal(childSharingOpen.publicSlug, "orchid-budget");

    // 7) Legacy pages without `public_id` receive short IDs on first `tree()` or `search()` before any `read()`.
    const { page: legacyUnopened } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, title: "Unopened Legacy", body: "# Unopened Legacy\n\nUnique zenith keyword.\n",
    });
    await client.query("DELETE FROM control.public_share_routes WHERE kind='page' AND space_id=$1 AND target_id=$2",
      [ids.space, legacyUnopened.pageId]);
    await client.query("UPDATE data.pages SET public_id = NULL WHERE space_id=$1 AND page_id=$2",
      [ids.space, legacyUnopened.pageId]);
    const searchBeforeRead = (await pages.search({
      requestId: r(), spaceId: ids.space, principal: owner, query: "zenith keyword",
    })).results.find((hit) => hit.pageId === legacyUnopened.pageId);
    assert.ok(searchBeforeRead?.publicId && /^[a-z0-9]{12}$/u.test(searchBeforeRead.publicId));
    await client.query("DELETE FROM control.public_share_routes WHERE kind='page' AND space_id=$1 AND target_id=$2",
      [ids.space, legacyUnopened.pageId]);
    await client.query("UPDATE data.pages SET public_id = NULL WHERE space_id=$1 AND page_id=$2",
      [ids.space, legacyUnopened.pageId]);
    const treeBeforeRead = (await pages.tree({ requestId: r(), spaceId: ids.space, principal: owner }))
      .pages.find((p) => p.pageId === legacyUnopened.pageId);
    assert.ok(treeBeforeRead?.publicId && /^[a-z0-9]{12}$/u.test(treeBeforeRead.publicId));

    // 8) Guest opening a shared parent before any member reads/lists still receives short IDs for legacy children.
    const { page: guestParent } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, title: "Guest Parent", body: "# Guest Parent\n\nRoot.\n",
    });
    const { page: guestLegacyChild } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, parentPageId: guestParent.pageId,
      title: "Guest Legacy Child", body: "# Guest Legacy Child\n\nDetails.\n",
    });
    await client.query("DELETE FROM control.public_share_routes WHERE kind='page' AND space_id=$1 AND target_id=$2",
      [ids.space, guestLegacyChild.pageId]);
    await client.query("UPDATE data.pages SET public_id = NULL WHERE space_id=$1 AND page_id=$2",
      [ids.space, guestLegacyChild.pageId]);
    await pages.addGuests({
      requestId: r(), spaceId: ids.space, pageId: guestParent.pageId, principal: owner, emails: ["first-guest@example.com"],
    });
    const guestView = await pages.sharedReadByPublicId({
      requestId: r(), publicId: guestParent.publicId, userId: "guest-user-1", email: "first-guest@example.com",
    });
    const childEntry = guestView.page.children.find((item) => item.pageId === guestLegacyChild.pageId);
    assert.ok(childEntry?.publicId && /^[a-z0-9]{12}$/u.test(childEntry.publicId));

    // 9) PR 3: Public version history is default OFF, requires explicit opt-in, updates strong ETag,
    // strips private conversationIds, and resets to OFF on unpublish, parent restriction, or moving under a restricted parent.
    const { page: histParent } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, title: "History Parent", body: "# History Parent\n\nRoot.\n",
    });
    const { page: histChild } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, parentPageId: histParent.pageId,
      title: "History Child", body: "# History Child\n\nRevision 1 text.\n",
    });
    await pages.edit({
      requestId: r(), spaceId: ids.space, pageId: histChild.pageId, principal: owner, baseRevision: 1,
      body: "# History Child\n\nRevision 2 text.\n",
    });
    // Cannot opt into public history while unpublished.
    await assert.rejects(
      pages.publish({ requestId: r(), spaceId: ids.space, pageId: histChild.pageId, principal: owner, publicHistoryEnabled: true }),
      /Publish the page before making its version history public/,
    );
    const pubHistDefault = (await pages.publish({
      requestId: r(), spaceId: ids.space, pageId: histChild.pageId, principal: owner, published: true,
    })).page;
    const expectHistory404 = async (publicId, revision = 1) => {
      await assert.rejects(
        pages.publicHistoryByPublicId({ requestId: r(), publicId }),
        (err) => err?.status === 404,
      );
      await assert.rejects(
        pages.publicRevisionByPublicId({ requestId: r(), publicId, revision }),
        (err) => err?.status === 404,
      );
    };
    assert.equal(pubHistDefault.publicHistoryEnabled, false);
    const publicBeforeOptIn = await pages.publicReadByPublicId({ requestId: r(), publicId: pubHistDefault.publicId });
    assert.equal(publicBeforeOptIn.page.publicHistoryEnabled, false);
    await expectHistory404(pubHistDefault.publicId, 1);
    await assert.rejects(
      pages.publicHistory({ requestId: r(), spaceId: ids.space, pageId: histChild.pageId }),
      (err) => err?.status === 404,
    );

    // Explicit opt-in enables public history and busts strong ETag consistently across GET and HEAD.
    const pubHistOn = (await pages.publish({
      requestId: r(), spaceId: ids.space, pageId: histChild.pageId, principal: owner, publicHistoryEnabled: true,
    })).page;
    assert.equal(pubHistOn.publicHistoryEnabled, true);
    const publicAfterOptIn = await pages.publicReadByPublicId({ requestId: r(), publicId: pubHistDefault.publicId });
    const headAfterOptIn = await pages.publicHeadByPublicId({ requestId: r(), publicId: pubHistDefault.publicId });
    assert.equal(publicAfterOptIn.page.publicHistoryEnabled, true);
    assert.notEqual(publicAfterOptIn.etag, publicBeforeOptIn.etag);
    assert.equal(publicAfterOptIn.etag, headAfterOptIn.etag);
    const histFeed = await pages.publicHistoryByPublicId({ requestId: r(), publicId: pubHistDefault.publicId });
    assert.equal(histFeed.revisions.length, 2);
    assert.deepEqual(histFeed.revisions[0].conversationIds, []);
    const rev1 = await pages.publicRevisionByPublicId({ requestId: r(), publicId: pubHistDefault.publicId, revision: 1 });
    assert.match(rev1.body, /Revision 1 text/);

    // Restricting ancestor resets child's public_history_enabled while preserving published_at & public_slug.
    await pages.update({
      requestId: r(), spaceId: ids.space, pageId: histParent.pageId, principal: owner, accessMode: "restricted",
    });
    await expectHistory404(pubHistDefault.publicId, 1);
    // Edit a draft while hidden under the restricted parent.
    await pages.edit({
      requestId: r(), spaceId: ids.space, pageId: histChild.pageId, principal: owner, baseRevision: 2,
      body: "# History Child\n\nSecret draft while restricted.\n",
    });
    await pages.edit({
      requestId: r(), spaceId: ids.space, pageId: histChild.pageId, principal: owner, baseRevision: 3,
      body: "# History Child\n\nClean public revision 4.\n",
    });
    // Lifting parent restriction restores live publication + slug, but history MUST stay OFF until re-confirmed.
    await pages.update({
      requestId: r(), spaceId: ids.space, pageId: histParent.pageId, principal: owner, accessMode: "open",
    });
    const reopened = await pages.publicReadByPublicId({ requestId: r(), publicId: pubHistDefault.publicId });
    assert.equal(reopened.page.publicHistoryEnabled, false);
    assert.equal(reopened.page.publicSlug, "history-child");
    assert.match(reopened.page.body, /Clean public revision 4/);
    await expectHistory404(pubHistDefault.publicId, 3);

    // Re-enabling history then unpublishing resets public_history_enabled to FALSE on re-publish.
    await pages.publish({ requestId: r(), spaceId: ids.space, pageId: histChild.pageId, principal: owner, publicHistoryEnabled: true });
    await pages.publish({ requestId: r(), spaceId: ids.space, pageId: histChild.pageId, principal: owner, published: false });
    const republished = (await pages.publish({
      requestId: r(), spaceId: ids.space, pageId: histChild.pageId, principal: owner, published: true,
    })).page;
    assert.equal(republished.publicHistoryEnabled, false);
    await expectHistory404(pubHistDefault.publicId, 1);

    // Moving a published page with public history under a restricted parent also resets its subtree.
    const { page: restrictedFolder } = await pages.create({
      requestId: r(), spaceId: ids.space, principal: owner, title: "Restricted Folder", body: "# Restricted Folder\n",
      accessMode: "restricted",
    });
    await pages.publish({ requestId: r(), spaceId: ids.space, pageId: histChild.pageId, principal: owner, publicHistoryEnabled: true });
    await pages.update({
      requestId: r(), spaceId: ids.space, pageId: histChild.pageId, principal: owner, parentPageId: restrictedFolder.pageId,
    });
    await pages.update({
      requestId: r(), spaceId: ids.space, pageId: restrictedFolder.pageId, principal: owner, accessMode: "open",
    });
    const afterMoveOpen = await pages.publicReadByPublicId({ requestId: r(), publicId: pubHistDefault.publicId });
    assert.equal(afterMoveOpen.page.publicHistoryEnabled, false);
    await expectHistory404(pubHistDefault.publicId, 1);
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("pages: delegated Hub Agent and system housekeeping principals preserve distinct author identity and suggest-only rules", async () => {
  const { client, ids, pages, owner } = await pageTest("delegated-agent-identity");
  try {
    const r = () => crypto.randomUUID();
    const organizer = {
      kind: "agent",
      id: "memory-organizer:codex",
      label: "Memory Organizer (codex)",
      harness: "codex",
      ownerUserId: ids.owner,
    };
    const { page } = await pages.create({
      requestId: r(),
      spaceId: ids.space,
      principal: organizer,
      title: "Delegated Page",
      body: "# Delegated Page\n\n## Status\n\nInitial\n",
    });
    const rev1 = (await pages.read({ requestId: r(), spaceId: ids.space, pageId: page.pageId, principal: owner })).page;
    assert.deepEqual(rev1.revisionInfo.authors, [{
      kind: "agent",
      id: "memory-organizer:codex",
      label: "Memory Organizer (codex)",
      ownerUserId: ids.owner,
      harness: "codex",
    }]);

    // Direct edit on an open non-suggest-only page commits as the delegated agent with its harness.
    const edited = await pages.edit({
      requestId: r(),
      spaceId: ids.space,
      pageId: page.pageId,
      principal: organizer,
      baseRevision: 1,
      body: "# Delegated Page\n\n## Status\n\nUpdated by organizer\n",
      conversationIds: [ids.open],
    });
    assert.equal(edited.revision.kind, "edit");
    assert.deepEqual(edited.revision.authors, [{
      kind: "agent",
      id: "memory-organizer:codex",
      label: "Memory Organizer (codex)",
      ownerUserId: ids.owner,
      harness: "codex",
    }]);

    // System housekeeping edit keeps member authority while recording a distinct system author id.
    const retired = await pages.edit({
      requestId: r(),
      spaceId: ids.space,
      pageId: page.pageId,
      principal: {
        kind: "user",
        id: ids.owner,
        label: "Norn auto-retire",
        system: true,
        authorId: "system:norn-auto-retire",
      },
      baseRevision: 2,
      body: "# Delegated Page\n\n## Status\n\nCleaned up\n",
      conversationIds: [ids.open],
    });
    assert.equal(retired.revision.kind, "edit");
    assert.deepEqual(retired.revision.authors, [{
      kind: "user",
      id: "system:norn-auto-retire",
      label: "Norn auto-retire",
      ownerUserId: ids.owner,
      system: true,
    }]);

    // On a suggest-only page, the delegated agent edit becomes a suggestion instead of failing auth.
    await pages.update({
      requestId: r(),
      spaceId: ids.space,
      pageId: page.pageId,
      principal: owner,
      agentSuggestOnly: true,
    });
    const suggested = await pages.edit({
      requestId: r(),
      spaceId: ids.space,
      pageId: page.pageId,
      principal: organizer,
      baseRevision: 3,
      body: "# Delegated Page\n\n## Status\n\nSuggested update\n",
      conversationIds: [ids.open],
    });
    assert.equal(suggested.revision.kind, "suggestion");
    assert.deepEqual(suggested.revision.authors, [{
      kind: "agent",
      id: "memory-organizer:codex",
      label: "Memory Organizer (codex)",
      ownerUserId: ids.owner,
      harness: "codex",
    }]);
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});

integration("open bundle preserves edit attribution, display priority, revision fences, and 2-query combined gate+edits budget", async () => {
  const { client, ids, pages, owner, agent, viewer } = await pageTest("bundle-display");
  try {
    const request = () => ({ requestId: crypto.randomUUID(), spaceId: ids.space, principal: owner });
    const make = async (title) => (await pages.create({ ...request(), title, body: `# ${title}\n\nDraft.\n` })).page;
    const pair = [await make("North"), await make("South")].sort((a, b) => a.pageId.localeCompare(b.pageId));
    const inline = await make("Inline");
    const messageIds = ["first", "last"];
    const time = Date.now();
    for (const [i, { pageId, title }] of pair.entries()) {
      await pages.edit({ ...request(), pageId, principal: agent, baseRevision: 1, conversationIds: [ids.open],
        body: `# ${title}\n\nDone.\n` });
      await client.query("UPDATE data.page_revisions SET created_at=$3 WHERE space_id=$1 AND page_id=$2 AND revision=2",
        [ids.space, pageId, new Date(time + 60000 * i + 30000)]);
      await client.query(`INSERT INTO data.messages
        (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
         message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,legacy_body,created_at)
        VALUES ($1,$2,$3,$4,1,'agent',$5,'xmatrix.message.text','hash','inline','inline',$6,$6,$3,'Done',$6)`,
        [ids.space, ids.open, messageIds[i], i + 1, ids.instance, new Date(time + 60000 * (i + 1))]);
    }
    const reference = await pages.conversationPageEdits({ requestId: crypto.randomUUID(),
      principal: owner, conversationId: ids.open, messageIds });
    assert.equal(reference.edits.length, 2);
    const revision = reference.contentAuthority.contentRevision;
    const read = (overrides = {}) => pages.readOpenBundleEditsAndPages({
      ...request(), conversationId: ids.open,
      agentMessageIds: messageIds, expectedContentRevision: revision,
      messageOrderIds: messageIds, inlineEmbedPageIds: [inline.pageId], inlineChipOnlyPageIds: pair.map(p => p.pageId),
      trailBlockPageIds: [], trailEditedPageIds: [], linkedCandidates: [],
      maxDocuments: 1, maxRevisions: 1, maxSummaries: 2, maxLinkedPages: 1, ...overrides,
    });
    for (const i of [1, 0]) {
      const { pageId, title } = pair[i];
      const queries = [];
      const origQuery = client.query.bind(client);
      client.query = async (q, ...rest) => {
        const sql = typeof q === "string" ? q : (q && typeof q === "object" && "text" in q ? String(q.text) : "");
        if (sql.includes("edit_rows_json")) queries.push("gate_and_edits");
        else if (sql.includes(" AS rows_json")) queries.push("edits_only");
        else if (sql.includes("tree_rows_json")) queries.push("gate_only");
        else if (sql.includes("block_layouts_json")) queries.push("pages");
        return origQuery(q, ...rest);
      };
      let result;
      try {
        result = await read({ messageOrderIds: [messageIds[1 - i], messageIds[i]] });
      } finally {
        client.query = origQuery;
      }
      assert.deepEqual(queries, ["gate_and_edits", "pages"]);
      assert.deepEqual(result.pageEdits, reference);
      assert.deepEqual(Object.keys(result.pageDocuments), [pageId]);
      assert.equal(result.pageDocuments[pageId].body, `# ${title}\n\nDone.\n`);
      const base = `${pageId}:1`;
      assert.deepEqual(Object.keys(result.pageRevisions), [base]);
      assert.equal(result.pageRevisions[base].body, `# ${title}\n\nDraft.\n`);
      assert.deepEqual(result.summaries.map(s => s.pageId), [pair[1 - i].pageId]);
    }
    for (const expectedContentRevision of [revision + 1, null]) {
      const result = await read({ expectedContentRevision });
      assert.equal(Object.hasOwn(result, "pageEdits"), false);
      assert.deepEqual(Object.keys(result.pageDocuments), [inline.pageId]);
      assert.deepEqual(result.pageRevisions, {});
    }
    await assert.rejects(read({ principal: viewer, conversationId: ids.closed }), code("channel_not_found"));
    for (const { pageId } of pair) {
      const { removed } = await pages.unlinkPage({ ...request(), conversationId: ids.open, pageId });
      assert.ok(removed > 0);
    }
    const unlinked = await read();
    assert.deepEqual(unlinked.pageEdits, { ...reference, edits: [] });
    assert.deepEqual(Object.keys(unlinked.pageDocuments), [inline.pageId]);
    assert.deepEqual(unlinked.pageRevisions, {});
  } finally {
    await cleanup(client, ids);
    await client.end();
  }
});
