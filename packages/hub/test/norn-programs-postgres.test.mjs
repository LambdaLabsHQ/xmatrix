import assert from "node:assert/strict";
import { describe } from "node:test";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { createAuthorityDatabase, enqueueNornEventDeliveries, PostgresNornProgramRepository, readMessageNornPrograms, readNornRequest, readNornRequestsOfPerson, readWaitingNornPrograms, NORN_AUTHORITY_LEFT_SPACE, NORN_CHANNEL_DUE_SQL, NORN_REMOVED_FROM_PAGE } from "../../db/dist/index.js";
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

/** One conversation of an owned Space in its own database, with the repository over it. */
async function conversation(prefix, body) {
  const f = await isolatedPostgres(prefix);
  const sql = async (text, values = []) => (await f.client.query(text, values)).rows;
  let database;
  try {
    await seedOwnedTestSpace(f.client, "space", "owner");
    await sql(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at)
      VALUES ('channel','space','Conversation','channel','open','channel',1,now(),now())`);
    const message = (id, sequence, kind, author) => sql(`INSERT INTO data.messages(space_id,channel_id,message_id,timeline_sequence,
      entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,search_rank_sequence,
      body_hash,created_at) VALUES ('space','channel',$1,$2,1,$3,$4,'xmatrix.message.text',repeat('a',64),'inline','fixture',
        now(),now(),$1,repeat('a',64),now())`, [id, sequence, kind, author]);
    database = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0",
      clientFactory: config => new Client({ ...config, options: `-c role=${f.role}` }), statementTimeoutMs: 5000,
      transactionTimeoutMs: 10000, lockTimeoutMs: 2000 }).openSession();
    const programs = new PostgresNornProgramRepository(database, placement);
    const scope = (programId = "program") => ({ requestId: randomUUID(), channelId: "channel", programId });
    /** A turn of an Instance on a message, as the daemon's execution report records it. */
    const execution = (binding, instance, messageId, state, at = 1) => sql(`INSERT INTO data.agent_message_executions(binding_id,space_id,
      channel_id,run_id,instance_id,agent_name,channel_instance_id,execution_id,revision,binding_digest,report_digest,source_message_id,
      source_entity_version,source_body_hash,source_sequence,source_count,state,started_at_millis,updated_at_millis,finished_at_millis,
      created_at,observed_at,expires_at)
      VALUES ($1,'space','channel',$2,$3,'codex',split_part($3,':',2),$1,1,repeat('b',64),repeat('c',64),$4,1,repeat('a',64),1,1,$5,
        $6,$6,CASE WHEN $5 IN ('accepted','running') THEN NULL ELSE $6::bigint END,now(),now(),now()+interval '1 day')`,
    [binding, `${instance}#1`, instance, messageId, state, at]);
    /** An Instance in the conversation with its live Run. */
    const instance = async id => {
      await sql(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,created_at,updated_at)
        VALUES ($1,'owner','channel','running',1,now(),now()) ON CONFLICT (run_id) DO NOTHING`, [`${id}#1`]);
      await sql(`INSERT INTO data.instances(instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
        VALUES ($1,$2,'channel',split_part($1,':',2)::int,'idle',1,now(),now())`, [id, `${id}#1`]);
    };
    const due = async () => (await sql(`SELECT ${NORN_CHANNEL_DUE_SQL} <= clock_timestamp() AS due`, ["channel"]))[0].due;
    const inTransaction = work => database.transaction({ requestId: randomUUID(), operation: "norn.test", placement }, work);
    await body({ sql, message, programs, scope, execution, instance, due, inTransaction, database });
  } finally {
    await database?.close?.();
    await f.close();
  }
}

describe("norn programs postgres", { concurrency: 4 }, () => {
integration("a program's ledger, its delivery and its holder live in PostgreSQL, and an abandoned request is never silent", () =>
  conversation("norn_programs", async ({ sql, message, programs, scope, execution, instance, due, inTransaction, database }) => {
    await message("program", 1, "user", "owner");
    const start = (programId = "program") => programs.start({ ...scope(programId), authorKind: "user", authorId: "owner",
      authorityUserId: "owner", source, ledger: nornStartLedger }, nornStep());

    // The message is the program: it starts once, and a message that is not there starts nothing.
    assert.equal((await start()).status, "running");
    assert.equal(await start(), undefined);
    assert.equal(await start("absent"), undefined);
    let work = await programs.channelWork(scope());
    assert.deepEqual([work.passes, work.reports], [[], []]);
    const [delivery] = work.deliveries;
    assert.deepEqual([delivery.holder, delivery.epoch, delivery.request.text], ["@codex", 0, "Review the design"]);
    assert.equal(delivery.deliveryMessageId, `norn:${delivery.requestRef}:0`);
    assert.equal(await due(), true);

    // xMatrix's delivery message may start a Run for the program's authority, and for nobody else.
    await message(delivery.deliveryMessageId, 2, "system", "xmatrix");
    const sourceFor = actorUserId => inTransaction(tx => initialMessageSource(tx, { spaceId: "space", channelId: "channel",
      messageId: delivery.deliveryMessageId, actorUserId }));
    assert.equal((await sourceFor("owner")).messageId, delivery.deliveryMessageId);
    assert.equal(await sourceFor("someone-else"), undefined);

    // While a turn works on the delivery the request is held; only that Run answers it.
    await sql(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,created_at,updated_at)
      VALUES ('channel:2#1','owner','channel','running',1,now(),now()),('channel:3#1','owner','channel','running',1,now(),now())`);
    await execution("binding", "channel:2", delivery.deliveryMessageId, "running");
    await programs.delivered({ ...scope(), ledgerRequestId: delivery.requestId, epoch: 0 });
    work = await programs.channelWork(scope());
    assert.deepEqual([work.passes, work.deliveries], [[], []]);
    assert.equal(await due(), null);
    const held = run => programs.heldRequest({ requestId: randomUUID(), channelId: "channel", requestRef: delivery.requestRef, runId: run });
    assert.equal((await held("channel:2#1")).requestId, delivery.requestId);
    await assert.rejects(held("channel:3#1"), { code: "norn_request_not_held" });
    const open = await programs.openRequests({ requestId: randomUUID(), channelId: "channel", runId: "channel:2#1", instanceId: "channel:2" });
    assert.deepEqual(open.map(row => [row.requestRef, row.held, row.asked, row.text]), [[delivery.requestRef, true, false, "Review the design"]]);

    // A newer message interrupts the turn: the work is not over while its Instance is there to go on with it.
    await instance("channel:2");
    await sql("UPDATE data.agent_message_executions SET state='interrupted',revision=2,updated_at_millis=2,finished_at_millis=2");
    assert.equal(await due(), null);
    assert.deepEqual((await programs.channelWork(scope())).passes, []);
    // Once that Instance has ended a later turn without answering, the request is left behind.
    await execution("later", "channel:2", "program", "completed", 3);
    assert.equal(await due(), true);
    // The turn ends with no answer: the request is abandoned, its program is due, and the pass ends it Broke.
    await sql("UPDATE data.agent_message_executions SET state='completed',revision=3 WHERE binding_id='binding'");
    assert.equal(await due(), true);
    assert.deepEqual((await programs.channelWork(scope())).passes, ["program"]);
    assert.equal((await programs.advance(scope(), nornStep())).status, "completed");
    await assert.rejects(held("channel:2#1"), { code: "norn_request_ended" });
    work = await programs.channelWork(scope());
    assert.deepEqual([work.passes, work.deliveries, work.reports.map(report => [report.state, report.authorMention, report.ended.result.value])],
      [[], [], [["completed", null, "The Agent's work on this request ended without an answer"]]]);
    await programs.reported(scope());
    // The request has ended: what its delivery started is let go, once. Nothing was launched here, so there is nothing to stop.
    assert.equal(await due(), true);
    assert.deepEqual((await programs.channelWork(scope())).releases.map(release => [release.requestId, release.runId, release.mention, release.authorityUserId]),
      [[delivery.requestId, null, null, "owner"]]);
    await programs.released({ ...scope(), ledgerRequestId: delivery.requestId });
    assert.deepEqual((await programs.channelWork(scope())).releases, []);
    assert.equal(await due(), null);

    // A program that waits for an outside event is found by what it waits on, and hears the event in its ledger.
    await message("events", 4, "user", "owner");
    const eventSource = `ciFailed("acme/app")->forEach(what => ask(@codex, what)->wait)`;
    await programs.start({ ...scope("events"), authorKind: "user", authorId: "owner", authorityUserId: "owner",
      source: eventSource, ledger: nornStartLedger }, nornStep());
    const [waiting] = await readWaitingNornPrograms(database, { requestId: randomUUID(), spaceId: "space" });
    assert.deepEqual([waiting.programId, waiting.authorityUserId, waiting.waits.map(stream => stream.name)], ["events", "owner", ["ciFailed"]]);
    const outside = nornStep(undefined, { id: "ci-1", streams: waiting.waits, what: "Workflow CI failed on main" });
    // Simulate a rollback to a build that cannot read a source already admitted by a newer build.
    await sql("UPDATE data.norn_programs SET source='(' WHERE program_id='events'");
    assert.match((await programs.advance(scope("events"), outside)).refusal, /does not check/u);
    assert.deepEqual((await programs.channelWork(scope())).deliveries, []);
    await sql("UPDATE data.norn_programs SET source=$1 WHERE program_id='events'", [eventSource]);
    await programs.advance(scope("events"), nornStep());
    assert.deepEqual((await programs.channelWork(scope())).deliveries.map(each => [each.programId, each.request.text]),
      [["events", "Workflow CI failed on main"]]);
    // While its round runs it still listens: an event then is kept for the loop, not lost.
    assert.deepEqual((await readWaitingNornPrograms(database, { requestId: randomUUID(), spaceId: "space" })).map(program => program.programId), ["events"]);
    await programs.advance(scope("events"), outside);
    await programs.advance(scope("events"), nornStep({ requestId: (await programs.channelWork(scope())).deliveries[0].requestId, epoch: 0,
      reply: { tag: "Refused", reason: "not now" } }));
    // The round over, it goes on listening; removed, it is gone from every later pass.
    assert.deepEqual((await programs.channelWork(scope())).deliveries, []);
    assert.equal((await readWaitingNornPrograms(database, { requestId: randomUUID(), spaceId: "space" })).length, 1);
    await programs.remove(scope("events"));
    assert.equal((await programs.advance(scope("events"), nornStep())).status, "failed");
    await programs.reported(scope("events"));
    // A request of a person needs nothing working on it: it stays theirs while they can read the conversation,
    // is found by their id alone, and ends when they no longer can.
    await message("person", 5, "user", "owner");
    await sql(`INSERT INTO control.auth_users (id,name,email,handle,profile_version,created_at,updated_at)
      VALUES ('owner','Owner','owner@example.com','owner',1,now(),now()) ON CONFLICT (id) DO NOTHING`);
    await programs.start({ ...scope("person"), authorKind: "user", authorId: "owner", authorityUserId: "owner",
      source: `switch ask(@Owner, "Approve the budget?")->wait { | Broke(why) => why | other => fail(other) }`, ledger: nornStartLedger }, nornStep());
    const [asked] = (await programs.channelWork(scope())).deliveries;
    assert.deepEqual(await programs.people({ requestId: randomUUID(), channelId: "channel", matches: name => name === "Owner" }), ["owner"]);
    await programs.delivered({ ...scope("person"), ledgerRequestId: asked.requestId, epoch: asked.epoch, holderUserId: "owner" });
    assert.deepEqual((await programs.channelWork(scope())).passes, []);
    assert.equal((await programs.personRequest({ requestId: randomUUID(), requestRef: asked.requestRef, userId: "owner" })).programId, "person");
    assert.equal(await programs.personRequest({ requestId: randomUUID(), requestRef: asked.requestRef, userId: "someone-else" }), undefined);
    // What waits on them in the Space lists it, as the ledger has it, and lists nothing for anyone else.
    const waitingOn = userId => readNornRequestsOfPerson(database, { requestId: randomUUID(), spaceId: "space", userId });
    const [theirs, ...others] = await waitingOn("owner");
    assert.deepEqual(others, []);
    assert.deepEqual({ ...theirs, deliveredAt: "", request: theirs.request.text }, { requestRef: asked.requestRef, channelId: "channel",
      deliveryMessageId: `norn:${asked.requestRef}:${asked.epoch}`, deliveredAt: "", programId: "person", pageId: null, pageName: null,
      source: `switch ask(@Owner, "Approve the budget?")->wait { | Broke(why) => why | other => fail(other) }`, authorMention: null,
      request: "Approve the budget?" });
    assert.deepEqual(await waitingOn("someone-else"), []);
    // What was asked later leads: the list is bounded, and the bound keeps what was asked last.
    await message("person-later", 51, "user", "owner");
    await programs.start({ ...scope("person-later"), authorKind: "user", authorId: "owner", authorityUserId: "owner",
      source: `switch ask(@Owner, "Approve the hire?")->wait { | Broke(why) => why | other => fail(other) }`, ledger: nornStartLedger }, nornStep());
    const [later] = (await programs.channelWork(scope())).deliveries;
    await programs.delivered({ ...scope("person-later"), ledgerRequestId: later.requestId, epoch: later.epoch, holderUserId: "owner" });
    assert.deepEqual((await waitingOn("owner")).map(item => item.programId), ["person-later", "person"]);
    await sql("DELETE FROM data.norn_requests WHERE program_id='person-later'");
    await sql("DELETE FROM data.norn_programs WHERE program_id='person-later'");
    assert.deepEqual((await waitingOn("owner")).map(item => item.programId), ["person"]);
    // The conversation is closed to them: the request is left with nobody, and the next pass ends it with the reason.
    await sql("UPDATE data.channels SET mode='closed' WHERE channel_id='channel'");
    await sql("UPDATE data.space_members SET role='member' WHERE space_id='space' AND user_id='owner'");
    // Nothing is theirs to answer once they can no longer read the conversation, even before the pass ends it.
    assert.equal(await programs.personRequest({ requestId: randomUUID(), requestRef: asked.requestRef, userId: "owner" }),
      undefined, "a person who can no longer read holds nothing to answer");
    assert.deepEqual(await waitingOn("owner"), [], "and nothing waits on them there");
    assert.deepEqual((await programs.channelWork(scope())).passes, ["person"]);
    assert.equal((await programs.advance(scope("person"), nornStep())).status, "completed");
    await sql("UPDATE data.channels SET mode='open' WHERE channel_id='channel'");
    await sql("UPDATE data.space_members SET role='owner' WHERE space_id='space' AND user_id='owner'");
    assert.match((await sql("SELECT ledger_json->'ended'->'result'->>'value' AS why FROM data.norn_programs WHERE program_id='person'"))[0].why,
      /@Owner can no longer read this conversation/u);
    // Ended, its card is still to be told how; told, nothing is left of it.
    const [closing] = (await programs.channelWork(scope())).closings;
    assert.deepEqual([closing.programId, closing.holderUserId, closing.deliveryMessageId], ["person", "owner", asked.deliveryMessageId]);
    await programs.released({ ...scope("person"), ledgerRequestId: asked.requestId });
    assert.deepEqual((await programs.channelWork(scope())).closings, []);
    await programs.reported(scope("person"));
    // A pass that cannot be made here moves only the time of the next one: the program and its ledger stay as they are.
    await message("skewed", 6, "user", "owner");
    await programs.start({ ...scope("skewed"), authorKind: "user", authorId: "owner", authorityUserId: "owner",
      source: `after(1h)->wait`, ledger: nornStartLedger }, nornStep());
    const before = (await sql("SELECT ledger_json,revision FROM data.norn_programs WHERE program_id='skewed'"))[0];
    const retryAt = Date.now() + 5 * 60_000;
    await programs.advance(scope("skewed"), () => ({ write: { retryAtMs: retryAt }, result: undefined }));
    const [kept] = await sql("SELECT ledger_json,revision,state,next_due_at FROM data.norn_programs WHERE program_id='skewed'");
    assert.deepEqual([kept.ledger_json, kept.revision, kept.state, kept.next_due_at.getTime()], [before.ledger_json, before.revision, "running", retryAt]);
    await programs.remove(scope("skewed"));
    await programs.advance(scope("skewed"), nornStep());
    await programs.reported(scope("skewed"));
    // A stop of the Channel ends its running programs at their next pass; a stop of one Run does not.
    await message("second", 3, "user", "owner");
    await start("second");
    const stop = scopeOfStop => inTransaction(tx => fenceChannelRunsForStop(tx, { spaceId: "space", channelId: "channel",
      actorUserId: "owner", sourceMessageId: "stop", at: new Date().toISOString(), scope: scopeOfStop }));
    await stop({ kind: "run", runId: "channel:3#1" });
    assert.deepEqual((await programs.channelWork(scope())).passes, []);
    await stop({ kind: "channel" });
    assert.deepEqual((await programs.channelWork(scope())).passes, ["second"]);
    assert.equal((await programs.advance(scope("second"), nornStep())).status, "failed");
    const [ended] = (await programs.channelWork(scope())).reports;
    assert.deepEqual([ended.programId, ended.ended.error], ["second", "Stopped in the conversation"]);
    assert.deepEqual(await sql("SELECT count(*)::int AS open FROM data.norn_requests WHERE settled_at IS NULL"), [{ open: 0 }]);
  }));

integration("reverse-order connector replies resume a fold from the stored continuation", () =>
  conversation("norn_concurrent_reads", async ({ message, programs, scope }) => {
    await message("program", 1, "user", "owner");
    const source = `type query = {target: string, text: string}
type output = {summary: string, url: option<string>, rows: json}
let read: Actions.action<query, output> = Actions.action("cloudflare", "query_database")
let first = Actions.read(read, {target: "fixture", text: "SELECT 1"})
let second = Actions.read(read, {target: "fixture", text: "SELECT 2"})
let left = first->wait?
let right = second->wait?
let combined = [left.summary, right.summary]->List.fold("", (acc, entry) => acc ++ entry)
let marker = JSON.asList(right.rows)->Option.flatMap(rows => switch rows {
  | [row] => JSON.get(row, "__proto__")->Option.flatMap(JSON.asString)
  | _ => None
})->Option.withDefault("missing")
combined ++ ":" ++ marker`;
    const state = await programs.start({ ...scope(), authorKind: "user", authorId: "owner", authorityUserId: "owner",
      source, ledger: nornStartLedger }, nornStep());
    assert.equal(state.status, "running");
    const { deliveries } = await programs.channelWork(scope());
    assert.equal(deliveries.length, 2);
    const byQuery = new Map(deliveries.map(delivery => [delivery.request.action.input.fields.text.value, delivery]));
    const finish = (query, response) => {
      const delivery = byQuery.get(query);
      assert.ok(delivery);
      return programs.advance(scope(), nornStep({
        requestId: delivery.requestId, epoch: delivery.epoch, reply: nornActionAnswer(response),
      }));
    };
    assert.equal((await finish("SELECT 2", { summary: "right", data: { rows: [JSON.parse('{"__proto__":"kept"}')] } })).status, "running");
    assert.deepEqual((await programs.channelWork(scope())).deliveries.map(delivery => delivery.requestId),
      [byQuery.get("SELECT 1").requestId]);
    assert.equal((await finish("SELECT 1", { summary: "left", data: { rows: [] } })).status, "completed");
    const { reports } = await programs.channelWork(scope());
    assert.equal(reports.length, 1);
    assert.deepEqual(reports[0].ended.result, { type: "string", value: "leftright:kept" });
  }));

integration("work that broke off is handed on once, and in a Page program's conversation the Agent that worked last stays", () =>
  conversation("norn_page_stays", async ({ sql, message, programs, scope, execution, instance, due }) => {
    await message("page-program", 1, "system", "xmatrix");
    await programs.start({ ...scope("page-program"), authorKind: "user", authorId: "owner", authorityUserId: "owner",
      page: { pageId: "page", name: "main" }, ledger: nornStartLedger,
      source: `run(@codex, "First")->wait?\nrun(@claude, "Second")->wait` }, nornStep());
    const work = () => programs.channelWork(scope());
    const deliver = async (to, programId = "page-program") => {
      const [delivery] = (await work()).deliveries.filter(each => each.programId === programId);
      await instance(to);
      await programs.delivered({ ...scope(programId), ledgerRequestId: delivery.requestId, epoch: delivery.epoch, instanceId: to });
      return delivery;
    };
    const answer = (delivery, programId = "page-program") => programs.advance(scope(programId),
      nornStep({ requestId: delivery.requestId, epoch: delivery.epoch, reply: { typed: "done" } }));
    const ended = id => sql("UPDATE data.runs SET status='stopped' WHERE run_id=$1", [`${id}#1`]);

    // The first Agent's turn fails: no answer, and nothing works on the request any more.
    const first = await deliver("channel:5");
    assert.equal(first.handedOn, false);
    await execution("failed-turn", "channel:5", first.deliveryMessageId, "failed");
    await ended("channel:5");
    assert.deepEqual((await work()).passes, ["page-program"]);
    // The program is not told yet: the same request is held anew, and delivered again as another message.
    assert.equal((await programs.advance(scope("page-program"), nornStep())).status, "running");
    const again = await deliver("channel:6");
    assert.deepEqual([again.requestId, again.epoch, again.deliveryMessageId, again.handedOn],
      [first.requestId, first.epoch + 1, `norn:${first.requestRef}:${first.epoch + 1}`, true]);
    await answer(again);
    // While the program runs, whoever answered it stays for its next request.
    assert.deepEqual((await work()).releases, []);
    const second = await deliver("channel:7");
    assert.equal((await answer(second)).status, "completed");
    await programs.reported(scope("page-program"));
    // The program over, the Agent that worked last stays where a person can reach it; the one before is let go.
    assert.deepEqual((await work()).releases.map(release => release.requestId), [first.requestId]);
    await programs.released({ ...scope("page-program"), ledgerRequestId: first.requestId });
    assert.deepEqual([(await work()).releases, await due()], [[], null]);

    // An Agent that asked a question while it held a request stays until the question is answered, though its request has ended.
    await message("in-message", 2, "user", "owner");
    await programs.start({ ...scope("in-message"), authorKind: "user", authorId: "owner", authorityUserId: "owner", ledger: nornStartLedger,
      source: `run(@codex, "Third")->wait` }, nornStep());
    const third = await deliver("channel:8", "in-message");
    await message("question", 3, "system", "xmatrix");
    await programs.start({ ...scope("question"), authorKind: "agent", authorId: "channel:8", authorityUserId: "owner", ledger: nornStartLedger,
      source: `ask(@claude, "Which bucket?")->wait` }, nornStep());
    assert.equal((await answer(third, "in-message")).status, "completed");
    await programs.reported(scope("in-message"));
    assert.deepEqual((await work()).releases, []);
    const [question] = (await work()).deliveries;
    await programs.advance(scope("question"), nornStep({ requestId: question.requestId, epoch: question.epoch, reply: { tag: "Refused", reason: "no" } }));
    assert.deepEqual((await work()).releases.map(release => release.requestId), [third.requestId]);
  }));

integration("a request a person delegates goes to the Instance they named, and only they can take it back while it is delegated", () =>
  conversation("norn_delegation", async ({ sql, message, programs, scope, instance, database }) => {
    await message("asked", 1, "user", "owner");
    await programs.start({ ...scope("asked"), authorKind: "user", authorId: "owner", authorityUserId: "owner", ledger: nornStartLedger,
      source: `confirm(@Owner, "Clean up the expired commands?")->wait` }, nornStep());
    const [card] = (await programs.channelWork(scope())).deliveries;
    await programs.delivered({ ...scope("asked"), ledgerRequestId: card.requestId, epoch: card.epoch, holderUserId: "owner" });
    // An Instance is named by its address: here, the program's authority's own, and one that takes messages.
    await instance("channel:2");
    await sql("INSERT INTO data.agent_registrations VALUES ('owner','machine','claude',1,now(),now())");
    await sql("INSERT INTO data.space_agent_registrations VALUES ('space','owner','machine','claude','claude','{}',1,now(),now())");
    await sql(`INSERT INTO data.run_agent_registrations(run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,
        authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
      VALUES ('channel:2#1','space','owner','machine','claude','owner','allocation-2',repeat('d',64),1,1,1,1,'{}')`);
    const at = (address, delegatorUserId = "owner") => programs.instanceAt({ ...scope("asked"), address, delegatorUserId });
    assert.deepEqual([await at("@claude:2"), await at("@Claude:2"), await at("@claude:3"), await at("@codex:2")], [true, true, false, false]);
    // Another person's Instance is theirs to hand a request to, not the program's or anyone else's.
    await sql("UPDATE data.runs SET owner_user_id='someone-else' WHERE run_id='channel:2#1'");
    assert.deepEqual([await at("@claude:2"), await at("@claude:2", "someone-else")], [false, true]);
    await sql("UPDATE data.runs SET owner_user_id='owner' WHERE run_id='channel:2#1'");

    // Delegated: a new holding, delivered to that Instance, and whoever delegated it is known by their id alone.
    const delegate = (delegatorUserId, epoch, to) => programs.delegate({ ...scope("asked"), ledgerRequestId: card.requestId, delegatorUserId },
      nornStep({ requestId: card.requestId, epoch, delegateTo: to, reason: "You read the code" }));
    assert.equal((await delegate("owner", card.epoch, "@claude:2")).refusal, undefined);
    const [delivery] = (await programs.channelWork(scope())).deliveries;
    assert.deepEqual([delivery.holder, delivery.epoch, delivery.addressed?.mention, delivery.delegation.kind, delivery.delegation.reason,
      delivery.withPerson], ["@claude:2", card.epoch + 1, "@claude:2", "delegated", "You read the code", true]);
    const takesBack = async userId => Boolean(await programs.delegatedRequest({ requestId: randomUUID(), requestRef: card.requestRef, userId }));
    const view = async userId => (await readNornRequest(database, { requestId: randomUUID(), spaceId: "space", requestRef: card.requestRef,
      userId })).delegatedByReader;
    assert.deepEqual([await takesBack("owner"), await takesBack("someone-else"), await view("owner")], [true, false, true]);
    // A delegation refused records nobody, and leaves who delegated it as it was.
    assert.match((await delegate("someone-else", card.epoch + 1, "@codex")).refusal, /cannot delegate it again/u);
    assert.deepEqual([await takesBack("owner"), await takesBack("someone-else")], [true, false]);
    await programs.delivered({ ...scope("asked"), ledgerRequestId: card.requestId, epoch: delivery.epoch, instanceId: "channel:2" });
    // Taken back: it is theirs again as a new holding, and nobody has it to take back any more.
    assert.equal((await programs.advance(scope("asked"), nornStep({ requestId: card.requestId, reclaim: true }))).refusal, undefined);
    assert.deepEqual([await takesBack("owner"), await view("owner")], [false, false]);
    const [back] = (await programs.channelWork(scope())).deliveries;
    assert.deepEqual([back.holder, back.epoch, back.addressed, back.delegation.kind], ["@Owner", card.epoch + 2, null, "reclaimed"]);
    // Delegated again and answered there: the request ends, and the Instance that answered it stays at its work.
    await programs.delivered({ ...scope("asked"), ledgerRequestId: card.requestId, epoch: back.epoch, holderUserId: "owner" });
    assert.equal((await delegate("owner", back.epoch, "@claude:2")).refusal, undefined);
    await programs.delivered({ ...scope("asked"), ledgerRequestId: card.requestId, epoch: back.epoch + 1, instanceId: "channel:2" });
    assert.equal((await programs.advance(scope("asked"), nornStep({ requestId: card.requestId, epoch: back.epoch + 1,
      reply: { typed: "Yes" } }))).status, "completed");
    assert.deepEqual((await programs.channelWork(scope())).releases, [], "an Instance delegated to was not started for the request");
  }));

integration("only the Agent that asked a question with a command calls it off, and whoever holds it is told it is no longer asked", () =>
  conversation("norn_call_off", async ({ message, programs, scope, instance, sql }) => {
    await instance("channel:4");
    const ask = async (programId, sequence) => {
      const input = { ...scope(programId), authorKind: "agent", authorId: "channel:4", authorityUserId: "owner", ledger: nornStartLedger,
        source: `confirm(@Owner, "Clean up the expired commands?")->wait` };
      if (programId.startsWith("norn-ask:")) {
        await assert.rejects(programs.startAgentQuestion(input, () => { throw new Error("abort"); }), /abort/);
        assert.equal((await sql("SELECT * FROM data.agent_inbox")).length, 0);
        assert.equal((await programs.startAgentQuestion(input, nornStep())).status, "running");
        assert.equal(await programs.startAgentQuestion(input, nornStep()), undefined);
        assert.deepEqual(await sql("SELECT inbox_id,acknowledged_at IS NOT NULL AS consumed FROM data.agent_inbox"),
          [{ inbox_id: programId, consumed: true }]);
        assert.equal((await sql("SELECT * FROM data.messages")).length, 0);
      } else {
        await message(programId, sequence, "system", "xmatrix");
        await programs.start(input, nornStep());
      }
      const asked = (await programs.channelWork(scope())).deliveries.find(delivery => delivery.programId === programId);
      await programs.delivered({ ...scope(programId), ledgerRequestId: asked.requestId, epoch: asked.epoch, holderUserId: "owner" });
      return asked;
    };
    const question = await ask("norn-ask:question", 1);
    // A program the same Agent wrote in a message is its own to change, not a question: it is not called off this way.
    const written = await ask("written", 2);
    const callOff = (asked, instanceId = "channel:4") => programs.callOffQuestion({ requestId: randomUUID(), channelId: "channel",
      requestRef: asked.requestRef, instanceId });
    assert.deepEqual([await callOff(question, "channel:5"), await callOff(written)], [undefined, undefined]);
    assert.equal(await callOff(question), "norn-ask:question");
    assert.equal(await callOff(question), undefined, "a question is called off once");
    assert.equal((await programs.advance(scope("norn-ask:question"), nornStep())).status, "failed");
    const work = await programs.channelWork(scope());
    assert.deepEqual(work.closings.map(closing => [closing.programId, closing.holderUserId, closing.reply.tag]),
      [["norn-ask:question", "owner", "Cancelled"]]);
    assert.deepEqual(work.reports.map(report => [report.programId, report.ended.error, report.authorInstanceId]),
      [["norn-ask:question", "Called off by the Agent that asked", "channel:4"]],
      "Agent-authored end reports expose authorInstanceId so norn-end can wake without launch (XMATRIX-HUB-FJ)");
  }));

integration("of the Runs one delivery started, the one that took it is let go when the request ends", () =>
  conversation("norn_release_taker", async ({ sql, message, programs, scope, execution, instance }) => {
    await message("program", 1, "user", "owner");
    await programs.start({ ...scope(), authorKind: "user", authorId: "owner", authorityUserId: "owner", ledger: nornStartLedger,
      source: `run(@auto, "Check the sites")->wait` }, nornStep());
    const [delivery] = (await programs.channelWork(scope())).deliveries;
    // The delivery started two Runs: the one that took it, and a later one whose start failed and never took it.
    await sql("INSERT INTO data.agent_registrations VALUES ('owner','machine','codex',1,now(),now())");
    await sql("INSERT INTO data.space_agent_registrations VALUES ('space','owner','machine','codex','codex','{}',1,now(),now())");
    const launch = async (id, at) => {
      await instance(id);
      await sql(`INSERT INTO data.run_agent_registrations(run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,
          authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
        VALUES ($1,'space','owner','machine','codex','owner',$1,repeat('d',64),1,1,1,1,'{}')`, [`${id}#1`]);
      await sql(`INSERT INTO data.agent_launches (launch_id,space_id,channel_id,trigger_id,launch_kind,owner_user_id,
          run_id,instance_id,execution_key,control_id,machine_id,hostname,state,spawn_payload_json,next_attempt_at,created_at,updated_at)
        VALUES ($2,'space','channel',$1,$2,'owner',$3,$4,$2,$2,'machine-1','host-1','admitted','{}',now(),$5,$5)`,
      [delivery.deliveryMessageId, `launch-${id}`, `${id}#1`, id, at]);
    };
    await launch("channel:3", "2026-11-18T01:05:00Z");
    await launch("channel:2", "2026-11-18T01:00:00Z");
    await sql("UPDATE data.runs SET status='failed' WHERE run_id='channel:3#1'");
    await execution("took", "channel:2", delivery.deliveryMessageId, "running");
    await programs.delivered({ ...scope(), ledgerRequestId: delivery.requestId, epoch: delivery.epoch });
    assert.equal((await programs.advance(scope(), nornStep({ requestId: delivery.requestId, epoch: delivery.epoch,
      reply: { typed: "all up" } }))).status, "completed");
    await programs.reported(scope());
    // The Run that did the work is the one stopped, not the one that never started.
    assert.deepEqual((await programs.channelWork(scope())).releases.map(release => [release.requestId, release.runId, release.mention]),
      [[delivery.requestId, "channel:2#1", "codex:2"]]);
  }));

integration("a request handed on because its work broke off lets go of the Run its first delivery started", () =>
  conversation("norn_handed_on_release", async ({ sql, message, programs, scope, execution, instance }) => {
    await message("program", 1, "user", "owner");
    await programs.start({ ...scope(), authorKind: "user", authorId: "owner", authorityUserId: "owner", ledger: nornStartLedger,
      source: `run(@auto, "Check the sites")->wait` }, nornStep());
    const [first] = (await programs.channelWork(scope())).deliveries;
    await sql("INSERT INTO data.agent_registrations VALUES ('owner','machine','cursor',1,now(),now())");
    await sql("INSERT INTO data.space_agent_registrations VALUES ('space','owner','machine','cursor','cursor','{}',1,now(),now())");
    await instance("channel:2");
    await sql(`INSERT INTO data.run_agent_registrations(run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,
        authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
      VALUES ('channel:2#1','space','owner','machine','cursor','owner','allocation-2',repeat('d',64),1,1,1,1,'{}')`);
    await sql(`INSERT INTO data.agent_launches (launch_id,space_id,channel_id,trigger_id,launch_kind,owner_user_id,run_id,instance_id,
        execution_key,control_id,machine_id,hostname,state,spawn_payload_json,next_attempt_at,created_at,updated_at)
      VALUES ('launch-2','space','channel',$1,'mention','owner','channel:2#1','channel:2','execution-2','control-2','machine-1','host-1',
        'connected','{}',now(),now(),now())`, [first.deliveryMessageId]);
    await programs.delivered({ ...scope(), ledgerRequestId: first.requestId, epoch: first.epoch });
    // The provider refused the turn: it failed, though the Run lives on.
    await execution("refused", "channel:2", first.deliveryMessageId, "failed");
    assert.equal((await programs.advance(scope(), nornStep())).status, "running");
    const [again] = (await programs.channelWork(scope())).deliveries;
    assert.deepEqual([again.requestId, again.epoch], [first.requestId, first.epoch + 1]);
    // The Run the first delivery started has no part in the new holding: it is let go, once.
    assert.deepEqual((await programs.channelWork(scope())).delegatedAway.map(release => [release.requestId, release.runId, release.mention]),
      [[first.requestId, "channel:2#1", "cursor:2"]]);
    await programs.letGoDelegatedAway({ ...scope(), ledgerRequestId: first.requestId });
    assert.deepEqual((await programs.channelWork(scope())).delegatedAway, []);
  }));

integration("an Agent that delegates the request its Run was started for is let go, unless something else keeps it here", () =>
  conversation("norn_delegated_away", async ({ sql, message, programs, scope, instance }) => {
    await message("program", 1, "user", "owner");
    await programs.start({ ...scope(), authorKind: "user", authorId: "owner", authorityUserId: "owner", ledger: nornStartLedger,
      source: `let review = run(@codex, "Review the migration")\nlet rollback = run(@codex, "Review the rollback")\n(review->wait, rollback->wait)` },
    nornStep());
    const [first, second] = (await programs.channelWork(scope())).deliveries;
    // The delivery started this Run for the request.
    await instance("channel:3");
    await sql(`INSERT INTO data.agent_launches (launch_id,space_id,channel_id,trigger_id,launch_kind,owner_user_id,run_id,instance_id,
        execution_key,control_id,machine_id,hostname,state,spawn_payload_json,next_attempt_at,created_at,updated_at)
      VALUES ('launch-3','space','channel',$1,'mention','owner','channel:3#1','channel:3','execution-3','control-3','machine-1','host-1',
        'admitted','{}',now(),now(),now())`, [first.deliveryMessageId]);
    await programs.delivered({ ...scope(), ledgerRequestId: first.requestId, epoch: first.epoch });
    const held = await programs.heldRequest({ requestId: randomUUID(), channelId: "channel", requestRef: first.requestRef,
      runId: "channel:3#1", instanceId: "channel:3" });
    assert.equal(held.startedFor, true);
    const delegated = await programs.delegate({ ...scope(), ledgerRequestId: first.requestId, delegatorUserId: "owner",
      delegatedAwayInstanceId: "channel:3" }, nornStep({ requestId: first.requestId, epoch: first.epoch, delegateTo: "@claude" }));
    assert.equal(delegated.refusal, undefined);
    // Nothing else keeps it here: it is let go, once.
    assert.deepEqual((await programs.channelWork(scope())).delegatedAway.map(release => [release.requestId, release.authorityUserId]),
      [[first.requestId, "owner"]]);
    await programs.letGoDelegatedAway({ ...scope(), ledgerRequestId: first.requestId });
    assert.deepEqual((await programs.channelWork(scope())).delegatedAway, []);
    // An Instance that still holds an open request of its own stays until that one has ended.
    await sql("UPDATE data.norn_requests SET delegated_away_instance_id='channel:3' WHERE request_id=$1", [first.requestId]);
    await sql("UPDATE data.norn_requests SET instance_id='channel:3',delivered_at=now() WHERE request_id=$1", [second.requestId]);
    assert.deepEqual((await programs.channelWork(scope())).delegatedAway, []);
  }));

integration("outside-event obligations persist, page boundedly, recover through coordinator work, and respect revoked access (#1642)", () =>
  conversation("norn_event_deliveries", async ({ sql, message, programs, scope, due, database }) => {
    const eventSource = `ciFailed("acme/app")->forEach(what => ask(@codex, what)->wait)`;
    for (const [idx, id] of [[1, "prog-a"], [2, "prog-b"], [3, "prog-c"]]) {
      await message(id, idx, "user", "owner");
      await programs.start({ ...scope(id), authorKind: "user", authorId: "owner", authorityUserId: "owner",
        source: eventSource, ledger: nornStartLedger }, nornStep());
    }

    // Keyset paging reads waiting programs cleanly in bounded pages without losing later programs.
    const page1 = await readWaitingNornPrograms(database, { requestId: randomUUID(), spaceId: "space", limit: 2 });
    assert.deepEqual(page1.map(p => p.programId), ["prog-a", "prog-b"]);
    const page2 = await readWaitingNornPrograms(database, {
      requestId: randomUUID(), spaceId: "space", afterProgramId: page1.at(-1).programId, limit: 2,
    });
    assert.deepEqual(page2.map(p => p.programId), ["prog-c"]);

    // Enqueue durable obligations at ingress (idempotent on duplicate event_id).
    const payload = { what: "Workflow CI failed on main", streams: page1[0].waits };
    const batch = ["prog-a", "prog-b", "prog-c"].map(programId => ({
      spaceId: "space", channelId: "channel", programId, eventId: "evt-1", payload,
    }));
    assert.equal(await enqueueNornEventDeliveries(database, { requestId: randomUUID(), deliveries: batch }), 3);
    assert.equal(await enqueueNornEventDeliveries(database, { requestId: randomUUID(), deliveries: batch }), 0,
      "duplicate ingress delivery enqueues nothing new");
    assert.equal(await due(), true, "undelivered outside-event obligations make the Channel due");

    // Simulate interruption before commit on prog-a (rescheduled with backoff) while prog-b succeeds independently.
    await programs.rescheduleEventDelivery({ ...scope("prog-a"), eventId: "evt-1", delayMs: 60_000 });
    const afterBackoff = await programs.channelWork(scope());
    assert.deepEqual(afterBackoff.eventDeliveries.map(row => row.programId), ["prog-b", "prog-c"],
      "a deferred failing program does not starve later programs");

    // Deliver prog-b atomically; replaying deliverEvent after a lost response is an idempotent no-op,
    // even if ledger.seenEvents was compacted away, because data.norn_event_deliveries holds the permanent key.
    const step = nornStep(undefined, { id: "evt-1", streams: payload.streams, what: payload.what });
    await programs.deliverEvent({ ...scope("prog-b"), eventId: "evt-1" }, step);
    await sql("UPDATE data.norn_programs SET ledger_json = ledger_json - 'seenEvents' WHERE program_id='prog-b'");
    assert.equal(await programs.deliverEvent({ ...scope("prog-b"), eventId: "evt-1" }, step), undefined);
    const deliveriesForB = (await programs.channelWork(scope())).deliveries.filter(d => d.programId === "prog-b");
    assert.equal(deliveriesForB.length, 1, "replayed commit records the event once");

    // Coordinator recovery picks up prog-a once its retry window arrives.
    await sql("UPDATE data.norn_event_deliveries SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE program_id='prog-a'");
    const recoveredWork = await programs.channelWork(scope());
    assert.ok(recoveredWork.eventDeliveries.some(row => row.programId === "prog-a" && row.attempts === 1));
    await programs.deliverEvent({ ...scope("prog-a"), eventId: "evt-1" }, step);
    assert.equal((await programs.channelWork(scope())).deliveries.filter(d => d.programId === "prog-a").length, 1);

    // Revoked Space access marks authorityAllowed=false so the coordinator settles without advancing the ledger.
    await sql("UPDATE data.space_members SET role='viewer' WHERE space_id='space' AND user_id='owner'");
    const revokedWork = await programs.channelWork(scope());
    const forC = revokedWork.eventDeliveries.find(row => row.programId === "prog-c");
    assert.equal(forC?.authorityAllowed, false);
    await programs.settleEventDelivery({ ...scope("prog-c"), eventId: "evt-1" });
    assert.equal((await programs.channelWork(scope())).deliveries.filter(d => d.programId === "prog-c").length, 0);
    assert.equal((await programs.channelWork(scope())).eventDeliveries.length, 0);

    // Layer 2: when a program's author leaves the Space, the entire running program becomes due and stops, cancelling open requests.
    await sql("DELETE FROM data.space_members WHERE space_id='space' AND user_id='owner'");
    assert.equal(await due(), true, "a program whose author left the Space becomes due to stop");
    const afterLeave = await programs.channelWork(scope());
    assert.ok(afterLeave.passes.includes("prog-a"));
    await programs.advance(scope("prog-a"), nornStep());
    const stopped = await sql("SELECT state, ledger_json->'ended'->>'error' AS ended_error FROM data.norn_programs WHERE program_id='prog-a'");
    assert.deepEqual([stopped[0].state, stopped[0].ended_error], ["failed", "The program's author left the Space"]);
    const openReqs = await sql("SELECT request_id FROM data.norn_requests WHERE program_id='prog-a' AND settled_at IS NULL");
    assert.deepEqual(openReqs, [], "open requests are cancelled when the program stops");
  }));

integration("a Run killed mid-turn settles its Norn request Broke without respawning; an unexpected crash mid-turn hands on once", () =>
  conversation("norn_killed_vs_crashed_run", async ({ sql, message, programs, scope, execution, instance, due, inTransaction }) => {
    // 1. Intentional stop (/kill) while execution is still 'running': must become abandoned immediately
    // and settle Broke WITHOUT respawning a replacement Agent.
    await message("killed-prog", 1, "user", "owner");
    await programs.start({ ...scope("killed-prog"), authorKind: "user", authorId: "owner", authorityUserId: "owner",
      source, ledger: nornStartLedger }, nornStep());
    const [killedDelivery] = (await programs.channelWork(scope())).deliveries;
    await instance("channel:10");
    await execution("exec-killed", "channel:10", killedDelivery.deliveryMessageId, "running");
    await programs.delivered({ ...scope("killed-prog"), ledgerRequestId: killedDelivery.requestId, epoch: 0 });
    assert.equal(await due(), null, "live running execution holds the request");

    // Fence/stop that Run (simulating /kill @agent): execution row remains 'running', Run moves to 'stopping' + stopRequest.
    await inTransaction(tx => fenceChannelRunsForStop(tx, {
      spaceId: "space", channelId: "channel", actorUserId: "owner", sourceMessageId: "kill-msg",
      at: new Date().toISOString(), scope: { kind: "run", runId: "channel:10#1" },
    }));
    assert.equal(await due(), true, "stopping a Run with a still-running execution immediately marks its request abandoned");
    assert.deepEqual((await programs.channelWork(scope())).passes, ["killed-prog"]);
    const afterKill = await programs.advance(scope("killed-prog"), nornStep());
    assert.equal(afterKill.status, "completed", "intentionally killed Run settles Broke immediately instead of handing on");
    const [killedReport] = (await programs.channelWork(scope())).reports;
    assert.equal(killedReport.ended.result.value, "The Agent's work on this request ended without an answer");
    await programs.reported(scope("killed-prog"));
    await programs.released({ ...scope("killed-prog"), ledgerRequestId: killedDelivery.requestId });

    // 2. Unexpected Run crash (status='exited', NO stopRequest) while execution is still 'running':
    // must become abandoned immediately AND hand on once (brokeOff=true -> epoch 1).
    await message("crashed-prog", 2, "user", "owner");
    await programs.start({ ...scope("crashed-prog"), authorKind: "user", authorId: "owner", authorityUserId: "owner",
      source, ledger: nornStartLedger }, nornStep());
    const [crashedDelivery] = (await programs.channelWork(scope())).deliveries;
    await instance("channel:11");
    await execution("exec-crashed", "channel:11", crashedDelivery.deliveryMessageId, "running");
    await programs.delivered({ ...scope("crashed-prog"), ledgerRequestId: crashedDelivery.requestId, epoch: 0 });
    assert.equal(await due(), null);

    await sql("UPDATE data.runs SET status='exited' WHERE run_id='channel:11#1'");
    assert.equal(await due(), true, "unexpectedly exited Run with a still-running execution marks its request abandoned");
    assert.deepEqual((await programs.channelWork(scope())).passes, ["crashed-prog"]);
    const afterCrash = await programs.advance(scope("crashed-prog"), nornStep());
    assert.equal(afterCrash.status, "running", "unexpected crash hands the request on once to a new Instance");
    const [handedOn] = (await programs.channelWork(scope())).deliveries;
    assert.deepEqual([handedOn.requestId, handedOn.epoch, handedOn.handedOn], [crashedDelivery.requestId, 1, true]);
  }));

integration("starting a new Page program Run or removing a stopped block clears stale norn-end Needs you waits", () =>
  conversation("norn_page_end_wait_clear", async ({ sql, message, programs, scope }) => {
    await message("norn-page:run-1", 1, "system", "xmatrix");
    await message("norn-end:norn-page:run-1", 2, "system", "xmatrix");
    await message("human-wait-msg", 3, "agent", "channel:1");
    await sql(`INSERT INTO data.message_attention
        (space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at,awaiting_response)
      VALUES
        ('space','user:owner','channel','norn-end:norn-page:run-1','mention',2,now(),TRUE),
        ('space','user:owner','channel','human-wait-msg','mention',3,now(),TRUE)`);

    // Starting Run 2 of the Page program clears norn-end:norn-page:run-1 without touching unrelated waits.
    await message("norn-page:run-2", 4, "system", "xmatrix");
    const started = await programs.start({
      ...scope("norn-page:run-2"),
      authorKind: "user",
      authorId: "owner",
      authorityUserId: "owner",
      source,
      page: { pageId: "page-1", name: "stability" },
      ledger: nornStartLedger,
    }, nornStep());
    assert.equal(started.status, "running");

    const afterStart = await sql(`SELECT message_id, awaiting_response FROM data.message_attention
      WHERE space_id='space' AND channel_id='channel' ORDER BY timeline_sequence`);
    assert.deepEqual(afterStart, [
      { message_id: "norn-end:norn-page:run-1", awaiting_response: false },
      { message_id: "human-wait-msg", awaiting_response: true },
    ]);
    const revAfterStart = await sql(`SELECT revision FROM data.message_attention_revisions
      WHERE space_id='space' AND subject_id='user:owner' AND channel_id='channel'`);
    assert.equal(Number(revAfterStart[0].revision), 1);

    // Removing a stopped block via clearPageEndWaits clears a subsequent norn-end wait and bumps revision again.
    await message("norn-end:norn-page:run-2", 5, "system", "xmatrix");
    await sql(`INSERT INTO data.message_attention
        (space_id,subject_id,channel_id,message_id,kind,timeline_sequence,created_at,awaiting_response)
      VALUES ('space','user:owner','channel','norn-end:norn-page:run-2','mention',5,now(),TRUE)`);
    await programs.clearPageEndWaits({ requestId: randomUUID(), channelId: "channel" });

    const afterClear = await sql(`SELECT message_id, awaiting_response FROM data.message_attention
      WHERE space_id='space' AND channel_id='channel' ORDER BY timeline_sequence`);
    assert.deepEqual(afterClear, [
      { message_id: "norn-end:norn-page:run-1", awaiting_response: false },
      { message_id: "human-wait-msg", awaiting_response: true },
      { message_id: "norn-end:norn-page:run-2", awaiting_response: false },
    ]);
    const revAfterClear = await sql(`SELECT revision FROM data.message_attention_revisions
      WHERE space_id='space' AND subject_id='user:owner' AND channel_id='channel'`);
    assert.equal(Number(revAfterClear[0].revision), 2);
  }));

integration("advancePersonRequest verifies person ownership, locks, advances, and settles in a single transaction", () =>
  conversation("norn_person_fast", async ({ sql, message, programs, scope }) => {
    await message("person-fast", 1, "user", "owner");
    await sql(`INSERT INTO control.auth_users (id,name,email,handle,profile_version,created_at,updated_at)
      VALUES ('owner','Owner','owner@example.com','owner',1,now(),now()) ON CONFLICT (id) DO NOTHING`);
    const built = nornQuestionSource({ verb: "choose", who: "@Owner", question: "Pick one", options: ["A", "B"] });
    assert.ok(!("refusal" in built), "choice question compiles cleanly");
    const started = await programs.start({
      ...scope("person-fast"),
      authorKind: "user",
      authorId: "owner",
      authorityUserId: "owner",
      source: built.source,
      ledger: nornStartLedger,
    }, nornStep());
    assert.equal(started.status, "running");
    const [delivery] = (await programs.channelWork(scope())).deliveries;
    await programs.delivered({
      ...scope("person-fast"),
      ledgerRequestId: delivery.requestId,
      epoch: 0,
      holderUserId: "owner",
    });

    // Someone else cannot answer the person's card.
    const wrongUser = await programs.advancePersonRequest(
      { requestId: randomUUID(), channelId: "channel", requestRef: delivery.requestRef, userId: "someone-else" },
      (held) => nornStep({ requestId: held.ledgerRequestId, epoch: held.epoch, reply: { typed: "A" } }),
    );
    assert.equal(wrongUser, undefined);

    // The holder answers in a single transaction; settledReply + settled_at commit together.
    const answered = await programs.advancePersonRequest(
      { requestId: randomUUID(), channelId: "channel", requestRef: delivery.requestRef, userId: "owner" },
      (held) => nornStep({ requestId: held.ledgerRequestId, epoch: held.epoch, reply: { typed: "A" } }),
    );
    assert.ok(answered);
    assert.equal(answered.held.programId, "person-fast");
    assert.equal(answered.held.deliveryMessageId, delivery.deliveryMessageId);
    assert.equal(answered.result.status, "completed");
    assert.equal(answered.result.refusal, undefined);
    assert.equal(answered.result.settledReply?.tag, "Answered");

    // A second call after settlement returns undefined because settled_at IS NOT NULL.
    const repeat = await programs.advancePersonRequest(
      { requestId: randomUUID(), channelId: "channel", requestRef: delivery.requestRef, userId: "owner" },
      (held) => nornStep({ requestId: held.ledgerRequestId, epoch: held.epoch, reply: { typed: "B" } }),
    );
    assert.equal(repeat, undefined);
  }));

integration("removing a page norn run block drains in-flight work without busy-looping, supports restore, releases instances on finish, and yields to force-stops", () =>
  conversation("norn_page_drain", async ({ sql, message, programs, scope, instance, due, database, inTransaction }) => {
    await message("drain-page", 1, "system", "xmatrix");
    await programs.start({
      ...scope("drain-page"),
      authorKind: "user",
      authorId: "owner",
      authorityUserId: "owner",
      page: { pageId: "page", name: "cleanup" },
      ledger: nornStartLedger,
      source: `let first = run(@codex, "Update page and remove block")->wait?\nrun(@claude, "Never start", ~about=first)->wait`,
    }, nornStep());
    const work = () => programs.channelWork(scope());
    const [delivery] = (await work()).deliveries;
    await instance("channel:10");
    await programs.delivered({ ...scope("drain-page"), ledgerRequestId: delivery.requestId, epoch: delivery.epoch, instanceId: "channel:10" });
    assert.equal(await due(), null);

    // Block removed while @codex is mid-flight: remove() makes the drain-entry pass immediately due.
    await programs.remove(scope("drain-page"));
    assert.equal(await due(), true);
    assert.deepEqual((await work()).passes, ["drain-page"]);
    const enterDrain = await programs.advance(scope("drain-page"), nornStep());
    assert.equal(enterDrain.status, "running");

    // While draining: stop_reason stays set, NO busy-loop (due() is null, passes is []), Agent is NOT released,
    // and message view exposes stopReason so UI shows "draining".
    assert.equal(await due(), null, "draining with no deadline must not busy-loop the coordinator");
    assert.deepEqual((await work()).passes, []);
    assert.deepEqual((await work()).releases, [], "in-flight Agent must not be released during drain");
    const [msgView] = await readMessageNornPrograms(database, { requestId: randomUUID(), spaceId: "space", programId: "drain-page", userId: "owner" });
    assert.equal(msgView.stopReason, NORN_REMOVED_FROM_PAGE);

    // Restoring the block during drain clears stop_reason and makes a resume pass immediately due.
    assert.equal(await programs.restore(scope("drain-page")), true);
    assert.equal(await due(), true);
    assert.deepEqual((await work()).passes, ["drain-page"]);
    assert.equal((await programs.advance(scope("drain-page"), nornStep())).status, "running");
    assert.equal(await due(), null);

    // Remove again and let the in-flight Agent answer via xmatrix reply: answer is recorded, step 2 is NOT dispatched,
    // program ends with NORN_REMOVED_FROM_PAGE, and the Agent instance IS released once draining finishes.
    await programs.remove(scope("drain-page"));
    assert.equal((await programs.advance(scope("drain-page"), nornStep())).status, "running");
    const answered = await programs.advance(scope("drain-page"),
      nornStep({ requestId: delivery.requestId, epoch: delivery.epoch, reply: { typed: "notified Daniel and updated page" } }));
    assert.equal(answered.status, "failed");
    assert.equal(answered.refusal, undefined);
    assert.deepEqual((await work()).deliveries, [], "subsequent step must not be dispatched");
    const [report] = (await work()).reports;
    assert.deepEqual([report.programId, report.ended.error], ["drain-page", NORN_REMOVED_FROM_PAGE]);
    await programs.reported(scope("drain-page"));
    assert.deepEqual((await work()).releases.map(r => r.requestId), [delivery.requestId], "Agent instance is released once draining finishes");
    await programs.released({ ...scope("drain-page"), ledgerRequestId: delivery.requestId });
    assert.equal(await due(), null);

    // Force-stop (/kill) overrides an active drain immediately and cancels open requests.
    await message("drain-kill", 2, "system", "xmatrix");
    await programs.start({
      ...scope("drain-kill"), authorKind: "user", authorId: "owner", authorityUserId: "owner",
      page: { pageId: "page", name: "killable" }, ledger: nornStartLedger,
      source: `run(@codex, "Long task")->wait`,
    }, nornStep());
    const [killDeliv] = (await work()).deliveries;
    await instance("channel:11");
    await programs.delivered({ ...scope("drain-kill"), ledgerRequestId: killDeliv.requestId, epoch: killDeliv.epoch, instanceId: "channel:11" });
    await programs.remove(scope("drain-kill"));
    assert.equal((await programs.advance(scope("drain-kill"), nornStep())).status, "running");
    assert.equal(await due(), null);
    await inTransaction(tx => fenceChannelRunsForStop(tx, { spaceId: "space", channelId: "channel",
      actorUserId: "owner", sourceMessageId: "kill-msg", at: new Date().toISOString(), scope: { kind: "channel" } }));
    assert.equal(await due(), true, "channel stop must override active drain immediately");
    assert.deepEqual((await work()).passes, ["drain-kill"]);
    assert.equal((await programs.advance(scope("drain-kill"), nornStep())).status, "failed");
    const [killReport] = (await work()).reports;
    assert.deepEqual([killReport.programId, killReport.ended.error], ["drain-kill", "Stopped in the conversation"]);
    await programs.reported(scope("drain-kill"));
    await programs.released({ ...scope("drain-kill"), ledgerRequestId: killDeliv.requestId });

    // Author leaving the Space also overrides an active drain immediately.
    await message("drain-left", 3, "system", "xmatrix");
    await programs.start({
      ...scope("drain-left"), authorKind: "user", authorId: "owner", authorityUserId: "owner",
      page: { pageId: "page", name: "auth-left" }, ledger: nornStartLedger,
      source: `run(@codex, "Another task")->wait`,
    }, nornStep());
    const [leftDeliv] = (await work()).deliveries;
    await instance("channel:12");
    await programs.delivered({ ...scope("drain-left"), ledgerRequestId: leftDeliv.requestId, epoch: leftDeliv.epoch, instanceId: "channel:12" });
    await programs.remove(scope("drain-left"));
    assert.equal((await programs.advance(scope("drain-left"), nornStep())).status, "running");
    assert.equal(await due(), null);
    await sql("DELETE FROM data.space_members WHERE space_id='space' AND user_id='owner'");
    assert.equal(await due(), true, "authority leaving Space must override active drain immediately");
    assert.deepEqual((await work()).passes, ["drain-left"]);
    assert.equal((await programs.advance(scope("drain-left"), nornStep())).status, "failed");
    const [leftReport] = (await work()).reports;
    assert.deepEqual([leftReport.programId, leftReport.ended.error], ["drain-left", NORN_AUTHORITY_LEFT_SPACE]);
  }));
});

