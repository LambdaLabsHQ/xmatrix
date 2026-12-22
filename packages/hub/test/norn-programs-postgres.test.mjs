import assert from "node:assert/strict";
import { describe } from "node:test";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import {
  createAuthorityDatabase,
  enqueueNornEventDeliveries,
  NORN_AUTHORITY_LEFT_SPACE,
  NORN_CHANNEL_DUE_SQL,
  NORN_REMOVED_FROM_PAGE,
  PostgresNornProgramRepository,
  readMessageNornPrograms,
  readNornRequest,
  readNornRequestsOfPerson,
  readWaitingNornPrograms,
} from "../../db/dist/index.js";
import { fenceChannelRunsForStop } from "../../db/dist/channel-stop-fence.js";
import { initialMessageSource } from "../../db/dist/runtime-initial-input.js";
import { integration, isolatedPostgres, seedOwnedTestSpace } from "../../db/test/postgres-database.fixture.mjs";
import { nornActionAnswer, nornQuestionSource, nornStartLedger, nornStep } from "../src/norn-host.ts";

const placement = { spaceId: "space", shardId: "shard-0", placementEpoch: 1 };
const source = `switch run(@codex, "Review the design")->wait {
| Answered(_) => "reviewed"
| Broke(why) => why
| other => fail(other)
}`;

async function conversation(prefix, body) {
  const f = await isolatedPostgres(prefix);
  const sql = async (text, values = []) => (await f.client.query(text, values)).rows;
  let database;
  try {
    await seedOwnedTestSpace(f.client, "space", "owner");
    await sql(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at)
      VALUES ('channel','space','Conversation','channel','open','channel',1,now(),now())`);
    const message = (id, seq, kind = "user", author = "owner") => sql(
      `INSERT INTO data.messages(space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,body_hash,created_at)
       VALUES ('space','channel',$1,$2,1,$3,$4,'xmatrix.message.text',repeat('a',64),'inline','fixture',now(),now(),$1,repeat('a',64),now())`,
      [id, seq, kind, author],
    );
    database = createAuthorityDatabase({
      connectionString: f.url.toString(), shardId: "shard-0",
      clientFactory: (config) => new Client({ ...config, options: `-c role=${f.role}` }),
      statementTimeoutMs: 5000, transactionTimeoutMs: 10000, lockTimeoutMs: 2000,
    }).openSession();
    const programs = new PostgresNornProgramRepository(database, placement);
    const scope = (programId = "program") => ({ requestId: randomUUID(), channelId: "channel", programId });
    const startProgram = (programId, src = source, extra = {}) => programs.start(
      { ...scope(programId), authorKind: "user", authorId: "owner", authorityUserId: "owner", source: src, ledger: nornStartLedger, ...extra },
      nornStep(),
    );
    const execution = (binding, instance, messageId, state, at = 1) => sql(
      `INSERT INTO data.agent_message_executions(binding_id,space_id,channel_id,run_id,instance_id,agent_name,channel_instance_id,execution_id,revision,binding_digest,report_digest,source_message_id,source_entity_version,source_body_hash,source_sequence,source_count,state,started_at_millis,updated_at_millis,finished_at_millis,created_at,observed_at,expires_at)
       VALUES ($1,'space','channel',$2,$3,'codex',split_part($3,':',2),$1,1,repeat('b',64),repeat('c',64),$4,1,repeat('a',64),1,1,$5,$6,$6,CASE WHEN $5 IN ('accepted','running') THEN NULL ELSE $6::bigint END,now(),now(),now()+interval '1 day')`,
      [binding, `${instance}#1`, instance, messageId, state, at],
    );
    const instance = async (id) => {
      await sql(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,created_at,updated_at) VALUES ($1,'owner','channel','running',1,now(),now()) ON CONFLICT (run_id) DO NOTHING`, [`${id}#1`]);
      await sql(`INSERT INTO data.instances(instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at) VALUES ($1,$2,'channel',split_part($1,':',2)::int,'idle',1,now(),now())`, [id, `${id}#1`]);
    };
    const registerRun = async (id, harness) => {
      await sql("INSERT INTO data.agent_registrations VALUES ('owner','machine',$1,1,now(),now()) ON CONFLICT DO NOTHING", [harness]);
      await sql("INSERT INTO data.space_agent_registrations VALUES ('space','owner','machine',$1,$1,'{}',1,now(),now()) ON CONFLICT DO NOTHING", [harness]);
      await instance(id);
      await sql(`INSERT INTO data.run_agent_registrations(run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
        VALUES ($1,'space','owner','machine',$2,'owner',$1,repeat('d',64),1,1,1,1,'{}')`, [`${id}#1`, harness]);
    };
    const seedLaunch = (id, triggerId, state = "admitted", at = new Date().toISOString()) => sql(
      `INSERT INTO data.agent_launches(launch_id,space_id,channel_id,trigger_id,launch_kind,owner_user_id,run_id,instance_id,execution_key,control_id,machine_id,hostname,state,spawn_payload_json,next_attempt_at,created_at,updated_at)
       VALUES ($2,'space','channel',$1,'mention','owner',$3,$4,$2,$2,'machine-1','host-1',$5,'{}',now(),$6,$6)`,
      [triggerId, `launch-${id}`, `${id}#1`, id, state, at],
    );
    const seedOwner = () => sql(`INSERT INTO control.auth_users(id,name,email,handle,profile_version,created_at,updated_at) VALUES ('owner','Owner','owner@example.com','owner',1,now(),now()) ON CONFLICT (id) DO NOTHING`);
    const due = async () => (await sql(`SELECT ${NORN_CHANNEL_DUE_SQL} <= clock_timestamp() AS due`, ["channel"]))[0].due;
    const inTransaction = (work) => database.transaction({ requestId: randomUUID(), operation: "norn.test", placement }, work);
    const stopChannel = (stopScope) => inTransaction((tx) => fenceChannelRunsForStop(tx, {
      spaceId: "space", channelId: "channel", actorUserId: "owner", sourceMessageId: "stop", at: new Date().toISOString(), scope: stopScope,
    }));
    await body({ sql, message, programs, scope, startProgram, execution, instance, registerRun, seedLaunch, seedOwner, due, inTransaction, stopChannel, database });
  } finally {
    await database?.close?.();
    await f.close();
  }
}

describe("norn programs postgres", { concurrency: 4 }, () => {
  integration("ledger, deliveries, abandonment, outside events, person access revocation, rollback retry, and stop fences", () =>
    conversation("norn_programs", async ({ sql, message, programs, scope, startProgram, execution, instance, seedOwner, due, inTransaction, stopChannel, database }) => {
      await message("program", 1);
      assert.equal((await startProgram("program")).status, "running");
      assert.equal(await startProgram("program"), undefined);
      assert.equal(await startProgram("absent"), undefined);
      const [delivery] = (await programs.channelWork(scope())).deliveries;
      assert.deepEqual([delivery.holder, delivery.epoch, delivery.deliveryMessageId], ["@codex", 0, `norn:${delivery.requestRef}:0`]);
      assert.equal(await due(), true);

      await message(delivery.deliveryMessageId, 2, "system", "xmatrix");
      const srcFor = (u) => inTransaction((tx) => initialMessageSource(tx, { spaceId: "space", channelId: "channel", messageId: delivery.deliveryMessageId, actorUserId: u }));
      assert.equal((await srcFor("owner")).messageId, delivery.deliveryMessageId);
      assert.equal(await srcFor("someone-else"), undefined);

      await sql(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,created_at,updated_at) VALUES ('channel:2#1','owner','channel','running',1,now(),now()),('channel:3#1','owner','channel','running',1,now(),now())`);
      await execution("binding", "channel:2", delivery.deliveryMessageId, "running");
      await programs.delivered({ ...scope(), ledgerRequestId: delivery.requestId, epoch: 0 });
      assert.equal(await due(), null);
      const held = (run) => programs.heldRequest({ requestId: randomUUID(), channelId: "channel", requestRef: delivery.requestRef, runId: run });
      assert.equal((await held("channel:2#1")).requestId, delivery.requestId);
      await assert.rejects(held("channel:3#1"), { code: "norn_request_not_held" });
      assert.equal((await programs.openRequests({ requestId: randomUUID(), channelId: "channel", runId: "channel:2#1", instanceId: "channel:2" }))[0].held, true);

      await instance("channel:2");
      await sql("UPDATE data.agent_message_executions SET state='interrupted',revision=2,updated_at_millis=2,finished_at_millis=2");
      assert.equal(await due(), null);
      await execution("later", "channel:2", "program", "completed", 3);
      assert.equal(await due(), true);
      await sql("UPDATE data.agent_message_executions SET state='completed',revision=3 WHERE binding_id='binding'");
      assert.equal((await programs.advance(scope(), nornStep())).status, "completed");
      await assert.rejects(held("channel:2#1"), { code: "norn_request_ended" });
      assert.match((await programs.channelWork(scope())).reports[0].ended.result.value, /ended without an answer/u);
      await programs.reported(scope());
      assert.equal((await programs.channelWork(scope())).releases[0].requestId, delivery.requestId);
      await programs.released({ ...scope(), ledgerRequestId: delivery.requestId });
      assert.equal(await due(), null);

      // Outside event waiting, rollback deferral, and removal.
      await message("events", 4);
      const evSrc = `ciFailed("acme/app")->forEach(what => ask(@codex, what)->wait)`;
      await startProgram("events", evSrc);
      const [waiting] = await readWaitingNornPrograms(database, { requestId: randomUUID(), spaceId: "space" });
      const outside = nornStep(undefined, { id: "ci-1", streams: waiting.waits, what: "Workflow CI failed on main" });
      await sql("UPDATE data.norn_programs SET source='(' WHERE program_id='events'");
      assert.match((await programs.advance(scope("events"), outside)).refusal, /does not check/u);
      await sql("UPDATE data.norn_programs SET source=$1 WHERE program_id='events'", [evSrc]);
      await programs.advance(scope("events"), nornStep());
      assert.equal((await programs.channelWork(scope())).deliveries[0].request.text, "Workflow CI failed on main");
      await programs.advance(scope("events"), nornStep({ requestId: (await programs.channelWork(scope())).deliveries[0].requestId, epoch: 0, reply: { tag: "Refused", reason: "no" } }));
      await programs.remove(scope("events"));
      assert.equal((await programs.advance(scope("events"), nornStep())).status, "failed");
      await programs.reported(scope("events"));

      // Person request ordering, access revocation, and closing.
      await seedOwner();
      await message("person", 5);
      await startProgram("person", `switch ask(@Owner, "Approve the budget?")->wait { | Broke(why) => why | other => fail(other) }`);
      const [asked] = (await programs.channelWork(scope())).deliveries;
      assert.deepEqual(await programs.people({ requestId: randomUUID(), channelId: "channel", matches: (n) => n === "Owner" }), ["owner"]);
      await programs.delivered({ ...scope("person"), ledgerRequestId: asked.requestId, epoch: 0, holderUserId: "owner" });
      const waitingOn = (u) => readNornRequestsOfPerson(database, { requestId: randomUUID(), spaceId: "space", userId: u });
      assert.equal((await waitingOn("owner")).length, 1);
      assert.deepEqual(await waitingOn("someone-else"), []);

      await message("person-later", 51);
      await startProgram("person-later", `switch ask(@Owner, "Hire?")->wait { | Broke(why) => why | other => fail(other) }`);
      const [later] = (await programs.channelWork(scope())).deliveries;
      await programs.delivered({ ...scope("person-later"), ledgerRequestId: later.requestId, epoch: 0, holderUserId: "owner" });
      assert.deepEqual((await waitingOn("owner")).map((i) => i.programId), ["person-later", "person"]);
      await sql("DELETE FROM data.norn_requests WHERE program_id='person-later'");
      await sql("DELETE FROM data.norn_programs WHERE program_id='person-later'");

      await sql("UPDATE data.channels SET mode='closed' WHERE channel_id='channel'");
      await sql("UPDATE data.space_members SET role='member' WHERE space_id='space' AND user_id='owner'");
      assert.equal(await programs.personRequest({ requestId: randomUUID(), requestRef: asked.requestRef, userId: "owner" }), undefined);
      assert.deepEqual(await waitingOn("owner"), []);
      assert.equal((await programs.advance(scope("person"), nornStep())).status, "completed");
      await sql("UPDATE data.channels SET mode='open' WHERE channel_id='channel'");
      await sql("UPDATE data.space_members SET role='owner' WHERE space_id='space' AND user_id='owner'");
      assert.equal((await programs.channelWork(scope())).closings[0].programId, "person");
      await programs.released({ ...scope("person"), ledgerRequestId: asked.requestId });
      await programs.reported(scope("person"));

      // Retry-only pass & channel stop fence.
      await message("skewed", 6);
      await startProgram("skewed", `after(1h)->wait`);
      const retryAt = Date.now() + 5 * 60_000;
      await programs.advance(scope("skewed"), () => ({ write: { retryAtMs: retryAt }, result: undefined }));
      assert.equal((await sql("SELECT next_due_at FROM data.norn_programs WHERE program_id='skewed'"))[0].next_due_at.getTime(), retryAt);
      await programs.remove(scope("skewed"));
      await programs.advance(scope("skewed"), nornStep());
      await programs.reported(scope("skewed"));

      await message("second", 3);
      await startProgram("second");
      await stopChannel({ kind: "run", runId: "channel:3#1" });
      assert.deepEqual((await programs.channelWork(scope())).passes, []);
      await stopChannel({ kind: "channel" });
      assert.equal((await programs.advance(scope("second"), nornStep())).status, "failed");
      assert.deepEqual(await sql("SELECT count(*)::int AS open FROM data.norn_requests WHERE settled_at IS NULL"), [{ open: 0 }]);
    }));

  integration("reverse-order connector replies resume a fold from the stored continuation", () =>
    conversation("norn_concurrent_reads", async ({ message, programs, scope, startProgram }) => {
      await message("program", 1);
      const src = `type query = {target: string, text: string}\ntype output = {summary: string, url: option<string>, rows: json}
let read: Actions.action<query, output> = Actions.action("cloudflare", "query_database")
let first = Actions.read(read, {target: "fixture", text: "SELECT 1"})
let second = Actions.read(read, {target: "fixture", text: "SELECT 2"})
let left = first->wait?\nlet right = second->wait?
let combined = [left.summary, right.summary]->List.fold("", (acc, entry) => acc ++ entry)
let marker = JSON.asList(right.rows)->Option.flatMap(rows => switch rows { | [row] => JSON.get(row, "__proto__")->Option.flatMap(JSON.asString) | _ => None })->Option.withDefault("missing")
combined ++ ":" ++ marker`;
      assert.equal((await startProgram("program", src)).status, "running");
      const byQ = new Map((await programs.channelWork(scope())).deliveries.map((d) => [d.request.action.input.fields.text.value, d]));
      const finish = (q, res) => programs.advance(scope(), nornStep({ requestId: byQ.get(q).requestId, epoch: 0, reply: nornActionAnswer(res) }));
      assert.equal((await finish("SELECT 2", { summary: "right", data: { rows: [JSON.parse('{"__proto__":"kept"}')] } })).status, "running");
      assert.equal((await finish("SELECT 1", { summary: "left", data: { rows: [] } })).status, "completed");
      assert.deepEqual((await programs.channelWork(scope())).reports[0].ended.result, { type: "string", value: "leftright:kept" });
    }));

  integration("brokeOff hands on once, last Page Agent stays, and Agent asking a question stays until answered", () =>
    conversation("norn_page_stays", async ({ sql, message, programs, scope, startProgram, execution, instance, due }) => {
      await message("page-program", 1, "system", "xmatrix");
      await startProgram("page-program", `run(@codex, "First")->wait?\nrun(@claude, "Second")->wait`, { page: { pageId: "page", name: "main" } });
      const work = () => programs.channelWork(scope());
      const deliver = async (to, pid = "page-program") => {
        const [d] = (await work()).deliveries.filter((e) => e.programId === pid);
        await instance(to);
        await programs.delivered({ ...scope(pid), ledgerRequestId: d.requestId, epoch: d.epoch, instanceId: to });
        return d;
      };
      const answer = (d, pid = "page-program") => programs.advance(scope(pid), nornStep({ requestId: d.requestId, epoch: d.epoch, reply: { typed: "done" } }));

      const first = await deliver("channel:5");
      await execution("failed-turn", "channel:5", first.deliveryMessageId, "failed");
      await sql("UPDATE data.runs SET status='stopped' WHERE run_id='channel:5#1'");
      assert.equal((await programs.advance(scope("page-program"), nornStep())).status, "running");
      const again = await deliver("channel:6");
      assert.deepEqual([again.epoch, again.handedOn], [1, true]);
      await answer(again);
      const second = await deliver("channel:7");
      assert.equal((await answer(second)).status, "completed");
      await programs.reported(scope("page-program"));
      assert.deepEqual((await work()).releases.map((r) => r.requestId), [first.requestId]);
      await programs.released({ ...scope("page-program"), ledgerRequestId: first.requestId });
      assert.equal(await due(), null);

      await message("in-message", 2);
      await startProgram("in-message", `run(@codex, "Third")->wait`);
      const third = await deliver("channel:8", "in-message");
      await message("question", 3, "system", "xmatrix");
      await startProgram("question", `ask(@claude, "Which bucket?")->wait`, { authorKind: "agent", authorId: "channel:8" });
      await answer(third, "in-message");
      await programs.reported(scope("in-message"));
      assert.deepEqual((await work()).releases, []);
      const [q] = (await work()).deliveries;
      await programs.advance(scope("question"), nornStep({ requestId: q.requestId, epoch: 0, reply: { tag: "Refused", reason: "no" } }));
      assert.deepEqual((await work()).releases.map((r) => r.requestId), [third.requestId]);
    }));

  integration("delegation targets addressed Instance, enforces owner authority, supports reclaim, and lets go of started Runs", () =>
    conversation("norn_delegation", async ({ sql, message, programs, scope, startProgram, registerRun, seedLaunch, execution, database }) => {
      await message("asked", 1);
      await startProgram("asked", `confirm(@Owner, "Clean up?")->wait`);
      const [card] = (await programs.channelWork(scope())).deliveries;
      await programs.delivered({ ...scope("asked"), ledgerRequestId: card.requestId, epoch: 0, holderUserId: "owner" });
      await registerRun("channel:2", "claude");
      const at = (address, delegatorUserId = "owner") => programs.instanceAt({ ...scope("asked"), address, delegatorUserId });
      assert.deepEqual([await at("@claude:2"), await at("@Claude:2"), await at("@claude:3"), await at("@codex:2")], [true, true, false, false]);
      await sql("UPDATE data.runs SET owner_user_id='someone-else' WHERE run_id='channel:2#1'");
      assert.deepEqual([await at("@claude:2"), await at("@claude:2", "someone-else")], [false, true]);
      await sql("UPDATE data.runs SET owner_user_id='owner' WHERE run_id='channel:2#1'");

      const delegate = (u, epoch, to) => programs.delegate({ ...scope("asked"), ledgerRequestId: card.requestId, delegatorUserId: u },
        nornStep({ requestId: card.requestId, epoch, delegateTo: to, reason: "You read it" }));
      assert.equal((await delegate("owner", 0, "@claude:2")).refusal, undefined);
      const [deliv] = (await programs.channelWork(scope())).deliveries;
      assert.deepEqual([deliv.holder, deliv.epoch, deliv.addressed?.mention, deliv.delegation.kind], ["@claude:2", 1, "@claude:2", "delegated"]);
      assert.equal((await readNornRequest(database, { requestId: randomUUID(), spaceId: "space", requestRef: card.requestRef, userId: "owner" })).delegatedByReader, true);
      assert.match((await delegate("someone-else", 1, "@codex")).refusal, /cannot delegate it again/u);
      await programs.delivered({ ...scope("asked"), ledgerRequestId: card.requestId, epoch: 1, instanceId: "channel:2" });
      await programs.advance(scope("asked"), nornStep({ requestId: card.requestId, reclaim: true }));
      const [back] = (await programs.channelWork(scope())).deliveries;
      assert.equal(back.delegation.kind, "reclaimed");
      await programs.delivered({ ...scope("asked"), ledgerRequestId: card.requestId, epoch: 2, holderUserId: "owner" });
      await delegate("owner", 2, "@claude:2");
      await programs.delivered({ ...scope("asked"), ledgerRequestId: card.requestId, epoch: 3, instanceId: "channel:2" });
      assert.equal((await programs.advance(scope("asked"), nornStep({ requestId: card.requestId, epoch: 3, reply: { typed: "Yes" } }))).status, "completed");
      assert.deepEqual((await programs.channelWork(scope())).releases, []);

      // Release taker + handed-on release + delegated-away release.
      await message("rel-taker", 2);
      await startProgram("rel-taker", `run(@auto, "Check")->wait`);
      const [rt] = (await programs.channelWork(scope())).deliveries.filter((d) => d.programId === "rel-taker");
      await registerRun("channel:3", "codex");
      await registerRun("channel:4", "codex");
      await seedLaunch("channel:4", rt.deliveryMessageId, "admitted", "2026-11-18T01:05:00Z");
      await seedLaunch("channel:3", rt.deliveryMessageId, "admitted", "2026-11-18T01:00:00Z");
      await sql("UPDATE data.runs SET status='failed' WHERE run_id='channel:4#1'");
      await execution("took", "channel:3", rt.deliveryMessageId, "running");
      await programs.delivered({ ...scope("rel-taker"), ledgerRequestId: rt.requestId, epoch: 0 });
      await programs.advance(scope("rel-taker"), nornStep({ requestId: rt.requestId, epoch: 0, reply: { typed: "ok" } }));
      await programs.reported(scope("rel-taker"));
      assert.deepEqual((await programs.channelWork(scope())).releases.map((r) => [r.requestId, r.runId, r.mention]), [[rt.requestId, "channel:3#1", "codex:3"]]);
      await programs.released({ ...scope("rel-taker"), ledgerRequestId: rt.requestId });

      // Handed-on release & delegated-away release.
      await message("hand-rel", 3);
      await startProgram("hand-rel", `let a = run(@codex, "A")\nlet b = run(@codex, "B")\n(a->wait, b->wait)`);
      const [h1, h2] = (await programs.channelWork(scope())).deliveries.filter((d) => d.programId === "hand-rel");
      await registerRun("channel:5", "cursor");
      await seedLaunch("channel:5", h1.deliveryMessageId, "connected");
      await programs.delivered({ ...scope("hand-rel"), ledgerRequestId: h1.requestId, epoch: 0 });
      await execution("refused", "channel:5", h1.deliveryMessageId, "failed");
      await programs.advance(scope("hand-rel"), nornStep());
      assert.deepEqual((await programs.channelWork(scope())).delegatedAway.map((r) => [r.requestId, r.runId, r.mention]), [[h1.requestId, "channel:5#1", "cursor:5"]]);
      await programs.letGoDelegatedAway({ ...scope("hand-rel"), ledgerRequestId: h1.requestId });
      await sql("UPDATE data.norn_requests SET delegated_away_instance_id='channel:5' WHERE request_id=$1", [h1.requestId]);
      await sql("UPDATE data.norn_requests SET instance_id='channel:5',delivered_at=now() WHERE request_id=$1", [h2.requestId]);
      assert.deepEqual((await programs.channelWork(scope())).delegatedAway, []);
    }));

  integration("callOffQuestion, advancePersonRequest, and Page norn-end wait clearing", () =>
    conversation("norn_call_off_and_person", async ({ sql, message, programs, scope, startProgram, instance, seedOwner }) => {
      await seedOwner();
      await instance("channel:4");
      const qInput = { ...scope("norn-ask:question"), authorKind: "agent", authorId: "channel:4", authorityUserId: "owner", ledger: nornStartLedger, source: `confirm(@Owner, "Clean?")->wait` };
      await assert.rejects(programs.startAgentQuestion(qInput, () => { throw new Error("abort"); }), /abort/u);
      assert.equal((await sql("SELECT * FROM data.agent_inbox")).length, 0);
      assert.equal((await programs.startAgentQuestion(qInput, nornStep())).status, "running");
      assert.equal(await programs.startAgentQuestion(qInput, nornStep()), undefined);
      const [qDeliv] = (await programs.channelWork(scope())).deliveries;
      await programs.delivered({ ...scope("norn-ask:question"), ledgerRequestId: qDeliv.requestId, epoch: 0, holderUserId: "owner" });

      await message("written", 1, "system", "xmatrix");
      await startProgram("written", `confirm(@Owner, "Clean?")->wait`, { authorKind: "agent", authorId: "channel:4" });
      const wDeliv = (await programs.channelWork(scope())).deliveries.find((d) => d.programId === "written");
      await programs.delivered({ ...scope("written"), ledgerRequestId: wDeliv.requestId, epoch: 0, holderUserId: "owner" });

      const callOff = (d, inst = "channel:4") => programs.callOffQuestion({ requestId: randomUUID(), channelId: "channel", requestRef: d.requestRef, instanceId: inst });
      assert.deepEqual([await callOff(qDeliv, "channel:5"), await callOff(wDeliv)], [undefined, undefined]);
      assert.equal(await callOff(qDeliv), "norn-ask:question");
      assert.equal(await callOff(qDeliv), undefined);
      assert.equal((await programs.advance(scope("norn-ask:question"), nornStep())).status, "failed");
      const work = await programs.channelWork(scope());
      assert.equal(work.reports[0].authorInstanceId, "channel:4");
      await programs.reported(scope("norn-ask:question"));

      // advancePersonRequest single-tx lock & settle.
      await message("person-fast", 2);
      const built = nornQuestionSource({ verb: "choose", who: "@Owner", question: "Pick one", options: ["A", "B"] });
      await startProgram("person-fast", built.source);
      const pf = (await programs.channelWork(scope())).deliveries.find((d) => d.programId === "person-fast");
      await programs.delivered({ ...scope("person-fast"), ledgerRequestId: pf.requestId, epoch: 0, holderUserId: "owner" });
      const adv = (userId, typed) => programs.advancePersonRequest({ requestId: randomUUID(), channelId: "channel", requestRef: pf.requestRef, userId },
        (held) => nornStep({ requestId: held.ledgerRequestId, epoch: held.epoch, reply: { typed } }));
      assert.equal(await adv("someone-else", "A"), undefined);
      const ans = await adv("owner", "A");
      assert.deepEqual([ans.result.status, ans.result.settledReply?.tag], ["completed", "Answered"]);
      assert.equal(await adv("owner", "B"), undefined);

      // Starting Run 2 or clearPageEndWaits clears norn-end Needs you waits and bumps attention revision.
      await message("norn-page:run-1", 3, "system", "xmatrix");
      await message("norn-end:norn-page:run-1", 4, "system", "xmatrix");
      await message("human-wait-msg", 5, "agent", "channel:1");
      await sql(`INSERT INTO data.message_attention(space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at,awaiting_response)
        VALUES ('space','user:owner','channel','norn-end:norn-page:run-1','mention',4,now(),TRUE),('space','user:owner','channel','human-wait-msg','mention',5,now(),TRUE)`);
      await message("norn-page:run-2", 6, "system", "xmatrix");
      await startProgram("norn-page:run-2", source, { page: { pageId: "page-1", name: "stability" } });
      await message("norn-end:norn-page:run-2", 7, "system", "xmatrix");
      await sql(`INSERT INTO data.message_attention(space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at,awaiting_response)
        VALUES ('space','user:owner','channel','norn-end:norn-page:run-2','mention',7,now(),TRUE)`);
      await programs.clearPageEndWaits({ requestId: randomUUID(), channelId: "channel" });
      assert.deepEqual(await sql(`SELECT message_id, awaiting_response FROM data.message_attention WHERE channel_id='channel' ORDER BY timeline_sequence`), [
        { message_id: "norn-end:norn-page:run-1", awaiting_response: false },
        { message_id: "human-wait-msg", awaiting_response: true },
        { message_id: "norn-end:norn-page:run-2", awaiting_response: false },
      ]);
      assert.equal(Number((await sql(`SELECT revision FROM data.message_attention_revisions WHERE subject_id='user:owner'`))[0].revision), 2);
    }));

  integration("outside-event durable obligations, killed vs crashed runs, and page block draining/restore/force-stop", () =>
    conversation("norn_events_kill_drain", async ({ sql, message, programs, scope, startProgram, execution, instance, due, stopChannel, database }) => {
      // 1. Durable outside-event obligations & paging (#1642).
      const evSrc = `ciFailed("acme/app")->forEach(what => ask(@codex, what)->wait)`;
      for (const [idx, id] of [[1, "prog-a"], [2, "prog-b"], [3, "prog-c"]]) {
        await message(id, idx);
        await startProgram(id, evSrc);
      }
      const p1 = await readWaitingNornPrograms(database, { requestId: randomUUID(), spaceId: "space", limit: 2 });
      const p2 = await readWaitingNornPrograms(database, { requestId: randomUUID(), spaceId: "space", afterProgramId: p1.at(-1).programId, limit: 2 });
      assert.deepEqual([...p1, ...p2].map((p) => p.programId), ["prog-a", "prog-b", "prog-c"]);
      const payload = { what: "CI failed", streams: p1[0].waits };
      const batch = ["prog-a", "prog-b", "prog-c"].map((programId) => ({ spaceId: "space", channelId: "channel", programId, eventId: "evt-1", payload }));
      assert.equal(await enqueueNornEventDeliveries(database, { requestId: randomUUID(), deliveries: batch }), 3);
      assert.equal(await enqueueNornEventDeliveries(database, { requestId: randomUUID(), deliveries: batch }), 0);

      await programs.rescheduleEventDelivery({ ...scope("prog-a"), eventId: "evt-1", delayMs: 60_000 });
      assert.deepEqual((await programs.channelWork(scope())).eventDeliveries.map((r) => r.programId), ["prog-b", "prog-c"]);
      const step = nornStep(undefined, { id: "evt-1", streams: payload.streams, what: payload.what });
      await programs.deliverEvent({ ...scope("prog-b"), eventId: "evt-1" }, step);
      await sql("UPDATE data.norn_programs SET ledger_json = ledger_json - 'seenEvents' WHERE program_id='prog-b'");
      assert.equal(await programs.deliverEvent({ ...scope("prog-b"), eventId: "evt-1" }, step), undefined);

      await sql("UPDATE data.norn_event_deliveries SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE program_id='prog-a'");
      await programs.deliverEvent({ ...scope("prog-a"), eventId: "evt-1" }, step);
      await sql("UPDATE data.space_members SET role='viewer' WHERE space_id='space' AND user_id='owner'");
      assert.equal((await programs.channelWork(scope())).eventDeliveries.find((r) => r.programId === "prog-c")?.authorityAllowed, false);
      await programs.settleEventDelivery({ ...scope("prog-c"), eventId: "evt-1" });
      await sql("UPDATE data.space_members SET role='owner' WHERE space_id='space' AND user_id='owner'");
      for (const id of ["prog-a", "prog-b", "prog-c"]) {
        await programs.remove(scope(id));
        await programs.advance(scope(id), nornStep());
        await programs.reported(scope(id));
      }

      // 2. Killed run settles Broke without respawn; crashed run hands on once.
      await message("killed-prog", 10);
      await startProgram("killed-prog");
      const kd = (await programs.channelWork(scope())).deliveries.find((d) => d.programId === "killed-prog");
      await instance("channel:10");
      await execution("exec-k", "channel:10", kd.deliveryMessageId, "running");
      await programs.delivered({ ...scope("killed-prog"), ledgerRequestId: kd.requestId, epoch: 0 });
      await stopChannel({ kind: "run", runId: "channel:10#1" });
      assert.equal((await programs.advance(scope("killed-prog"), nornStep())).status, "completed");
      await programs.reported(scope("killed-prog"));
      await programs.released({ ...scope("killed-prog"), ledgerRequestId: kd.requestId });

      await message("crashed-prog", 11);
      await startProgram("crashed-prog");
      const cd = (await programs.channelWork(scope())).deliveries.find((d) => d.programId === "crashed-prog");
      await instance("channel:11");
      await execution("exec-c", "channel:11", cd.deliveryMessageId, "running");
      await programs.delivered({ ...scope("crashed-prog"), ledgerRequestId: cd.requestId, epoch: 0 });
      await sql("UPDATE data.runs SET status='exited' WHERE run_id='channel:11#1'");
      assert.equal((await programs.advance(scope("crashed-prog"), nornStep())).status, "running");
      assert.deepEqual((await programs.channelWork(scope())).deliveries.filter((d) => d.programId === "crashed-prog").map((d) => [d.epoch, d.handedOn]), [[1, true]]);
      await programs.remove(scope("crashed-prog"));
      await programs.advance(scope("crashed-prog"), nornStep());
      await programs.reported(scope("crashed-prog"));

      // 3. Page block drain -> restore -> finish -> force-stop (/kill & author left Space).
      await message("drain-page", 20, "system", "xmatrix");
      await startProgram("drain-page", `let first = run(@codex, "Step 1")->wait?\nrun(@claude, "Never", ~about=first)->wait`, { page: { pageId: "page", name: "cleanup" } });
      const dd = (await programs.channelWork(scope())).deliveries.find((d) => d.programId === "drain-page");
      await instance("channel:12");
      await programs.delivered({ ...scope("drain-page"), ledgerRequestId: dd.requestId, epoch: 0, instanceId: "channel:12" });
      await programs.remove(scope("drain-page"));
      assert.equal((await programs.advance(scope("drain-page"), nornStep())).status, "running");
      assert.equal(await due(), null);
      assert.equal((await readMessageNornPrograms(database, { requestId: randomUUID(), spaceId: "space", programId: "drain-page", userId: "owner" }))[0].stopReason, NORN_REMOVED_FROM_PAGE);
      assert.equal(await programs.restore(scope("drain-page")), true);
      assert.equal((await programs.advance(scope("drain-page"), nornStep())).status, "running");
      await programs.remove(scope("drain-page"));
      await programs.advance(scope("drain-page"), nornStep());
      assert.equal((await programs.advance(scope("drain-page"), nornStep({ requestId: dd.requestId, epoch: 0, reply: { typed: "done" } }))).status, "failed");
      await programs.reported(scope("drain-page"));
      assert.deepEqual((await programs.channelWork(scope())).releases.map((r) => r.requestId), [dd.requestId]);
      await programs.released({ ...scope("drain-page"), ledgerRequestId: dd.requestId });

      // Force-stop via /kill and author leaving Space both override active drain immediately.
      for (const [idx, pid, inst, trigger, expectedErr] of [
        [21, "drain-kill", "channel:13", () => stopChannel({ kind: "channel" }), "Stopped in the conversation"],
        [22, "drain-left", "channel:14", () => sql("DELETE FROM data.space_members WHERE space_id='space' AND user_id='owner'"), NORN_AUTHORITY_LEFT_SPACE],
      ]) {
        await message(pid, idx, "system", "xmatrix");
        await startProgram(pid, `run(@codex, "Task")->wait`, { page: { pageId: "page", name: pid } });
        const d = (await programs.channelWork(scope())).deliveries.find((e) => e.programId === pid);
        await instance(inst);
        await programs.delivered({ ...scope(pid), ledgerRequestId: d.requestId, epoch: 0, instanceId: inst });
        await programs.remove(scope(pid));
        await programs.advance(scope(pid), nornStep());
        await trigger();
        assert.equal(await due(), true);
        assert.equal((await programs.advance(scope(pid), nornStep())).status, "failed");
        assert.equal((await programs.channelWork(scope())).reports.find((r) => r.programId === pid).ended.error, expectedErr);
        await programs.reported(scope(pid));
        await programs.released({ ...scope(pid), ledgerRequestId: d.requestId });
      }
    }));
});
