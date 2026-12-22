import assert from "node:assert/strict";
import test from "node:test";

import {
  ConnectivityBreaker,
  createAuthorityDatabase,
  DatabaseCircuitOpenError,
  DatabaseCommitUnknownError,
  databaseFailureEvidence,
  dingtalkInboundCandidate,
  drainDingTalkInbound,
  PostgresAppleCommerceRepository,
  PostgresAppRepository,
  PostgresFeishuRoomRepository,
  PostgresGmailRoutingRepository,
  PostgresGoogleChatRoomRepository,
  PostgresSentryEventRepository,
  PostgresTeamsRoomRepository,
  PostgresTelegramRoomRepository,
} from "../dist/index.js";
import {
  dingtalkPrepareContext,
  dingtalkPreparedDecision,
  dingtalkPreparedPlan,
  dingtalkPrivatePreparedPath,
  withDingTalkPreparedPort,
} from "../dist/dingtalk-prepared-port.js";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const originLost = () => Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
const lockTimeout = () => Object.assign(new Error("lock timeout"), { code: "55P03" });

const bgOps = {
  "GitHub catalog invalidation": (db) => new PostgresAppRepository(db).invalidateGitHubRepositoryCatalog({ requestId: "inv", installationId: "777", limit: 1000 }),
  "Apple commerce claim": (db) => new PostgresAppleCommerceRepository(db).claim(),
  "Gmail cleanup": (db) => new PostgresGmailRoutingRepository(db, "fixture-key").cleanup(),
  "Gmail claim": (db) => new PostgresGmailRoutingRepository(db, "fixture-key").claim(),
  "Sentry claim": (db) => new PostgresSentryEventRepository(db).claim({ requestId: "claim", appClientId: "client", appUuid: "00000000-0000-4000-8000-000000000001" }),
  ...Object.fromEntries([PostgresGoogleChatRoomRepository, PostgresFeishuRoomRepository, PostgresTelegramRoomRepository, PostgresTeamsRoomRepository]
    .map((Repo) => [`${Repo.name} room cleanup`, (db) => new Repo(db).cleanup({ requestId: "cleanup", limit: 1 })])),
};

function bgFixture(stage, failures, { breaker = new ConnectivityBreaker("fixture"), confirm = true, cleanupCandidates = true, cleanupRows = true, writeRows = true } = {}) {
  return wireRecoveryDatabase(stage, failures, {
    breaker,
    phaseForQuery: (text) => {
      if (!text.includes("DELETE FROM") && text.includes("WHERE NOT enabled")) return "precheck";
      if (/AS confirmed/u.test(text) || /WHERE enabled AND lease_id=ANY/u.test(text)) return "reconcile";
      if (/DELETE FROM data\.app_\w+_room_lifecycle/u.test(text)) return "second-delete";
      if (/UPDATE\s+data\.app_connector_connections/u.test(text)) return "invalidation-write";
      return "sql";
    },
    rowsForQuery: (text) => {
      if (!text.includes("DELETE FROM") && text.includes("WHERE NOT enabled")) return cleanupCandidates ? [{ route_id: "dead-route-1" }] : [];
      if (/AS confirmed/u.test(text)) return [{ confirmed: confirm }];
      if (/DELETE FROM data\.app_gmail_routes/u.test(text)) return cleanupRows ? [{ route_id: "dead-route-1" }] : [];
      if (/DELETE FROM data\.app_\w+_link_attempts/u.test(text)) return cleanupRows ? [{ nonce_digest: "a".repeat(64) }] : [];
      if (/DELETE FROM data\.app_\w+_room_lifecycle/u.test(text)) return cleanupRows ? [{ app_identity: "app", chat_space: "spaces/1", deleted_version: "42" }] : [];
      if (/UPDATE data\.app_gmail_(?:routes|notifications)[\s\S]*RETURNING xmin::text AS written_version/u.test(text)) return writeRows ? [{ written_version: "77" }] : [];
      if (/UPDATE data\.app_gmail_routes[\s\S]*RETURNING wake_version,processed_version,xmin::text AS written_version/u.test(text)) return writeRows ? [{ wake_version: "4", processed_version: "3", written_version: "78" }] : [];
      if (/UPDATE data\.app_gmail_routes[\s\S]*RETURNING route_id,xmin::text AS written_version/u.test(text)) return writeRows ? [{ route_id: "route", written_version: "79" }] : [];
      if (/SELECT count\(\*\)/u.test(text)) return [{ count: "0" }];
      if (/SELECT\s+c\.connection_id,c\.space_id FROM data\.app_connector_connections/u.test(text)) return [{ connection_id: "connection", space_id: "linked-space" }];
      if (text.startsWith("SELECT pg_try_advisory_xact_lock")) return [{ acquired: true }];
      return [];
    },
  });
}

test("connector background ops recover one checkout/BEGIN/SQL loss, cap retries, reconcile safe COMMITs, and respect breaker (HUB-97/98/9B/J0)", async () => {
  for (const [name, run] of Object.entries(bgOps)) {
    const hasPrecheck = name === "Gmail cleanup";
    const shift = (stage, errs) => (hasPrecheck && stage !== "checkout" ? [undefined, ...errs] : errs);
    const stages = [
      ["checkout", "Connection terminated due to connection timeout"],
      ["begin", "Query read timeout"],
      ["sql", "Connection terminated unexpectedly"],
      ...(name === "GitHub catalog invalidation" ? [["invalidation-write", "Query read timeout"]] : []),
      ...(name.endsWith("room cleanup") ? [["second-delete", "Query read timeout"]] : []),
    ];
    const expected = name === "GitHub catalog invalidation" ? ["linked-space"]
      : name === "Gmail cleanup" ? [{ route_id: "dead-route-1" }]
        : name.endsWith("room cleanup") ? undefined : [];

    for (const [stage, message] of stages) {
      const ok = bgFixture(stage, shift(stage, [new Error(message)]));
      assert.deepEqual(await run(ok.database), expected, `${name}:${stage}`);
      assert.equal(ok.pools.length, hasPrecheck && stage === "checkout" ? 2 : hasPrecheck ? 3 : 2);
      assert.ok(ok.pools.every((p) => p.ended));
      const writeAttempt = hasPrecheck && stage !== "checkout" ? ok.pools[1] : ok.pools[0];
      assert.equal(writeAttempt.queries.includes("COMMIT") || writeAttempt.queries.includes("ROLLBACK"), false);
      assert.deepEqual(writeAttempt.releases, stage === "checkout" ? (hasPrecheck ? [false] : []) : [true]);
      assert.equal(ok.pools.at(-1).queries.at(-1), "COMMIT");

      const fail = () => new Error(stage === "checkout" ? "timeout exceeded when trying to connect" : "Query read timeout");
      const second = fail();
      const twice = bgFixture(stage, shift(stage, [fail(), second]));
      await assert.rejects(run(twice.database), (error) => {
        if (stage !== "checkout" || !hasPrecheck) assert.equal(error, second);
        const ev = databaseFailureEvidence(error);
        assert.equal(ev.length, 2);
        assert.ok(ev.every((x) => x.phase === (stage === "checkout" ? "pool_checkout" : ["sql", "second-delete", "invalidation-write"].includes(stage) ? "sql" : stage)));
        return true;
      });
      assert.ok(twice.pools.every((p) => p.ended));
    }

    const reconciles = name === "Sentry claim" || name === "Gmail cleanup" || name === "Gmail claim" || name.endsWith("room cleanup");
    for (const errFn of [() => new Error("Query read timeout"), () => new Error("Connection terminated due to connection timeout"), originLost]) {
      const fx = bgFixture("commit", shift("commit", [errFn()]), { confirm: true });
      if (reconciles) {
        assert.deepEqual(await run(fx.database), expected);
        if (name === "Gmail claim") assert.equal(fx.pools.length, 1);
        else {
          assert.equal(fx.pools.length, hasPrecheck ? 3 : 2);
          assert.ok(fx.pools.at(-1).queries.length === 1 && fx.pools.at(-1).queries[0].startsWith("SELECT"));
        }
      } else {
        await assert.rejects(run(fx.database), (e) => e instanceof DatabaseCommitUnknownError && databaseFailureEvidence(e).at(-1)?.phase === "commit");
        assert.equal(fx.pools.length, 1);
      }
      assert.deepEqual((hasPrecheck ? fx.pools[1] : fx.pools[0]).releases, [true]);
    }
    if (name === "Gmail cleanup" || name.endsWith("room cleanup")) {
      const unconf = bgFixture("commit", shift("commit", [originLost()]), { confirm: false });
      await assert.rejects(run(unconf.database), DatabaseCommitUnknownError);
      assert.ok(unconf.pools.length === (hasPrecheck ? 3 : 2) && unconf.pools.at(-1).queries[0].startsWith("SELECT"));
      const zero = bgFixture("commit", shift("commit", [originLost()]), { cleanupRows: false });
      assert.deepEqual(await run(zero.database), name === "Gmail cleanup" ? [] : undefined);
      assert.equal(zero.pools.length, hasPrecheck ? 2 : 1);
    }
    const answered = Object.assign(new Error("deadlock detected"), { code: "40P01" });
    const rej = bgFixture("sql", shift("sql", [answered]));
    await assert.rejects(run(rej.database), (e) => e === answered);
    assert.equal(rej.pools.at(-1).queries.at(-1), "ROLLBACK");
    const breaker = new ConnectivityBreaker("fixture");
    for (let i = 0; i < 5; i++) breaker.failure();
    const blocked = bgFixture("checkout", [], { breaker });
    await assert.rejects(run(blocked.database), DatabaseCircuitOpenError);
    assert.deepEqual(blocked.pools[0].queries, []);
  }
});

test("Gmail & Apple commerce lifecycle writes and connector single_read queries recover cleanly", async () => {
  const gmailJob = {
    id: "route", spaceId: "space", connectionId: "space:gmail", credentialVersion: 1, generation: "gen-1",
    userId: "owner", selection: { address: "a@example.com", account: "acc", owner: "user:owner", oauthVerifier: "", appIdentity: "app" },
    historyId: "100", leaseId: "00000000-0000-4000-8000-000000000002", wakeVersion: 3, pendingWake: false, enabled: true, mode: "poll",
  };
  const gmailRepo = (db) => new PostgresGmailRoutingRepository(db, "fixture-key");
  for (const [write, reconciles] of [
    [(db) => gmailRepo(db).finish(gmailJob, "done"), true],
    [(db) => gmailRepo(db).heartbeat(gmailJob), true],
    [(db) => gmailRepo(db).polled({ ...gmailJob }, "1,2,3,4"), true],
    [(db) => gmailRepo(db).searched(gmailJob), true],
    [(db) => gmailRepo(db).renewed(gmailJob, new Date().toISOString()), true],
    [(db) => gmailRepo(db).stage(gmailJob, ["abcdef12"], "101"), true],
    [(db) => gmailRepo(db).delivered(gmailJob, "abcdef12"), true],
    [(db) => new PostgresAppleCommerceRepository(db).finish({ relationId: "relation", leaseId: "00000000-0000-4000-8000-000000000003" }, false), false],
  ]) {
    for (const stage of ["begin", "sql", "commit"]) {
      const { database, pools } = bgFixture(stage, [new Error("Query read timeout")], { confirm: true });
      if (stage === "commit" && !reconciles) {
        await assert.rejects(write(database), DatabaseCommitUnknownError);
        assert.equal(pools.length, 1);
      } else {
        await write(database);
        assert.equal(pools.length, 2);
        if (stage === "commit") assert.ok(pools[1].queries[0].startsWith("SELECT"));
      }
    }
    if (reconciles) {
      const unconf = bgFixture("commit", [originLost()], { confirm: false });
      await assert.rejects(write(unconf.database), DatabaseCommitUnknownError);
      assert.ok(unconf.pools.length === 2 && unconf.pools[1].queries[0].startsWith("SELECT"));
    }
  }

  for (const [stage, run, expected] of [
    ["sql", (db) => new PostgresAppleCommerceRepository(db).status({ spaceId: "space", channelId: "channel", userId: "user", sourceRef: "appstoreconnect:com.example.app" }), null],
    ["precheck", (db) => gmailRepo(db).cleanup(), []],
    ["sql", (db) => gmailRepo(db).current(gmailJob), false],
    ["sql", (db) => gmailRepo(db).pending({ id: "route" }), []],
    ["sql", (db) => new PostgresSentryEventRepository(db).current({
      requestId: "cur", appClientId: "client", appUuid: "00000000-0000-4000-8000-000000000001",
      installationId: "00000000-0000-4000-8000-000000000002", deliveryDigest: "a".repeat(64),
      connectionId: "connection", spaceId: "space", grantGeneration: crypto.randomUUID(), leaseId: crypto.randomUUID(),
    }), null],
  ]) {
    const { database, pools } = bgFixture(stage, [new Error("Query read timeout")], { cleanupCandidates: false });
    assert.deepEqual(await run(database), expected);
    assert.ok(pools.length === 1 && pools[0].queries.length === 2 && pools[0].ended);
    assert.ok(pools[0].queries.every((s) => !/^(?:BEGIN|COMMIT|ROLLBACK)\b/u.test(s)));
  }
});

test("Sentry admission retries lock timeout / lost jobs write once, preserves evidence, and skips expired replay window", async () => {
  const input = {
    requestId: "receipt", appClientId: "app", appUuid: crypto.randomUUID(), installationId: crypto.randomUUID(),
    deliveryDigest: "a".repeat(64), identity: { kind: "issue", action: "created", objectId: "1", projectId: "2", projectSlug: "test" },
  };
  const lock = /pg_advisory_xact_lock/u, jobs = /INSERT INTO data\.app_sentry_event_jobs/u;
  const receipt = (stage, failures) => wireRecoveryDatabase(stage, failures, {
    phaseForQuery: (t) => (lock.test(t) ? "lock" : jobs.test(t) ? "jobs" : "other"),
    rowsForQuery: (t) => t.includes("SELECT retired_at") ? [{ retired_at: null }]
      : t.includes("SELECT count(*)") ? [{ count: "0" }]
        : t.includes("RETURNING xmin") ? [{ written_version: "123" }]
          : t.includes("SELECT i.connection_id") ? [{ connection_id: "app", space_id: "space", grant_generation: crypto.randomUUID() }] : [],
  });
  for (const [stage, err] of [["lock", lockTimeout()], ["jobs", originLost()]]) {
    const { database, pools } = receipt(stage, [err]);
    assert.deepEqual(await new PostgresSentryEventRepository(database).accept(input), { accepted: true, retired: false, reused: false, jobs: 1 });
    assert.ok(pools.length === 2 && pools.every((p) => p.ended && p.queries.some((s) => lock.test(s))) && !pools[0].queries.includes("COMMIT") && pools[1].queries.at(-1) === "COMMIT");
  }
  const second = lockTimeout(), twice = receipt("lock", [lockTimeout(), second]);
  await assert.rejects(new PostgresSentryEventRepository(twice.database).accept(input), (e) => e === second);
  assert.deepEqual([databaseFailureEvidence(second).length, twice.pools.length], [2, 2]);
  const first = lockTimeout(), late = receipt("lock", [first]);
  await assert.rejects(new PostgresSentryEventRepository(late.database).accept({ ...input, replayBeforeMs: 0 }), (e) => e === first);
  assert.equal(late.pools.length, 1);
});

test("DingTalk inbound candidate normalization and dormant drain enforce bounds, timeouts, and stable effect plans", async () => {
  const candidate = {
    memberId: "MemberCase", robotId: "$:RobotFixture", conversationId: "ConversationFixture",
    conversationType: "direct", verifierDigest: "b".repeat(64), corpId: "dingCompanyFixture",
    appId: 123, providerMessageId: "MessageFixture", createdAtMs: 123456789, text: "Untrusted text 😀", mentioned: false,
  };
  assert.deepEqual(dingtalkInboundCandidate(candidate), candidate);
  for (const extra of [
    { memberId: "@all" }, { memberId: "" }, { robotId: "" }, { corpId: "foreign" }, { appId: 0 },
    { conversationId: "x\nInjected" }, { conversationType: "external" }, { verifierDigest: "" },
    { providerMessageId: "" }, { createdAtMs: Number.MAX_SAFE_INTEGER + 1 }, { text: "😀".repeat(2049) },
    { text: "\u0000private" }, { text: "\ud800" }, { mentioned: "true" }, { spaceId: "caller-space" },
    { actorUserId: "caller-owner" }, { sessionWebhook: "https://private.example" }, { isAdmin: true }, { nativeToken: "private-token" },
  ]) assert.throws(() => dingtalkInboundCandidate({ ...candidate, ...extra }), (e) => e.status === 400);
  for (const k of ["memberId", "corpId", "robotId", "verifierDigest"]) {
    const copy = { ...candidate }; delete copy[k];
    assert.throws(() => dingtalkInboundCandidate(copy), (e) => e.status === 400);
  }
  assert.throws(() => dingtalkInboundCandidate({ ...candidate, conversationType: "group" }), (e) => e.status === 400);
  assert.equal(dingtalkInboundCandidate({ ...candidate, conversationType: "group", mentioned: true }).memberId, "MemberCase");
  assert.equal(dingtalkInboundCandidate({ ...candidate, memberId: "membercase" }).memberId, "membercase");

  const mkDrain = () => {
    const app = { suiteKey: "suiteFixture", eventKeyDigest: "a".repeat(64) }, calls = [], states = [], stored = new Set();
    const job = { appIdentity: `dingtalk|suiteFixture|${"a".repeat(64)}`, eventDigest: "b".repeat(64), connectionId: "original:dingtalk", spaceId: "original", scopeDigest: "c".repeat(64), parentGeneration: crypto.randomUUID(), inboundGeneration: crypto.randomUUID(), leaseId: crypto.randomUUID() };
    const state = { active: true, claim: true, failAppend: false, revokedAfterAppend: false };
    const current = { installation: { spaceId: "original", actorUserId: "owner", members: ["MemberCase"] }, scope: {}, candidate: { text: "private body" }, sourceRef: `dingtalk:inbound-${"d".repeat(64)}`, eventId: "e".repeat(64) };
    const repository = { claim: async () => (state.claim ? [job] : []), current: async () => (state.active ? current : null), finish: async ({ outcome }) => { states.push(outcome); } };
    const effects = {
      verifyNative: async (_v, signal) => { assert.equal(signal.aborted, false); calls.push("native"); },
      append: async ({ event }, fence) => {
        assert.equal(await fence.current(), true); calls.push(event);
        if (state.failAppend) throw new Error("private provider detail");
        stored.add(`channel:${event.eventId}`);
        if (state.revokedAfterAppend) state.active = false;
      },
    };
    return { job, state, calls, states, stored, repository, effects, run: (extra) => drainDingTalkInbound({ app, repository, effects, ...extra }) };
  };

  const f = mkDrain();
  await f.run();
  assert.deepEqual([f.states, f.stored.size], [["done"], 1]);
  const ev = f.calls.find((v) => typeof v === "object");
  assert.deepEqual([ev.feature, ev.body], ["message.received", "private body"]);
  assert.doesNotMatch(JSON.stringify(ev), /MemberCase|owner|native-token|original/);
  f.state.active = false; await f.run(); assert.deepEqual([f.states, f.calls.length], [["done", "obsolete"], 2]);

  const r = mkDrain(); r.state.failAppend = true; await r.run();
  r.state.failAppend = false; await r.run();
  assert.deepEqual([r.states, r.stored.size, new Set(r.calls.filter((v) => typeof v === "object").map((v) => v.eventId)).size], [["retry", "done"], 1, 1]);
  const rev = mkDrain(); rev.state.revokedAfterAppend = true; await rev.run(); assert.deepEqual([rev.states, rev.stored.size], [["obsolete"], 1]);

  // Native verification timeout, abort, error handling, batch/deadline bounds, and late current/effect cancellation.
  const t1 = mkDrain(); let rel1, sig1;
  t1.effects.verifyNative = async (_v, s) => { sig1 = s; await new Promise((res) => { rel1 = res; }); };
  await t1.run({ deadlineMs: 5 });
  assert.deepEqual([t1.states, sig1.aborted], [["retry"], true]);
  rel1(); await new Promise((res) => setImmediate(res)); assert.deepEqual([t1.stored.size, t1.calls.length], [0, 0]);
  const ctrl = new AbortController(); ctrl.abort(); await t1.run({ signal: ctrl.signal }); assert.deepEqual(t1.states, ["retry"]);

  const e1 = mkDrain(); e1.effects.verifyNative = async () => { throw new Error("private"); }; await e1.run(); assert.deepEqual([e1.states, e1.stored.size], [["retry"], 0]);
  const e2 = mkDrain(); e2.repository.current = async () => { throw new Error("down"); }; await e2.run(); assert.deepEqual(e2.states, ["retry"]);
  const e3 = mkDrain(); e3.repository.claim = async () => Array(9).fill(e3.job); await assert.rejects(e3.run(), /claim bound/);
  await assert.rejects(e1.run({ deadlineMs: 20001 }), /deadline/);

  const lateFence = mkDrain(); const origCur = lateFence.repository.current; let rel3, seen3, checks = 0, gate;
  const wait3 = new Promise((res) => { seen3 = res; });
  lateFence.repository.current = async (inp) => { if (++checks === 3) { seen3(); await new Promise((res) => { rel3 = res; }); } return origCur(inp); };
  lateFence.effects.append = async (_inp, fence) => { gate = fence; if (await fence.current()) lateFence.stored.add("late"); };
  const running = lateFence.run({ deadlineMs: 15 }); await wait3; await running;
  assert.deepEqual([lateFence.states, gate.signal.aborted], [["retry"], true]);
  rel3(); await new Promise((res) => setImmediate(res));
  assert.deepEqual([lateFence.stored.size, await gate.current()], [0, false]);

  const lateInit = mkDrain(); let rel4;
  lateInit.repository.current = async () => { await new Promise((res) => { rel4 = res; }); return null; };
  await lateInit.run({ deadlineMs: 5 }); rel4(); await new Promise((res) => setImmediate(res));
  assert.deepEqual([lateInit.states, lateInit.calls.length], [["retry"], 0]);
  const lateEff = mkDrain(); let rel5, sig5;
  lateEff.effects.append = async (_inp, fence) => { sig5 = fence.signal; await new Promise((res) => { rel5 = res; }); if (await fence.current()) lateEff.stored.add("late"); };
  await lateEff.run({ deadlineMs: 5 }); assert.equal(sig5.aborted, true); rel5(); await new Promise((res) => setImmediate(res));
  assert.deepEqual([lateEff.states, lateEff.stored.size], [["retry"], 0]);
});

test("DingTalk prepared driver enforces admission, transport-loss teardown, session serialization, and foreign owner refusal", async () => {
  const ctx = { requestId: "private-test", operation: "app.dingtalk.participant-test" };
  const plan = dingtalkPreparedPlan({ gid: `xmatrix:dtfx:${"a".repeat(64)}:1:s`, bindingDigest: "a".repeat(64), attemptEpoch: 1, shardId: "shard-0", databaseName: "test", roleName: "runtime" });
  const path = dingtalkPrivatePreparedPath({ pathId: "private-test-direct:driver", shardId: "shard-0", databaseName: "test", roleName: "runtime", twoPhase: true, retainedSerialization: true, recoveryOwner: "test-manager", evidenceDigest: "b".repeat(64) });
  const mkDriver = (hook = () => {}) => {
    const calls = []; let alive = true;
    const database = createAuthorityDatabase({
      connectionString: "postgres://test.invalid/test", shardId: "shard-0",
      clientFactory: () => ({
        async connect() {}, async end() { calls.push("end"); },
        async query(q) {
          const text = typeof q === "string" ? q : q.text; calls.push(text);
          const custom = await hook(text, q, calls); if (custom) return custom;
          if (text.includes("FROM control.postgres_local_identity")) return { rows: [{ shard_id: "shard-0", database_name: "test", role_name: "runtime" }] };
          if (text.includes("FROM pg_prepared_xacts")) return { rows: alive ? [{ owner: "runtime", database: "test" }] : [] };
          if (text.startsWith("COMMIT PREPARED") || text.startsWith("ROLLBACK PREPARED")) alive = false;
          return { rows: [] };
        },
      }),
    });
    return { database, calls };
  };

  assert.throws(() => dingtalkPrepareContext(ctx, plan), /admission is unknown/);
  assert.throws(() => dingtalkPreparedPlan({ ...plan, bindingDigest: "b".repeat(64) }), /invalid/);
  assert.throws(() => dingtalkPrepareContext(ctx, plan, { pathId: path.pathId }), /admission is unknown/);
  await assert.rejects(withDingTalkPreparedPort(mkDriver().database, (p) => p.resolve(ctx, { outcome: "commit" })), /foreign prepared decision/);

  for (const phase of ["identity", "inventory"]) {
    const f = mkDriver((t) => { if (t.includes(phase === "identity" ? "FROM control.postgres_local_identity" : "FROM pg_prepared_xacts")) throw Object.assign(new Error("Query read timeout"), { code: "ETIMEDOUT" }); });
    const session = f.database.openSession();
    try {
      if (phase === "identity") await assert.rejects(session.transaction(dingtalkPrepareContext(ctx, plan, path), async () => {}), /Query read timeout/);
      else await assert.rejects(withDingTalkPreparedPort({ ...f.database, openSession: () => session }, (p) => p.inspect(ctx, plan)), /Query read timeout/);
      await assert.rejects(session.transaction(ctx, async () => {}), /unusable|closed/);
    } finally { await session.close(); }
    assert.deepEqual([f.calls.at(-1), f.calls.includes("ROLLBACK")], ["end", false]);
  }

  // Session serialization & close waits for in-flight commands.
  let enter, release, invCount = 0;
  const entered = new Promise((r) => { enter = r; }), hold = new Promise((r) => { release = r; });
  const ser = mkDriver(async (t) => { if (t.includes("FROM pg_prepared_xacts") && ++invCount === 1) { enter(); await hold; } });
  const serSess = ser.database.openSession();
  await withDingTalkPreparedPort({ ...ser.database, openSession: () => serSess }, async (port) => {
    const insp = port.inspect(ctx, plan); await entered;
    const a = port.resolve(ctx, dingtalkPreparedDecision(plan, "commit", path));
    const b = port.resolve(ctx, dingtalkPreparedDecision(plan, "commit", path));
    assert.equal(invCount, 1); release();
    assert.deepEqual([await insp, await a, await b], [true, "resolved", "missing"]);
    await serSess.close();
  });
  assert.equal(ser.calls.filter((t) => t.startsWith("COMMIT PREPARED")).length, 1);

  const raceGone = mkDriver((t) => { if (t.startsWith("COMMIT PREPARED")) throw Object.assign(new Error("already resolved"), { code: "42704" }); });
  assert.equal(await withDingTalkPreparedPort(raceGone.database, (p) => p.resolve(ctx, dingtalkPreparedDecision(plan, "commit", path))), "missing");

  const foreign = mkDriver((t) => (t.includes("FROM pg_prepared_xacts") ? { rows: [{ owner: "foreign", database: "test" }] } : undefined));
  await assert.rejects(withDingTalkPreparedPort(foreign.database, (p) => p.resolve(ctx, dingtalkPreparedDecision(plan, "abort", path))), /foreign owner/);
  assert.equal(foreign.calls.some((t) => t.startsWith("ROLLBACK PREPARED")), false);

  let enter2, release2;
  const entered2 = new Promise((r) => { enter2 = r; }), hold2 = new Promise((r) => { release2 = r; });
  const closeFx = mkDriver(async (t) => { if (t.includes("FROM pg_prepared_xacts")) { enter2(); await hold2; } });
  const closeSess = closeFx.database.openSession();
  await withDingTalkPreparedPort({ ...closeFx.database, openSession: () => closeSess }, async (port) => {
    const inspecting = port.inspect(ctx, plan); await entered2;
    let closed = false;
    const closing = closeSess.close().then(() => { closed = true; });
    await assert.rejects(port.resolve(ctx, dingtalkPreparedDecision(plan, "commit", path)), /closed/);
    assert.deepEqual([closed, closeFx.calls.includes("end")], [false, false]);
    release2(); assert.equal(await inspecting, true); await closing;
  });
});
