import assert from "node:assert/strict";
import test from "node:test";
import {
  admissionRetryDelayMs,
  admissionStripe,
  BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS,
  BACKGROUND_ADMISSION_MAINTENANCE_RETRY_MS,
  BACKGROUND_ADMISSION_MIN_RETRY_MS,
  BACKGROUND_PERMIT_LEASE_MS,
  BackgroundAdmission,
  backgroundAdmissionBudget,
} from "../src/postgres-background-admission.ts";
import { RelayPostgresAgentLaunchChannel } from "../src/postgres-agent-launch-channel-do.ts";

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};

function fakeChannelState() {
  const values = new Map();
  const alarms = [];
  const tasks = [];
  return {
    values,
    alarms,
    async flush() {
      while (tasks.length) {
        const batch = tasks.splice(0, tasks.length);
        await Promise.all(batch);
      }
    },
    state: {
      storage: {
        get: async (key) => values.get(key),
        put: async (keyOrEntries, value) => {
          if (typeof keyOrEntries === "string") {
            values.set(keyOrEntries, value);
          } else {
            for (const [k, v] of Object.entries(keyOrEntries)) values.set(k, v);
          }
        },
        delete: async (key) => values.delete(key),
        setAlarm: async (at) => { alarms.push(at); },
        deleteAlarm: async () => { alarms.push(null); },
      },
      waitUntil(promise) { tasks.push(promise); },
    },
  };
}

function sameStripeChannelIds(count, stripes, targetStripe = 0) {
  const ids = [];
  for (let index = 0; ids.length < count; index += 1) {
    const candidate = `norn-branch-channel-${index}`;
    if (admissionStripe(candidate, stripes) === targetStripe) ids.push(candidate);
  }
  return ids;
}

test("a million Channels get the same shard-wide bound", () => {
  const budget = backgroundAdmissionBudget({});
  const stripes = Array.from({ length: budget.stripes },
    () => new BackgroundAdmission(budget.stripeLimit, budget.stripeMaintenanceLimit));
  let granted = 0;
  for (let index = 0; index < 1_000_000; index++) {
    const channelId = `channel-${index}`;
    if (stripes[admissionStripe(channelId, budget.stripes)].acquire(channelId, "interactive", 0).granted) granted++;
  }
  assert.equal(granted, budget.stripes * budget.stripeLimit);
  assert.ok(granted <= 8);
});

test("maintenance passes never take the whole budget from interactive ones", () => {
  const admission = new BackgroundAdmission(2, 1, 30_000);
  assert.equal(admission.acquire("retry-a", "maintenance", 0).granted, true);
  assert.equal(admission.acquire("retry-b", "maintenance", 0).granted, false);
  assert.equal(admission.acquire("summon", "interactive", 0).granted, true);
  assert.equal(admission.acquire("summon-2", "interactive", 0).granted, false);
});

test("a released or lapsed permit admits the next pass, never with an immediate retry", () => {
  const admission = new BackgroundAdmission(1, 1, 30_000);
  assert.equal(admission.acquire("a", "maintenance", 0).granted, true);
  assert.deepEqual(admission.acquire("b", "maintenance", 29_900), { granted: false, retryAfterMs: 500 });
  admission.release("a");
  assert.equal(admission.acquire("b", "maintenance", 29_900).granted, true);
  // A holder lost mid-pass cannot keep its permit past the lease.
  assert.equal(admission.acquire("c", "interactive", 59_900).granted, true);
});

test("a Channel always asks the same stripe, and the budget is bounded", () => {
  assert.equal(admissionStripe("channel-x", 4), admissionStripe("channel-x", 4));
  assert.deepEqual(backgroundAdmissionBudget({}), { stripes: 4, stripeLimit: 2, stripeMaintenanceLimit: 1 });
  assert.deepEqual(backgroundAdmissionBudget({ POSTGRES_BACKGROUND_PASS_LIMIT: "2", POSTGRES_BACKGROUND_ADMISSION_STRIPES: "8" }),
    { stripes: 2, stripeLimit: 1, stripeMaintenanceLimit: 1 });
  assert.equal(backgroundAdmissionBudget({ POSTGRES_BACKGROUND_PASS_LIMIT: "0" }).stripes, 4);
});

test("fresh crash-recovery leases never force refused passes to sleep 30s; sustained contention backs off to the lease ceiling", () => {
  const admission = new BackgroundAdmission(2, 1, BACKGROUND_PERMIT_LEASE_MS);
  assert.equal(admission.acquire("program", "interactive", 0).granted, true);
  assert.equal(admission.acquire("alpha", "interactive", 10).granted, true);
  assert.deepEqual(admission.acquire("beta", "interactive", 20), {
    granted: false,
    retryAfterMs: BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS,
  });
  assert.deepEqual(admission.acquire("maint", "maintenance", 20), {
    granted: false,
    retryAfterMs: BACKGROUND_ADMISSION_MAINTENANCE_RETRY_MS,
  });

  // Count how many retries fire strictly within a 30s full-stripe window under
  // both minimum (0) and maximum (~1) jitter: single-digit for both lanes.
  const countWithin30s = (retryAfterMs, random) => {
    let elapsed = 0;
    let retries = 0;
    for (let refusal = 1; refusal <= 20; refusal += 1) {
      const delay = admissionRetryDelayMs(retryAfterMs, refusal, random);
      if (elapsed + delay >= BACKGROUND_PERMIT_LEASE_MS) break;
      elapsed += delay;
      retries += 1;
    }
    return retries;
  };
  assert.equal(countWithin30s(BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS, 0), 5);
  assert.equal(countWithin30s(BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS, 0.5), 5);
  assert.equal(countWithin30s(BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS, 0.999), 4);
  assert.equal(countWithin30s(BACKGROUND_ADMISSION_MAINTENANCE_RETRY_MS, 0), 3);
  assert.equal(countWithin30s(BACKGROUND_ADMISSION_MAINTENANCE_RETRY_MS, 0.5), 3);
  assert.equal(countWithin30s(BACKGROUND_ADMISSION_MAINTENANCE_RETRY_MS, 0.999), 3);
  // Sustained refusals cap at the permit lease base (30s..60s with jitter).
  assert.equal(admissionRetryDelayMs(BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS, 10, 0), BACKGROUND_PERMIT_LEASE_MS);
  assert.ok(admissionRetryDelayMs(100, 1, 0) >= BACKGROUND_ADMISSION_MIN_RETRY_MS);
});

test("three Channels waking on the same stripe never exceed stripeLimit and the third retries promptly once a permit frees", async () => {
  const budget = backgroundAdmissionBudget({});
  assert.equal(budget.stripeLimit, 2);
  const [programId, alphaId, betaId] = sameStripeChannelIds(3, budget.stripes, 0);
  const stripe = new BackgroundAdmission(budget.stripeLimit, budget.stripeMaintenanceLimit, BACKGROUND_PERMIT_LEASE_MS);

  let activePermits = 0;
  let maxActivePermits = 0;
  let activePasses = 0;
  let maxActivePasses = 0;
  const acquiredLanes = [];
  const stub = {
    async acquire(holder, lane) {
      const decision = stripe.acquire(holder, lane);
      if (decision.granted) {
        activePermits += 1;
        maxActivePermits = Math.max(maxActivePermits, activePermits);
        acquiredLanes.push({ holder, lane });
        assert.ok(activePermits <= budget.stripeLimit, `stripe held ${activePermits} > ${budget.stripeLimit}`);
      }
      return decision;
    },
    async release(holder) {
      stripe.release(holder);
      activePermits -= 1;
      assert.ok(activePermits >= 0);
    },
  };
  const env = {
    RELAY_POSTGRES_SHARD_ID: "shard-0",
    RELAY_POSTGRES_BACKGROUND_ADMISSION: {
      idFromName: (name) => name,
      get: () => stub,
    },
  };

  const started = new Map();
  const gates = new Map();
  const ranSteps = new Map();
  const makeChannel = (channelId) => {
    const startedGate = deferred();
    const releaseGate = deferred();
    started.set(channelId, startedGate);
    gates.set(channelId, releaseGate);
    const fake = fakeChannelState();
    const channel = Object.create(RelayPostgresAgentLaunchChannel.prototype);
    channel.state = fake.state;
    channel.env = env;
    channel.readFailures = 0;
    channel.admissionRefusals = 0;
    channel.service = {
      nextDue: async () => ({}),
      runChannel: async (_route, plan) => {
        activePasses += 1;
        maxActivePasses = Math.max(maxActivePasses, activePasses);
        assert.ok(activePasses <= budget.stripeLimit, `concurrent passes ${activePasses} > ${budget.stripeLimit}`);
        ranSteps.set(channelId, plan.steps ? [...plan.steps] : null);
        startedGate.resolve();
        try {
          await releaseGate.promise;
          return 1;
        } finally {
          activePasses -= 1;
        }
      },
    };
    channel.lanes = channel.buildLanes();
    return { channel, fake };
  };

  const program = makeChannel(programId);
  const alpha = makeChannel(alphaId);
  const beta = makeChannel(betaId);

  const wake = (channel, channelId) => channel.fetch(new Request("https://agent-launch.internal/wake", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ channelId, work: ["norn"] }),
  }));

  // Program and alpha take both permits on the shared stripe.
  assert.equal((await wake(program.channel, programId)).status, 200);
  await started.get(programId).promise;
  assert.equal((await wake(alpha.channel, alphaId)).status, 200);
  await started.get(alphaId).promise;
  assert.equal(activePermits, 2);
  assert.equal(activePasses, 2);

  // Beta lands on the same stripe while both permits are held: refused, never bypasses admission,
  // preserves its interactive wake, and schedules a prompt retry (< 1.5s, never 30-60s).
  const beforeBetaWake = Date.now();
  assert.equal((await wake(beta.channel, betaId)).status, 200);
  await beta.fake.flush();
  assert.equal(ranSteps.has(betaId), false, "beta must not bypass stripeLimit");
  assert.deepEqual(beta.fake.values.get("wake"), { all: false, named: ["norn"] });
  const firstRetryAt = beta.fake.alarms.at(-1);
  assert.equal(typeof firstRetryAt, "number");
  const firstDelay = firstRetryAt - beforeBetaWake;
  assert.ok(firstDelay >= BACKGROUND_ADMISSION_MIN_RETRY_MS - 20 && firstDelay < 2_000,
    `expected prompt retry within 500..2000ms, got ${firstDelay}ms`);

  // A second retry while the stripe is still full stays refused and backs off further.
  const beforeSecondRetry = Date.now();
  await beta.channel.alarm();
  await beta.fake.flush();
  assert.equal(ranSteps.has(betaId), false);
  const secondDelay = beta.fake.alarms.at(-1) - beforeSecondRetry;
  assert.ok(secondDelay >= BACKGROUND_ADMISSION_INTERACTIVE_RETRY_MS * 2 - 20 && secondDelay < 3_000,
    `expected backed-off retry within 1000..3000ms, got ${secondDelay}ms`);

  // Once program finishes and releases its permit, beta's alarm immediately acquires it as interactive.
  gates.get(programId).resolve();
  await program.fake.flush();
  assert.equal(activePermits, 1);

  const betaAlarm = beta.channel.alarm();
  await started.get(betaId).promise;
  assert.deepEqual(ranSteps.get(betaId), ["norn"]);
  assert.equal(acquiredLanes.at(-1).lane, "interactive");

  gates.get(alphaId).resolve();
  gates.get(betaId).resolve();
  await Promise.all([alpha.fake.flush(), betaAlarm, beta.fake.flush()]);

  assert.equal(activePermits, 0);
  assert.equal(activePasses, 0);
  assert.equal(maxActivePermits, budget.stripeLimit);
  assert.equal(maxActivePasses, budget.stripeLimit);
});
