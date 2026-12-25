import assert from "node:assert/strict";
import {
  DatabaseCircuitOpenError,
  PageControlError,
  PostgresPageRepository,
  capacityRejectedAtStart,
  databaseReplayExhausted,
  dueBriefingReaders,
  lostBeforeCommit,
} from "@xmatrix/db";
const db = {
  DatabaseCircuitOpenError,
  PageControlError,
  PostgresPageRepository,
  capacityRejectedAtStart,
  databaseReplayExhausted,
  dueBriefingReaders,
  lostBeforeCommit,
};
import { pageBriefingWindow } from "@xmatrix/protocol";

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
    const { PAGE_BRIEFING_INSTRUCTION, pageBriefing, pageBriefingAnswered, pageBriefingRequest, writeDueBriefings } = briefing;
    // A page's summary execution answering is how the Hub hears that a page changed and was left.
    const { pageSummaryAnswered } = await loadCommonJsSourceModule(new URL("../src/page-summary-answer.ts", import.meta.url),
      name => name === "./page-summary" ? summary : name === "./page-briefing" ? briefing
        : name === "./page-session-id" ? { pageSessionId: () => "session" }
          : name === "./apps" ? { appRepository: () => ({ connectorEventRoutes: async () => [] }) }
            : name === "./space-flow-subscription" ? { fanoutSpacePageSummaryEvent: async () => ({ notifiedChannelIds: [], wokenInstanceIds: [] }) }
              : name === "@xmatrix/protocol/error-reporting" ? { reportError: error => { throw error; } } : resolve(name));
    // The Overview's stretches, as the reader's Web asks for them and as the background writes them.
    const zone = "Asia/Shanghai";
    const day = { ...pageBriefingWindow(Date.now(), "day"), offsetMinutes: 480 };
    const ask = (reader, window = day, timeZone = null) => pageBriefing({}, { spaceId, userId: reader.id, ...window, timeZone });
    const answerTo = (command, text, status = "completed") => pageBriefingAnswered({}, { requestId: command.controlId,
      result: { status, ...(text ? { text } : {}) } });
    const answer = (text, status) => answerTo(commands.at(-1), text, status);
    // How long a stretch a writer was handed, in hours, from the reader's clock it is told in.
    const hoursOf = command => {
      const [, from, to] = /^<stretch from="([^"]+) UTC[^"]*" to="([^"]+) UTC/u.exec(command.payload.input);
      return (Date.parse(`${to.replace(" ", "T")}Z`) - Date.parse(`${from.replace(" ", "T")}Z`)) / 3_600_000;
    };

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

    // The stretch moves on: a page changes. Its reader is shown what they were last told and waits for nothing: opening
    // the Overview does not write it again.
    await pages.edit({ requestId: crypto.randomUUID(), spaceId, pageId: open.pageId, principal: owner, baseRevision: 1,
      body: "# Plan\n\nLaunch in April\n" });
    const behind = await ask(owner);
    assert.deepEqual([behind.state, behind.behind, behind.briefing.lead], ["written", "waiting", "Launch is set for March."]);
    assert.ok(Date.now() - Date.parse(behind.briefing.writtenAt) < 60_000, "it says when it was written");
    assert.equal(commands.length, 4);

    // It is written again in the background. Opening the Overview from a Web that says its reader's time zone
    // makes them one of its readers, due at once when what they were shown is behind.
    const reader = async (userId = owner.id) => (await client.query(`SELECT time_zone, due_at, round(extract(epoch FROM due_at - now()) / 60) AS minutes
      FROM data.page_briefing_readers WHERE space_id=$1 AND user_id=$2`, [spaceId, userId])).rows[0];
    const dueNow = (userId = owner.id) => client.query("UPDATE data.page_briefing_readers SET due_at=now() WHERE space_id=$1 AND user_id=$2", [spaceId, userId]);
    const age = (interval, length = null) => client.query(`UPDATE data.page_briefings SET updated_at=now() - $3::interval
      WHERE space_id=$1 AND state='done' AND reader_user_id=$2 AND ($4::interval IS NULL OR stretch_to - stretch_from = $4::interval)`,
    [spaceId, owner.id, interval, length]);
    assert.equal(await reader(), undefined, "a Web that does not say it is answered and not written for");
    await ask(owner, day, zone);
    assert.deepEqual([(await reader()).time_zone, Number((await reader()).minutes)], [zone, 0]);
    // The pass writes every stretch of the pyramid, each told on its own: the 7 days, 30 days and year, never written
    // for this reader, are begun on their Machine; the last 24 hours, written a moment ago, wait their hour.
    await writeDueBriefings({});
    assert.equal(commands.length, 7);
    const wider = commands.slice(4);
    assert.deepEqual(wider.map(command => [command.ownerUserId, hoursOf(command)]), [[owner.id, 168], [owner.id, 720], [owner.id, 8760]]);
    assert.ok(wider.every(command => command.payload.input.includes("+ Launch in April")));
    assert.equal(Number((await reader()).minutes), 10, "and looks again when they should have been written");
    for (const [at, command] of wider.entries()) await answerTo(command, said(`Launch moved to April (${at}).`, [open.pageId]));
    assert.equal((await ask(owner, { ...pageBriefingWindow(Date.now(), "month"), offsetMinutes: 480 })).briefing.lead, "Launch moved to April (1).");
    // The last 24 hours are written again once an hour at most: the pass leaves them until then.
    await dueNow();
    await writeDueBriefings({});
    assert.equal(commands.length, 7);
    assert.ok(Math.abs(Number((await reader()).minutes) - 60) <= 1, `looked at again in ${(await reader()).minutes} minutes`);
    // The hour over, the pass begins them on the reader's Machine from how the pages stand now.
    await age("61 minutes");
    await dueNow();
    await writeDueBriefings({});
    assert.equal(commands.length, 8);
    assert.deepEqual([commands[7].ownerUserId, hoursOf(commands[7])], [owner.id, 24]);
    assert.ok(commands[7].payload.input.includes("+ Launch in April"));
    assert.match(commands[7].payload.input, /^<stretch from="\d{4}-\d\d-\d\d \d\d:00 UTC\+08:00" to="\d{4}-\d\d-\d\d \d\d:00 UTC\+08:00"/u,
      "the writer is told the stretch by the reader's own clock, ending with the hour");
    assert.equal(Number((await reader()).minutes), 10, "and looks again when it should have been written");
    // Meanwhile the reader has their last one, and is told a new one is being written; the pass begins nothing twice.
    assert.deepEqual([(await ask(owner)).state, (await ask(owner)).behind, (await ask(owner)).briefing.lead],
      ["written", "writing", "Launch is set for March."]);
    await dueNow();
    await writeDueBriefings({});
    assert.equal(commands.length, 8);
    await answer(said("Launch moved to April.", [open.pageId]));
    const rewritten = await ask(owner);
    assert.deepEqual([rewritten.state, rewritten.behind, rewritten.briefing.lead], ["written", undefined, "Launch moved to April."]);
    // Written from how the pages stand, nothing is owed: the pass takes the reader and leaves them until a page changes.
    await dueNow();
    await writeDueBriefings({});
    assert.deepEqual([commands.length, (await reader()).due_at], [8, null]);

    // A page changed and its summary execution answered, whatever it answered: the Space's readers are due once
    // the change has settled.
    await pageSummaryAnswered({}, { requestId: `page-summary:${spaceId}:${open.pageId}:2:${crypto.randomUUID()}`, result: { status: "failed" } });
    assert.equal(Number((await reader()).minutes), 5);
    assert.equal((await client.query("SELECT count(*)::int AS readers FROM data.page_briefing_readers WHERE space_id=$1", [spaceId])).rows[0].readers, 1);

    // A change made two days ago is told by the 7 days and wider, not by the last 24 hours. A wider stretch is written
    // again less often: the 7 days, last written an hour ago, wait two hours more.
    const notes = await create({ title: "Notes", body: "Kickoff held\n" });
    await client.query("UPDATE data.page_revisions SET created_at=now() - interval '2 days' WHERE space_id=$1 AND page_id=$2 AND revision=1",
      [spaceId, notes.pageId]);
    await dueNow();
    await writeDueBriefings({});
    assert.equal(commands.length, 8, "the last 24 hours are as they were told; the wider ones wait");
    assert.ok(Math.abs(Number((await reader()).minutes) - 119) <= 1, `looked at again in ${(await reader()).minutes} minutes`);
    await age("25 hours");
    await dueNow();
    await writeDueBriefings({});
    assert.equal(commands.length, 11);
    const changesOf = command => command.payload.input.split("<changes>")[1];
    assert.deepEqual(commands.slice(8).map(hoursOf), [168, 720, 8760]);
    assert.ok(commands.slice(8).every(command => changesOf(command).includes("+ Kickoff held")));
    for (const command of commands.slice(8)) await answerTo(command, said("Kickoff was held.", [notes.pageId]));
    assert.equal((await ask(owner)).briefing.lead, "Launch moved to April.");
    assert.equal((await ask(owner, { ...pageBriefingWindow(Date.now(), "week"), offsetMinutes: 480 })).briefing.lead, "Kickoff was held.");

    // With no Machine to write on, the pass looks again in a while; a reader who left the Space is taken and left.
    candidates = [];
    await pages.edit({ requestId: crypto.randomUUID(), spaceId, pageId: open.pageId, principal: owner, baseRevision: 2,
      body: "# Plan\n\nLaunch in May\n" });
    await age("25 hours");
    await client.query(`INSERT INTO data.page_briefing_readers (space_id,user_id,time_zone,opened_at,due_at)
      VALUES ($1,$2,'UTC',now(),now())`, [spaceId, `${spaceId}-gone`]);
    await dueNow();
    await writeDueBriefings({});
    assert.deepEqual([commands.length, Number((await reader()).minutes), (await reader(`${spaceId}-gone`)).due_at], [11, 10, null]);
    // A stretch in which nothing changed has no briefing, whatever happened outside it.
    assert.deepEqual(await ask(owner, { from: new Date(Date.now() - 4 * 86_400_000).toISOString(),
      to: new Date(Date.now() - 3 * 86_400_000).toISOString(), offsetMinutes: 0 }), { state: "none" });
    // Nor is one asked of a stretch longer than the widest.
    await assert.rejects(ask(owner, { from: new Date(Date.now() - 400 * 86_400_000).toISOString(), to: new Date().toISOString(),
      offsetMinutes: 0 }), { code: "invalid_request" });
  }));
