import assert from "node:assert/strict";
import * as db from "@xmatrix/db";

import { connectionString, integration, savepointDatabase } from "../../db/test/postgres-database.fixture.mjs";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { inUndoneTransaction, loadTextTaskMachines, onlineTextTaskDaemons, seedTextTaskSpace,
  textTaskImports } from "./support/text-task-fixture.mjs";

integration("a briefing is written once for what its reader may read, on a Machine whose owner may read the same", () =>
  inUndoneTransaction(connectionString, async (client) => {
    const spaceId = `briefing-${crypto.randomUUID()}`;
    const owner = { kind: "user", id: `${spaceId}-owner` };
    const member = { kind: "user", id: `${spaceId}-member` };
    await seedTextTaskSpace(client, { spaceId, owner, member, name: "Briefing test" });
    const database = savepointDatabase(client, text => text);
    const pages = new db.PostgresPageRepository(database);
    const create = async input => (await pages.create({ requestId: crypto.randomUUID(), spaceId, principal: owner, ...input })).page;
    let candidates = [member];
    const commands = [];
    const resolve = textTaskImports(database, { commands, xmatrixDb: onlineTextTaskDaemons,
      targets: () => candidates.map(candidate => ({ ownerUserId: candidate.id, machineId: candidate.id, hostId: "host", harness: "claude" })) });
    const machines = await loadTextTaskMachines(resolve);
    const summary = await loadCommonJsSourceModule(new URL("../src/page-summary.ts", import.meta.url),
      name => name === "./text-task-machines" ? machines : resolve(name));
    const briefing = await loadCommonJsSourceModule(new URL("../src/page-briefing.ts", import.meta.url),
      name => name === "./text-task-machines" ? machines : name === "./page-summary" ? summary : resolve(name));
    const { PAGE_BRIEFING_INSTRUCTION, briefingDay, pageBriefing, pageBriefingAnswered, pageBriefingRequest, writeDueBriefings } = briefing;
    // A page's summary execution answering is how the Hub hears that a page changed and was left.
    const { pageSummaryAnswered } = await loadCommonJsSourceModule(new URL("../src/page-summary-answer.ts", import.meta.url),
      name => name === "./page-summary" ? summary : name === "./page-briefing" ? briefing
        : name === "./page-session-id" ? { pageSessionId: () => "session" }
          : name === "@xmatrix/protocol/error-reporting" ? { reportError: error => { throw error; } } : resolve(name));
    // The reader's own days, as their Web asks for them and as the background writes them.
    const zone = "Asia/Shanghai";
    const [today, yesterday] = [0, 1].map(daysAgo => briefingDay(Date.now(), zone, daysAgo));
    const ask = (reader, window = today, timeZone = null) => pageBriefing({}, { spaceId, userId: reader.id, ...window, timeZone });
    const answer = (text, status = "completed") => pageBriefingAnswered({}, { requestId: commands.at(-1).controlId,
      result: { status, ...(text ? { text } : {}) } });

    // Nothing changed in the stretch: there is nothing to write, and nothing is started.
    assert.deepEqual(await ask(owner), { state: "none" });
    const secret = await create({ title: "Ledger", accessMode: "restricted", body: "Cash: 12 months\n" });
    const open = await create({ title: "Plan", body: "Launch in March\n" });
    await pages.recordSummary({ requestId: crypto.randomUUID(), spaceId, pageId: open.pageId, revision: 1, summary: "Launch in March" });

    // The owner reads both pages; the only Machine is a member's, who may not read one: nothing is disclosed to it.
    const listed = [{ pageId: open.pageId, title: "Plan" }, { pageId: secret.pageId, title: "Ledger" }];
    const withoutTimes = (read) => ({ ...read, pages: read.pages.map(({ at: _at, ...page }) => page) });
    assert.deepEqual(withoutTimes(await ask(owner)), { state: "unwritten", pages: listed });
    assert.equal(commands.length, 0);

    // With the owner's own Machine it is begun there, once, from both pages and how the Space stands.
    candidates = [member, owner];
    assert.deepEqual(withoutTimes(await ask(owner)), { state: "writing", pages: listed });
    assert.equal(commands.length, 1);
    const task = commands[0];
    assert.equal(task.ownerUserId, owner.id);
    assert.equal(task.payload.instruction, PAGE_BRIEFING_INSTRUCTION);
    assert.deepEqual(pageBriefingRequest(task.controlId)?.spaceId, spaceId);
    assert.match(task.payload.input, /^<stretch from="\d{4}-\d\d-\d\d \d\d:\d\d UTC\+08:00" to="[^"]+" now="[^"]+" \/>\n\n<workspace>\n- Plan: Launch in March\n<\/workspace>/u);
    assert.ok(task.payload.input.includes(`## Plan (page:${open.pageId})\n+ # Plan\n+ Launch in March`));
    assert.ok(task.payload.input.includes(`## Ledger (page:${secret.pageId})\n+ # Ledger\n+ Cash: 12 months`));
    assert.equal((await ask(owner)).state, "writing");
    assert.equal(commands.length, 1, "one being written is not begun again");

    // Answered, it is what the reader is shown, and asking again reads what was kept.
    const said = (lead, pages) => JSON.stringify({ lead, items: [{ topic: "Launch", tone: "shift", figures: ["March"],
      body: "Launch is set for March. Cash covers 12 months.", pages }] });
    await answer("```json\n" + said("Launch is set for March.", [`page:${open.pageId}`, secret.pageId, "page:unknown"]) + "\n```");
    const written = await ask(owner);
    assert.deepEqual([written.state, written.briefing.lead, written.briefing.pages.map(page => page.title)],
      ["written", "Launch is set for March.", ["Plan", "Ledger"]]);
    assert.deepEqual(written.briefing.items, [{ topic: "Launch", tone: "shift", figures: ["March"],
      body: "Launch is set for March. Cash covers 12 months.", pages: [open.pageId, secret.pageId] }],
    "a page the writer named that its reader was not briefed from is not named to them");
    assert.equal(commands.length, 1);

    // Another reader's briefing is their own: written from what they may read, on their own Machine.
    assert.equal((await ask(member)).state, "writing");
    assert.equal(commands.length, 2);
    assert.equal(commands[1].ownerUserId, member.id);
    assert.ok(!commands[1].payload.input.includes("Cash"), "the restricted page's text goes to nobody who may not read it");
    assert.notEqual(commands[1].controlId.split(":")[2], task.controlId.split(":")[2]);

    // A writer that fails leaves nothing, and the next asking begins it again.
    await answer(undefined, "failed");
    assert.equal((await ask(member)).state, "writing");
    assert.equal(commands.length, 3);
    await answer("Launch is set for March.");
    // An answer that is no briefing fails too. Begun twice and not written, it is left for a while: its reader is told
    // it is not written, and nothing more is handed to a Machine however often they ask.
    const left = await ask(member);
    assert.deepEqual([left.state, left.pages.map(page => page.title)], ["unwritten", ["Plan"]]);
    assert.equal((await ask(member)).state, "unwritten");
    assert.equal(commands.length, 3);
    await client.query("UPDATE data.page_briefings SET updated_at=now() - interval '1 hour' WHERE space_id=$1 AND state='failed'", [spaceId]);
    assert.equal((await ask(member)).state, "writing", "after a while it is begun again");
    assert.equal(commands.length, 4);
    await answer(said("Launch is set for March.", [open.pageId]));
    assert.equal((await ask(member)).briefing.lead, "Launch is set for March.");

    // The day moves on: a page changes. Its reader is shown what they were last told and waits for nothing: opening
    // the Overview does not write it again.
    await pages.edit({ requestId: crypto.randomUUID(), spaceId, pageId: open.pageId, principal: owner, baseRevision: 1,
      body: "# Plan\n\nLaunch in April\n" });
    const behind = await ask(owner);
    assert.deepEqual([behind.state, behind.behind, behind.briefing.lead], ["written", "waiting", "Launch is set for March."]);
    assert.ok(Date.now() - Date.parse(behind.briefing.writtenAt) < 60_000, "it says when it was written");
    assert.equal(commands.length, 4);

    // It is written again in the background. Opening the Overview from a Web that says where its reader's days begin
    // makes them one of its readers, due at once when what they were shown is behind.
    const reader = async (userId = owner.id) => (await client.query(`SELECT time_zone, due_at, round(extract(epoch FROM due_at - now()) / 60) AS minutes
      FROM data.page_briefing_readers WHERE space_id=$1 AND user_id=$2`, [spaceId, userId])).rows[0];
    const dueNow = (userId = owner.id) => client.query("UPDATE data.page_briefing_readers SET due_at=now() WHERE space_id=$1 AND user_id=$2", [spaceId, userId]);
    assert.equal(await reader(), undefined, "a Web that does not say it is answered and not written for");
    await ask(owner, today, zone);
    assert.deepEqual([(await reader()).time_zone, Number((await reader()).minutes)], [zone, 0]);
    // A day still running is written again once an hour at most: the pass leaves it until then.
    await writeDueBriefings({});
    assert.equal(commands.length, 4);
    assert.ok(Math.abs(Number((await reader()).minutes) - 60) <= 1, `looked at again in ${(await reader()).minutes} minutes`);
    // The hour over, the pass begins it on the reader's Machine from how the pages stand now.
    await client.query("UPDATE data.page_briefings SET updated_at=now() - interval '61 minutes' WHERE space_id=$1 AND state='done' AND reader_user_id=$2",
      [spaceId, owner.id]);
    await dueNow();
    await writeDueBriefings({});
    assert.equal(commands.length, 5);
    assert.equal(commands[4].ownerUserId, owner.id);
    assert.ok(commands[4].payload.input.includes("+ Launch in April"));
    assert.match(commands[4].payload.input, /^<stretch from="\d{4}-\d\d-\d\d 00:00 UTC\+08:00" to="\d{4}-\d\d-\d\d 00:00 UTC\+08:00"/u,
      "the writer is told the reader's day by their own clock");
    assert.equal(Number((await reader()).minutes), 10, "and looks again when it should have been written");
    // Meanwhile the reader has their last one, and is told a new one is being written; the pass begins nothing twice.
    assert.deepEqual([(await ask(owner)).state, (await ask(owner)).behind, (await ask(owner)).briefing.lead],
      ["written", "writing", "Launch is set for March."]);
    await dueNow();
    await writeDueBriefings({});
    assert.equal(commands.length, 5);
    await answer(said("Launch moved to April.", [open.pageId]));
    const rewritten = await ask(owner);
    assert.deepEqual([rewritten.state, rewritten.behind, rewritten.briefing.lead], ["written", undefined, "Launch moved to April."]);
    // Written from how the pages stand, nothing is owed: the pass takes the reader and leaves them until a page changes.
    await dueNow();
    await writeDueBriefings({});
    assert.deepEqual([commands.length, (await reader()).due_at], [5, null]);

    // A page changed and its summary execution answered, whatever it answered: the Space's readers are due once
    // the change has settled.
    await pageSummaryAnswered({}, { requestId: `page-summary:${spaceId}:${open.pageId}:2:${crypto.randomUUID()}`, result: { status: "failed" } });
    assert.equal(Number((await reader()).minutes), 5);
    assert.equal((await client.query("SELECT count(*)::int AS readers FROM data.page_briefing_readers WHERE space_id=$1", [spaceId])).rows[0].readers, 1);

    // A day that is over is written once more, at once: its last briefing. Yesterday here holds a page's making.
    const inYesterday = (pageId, minutesBeforeItsEnd) => client.query(
      "UPDATE data.page_revisions SET created_at=$3 WHERE space_id=$1 AND page_id=$2 AND revision=1",
      [spaceId, pageId, new Date(Date.parse(yesterday.to) - minutesBeforeItsEnd * 60_000).toISOString()]);
    const notes = await create({ title: "Notes", body: "Kickoff held\n" });
    await inYesterday(notes.pageId, 60);
    await dueNow();
    await writeDueBriefings({});
    assert.equal(commands.length, 6, "yesterday is begun; today, written a moment ago, waits its hour");
    const changesOf = command => command.payload.input.split("<changes>")[1];
    assert.ok(changesOf(commands[5]).includes("+ Kickoff held") && !changesOf(commands[5]).includes("Launch"));
    await answer(said("Kickoff was held.", [notes.pageId]));
    assert.equal((await ask(owner, yesterday)).briefing.lead, "Kickoff was held.");
    await inYesterday(secret.pageId, 30);
    assert.deepEqual([(await ask(owner, yesterday)).behind, commands.length], ["waiting", 6], "its reader does not begin it by looking");
    await dueNow();
    await writeDueBriefings({});
    assert.equal(commands.length, 7, "the pass does, without waiting an hour: the day will not change again");
    assert.ok(commands[6].payload.input.includes("+ Cash: 12 months"));
    await answer(said("Kickoff was held and the ledger opened.", [notes.pageId, secret.pageId]));
    assert.deepEqual([(await ask(owner, yesterday)).behind, (await ask(owner, yesterday)).briefing.lead],
      [undefined, "Kickoff was held and the ledger opened."]);

    // With no Machine to write on, the pass looks again in a while; a reader who left the Space is taken and left.
    candidates = [];
    await client.query("UPDATE data.page_briefings SET updated_at=now() - interval '61 minutes' WHERE space_id=$1 AND state='done'", [spaceId]);
    await client.query(`INSERT INTO data.page_briefing_readers (space_id,user_id,time_zone,opened_at,due_at)
      VALUES ($1,$2,'UTC',now(),now())`, [spaceId, `${spaceId}-gone`]);
    await dueNow();
    await writeDueBriefings({});
    assert.deepEqual([commands.length, Number((await reader()).minutes), (await reader(`${spaceId}-gone`)).due_at], [7, 10, null]);
    // A stretch in which nothing changed has no briefing, whatever happened outside it.
    assert.deepEqual(await ask(owner, { from: new Date(Date.now() - 4 * 86_400_000).toISOString(),
      to: new Date(Date.now() - 3 * 86_400_000).toISOString(), offsetMinutes: 0 }), { state: "none" });
  }));
