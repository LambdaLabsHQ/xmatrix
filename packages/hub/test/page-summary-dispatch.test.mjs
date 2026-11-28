import assert from "node:assert/strict";
import { Client } from "pg";
import * as db from "@xmatrix/db";
import * as protocol from "@xmatrix/protocol";

import { connectionString, integration, savepointDatabase } from "../../db/test/postgres-database.fixture.mjs";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { loadTextTaskMachines, onlineTextTaskDaemons, seedTextTaskSpace, textTaskImports } from "./support/text-task-fixture.mjs";

integration("a page summary sends text only to a Machine whose owner currently reads that page", async () => {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    const spaceId = `summary-${crypto.randomUUID()}`;
    const owner = { kind: "user", id: `${spaceId}-owner` };
    const member = { kind: "user", id: `${spaceId}-member` };
    const outsider = { kind: "user", id: `${spaceId}-outsider` };
    await seedTextTaskSpace(client, { spaceId, owner, member, name: "Summary test" });
    let unavailable = false, readAttempts = 0;
    let readFailures = [];
    const database = savepointDatabase(client, text => text, context => {
      if (context.operation === "page.read") {
        readAttempts++;
        if (readFailures.length) throw readFailures.shift();
      }
      if (unavailable && context.operation === "page.read") throw new db.PageControlError("database_unavailable", 503);
    });
    const pages = new db.PostgresPageRepository(database);
    const create = async input => (await pages.create({ requestId: crypto.randomUUID(), spaceId, principal: owner,
      ...input })).page;
    const parent = await create({ title: "Private", accessMode: "restricted", body: "Private ledger\n" });
    const child = await create({ title: "Child", parentPageId: parent.pageId, body: "Inherited private ledger\n" });
    const open = await create({ title: "Open", body: "Public plan\n" });
    const recovering = await create({ title: "Recovery", body: "Recoverable plan\n" });
    let candidates = [member];
    const commands = [];
    let issueFailure;
    let targetFailure;
    const resolve = textTaskImports(database, { commands,
      issue: () => { if (issueFailure) { const error = issueFailure; issueFailure = undefined; throw error; } },
      targets: () => {
        if (targetFailure) { const error = targetFailure; targetFailure = undefined; throw error; }
        return candidates.map(candidate => ({ ownerUserId: candidate.id, machineId: candidate.id, hostId: "host",
          harness: "claude" }));
      },
      xmatrixDb: onlineTextTaskDaemons });
    const machines = await loadTextTaskMachines(resolve);
    const { startPageSummary } = await loadCommonJsSourceModule(new URL("../src/page-summary.ts", import.meta.url),
      name => name === "./text-task-machines" ? machines : resolve(name));
    const start = page => startPageSummary({}, { spaceId, pageId: page.pageId });
    for (const page of [parent, child]) {
      assert.equal((await start(page)).started, false, "a member's Machine must not receive a restricted page");
      assert.equal(commands.length, 0);
    }
    candidates = [outsider, member, owner];
    assert.equal((await start(child)).started, true, "an unreadable candidate does not hide an authorized one");
    assert.equal(commands.at(-1).ownerUserId, owner.id);
    // A page at its first revision has no earlier text: the whole of it is what changed.
    assert.equal(commands.at(-1).payload.input,
      "<changed>\n+ # Child\n+ Inherited private ledger\n</changed>\n\n# Child\n\nInherited private ledger\n");
    candidates = [member];
    await pages.update({ requestId: crypto.randomUUID(), spaceId, pageId: parent.pageId, principal: owner,
      access: [{ userId: member.id, access: "read" }] });
    assert.equal((await start(child)).started, true, "a read grant on the ancestor admits its Machine");
    assert.equal(commands.at(-1).ownerUserId, member.id);
    await pages.update({ requestId: crypto.randomUUID(), spaceId, pageId: parent.pageId, principal: owner, access: [] });
    const issued = commands.length;
    assert.equal((await start(child)).started, false, "revocation is checked again at the next dispatch");
    assert.equal(commands.length, issued);
    assert.equal((await start(open)).started, true, "ordinary open pages still use members' Machines");
    assert.equal(commands.at(-1).payload.input, "<changed>\n+ # Open\n+ Public plan\n</changed>\n\n# Open\n\nPublic plan\n");
    const sent = commands.length;
    assert.equal((await startPageSummary({}, { spaceId, pageId: open.pageId, triedRevision: open.headRevision })).reason, "tried");
    await pages.recordSummary({ requestId: crypto.randomUUID(), spaceId, pageId: open.pageId,
      revision: open.headRevision, summary: "Ready" });
    assert.equal((await start(open)).reason, "current");
    assert.equal(commands.length, sent, "current and already-tried revisions are not issued again");
    // Once a page has a summary, what changed is what it gained and lost since the revision that summary read.
    for (const [base, body] of [[1, "# Open\n\nPublic plan\n\nStep one\n"], [2, "# Open\n\nPublic plan, revised\n\nStep one\n"]]) {
      await pages.edit({ requestId: crypto.randomUUID(), spaceId, pageId: open.pageId, principal: owner, baseRevision: base, body });
    }
    assert.equal((await start(open)).started, true);
    assert.equal(commands.at(-1).payload.input,
      "<changed>\n- Public plan\n+ Public plan, revised\n+ Step one\n</changed>\n\n# Open\n\nPublic plan, revised\n\nStep one\n");
    await pages.recordSummary({ requestId: crypto.randomUUID(), spaceId, pageId: open.pageId, revision: 3, summary: "Revised" });
    const sentAgain = commands.length;
    assert.equal((await start(open)).reason, "current");
    assert.equal(commands.length, sentAgain);
    unavailable = true;
    candidates = [member, owner];
    await assert.rejects(start(child), { code: "database_unavailable", status: 503 });
    assert.equal(commands.length, sentAgain, "authority outages never turn into another disclosure attempt");
    unavailable = false;

    // HUB-85: an interrupted preparation used to abandon this revision's summary.
    candidates = [member];
    targetFailure = new Error("Connection terminated due to connection timeout");
    const beforeRecovery = readAttempts;
    const recovered = await start(recovering);
    assert.equal(recovered.started, true);
    assert.ok(readAttempts - beforeRecovery > 1, "retry performs a fresh authorized page read");
    assert.equal(commands.length, sentAgain + 1, "only the successful preparation issues a task");

    readFailures = [new Error("Connection terminated due to connection timeout")];
    assert.equal((await start(child)).started, false, "retry still observes the ancestor's revoked read grant");
    assert.equal(commands.length, sentAgain + 1, "a retried preparation cannot bypass page access");

    const unavailableReads = readAttempts;
    readFailures = Array.from({ length: 2 }, () => new Error("Connection terminated due to connection timeout"));
    await assert.rejects(start(recovering), /connection timeout/u);
    assert.equal(readAttempts - unavailableReads, 2, "a continuing outage exhausts the bounded retry");
    assert.equal(commands.length, sentAgain + 1, "failed preparation never discloses page text");

    const invalidReads = readAttempts;
    readFailures = [Object.assign(new Error("missing relation"), { code: "42P01" })];
    await assert.rejects(start(recovering), { code: "42P01" });
    assert.equal(readAttempts - invalidReads, 1, "schema defects are surfaced without retry");

    issueFailure = Object.assign(new Error("commit receipt lost"), { code: "DATABASE_COMMIT_UNKNOWN" });
    const replayed = await start(recovering);
    assert.equal(replayed.started, true);
    assert.deepEqual(commands.at(-1), commands.at(-2), "an uncertain commit replays the exact command and payload");
    assert.equal(commands.at(-1).controlId, replayed.requestId);
    assert.equal(commands.length, sentAgain + 3, "one command attempt and its one bounded replay");
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});

// 2026-10-15: nobody names a Machine for a text task (a conversation's About, a page's summary), so a
// Machine whose owner turned automatic assignment off ("Agents start here only when named") gets none.
integration("a text task goes only to a Machine its owner leaves to automatic assignment", async () => {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    const owner = `text-task-${crypto.randomUUID()}`;
    const machineId = name => `machine:${owner}:${name}`;
    for (const [name, autoAssign] of [["Laptop", false], ["Server", null]]) {
      await client.query(`INSERT INTO data.machines (owner_user_id,machine_id,name,auto_assign) VALUES ($1,$2,$3,$4)`,
        [owner, machineId(name), name, autoAssign]);
      await client.query(`INSERT INTO data.machine_daemons (daemon_id,owner_user_id,owner_email,machine_id,hostname,status,
          capabilities_json,metadata_json,connection_epoch,version,created_at,updated_at)
        VALUES ($1,$2,'owner@example.test',$3,$4,'online',$5::jsonb,'{}',1,1,now(),now())`,
      [`daemon:${owner}:${name}`, owner, machineId(name), name, JSON.stringify([protocol.MACHINE_TEXT_TASK_CAPABILITY])]);
    }
    const { textTaskMachines } = await loadTextTaskMachines(textTaskImports(savepointDatabase(client, text => text), {
      commands: [], targets: () => ["Laptop", "Server"].map(name => ({ ownerUserId: owner, machineId: machineId(name),
        hostId: name, harness: "claude" })) }));
    const chosen = [];
    for await (const machine of textTaskMachines({}, "space", "test")) chosen.push(machine.machineId);
    assert.deepEqual(chosen, [machineId("Server")], "the Laptop comes first but takes only named work");
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
