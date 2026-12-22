import assert from "node:assert/strict";
import test from "node:test";
import {
  POSTGRES_OBSERVABILITY_SCHEMA, postgresDatabaseObservers, recordPostgresQueryObservation,
  recordPostgresReadinessSummary, recordPostgresSessionObservation, SESSION_SEGMENTS,
} from "../src/postgres-observability.ts";
import {
  POSTGRES_COORDINATION_OBSERVABILITY_SCHEMA, recordAgentLaunchCoordinator,
  recordChannelReservationCleanup, recordMessageCoordination,
} from "../src/postgres-coordination-observability.ts";
import {
  admissionRetryDelayMs, admissionStripe, BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS,
  BACKGROUND_ADMISSION_MAINTENANCE_RETRY_MS, BACKGROUND_ADMISSION_MIN_RETRY_MS,
  BACKGROUND_PERMIT_LEASE_MS, BackgroundAdmission, backgroundAdmissionBudget,
} from "../src/postgres-background-admission.ts";
import { RelayPostgresAgentLaunchChannel } from "../src/postgres-agent-launch-channel-do.ts";

function sink(overrides = {}) {
  const written = [];
  return {
    written,
    env: {
      RELAY_AUTHORITY_OBSERVABILITY_ENABLED: "true",
      RELAY_AUTHORITY_OBSERVABILITY_AE: { writeDataPoint: (p) => written.push(p) },
      CF_VERSION_METADATA: { id: "version-1" },
      ...overrides,
    },
  };
}

test("PostgreSQL query, breaker, session, readiness, and coordination observability enforce fixed privacy-safe slots and thinning", () => {
  // Query telemetry & hostile dimension clamping.
  const { env, written } = sink();
  recordPostgresQueryObservation(env, {
    requestId: "must-not-be-written", operation: "postgres.readiness", queryName: "postgres_health_v1",
    shardId: "shard-0", durationMs: 1_234, rowCount: 1, resultBytes: 2_048, outcome: "ok", slow: true,
  });
  assert.deepEqual(written[0], {
    indexes: [POSTGRES_OBSERVABILITY_SCHEMA],
    blobs: ["query", "postgres.readiness", "postgres_health_v1", "shard-0", "ok", "none", "version-1", "cache_disabled", "postgres_health_v1", "slow", "postgres.readiness"],
    doubles: [1_234, 1, 1, 1, 2_048],
  });
  recordPostgresQueryObservation(env, {
    requestId: "r", operation: "secret-op", queryName: "SELECT password", shardId: "c@example.com",
    durationMs: Infinity, rowCount: -10, resultBytes: NaN, outcome: "unexpected", slow: false, errorCode: "password=secret",
  });
  assert.deepEqual(written[1].blobs, ["query", "other", "other", "other", "error", "DATABASE_ERROR", "version-1", "cache_disabled", "other", "error", "other"]);
  assert.deepEqual(written[1].doubles, [0, 0, 0, 1, 0]);
  assert.equal(JSON.stringify(written).includes("must-not-be-written"), false);

  // Client timeout vs SQLSTATE + breaker refusal diagnostics.
  const bSink = sink();
  for (const errorCode of ["QUERY_READ_TIMEOUT", "57014"]) {
    recordPostgresQueryObservation(bSink.env, { requestId: "p", operation: "channel-catalog.page", queryName: "channel_catalog_page_flat_all_v9", shardId: "shard-0", durationMs: 5_000, rowCount: 0, outcome: "error", slow: true, errorCode });
  }
  assert.deepEqual(bSink.written.map((p) => p.blobs[5]), ["QUERY_READ_TIMEOUT", "57014"]);

  const brkPoint = {
    requestId: "private", operation: "app.sentry-event.claim", queryName: "database_phase_pool_checkout_v1", shardId: "shard-0",
    durationMs: 0, rowCount: 0, resultBytes: 0, outcome: "error", slow: false, errorCode: "database_circuit_open",
    connectivity: { state: "half_open", failureCode: "QUERY_READ_TIMEOUT", failureOperation: "app.googlechat.cleanup", failureQuery: "database_phase_begin_v1", failureCount: 5, failureAgeMs: 6_000, retryAfterMs: 1_000 },
  };
  recordPostgresQueryObservation(bSink.env, brkPoint);
  assert.deepEqual(bSink.written.at(-1).blobs.slice(10), ["app.sentry-event.claim", "half_open", "QUERY_READ_TIMEOUT", "app.googlechat.cleanup", "database_phase_begin_v1"]);
  assert.deepEqual(bSink.written.at(-1).doubles, [0, 0, 0, 1, 0, 1_000, 6_000, 5]);
  recordPostgresQueryObservation(bSink.env, { ...brkPoint, connectivity: { state: "private", failureCode: "password=s", failureOperation: "p@e.com", failureQuery: "SELECT pw", failureCount: -1, failureAgeMs: NaN, retryAfterMs: Infinity } });
  assert.deepEqual(bSink.written.at(-1).blobs.slice(11), ["other", "DATABASE_ERROR", "other", "other"]);
  assert.equal(JSON.stringify(bSink.written).includes("private"), false);

  // Hot-path stages & non-hot-path family grouping.
  const hotSink = sink();
  const hotCases = [
    ["channel-catalog.page", "channel_catalog_page_tree_all_v7", "postgres.catalog", "catalog.sql"],
    ["channel-catalog.resolve", "channel_catalog_resolve_v6", "postgres.resolve", "resolve.sql"],
    ["message.history", "message_history_page_v1", "postgres.history", "history.sql"],
    ["message.append", "database_phase_commit_v1", "postgres.message", "phase.commit"],
    ["channel.direct-find", "channel_direct_find_v1", "postgres.direct", "direct.sql"],
    ["account-deletion.pending", "database_phase_begin_v1", "postgres.account-deletion", "phase.begin"],
    ["channel-purge.pending", "channel_purge_pending_v1", "postgres.channel-purge", "sql"],
    ["account-deletion.claim", "account_deletion_claim_v1", "postgres.account-deletion", "sql"],
    ["auth.account-revocation", "database_phase_pool_checkout_v1", "postgres.auth", "phase.pool_checkout"],
    ["auth.account-revocation", "account_identity_revoked_v1", "postgres.auth", "sql"],
    ["runtime.summon_prepare_resolved_batch_v2", "runtime_summon_v2_profiles_exact_v2", "postgres.launch", "launch_resolve"],
    ["runtime.summon_prepare_resolved_batch_v2", "runtime_summon_v2_runs_v1", "postgres.launch", "launch_prepare"],
    ["launch.directory-publish-many", "entity_space_route_publish_many_v1", "postgres.launch", "directory_publish"],
    ["machine-control.issue_batch", "machine_control_issue_batch_v2", "postgres.machine", "command_issue"],
  ];
  for (const [operation, queryName] of hotCases) recordPostgresQueryObservation(hotSink.env, { requestId: "p", operation, queryName, shardId: "shard-0", durationMs: 2, rowCount: 0, outcome: "error", slow: false, errorCode: "40001" });
  assert.deepEqual(hotSink.written.map((p) => p.blobs.slice(1, 6)), hotCases.map((c) => [c[2], c[3], "shard-0", "error", "40001"]));

  const famSink = sink();
  for (const operation of ["space.create", "registration.launch.channel", "space-secret.request-status", "norn.channel-work", "not-a-family.read"]) {
    recordPostgresQueryObservation(famSink.env, { requestId: "p", operation, queryName: "space_create_v3", shardId: "shard-0", durationMs: 3, rowCount: 1, outcome: "error", slow: false, errorCode: "CONNECTION_TERMINATED" });
  }
  assert.deepEqual(famSink.written.map((p) => p.blobs.slice(1, 3)), [["postgres.space", "sql"], ["postgres.registration", "sql"], ["postgres.space-secret", "sql"], ["postgres.norn", "sql"], ["other", "other"]]);

  // Query thinning & session telemetry (segments, nested transaction, rollback thinning, databaseObservers).
  const qPt = { requestId: "r", operation: "message.append", queryName: "message_append_v1", shardId: "shard-0", durationMs: 3, rowCount: 1, resultBytes: 40, outcome: "ok", slow: false };
  const allS = sink({ POSTGRES_QUERY_OBSERVABILITY_SAMPLE_RATE: "1" });
  recordPostgresQueryObservation(allS.env, qPt);
  assert.deepEqual(allS.written[0].doubles.slice(3), [1, 40]);
  const thinS = sink({ POSTGRES_QUERY_OBSERVABILITY_SAMPLE_RATE: "10000" });
  for (let i = 0; i < 200; i += 1) recordPostgresQueryObservation(thinS.env, qPt);
  assert.ok(thinS.written.length < 5);
  recordPostgresQueryObservation(thinS.env, { ...qPt, slow: true });
  recordPostgresQueryObservation(thinS.env, { ...qPt, outcome: "error", errorCode: "57014" });
  assert.deepEqual(thinS.written.slice(-2).map((k) => [k.blobs[9], k.doubles[3]]), [["slow", 1], ["error", 1]]);

  const sessS = sink({ POSTGRES_SESSION_OBSERVABILITY_SAMPLE_RATE: "10000" });
  const summary = { operation: "channel-catalog.page", shardId: "shard-0", outcome: "ok", wallMs: 812, queueMs: 1, checkoutMs: 2, firstStatementMs: 600, beginMs: 600, sqlMs: 190, sqlMaxMs: 150, commitMs: 6, rollbackMs: 0, roundTrips: 6, transactions: 1, queries: 3, rows: 40, resultBytes: 96_512, requestId: "no-leak" };
  recordPostgresSessionObservation(sessS.env, summary);
  assert.deepEqual(sessS.written[0].doubles, [812, 40, 1, 1, ...SESSION_SEGMENTS.map((f) => summary[f])]);
  recordPostgresSessionObservation(sessS.env, { ...summary, wallMs: 20, nestedIn: "registration.launch.commit" });
  assert.deepEqual(sessS.written[1].blobs.slice(9), ["nested", "channel-catalog.page", "registration.launch.commit"]);
  recordPostgresSessionObservation(sessS.env, { ...summary, wallMs: 20, outcome: "error", errorCode: "CONNECTION_TERMINATED", roundTrips: -1 });
  assert.equal(sessS.written[2].doubles[12], 0);
  const rbBefore = sessS.written.length;
  for (let i = 0; i < 200; i += 1) recordPostgresSessionObservation(sessS.env, { ...summary, wallMs: 20, outcome: "rollback" });
  assert.ok(sessS.written.length - rbBefore < 5);

  const obsS = sink({ POSTGRES_QUERY_OBSERVABILITY_SAMPLE_RATE: "1" });
  const obs = postgresDatabaseObservers(obsS.env);
  obs.observer({ requestId: "r", operation: "account-deletion.pending", queryName: "account_deletion_pending_v1", shardId: "shard-0", durationMs: 1, rowCount: 1, outcome: "ok", slow: false });
  obs.sessionObserver({ operation: "auth.account-revocation", shardId: "shard-0", outcome: "error", errorCode: "CONNECT_TIMEOUT", wallMs: 3_000, queueMs: 0, checkoutMs: 3_000, firstStatementMs: 0, beginMs: 0, sqlMs: 0, sqlMaxMs: 0, commitMs: 0, rollbackMs: 0, roundTrips: 0, transactions: 0, queries: 0, rows: 0 });
  assert.deepEqual(obsS.written.map((p) => p.blobs[0]), ["query", "session"]);
  assert.doesNotThrow(() => postgresDatabaseObservers({}).observer({ requestId: "r", operation: "space.get", queryName: "space_get_v1", shardId: "shard-0", durationMs: 1, rowCount: 1, outcome: "error", slow: false }));

  // Readiness summary & coordination observability.
  const coordS = sink({ POSTGRES_COORDINATION_OBSERVABILITY_SAMPLE_RATE: "1" });
  recordPostgresReadinessSummary({ env: coordS.env, shardId: "shard-0", outcome: "error", durationMs: 17, errorCode: "ECONNRESET" });
  assert.equal(coordS.written[0].blobs[5], "ECONNRESET");
  assert.doesNotThrow(() => recordPostgresReadinessSummary({ env: sink({ RELAY_AUTHORITY_OBSERVABILITY_AE: { writeDataPoint: () => { throw new Error("down"); } } }).env, shardId: "shard-0", outcome: "ok", durationMs: 1 }));
  assert.equal(recordMessageCoordination({ env: coordS.env, outcome: "ok", durations: { routeMs: 1, prepareMs: 2, reserveMs: 3, encodeMs: 4, appendMs: 5, confirmMs: 6, totalMs: 21 } }), true);
  assert.deepEqual(coordS.written[1], { indexes: [POSTGRES_COORDINATION_OBSERVABILITY_SCHEMA], blobs: ["message_append", "ok", "NONE", "version-1", "sampled"], doubles: [1, 2, 3, 4, 5, 6, 21, 1] });
  recordChannelReservationCleanup({ env: coordS.env, outcome: "ok", deleted: 256, remaining: 3, oldestAgeMs: 42, durationMs: 5 });
  recordAgentLaunchCoordinator({ env: coordS.env, outcome: "ok", preparedToWakeMs: 11, wakeToClaimMs: 12, claimBatchSize: 3, eligibleCount: 4, oldestEligibleAgeMs: 13, maintainMs: 14 });
  assert.equal(coordS.written[2].blobs[0], "channel_reservation_cleanup");
  assert.deepEqual(coordS.written[3].doubles, [11, 12, 3, 4, 13, 14, 1]);
  const errCoord = sink({ POSTGRES_COORDINATION_OBSERVABILITY_SAMPLE_RATE: "10000" });
  recordMessageCoordination({ env: errCoord.env, outcome: "error", errorCode: "secret=password", durations: { routeMs: 1, prepareMs: NaN, reserveMs: 0, encodeMs: 0, appendMs: 7, confirmMs: 0, totalMs: 8 } });
  assert.deepEqual(errCoord.written[0].blobs, ["message_append", "error", "NONE", "version-1", "error"]);
  assert.deepEqual(errCoord.written[0].doubles, [1, 0, 0, 0, 7, 0, 8, 1]);
});

test("BackgroundAdmission enforces shard-wide stripe bounds, lane reservations, lease backoff, and Channel DO retry scheduling", async () => {
  const budget = backgroundAdmissionBudget({});
  assert.deepEqual(budget, { stripes: 4, stripeLimit: 2, stripeMaintenanceLimit: 1 });
  assert.deepEqual(backgroundAdmissionBudget({ POSTGRES_BACKGROUND_PASS_LIMIT: "2", POSTGRES_BACKGROUND_ADMISSION_STRIPES: "8" }), { stripes: 2, stripeLimit: 1, stripeMaintenanceLimit: 1 });
  assert.equal(backgroundAdmissionBudget({ POSTGRES_BACKGROUND_PASS_LIMIT: "0" }).stripes, 4);
  assert.equal(admissionStripe("channel-x", 4), admissionStripe("channel-x", 4));

  // Shard-wide bound across 100k channels, lane reservation, release/lapse, and 30s retry ceiling.
  const stripes = Array.from({ length: budget.stripes }, () => new BackgroundAdmission(budget.stripeLimit, budget.stripeMaintenanceLimit));
  let granted = 0;
  for (let i = 0; i < 100_000; i += 1) {
    if (stripes[admissionStripe(`channel-${i}`, budget.stripes)].acquire(`channel-${i}`, "interactive", 0).granted) granted += 1;
  }
  assert.equal(granted, budget.stripes * budget.stripeLimit);

  const adm = new BackgroundAdmission(2, 1, BACKGROUND_PERMIT_LEASE_MS);
  assert.equal(adm.acquire("m1", "maintenance", 0).granted, true);
  assert.equal(adm.acquire("m2", "maintenance", 0).granted, false);
  assert.equal(adm.acquire("i1", "interactive", 0).granted, true);
  assert.deepEqual(adm.acquire("i2", "interactive", 20), { granted: false, retryAfterMs: BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS });
  assert.deepEqual(adm.acquire("m3", "maintenance", 20), { granted: false, retryAfterMs: BACKGROUND_ADMISSION_MAINTENANCE_RETRY_MS });
  adm.release("m1");
  assert.equal(adm.acquire("m4", "maintenance", 29_900).granted, true);
  assert.equal(adm.acquire("i3", "interactive", 60_000).granted, true);

  const countWithin30s = (baseMs, rand) => {
    let elapsed = 0; let n = 0;
    for (let r = 1; r <= 20; r += 1) { const d = admissionRetryDelayMs(baseMs, r, rand); if (elapsed + d >= BACKGROUND_PERMIT_LEASE_MS) break; elapsed += d; n += 1; }
    return n;
  };
  assert.deepEqual([countWithin30s(BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS, 0), countWithin30s(BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS, 0.999), countWithin30s(BACKGROUND_ADMISSION_MAINTENANCE_RETRY_MS, 0)], [5, 4, 3]);
  assert.equal(admissionRetryDelayMs(BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS, 10, 0), BACKGROUND_PERMIT_LEASE_MS);
  assert.ok(admissionRetryDelayMs(100, 1, 0) >= BACKGROUND_ADMISSION_MIN_RETRY_MS);

  // Three Channels waking on same stripe respect stripeLimit and third retries promptly once a permit frees.
  const sameStripe = [];
  for (let i = 0; sameStripe.length < 3; i += 1) if (admissionStripe(`norn-branch-${i}`, budget.stripes) === 0) sameStripe.push(`norn-branch-${i}`);
  const [programId, alphaId, betaId] = sameStripe;
  const stripe = new BackgroundAdmission(budget.stripeLimit, budget.stripeMaintenanceLimit, BACKGROUND_PERMIT_LEASE_MS);
  let activePermits = 0; let maxActivePermits = 0; let activePasses = 0; let maxActivePasses = 0;
  const acquiredLanes = [];
  const env = {
    RELAY_POSTGRES_SHARD_ID: "shard-0",
    RELAY_POSTGRES_BACKGROUND_ADMISSION: {
      idFromName: (n) => n,
      get: () => ({
        async acquire(h, l) { const d = stripe.acquire(h, l); if (d.granted) { activePermits += 1; maxActivePermits = Math.max(maxActivePermits, activePermits); acquiredLanes.push({ h, l }); } return d; },
        async release(h) { stripe.release(h); activePermits -= 1; },
      }),
    },
  };
  const deferred = () => { let resolve; const promise = new Promise((d) => { resolve = d; }); return { promise, resolve }; };
  const started = new Map(); const gates = new Map(); const ranSteps = new Map();
  const makeChannel = (channelId) => {
    const sg = deferred(); const rg = deferred(); started.set(channelId, sg); gates.set(channelId, rg);
    const values = new Map(); const alarms = []; const tasks = [];
    const flush = async () => { while (tasks.length) await Promise.all(tasks.splice(0, tasks.length)); };
    const ch = Object.create(RelayPostgresAgentLaunchChannel.prototype);
    ch.state = {
      storage: {
        get: async (k) => values.get(k),
        put: async (k, v) => { if (typeof k === "string") values.set(k, v); else for (const [ek, ev] of Object.entries(k)) values.set(ek, ev); },
        delete: async (k) => values.delete(k),
        setAlarm: async (at) => { alarms.push(at); },
        deleteAlarm: async () => { alarms.push(null); },
      },
      waitUntil: (p) => tasks.push(p),
    };
    ch.env = env; ch.readFailures = 0; ch.admissionRefusals = 0;
    ch.service = {
      nextDue: async () => ({}),
      runChannel: async (_r, plan) => {
        activePasses += 1; maxActivePasses = Math.max(maxActivePasses, activePasses);
        ranSteps.set(channelId, plan.steps ? [...plan.steps] : null);
        sg.resolve();
        try { await rg.promise; return 1; } finally { activePasses -= 1; }
      },
    };
    ch.lanes = ch.buildLanes();
    return { ch, values, alarms, flush };
  };
  const [program, alpha, beta] = [makeChannel(programId), makeChannel(alphaId), makeChannel(betaId)];
  const wake = (c, id) => c.ch.fetch(new Request("https://agent-launch.internal/wake", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ channelId: id, work: ["norn"] }) }));

  await wake(program, programId); await started.get(programId).promise;
  await wake(alpha, alphaId); await started.get(alphaId).promise;
  const t0 = Date.now();
  await wake(beta, betaId); await beta.flush();
  assert.equal(ranSteps.has(betaId), false);
  assert.deepEqual(beta.values.get("wake"), { all: false, named: ["norn"] });
  const d1 = beta.alarms.at(-1) - t0;
  assert.ok(d1 >= BACKGROUND_ADMISSION_MIN_RETRY_MS - 20 && d1 < 2_000);

  const t1 = Date.now();
  await beta.ch.alarm(); await beta.flush();
  const d2 = beta.alarms.at(-1) - t1;
  assert.ok(d2 >= BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS * 2 - 20 && d2 < 3_000);

  gates.get(programId).resolve(); await program.flush();
  const betaAlarm = beta.ch.alarm(); await started.get(betaId).promise;
  assert.deepEqual([ranSteps.get(betaId), acquiredLanes.at(-1).l], [["norn"], "interactive"]);
  gates.get(alphaId).resolve(); gates.get(betaId).resolve();
  await Promise.all([alpha.flush(), betaAlarm, beta.flush()]);
  assert.deepEqual([activePermits, activePasses, maxActivePermits, maxActivePasses], [0, 0, budget.stripeLimit, budget.stripeLimit]);
});
