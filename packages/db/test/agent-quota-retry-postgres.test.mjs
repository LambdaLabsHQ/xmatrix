import assert from "node:assert/strict";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import { createAuthorityDatabase, PostgresQuotaRetryRepository, assertQuotaRetryAdmission } from "../dist/index.js";
import { fenceChannelRunsForStop } from "../dist/channel-stop-fence.js";
import { lockChannelLifecycle } from "../dist/channel-capability-policy.js";
import { integration, isolatedPostgres, seedMessageSpace } from "./postgres-database.fixture.mjs";

// This owns the durable explicit-choice/admission boundary. Existing capacity
// retries concern running Codex turns and cannot catch a pre-launch stop race.
integration("quota recovery is explicit, source-bound, replayable and fenced with final admission", async t => {
  const f = await isolatedPostgres("quota_retry", { shard: true });
  const database = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });
  const placement = { spaceId: "space", shardId: "shard-0", placementEpoch: 1 };
  const repository = new PostgresQuotaRetryRepository(database, placement);
  const key = { spaceId: "space", ownerUserId: "owner", machineId: "machine", harness: "claude" };
  const tx = callback => database.transaction({ requestId: crypto.randomUUID(), operation: "quota.test", placement }, callback);
  const source = async (channelId, extra = {}) => {
    await f.run(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at)
      VALUES($1,'space',$1,$1,'open',$1,1,now(),now())`, [channelId]);
    await f.run(`INSERT INTO data.messages(space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
      message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,body_hash)
      VALUES('space',$1,$1,1,1,'user','owner','xmatrix.message.text','hash','inline','ref',now(),now(),now(),$1,$2)`,
    [channelId, await digestCanonicalCloneCborV1("@claude Finish the pending task")]);
    return repository.offer({ channelId, actorUserId: "owner", sourceMessageId: channelId,
      sourceMention: "@claude", selectionIndex: 0, registrations: [key], ...extra });
  };
  const read = (channelId, id, actorUserId = "owner") => repository.read({ channelId, id, actorUserId });
  const choose = (channelId, id, action = "wait", actorUserId = "owner") => repository.choose({ channelId, id, action, actorUserId });
  const admission = (channelId, permit) => tx(async transaction => {
    await lockChannelLifecycle(transaction, { channelId, capability: "runtime_new_work" });
    await assertQuotaRetryAdmission(transaction, { channelId, actorUserId: "owner", admission: permit });
  });
  try {
    await seedMessageSpace(f.client, { space: "space", channel: "seed", at: new Date().toISOString(), tables: [],
      members: [{ id: "owner", role: "owner" }, { id: "other", role: "member" }] });
    await t.test("offers and reloads schedule nothing; the author explicitly chooses on either device", async () => {
      const id = await source("explicit");
      assert.equal((await read("explicit", id)).state, "offered");
      assert.deepEqual(await repository.due("explicit"), []);
      assert.equal((await read("explicit", id, "other")).canChoose, false);
      await assert.rejects(choose("explicit", id, "wait", "other"), error => error.code === "quota_retry_not_found");
      await Promise.all([choose("explicit", id), choose("explicit", id)]);
      const rows = await repository.due("explicit");
      assert.equal(rows.length, 1);
      const [{ admission: a }, { admission: b }] = await Promise.all([repository.dispatch({ channelId: "explicit", row: rows[0] }),
        repository.dispatch({ channelId: "explicit", row: rows[0] })]);
      assert.deepEqual(a, b, "transport and two-device replay retain the attempt generation");
      await admission("explicit", a);
      await choose("explicit", id, "cancel");
      await assert.rejects(admission("explicit", a), error => error.code === "quota_retry_cancelled");
      await assert.rejects(choose("explicit", id), error => error.code === "quota_retry_cancelled");
    });
    await t.test("a summon still verifying starts on a wake without a choice, and returns to its offer when not cleared", async () => {
      const refusedThrough = new Date(Date.now() - 60_000).toISOString();
      const id = await source("verifying", { refusedThrough, verifyForMs: 60_000 });
      assert.deepEqual(await repository.due("verifying"), [], "an offer alone schedules nothing");
      assert.equal(await repository.wake("verifying"), 1);
      const [row] = await repository.due("verifying");
      assert.equal(row.retry_id, id);
      assert.equal(new Date(row.refused_through).toISOString(), refusedThrough, "the retry keeps the reading that refused");
      assert.equal((await read("verifying", id)).state, "offered", "the card does not claim a wait nobody chose");
      // Not cleared after all (a model's own pool): back to its offer, fenced by the newer refusal.
      const { admission: permit } = await repository.dispatch({ channelId: "verifying", row });
      const newer = new Date().toISOString();
      await repository.settle("verifying", row, "waiting", null, "registration_quota_exhausted", newer);
      const after = (await f.client.query(`SELECT state,next_check_at,refused_through,generation FROM data.agent_quota_retries
        WHERE retry_id=$1`, [id])).rows[0];
      assert.equal(after.state, "offered");
      assert.equal(after.next_check_at, null, "it waits for news, not a time");
      assert.equal(new Date(after.refused_through).toISOString(), newer);
      assert.equal(Number(after.generation), permit.generation + 1, "the refused attempt's permit is spent");
      // A wake still starts it while it is verifying; once its author chose, it waits as chosen.
      assert.equal(await repository.wake("verifying"), 1);
      await choose("verifying", id);
      assert.equal((await f.client.query("SELECT verify_until FROM data.agent_quota_retries WHERE retry_id=$1", [id])).rows[0]
        .verify_until, null, "choosing to wait ends verification");
      const lapsed = await source("verify-lapsed", { refusedThrough, verifyForMs: 60_000 });
      await f.run("UPDATE data.agent_quota_retries SET verify_until=now()-interval '1 second' WHERE retry_id=$1", [lapsed]);
      assert.equal(await repository.wake("verify-lapsed"), 0, "after the window an offer needs its author's choice");
      assert.equal((await read("verify-lapsed", lapsed)).state, "offered");
    });
    await t.test("check now wakes a far-future wait once and makes stale dispatch and settlement harmless", async () => {
      const channelId = "check-now";
      const id = await source(channelId, { verifyForMs: 300_000, refusedThrough: new Date(Date.now() - 60_000).toISOString() });
      const offer = await read(channelId, id);
      assert.ok(Date.parse(offer.nextCheckAt) - Date.now() > 20_000, "an original refusal arranges a follow-up");
      await assert.rejects(choose(channelId, id, "check", "other"), error => error.code === "quota_retry_not_found");
      await choose(channelId, id);
      const [old] = await repository.due(channelId);
      await repository.settle(channelId, old, "waiting", Date.now() + 4 * 86_400_000);
      const before = Date.now();
      await Promise.all([choose(channelId, id, "check"), choose(channelId, id, "check")]);
      await repository.settle(channelId, old, "waiting", Date.now() + 86_400_000);
      await assert.rejects(repository.dispatch({ channelId, row: old }), error => error.code === "quota_retry_cancelled");
      const rows = await repository.due(channelId);
      assert.equal(rows.length, 1);
      assert.ok(new Date(rows[0].refused_through).getTime() >= before, "old cached headroom cannot satisfy a new check");
      assert.equal(Number(rows[0].wake_revision), Number(old.wake_revision) + 1);
      assert.equal((await read(channelId, id)).expiresAt, offer.expiresAt);
      await repository.dispatch({ channelId, row: rows[0] });
      await repository.settle(channelId, old, "cancelled");
      assert.equal((await read(channelId, id)).state, "dispatching");
      await assert.rejects(choose(channelId, id, "check"), error => error.code === "quota_retry_already_started");
      await choose(channelId, id, "cancel");
      await assert.rejects(choose(channelId, id, "check"), error => error.code === "quota_retry_cancelled");
    });
    await t.test("a stopped Instance's recovery never starts without its author's choice", async () => {
      await source("continuation");
      const id = await repository.offer({ channelId: "continuation", actorUserId: "owner", sourceMessageId: "continuation",
        sourceMention: "@claude", selectionIndex: 1, registrations: [key], continuation: { instanceId: "i", runId: "r" },
        refusedThrough: new Date().toISOString(), verifyForMs: 60_000 });
      assert.equal((await f.client.query("SELECT verify_until FROM data.agent_quota_retries WHERE retry_id=$1", [id])).rows[0]
        .verify_until, null, "a continuation is never verified on its own");
      assert.equal(await repository.wake("continuation"), 0);
    });
    await t.test("a handoff refused on stale quota verifies within 60s and auto-cancels if a successor already launched", async () => {
      await f.run(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at)
        VALUES('handoff-verify','space','handoff-verify','handoff-verify','open','handoff-verify',1,now(),now())`);
      await f.run(`INSERT INTO data.messages(space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
        message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,body_hash)
        VALUES('space','handoff-verify','handoff-verify',1,1,'user','owner','xmatrix.message.text','hash','inline','ref',now(),now(),now(),'handoff-verify',$1)`,
      [await digestCanonicalCloneCborV1("@antigravity:1:handoff:@antigravity machine:worker-box")]);
      await f.run(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,created_at,updated_at)
        VALUES('handoff-verify:1#1','owner','handoff-verify','running',1,now(),now())`);
      await f.run(`INSERT INTO data.instances(instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
        VALUES('handoff-verify:1','handoff-verify:1#1','handoff-verify',1,'busy',1,now(),now())`);
      const refusedThrough = new Date(Date.now() - 30_000).toISOString();
      const id = await repository.offer({
        channelId: "handoff-verify",
        actorUserId: "owner",
        sourceMessageId: "handoff-verify",
        sourceMention: "@antigravity:1:handoff:@antigravity machine:worker-box",
        selectionIndex: 0,
        registrations: [{ ...key, harness: "antigravity" }],
        handoff: { instanceId: "handoff-verify:1", runId: "handoff-verify:1#1" },
        refusedThrough,
        verifyForMs: 60_000,
      });
      assert.deepEqual(await repository.due("handoff-verify"), [], "verifying handoff waits for fresh reading wake");
      assert.equal(await repository.wake("handoff-verify"), 1, "fresh reading wakes verifying handoff");
      const [row] = await repository.due("handoff-verify");
      assert.equal(row.retry_id, id);
      assert.equal(row.kind, "handoff");
      assert.equal(row.source_instance_id, "handoff-verify:1");
      assert.equal(row.source_run_id, "handoff-verify:1#1");
      const { admission: permit } = await repository.dispatch({ channelId: "handoff-verify", row });
      const newer = new Date().toISOString();
      await repository.settle("handoff-verify", row, "waiting", null, "handoff_kept_placement_quota_exhausted", newer);
      const after = (await f.client.query("SELECT state,generation FROM data.agent_quota_retries WHERE retry_id=$1", [id])).rows[0];
      assert.equal(after.state, "offered", "unready verifying handoff returns to offered without starting a permanent wait");
      assert.equal(Number(after.generation), permit.generation + 1);
      // If a successor Run already started for the source instance, the pending handoff retry cancels instead of double-handing-off.
      await f.run(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
        VALUES('handoff-verify:2#1','owner','handoff-verify','running',1,'{"handoffSourceInstanceId":"handoff-verify:1"}'::jsonb,now()+interval '1 second',now()+interval '1 second')`);
      assert.equal(await repository.wake("handoff-verify"), 1);
      assert.deepEqual(await repository.due("handoff-verify"), [], "existing successor fences late handoff replay");
      assert.equal((await read("handoff-verify", id)).state, "cancelled");
    });
    await t.test("a continuation keeps the model it first dispatched on through a redelivery", async () => {
      const id = await source("resume-model"); await choose("resume-model", id);
      const [row] = await repository.due("resume-model");
      assert.equal((await repository.dispatch({ channelId: "resume-model", row, resumeModel: "claude-sonnet-5-5" })).resumeModel,
        "claude-sonnet-5-5");
      const [redelivered] = (await f.client.query("SELECT * FROM data.agent_quota_retries WHERE retry_id=$1", [id])).rows;
      assert.equal(redelivered.resume_model, "claude-sonnet-5-5");
      assert.equal((await repository.dispatch({ channelId: "resume-model", row: redelivered, resumeModel: "other" })).resumeModel,
        "claude-sonnet-5-5", "a redelivery resumes on the model already chosen");
      // The runtime's default is a model too; none is no switch.
      const plain = await source("resume-default"); await choose("resume-default", plain);
      const [first] = await repository.due("resume-default");
      assert.equal((await repository.dispatch({ channelId: "resume-default", row: first, resumeModel: "" })).resumeModel, "");
    });
    await t.test("a wake that lands while a check is under way is not put back to sleep", async () => {
      const id = await source("racing"); await choose("racing", id);
      const [row] = await repository.due("racing");
      // The check reads its row, then a reading wakes the retry before the check settles it.
      assert.equal(await repository.wake("racing"), 1);
      await repository.settle("racing", row, "waiting", Date.now() + 86_400_000);
      const [due] = await repository.due("racing");
      assert.equal(due?.retry_id, id, "the wake the check never saw keeps it due");
      await repository.settle("racing", due, "waiting", Date.now() + 86_400_000);
      assert.deepEqual(await repository.due("racing"), [], "with no new wake it sleeps until its time");
    });
    await t.test("a Channel stop cancels waiting even before any Run exists", async () => {
      const id = await source("stopped");
      await choose("stopped", id);
      const [row] = await repository.due("stopped");
      const { admission: permit } = await repository.dispatch({ channelId: "stopped", row });
      await tx(async transaction => {
        await lockChannelLifecycle(transaction, { channelId: "stopped", capability: "runtime_new_work" });
        await fenceChannelRunsForStop(transaction, { spaceId: "space", channelId: "stopped", actorUserId: "owner",
          sourceMessageId: "stop", at: new Date().toISOString(), scope: { kind: "channel" } });
      });
      assert.equal((await read("stopped", id)).state, "cancelled");
      await assert.rejects(admission("stopped", permit), error => error.code === "quota_retry_cancelled");
      assert.deepEqual(await repository.due("stopped"), []);
    });
    await t.test("source changes, withdrawal, deadlines and lost Channel authority fence recovery", async () => {
      for (const [name, mutation] of [
        ["edited", "UPDATE data.messages SET invocation_input_version=2,entity_version=2 WHERE channel_id=$1"],
        ["recalled", "UPDATE data.messages SET recalled_at=now() WHERE channel_id=$1"],
        ["deleted", "UPDATE data.messages SET deleted_at=now() WHERE channel_id=$1"],
        ["expired", "UPDATE data.agent_quota_retries SET expires_at=now()-interval '1 second' WHERE channel_id=$1"],
      ]) {
        const id = await source(name); await choose(name, id);
        await f.run(mutation, [name]);
        assert.deepEqual(await repository.due(name), [], name);
        assert.equal((await read(name, id)).canChoose, false);
      }
      const id = await source("revoked"); await choose("revoked", id);
      await f.run("UPDATE data.space_members SET role='viewer' WHERE user_id='owner'");
      assert.deepEqual(await repository.due("revoked"), []);
      assert.equal((await read("revoked", id)).canChoose, false);
      await f.run("UPDATE data.space_members SET role='owner' WHERE user_id='owner'");
    });
    await t.test("a definitively refused attempt advances once; old permits cannot dispatch its replacement", async () => {
      const id = await source("generation"); await choose("generation", id);
      const [row] = await repository.due("generation");
      const { admission: old } = await repository.dispatch({ channelId: "generation", row });
      await repository.settle("generation", row, "waiting", Date.now()-1);
      await repository.settle("generation", row, "waiting", Date.now()-1);
      const [next] = await repository.due("generation");
      assert.equal(next.generation, old.generation + 1);
      await assert.rejects(admission("generation", old), error => error.code === "quota_retry_cancelled");
      const { admission: current } = await repository.dispatch({ channelId: "generation", row: next });
      await admission("generation", current);
      await repository.settle("generation", next, "dispatched");
      assert.equal((await read("generation", id)).state, "dispatched");
      assert.deepEqual(await repository.due("generation"), []);
    });
  } finally { await f.close(); }
});
