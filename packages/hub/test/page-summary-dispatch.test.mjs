import assert from "node:assert/strict";
import { Client } from "pg";
import {
  PageControlError,
  PostgresPageRepository,
} from "@xmatrix/db";
const db = {
  PageControlError,
  PostgresPageRepository,
};
import {
  MACHINE_TEXT_TASK_CAPABILITY,
  MACHINE_TEXT_TASK_EXTENDED_HARNESSES_CAPABILITY,
  MACHINE_TEXT_TASK_UNIVERSAL_CAPABILITY,
  PAGE_RESULT_KINDS,
  TEXT_TASK_INPUT_MAX_BYTES,
  pageLineDiff,
  postgresJsonText,
  sliceCodeUnitsSafe,
  utf8ByteLength,
} from "@xmatrix/protocol";
const protocol = {
  MACHINE_TEXT_TASK_CAPABILITY,
  MACHINE_TEXT_TASK_EXTENDED_HARNESSES_CAPABILITY,
  MACHINE_TEXT_TASK_UNIVERSAL_CAPABILITY,
  PAGE_RESULT_KINDS,
  TEXT_TASK_INPUT_MAX_BYTES,
  pageLineDiff,
  postgresJsonText,
  sliceCodeUnitsSafe,
  utf8ByteLength,
};

import { connectionString, integration, savepointDatabase } from "../../db/test/postgres-database.fixture.mjs";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { inUndoneTransaction, loadTextTaskMachines, onlineTextTaskDaemons, seedTextTaskSpace, textTaskImports } from "./support/text-task-fixture.mjs";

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

// 2026-10-15 & 2026-12-01: nobody names a Machine for a text task (a conversation's About, a page's
// summary), so selection reuses automatic launch routing: autoAssign=false, signed-out, uninstalled,
// and quota-exhausted harnesses are excluded; verified live quota ranks ahead of unmeasured; and a
// recent failed text task trips its breaker until a newer text task succeeds.
integration("textTaskMachines reuses automatic routing exclusions, verified quota preference, and failure breakers", () =>
  inUndoneTransaction(connectionString, async (client) => {
    const spaceId = `text-task-space-${crypto.randomUUID()}`;
    const owner = `text-task-${crypto.randomUUID()}`;
    await seedTextTaskSpace(client, { spaceId, owner: { id: owner }, member: { id: `${owner}-m` }, name: "Text task routing" });
    const machineId = name => `machine:${owner}:${name}`;
    const seedRegistration = async ({ name, harness = "claude", autoAssign = null, metadata = {}, quota, capabilities = [protocol.MACHINE_TEXT_TASK_CAPABILITY] }) => {
      const mId = machineId(name);
      await client.query(`INSERT INTO data.machines (owner_user_id,machine_id,name,auto_assign) VALUES ($1,$2,$3,$4)
        ON CONFLICT (owner_user_id,machine_id) DO NOTHING`, [owner, mId, name, autoAssign]);
      await client.query(`INSERT INTO data.machine_daemons (daemon_id,owner_user_id,owner_email,machine_id,hostname,status,
          capabilities_json,metadata_json,connection_epoch,version,created_at,updated_at)
        VALUES ($1,$2,'owner@example.test',$3,$4,'online',$5::jsonb,$6::jsonb,1,1,now(),now())
        ON CONFLICT (daemon_id) DO NOTHING`,
      [`daemon:${owner}:${name}`, owner, mId, name,
        JSON.stringify(capabilities), JSON.stringify(metadata)]);
      await client.query(`INSERT INTO data.agent_registrations (owner_user_id,machine_id,harness,version,created_at,updated_at)
        VALUES ($1,$2,$3,1,now(),now())`, [owner, mId, harness]);
      await client.query(`INSERT INTO data.space_agent_registrations
          (space_id,owner_user_id,machine_id,harness,display_name,configuration_json,version,created_at,updated_at)
        VALUES ($1,$2,$3,$4,$4,'{"workspaceReferences":[],"secretReferences":[],"routing":{"schemaVersion":1,"enabled":true,"models":[],"description":"","maxConcurrent":4}}'::jsonb,1,now(),now())`,
      [spaceId, owner, mId, harness]);
      await client.query(`INSERT INTO data.space_agent_registration_access
          (space_id,owner_user_id,machine_id,harness,grant_state,grant_revision,grant_limits,policy_state,policy_revision,policy_limits,updated_at)
        VALUES ($1,$2,$3,$4,'active',1,'{"workspaces":[],"models":[],"secrets":[],"capabilities":[],"maxConcurrent":4}'::jsonb,
          'enabled',1,'{"workspaces":[],"models":[],"secrets":[],"capabilities":[],"maxConcurrent":4}'::jsonb,now())`,
      [spaceId, owner, mId, harness]);
      await client.query(`INSERT INTO control.machine_execution_capacity
          (owner_user_id,machine_id,max_concurrent,version,updated_at)
        VALUES ($1,$2,4,1,now()) ON CONFLICT (owner_user_id,machine_id) DO NOTHING`, [owner, mId]);
      await client.query(`INSERT INTO control.agent_registration_environments
          (owner_user_id,machine_id,harness,declaration_json,version,updated_at)
        VALUES ($1,$2,$3,'{"schemaVersion":1,"enabled":true,"models":[],"description":"","availability":"unattended","maxConcurrent":4,"capabilities":[],"launch":{"runtime":"claude","runtimeArgs":[]}}'::jsonb,1,now())`,
      [owner, mId, harness]);
      if (quota) {
        await client.query(`INSERT INTO control.registration_quota_observations
            (owner_user_id,quota_pool_id,source,remaining,observed_at,expires_at,windows_json,account_json)
          VALUES ($1,$2,$3,$4,now(),now()+interval '1 hour',$5::jsonb,$6::jsonb)`,
        [owner, `registration:${mId}:${harness}`, quota.source ?? "provider", quota.remaining,
          JSON.stringify(quota.windows ?? [{ label: "5h", usedPercent: 100 - quota.remaining, resetAt: new Date(Date.now() + 3_600_000).toISOString() }]),
          JSON.stringify(quota.account ?? { allowed: quota.remaining > 0 })]);
      }
    };
    const inv = (login, installed = true) => ({ harnesses: { schemaVersion: 1, capturedAt: new Date().toISOString(),
      items: [{ id: "claude", installed, probeStatus: installed ? "ok" : "missing",
        ...(installed ? { version: "2.1.0" } : {}), login }] } });
    // Lexicographical order puts 1-laptop..4-unmeasured BEFORE 5-healthy.
    await seedRegistration({ name: "1-laptop", autoAssign: false });
    await seedRegistration({ name: "2-signed-out", metadata: inv("signed_out") });
    await seedRegistration({ name: "3-exhausted", quota: { remaining: 0, account: { allowed: false } } });
    await seedRegistration({ name: "4-unmeasured" });
    await seedRegistration({ name: "5-healthy", quota: { remaining: 25 } });
    const { textTaskMachines } = await loadTextTaskMachines(textTaskImports(savepointDatabase(client, text => text), {
      commands: [] }));
    const list = async () => {
      const chosen = [];
      for await (const machine of textTaskMachines({}, spaceId, "test")) chosen.push(machine.machineId);
      return chosen;
    };
    assert.deepEqual(await list(), [machineId("5-healthy"), machineId("4-unmeasured")],
      "autoAssign=false, signed-out, and exhausted are excluded; verified live quota beats unmeasured");

    // A recent failed text task trips 5-healthy behind 4-unmeasured; a newer completed one clears it.
    await client.query(`INSERT INTO data.machine_daemon_commands
        (command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,attempts,version,
         created_at,updated_at,completed_at,available_at,result_json)
      VALUES ($1,$2,$3,'5-healthy','text_task','{"type":"machine_text_task","presetId":"claude"}'::jsonb,'completed',1,1,
        now()-interval '2 minutes',now()-interval '2 minutes',now()-interval '2 minutes',now()-interval '2 minutes',
        '{"type":"machine_text_task_result","result":{"presetId":"claude","status":"failed","reason":"exit 1"}}'::jsonb)`,
    [`fail:${crypto.randomUUID()}`, owner, machineId("5-healthy")]);
    assert.deepEqual(await list(), [machineId("4-unmeasured"), machineId("5-healthy")],
      "a recent failed text task trips the registration behind untripped candidates");

    await client.query(`INSERT INTO data.machine_daemon_commands
        (command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,attempts,version,
         created_at,updated_at,completed_at,available_at,result_json)
      VALUES ($1,$2,$3,'5-healthy','text_task','{"type":"machine_text_task","presetId":"claude"}'::jsonb,'completed',1,1,
        now()-interval '1 minute',now()-interval '1 minute',now()-interval '1 minute',now()-interval '1 minute',
        '{"type":"machine_text_task_result","result":{"presetId":"claude","status":"completed","text":"ok"}}'::jsonb)`,
    [`ok:${crypto.randomUUID()}`, owner, machineId("5-healthy")]);
    assert.deepEqual(await list(), [machineId("5-healthy"), machineId("4-unmeasured")],
      "a newer completed text task clears the breaker");

    // Extended harnesses (antigravity/grok) require machine_text_task_extended_v1, and universal
    // ACP harnesses (opencode/cursor/etc.) require machine_text_task_v2 so older daemons never
    // receive unsupported tasks.
    await seedRegistration({
      name: "6-v1-antigravity", harness: "antigravity", quota: { remaining: 100 },
      capabilities: [protocol.MACHINE_TEXT_TASK_CAPABILITY],
    });
    await seedRegistration({
      name: "7-ext-antigravity", harness: "antigravity", quota: { remaining: 100 },
      capabilities: [protocol.MACHINE_TEXT_TASK_CAPABILITY, protocol.MACHINE_TEXT_TASK_EXTENDED_HARNESSES_CAPABILITY],
    });
    await seedRegistration({
      name: "8-ext-opencode", harness: "opencode", quota: { remaining: 100 },
      capabilities: [protocol.MACHINE_TEXT_TASK_CAPABILITY, protocol.MACHINE_TEXT_TASK_EXTENDED_HARNESSES_CAPABILITY],
    });
    await seedRegistration({
      name: "9-v2-opencode", harness: "opencode", quota: { remaining: 100 },
      capabilities: [protocol.MACHINE_TEXT_TASK_CAPABILITY, protocol.MACHINE_TEXT_TASK_EXTENDED_HARNESSES_CAPABILITY, protocol.MACHINE_TEXT_TASK_UNIVERSAL_CAPABILITY],
    });
    const chosenAfterExtended = await list();
    assert.ok(chosenAfterExtended.includes(machineId("7-ext-antigravity")),
      "extended_v1-capable daemon offers antigravity text tasks");
    assert.equal(chosenAfterExtended.includes(machineId("6-v1-antigravity")), false,
      "v1-only daemon is excluded for antigravity text tasks");
    assert.equal(chosenAfterExtended.includes(machineId("8-ext-opencode")), false,
      "extended_v1-only daemon is excluded for universal ACP harnesses");
    assert.ok(chosenAfterExtended.includes(machineId("9-v2-opencode")),
      "v2-capable daemon offers universal ACP text-task harnesses");
  }));
