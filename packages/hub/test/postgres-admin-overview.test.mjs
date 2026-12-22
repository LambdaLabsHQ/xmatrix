import assert from "node:assert/strict";
import test from "node:test";
import { readPostgresAdminOverviewFromFleet } from "../src/postgres-admin-overview.ts";
import { readPostgresAdminOperationsFromFleet } from "../src/postgres-admin-operations.ts";
import { readPostgresAdminSpaceDetailFromFleet } from "../src/postgres-admin-space-detail.ts";
import { readPostgresAdminUserDetailFromFleet } from "../src/postgres-admin-user-detail.ts";
import { withSignups } from "../src/admin-overview-merge.ts";
import { adminActivitySettledThrough } from "../src/postgres-admin-activity-rollup.ts";
import { listAdminAudit, recordAdminAudit } from "../src/admin-audit.ts";
import { ADMIN_CONTENT_COLUMNS, adminQueryDatabase } from "./support/admin-query-database.mjs";

const SETTLED = "2026-08-29";
const NOW_AUG = "2026-08-31T03:00:00.000Z";
const NOW_SEP = "2026-09-30T12:00:00.000Z";
const ZERO_ACTIVITY = { ownMessages: 0, activeSpaces: 0, runsStarted: 0, activeUsers: 0, activeUsers7d: 0, activeUsers30d: 0 };
const OPS_CONTENT_COLUMNS = [
  ...ADMIN_CONTENT_COLUMNS, /\berror_message\b/u, /\bpayload_json\b/u, /\bpayload_digest\b/u,
  /\bprovider_customer_id\b/u, /\bprovider_subscription_id\b/u, /\btoken_hash\b/u, /\bscopes_json\b/u,
  /\brequest_digest\b/u, /\ballocation_json\b/u, /\bnotice_json\b/u, /\blast_error\b(?! IS NOT NULL)/u,
  /\bdisplay_name FROM data\.machine_daemons/u,
];

function overviewDb(results, { settledThrough = SETTLED, seen = [] } = {}) {
  const sections = {
    totals: "postgres_admin_totals_v4", spaces: "postgres_admin_spaces_v3",
    users: "postgres_admin_users_v4", user_days: "postgres_admin_user_days_v1",
    activity: "postgres_admin_activity_v3", storage: "postgres_admin_storage_v2", machines: "postgres_admin_machines_v3",
  };
  const overview = (q) => [{
    settled_through: results.settled_through === undefined ? settledThrough : results.settled_through,
    ...Object.fromEntries(Object.entries(sections).map(([k, name]) => [k, typeof results[name] === "function" ? results[name](q) : results[name] ?? []])),
  }];
  return adminQueryDatabase({
    postgres_admin_overview_state_v1: [{ settled_through: settledThrough }],
    postgres_admin_overview_v3: overview,
    postgres_admin_overview_unrolled_v2: overview,
  }, (q) => seen.push(q));
}

function checkedDb(resultByQuery, { columns = ADMIN_CONTENT_COLUMNS, seen = [] } = {}) {
  return adminQueryDatabase(resultByQuery, (q) => {
    for (const col of columns) assert.doesNotMatch(q.text, col, `${q.name} must not read ${col}`);
    seen.push(q);
  });
}

function totals(overrides = {}) {
  return [{
    spaces: 0, channels: 0, active_channels: 0, messages: 0, messages_last_24h: 0, messages_last_7d: 0,
    human_messages: 0, agent_messages: 0, agent_registrations: 0, runs: 0, active_runs: 0, agent_instances: 0, storage_logical_bytes: 0,
    ...overrides,
  }];
}

function readTwoShards(shard0, shard1) {
  return readPostgresAdminOverviewFromFleet(
    { defaultShardId: "shard-0", physicalShards: [{ shardId: "shard-0", database: shard0 }, { shardId: "shard-1", database: shard1 }] },
    { now: NOW_AUG, spaceLimit: 20, userLimit: 20, activityDays: 14 },
  );
}

test("PostgreSQL admin overview merges shards, enforces calendar days, overflow sentinels, rollup states, active windows, and signups", async () => {
  // Multi-shard merge + single-read global Machines.
  const shard0 = overviewDb({
    postgres_admin_totals_v4: totals({ spaces: 1, channels: 1, active_channels: 1, messages: 1, messages_last_24h: 1, messages_last_7d: 1, human_messages: 1, runs: 1, active_runs: 1, agent_instances: 1, storage_logical_bytes: 100 }),
    postgres_admin_spaces_v3: [{ id: "space-0", name: "Zero", owner_user_id: "user-1", members: 1, channels: 1, active_channels: 1, agent_registrations: 0, messages: 1, messages_last_7d: 1, created_at: "2026-08-30T00:00:00.000Z", last_message_at: "2026-08-30T02:00:00.000Z" }],
    postgres_admin_users_v4: [{ user_id: "user-1", email: null, spaces: 1, owned_spaces: 1, agent_registrations: 0, messages: 1, first_seen_at: "2026-08-29T00:00:00.000Z", last_message_at: "2026-08-30T02:00:00.000Z" }],
    postgres_admin_activity_v3: [{ day: "2026-08-30", messages: 1, human_messages: 1, agent_messages: 0 }],
    postgres_admin_storage_v2: [{ category: "messages", rows: 1, logical_bytes: 100, updated_at: "2026-08-30T02:00:00.000Z" }],
    postgres_admin_machines_v3: [{ owner_user_id: "user-2", email: "two-machine@example.com", machines: 1, online_machines: 1 }, { owner_user_id: "machine-only", email: "machine-only@example.com", machines: 2, online_machines: 0 }],
  });
  const shard1 = overviewDb({
    postgres_admin_totals_v4: totals({ spaces: 1, channels: 1, active_channels: 1, messages: 2, messages_last_24h: 1, messages_last_7d: 2, human_messages: 2, agent_registrations: 1, storage_logical_bytes: 250 }),
    postgres_admin_spaces_v3: [{ id: "space-1", name: "One", owner_user_id: "user-1", members: 2, channels: 1, active_channels: 1, agent_registrations: 1, messages: 2, messages_last_7d: 2, created_at: "2026-08-31T00:00:00.000Z", last_message_at: "2026-08-31T02:00:00.000Z" }],
    postgres_admin_users_v4: [
      { user_id: "user-1", email: null, spaces: 1, owned_spaces: 1, agent_registrations: 1, messages: 1, first_seen_at: "2026-08-30T00:00:00.000Z", last_message_at: "2026-08-31T01:00:00.000Z" },
      { user_id: "user-2", email: "two@example.com", spaces: 1, owned_spaces: 0, agent_registrations: 0, messages: 1, first_seen_at: "2026-08-31T00:00:00.000Z", last_message_at: "2026-08-31T02:00:00.000Z" },
    ],
    postgres_admin_activity_v3: [{ day: "2026-08-30", messages: 1, human_messages: 1, agent_messages: 0 }, { day: "2026-08-31", messages: 1, human_messages: 1, agent_messages: 0 }],
    postgres_admin_storage_v2: [{ category: "messages", rows: 2, logical_bytes: 250, updated_at: "2026-08-31T02:00:00.000Z" }],
  });
  const ov = await readTwoShards(shard0, shard1);
  assert.deepEqual([ov.totals.users, ov.totals.spaces, ov.totals.messages, ov.totals.machines, ov.totals.onlineMachines, ov.totals.storageLogicalBytes], [2, 2, 3, 3, 1, 350]);
  assert.deepEqual(ov.spaces.map((s) => s.id), ["space-1", "space-0"]);
  assert.equal(ov.users.some((u) => u.userId === "machine-only"), false);
  assert.deepEqual(ov.activity, [{ date: "2026-08-30", messages: 2, humanMessages: 2, agentMessages: 0, ...ZERO_ACTIVITY }, { date: "2026-08-31", messages: 1, humanMessages: 1, agentMessages: 0, ...ZERO_ACTIVITY }]);
  assert.deepEqual(ov.storage, [{ category: "messages", rows: 3, logicalBytes: 350, updatedAt: "2026-08-31T02:00:00.000Z" }]);

  // UTC calendar day window + SQL overflow sentinel & metadata-only checks.
  const seen = [];
  const calOv = await readPostgresAdminOverviewFromFleet({
    defaultShardId: "shard-0",
    physicalShards: [{ shardId: "shard-0", database: overviewDb({
      postgres_admin_totals_v4: totals(),
      postgres_admin_activity_v3: Array.from({ length: 14 }, (_, o) => ({ day: new Date(Date.UTC(2026, 7, 18 + o)).toISOString().slice(0, 10), messages: 1, human_messages: 1, agent_messages: 0 })),
    }, { seen }) }],
  }, { now: NOW_AUG, spaceLimit: 20, userLimit: 20, activityDays: 14 });
  const q = seen.find((e) => e.name === "postgres_admin_overview_v3");
  assert.deepEqual(q.values.slice(3, 5), ["2026-08-18", "2026-08-31"]);
  assert.equal(q.values[6], "2026-08-30T00:00:00.000Z");
  assert.match(q.text, /COUNT\(\*\) OVER \(\) AS total_count/u);
  assert.doesNotMatch(q.text, /\b(body|metadata_json|content|preview)\b/u);
  assert.deepEqual([calOv.activity.length, calOv.activity[0].date, calOv.activity.at(-1).date], [14, "2026-08-18", "2026-08-31"]);

  // Fail-closed on overflow, invalid counts, and disappeared rollup state; unrolled fallback before first rollup.
  const input = { now: NOW_AUG, spaceLimit: 20, userLimit: 20, activityDays: 14 };
  for (const [overrides, expected] of [
    [{ postgres_admin_users_v4: [{ total_count: 10_001 }] }, /user bound was reached/u],
    [{ postgres_admin_spaces_v3: Array(22).fill({}) }, /result bound/u],
    [{ postgres_admin_activity_v3: Array(15).fill({}) }, /result bound/u],
    [{ postgres_admin_storage_v2: Array(1001).fill({}) }, /storage-category bound/u],
    [{ postgres_admin_machines_v3: [{ total_count: 10001 }] }, /machine-owner bound/u],
    [{ postgres_admin_user_days_v1: [{ user_id: "u", days: [1], total_count: 10001 }] }, /active-user bound/u],
    [{ postgres_admin_totals_v4: totals({ messages: Number.MAX_SAFE_INTEGER + 1 }) }, /invalid count/u],
    [{ settled_through: null }, /state disappeared/u],
  ]) {
    await assert.rejects(readPostgresAdminOverviewFromFleet({
      defaultShardId: "shard-0", physicalShards: [{ shardId: "shard-0", database: overviewDb({ postgres_admin_totals_v4: totals(), ...overrides }) }],
    }, input), expected);
  }

  const unrolledSeen = [];
  await readPostgresAdminOverviewFromFleet({ defaultShardId: "shard-0", physicalShards: [{ shardId: "shard-0", database: overviewDb({ postgres_admin_totals_v4: totals() }, { settledThrough: null, seen: unrolledSeen }) }] }, input);
  assert.ok(unrolledSeen.some((e) => e.name === "postgres_admin_overview_unrolled_v2"));
  assert.equal(unrolledSeen.some((e) => e.name === "postgres_admin_overview_v3"), false);

  // adminActivitySettledThrough + 1/7/30-day deduplicated active users + withSignups.
  assert.equal(adminActivitySettledThrough(Date.parse("2026-08-31T23:59:59.999Z")), "2026-08-29");
  assert.equal(adminActivitySettledThrough(Date.parse("2026-09-01T00:00:00.000Z")), "2026-08-30");
  const day = (d) => Math.round(Date.parse(`${d}T00:00:00.000Z`) / 86_400_000);
  const emptySeries = () => Array.from({ length: 14 }, (_, o) => ({ day: new Date(Date.UTC(2026, 7, 18 + o)).toISOString().slice(0, 10), messages: 0, human_messages: 0, agent_messages: 0 }));
  const activeOv = await readTwoShards(
    overviewDb({ postgres_admin_totals_v4: totals(), postgres_admin_users_v4: [{ user_id: "both", spaces: 1, owned_spaces: 1, agent_registrations: 0, messages: 2, first_seen_at: "2026-07-01T00:00:00.000Z", last_message_at: null }], postgres_admin_user_days_v1: [{ user_id: "both", days: [day("2026-08-12"), day("2026-08-30")] }], postgres_admin_activity_v3: emptySeries }),
    overviewDb({ postgres_admin_totals_v4: totals(), postgres_admin_user_days_v1: [{ user_id: "both", days: [day("2026-08-30")] }, { user_id: "left-every-space", days: [day("2026-08-31")] }], postgres_admin_activity_v3: emptySeries }),
  );
  const pt = (d) => activeOv.activity.find((e) => e.date === d);
  assert.deepEqual([pt("2026-08-18").activeUsers, pt("2026-08-18").activeUsers7d, pt("2026-08-18").activeUsers30d], [0, 1, 1]);
  assert.deepEqual([pt("2026-08-31").activeUsers, pt("2026-08-31").activeUsers7d, pt("2026-08-31").activeUsers30d], [1, 2, 2]);
  assert.deepEqual(activeOv.users.find((u) => u.userId === "both").activeDays, [day("2026-08-30")]);
  assert.equal(activeOv.totals.users, 2);

  const signupBase = {
    generatedAt: NOW_AUG, activityDays: 2, totals: {}, spaces: [], storage: [],
    activity: [{ date: "2026-08-30", messages: 0, humanMessages: 0, agentMessages: 0 }, { date: "2026-08-31", messages: 0, humanMessages: 0, agentMessages: 0 }],
    users: [{ userId: "a", registeredAt: "2026-08-30T23:59:00.000Z" }, { userId: "b", registeredAt: "2026-08-31T00:01:00.000Z" }, { userId: "c" }],
    userAccess: { registeredUsers: 3 }, truncated: { spaces: false, users: false },
  };
  assert.deepEqual(withSignups(signupBase).activity.map((p) => p.signups), [1, 1]);
  assert.equal(withSignups({ ...signupBase, truncated: { spaces: false, users: true } }).activity[0].signups, undefined);
  assert.equal(withSignups({ ...signupBase, userAccess: undefined }).activity[0].signups, undefined);
});

test("admin operations and Space detail merge shards, enforce metadata-only SQL, and replay once on transient disconnects", async () => {
  const opsDefaults = (ov = {}) => ({
    postgres_admin_operations_machines_v1: [], postgres_admin_operations_machine_statuses_v1: [],
    postgres_admin_operations_harnesses_v1: [], postgres_admin_operations_harness_spaces_v1: [],
    postgres_admin_operations_active_runs_v1: [{ active: 0 }], postgres_admin_operations_run_statuses_v1: [],
    postgres_admin_operations_run_days_v1: [], postgres_admin_operations_subscriptions_v1: [],
    postgres_admin_operations_webhooks_v1: [], postgres_admin_operations_webhook_outcomes_v1: [],
    postgres_admin_operations_paid_calls_v1: [], postgres_admin_operations_machine_agents_v1: [],
    postgres_admin_operations_machine_runs_v1: [], ...ov,
  });
  const seen1 = [];
  const ops = await readPostgresAdminOperationsFromFleet({
    defaultShardId: "shard-0",
    physicalShards: [
      {
        shardId: "shard-0",
        database: checkedDb(opsDefaults({
          postgres_admin_operations_machines_v1: [{ machine_id: "machine-1", owner_user_id: "user-1", owner_email: "one@example.com", status: "online", created_at: "2026-08-01T00:00:00.000Z", updated_at: "2026-09-30T11:00:00.000Z" }],
          postgres_admin_operations_machine_statuses_v1: [{ status: "online", total: 1 }],
          postgres_admin_operations_harnesses_v1: [{ harness: "claude", owner_user_id: "user-1", agents: 2 }],
          postgres_admin_operations_harness_spaces_v1: [{ harness: "claude", spaces: 1 }],
          postgres_admin_operations_active_runs_v1: [{ active: 1 }],
          postgres_admin_operations_run_statuses_v1: [{ status: "failed", total: 1 }, { status: "running", total: 1 }],
          postgres_admin_operations_run_days_v1: [{ day: "2026-09-30", started: 2, failed: 1 }],
          postgres_admin_operations_paid_calls_v1: [{ kind: "jev", status: "settled", outcome: "ok", calls: 3, units: 30, credits: 300 }, { kind: "jev", status: "reserved", outcome: null, calls: 1, units: 10, credits: 100 }],
          postgres_admin_operations_machine_agents_v1: [{ machine_id: "machine-1", total: 2 }],
          postgres_admin_operations_machine_runs_v1: [{ machine_id: "machine-1", total: 1 }],
        }), { columns: OPS_CONTENT_COLUMNS }),
      },
      {
        shardId: "shard-1",
        database: checkedDb(opsDefaults({
          postgres_admin_operations_harnesses_v1: [{ harness: "claude", owner_user_id: "user-1", agents: 1 }, { harness: "codex", owner_user_id: "user-2", agents: 1 }],
          postgres_admin_operations_harness_spaces_v1: [{ harness: "claude", spaces: 1 }, { harness: "codex", spaces: 1 }],
          postgres_admin_operations_run_statuses_v1: [{ status: "failed", total: 2 }],
          postgres_admin_operations_subscriptions_v1: [{ space_id: "space-1", space_name: "One", plan: "pro", status: "past_due", seat_quantity: 3, billing_provider: "stripe", current_period_end: null, cancel_at_period_end: false, grace_until: "2026-10-03T00:00:00.000Z", updated_at: "2026-09-29T00:00:00.000Z" }],
          postgres_admin_operations_paid_calls_v1: [{ kind: "jev", status: "settled", outcome: "rejected", calls: 1, units: 0, credits: 0 }],
          postgres_admin_operations_machine_agents_v1: [{ machine_id: "machine-1", total: 1 }],
        }), { columns: OPS_CONTENT_COLUMNS, seen: seen1 }),
      },
    ],
  }, NOW_SEP);
  assert.equal(seen1.some((q) => q.name === "postgres_admin_operations_machines_v1" || q.name.includes("outbox")), false);
  assert.deepEqual(ops.machines.map(({ machineId, agents, activeRuns }) => ({ machineId, agents, activeRuns })), [{ machineId: "machine-1", agents: 3, activeRuns: 1 }]);
  assert.deepEqual(ops.harnesses, [{ harness: "claude", agents: 3, spaces: 2, owners: 1 }, { harness: "codex", agents: 1, spaces: 1, owners: 1 }]);
  assert.deepEqual(ops.runs.byStatus, { failed: 3, running: 1 });
  assert.deepEqual(ops.outbox, { byStatus: {}, maxAttempts: 0 });
  assert.deepEqual(ops.paidCalls, [{ kind: "jev", calls: 5, byOutcome: { ok: 3, reserved: 1, rejected: 1 }, units: 40, credits: 400 }]);

  // Space detail answers from holder shard, null when absent.
  const spaceDefaults = (ov = {}) => ({
    postgres_admin_space_v1: [],
    postgres_admin_space_totals_v2: [{ members: 2, channels: 3, agents: 1, pages: 4, storage_logical_bytes: 1024, active_invites: 1, pending_join_requests: 0, free_messages: 7, messages: 10, messages_last_7d: 4, messages_last_30d: 8, human_messages: 6, agent_messages: 4, last_message_at: "2026-09-30T10:00:00.000Z" }],
    postgres_admin_space_members_v2: [{ user_id: "user-1", email: "one@example.com", role: "owner", created_at: "2026-08-01T00:00:00.000Z", messages: 5 }, { user_id: "user-2", email: null, role: "member", created_at: "2026-08-02T00:00:00.000Z", messages: 1 }],
    postgres_admin_space_agents_v1: [], postgres_admin_space_connectors_v1: [],
    postgres_admin_space_runs_v1: [{ status: "completed", total: 3, last_at: "2026-09-29T00:00:00.000Z" }],
    postgres_admin_space_billing_v1: [], postgres_admin_space_webhooks_v1: [], postgres_admin_space_paid_calls_v1: [], postgres_admin_space_storage_v1: [],
    postgres_admin_space_activity_v2: [{ day: "2026-09-30", messages: 3, human_messages: 2, agent_messages: 1 }], ...ov,
  });
  const empty = checkedDb({ postgres_admin_space_v1: [] }, { columns: OPS_CONTENT_COLUMNS });
  const holder = checkedDb(spaceDefaults({ postgres_admin_space_v1: [{ space_id: "space-1", name: "One", owner_user_id: "user-1", created_at: "2026-08-01T00:00:00.000Z" }] }), { columns: OPS_CONTENT_COLUMNS });
  const detail = await readPostgresAdminSpaceDetailFromFleet({ physicalShards: [{ shardId: "shard-0", database: empty }, { shardId: "shard-1", database: holder }] }, "space-1", NOW_SEP);
  assert.deepEqual([detail.space.name, detail.space.ownerEmail, detail.totals.storageLogicalBytes, detail.freeMessages, detail.activity.length], ["One", "one@example.com", 1024, 7, 30]);
  assert.equal(await readPostgresAdminSpaceDetailFromFleet({ physicalShards: [{ shardId: "shard-0", database: empty }] }, "absent", NOW_SEP), null);

  // Replay once on fresh session after transient connection drop / timeout.
  let opsAttempts = 0; let mAttempts = 0; let spAttempts = 0;
  const retryOps = checkedDb(opsDefaults({
    postgres_admin_operations_machines_v1: () => { if (++opsAttempts === 1) throw Object.assign(new Error("lost"), { code: "08006" }); return [{ machine_id: "machine-1", owner_user_id: "user-1", owner_email: "one@example.com", status: "online", created_at: "2026-08-01T00:00:00.000Z", updated_at: "2026-09-30T11:00:00.000Z" }]; },
    postgres_admin_operations_machine_agents_v1: () => { if (++mAttempts === 1) throw Object.assign(new Error("Query read timeout"), { code: "QUERY_READ_TIMEOUT" }); return [{ machine_id: "machine-1", total: 2 }]; },
  }), { columns: OPS_CONTENT_COLUMNS });
  const opsRetryRes = await readPostgresAdminOperationsFromFleet({ defaultShardId: "shard-0", physicalShards: [{ shardId: "shard-0", database: retryOps }] }, NOW_SEP);
  assert.deepEqual([opsAttempts, mAttempts, opsRetryRes.machines[0].agents, retryOps.sessionsOpened, retryOps.sessionsClosed], [2, 2, 2, 4, 4]);

  const retrySpace = checkedDb(spaceDefaults({
    postgres_admin_space_v1: () => { if (++spAttempts === 1) throw Object.assign(new Error("Connection terminated unexpectedly"), { code: "CONNECTION_TERMINATED" }); return [{ space_id: "space-1", name: "One", owner_user_id: "user-1", created_at: "2026-08-01T00:00:00.000Z" }]; },
  }), { columns: OPS_CONTENT_COLUMNS });
  assert.equal((await readPostgresAdminSpaceDetailFromFleet({ physicalShards: [{ shardId: "shard-0", database: retrySpace }] }, "space-1", NOW_SEP)).space.name, "One");
  assert.deepEqual([spAttempts, retrySpace.sessionsOpened, retrySpace.sessionsClosed], [2, 2, 2]);
});

test("admin user detail merges shards, skips empty-space message scans, replays transient timeouts, and records metadata-only audit", async () => {
  const userDefaults = (ov = {}) => ({
    postgres_admin_user_spaces_v2: [], postgres_admin_user_agents_v1: [], postgres_admin_user_machines_v1: [],
    postgres_admin_user_connectors_v3: [], postgres_admin_user_runs_v1: [],
    postgres_admin_user_settled_v1: [{ settled_through: "2026-09-28" }],
    postgres_admin_user_messages_v3: [{ total: 0, last_7d: 0, last_30d: 0, last_message_at: null, activity: [] }],
    postgres_admin_user_pages_v1: [{ pages: 0 }], ...ov,
  });
  const seen0 = []; const seen1 = [];
  const uDetail = await readPostgresAdminUserDetailFromFleet({
    defaultShardId: "shard-0",
    physicalShards: [
      {
        shardId: "shard-0",
        database: checkedDb(userDefaults({
          postgres_admin_user_spaces_v2: [{ space_id: "space-0", name: "Zero", role: "owner", owner_user_id: "user-1", joined_at: "2026-08-01T00:00:00.000Z", members: 3, messages: 5, plan: "pro", billing_status: "active", seat_quantity: 3, current_period_end: "2026-10-01T00:00:00.000Z", cancel_at_period_end: false, grace_until: null }],
          postgres_admin_user_machines_v1: [{ machine_id: "machine-1", status: "online", created_at: "2026-08-01T00:00:00.000Z", updated_at: "2026-09-30T11:00:00.000Z" }],
          postgres_admin_user_runs_v1: [{ status: "finished", runs: 4, last_30d: 2, last_run_at: "2026-09-20T00:00:00.000Z" }, { status: "running", runs: 1, last_30d: 1, last_run_at: "2026-09-30T10:00:00.000Z" }],
          postgres_admin_user_messages_v3: [{ total: 5, last_7d: 2, last_30d: 4, last_message_at: "2026-09-29T00:00:00.000Z", activity: [{ day: "2026-09-29", messages: 2 }] }],
          postgres_admin_user_pages_v1: [{ pages: 2 }],
        }), { seen: seen0 }),
      },
      {
        shardId: "shard-1",
        database: checkedDb(userDefaults({
          postgres_admin_user_spaces_v2: [{ space_id: "space-1", name: "One", role: "member", owner_user_id: "user-2", joined_at: "2026-09-01T00:00:00.000Z", members: 2, messages: 1, plan: null, billing_status: null, seat_quantity: null, current_period_end: null, cancel_at_period_end: null, grace_until: null }],
          postgres_admin_user_connectors_v3: [{ space_id: "space-1", provider_id: "github", provider_name: "GitHub", status: "configured", created_at: "2026-09-02T00:00:00.000Z", last_checked_at: null }],
          postgres_admin_user_runs_v1: [{ status: "finished", runs: 1, last_30d: 1, last_run_at: "2026-09-25T00:00:00.000Z" }],
          postgres_admin_user_messages_v3: [{ total: 1, last_7d: 1, last_30d: 1, last_message_at: "2026-09-30T09:00:00.000Z", activity: [{ day: "2026-09-29", messages: 1 }] }],
          postgres_admin_user_pages_v1: [{ pages: 1 }],
        }), { seen: seen1 }),
      },
    ],
  }, "user-1", NOW_SEP);
  assert.equal(seen1.some((q) => q.name === "postgres_admin_user_machines_v1"), false);
  assert.equal(seen0.find((q) => q.name === "postgres_admin_user_messages_v3").values[4], "2026-09-29T00:00:00.000Z");
  assert.deepEqual([uDetail.spaces.length, uDetail.machines.length, uDetail.runs.total, uDetail.messages.total, uDetail.pagesCreated, uDetail.activity.find((p) => p.date === "2026-09-29").messages], [2, 1, 6, 6, 3, 3]);

  // No-space user skips message scan & truncates >100 agents.
  const noSpaceSeen = [];
  const noSpace = await readPostgresAdminUserDetailFromFleet({
    defaultShardId: "shard-0",
    physicalShards: [{ shardId: "shard-0", database: checkedDb(userDefaults({ postgres_admin_user_agents_v1: Array.from({ length: 101 }, (_, i) => ({ space_id: `space-${i}`, machine_id: "m1", harness: "claude", display_name: "claude", created_at: NOW_SEP, updated_at: NOW_SEP })) }), { seen: noSpaceSeen }) }],
  }, "user-1", NOW_SEP);
  assert.equal(noSpaceSeen.some((q) => q.name === "postgres_admin_user_messages_v3"), false);
  assert.deepEqual([noSpace.agents.length, noSpace.truncated], [100, ["agents"]]);

  // Replay once on pre-COMMIT timeout; do not replay permission errors.
  let uAttempts = 0;
  const retryShard = checkedDb(userDefaults({ postgres_admin_user_spaces_v2: () => { if (++uAttempts === 1) throw Object.assign(new Error("Query read timeout"), { code: "QUERY_READ_TIMEOUT" }); return []; } }));
  await readPostgresAdminUserDetailFromFleet({ defaultShardId: "shard-0", physicalShards: [{ shardId: "shard-0", database: retryShard }] }, "user-1", NOW_SEP);
  assert.deepEqual([uAttempts, retryShard.sessionsOpened, retryShard.sessionsClosed], [2, 2, 2]);
  const broken = checkedDb(userDefaults({ postgres_admin_user_spaces_v2: () => { throw Object.assign(new Error("permission denied"), { code: "42501" }); } }));
  await assert.rejects(() => readPostgresAdminUserDetailFromFleet({ defaultShardId: "shard-0", physicalShards: [{ shardId: "shard-0", database: broken }] }, "user-1", NOW_SEP), /permission denied/u);
  assert.deepEqual([broken.sessionsOpened, broken.sessionsClosed], [1, 1]);

  // Admin audit record + list.
  const inserted = [];
  const auditDb = checkedDb({
    admin_audit_record_v1: (q) => { inserted.push(q.values); return []; },
    admin_audit_list_v1: [{ event_id: "event-1", actor_user_id: "admin-1", actor_email: "admin@example.com", action: "user.read", target_kind: "user", target_id: "user-1", created_at: NOW_SEP }],
  });
  await recordAdminAudit({}, { actorUserId: "admin-1", actorEmail: "admin@example.com", action: "user.read", targetKind: "user", targetId: "user-1" }, auditDb);
  assert.deepEqual(inserted[0].slice(1), ["admin-1", "admin@example.com", "user.read", "user", "user-1"]);
  assert.equal((await listAdminAudit({}, 10_000, auditDb))[0].eventId, "event-1");
});
