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
    const { PAGE_BRIEFING_INSTRUCTION, pageBriefing, pageBriefingAnswered, pageBriefingRequest } = await loadCommonJsSourceModule(
      new URL("../src/page-briefing.ts", import.meta.url),
      name => name === "./text-task-machines" ? machines : name === "./page-summary" ? summary : resolve(name));
    const stretch = { from: new Date(Date.now() - 3_600_000).toISOString(), to: new Date(Date.now() + 60_000).toISOString(), offsetMinutes: 480 };
    const ask = (reader, window = stretch) => pageBriefing({}, { spaceId, userId: reader.id, ...window });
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

    // The stretch moves on: a page changes, and its briefing is written again from what it now holds.
    await pages.edit({ requestId: crypto.randomUUID(), spaceId, pageId: open.pageId, principal: owner, baseRevision: 1,
      body: "# Plan\n\nLaunch in April\n" });
    const again = await ask(owner);
    assert.equal(again.state, "writing");
    assert.equal(again.earlier.lead, "Launch is set for March.",
      "until it is written again, its reader has what they were last told of the stretch");
    assert.equal(commands.length, 5);
    assert.ok(commands[4].payload.input.includes("+ Launch in April"));
    // A stretch in which nothing changed has no briefing, whatever happened outside it.
    assert.deepEqual(await ask(owner, { from: new Date(Date.now() - 3 * 86_400_000).toISOString(),
      to: new Date(Date.now() - 2 * 86_400_000).toISOString(), offsetMinutes: 0 }), { state: "none" });
  }));
