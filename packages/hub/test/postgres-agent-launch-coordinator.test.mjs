import assert from "node:assert/strict";
import test from "node:test";
import { createDiagnosticDatabase } from "./support/error-reports.mjs";
import {
  channelsWithWork, machineSpawnCommand, nextChannelStepDue, publishClaimedAgentLaunches,
  reconcileEndedRunLaunches, reconcileRunlessLaunches, reconnectWaitUntil,
  RelayPostgresAgentLaunchCoordinatorService,
} from "../src/postgres-agent-launch-coordinator.ts";
import { AgentLaunchCoordinatorLanes } from "../src/postgres-agent-launch-coordinator-lanes.ts";
import { dispatchPreparedAgentLaunches } from "../src/postgres-agent-launch-publish.ts";
import {
  MAX_STALLED_BACKOFF_MS, MIN_RECHECK_MS, alarmAt, effectiveDue, isScheduledStep, mergeWake, nextStalls, stepsToRun, storedWake,
} from "../src/postgres-agent-launch-schedule.ts";
import { AgentLaunchHandoverUnavailable } from "../src/agent-launch-coordinator-wake.ts";

function launch(index, overrides = {}) {
  return {
    launch_id: `launch-${index}`, channel_id: "channel-1", space_id: "space-1", owner_user_id: "owner-1",
    run_id: `run-${index}`, instance_id: `instance-${index}`, execution_key: `execution-${index}`,
    control_id: `control-${index}`, machine_id: "machine-1", hostname: "host-1", state: "prepared",
    spawn_payload_json: { type: "machine_spawn_agent", requestId: `control-${index}`, runId: `run-${index}`, instanceId: `instance-${index}`, executionKey: `execution-${index}` },
    attempt: 0, run_version: 1, instance_version: 1, route_version: 2, route_updated_at: "2026-09-05T00:00:00.000Z",
    placement_epoch: 1, directory_published: false, command_durable_at: null, ...overrides,
  };
}

const pendingIssue = (batch) => ({ daemon: { status: "online" }, commands: batch.map((r) => ({ controlId: r.control_id, status: "pending", createdAt: "2026-09-05T00:00:01Z" })) });
const ISSUE_ONLY = { async readBatch() { throw new Error("unexpected reconcile"); }, async settle() {} };
const claimed = (rows) => rows.map((row) => ({ shard: { shardId: "shard-0", database: {} }, row }));
const deferred = () => { let resolve; const promise = new Promise((d) => { resolve = d; }); return { promise, resolve }; };

async function reconciled(rows, status) {
  const settled = [];
  await publishClaimedAgentLaunches(claimed(rows), {
    async publishDirectory() {}, async issueBatch() { throw new Error("must not reissue"); },
    async readBatch() { return status; },
    async settle(_db, _shardId, settlements) { settled.push(...settlements); },
  });
  return settled;
}

test("coordinator SQL retries, spawn canonicalization, batching, reconciliation, and concurrency caps", async () => {
  // Single-statement reads retry; cleanup writes only replay before COMMIT.
  for (const run of [channelsWithWork, nextChannelStepDue, reconcileEndedRunLaunches, reconcileRunlessLaunches]) {
    const isRead = run === channelsWithWork || run === nextChannelStepDue;
    const clients = [];
    const db = createDiagnosticDatabase({
      connectionString: "postgres://fixture", shardId: "shard-0",
      clientFactory: () => {
        const qs = []; clients.push(qs);
        return { connect: async () => {}, end: async () => {}, async query(i) { qs.push(i.text ?? i); if (clients.length === 1 && typeof i === "object") throw Object.assign(new Error("lost"), { code: "08006" }); return { rows: [] }; } };
      },
    });
    await run(db, "shard-0", "channel", 10);
    assert.equal(clients.length, 2);
    if (isRead) assert.ok(clients.every((qs) => qs.length === 1 && qs[0].includes("single_read.")));
    else assert.ok(!clients[0].includes("COMMIT") && clients[1].at(-1) === "COMMIT");
  }

  // Canonicalization & scoped immutable launch witness + reconnectWaitUntil.
  assert.deepEqual(machineSpawnCommand(launch(1, { spawn_payload_json: { type: "machine_spawn_agent", requestId: "stale", spaceId: "stale", channelId: "stale", runId: "stale", instanceId: "stale", executionKey: "stale", launchId: "stale" } })), {
    type: "machine_spawn_agent", requestId: "control-1", spaceId: "space-1", channelId: "channel-1", runId: "run-1", instanceId: "instance-1", executionKey: "execution-1", launchId: "launch-1",
  });
  const source = { channelId: "channel-1", messageId: "source-1", entityVersion: 1, sequence: 1, bodyHash: "a".repeat(64) };
  const witRow = launch(1, { channel_id: "channel-1", trigger_id: "source-1", initial_source_json: source, spawn_payload_json: { context: { goal: { active: true }, initialMessageSource: { ...source, messageId: "forged" } } } });
  assert.deepEqual(machineSpawnCommand(witRow).context.initialMessageSource, source);
  for (const bad of [null, { ...source, channelId: "foreign" }, { ...source, messageId: "foreign" }]) {
    assert.equal(machineSpawnCommand({ ...witRow, initial_source_json: bad }).context.initialMessageSource, undefined);
  }
  const waitUntil = "2026-09-05T00:05:00.000Z";
  assert.equal(reconnectWaitUntil(launch(1, { machine_reconnect: { controlId: "control-1", waitUntil } })), waitUntil);
  assert.equal(reconnectWaitUntil(launch(1, { control_id: "control-retry", machine_reconnect: { controlId: "control-1", waitUntil } })), undefined);
  assert.equal(reconnectWaitUntil(launch(1, { machine_reconnect: { controlId: "control-1", waitUntil: "soon" } })), undefined);

  // Skip directory when already published; batch 3 same-machine launches; 100-launch batch; 200-route multi-shard bound; concurrency cap 8.
  let dirCalls = 0;
  await publishClaimedAgentLaunches(claimed([launch(1, { directory_published: true }), launch(2, { directory_published: true })]), {
    async publishDirectory() { dirCalls += 1; }, async issueBatch(b) { return pendingIssue(b); }, ...ISSUE_ONLY,
  });
  assert.equal(dirCalls, 0);

  const calls = { dir: [], issue: [], settle: [] };
  await publishClaimedAgentLaunches(claimed([launch(1), launch(2), launch(3)]), {
    async publishDirectory(m) { calls.dir.push(m.length); },
    async issueBatch(b) { calls.issue.push(b.length); return pendingIssue(b); },
    async readBatch() { throw new Error("unexpected"); },
    async settle(_db, _s, st) { calls.settle.push(st.map((i) => i.state)); },
  });
  assert.deepEqual(calls, { dir: [6], issue: [3], settle: [["queued", "queued", "queued"]] });

  let batch100 = 0;
  await publishClaimedAgentLaunches(claimed(Array.from({ length: 100 }, (_, i) => launch(i))), {
    async publishDirectory() {}, async issueBatch(b) { batch100 += 1; assert.equal(b.length, 100); return pendingIssue(b); }, ...ISSUE_ONLY,
  });
  assert.equal(batch100, 1);

  const dirSizes = [];
  await publishClaimedAgentLaunches(Array.from({ length: 200 }, (_, i) => ({ shard: { shardId: i < 100 ? "shard-0" : "shard-1", database: {} }, row: launch(i, { space_id: i < 100 ? "space-0" : "space-1" }) })), {
    async publishDirectory(m) { dirSizes.push(m.length); }, async issueBatch(b) { return pendingIssue(b); }, ...ISSUE_ONLY,
  });
  assert.deepEqual(dirSizes, [200, 200]);

  let active = 0; let maxActive = 0;
  await publishClaimedAgentLaunches(claimed(Array.from({ length: 12 }, (_, i) => launch(i, { machine_id: `m-${i}`, hostname: `h-${i}` }))), {
    async publishDirectory() {},
    async issueBatch(b) { active += 1; maxActive = Math.max(maxActive, active); await new Promise((r) => setTimeout(r, 5)); active -= 1; return pendingIssue(b); },
    ...ISSUE_ONLY,
  });
  assert.equal(maxActive, 8);

  // Durable command reconciliation: per-target failure, expired unclaimed spawn, connected late evidence & fallback connected_at.
  const recRows = [launch(1, { state: "admitted", command_durable_at: "2026-09-05T00:00:01Z" }), launch(2, { state: "queued", command_durable_at: "2026-09-05T00:00:01Z" }), launch(3, { state: "queued", command_durable_at: "2026-09-05T00:00:01Z" })];
  const recSettled = await reconciled(recRows, { daemon: { status: "online" }, commands: recRows.map((r, i) => ({ controlId: r.control_id, status: i === 1 ? "failed" : "completed", createdAt: "2026-09-05T00:00:01.000Z", completedAt: "2026-09-05T00:00:02.000Z", result: i === 1 ? { ok: false, error: "invalid runtime" } : { ok: true, spawnedAt: "2026-09-05T00:00:01.500Z" } })) });
  assert.deepEqual(recSettled.map((i) => i.state), ["spawned", "failed", "spawned"]);

  const expRows = [launch(1, { state: "queued", command_durable_at: "2026-09-05T00:00:01Z" }), launch(2, { state: "queued", command_durable_at: "2026-09-05T00:00:01Z" })];
  const expSettled = await reconciled(expRows, { daemon: { status: "offline" }, commands: expRows.map((r, i) => ({ controlId: r.control_id, status: "queued", createdAt: "2026-09-05T00:00:01.000Z", ...(i === 0 ? { expired: true } : {}) })) });
  assert.deepEqual(expSettled.map((i) => [i.state, i.errorCode ?? null, Boolean(i.daemonOffline)]), [["failed", "machine_reconnect_expired", false], ["queued", null, true]]);

  const lateRow = launch(1, { state: "connected", command_durable_at: "2026-09-05T00:00:01Z" });
  assert.equal((await reconciled([lateRow], { commands: [{ controlId: lateRow.control_id, status: "completed", createdAt: "2026-09-05T00:00:01.000Z", completedAt: "2026-09-05T00:00:03.000Z", result: { ok: true, spawnedAt: "2026-09-05T00:00:02.000Z" } }] }))[0].spawnedAt, "2026-09-05T00:00:02.000Z");

  const connRows = [launch(1, { state: "connected", connected_at: "2026-09-05T00:00:04.000Z" }), launch(2, { state: "connected", connected_at: new Date("2026-09-05T00:00:05.000Z") }), launch(3, { state: "connected", connected_at: "2026-09-05T00:00:06.000Z" })];
  const connSettled = await reconciled(connRows, { delivered: 0, commands: [{ controlId: connRows[1].control_id, status: "pending", createdAt: "2026-09-05T00:00:01.000Z" }, { controlId: connRows[2].control_id, status: "failed", result: { ok: false, error: "gone" } }] });
  assert.deepEqual(connSettled.map((i) => [i.state, i.spawnedAt]), [["spawned", "2026-09-05T00:00:04.000Z"], ["spawned", "2026-09-05T00:00:05.000Z"], ["spawned", "2026-09-05T00:00:06.000Z"]]);
  assert.equal(connSettled[1].commandDurableAt, "2026-09-05T00:00:01.000Z");
});

test("direct launch dispatch, coordinator lanes, bounded steps, and per-kind schedule backoff", async (t) => {
  // Direct launch dispatch: direct publish, fallback on partial/throw, empty skip, 503 handover fail-closed.
  const pubTargets = []; const wakes = []; const invCh = [];
  assert.equal(await dispatchPreparedAgentLaunches({ env: { RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: {} }, channelId: "ch-direct", launchIds: ["launch-1", "launch-2", "launch-1"], shardId: "shard-0" }, {
    async publishDirect(tg) { pubTargets.push(tg); return 2; },
    async wakeCoordinator(_c, tg) { wakes.push(tg); return new Response(null, { status: 204 }); },
    async publishInvocations(_e, ch) { invCh.push(ch); },
  }), "direct");
  assert.deepEqual([pubTargets, wakes, invCh], [[{ channelId: "ch-direct", launchIds: ["launch-1", "launch-2"], shardId: "shard-0" }], [{ channelId: "ch-direct", launchIds: ["launch-1", "launch-2"], shardId: "shard-0", work: [] }], ["ch-direct"]]);

  for (const mode of ["partial", "throw"]) {
    const fw = [];
    assert.equal(await dispatchPreparedAgentLaunches({ env: { RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: {} }, channelId: "ch-fb", launchIds: ["l1", "l2"], shardId: "shard-0" }, {
      async publishDirect() { if (mode === "throw") throw new Error("outage"); return 1; },
      async wakeCoordinator(_c, tg) { fw.push(tg); return new Response(null, { status: 204 }); },
      async publishInvocations() { throw new Error("must not publish"); },
    }), "woken");
    assert.deepEqual(fw[0].work, ["launch"]);
  }
  assert.equal(await dispatchPreparedAgentLaunches({ env: {}, channelId: "ch-empty", launchIds: [] }, { async publishDirect() { throw new Error("unused"); }, async wakeCoordinator() { throw new Error("unused"); } }), "skipped");
  await assert.rejects(dispatchPreparedAgentLaunches({ env: { RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: {} }, channelId: "ch-fail", launchIds: ["l1"] }, {
    async publishDirect() { return 1; }, async wakeCoordinator() { return new Response("unavailable", { status: 503 }); }, async publishInvocations() {},
  }), AgentLaunchHandoverUnavailable);

  // Lanes: merge per-channel wakes, collapse sweeps, release hung pass at deadline, schedule next sweep on error.
  const label = (tg) => tg ? `claim:${tg.channelId}:${tg.launchIds.join(",")}` : "sweep";
  const makeLanes = (ov = () => ({})) => {
    const events = [];
    const instance = new AgentLaunchCoordinatorLanes({ claim: async (tg) => { events.push(label(tg)); return tg ? 1 : 0; }, schedule: async (c) => { events.push(`alarm:${c}`); }, keepAlive: () => {}, ...ov(events) });
    return { events, instance };
  };
  const gate = deferred();
  const l1 = makeLanes((ev) => ({ claim: async (tg) => { ev.push(label(tg)); if (tg?.launchIds.includes("a")) await gate.promise; return 1; } }));
  const drained = l1.instance.claim({ channelId: "c", launchIds: ["a"] });
  void l1.instance.claim({ channelId: "d", launchIds: ["b"] });
  void l1.instance.claim({ channelId: "d", launchIds: ["c"] });
  void l1.instance.claim(); void l1.instance.claim();
  gate.resolve(); await drained;
  assert.deepEqual(l1.events.filter((e) => !e.startsWith("alarm")), ["claim:c:a", "claim:d:b,c", "sweep"]);

  const overruns = [];
  const l2 = makeLanes((ev) => ({ passDeadlineMs: 20, onClaimOverrun: (tg) => overruns.push(tg.channelId), claim: async (tg) => { ev.push(label(tg)); if (tg.channelId === "hung") await new Promise(() => {}); return 1; } }));
  void l2.instance.claim({ channelId: "hung", launchIds: ["a"] });
  await l2.instance.claim({ channelId: "next", launchIds: ["b"] });
  assert.deepEqual(overruns, ["hung"]);

  const errs = [];
  const l3 = makeLanes(() => ({ claim: async () => { throw new Error("postgres unavailable"); }, onClaimError: (e) => errs.push(e.message) }));
  await l3.instance.claim({ channelId: "c", launchIds: ["a"] });
  assert.deepEqual([l3.events, errs], [["alarm:0"], ["postgres unavailable"]]);

  // boundedStep skips overdue step until settled.
  t.mock.method(console, "warn", () => {});
  const service = new RelayPostgresAgentLaunchCoordinatorService({}, 20);
  const hung = deferred(); const stepMs = {};
  await service.boundedStep("reborn", () => hung.promise, stepMs);
  assert.ok(stepMs.reborn >= 15 && stepMs.reborn < 1_000);
  let ran = false;
  await service.boundedStep("reborn", async () => { ran = true; }, stepMs);
  assert.deepEqual([ran, stepMs.reborn], [false, -1]);
  hung.resolve(); await new Promise((r) => setTimeout(r, 0));
  await service.boundedStep("reborn", async () => { ran = true; }, stepMs);
  assert.equal(ran, true);

  // Schedule: independent per-kind backoff, wake accumulation, retired "automation" kind filtering.
  const now = 1_800_000_000_000;
  assert.deepEqual(nextStalls({ now, due: {}, stalls: { registrationStop: { count: 4, retryAt: now } }, ran: undefined }), {});
  assert.equal(alarmAt({}, now), null);
  assert.equal(alarmAt(effectiveDue({ launch: now + 30_000, reborn: now + 90_000 }, {}), now), now + 30_000);
  let stalls = {}; const waits = [];
  for (let p = 0; p < 16; p += 1) { stalls = nextStalls({ now, due: { registrationStop: now - 1 }, stalls, ran: new Set(["registrationStop"]) }); waits.push(stalls.registrationStop.retryAt - now); }
  assert.deepEqual(waits.slice(0, 5), [MIN_RECHECK_MS, 2_000, 4_000, 8_000, 16_000]);
  assert.equal(waits.at(-1), MAX_STALLED_BACKOFF_MS);

  const eff = effectiveDue({ registrationStop: now - 60_000, launch: now }, { registrationStop: { count: 9, retryAt: now + 20 * 60_000 } });
  assert.deepEqual([...stepsToRun(eff, new Set(), now)], ["launch"]);
  assert.equal(alarmAt(eff, now), now + MIN_RECHECK_MS);
  const kept = nextStalls({ now, due: { registrationStop: now - 1, launch: now - 1 }, stalls: { registrationStop: { count: 7, retryAt: now + 600_000 } }, ran: new Set(["launch"]) });
  assert.deepEqual([kept.registrationStop.count, kept.launch.count], [7, 1]);
  assert.deepEqual([...stepsToRun(effectiveDue({ runTerminal: now - 1, reborn: now + 60_000 }, {}), new Set(["registrationStop"]), now)].sort(), ["registrationStop", "runTerminal"]);
  assert.equal(stepsToRun(undefined, new Set(), now), undefined);
  assert.deepEqual(mergeWake(mergeWake(undefined, ["launch"]), ["reborn", "launch"]), { all: false, named: ["launch", "reborn"] });
  assert.deepEqual(mergeWake({ all: false, named: ["launch"] }, undefined), { all: true });
  assert.equal(isScheduledStep("messageSummon"), true);
  assert.equal(isScheduledStep("automation"), false);
  assert.deepEqual(storedWake({ all: false, named: ["launch", "automation"] }), { all: true });
  assert.deepEqual(effectiveDue({ automation: now - 1, launch: now + 60_000 }, { automation: { count: 3, retryAt: now + 5_000 } }), { launch: now + 60_000 });
});
