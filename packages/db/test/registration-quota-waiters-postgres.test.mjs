import assert from "node:assert/strict";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import {
  connectionString as url,
  integration,
  isolatedPostgres,
  postgresConnections,
  seedMessageSpace,
} from "./postgres-database.fixture.mjs";
import { registrationQuotaSchema } from "./registration-quota.fixture.mjs";
import {
  assertQuotaRetryAdmission,
  createAuthorityDatabase,
  PostgresQuotaRetryRepository,
} from "../dist/index.js";
import {
  recordRegistrationQuotaProbeResult,
  registrationQuotaProbeTargets,
  registrationQuotaRetryProbes,
} from "../dist/agent-registration-quota-probe.js";
import { observeRegistrationQuota } from "../dist/registration-quota-state.js";
import {
  owedRegistrationQuotaWaitOwners,
  readyRegistrationQuotaWaits,
  reconcileOwedRegistrationQuotaPools,
  settleRegistrationQuotaWaits,
  waitedRegistrationsOnMachine,
  waitForRegistrationQuota,
} from "../dist/registration-quota-waiters.js";
import { fenceChannelRunsForStop } from "../dist/channel-stop-fence.js";
import { lockChannelLifecycle } from "../dist/channel-capability-policy.js";

const at = (offset) => new Date(Date.now() + offset).toISOString();
const quotaReading = (observedAt, percent, resetAt) => ({
  quotaSource: "provider_api",
  quotaObservedAt: observedAt,
  quotaUsages: [{ label: "5h", percent, resetAt }],
});

async function seedHarnesses(sql, harnesses, { withDaemon = false } = {}) {
  if (withDaemon) {
    await sql(`INSERT INTO data.machine_daemons VALUES ('d1','owner','m1','h1','online','["machine_quota_probe_v2"]',3)`);
  }
  await sql(`INSERT INTO control.machine_execution_capacity VALUES ('owner','m1',4,1,now()) ON CONFLICT DO NOTHING`);
  for (const harness of harnesses) {
    await sql(`INSERT INTO data.agent_registrations VALUES ('owner','m1',$1,1,now(),now())`, [harness]);
    await sql(`INSERT INTO control.agent_registration_environments VALUES ('owner','m1',$1,'{"enabled":true}',1,now())`, [harness]);
  }
}

function withQueryBarrier(database, matchName, onHit) {
  return {
    ...database,
    transaction(context, fn) {
      return database.transaction(context, (tx) => fn({
        ...tx,
        async query(query) {
          const rows = await tx.query(query);
          if (query.name === matchName) await onHit();
          return rows;
        },
      }));
    },
  };
}

async function registerWaitRange(db, prefix, start, end, registration, refusedThrough, expiresAt) {
  for (let i = start; i <= end; i++) {
    await waitForRegistrationQuota(db, {
      channelId: `${prefix}-${String(i).padStart(3, "0")}`,
      registrations: [registration],
      refusedThrough,
      expiresAt,
      requestId: `w-${prefix}-${i}`,
    });
  }
}

integration("a refused summon's quota wait is made ready by the reading that clears it, and only by a newer one", async () => {
  assert.ok(url);
  const { sql, rewrite, close } = await registrationQuotaSchema("registration_quota_waiters");
  try {
    await seedHarnesses(sql, ["codex", "grok"], { withDaemon: true });
    const database = postgresConnections(undefined, { rewrite });
    const codex = { ownerUserId: "owner", machineId: "m1", harness: "codex" };
    const resetAt = at(3_600_000), expiresAt = at(86_400_000);
    const wait = (channelId, refusedThrough) => waitForRegistrationQuota(database, {
      channelId, registrations: [codex], refusedThrough, expiresAt, requestId: `wait-${channelId}`,
    });
    const ready = () => readyRegistrationQuotaWaits(database, { ownerUserId: "owner", requestId: "ready" });

    const refusing = at(-60_000);
    assert.equal(await observeRegistrationQuota(database, codex, quotaReading(refusing, 100, resetAt), "refusing"), false);
    assert.equal(await wait("a", refusing), false);
    assert.equal(await observeRegistrationQuota(database, codex, quotaReading(at(-50_000), 100, resetAt), "still-used-up"), false);
    assert.deepEqual(await ready(), []);
    assert.equal(await observeRegistrationQuota(database, codex, quotaReading(at(-40_000), 1, resetAt), "upgrade"), true);
    const [first] = await ready();
    assert.equal(first.channelId, "a");
    assert.match(first.readyToken, /^[0-9a-f-]{36}$/u);

    // Re-arm between read and settlement: stale delivery settles nothing
    assert.equal(await observeRegistrationQuota(database, codex, quotaReading(at(-30_000), 100, at(3 * 3_600_000)), "used-up-again"), false);
    assert.equal(await wait("a", at(-30_000)), false);
    await settleRegistrationQuotaWaits(database, { waits: [first], requestId: "stale-settle" });
    assert.equal((await sql("SELECT count(*) FROM control.registration_quota_waiters WHERE channel_id='a'")).rows[0].count, "1");
    assert.deepEqual(await waitedRegistrationsOnMachine(database, { ownerUserId: "owner", machineId: "m1", requestId: "waited" }), [codex]);

    assert.equal(await observeRegistrationQuota(database, codex, quotaReading(at(-20_000), 30, at(4 * 3_600_000)), "cleared-again"), true);
    assert.equal(await wait("b", at(-25_000)), true);
    const both = await ready();
    assert.deepEqual(both.map((w) => w.channelId).sort(), ["a", "b"]);
    assert.notEqual(both.find((w) => w.channelId === "a").readyToken, first.readyToken);

    assert.deepEqual(await owedRegistrationQuotaWaitOwners(database, { olderThanMs: 30_000, limit: 10, requestId: "owed" }), []);
    await sql("UPDATE control.registration_quota_waiters SET ready_at=now()-interval '31 seconds'");
    assert.deepEqual(await owedRegistrationQuotaWaitOwners(database, { olderThanMs: 30_000, limit: 10, requestId: "owed" }), ["owner"]);
    await settleRegistrationQuotaWaits(database, { waits: both, requestId: "settle" });
    assert.deepEqual(await ready(), []);
    assert.equal((await sql("SELECT count(*) FROM control.registration_quota_waiters")).rows[0].count, "0");

    // Top-up gap: transient failures retry, grant refusals stop, explicit account verdict readies wait
    const fence = at(-10_000);
    await observeRegistrationQuota(database, codex, quotaReading(fence, 100, at(5 * 3_600_000)), "spent");
    assert.equal(await wait("topup", fence), false);
    const targets = await registrationQuotaProbeTargets(database, { requestId: "targets", registrations: [codex] });
    const { targetId, configurationDigest } = targets[0];
    const issued = {
      requestId: "fresh", connectionEpoch: 3, fresh: true,
      targets: [{ targetId, configurationDigest }], quotaAccount: true, accountVerdictOnly: true,
    };
    await sql(`ALTER TABLE data.machine_daemon_commands ADD COLUMN status text,
      ADD COLUMN payload_json jsonb, ADD COLUMN result_json jsonb`);
    const insertCmd = (epoch, reason, created) => sql(`INSERT INTO data.machine_daemon_commands VALUES
      ($1,'owner','m1','h1','quota_probe',$2,'completed',$3::jsonb,$4::jsonb)`,
    [crypto.randomUUID(), created, JSON.stringify({ probe: { ...issued, connectionEpoch: epoch } }),
      JSON.stringify({ probe: { results: [{ status: "unavailable", reason }] } })]);
    await insertCmd(3, "provider_unavailable", at(-9_000));
    await insertCmd(2, "provider_unavailable", at(-8_000));
    const recent = () => registrationQuotaRetryProbes(database, { requestId: "retry", targets, since: fence });
    assert.deepEqual((await recent()).map((r) => [r.attempts, r.transient]), [[1, true]]);
    await insertCmd(3, "not_granted", at(-6_000));
    assert.equal((await recent())[0].transient, false);
    assert.deepEqual(await ready(), []);

    await database.transaction({}, (tx) => recordRegistrationQuotaProbeResult(tx, {
      ownerUserId: "owner", machineId: "m1", hostId: "h1", issued, now: Date.now(),
      result: {
        requestId: "fresh", connectionEpoch: 3,
        results: [{ targetId, configurationDigest, status: "observed", quotaSource: "provider_api",
          quotaObservedAt: at(-1_000), quotaAccount: { allowed: true } }],
      },
    }));
    assert.deepEqual((await ready()).map((r) => r.channelId), ["topup"]);
    assert.deepEqual(await recent(), []);
    const unread = await registrationQuotaProbeTargets(database, {
      requestId: "unread", onlyUnread: true, registrations: [codex, { ...codex, harness: "grok" }],
    });
    assert.deepEqual(unread.map((t) => t.harness), ["grok"]);
  } finally {
    await close();
  }
});

integration("concurrent wait registration and observation serialize per pool across both interleavings and missing observation rows", async () => {
  assert.ok(url);
  const { sql, rewrite, close } = await registrationQuotaSchema("registration_quota_waiters_race");
  try {
    await seedHarnesses(sql, ["codex", "zai"]);
    const db1 = postgresConnections(undefined, { rewrite });
    const db2 = postgresConnections(undefined, { rewrite });
    const codex = { ownerUserId: "owner", machineId: "m1", harness: "codex" };
    const zai = { ownerUserId: "owner", machineId: "m1", harness: "zai" };
    const expiresAt = at(86_400_000);
    const barrier = () => {
      let release, hit;
      return {
        paused: new Promise((r) => { release = r; }),
        reached: new Promise((r) => { hit = r; }),
        release: () => release(),
        hit: () => hit(),
      };
    };

    // Interleaving A: wait pauses before commit while observation runs concurrently
    const t0 = at(-60_000);
    await observeRegistrationQuota(db1, codex, quotaReading(t0, 100, at(3_600_000)), "seed-exhausted");
    const bA = barrier();
    const waitP = waitForRegistrationQuota(
      withQueryBarrier(db1, "registration_quota_wait_v2", async () => { bA.hit(); await bA.paused; }),
      { channelId: "race-a", registrations: [codex], refusedThrough: t0, expiresAt, requestId: "race-wait-a" },
    );
    await bA.reached;
    const obsP = observeRegistrationQuota(db2, codex, quotaReading(at(-30_000), 20, at(2 * 3_600_000)), "race-obs-a");
    await new Promise((r) => setTimeout(r, 60));
    bA.release();
    const [wA, oA] = await Promise.all([waitP, obsP]);
    assert.equal(wA || oA, true);
    const readyA = await readyRegistrationQuotaWaits(db1, { ownerUserId: "owner", requestId: "read-race-a" });
    assert.deepEqual(readyA.map((w) => w.channelId), ["race-a"]);
    await settleRegistrationQuotaWaits(db1, { waits: readyA, requestId: "settle-race-a" });

    // Interleaving B: missing observation row inserted first and paused while wait runs concurrently
    const bB = barrier();
    const obsPB = observeRegistrationQuota(
      withQueryBarrier(db1, "registration_quota_observe_insert_v2", async () => { bB.hit(); await bB.paused; }),
      zai, quotaReading(at(-20_000), 25, at(3 * 3_600_000)), "race-obs-b",
    );
    await bB.reached;
    const waitPB = waitForRegistrationQuota(db2, {
      channelId: "race-b", registrations: [zai], refusedThrough: at(-40_000), expiresAt, requestId: "race-wait-b",
    });
    await new Promise((r) => setTimeout(r, 60));
    bB.release();
    const [oB, wB] = await Promise.all([obsPB, waitPB]);
    assert.equal(oB || wB, true);
    assert.deepEqual((await readyRegistrationQuotaWaits(db1, { ownerUserId: "owner", requestId: "read-race-b" })).map((w) => w.channelId), ["race-b"]);
  } finally {
    await close();
  }
});

integration("exhausted prefix never starves sibling pools, 135+ waits drain across resumable pages, and exhausted replacement or legacy rows reconcile safely", async () => {
  assert.ok(url);
  const { sql, rewrite, close } = await registrationQuotaSchema("registration_quota_waiters_scale");
  try {
    await seedHarnesses(sql, ["codex", "zai", "legacy"]);
    const db = postgresConnections(undefined, { rewrite });
    const codex = { ownerUserId: "owner", machineId: "m1", harness: "codex" };
    const zai = { ownerUserId: "owner", machineId: "m1", harness: "zai" };
    const t0 = at(-120_000), expiresAt = at(86_400_000);

    await observeRegistrationQuota(db, codex, quotaReading(t0, 100, at(3_600_000)), "codex-0");
    await observeRegistrationQuota(db, zai, quotaReading(t0, 100, at(3_600_000)), "zai-0");
    await registerWaitRange(db, "codex", 1, 128, codex, t0, expiresAt);
    await waitForRegistrationQuota(db, { channelId: "zai-001", registrations: [zai], refusedThrough: t0, expiresAt, requestId: "w-z-1" });
    assert.equal(await observeRegistrationQuota(db, zai, quotaReading(at(-90_000), 20, at(2 * 3_600_000)), "zai-open"), true);
    const readyZai = await readyRegistrationQuotaWaits(db, { ownerUserId: "owner", requestId: "ready-zai" });
    assert.deepEqual(readyZai.map((w) => w.channelId), ["zai-001"]);
    await settleRegistrationQuotaWaits(db, { waits: readyZai, requestId: "settle-zai" });

    await registerWaitRange(db, "codex", 129, 135, codex, t0, expiresAt);
    assert.equal(await observeRegistrationQuota(db, codex, quotaReading(at(-80_000), 25, at(3 * 3_600_000)), "codex-open"), true);
    const page1 = (await sql(`SELECT count(*) FILTER (WHERE ready_at IS NOT NULL) AS ready_count,
      count(*) FILTER (WHERE ready_at IS NULL) AS pending_count FROM control.registration_quota_waiters
      WHERE quota_pool_id='registration:m1:codex'`)).rows[0];
    assert.deepEqual([Number(page1.ready_count), Number(page1.pending_count)], [128, 7]);
    assert.deepEqual(await owedRegistrationQuotaWaitOwners(db, { olderThanMs: 60_000, limit: 10, requestId: "owed-cursor" }), ["owner"]);

    await sql("DELETE FROM control.registration_quota_waiters WHERE channel_id='codex-130'");
    assert.deepEqual(await reconcileOwedRegistrationQuotaPools(db, { ownerUserId: "owner", requestId: "resume-codex" }), { readied: 6, more: false });
    const ledger = (await sql(`SELECT reconcile_needed_revision,reconciled_revision,reconcile_cursor_channel_id
      FROM control.registration_quota_pool_reconciliations WHERE quota_pool_id='registration:m1:codex'`)).rows[0];
    assert.equal(ledger.reconciled_revision, ledger.reconcile_needed_revision);
    assert.equal(ledger.reconcile_cursor_channel_id, null);

    // Exhausted replacement between pages stops remaining waits
    await sql("DELETE FROM control.registration_quota_waiters");
    const t1 = at(-70_000);
    await observeRegistrationQuota(db, codex, quotaReading(t1, 100, at(4 * 3_600_000)), "codex-exhaust-2");
    await registerWaitRange(db, "batch", 1, 132, codex, t1, expiresAt);
    await observeRegistrationQuota(db, codex, quotaReading(at(-60_000), 10, at(5 * 3_600_000)), "codex-brief-open");
    await observeRegistrationQuota(db, codex, quotaReading(at(-50_000), 100, at(6 * 3_600_000)), "codex-re-exhausted");
    assert.deepEqual(await reconcileOwedRegistrationQuotaPools(db, { ownerUserId: "owner", requestId: "after-exhaust" }), { readied: 0, more: false });
    assert.equal(Number((await sql("SELECT count(*) AS count FROM control.registration_quota_waiters WHERE ready_at IS NULL")).rows[0].count), 4);

    // Legacy pre-migration unready row without reconciliation ledger is discovered and repaired
    await sql(`DELETE FROM control.registration_quota_waiters;
      INSERT INTO control.registration_quota_observations (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source,windows_json)
      VALUES ('owner','registration:m1:legacy',80,now()-interval '10 seconds',now()+interval '1 hour','provider',NULL);
      INSERT INTO control.registration_quota_waiters (owner_user_id,quota_pool_id,channel_id,refused_through,expires_at)
      VALUES ('owner','registration:m1:legacy','legacy-ch',now()-interval '60 seconds',now()+interval '1 day')`);
    assert.deepEqual(await owedRegistrationQuotaWaitOwners(db, { olderThanMs: 60_000, limit: 10, requestId: "owed-legacy" }), ["owner"]);
    assert.deepEqual(await reconcileOwedRegistrationQuotaPools(db, { ownerUserId: "owner", requestId: "repair-legacy" }), { readied: 1, more: false });
    assert.deepEqual((await readyRegistrationQuotaWaits(db, { ownerUserId: "owner", requestId: "read-legacy" })).map((w) => w.channelId), ["legacy-ch"]);
  } finally {
    await close();
  }
});

integration("quota recovery is explicit, source-bound, replayable and fenced with final admission", async (t) => {
  const f = await isolatedPostgres("quota_retry", { shard: true });
  const database = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });
  const placement = { spaceId: "space", shardId: "shard-0", placementEpoch: 1 };
  const repository = new PostgresQuotaRetryRepository(database, placement);
  const key = { spaceId: "space", ownerUserId: "owner", machineId: "machine", harness: "claude" };
  const tx = (cb) => database.transaction({ requestId: crypto.randomUUID(), operation: "quota.test", placement }, cb);
  const seedChannelMsg = async (channelId, body = "@claude Finish the pending task") => {
    await f.run(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at)
      VALUES($1,'space',$1,$1,'open',$1,1,now(),now())`, [channelId]);
    await f.run(`INSERT INTO data.messages(space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,
      message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,body_hash)
      VALUES('space',$1,$1,1,1,'user','owner','xmatrix.message.text','hash','inline','ref',now(),now(),now(),$1,$2)`,
    [channelId, await digestCanonicalCloneCborV1(body)]);
  };
  const source = async (channelId, extra = {}) => {
    await seedChannelMsg(channelId);
    return repository.offer({
      channelId, actorUserId: "owner", sourceMessageId: channelId,
      sourceMention: "@claude", selectionIndex: 0, registrations: [key], ...extra,
    });
  };
  const read = (channelId, id, actorUserId = "owner") => repository.read({ channelId, id, actorUserId });
  const choose = (channelId, id, action = "wait", actorUserId = "owner") => repository.choose({ channelId, id, action, actorUserId });
  const admission = (channelId, permit) => tx(async (transaction) => {
    await lockChannelLifecycle(transaction, { channelId, capability: "runtime_new_work" });
    await assertQuotaRetryAdmission(transaction, { channelId, actorUserId: "owner", admission: permit });
  });

  try {
    await seedMessageSpace(f.client, {
      space: "space", channel: "seed", at: new Date().toISOString(), tables: [],
      members: [{ id: "owner", role: "owner" }, { id: "other", role: "member" }],
    });

    await t.test("offers schedule nothing; author chooses on either device with replayable admission", async () => {
      const id = await source("explicit");
      assert.equal((await read("explicit", id)).state, "offered");
      assert.deepEqual(await repository.due("explicit"), []);
      assert.equal((await read("explicit", id, "other")).canChoose, false);
      await assert.rejects(choose("explicit", id, "wait", "other"), (e) => e.code === "quota_retry_not_found");
      await Promise.all([choose("explicit", id), choose("explicit", id)]);
      const rows = await repository.due("explicit");
      assert.equal(rows.length, 1);
      const [{ admission: a }, { admission: b }] = await Promise.all([
        repository.dispatch({ channelId: "explicit", row: rows[0] }),
        repository.dispatch({ channelId: "explicit", row: rows[0] }),
      ]);
      assert.deepEqual(a, b);
      await admission("explicit", a);
      await choose("explicit", id, "cancel");
      await assert.rejects(admission("explicit", a), (e) => e.code === "quota_retry_cancelled");
      await assert.rejects(choose("explicit", id), (e) => e.code === "quota_retry_cancelled");
    });

    await t.test("verifying summon wakes without choice, returns to offer when not cleared, and lapses past window", async () => {
      const refusedThrough = at(-60_000);
      const id = await source("verifying", { refusedThrough, verifyForMs: 60_000 });
      assert.deepEqual(await repository.due("verifying"), []);
      assert.equal(await repository.wake("verifying"), 1);
      const [row] = await repository.due("verifying");
      assert.equal(row.retry_id, id);
      assert.equal(new Date(row.refused_through).toISOString(), refusedThrough);
      assert.equal((await read("verifying", id)).state, "offered");
      const { admission: permit } = await repository.dispatch({ channelId: "verifying", row });
      const newer = new Date().toISOString();
      await repository.settle("verifying", row, "waiting", null, "registration_quota_exhausted", newer);
      const after = (await f.client.query("SELECT state,next_check_at,refused_through,generation FROM data.agent_quota_retries WHERE retry_id=$1", [id])).rows[0];
      assert.deepEqual([after.state, after.next_check_at, new Date(after.refused_through).toISOString(), Number(after.generation)],
        ["offered", null, newer, permit.generation + 1]);
      assert.equal(await repository.wake("verifying"), 1);
      await choose("verifying", id);
      assert.equal((await f.client.query("SELECT verify_until FROM data.agent_quota_retries WHERE retry_id=$1", [id])).rows[0].verify_until, null);

      const lapsed = await source("verify-lapsed", { refusedThrough, verifyForMs: 60_000 });
      await f.run("UPDATE data.agent_quota_retries SET verify_until=now()-interval '1 second' WHERE retry_id=$1", [lapsed]);
      assert.equal(await repository.wake("verify-lapsed"), 0);
      assert.equal((await read("verify-lapsed", lapsed)).state, "offered");
    });

    await t.test("check now wakes a far-future wait once and makes stale dispatch/settlement harmless", async () => {
      const id = await source("check-now", { verifyForMs: 300_000, refusedThrough: at(-60_000) });
      const offer = await read("check-now", id);
      assert.ok(Date.parse(offer.nextCheckAt) - Date.now() > 20_000);
      await assert.rejects(choose("check-now", id, "check", "other"), (e) => e.code === "quota_retry_not_found");
      await choose("check-now", id);
      const [old] = await repository.due("check-now");
      await repository.settle("check-now", old, "waiting", Date.now() + 4 * 86_400_000);
      const before = Date.now();
      await Promise.all([choose("check-now", id, "check"), choose("check-now", id, "check")]);
      await repository.settle("check-now", old, "waiting", Date.now() + 86_400_000);
      await assert.rejects(repository.dispatch({ channelId: "check-now", row: old }), (e) => e.code === "quota_retry_cancelled");
      const rows = await repository.due("check-now");
      assert.equal(rows.length, 1);
      assert.ok(new Date(rows[0].refused_through).getTime() >= before);
      assert.equal(Number(rows[0].wake_revision), Number(old.wake_revision) + 1);
      assert.equal((await read("check-now", id)).expiresAt, offer.expiresAt);
      await repository.dispatch({ channelId: "check-now", row: rows[0] });
      await repository.settle("check-now", old, "cancelled");
      assert.equal((await read("check-now", id)).state, "dispatching");
      await assert.rejects(choose("check-now", id, "check"), (e) => e.code === "quota_retry_already_started");
      await choose("check-now", id, "cancel");
      await assert.rejects(choose("check-now", id, "check"), (e) => e.code === "quota_retry_cancelled");
    });

    await t.test("continuations never auto-verify, keep resumeModel on redelivery, and handoffs verify or cancel on successor", async () => {
      await source("continuation");
      const contId = await repository.offer({
        channelId: "continuation", actorUserId: "owner", sourceMessageId: "continuation",
        sourceMention: "@claude", selectionIndex: 1, registrations: [key],
        continuation: { instanceId: "i", runId: "r" }, refusedThrough: new Date().toISOString(), verifyForMs: 60_000,
      });
      assert.equal((await f.client.query("SELECT verify_until FROM data.agent_quota_retries WHERE retry_id=$1", [contId])).rows[0].verify_until, null);
      assert.equal(await repository.wake("continuation"), 0);

      const rmId = await source("resume-model");
      await choose("resume-model", rmId);
      const [rmRow] = await repository.due("resume-model");
      assert.equal((await repository.dispatch({ channelId: "resume-model", row: rmRow, resumeModel: "claude-sonnet-5-5" })).resumeModel, "claude-sonnet-5-5");
      const [redelivered] = (await f.client.query("SELECT * FROM data.agent_quota_retries WHERE retry_id=$1", [rmId])).rows;
      assert.equal(redelivered.resume_model, "claude-sonnet-5-5");
      assert.equal((await repository.dispatch({ channelId: "resume-model", row: redelivered, resumeModel: "other" })).resumeModel, "claude-sonnet-5-5");
      const plain = await source("resume-default");
      await choose("resume-default", plain);
      assert.equal((await repository.dispatch({ channelId: "resume-default", row: (await repository.due("resume-default"))[0], resumeModel: "" })).resumeModel, "");

      // Handoff verification + auto-cancel when successor exists
      const mention = "@antigravity:1:handoff:@antigravity machine:worker-box";
      await seedChannelMsg("handoff-verify", mention);
      await f.run(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,created_at,updated_at)
        VALUES('handoff-verify:1#1','owner','handoff-verify','running',1,now(),now());
        INSERT INTO data.instances(instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
        VALUES('handoff-verify:1','handoff-verify:1#1','handoff-verify',1,'busy',1,now(),now())`);
      const hId = await repository.offer({
        channelId: "handoff-verify", actorUserId: "owner", sourceMessageId: "handoff-verify",
        sourceMention: mention, selectionIndex: 0, registrations: [{ ...key, harness: "antigravity" }],
        handoff: { instanceId: "handoff-verify:1", runId: "handoff-verify:1#1" },
        refusedThrough: at(-30_000), verifyForMs: 60_000,
      });
      assert.deepEqual(await repository.due("handoff-verify"), []);
      assert.equal(await repository.wake("handoff-verify"), 1);
      const [hRow] = await repository.due("handoff-verify");
      assert.deepEqual([hRow.retry_id, hRow.kind, hRow.source_instance_id, hRow.source_run_id], [hId, "handoff", "handoff-verify:1", "handoff-verify:1#1"]);
      const { admission: hPermit } = await repository.dispatch({ channelId: "handoff-verify", row: hRow });
      await repository.settle("handoff-verify", hRow, "waiting", null, "handoff_kept_placement_quota_exhausted", new Date().toISOString());
      const hAfter = (await f.client.query("SELECT state,generation FROM data.agent_quota_retries WHERE retry_id=$1", [hId])).rows[0];
      assert.deepEqual([hAfter.state, Number(hAfter.generation)], ["offered", hPermit.generation + 1]);
      await f.run(`INSERT INTO data.runs(run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
        VALUES('handoff-verify:2#1','owner','handoff-verify','running',1,'{"handoffSourceInstanceId":"handoff-verify:1"}'::jsonb,now()+interval '1 second',now()+interval '1 second')`);
      assert.equal(await repository.wake("handoff-verify"), 1);
      assert.deepEqual(await repository.due("handoff-verify"), []);
      assert.equal((await read("handoff-verify", hId)).state, "cancelled");
    });

    await t.test("racing wakes, Channel stop, source/authority fences, and attempt generation advancement", async () => {
      const rId = await source("racing");
      await choose("racing", rId);
      const [rRow] = await repository.due("racing");
      assert.equal(await repository.wake("racing"), 1);
      await repository.settle("racing", rRow, "waiting", Date.now() + 86_400_000);
      const [dueAgain] = await repository.due("racing");
      assert.equal(dueAgain?.retry_id, rId);
      await repository.settle("racing", dueAgain, "waiting", Date.now() + 86_400_000);
      assert.deepEqual(await repository.due("racing"), []);

      const stopId = await source("stopped");
      await choose("stopped", stopId);
      const { admission: stopPermit } = await repository.dispatch({ channelId: "stopped", row: (await repository.due("stopped"))[0] });
      await tx(async (transaction) => {
        await lockChannelLifecycle(transaction, { channelId: "stopped", capability: "runtime_new_work" });
        await fenceChannelRunsForStop(transaction, {
          spaceId: "space", channelId: "stopped", actorUserId: "owner",
          sourceMessageId: "stop", at: new Date().toISOString(), scope: { kind: "channel" },
        });
      });
      assert.equal((await read("stopped", stopId)).state, "cancelled");
      await assert.rejects(admission("stopped", stopPermit), (e) => e.code === "quota_retry_cancelled");
      assert.deepEqual(await repository.due("stopped"), []);

      for (const [name, mutation] of [
        ["edited", "UPDATE data.messages SET invocation_input_version=2,entity_version=2 WHERE channel_id=$1"],
        ["recalled", "UPDATE data.messages SET recalled_at=now() WHERE channel_id=$1"],
        ["deleted", "UPDATE data.messages SET deleted_at=now() WHERE channel_id=$1"],
        ["expired", "UPDATE data.agent_quota_retries SET expires_at=now()-interval '1 second' WHERE channel_id=$1"],
      ]) {
        const id = await source(name);
        await choose(name, id);
        await f.run(mutation, [name]);
        assert.deepEqual(await repository.due(name), [], name);
        assert.equal((await read(name, id)).canChoose, false);
      }
      const revId = await source("revoked");
      await choose("revoked", revId);
      await f.run("UPDATE data.space_members SET role='viewer' WHERE user_id='owner'");
      assert.deepEqual(await repository.due("revoked"), []);
      assert.equal((await read("revoked", revId)).canChoose, false);
      await f.run("UPDATE data.space_members SET role='owner' WHERE user_id='owner'");

      const gId = await source("generation");
      await choose("generation", gId);
      const [gRow] = await repository.due("generation");
      const { admission: old } = await repository.dispatch({ channelId: "generation", row: gRow });
      await repository.settle("generation", gRow, "waiting", Date.now() - 1);
      await repository.settle("generation", gRow, "waiting", Date.now() - 1);
      const [next] = await repository.due("generation");
      assert.equal(next.generation, old.generation + 1);
      await assert.rejects(admission("generation", old), (e) => e.code === "quota_retry_cancelled");
      const { admission: current } = await repository.dispatch({ channelId: "generation", row: next });
      await admission("generation", current);
      await repository.settle("generation", next, "dispatched");
      assert.equal((await read("generation", gId)).state, "dispatched");
      assert.deepEqual(await repository.due("generation"), []);
    });
  } finally {
    await f.close();
  }
});
