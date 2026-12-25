import assert from "node:assert/strict";
import { Client } from "pg";
import { pageChangedBlocks, pageTitleLine } from "@xmatrix/protocol";
import { PageControlError, PostgresPageRepository } from "../dist/index.js";
import { dueBriefingReaders, renamedPageBody } from "../dist/page-control.js";
import { migratedPageId, PostgresPageMigrationRepository } from "../dist/page-migration.js";
import { assertControlError, expectErrorCode as code } from "./pg-seed.fixture.mjs";
import { withPageFixture } from "./page-fixture.fixture.mjs";
import { connectionString, integration, postgresDatabase as database } from "./postgres-database.fixture.mjs";

const r = () => crypto.randomUUID();

integration("pages: commits and discussion links accept generated slugs starting with separators", async () => {
  await withPageFixture("page-heading-slugs", async ({ ids, call, owner }) => {
    const before = "# Plan\n";
    const { page } = await call("create", { principal: owner, body: before });
    const body = `${before}\n## 🚀 Launch\n\nReady\n\n## _Private\n\nNotes\n\n## ---\n\nRule\n\n## 🚀 Launch\n\nAgain\n`;
    const blockIds = pageChangedBlocks(before, body);
    assert.deepEqual(blockIds, ["plan", "-launch", "_private", "---", "-launch-1"]);
    assert.equal((await call("edit", { principal: owner, pageId: page.pageId, baseRevision: 1, body, blockIds, conversationIds: [ids.open] })).page.headRevision, 2);
    assert.equal((await call("read", { principal: owner, pageId: page.pageId })).page.body, body);
    assert.deepEqual((await call("links", { principal: owner, pageId: page.pageId })).links.map((l) => l.blockId).sort(), [...blockIds].sort());
    assert.equal((await call("read", { principal: owner, pageId: page.pageId, conversationId: ids.open, blockId: "-launch" })).page.headRevision, 2);
    assert.equal((await call("link", { principal: owner, pageId: page.pageId, conversationId: ids.open, blockId: "_private", source: "manual" })).link.blockId, "_private");

    for (const blockId of ["with space", "a/b", "a?b", "a#b", "🚀", "-".repeat(201)]) {
      await assert.rejects(call("edit", { principal: owner, pageId: page.pageId, baseRevision: 2, body: `${body}\nRejected\n`, blockIds: [blockId] }), code("invalid_block_id"));
      await assert.rejects(call("link", { principal: owner, pageId: page.pageId, conversationId: ids.open, blockId, source: "manual" }), code("invalid_block_id"));
    }
    assert.equal((await call("read", { principal: owner, pageId: page.pageId })).page.headRevision, 2);
  });
});

integration("pages: summaries, change results, Overview seen/handled state, and permission boundaries", async () => {
  await withPageFixture("page-results", async ({ client, ids, call, owner, member, viewer, agent }) => {
    const summaryOf = async () => (await call("tree", { principal: owner })).pages[0].summary;
    const overview = (principal = owner) => call("overview", { principal });
    const { page } = await call("create", { principal: owner, title: "Plan", body: "# Plan\n\n## Status\n\nPlanned\n" });
    const pageId = page.pageId;
    assert.equal(await summaryOf(), null);
    assert.deepEqual(await overview(), { seenAt: null, results: [], handled: [] });

    const written = await call("setSummary", { principal: agent, pageId, baseRevision: 1, summary: "  Ready:\n 41 of 47  " });
    assert.equal(written.summary.text, "Ready: 41 of 47");
    assert.deepEqual(await summaryOf(), written.summary);
    assert.deepEqual(await call("recordSummary", { pageId, revision: 1, summary: "Planned" }), { recorded: true });
    assert.deepEqual((await overview()).results, []);

    await call("edit", { principal: owner, pageId, baseRevision: 1, body: "# Plan\n\n## Status\n\nOn beta\n", conversationIds: [ids.open] });
    assert.equal((await summaryOf()).revision, 1);
    await assert.rejects(call("setSummary", { principal: agent, pageId, baseRevision: 1, summary: "Late" }), code("page_summary_stale"));
    assert.equal((await call("setSummary", { principal: owner, pageId, baseRevision: 2, summary: "One" })).summary.revision, 2);
    await assert.rejects(call("setSummary", { principal: viewer, pageId, baseRevision: 2, summary: "No" }), code("page_edit_forbidden"));
    for (const summary of ["", "   ", "x".repeat(241)]) {
      await assert.rejects(call("setSummary", { principal: owner, pageId, baseRevision: 2, summary }), code("invalid_request"));
    }

    assert.deepEqual(await call("recordSummary", { pageId, revision: 1, summary: "Late", result: { kind: "shipped", text: "Late" } }), { recorded: false });
    assert.deepEqual((await overview()).results, []);
    for (const result of [{ kind: "none", text: "x" }, { kind: "shipped", text: "  " }, { kind: "shipped", text: "x".repeat(241) }]) {
      await assert.rejects(call("recordSummary", { pageId, revision: 2, summary: "On beta", result }), code("invalid_request"));
    }
    assert.deepEqual(await call("recordSummary", { pageId, revision: 2, summary: "On beta", result: { kind: "shipped", text: " Replay\n is on beta " } }), { recorded: true });
    assert.deepEqual((await call("read", { principal: owner, pageId })).page.revisionInfo.result, { kind: "shipped", text: "Replay is on beta" });
    assert.equal((await call("read", { principal: owner, pageId, revision: 1 })).page.revisionInfo.result, undefined);

    const treeAtRev2 = (await call("tree", { principal: owner })).pages.find((e) => e.pageId === pageId);
    assert.ok(treeAtRev2?.lastEditedAt);
    assert.deepEqual(treeAtRev2?.lastEditedBy?.map((a) => a.id), [ids.owner]);
    assert.deepEqual(
      treeAtRev2?.latestResult ? { ...treeAtRev2.latestResult, createdAt: "" } : null,
      { revision: 2, kind: "shipped", text: "Replay is on beta", block: { id: "status", title: "Status" }, createdAt: "" },
    );
    const [result, ...more] = (await overview()).results;
    assert.deepEqual(more, []);
    assert.deepEqual({ ...result, createdAt: "", authors: result.authors.map((a) => a.id) }, {
      pageId, title: "Plan", revision: 2, kind: "shipped", text: "Replay is on beta",
      block: { id: "status", title: "Status" }, createdAt: "", authors: [ids.owner], conversationIds: [ids.open],
    });
    assert.ok(Date.parse(result.createdAt) <= Date.now());

    const past = new Date(Date.parse(result.createdAt) - 60_000).toISOString();
    assert.equal((await call("markOverviewSeen", { principal: owner, through: result.createdAt })).seenAt, result.createdAt);
    assert.equal((await call("markOverviewSeen", { principal: owner, through: past })).seenAt, result.createdAt);
    const capped = (await call("markOverviewSeen", { principal: owner, through: "2999-01-01T00:00:00.000Z" })).seenAt;
    assert.ok(Date.parse(capped) <= Date.now() + 5_000);
    assert.equal((await overview()).seenAt, capped);
    await assert.rejects(call("markOverviewSeen", { principal: owner, through: "soon" }), code("invalid_request"));

    await call("markResultHandled", { principal: owner, pageId, revision: 2 });
    assert.deepEqual((await overview()).handled.map(({ at: _at, ...m }) => m), [{ pageId, revision: 2, conversationId: null }]);
    await call("markResultHandled", { principal: owner, pageId, revision: 2, conversationId: ids.open });
    await call("markResultHandled", { principal: owner, pageId, revision: 2 });
    assert.deepEqual((await overview()).handled.map(({ at: _at, ...m }) => m), [{ pageId, revision: 2, conversationId: ids.open }]);
    await assert.rejects(call("markResultHandled", { principal: owner, pageId, revision: 1 }), code("page_result_not_found"));

    const others = await overview(member);
    assert.deepEqual([others.seenAt, others.results.length, others.handled], [null, 1, []]);
    for (const method of ["overview", "markOverviewSeen", "markResultHandled"]) {
      await assert.rejects(call(method, { principal: agent, pageId, revision: 2, through: past }), code("page_overview_human_only"));
    }
    await call("update", { principal: owner, pageId, accessMode: "restricted" });
    assert.deepEqual((await overview(member)).results, []);
    await assert.rejects(call("markResultHandled", { principal: member, pageId, revision: 2 }), code("page_not_found"));

    await call("edit", { principal: owner, pageId, baseRevision: 2, body: "# Plan\n\n## Status\n\nOn beta\n\n## Risks\n\nLate reviews\n" });
    await call("recordSummary", { pageId, revision: 3, summary: "On beta, one risk", result: { kind: "problem", text: "Reviews are late" } });
    assert.deepEqual((await overview()).results.map((i) => [i.revision, i.kind, i.block?.id]), [[3, "problem", "risks"], [2, "shipped", "status"]]);
    await call("remove", { principal: owner, pageId });
    const left = await client.query(`SELECT (SELECT count(*) FROM data.page_results WHERE space_id=$1)::int AS results,
      (SELECT count(*) FROM data.page_result_marks WHERE space_id=$1)::int AS marks`, [ids.space]);
    assert.deepEqual(left.rows[0], { results: 0, marks: 0 });
  });
});

integration("pages: briefings and Overview briefing readers lifecycle", async () => {
  await withPageFixture("page-briefing", async ({ client, ids, call, owner, member, agent }) => {
    const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
    const changed = (principal, from = ago(60), to = ago(-1)) => call("briefingChanges", { principal, from, to });
    const spans = (principal, from = ago(60), to = ago(-1)) => call("briefingSpans", { principal, from, to });
    assert.deepEqual(await changed(owner), { changes: [], standing: [] });

    const { page: plan } = await call("create", { principal: owner, title: "Plan", body: "# Plan\n\nPlanned\n" });
    const { page: budget } = await call("create", { principal: owner, parentPageId: plan.pageId, title: "Budget", body: "# Budget\n\n100\n" });
    await call("edit", { principal: owner, pageId: plan.pageId, baseRevision: 1, body: "# Plan\n\nOn beta\n" });
    await call("edit", { principal: owner, pageId: plan.pageId, baseRevision: 2, body: "# Plan\n\nOn beta\n\nTwo users\n" });
    await call("recordSummary", { pageId: plan.pageId, revision: 3, summary: "On beta, two users" });
    await client.query("UPDATE data.page_revisions SET created_at=now() - interval '2 days' WHERE space_id=$1 AND page_id=$2 AND revision=1", [ids.space, plan.pageId]);

    const { changes, standing } = await changed(owner);
    assert.deepEqual(changes.map((c) => [c.path, c.fromRevision, c.revision, c.before.trim(), c.after.trim()]), [
      [["Plan"], 1, 3, "# Plan\n\nPlanned", "# Plan\n\nOn beta\n\nTwo users"],
      [["Plan", "Budget"], 0, 1, "", "# Budget\n\n100"],
    ]);
    assert.deepEqual(changes.map((c) => c.summary), ["On beta, two users", null]);
    assert.ok(Date.parse(changes[0].at) > Date.parse(changes[1].at) - 60_000);
    assert.deepEqual(standing, [{ path: ["Plan"], summary: "On beta, two users" }]);
    assert.deepEqual((await spans(owner)).map((s) => [s.pageId, s.title, s.fromRevision, s.revision, s.at]),
      changes.map((c) => [c.pageId, c.path.at(-1), c.fromRevision, c.revision, c.at]));
    assert.deepEqual(await spans(owner, ago(60 * 24 * 30 - 60), ago(60 * 24 * 29)), []);
    await assert.rejects(spans(owner, ago(0), ago(60)), code("invalid_request"));
    assert.equal((await changed(owner, ago(60 * 24 * 365), ago(-1))).changes.length, 2);
    assert.deepEqual((await changed(owner, ago(60 * 24 * 3), ago(-1))).changes.map((c) => [c.path.at(-1), c.fromRevision, c.revision]), [["Plan", 0, 3], ["Budget", 0, 1]]);
    assert.deepEqual((await changed(owner, ago(60 * 24 * 3), ago(60 * 24))).changes.map((c) => [c.fromRevision, c.revision]), [[0, 1]]);
    for (const [from, to] of [["soon", ago(0)], [ago(0), ago(60)], [ago(60 * 24 * 400), ago(0)]]) {
      await assert.rejects(changed(owner, from, to), code("invalid_request"));
    }
    await call("update", { principal: owner, pageId: budget.pageId, accessMode: "restricted" });
    assert.deepEqual((await changed(member)).changes.map((c) => c.path), [["Plan"]]);
    assert.deepEqual((await spans(member)).map((s) => s.title), ["Plan"]);
    await assert.rejects(changed(agent), code("page_overview_human_only"));
    await assert.rejects(spans(agent), code("page_overview_human_only"));

    const sourceHash = "a".repeat(64);
    const base = Date.now();
    const at = (minutes) => new Date(base - minutes * 60_000).toISOString();
    const stretch = { readerUserId: ids.owner, from: at(60), to: at(-60) };
    const read = (hash = sourceHash, reader = ids.owner) => call("readBriefing", { ...stretch, sourceHash: hash, readerUserId: reader });
    const briefing = async () => (await read()).briefing;
    const begin = (staleAfterMs = 60_000, hash = sourceHash, retryAfterMs = 600_000) => call("startBriefing", {
      ...stretch, sourceHash: hash, source: [{ pageId: plan.pageId }], staleAfterMs, retryAfterMs,
    });
    assert.deepEqual(await read(), { briefing: null, earlier: null });
    assert.deepEqual(await begin(), { started: true });
    assert.deepEqual(await begin(), { started: false });
    assert.equal((await briefing()).state, "running");
    assert.deepEqual(await call("recordBriefing", { sourceHash, body: null }), { recorded: true });
    assert.equal((await briefing()).state, "failed");
    assert.deepEqual(await begin(), { started: true });
    assert.deepEqual(await begin(0, sourceHash, 0), { started: true });
    assert.deepEqual(await call("recordBriefing", { sourceHash, body: { text: "Two users on beta." } }), { recorded: true });
    assert.deepEqual([(await briefing()).state, (await briefing()).body], ["done", { text: "Two users on beta." }]);
    assert.deepEqual(await begin(0), { started: false });
    assert.deepEqual(await call("recordBriefing", { sourceHash, body: { text: "Late." } }), { recorded: false });
    await assert.rejects(read("nope"), code("invalid_request"));

    const moved = "b".repeat(64);
    assert.equal((await read()).earlier, null);
    const { earlier: { writtenAt, ...earlier }, ...first } = await read(moved);
    assert.deepEqual({ ...first, earlier }, { briefing: null, earlier: { body: { text: "Two users on beta." }, source: [{ pageId: plan.pageId }] } });
    assert.equal(writtenAt, (await briefing()).writtenAt);
    assert.ok(Date.now() - Date.parse(writtenAt) < 60_000);
    assert.equal((await read(moved, ids.member)).earlier, null);
    const readOf = (from, to) => call("readBriefing", { readerUserId: ids.owner, from, to, sourceHash: moved });
    assert.equal((await readOf(at(0), at(-120))).earlier.body.text, "Two users on beta.");
    assert.equal((await readOf(at(0), at(-60))).earlier, null);
    assert.equal((await readOf(at(120), at(0))).earlier, null);
    assert.deepEqual(await begin(60_000, moved), { started: true });
    assert.equal((await read(moved)).earlier.body.text, "Two users on beta.");
    await call("recordBriefing", { sourceHash: moved, body: { text: "Three users on beta." } });
    assert.equal((await read(moved)).earlier, null);

    const failing = "c".repeat(64);
    for (const expected of [true, true, false, false]) {
      assert.deepEqual(await begin(60_000, failing), { started: expected });
      await call("recordBriefing", { sourceHash: failing, body: null });
    }
    assert.deepEqual(await begin(60_000, failing, 0), { started: true });
    await call("recordBriefing", { sourceHash: failing, body: null });
    assert.deepEqual(await begin(60_000, failing), { started: true });

    // Briefing readers queue & placement fence
    const due = async () => (await dueBriefingReaders(database(client), { requestId: r(), shardId: "shard-0", limit: 100 })).filter((x) => x.spaceId === ids.space);
    const row = async (userId) => (await client.query(`SELECT time_zone, due_at, due_at - now() AS wait, now() - opened_at AS opened FROM data.page_briefing_readers WHERE space_id=$1 AND user_id=$2`, [ids.space, userId])).rows[0];
    const soon = new Date(Date.now() + 5 * 60_000).toISOString();
    const reader = (userId, timeZone) => ({ spaceId: ids.space, userId, timeZone });
    await call("briefingsDue", { at: soon });
    assert.deepEqual(await due(), []);
    await call("noteBriefingReader", { userId: ids.owner, timeZone: "Asia/Shanghai", behind: false });
    assert.deepEqual([(await row(ids.owner)).time_zone, (await row(ids.owner)).due_at], ["Asia/Shanghai", null]);
    await assert.rejects(call("noteBriefingReader", { userId: ids.owner, timeZone: "x".repeat(65), behind: false }), code("invalid_request"));
    await client.query("UPDATE data.page_briefing_readers SET opened_at=now() - interval '5 minutes' WHERE space_id=$1", [ids.space]);
    await call("noteBriefingReader", { userId: ids.owner, timeZone: "Asia/Shanghai", behind: false });
    assert.ok((await row(ids.owner)).opened.minutes >= 4);
    await call("noteBriefingReader", { userId: ids.owner, timeZone: "Europe/Berlin", behind: false });
    assert.deepEqual([(await row(ids.owner)).time_zone, (await row(ids.owner)).opened.minutes ?? 0], ["Europe/Berlin", 0]);
    await call("noteBriefingReader", { userId: ids.member, timeZone: "America/New_York", behind: true });
    assert.deepEqual(await due(), [reader(ids.member, "America/New_York")]);
    await call("briefingsDue", { at: soon });
    assert.deepEqual([(await row(ids.owner)).due_at.toISOString(), (await row(ids.member)).wait.minutes ?? 0], [soon, 0]);
    assert.deepEqual(await due(), [reader(ids.member, "America/New_York")]);
    assert.deepEqual(await call("takeBriefingReader", { userId: ids.member }), reader(ids.member, "America/New_York"));
    assert.equal(await call("takeBriefingReader", { userId: ids.member }), null);
    assert.equal(await call("takeBriefingReader", { userId: ids.owner }), null);
    assert.deepEqual(await due(), []);
    await call("briefingsDue", { at: soon });
    assert.equal((await row(ids.member)).due_at.toISOString(), soon);
    const sooner = new Date(Date.now() + 60_000).toISOString(), later = new Date(Date.now() + 3_600_000).toISOString();
    await call("briefingReaderDueAt", { userId: ids.member, at: later });
    assert.equal((await row(ids.member)).due_at.toISOString(), soon);
    await call("briefingReaderDueAt", { userId: ids.member, at: sooner });
    assert.equal((await row(ids.member)).due_at.toISOString(), sooner);
    await client.query("UPDATE data.page_briefing_readers SET due_at=NULL WHERE space_id=$1 AND user_id=$2", [ids.space, ids.member]);
    await call("briefingReaderDueAt", { userId: ids.member, at: later });
    assert.equal((await row(ids.member)).due_at.toISOString(), later);
    await client.query(`UPDATE data.page_briefing_readers SET due_at=now() - (CASE WHEN user_id=$2 THEN interval '2 minutes' ELSE interval '1 minute' END) WHERE space_id=$1`, [ids.space, ids.owner]);
    assert.deepEqual(await due(), [reader(ids.owner, "Europe/Berlin"), reader(ids.member, "America/New_York")]);
    await client.query("UPDATE data.page_briefing_readers SET opened_at=now() - interval '8 days' WHERE space_id=$1 AND user_id=$2", [ids.space, ids.owner]);
    assert.equal(await call("takeBriefingReader", { userId: ids.owner }), null);
    assert.equal((await row(ids.owner)).due_at, null);
    await call("briefingsDue", { at: soon });
    assert.equal((await row(ids.owner)).due_at, null);
    await call("noteBriefingReader", { userId: ids.owner, timeZone: "Europe/Berlin", behind: true });
    assert.equal((await row(ids.owner)).wait.minutes ?? 0, 0);
    assert.equal((await due()).length, 2);
    await client.query("UPDATE control.space_placement SET state='blocked' WHERE space_id=$1", [ids.space]);
    assert.deepEqual(await due(), []);
  });
});

integration("pages: read state, co-writing, unlinking, recent changes, and search", async () => {
  await withPageFixture("page-reads-cowrite", async ({ client, ids, pages, call, owner, member, viewer, agent }) => {
    // 1. Read state monotonicity & removal cleanup
    const { page: readPage } = await call("create", { principal: owner, title: "ReadPlan", body: "# ReadPlan\n" });
    for (const body of ["# ReadPlan\n\nOne\n", "# ReadPlan\n\nTwo\n"]) {
      const { page: head } = await call("read", { principal: owner, pageId: readPage.pageId });
      await call("edit", { principal: owner, pageId: readPage.pageId, baseRevision: head.headRevision, body });
    }
    assert.deepEqual(await call("readState", { principal: viewer, pageId: readPage.pageId }), { revision: null });
    assert.deepEqual(await call("markRead", { principal: viewer, pageId: readPage.pageId, revision: 2 }), { revision: 2 });
    assert.deepEqual(await call("markRead", { principal: viewer, pageId: readPage.pageId, revision: 1 }), { revision: 2 });
    assert.deepEqual(await call("markRead", { principal: viewer, pageId: readPage.pageId, revision: 99 }), { revision: 3 });
    assert.deepEqual(await call("readState", { principal: owner, pageId: readPage.pageId }), { revision: null });
    await call("markRead", { principal: owner, pageId: readPage.pageId, revision: 3 });
    assert.deepEqual(await call("readState", { principal: owner, pageId: readPage.pageId }), { revision: 3 });
    await call("markRead", { principal: owner, pageId: readPage.pageId, revision: 2 });
    const readIn = async (p) => (await call("tree", { principal: p })).pages.find((x) => x.pageId === readPage.pageId).readRevision;
    assert.deepEqual([await readIn(viewer), await readIn(owner), await readIn(agent)], [3, 3, null]);
    await assert.rejects(call("readState", { principal: agent, pageId: readPage.pageId }), code("page_read_state_human_only"));
    await assert.rejects(call("markRead", { principal: agent, pageId: readPage.pageId, revision: 1 }), code("page_read_state_human_only"));
    await assert.rejects(call("markRead", { principal: { kind: "user", id: "stranger" }, pageId: readPage.pageId, revision: 1 }), code("space_not_found"));
    await call("remove", { principal: owner, pageId: readPage.pageId });
    assert.equal((await client.query("SELECT 1 FROM data.page_reads WHERE space_id=$1", [ids.space])).rows.length, 0);

    // 2. Co-writing & suggestions
    const { page: cw } = await call("create", { principal: owner, title: "Plan", body: "# Plan\n\nOne\n" });
    await assert.rejects(call("startCoWriting", { principal: member, pageId: cw.pageId, conversationId: ids.open }), code("page_link_not_found"));
    await call("link", { principal: member, conversationId: ids.open, pageId: cw.pageId, source: "manual" });
    await assert.rejects(call("startCoWriting", { principal: agent, pageId: cw.pageId, conversationId: ids.open }), code("page_co_writing_human_only"));
    await assert.rejects(call("startCoWriting", { principal: viewer, pageId: cw.pageId, conversationId: ids.open }), code("page_edit_forbidden"));
    await call("startCoWriting", { principal: member, pageId: cw.pageId, conversationId: ids.open });
    const edited = await call("edit", { principal: agent, pageId: cw.pageId, baseRevision: 1, body: "# Plan\n\nOne and two\n", conversationIds: [ids.open] });
    assert.deepEqual([edited.revision.kind, edited.page.headRevision], ["edit", 2]);
    await call("update", { principal: owner, pageId: cw.pageId, agentSuggestOnly: true });
    const suggested = await call("edit", { principal: agent, pageId: cw.pageId, baseRevision: 2, body: "# Plan\n\nOne and two, maybe three\n", conversationIds: [ids.open] });
    assert.deepEqual([suggested.revision.kind, suggested.page.headRevision], ["suggestion", 2]);
    const waiting = async () => (await call("suggestions", { principal: viewer, pageId: cw.pageId })).suggestions.map((s) => [s.revision, s.basedOnRevision]);
    assert.deepEqual(await waiting(), [[3, 2]]);
    await assert.rejects(call("reviewSuggestions", { principal: agent, pageId: cw.pageId, through: 3 }), code("page_suggestion_review_human_only"));
    assert.deepEqual(await call("reviewSuggestions", { principal: member, pageId: cw.pageId, through: 99 }), { reviewedThrough: 3 });
    assert.deepEqual(await waiting(), []);
    assert.deepEqual(await call("endCoWriting", { principal: member, pageId: cw.pageId, conversationId: ids.open }), { ended: true });
    assert.equal((await client.query("SELECT stopped FROM data.page_co_writing WHERE space_id=$1 AND conversation_id=$2", [ids.space, ids.open])).rows[0].stopped, true);
    assert.deepEqual(await call("coWritersToWake", { pageId: cw.pageId }), []);
    await client.query("UPDATE data.page_co_writing SET stopped=NULL, ended_at=now() WHERE space_id=$1 AND conversation_id=$2", [ids.space, ids.open]);
    assert.deepEqual((await call("coWritersToWake", { pageId: cw.pageId })).map((w) => w.conversationId), [ids.open]);
    assert.deepEqual(await call("reopenCoWriting", { pageId: cw.pageId, conversationId: ids.open }), { reopened: true });
    assert.equal((await client.query("SELECT ended_at FROM data.page_co_writing WHERE space_id=$1 AND conversation_id=$2", [ids.space, ids.open])).rows[0].ended_at, null);
    await call("remove", { principal: owner, pageId: cw.pageId });
    assert.equal((await client.query("SELECT 1 FROM data.page_co_writing WHERE space_id=$1", [ids.space])).rows.length, 0);

    // 3. Unlinking keeps page out until explicit link
    const linked = async () => (await pages.conversationPages({ requestId: r(), conversationId: ids.open, principal: member })).pages.map((p) => p.pageId);
    const { page: ul } = await call("create", { principal: owner, title: "UnlinkPlan", body: "# UnlinkPlan\n\n## Status\n\nOne\n" });
    await call("read", { principal: agent, pageId: ul.pageId, conversationId: ids.open, blockId: "status" });
    assert.deepEqual(await linked(), []);
    await call("link", { principal: member, conversationId: ids.open, pageId: ul.pageId, source: "manual" });
    await call("startCoWriting", { principal: member, pageId: ul.pageId, conversationId: ids.open });
    assert.deepEqual(await linked(), [ul.pageId]);
    const { page: looked } = await call("create", { principal: owner, title: "Background", body: "# Background\n" });
    await call("read", { principal: agent, pageId: looked.pageId, conversationId: ids.open });
    const afterRead = await pages.conversationPages({ requestId: r(), conversationId: ids.open, principal: member });
    assert.deepEqual(afterRead.pages.map((i) => i.pageId), [ul.pageId]);
    assert.deepEqual(afterRead.readOnlyPageIds, []);
    await call("remove", { principal: owner, pageId: looked.pageId });
    assert.deepEqual(await call("unlinkPage", { principal: member, pageId: ul.pageId, conversationId: ids.open }), { removed: 1 });
    assert.deepEqual(await linked(), []);
    assert.deepEqual(await call("coWritersToWake", { pageId: ul.pageId }), []);
    await call("read", { principal: agent, pageId: ul.pageId, conversationId: ids.open });
    await call("edit", { principal: agent, pageId: ul.pageId, baseRevision: 1, body: "# UnlinkPlan\n\n## Status\n\nTwo\n", conversationIds: [ids.open], blockIds: ["status"] });
    assert.deepEqual(await pages.linkReferences({ requestId: r(), conversationId: ids.open, principal: agent, pageIds: [ul.pageId] }), { linked: [] });
    assert.deepEqual(await linked(), []);
    await call("link", { principal: member, conversationId: ids.open, pageId: ul.pageId, source: "manual" });
    assert.deepEqual(await linked(), [ul.pageId]);
    await call("read", { principal: agent, pageId: ul.pageId, conversationId: ids.open, blockId: "status" });
    assert.equal((await call("links", { principal: member, conversationId: ids.open })).links.length, 1);
    await call("edit", { principal: agent, pageId: ul.pageId, baseRevision: 2, body: "# UnlinkPlan\n\n## Status\n\nThree\n", conversationIds: [ids.open], blockIds: ["status"] });
    assert.equal((await call("links", { principal: member, conversationId: ids.open })).links.find((l) => l.pageId === ul.pageId && l.blockId === "status")?.source, "edit");
    await assert.rejects(call("unlinkPage", { principal: member, pageId: ul.pageId, conversationId: ids.closed }), code("channel_not_found"));
    await call("unlinkPage", { principal: agent, pageId: ul.pageId, conversationId: ids.open });
    await call("remove", { principal: owner, pageId: ul.pageId });
    assert.equal((await client.query("SELECT 1 FROM data.page_unlinks WHERE space_id=$1", [ids.space])).rows.length, 0);

    // 4. Recent changes & search
    const { page: plan } = await call("create", { principal: owner, title: "Plan", body: "# Plan\n\n## Goals\n- ship\n" });
    const { page: notes } = await call("create", { principal: owner, title: "Notes", body: "Hello\n" });
    await call("create", { principal: owner, title: "Finance", body: "# Finance\nsecret ledger\n", accessMode: "restricted" });
    await call("edit", { principal: owner, pageId: plan.pageId, baseRevision: 1, body: "# Plan\n\n## Goals\n- ship\n- **Sentry** native install [passed](https://example.com)\n" });
    const shown = (ch) => ch.map((c) => [c.title, c.block?.id ?? null, c.gist, c.created]);
    assert.deepEqual(shown((await call("recentChanges", { principal: member })).changes), [["Plan", "goals", "Sentry native install passed", false], ["Notes", null, null, true]]);
    assert.deepEqual(shown((await call("recentChanges", { principal: owner })).changes).map(([t]) => t), ["Plan", "Finance", "Notes"]);
    const [latest] = (await call("recentChanges", { principal: owner, limit: 1 })).changes;
    assert.deepEqual([latest.revision, latest.block.title, latest.authors.map((a) => a.id)], [2, "Goals", [ids.owner]]);
    const { page: styled } = await call("create", { principal: owner, title: "Styled", body: "## Goals\n* ship\n\n## Next\nIdle\n" });
    await call("edit", { principal: owner, pageId: styled.pageId, baseRevision: 1, body: "# Styled\n\n## Goals\n\n- ship\n\n## Next\n\nlaunch\n" });
    assert.deepEqual(shown((await call("recentChanges", { principal: owner, limit: 1 })).changes), [["Styled", "next", "launch", false]]);
    await call("edit", { principal: member, pageId: notes.pageId, baseRevision: 1, body: "# Notes\n" });
    assert.deepEqual(shown((await call("recentChanges", { principal: member, limit: 1 })).changes), [["Notes", "notes", null, false]]);

    await call("edit", { principal: owner, pageId: plan.pageId, baseRevision: 2, body: "# Plan\n\n## Goals\nship the ledger\n" });
    const searchShown = (res) => res.map((h) => [h.title, h.field, h.blockId]).sort();
    assert.deepEqual(searchShown((await call("search", { principal: member, query: "LEDGER" })).results), [["Plan", "body", "goals"]]);
    assert.deepEqual(searchShown((await call("search", { principal: owner, query: "ledger" })).results), [["Finance", "body", "finance"], ["Plan", "body", "goals"]]);
    assert.deepEqual(searchShown((await call("search", { principal: member, query: "notes" })).results), [["Notes", "title", ""]]);
    assert.deepEqual((await call("search", { principal: member, query: "finance" })).results, []);
    await call("create", { principal: owner, title: "Roadmap", body: "# Roadmap\n\n## Now\nthe ledger is late\n\n## Next\nwe ship in May, ledger first\n" });
    assert.deepEqual((await call("search", { principal: member, query: "ledger  SHIP" })).results.map((h) => [h.title, h.blockId]), [["Roadmap", "next"], ["Plan", "goals"]]);
    assert.deepEqual((await call("search", { principal: member, query: "ship the ledger" })).results.map((h) => [h.title, h.blockId]), [["Plan", "goals"], ["Roadmap", "now"]]);
    assert.deepEqual((await call("search", { principal: member, query: "ledger absent" })).results, []);
    await assert.rejects(call("search", { principal: member, query: "  " }), code("invalid_request"));
  });
});

integration("pages: members co-edit with freshness gate, structure, access inheritance, purge, links, and headings SQL parity", async () => {
  await withPageFixture("pages-crud", async ({ client, ids, pages, call, owner, member, viewer, agent }) => {
    const { page: company } = await call("create", { principal: owner, title: "Company", body: "# Company\n\nStatus: new\n" });
    await assert.rejects(call("create", { principal: member, title: "Second root" }), code("page_root_admin_only"));
    const { page: project } = await call("create", { principal: member, parentPageId: company.pageId, title: "Project" });
    await assert.rejects(call("create", { principal: viewer, parentPageId: company.pageId, title: "Nope" }), code("page_edit_forbidden"));
    const { page: agentPage } = await call("create", { principal: agent, parentPageId: company.pageId, title: "Agent page" });
    assert.equal(agentPage.parentPageId, company.pageId);
    assert.equal((await call("remove", { principal: agent, pageId: agentPage.pageId })).removed, true);

    const read = await call("read", { principal: viewer, pageId: project.pageId });
    assert.deepEqual([read.page.canEdit, read.page.body], [false, "# Project\n"]);

    const first = await call("edit", { principal: member, pageId: project.pageId, baseRevision: 1, body: "# Project\n\n## Status\n\nIn progress\n" });
    assert.equal(first.revision.revision, 2);
    const stale = await call("edit", { principal: owner, pageId: project.pageId, baseRevision: 1, body: "# Project\n\nOverwrite\n" }).then(() => null, (e) => e);
    assert.equal(stale.code, "page_revision_conflict");
    assert.equal(stale.detail.headRevision, 2);
    assert.match(stale.detail.body, /In progress/u);
    await assert.rejects(call("edit", { principal: viewer, pageId: project.pageId, baseRevision: 2, body: "x" }), code("page_edit_forbidden"));

    const agentEdit = await call("edit", { principal: agent, pageId: project.pageId, baseRevision: 2, body: "# Project\n\n## Status\n\nShipped\n", conversationIds: [ids.open], blockIds: ["status"] });
    assert.equal(agentEdit.revision.kind, "edit");
    assert.deepEqual(agentEdit.revision.authors.map((a) => [a.kind, a.ownerUserId]), [["agent", ids.member]]);
    assert.deepEqual((await call("links", { principal: owner, pageId: project.pageId })).links.map((l) => [l.conversationId, l.blockId, l.source]), [[ids.open, "status", "edit"]]);
    await assert.rejects(call("edit", { principal: agent, pageId: project.pageId, baseRevision: 3, body: "x", conversationIds: [ids.closed] }), (e) => e.status === 404);

    await call("update", { principal: owner, pageId: project.pageId, agentSuggestOnly: true });
    const suggestion = await call("edit", { principal: agent, pageId: project.pageId, baseRevision: 1, body: "# Project\n\n## Status\n\nSuggested\n" });
    assert.deepEqual([suggestion.revision.kind, suggestion.page.headRevision], ["suggestion", 3]);
    await assert.rejects(call("promote", { principal: agent, pageId: project.pageId, revision: suggestion.revision.revision, baseRevision: 3 }), code("page_suggest_only"));
    const accepted = await call("promote", { principal: member, pageId: project.pageId, revision: suggestion.revision.revision, baseRevision: 3 });
    assert.equal(accepted.revision.kind, "accepted");
    assert.deepEqual(accepted.revision.authors.map((a) => a.kind).sort(), ["agent", "user"]);
    assert.deepEqual((await call("history", { principal: viewer, pageId: project.pageId })).revisions.map((x) => x.kind), ["accepted", "suggestion", "edit", "edit", "edit"]);

    const { page: finance } = await call("create", { principal: owner, parentPageId: company.pageId, title: "Finance", accessMode: "restricted" });
    const { page: payroll } = await call("create", { principal: owner, parentPageId: finance.pageId, title: "Payroll" });
    assert.deepEqual((await call("tree", { principal: member })).pages.map((p) => p.title).sort(), ["Company", "Project"]);
    await assert.rejects(call("update", { principal: member, pageId: project.pageId, accessMode: "restricted" }), code("page_access_admin_only"));
    await call("update", { principal: owner, pageId: finance.pageId, access: [{ userId: ids.member, access: "read" }] });
    assert.equal((await call("read", { principal: member, pageId: payroll.pageId })).page.canEdit, false);
    await assert.rejects(call("edit", { principal: agent, pageId: payroll.pageId, baseRevision: 1, body: "x" }), code("page_edit_forbidden"));

    await assert.rejects(call("update", { principal: owner, pageId: company.pageId, parentPageId: payroll.pageId }), code("page_move_cycle"));
    await assert.rejects(call("remove", { principal: owner, pageId: finance.pageId }), code("page_has_children"));
    await call("update", { principal: owner, pageId: payroll.pageId, parentPageId: company.pageId, afterPageId: project.pageId });
    const childrenOf = async () => (await call("tree", { principal: owner })).pages.filter((p) => p.parentPageId === company.pageId).map((p) => p.title);
    let ordered = await childrenOf();
    assert.equal(ordered.indexOf("Payroll"), ordered.indexOf("Project") + 1);
    await call("update", { principal: owner, pageId: payroll.pageId, parentPageId: company.pageId, beforePageId: project.pageId });
    ordered = await childrenOf();
    assert.equal(ordered.indexOf("Payroll") + 1, ordered.indexOf("Project"));
    await assert.rejects(call("update", { principal: owner, pageId: payroll.pageId, beforePageId: project.pageId, afterPageId: project.pageId }), code("invalid_request"));

    await call("edit", { principal: owner, pageId: project.pageId, baseRevision: accepted.page.headRevision, body: "# Project\n\ntoken sk-live-secret\n" });
    await assert.rejects(call("purge", { principal: member, pageId: project.pageId, needle: "sk-live-secret" }), code("page_purge_admin_only"));
    assert.equal((await call("purge", { principal: owner, pageId: project.pageId, needle: "sk-live-secret" })).redactedRevisions, 1);
    assert.doesNotMatch((await call("read", { principal: owner, pageId: project.pageId })).page.body, /sk-live-secret/u);

    const referenced = await pages.linkReferences({ requestId: r(), conversationId: ids.open, principal: member, pageIds: [project.pageId, finance.pageId, r()] });
    assert.deepEqual(referenced.linked.sort(), [project.pageId, finance.pageId].sort());
    assert.deepEqual((await pages.linkReferences({ requestId: r(), conversationId: ids.open, principal: viewer, pageIds: [finance.pageId] })).linked, []);
    assert.ok((await call("links", { principal: member, conversationId: ids.open })).links.some((l) => l.pageId === project.pageId));

    const mirrored = async (principal) => {
      const { spaceId, pages: docs } = await pages.conversationPages({ requestId: r(), conversationId: ids.open, principal });
      assert.equal(spaceId, ids.space);
      const pids = [...new Set((await call("links", { principal, conversationId: ids.open })).links.map((l) => l.pageId))];
      assert.deepEqual(docs.map((d) => d.pageId), pids);
      for (const d of docs) assert.deepEqual(d, (await call("read", { principal, pageId: d.pageId })).page);
      return docs.map((d) => d.title).sort();
    };
    assert.deepEqual(await mirrored(member), ["Finance", "Project"]);
    assert.deepEqual(await mirrored(viewer), ["Project"]);
    await assert.rejects(pages.conversationPages({ requestId: r(), conversationId: ids.closed, principal: viewer }), (e) => e.status === 403 || e.status === 404);
    assert.equal(await pages.exists({ requestId: r(), spaceId: ids.space, pageId: payroll.pageId }), true);
    assert.equal((await call("remove", { principal: owner, pageId: payroll.pageId })).removed, true);
    assert.equal(await pages.exists({ requestId: r(), spaceId: ids.space, pageId: payroll.pageId }), false);

    // Heading extraction & SQL data.page_title parity
    const { page: named } = await call("create", { principal: owner, title: "Untitled" });
    assert.equal((await call("read", { principal: owner, pageId: named.pageId })).page.body, "# Untitled\n");
    assert.equal((await call("create", { principal: owner, title: "Notes", body: "## Search\n\nNext.\n" })).page.title, "Notes");
    assert.equal((await call("create", { principal: owner, title: "Plans", body: "> Moved from the wiki.\n\n# Roadmap\n\nNext.\n" })).page.title, "Roadmap");
    const pasted = "```\nworking: claude:1 (Agent) in conversation c-1\n```\n\nautomations:\n\n- a-1 · #市场与用户\n\n---\n\n";
    await call("edit", { principal: owner, pageId: named.pageId, baseRevision: 1, body: "# 测试一下共同写作\n" });
    assert.equal((await call("read", { principal: owner, pageId: named.pageId })).page.title, "测试一下共同写作");
    await call("edit", { principal: owner, pageId: named.pageId, baseRevision: 2, body: `${pasted}# NomadCafe\n\n## 现状\n` });
    assert.equal((await call("read", { principal: owner, pageId: named.pageId })).page.title, "NomadCafe");
    await call("edit", { principal: owner, pageId: named.pageId, baseRevision: 3, body: "```sh\n# install\n```\n\n## 现状\n" });
    assert.equal((await call("read", { principal: owner, pageId: named.pageId })).page.title, "Untitled");
    await call("edit", { principal: owner, pageId: named.pageId, baseRevision: 4, body: renamedPageBody(`${pasted}# NomadCafe\n\n## 现状\n`, "Nomad Cafe") });
    const afterRename = (await call("read", { principal: owner, pageId: named.pageId })).page;
    assert.deepEqual([afterRename.title, afterRename.body], ["Nomad Cafe", `${pasted}# Nomad Cafe\n\n## 现状\n`]);

    for (const body of ["# Plain\n", "\n\n#   Spaced   \nmore", "#NoSpace\n", "## Section\n", "Text\n# Later\n",
      "# \n", "# Windows\r\nline", "", "#\tTabbed\n", "> Note\n\n# Under a note\n", `${pasted}# Pasted over\n`,
      "```\n# not a title\n```\n# After code\n", "~~~~\n# in\n~~~\n# still in\n~~~~\n# out\n", "``` a`b\n# real\n",
      "```js\n# never closed\n", "    # indented code\n", "   # three spaces\n", "#\n\n# Second\n",
      "Intro\r\n# Windows below\r\n", "```\r\n# not a fence\r\n", "# Closing ##\n", `${"x".repeat(5000)}\n# Far\n`,
      `# ${"y".repeat(5000)}\n`]) {
      const [row] = (await client.query("SELECT data.page_title($1) AS name", [body])).rows;
      assert.equal(row.name, pageTitleLine(body)?.title || null, JSON.stringify(body.slice(0, 80)));
    }
  });
});

integration("public and shared pages: publishing, ETags, guest grants, bare-ID slug locking, and public history", async () => {
  await withPageFixture("public-shared", async ({ client, ids, pages, call, make, owner, member, agent }) => {
    const roadmap = (await make("Roadmap")).page;
    const q4 = (await make("Q4", { parentPageId: roadmap.pageId })).page;
    const draft = (await make("Draft", { parentPageId: roadmap.pageId })).page;
    const finance = (await make("Finance", { accessMode: "restricted" })).page;
    const budget = (await make("Budget", { parentPageId: finance.pageId })).page;
    assert.equal(await call("isOpenToSpace", { principal: owner, pageId: q4.pageId }), true);
    assert.equal(await call("isOpenToSpace", { principal: owner, pageId: finance.pageId }), false);
    assert.equal(await call("isOpenToSpace", { principal: owner, pageId: budget.pageId }), false);

    const publish = (principal, pageId, published = true) => call("publish", { principal, pageId, published });
    const pubRead = (pageId) => call("publicRead", { pageId });
    await assert.rejects(pubRead(roadmap.pageId), code("page_not_found"));
    await assert.rejects(publish(member, roadmap.pageId), code("page_publish_admin_only"));
    await assert.rejects(publish(owner, finance.pageId), code("page_not_publishable"));
    await assert.rejects(publish(owner, budget.pageId), code("page_not_publishable"));

    const published = await publish(owner, roadmap.pageId);
    assert.equal(typeof published.page.publishedAt, "string");
    assert.match(published.page.publicId ?? "", /^[a-z0-9]{12}$/u);
    assert.equal(published.page.publicSlug, "roadmap");
    const q4Pub = await publish(owner, q4.pageId);
    assert.equal(q4Pub.page.publicSlug, "q4");

    const { page } = await pubRead(roadmap.pageId);
    assert.deepEqual([page.title, page.spaceName, page.body, page.publicId, page.publicSlug],
      ["Roadmap", "Pages test", "# Roadmap\n\nHow it stands.\n", published.page.publicId, "roadmap"]);
    assert.deepEqual(page.authors, [{ kind: "user", label: "Owner" }]);
    assert.deepEqual(page.children, [{ pageId: q4.pageId, title: "Q4", publicId: q4Pub.page.publicId, publicSlug: "q4" }]);
    await assert.rejects(pubRead(draft.pageId), code("page_not_found"));

    const byId = await pages.publicReadByPublicId({ requestId: r(), publicId: published.page.publicId });
    const head1 = await pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId });
    assert.equal(head1.etag, byId.etag);
    assert.equal(head1.canonicalSegment, `roadmap-${published.page.publicId}`);

    await call("edit", { principal: owner, pageId: roadmap.pageId, baseRevision: byId.page.headRevision, body: "# Roadmap\n\nUpdated body.\n" });
    const byIdEdited = await pages.publicReadByPublicId({ requestId: r(), publicId: published.page.publicId });
    const headEdited = await pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId });
    assert.notEqual(headEdited.etag, head1.etag);
    assert.equal(headEdited.etag, byIdEdited.etag);

    await publish(owner, q4.pageId, false);
    const headHidden = await pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId });
    assert.notEqual(headHidden.etag, headEdited.etag);
    assert.equal(headHidden.etag, (await pages.publicReadByPublicId({ requestId: r(), publicId: published.page.publicId })).etag);
    await publish(owner, q4.pageId, true);

    await assert.rejects(call("publish", { principal: owner, pageId: roadmap.pageId, publicSlug: "!!!" }), code("invalid_public_slug"));
    const slugged = await call("publish", { principal: owner, pageId: roadmap.pageId, publicSlug: "Roadmap 2026!" });
    assert.deepEqual([slugged.page.publicSlug, slugged.page.publicId], ["roadmap-2026", published.page.publicId]);
    const headSlugged = await pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId });
    assert.equal(headSlugged.canonicalSegment, `roadmap-2026-${published.page.publicId}`);
    assert.notEqual(headSlugged.etag, headEdited.etag);

    await client.query("UPDATE data.pages SET public_slug = '' WHERE space_id=$1 AND page_id=$2", [ids.space, roadmap.pageId]);
    assert.equal((await pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId })).canonicalSegment, published.page.publicId);
    await call("publish", { principal: owner, pageId: roadmap.pageId, publicSlug: "Roadmap 2026!" });

    await call("update", { principal: owner, pageId: roadmap.pageId, accessMode: "restricted" });
    await assert.rejects(pubRead(roadmap.pageId), code("page_not_found"));
    await assert.rejects(pages.publicReadByPublicId({ requestId: r(), publicId: published.page.publicId }), code("page_not_found"));
    await assert.rejects(pages.publicHeadByPublicId({ requestId: r(), publicId: published.page.publicId }), code("page_not_found"));
    await assert.rejects(pubRead(q4.pageId), code("page_not_found"));
    await assert.rejects(pages.publicHeadByPublicId({ requestId: r(), publicId: q4Pub.page.publicId }), code("page_not_found"));
    await call("update", { principal: owner, pageId: roadmap.pageId, accessMode: "open" });
    assert.equal((await pubRead(roadmap.pageId)).page.title, "Roadmap");
    assert.equal((await pages.publicHeadByPublicId({ requestId: r(), publicId: q4Pub.page.publicId })).publicId, q4Pub.page.publicId);

    await publish(owner, roadmap.pageId, false);
    await assert.rejects(pubRead(roadmap.pageId), code("page_not_found"));
    assert.equal((await pubRead(q4.pageId)).page.title, "Q4");
    assert.equal((await publish(owner, roadmap.pageId, true)).page.publicId, published.page.publicId);
    await client.query("UPDATE data.pages SET public_id = NULL WHERE space_id=$1 AND page_id=$2", [ids.space, q4.pageId]);
    assert.equal((await pubRead(q4.pageId)).page.publicId, q4Pub.page.publicId);

    // Guest sharing
    const clientPage = (await make("Acme")).page;
    const status = (await make("Status", { parentPageId: clientPage.pageId })).page;
    const internal = (await make("Internal", { parentPageId: clientPage.pageId, accessMode: "restricted" })).page;
    const other = (await make("Other client")).page;
    const sharedRead = (pageId, email = "Maya@Acme.example", userId = "guest-user") => call("sharedRead", { pageId, userId, email });
    const addGuests = (principal, emails) => call("addGuests", { principal, pageId: clientPage.pageId, emails });
    await assert.rejects(sharedRead(clientPage.pageId), code("page_not_found"));
    await assert.rejects(addGuests(member, ["maya@acme.example"]), code("page_sharing_admin_only"));
    await assert.rejects(addGuests(agent, ["maya@acme.example"]), code("page_sharing_admin_only"));
    await assert.rejects(addGuests(owner, ["not an address"]), code("invalid_guest_email"));

    const shared = await addGuests(owner, ["maya@acme.example", " MAYA@acme.example "]);
    assert.deepEqual(shared.added, ["maya@acme.example"]);
    assert.deepEqual(shared.sharing.guests.map((g) => [g.email, g.openedAt]), [["maya@acme.example", null]]);
    assert.deepEqual((await addGuests(owner, ["maya@acme.example"])).added, []);
    const seen = await sharedRead(clientPage.pageId);
    assert.deepEqual([seen.audience, seen.page.title], ["guest", "Acme"]);
    assert.deepEqual(seen.page.children, [{ pageId: status.pageId, title: "Status", publicId: status.publicId, publicSlug: null }]);
    assert.equal((await sharedRead(status.pageId)).audience, "guest");
    const guestShort = await pages.sharedReadByPublicId({ requestId: r(), publicId: clientPage.publicId, userId: "guest-user", email: "maya@acme.example" });
    assert.deepEqual([guestShort.audience, guestShort.page.pageId], ["guest", clientPage.pageId]);
    const memberRes = await pages.resolveByPublicId({ requestId: r(), publicId: other.publicId, principal: member, email: "member@example.com" });
    assert.deepEqual([memberRes.audience, memberRes.targetId], ["member", other.pageId]);
    await assert.rejects(pages.resolveByPublicId({ requestId: r(), publicId: other.publicId, principal: { kind: "user", id: "outsider" }, email: "outsider@example.com" }), code("page_not_found"));
    await assert.rejects(sharedRead(internal.pageId), code("page_not_found"));
    await assert.rejects(sharedRead(other.pageId), code("page_not_found"));
    await assert.rejects(sharedRead(clientPage.pageId, "someone@else.example"), code("page_not_found"));
    assert.equal(typeof (await call("sharing", { principal: owner, pageId: clientPage.pageId })).sharing.guests[0].openedAt, "string");
    assert.equal((await sharedRead(other.pageId, "member@example.com", ids.member)).audience, "member");
    await publish(owner, other.pageId, true);
    assert.equal((await sharedRead(other.pageId, "nobody@example.com", "nobody")).audience, "public");
    await call("update", { principal: owner, pageId: clientPage.pageId, accessMode: "restricted" });
    assert.equal((await sharedRead(clientPage.pageId)).audience, "guest");
    assert.deepEqual((await call("sharing", { principal: owner, pageId: status.pageId })).sharing.restrictedBy, { pageId: clientPage.pageId, title: "Acme" });
    await call("removeGuest", { principal: owner, pageId: clientPage.pageId, email: "MAYA@acme.example" });
    await assert.rejects(sharedRead(clientPage.pageId), code("page_not_found"));
    await assert.rejects(sharedRead(status.pageId), code("page_not_found"));

    // Bare-ID slug locking (CJK, cleared, legacy NULL), inherited restriction hiding, lazy publicId, and public history opt-in
    const { page: zhPage } = await call("create", { principal: owner, title: "手册", body: "# 手册\n\n初始正文。\n" });
    const pubZh = await publish(owner, zhPage.pageId);
    assert.equal(pubZh.page.publicSlug, "");
    await call("edit", { principal: owner, pageId: zhPage.pageId, baseRevision: 1, body: "# Guide\n\nRenamed to English.\n" });
    assert.equal((await pages.publicHeadByPublicId({ requestId: r(), publicId: pubZh.page.publicId })).canonicalSegment, pubZh.page.publicId);

    const { page: enPage } = await call("create", { principal: owner, title: "Roadmap2", body: "# Roadmap2\n\nPlan.\n" });
    const pubEn = await publish(owner, enPage.pageId);
    assert.equal(pubEn.page.publicSlug, "roadmap2");
    assert.equal((await call("publish", { principal: owner, pageId: enPage.pageId, publicSlug: null })).page.publicSlug, "");
    assert.equal((await pages.publicHeadByPublicId({ requestId: r(), publicId: pubEn.page.publicId })).canonicalSegment, pubEn.page.publicId);

    for (const [title, renamed, expectedSeg] of [["旧手册", "# Legacy Guide\n\nRenamed.\n", null], ["Alpha Spec", "# Beta Spec\n\nV2.\n", "alpha-spec"]]) {
      const { page: leg } = await call("create", { principal: owner, title, body: `# ${title}\n\nV1.\n` });
      const pubLeg = await publish(owner, leg.pageId);
      await client.query("UPDATE data.pages SET public_slug = NULL WHERE space_id=$1 AND page_id=$2", [ids.space, leg.pageId]);
      await call("edit", { principal: owner, pageId: leg.pageId, baseRevision: 1, body: renamed });
      const seg = (await pages.publicHeadByPublicId({ requestId: r(), publicId: pubLeg.page.publicId })).canonicalSegment;
      assert.equal(seg, expectedSeg ? `${expectedSeg}-${pubLeg.page.publicId}` : pubLeg.page.publicId);
      if (expectedSeg) {
        const prMeta = await call("pullRequestPage", { pageId: leg.pageId });
        assert.deepEqual([prMeta?.publicId, prMeta?.publicSlug, prMeta?.published], [pubLeg.page.publicId, "alpha-spec", true]);
      }
    }

    await client.query("UPDATE data.pages SET public_id = NULL WHERE space_id=$1 AND page_id=$2", [ids.space, enPage.pageId]);
    assert.match((await call("addGuests", { principal: owner, pageId: enPage.pageId, emails: ["guest@example.com"] })).sharing.publicId ?? "", /^[a-z0-9]{12}$/u);

    // Inherited parent restriction hides effective publication without erasing stored slug
    const { page: pFolder } = await call("create", { principal: owner, title: "Parent Folder", body: "# Parent Folder\n\nRoot.\n" });
    const { page: orchid } = await call("create", { principal: owner, parentPageId: pFolder.pageId, title: "Orchid Budget", body: "# Orchid Budget\n\nUnique orchid token.\n" });
    assert.equal((await publish(owner, orchid.pageId)).page.publicSlug, "orchid-budget");
    for (const [mode, expectPub] of [["restricted", false], ["open", true]]) {
      await call("update", { principal: owner, pageId: pFolder.pageId, accessMode: mode });
      assert.equal(Boolean((await call("read", { principal: owner, pageId: orchid.pageId })).page.publishedAt), expectPub);
      assert.equal(Boolean((await call("tree", { principal: owner })).pages.find((p) => p.pageId === orchid.pageId)?.publishedAt), expectPub);
      assert.equal(Boolean((await call("search", { principal: owner, query: "orchid token" })).results.find((h) => h.pageId === orchid.pageId)?.published), expectPub);
      const sh = (await call("sharing", { principal: owner, pageId: orchid.pageId })).sharing;
      assert.deepEqual([sh.published, sh.publicSlug], [expectPub, "orchid-budget"]);
      assert.equal((await call("pullRequestPage", { pageId: orchid.pageId }))?.published, expectPub);
    }

    // Lazy public_id minting via search/tree/guest read
    const { page: legacyUnopened } = await call("create", { principal: owner, title: "Unopened Legacy", body: "# Unopened Legacy\n\nUnique zenith keyword.\n" });
    const clearPublicId = async (pid) => {
      await client.query("DELETE FROM control.public_share_routes WHERE kind='page' AND space_id=$1 AND target_id=$2", [ids.space, pid]);
      await client.query("UPDATE data.pages SET public_id = NULL WHERE space_id=$1 AND page_id=$2", [ids.space, pid]);
    };
    await clearPublicId(legacyUnopened.pageId);
    assert.match((await call("search", { principal: owner, query: "zenith keyword" })).results.find((h) => h.pageId === legacyUnopened.pageId)?.publicId ?? "", /^[a-z0-9]{12}$/u);
    await clearPublicId(legacyUnopened.pageId);
    assert.match((await call("tree", { principal: owner })).pages.find((p) => p.pageId === legacyUnopened.pageId)?.publicId ?? "", /^[a-z0-9]{12}$/u);
    const { page: gParent } = await call("create", { principal: owner, title: "Guest Parent", body: "# Guest Parent\n\nRoot.\n" });
    const { page: gChild } = await call("create", { principal: owner, parentPageId: gParent.pageId, title: "Guest Legacy Child", body: "# Guest Legacy Child\n\nDetails.\n" });
    await clearPublicId(gChild.pageId);
    await call("addGuests", { principal: owner, pageId: gParent.pageId, emails: ["first-guest@example.com"] });
    const gView = await pages.sharedReadByPublicId({ requestId: r(), publicId: gParent.publicId, userId: "guest-user-1", email: "first-guest@example.com" });
    assert.match(gView.page.children.find((i) => i.pageId === gChild.pageId)?.publicId ?? "", /^[a-z0-9]{12}$/u);

    // Public history opt-in & reset on unpublish / parent restriction / move under restricted parent
    const { page: hParent } = await call("create", { principal: owner, title: "History Parent", body: "# History Parent\n\nRoot.\n" });
    const { page: hChild } = await call("create", { principal: owner, parentPageId: hParent.pageId, title: "History Child", body: "# History Child\n\nRevision 1 text.\n" });
    await call("edit", { principal: owner, pageId: hChild.pageId, baseRevision: 1, body: "# History Child\n\nRevision 2 text.\n" });
    await assert.rejects(call("publish", { principal: owner, pageId: hChild.pageId, publicHistoryEnabled: true }), /Publish the page before making its version history public/);
    const pubH = (await publish(owner, hChild.pageId)).page;
    const expectH404 = async (rev = 1) => {
      await assert.rejects(pages.publicHistoryByPublicId({ requestId: r(), publicId: pubH.publicId }), (e) => e?.status === 404);
      await assert.rejects(pages.publicRevisionByPublicId({ requestId: r(), publicId: pubH.publicId, revision: rev }), (e) => e?.status === 404);
    };
    assert.equal(pubH.publicHistoryEnabled, false);
    const beforeOpt = await pages.publicReadByPublicId({ requestId: r(), publicId: pubH.publicId });
    await expectH404(1);
    await assert.rejects(call("publicHistory", { pageId: hChild.pageId }), (e) => e?.status === 404);

    assert.equal((await call("publish", { principal: owner, pageId: hChild.pageId, publicHistoryEnabled: true })).page.publicHistoryEnabled, true);
    const afterOpt = await pages.publicReadByPublicId({ requestId: r(), publicId: pubH.publicId });
    const headOpt = await pages.publicHeadByPublicId({ requestId: r(), publicId: pubH.publicId });
    assert.equal(afterOpt.page.publicHistoryEnabled, true);
    assert.notEqual(afterOpt.etag, beforeOpt.etag);
    assert.equal(afterOpt.etag, headOpt.etag);
    const hFeed = await pages.publicHistoryByPublicId({ requestId: r(), publicId: pubH.publicId });
    assert.equal(hFeed.revisions.length, 2);
    assert.deepEqual(hFeed.revisions[0].conversationIds, []);
    assert.match((await pages.publicRevisionByPublicId({ requestId: r(), publicId: pubH.publicId, revision: 1 })).body, /Revision 1 text/);

    await call("update", { principal: owner, pageId: hParent.pageId, accessMode: "restricted" });
    await expectH404(1);
    await call("edit", { principal: owner, pageId: hChild.pageId, baseRevision: 2, body: "# History Child\n\nSecret draft while restricted.\n" });
    await call("edit", { principal: owner, pageId: hChild.pageId, baseRevision: 3, body: "# History Child\n\nClean public revision 4.\n" });
    await call("update", { principal: owner, pageId: hParent.pageId, accessMode: "open" });
    const reopened = await pages.publicReadByPublicId({ requestId: r(), publicId: pubH.publicId });
    assert.deepEqual([reopened.page.publicHistoryEnabled, reopened.page.publicSlug], [false, "history-child"]);
    assert.match(reopened.page.body, /Clean public revision 4/);
    await expectH404(3);

    await call("publish", { principal: owner, pageId: hChild.pageId, publicHistoryEnabled: true });
    await publish(owner, hChild.pageId, false);
    assert.equal((await publish(owner, hChild.pageId, true)).page.publicHistoryEnabled, false);
    await expectH404(1);

    const { page: rFolder } = await call("create", { principal: owner, title: "Restricted Folder", body: "# Restricted Folder\n", accessMode: "restricted" });
    await call("publish", { principal: owner, pageId: hChild.pageId, publicHistoryEnabled: true });
    await call("update", { principal: owner, pageId: hChild.pageId, parentPageId: rFolder.pageId });
    await call("update", { principal: owner, pageId: rFolder.pageId, accessMode: "open" });
    assert.equal((await pages.publicReadByPublicId({ requestId: r(), publicId: pubH.publicId })).page.publicHistoryEnabled, false);
    await expectH404(1);
  });
});

integration("pages: in-place comments, cursor trail, and delegated agent / system housekeeping identity", async () => {
  await withPageFixture("page-comments-trail", async ({ client, ids, call, owner, member, viewer, agent }) => {
    // 1. In-place comments
    const { page: spec } = await call("create", { principal: owner, title: "Spec", body: "# Spec\n\n## API\n\nStatus quo.\n" });
    const anchor = { quote: "Status quo.", from: { assoc: 0 }, to: { assoc: 0 } };
    const { comment: created } = await call("createComment", { principal: viewer, pageId: spec.pageId, blockId: "api", anchor, body: "  Need latency target?  " });
    assert.deepEqual([created.body, created.status, created.blockId, created.authorKind, created.authorId, created.promotedConversationId],
      ["Need latency target?", "open", "api", "user", ids.viewer, null]);
    assert.deepEqual(created.anchor, anchor);
    assert.deepEqual(created.replies, []);
    const { comment: replied } = await call("replyComment", { principal: member, pageId: spec.pageId, commentId: created.commentId, body: "Target is p99 < 150ms." });
    assert.deepEqual([replied.replies.length, replied.replies[0].body, replied.replies[0].authorId], [1, "Target is p99 < 150ms.", ids.member]);
    await assert.rejects(call("updateComment", { principal: viewer, pageId: spec.pageId, commentId: created.commentId, status: "resolved" }), code("page_edit_forbidden"));
    await assert.rejects(call("updateComment", { principal: member, pageId: spec.pageId, commentId: created.commentId, promotedConversationId: ids.closed }), code("channel_not_found"));
    assert.equal((await call("updateComment", { principal: member, pageId: spec.pageId, commentId: created.commentId, promotedConversationId: ids.open })).comment.promotedConversationId, ids.open);
    const resolving = (await call("updateComment", { principal: owner, pageId: spec.pageId, commentId: created.commentId, status: "resolving" })).comment;
    assert.deepEqual([resolving.status, resolving.resolvedAt], ["resolving", null]);
    const resolved = (await call("updateComment", { principal: agent, pageId: spec.pageId, commentId: created.commentId, status: "resolved" })).comment;
    assert.equal(resolved.status, "resolved");
    assert.ok(resolved.resolvedAt);
    assert.equal(resolved.resolvedBy, "claude:1");
    assert.deepEqual((await call("listComments", { principal: owner, pageId: spec.pageId })).comments, []);
    assert.equal((await call("listComments", { principal: owner, pageId: spec.pageId, includeResolved: true })).comments[0].commentId, created.commentId);
    await call("remove", { principal: owner, pageId: spec.pageId });
    assert.equal((await client.query("SELECT 1 FROM data.page_comments WHERE space_id=$1 AND page_id=$2", [ids.space, spec.pageId])).rowCount, 0);

    // 2. Memory cursor trail
    const { page: parent } = await call("create", { principal: owner, title: "Team" });
    const { page: openPage } = await call("create", { principal: owner, parentPageId: parent.pageId, title: "Architecture", body: "# Architecture\n\n## Alpha\n\nFirst section.\n\n## Beta\n\nSecond section.\n" });
    const { page: secretPage } = await call("create", { principal: owner, title: "Private Notes", body: "# Private Notes\n\n## Secret\n\nOwner only.\n", accessMode: "restricted" });
    await call("read", { principal: agent, pageId: openPage.pageId, conversationId: ids.open, skipImplicitLink: true, cursorScope: "outline" });
    assert.equal((await call("links", { principal: member, conversationId: ids.open })).links.length, 0);
    await call("read", { principal: agent, pageId: openPage.pageId, conversationId: ids.open, blockId: "alpha", cursorScope: "section" });
    await call("read", { principal: agent, pageId: openPage.pageId, conversationId: ids.open, blockId: "beta", cursorScope: "section" });
    await call("edit", { principal: agent, pageId: openPage.pageId, baseRevision: 1, body: "# Architecture\n\n## Alpha\n\nFirst section.\n\n## Beta\n\nSecond section updated.\n", conversationIds: [ids.open], blockIds: ["beta"] });
    await call("recordCursorTrail", { principal: owner, conversationId: ids.open, entries: [{ pageId: secretPage.pageId, blockId: "secret", verb: "reading", scope: "search", focusText: "Owner" }] });
    const ownerTrail = await call("conversationCursorTrail", { principal: owner, conversationId: ids.open });
    assert.equal(ownerTrail.entries[0].pageTitle, "Architecture");
    assert.deepEqual((await call("readConversationMemoryContext", { principal: owner, conversationId: ids.open })).entries, ownerTrail.entries);
    const combinedContext = await call("readConversationMemoryContext", {
      principal: owner, conversationId: ids.open, includeChannelSidecars: true, includePrimaryActionRequestProbe: true,
    });
    assert.deepEqual(combinedContext.entries, ownerTrail.entries);
    assert.equal(combinedContext.memberRole, "owner");
    assert.equal(combinedContext.hasEvaluationTraces, false);
    assert.deepEqual(combinedContext.crossSpaceReadNotices, []);
    assert.equal(combinedContext.hasPendingActionRequests, false);
    assert.deepEqual(ownerTrail.entries.map((e) => [e.pageId === openPage.pageId ? "open" : "secret", e.blockId, e.verb, e.scope]), [
      ["open", "", "reading", "outline"], ["open", "alpha", "reading", "section"],
      ["open", "beta", "reading", "section"], ["open", "beta", "editing", "section"], ["secret", "secret", "reading", "search"],
    ]);
    assert.equal(ownerTrail.entries[4].focusText, "Owner");
    const viewerTrail = await call("conversationCursorTrail", { principal: viewer, conversationId: ids.open });
    assert.equal(viewerTrail.entries.length, 4);
    assert.equal(viewerTrail.entries.some((e) => e.pageId === secretPage.pageId), false);
    const viewerLimited = await call("readConversationMemoryContext", { principal: viewer, conversationId: ids.open, trailLimit: 1 });
    assert.deepEqual(viewerLimited.entries, viewerTrail.entries.slice(-1));
    await call("unlinkPage", { principal: owner, conversationId: ids.open, pageId: openPage.pageId });
    assert.deepEqual((await call("conversationCursorTrail", { principal: owner, conversationId: ids.open })).entries.map((e) => e.pageId), [secretPage.pageId]);
    await call("remove", { principal: owner, pageId: secretPage.pageId });
    assert.equal((await client.query("SELECT 1 FROM data.page_cursor_trail WHERE space_id=$1 AND page_id=$2", [ids.space, secretPage.pageId])).rowCount, 0);

    // 3. Delegated Hub Agent & system housekeeping principals
    const organizer = { kind: "agent", id: "memory-organizer:codex", label: "Memory Organizer (codex)", harness: "codex", ownerUserId: ids.owner };
    const { page: del } = await call("create", { principal: organizer, title: "Delegated Page", body: "# Delegated Page\n\n## Status\n\nInitial\n" });
    const expectedOrgAuthor = [{ kind: "agent", id: "memory-organizer:codex", label: "Memory Organizer (codex)", ownerUserId: ids.owner, harness: "codex" }];
    assert.deepEqual((await call("read", { principal: owner, pageId: del.pageId })).page.revisionInfo.authors, expectedOrgAuthor);
    const orgEdit = await call("edit", { principal: organizer, pageId: del.pageId, baseRevision: 1, body: "# Delegated Page\n\n## Status\n\nUpdated by organizer\n", conversationIds: [ids.open] });
    assert.equal(orgEdit.revision.kind, "edit");
    assert.deepEqual(orgEdit.revision.authors, expectedOrgAuthor);
    const retired = await call("edit", {
      principal: { kind: "user", id: ids.owner, label: "Norn auto-retire", system: true, authorId: "system:norn-auto-retire" },
      pageId: del.pageId, baseRevision: 2, body: "# Delegated Page\n\n## Status\n\nCleaned up\n", conversationIds: [ids.open],
    });
    assert.equal(retired.revision.kind, "edit");
    assert.deepEqual(retired.revision.authors, [{ kind: "user", id: "system:norn-auto-retire", label: "Norn auto-retire", ownerUserId: ids.owner, system: true }]);
    await call("update", { principal: owner, pageId: del.pageId, agentSuggestOnly: true });
    const suggested = await call("edit", { principal: organizer, pageId: del.pageId, baseRevision: 3, body: "# Delegated Page\n\n## Status\n\nSuggested update\n", conversationIds: [ids.open] });
    assert.equal(suggested.revision.kind, "suggestion");
    assert.deepEqual(suggested.revision.authors, expectedOrgAuthor);
  });
});

integration("page migration: drafted page tree is submitted, revised, and applied once with readers as of applying", async () => {
  await withPageFixture("page-migr", async ({ client, ids, pages, owner, member }) => {
    const finance = `${ids.space}-finance`, board = `${ids.space}-board`, missing = `${ids.space}-missing`;
    for (const ch of [finance, board]) {
      await client.query(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at)
        VALUES ($1,$2,$1,$1,'closed',$1,1,'{}'::jsonb,now(),now())`, [ch, ids.space]);
    }
    for (const [ch, u] of [[finance, ids.owner], [finance, ids.member], [board, ids.owner]]) {
      await client.query(`INSERT INTO data.channel_access (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at)
        VALUES ($1,$2,'user',$3,1,now(),now())`, [ids.space, ch, u]);
    }
    await client.query(`INSERT INTO data.page_migrations (space_id,state,plan_json,proposed_at,version) VALUES ($1,'proposed','{"pages":[]}'::jsonb,now(),3)`, [ids.space]);

    const migrations = new PostgresPageMigrationRepository(database(client));
    await assert.rejects(migrations.get({ requestId: r(), spaceId: ids.space, principal: member }), code("page_migration_admin_only"));
    assert.equal((await migrations.get({ requestId: r(), spaceId: ids.space, principal: owner })).state, "none");

    const draft = {
      pages: [
        { key: "company", parentKey: null, title: "Company", body: "# Company\n\nWhat we do.\n", sources: [ids.open] },
        { key: "finance", parentKey: "company", title: "Finance", body: "# Finance\n\nRunway: 18 months.\n", sources: [finance] },
        { key: "board", parentKey: "company", title: "Board", body: "# Board\n\nNext meeting in May.\n", sources: [finance, board] },
        { key: "notes", parentKey: null, title: "Notes", body: "# Notes\n", sources: [] },
      ],
    };
    await assert.rejects(migrations.submit({ requestId: r(), spaceId: ids.space, principal: owner, version: 0, draft: { pages: [{ ...draft.pages[0], sources: [missing] }] } }), code("page_migration_source_forbidden"));
    await assert.rejects(migrations.submit({ requestId: r(), spaceId: ids.space, principal: member, version: 0, draft }), code("page_migration_admin_only"));

    const second = new Client({ connectionString });
    await second.connect();
    let submitted;
    try {
      const racing = await Promise.allSettled([migrations, new PostgresPageMigrationRepository(database(second))]
        .map((repo) => repo.submit({ requestId: r(), spaceId: ids.space, principal: owner, version: 0, draft })));
      assert.deepEqual(racing.map((x) => x.status).sort(), ["fulfilled", "rejected"]);
      assert.equal(racing.find((x) => x.status === "rejected").reason.code, "page_migration_conflict");
      submitted = racing.find((x) => x.status === "fulfilled").value;
    } finally {
      await second.end();
    }
    assert.equal(submitted.state, "proposed");
    assert.deepEqual(submitted.drafter, { kind: "user", id: ids.owner, label: "Owner" });
    assert.deepEqual(submitted.sources.filter((s) => s.closed).map((s) => s.conversationId).sort(), [board, finance].sort());
    await assert.rejects(migrations.submit({ requestId: r(), spaceId: ids.space, principal: owner, version: 0, draft }), code("page_migration_conflict"));

    const revised = await migrations.revise({ requestId: r(), spaceId: ids.space, principal: owner, version: submitted.version, drop: ["company"], titles: { notes: "Open questions" } });
    assert.deepEqual(revised.draft.pages.map((p) => [p.key, p.parentKey, p.title]), [["finance", null, "Finance"], ["board", null, "Board"], ["notes", null, "Open questions"]]);
    await assert.rejects(migrations.apply({ requestId: r(), spaceId: ids.space, principal: owner, version: submitted.version }), code("page_migration_conflict"));

    const manual = await pages.create({ requestId: r(), spaceId: ids.space, principal: owner, title: "Handbook" });
    await client.query(`INSERT INTO data.channel_access (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at) VALUES ($1,$2,'user',$3,1,now(),now())`, [ids.space, board, ids.member]);
    const applied = await migrations.apply({ requestId: r(), spaceId: ids.space, principal: owner, version: revised.version });
    assert.equal(applied.state, "applied");
    assert.deepEqual(applied.report, { pages: 3, links: 3, restrictedPages: 2 });
    assert.deepEqual(applied.draft, { pages: [] });
    const stored = (await client.query("SELECT plan_json FROM data.page_migrations WHERE space_id=$1", [ids.space])).rows[0].plan_json;
    assert.equal(JSON.stringify(stored).includes("Next meeting"), false);
    assert.deepEqual(stored.pages.map((e) => e.key), ["finance", "board", "notes"]);

    const byTitle = new Map((await pages.tree({ requestId: r(), spaceId: ids.space, principal: member })).pages.map((p) => [p.title, p]));
    assert.deepEqual([...byTitle.keys()].sort(), ["Board", "Finance", "Handbook", "Open questions"]);
    assert.ok(byTitle.get("Handbook").position < byTitle.get("Finance").position);
    assert.equal(byTitle.get("Handbook").pageId, manual.page.pageId);
    assert.equal(byTitle.get("Board").accessMode, "restricted");
    const boardId = await migratedPageId(ids.space, "board");
    const boardDoc = await pages.read({ requestId: r(), spaceId: ids.space, principal: member, pageId: boardId });
    assert.equal(boardDoc.page.body, "# Board\n\nNext meeting in May.\n");
    assert.deepEqual(boardDoc.page.revisionInfo.authors, [{ kind: "user", id: ids.owner, label: "Owner" }]);
    assert.deepEqual((await pages.links({ requestId: r(), spaceId: ids.space, principal: owner, pageId: boardId })).links.map((l) => [l.conversationId, l.source]).sort(), [[board, "migration"], [finance, "migration"]].sort());

    await client.query("DELETE FROM data.page_access WHERE space_id=$1 AND subject_id=$2", [ids.space, ids.member]);
    const again = await migrations.apply({ requestId: r(), spaceId: ids.space, principal: owner, version: revised.version });
    assert.deepEqual(again.report, applied.report);
    assert.equal((await client.query("SELECT 1 FROM data.page_access WHERE space_id=$1 AND subject_id=$2", [ids.space, ids.member])).rows.length, 0);
    await assert.rejects(migrations.submit({ requestId: r(), spaceId: ids.space, principal: owner, version: again.version, draft }), code("page_migration_applied"));
  });
});

integration("PostgresPageRepository.importNotionPages enforces budget, same-title isolation, idempotency, visibility, and 650+ siblings", async () => {
  await withPageFixture("notion-imp", async ({ client, ids, owner, member, viewer }) => {
    const repo = new PostgresPageRepository(database(client), { blocksEnabled: true });
    const existing = await repo.create({ requestId: r(), spaceId: ids.space, principal: owner, title: "Roadmap", body: "# Roadmap\n\nOriginal Space content that must never be modified.\n" });

    await assertControlError(() => repo.inspectNotionImportTarget({ requestId: r(), spaceId: ids.space, principal: viewer }), { ErrorClass: PageControlError, status: 403 });
    await assertControlError(() => repo.inspectNotionImportTarget({ requestId: r(), spaceId: ids.space, principal: member }), { ErrorClass: PageControlError, code: "page_root_admin_only" });
    await assertControlError(
      () => repo.importNotionPages({ requestId: r(), spaceId: ids.space, principal: owner, plannedNewPages: 5_000, pages: [{ sourceKey: "notion:p-over", parentSourceKey: null, title: "Over", body: "Nope" }] }),
      { ErrorClass: PageControlError, code: "page_limit_exceeded", status: 409 },
    );

    const rootBatch = await repo.importNotionPages({
      requestId: r(), spaceId: ids.space, principal: owner, accessMode: "restricted",
      pages: [
        { sourceKey: "notion:roadmap", parentSourceKey: null, title: "Roadmap", body: "Imported Notion roadmap." },
        { sourceKey: "notion:db-tasks", parentSourceKey: "notion:roadmap", title: "Tasks DB", body: "| Name |\n| --- |" },
      ],
    });
    assert.equal(rootBatch.created, 2);
    const roadmapImportedId = rootBatch.pages[0].pageId;
    assert.notEqual(roadmapImportedId, existing.page.pageId);
    assert.match((await repo.read({ requestId: r(), spaceId: ids.space, pageId: existing.page.pageId, principal: owner })).page.body, /Original Space content that must never be modified/u);
    const memberTree = await repo.tree({ requestId: r(), spaceId: ids.space, principal: member });
    assert.equal(memberTree.pages.some((p) => p.pageId === roadmapImportedId), false);
    assert.equal(memberTree.pages.some((p) => p.pageId === existing.page.pageId), true);

    const imp = (extra) => repo.importNotionPages({ requestId: r(), spaceId: ids.space, principal: owner, ...extra });
    const skipped = await imp({ onDuplicate: "skip", pages: [{ sourceKey: "notion:roadmap", parentSourceKey: null, title: "Roadmap", body: "Changed text" }] });
    assert.deepEqual([skipped.skipped, skipped.created], [1, 0]);
    const unchanged = await imp({ onDuplicate: "update", pages: [{ sourceKey: "notion:roadmap", parentSourceKey: null, title: "Roadmap", body: "Imported Notion roadmap." }] });
    assert.deepEqual([unchanged.unchanged, unchanged.updated], [1, 0]);
    const updated = await imp({ onDuplicate: "update", pages: [{ sourceKey: "notion:roadmap", parentSourceKey: null, title: "Roadmap", body: "Updated Notion roadmap v2." }] });
    assert.deepEqual([updated.updated, updated.pages[0].headRevision], [1, 2]);
    const preserved = await imp({ onDuplicate: "update", pages: [{ sourceKey: "notion:roadmap", parentSourceKey: null, title: "Roadmap", body: "Broken ![x](a.png)", preserveExisting: true }] });
    assert.deepEqual([preserved.skipped, preserved.updated, preserved.pages[0].headRevision], [1, 0, 2]);
    assert.match((await repo.read({ requestId: r(), spaceId: ids.space, pageId: updated.pages[0].pageId, principal: owner })).page.body, /Updated Notion roadmap v2\./u);

    const repaired = await imp({
      onDuplicate: "skip",
      pages: [
        { sourceKey: "notion:db-tasks", parentSourceKey: "notion:roadmap", title: "Tasks", body: "Repaired with attachment xmatrix:page-file/a.pdf", repairUnmodified: true },
        { sourceKey: "notion:roadmap", parentSourceKey: null, title: "Roadmap", body: "Should NOT overwrite r2", repairUnmodified: true },
      ],
    });
    assert.deepEqual([repaired.updated, repaired.skipped, repaired.pages[0].headRevision, repaired.pages[1].headRevision], [1, 1, 2, 2]);
    assert.match((await repo.read({ requestId: r(), spaceId: ids.space, pageId: repaired.pages[0].pageId, principal: owner })).page.body, /xmatrix:page-file\/a\.pdf/u);

    for (let batch = 0; batch < 7; batch++) {
      const start = batch * 100, count = batch === 6 ? 50 : 100;
      const rows = Array.from({ length: count }, (_, idx) => ({
        sourceKey: `notion:row-${start + idx}`, parentSourceKey: "notion:db-tasks", title: `Task ${start + idx + 1}`, body: `Row ${start + idx + 1}`,
      }));
      assert.equal((await imp({ pages: rows })).created, count);
    }
    assert.equal((await repo.tree({ requestId: r(), spaceId: ids.space, principal: owner })).pages.length, 1 + 2 + 650);
  });
});
