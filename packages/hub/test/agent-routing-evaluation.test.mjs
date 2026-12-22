import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { ControlError } from "@xmatrix/db";
import { MAX_INPUT_BYTES } from "@xmatrix/decision-model";
import { routingPrerequisiteInputBatches } from "../scripts/agent-routing-prerequisite-input.ts";
import { evaluateRoutingChoices } from "../src/agent-routing-evaluation.ts";
import {
  refreshAgentRoutingQuota,
  scheduleAgentRoutingQuotaRefresh,
} from "../src/agent-routing-quota-refresh.ts";
import { registerAgentRoutingRoutes } from "../src/index-routes-agent-routing.ts";
import { dispatchRegistrationLaunchesAfterMessage } from "../src/registration-launch-dispatch.ts";
import { capturingConsole } from "./support/capturing-console.mjs";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";

const envInput = (count) => ({
  state: { message: "Fix tests" },
  questions: {
    environment: {
      type: "choice",
      instructions: "Select",
      criteria: Object.fromEntries(Array.from({ length: count }, (_, i) => [`candidate_${i}`, JSON.stringify({ harness: "codex", scheduling: { activeRuns: i } })])),
    },
  },
});
const envAnswer = (req, selected) => ({
  answers: {
    environment: {
      choice: selected,
      probabilities: Object.fromEntries(Object.keys(req.questions.environment.criteria).map((k) => [k, k === selected ? 1 : 0])),
    },
  },
});

test("evaluateRoutingChoices validates choices, scores, multi-question tags, budgets, retries, and decision recording", async () => {
  // 100 candidates in one call + succeeded record model.
  const events = [];
  const req100 = envInput(100);
  const evalFn = Object.assign(async (r) => ({ ...envAnswer(r, "candidate_99"), model: "vendor/router-a" }), {
    recordDecision: async (e) => events.push([e.status, e.model]),
  });
  assert.equal((await evaluateRoutingChoices(req100, evalFn)).environment.choice, "candidate_99");
  assert.deepEqual(events, [["started", undefined], ["succeeded", "vendor/router-a"]]);

  // Timeout aborts ignoring evaluators and retries identical choice once; transient gateway failure retries once; non-retryable codes do not.
  const signals = [];
  await assert.rejects(
    evaluateRoutingChoices(envInput(1), async (_r, o) => { signals.push(o.signal); return new Promise(() => {}); }, { budgetMs: 20 }),
    (e) => e.code === "jev_aborted" && e.reason === "timeout",
  );
  assert.equal(signals.length, 2);
  assert.ok(signals.every((s) => s.aborted));

  let attempts = 0;
  assert.equal(
    (await evaluateRoutingChoices(envInput(2), async (r) => {
      if (++attempts === 1) throw Object.assign(new Error("gateway down"), { code: "jev_evaluation_failed" });
      return envAnswer(r, "candidate_1");
    })).environment.choice,
    "candidate_1",
  );
  assert.equal(attempts, 2);

  for (const code of ["jev_auth_failed", "jev_permission_denied", "jev_invalid_input"]) {
    let n = 0;
    await assert.rejects(evaluateRoutingChoices(envInput(2), async () => { n += 1; throw Object.assign(new Error(code), { code }); }));
    assert.equal(n, 1, code);
  }
  let plainCalls = 0;
  await assert.rejects(
    evaluateRoutingChoices(envInput(2), async () => { plainCalls += 1; throw new Error("provider failed"); }),
    (e) => e.code === "jev_evaluation_failed" && e.reason === "provider_error",
  );
  assert.equal(plainCalls, 1);

  // Probabilities kept as given (stray stripped); invalid/missing/unsolicited/budget/oversize rejected.
  const probs = Object.fromEntries(Object.keys(envInput(10).questions.environment.criteria).map((k, i) => [k, i === 3 ? 0.14 : 0.09]));
  const picked = await evaluateRoutingChoices(envInput(10), async () => ({ answers: { environment: { choice: "candidate_0", probabilities: { ...probs, stray: 1 } } } }));
  assert.deepEqual(picked.environment, { choice: "candidate_0", probabilities: probs });
  assert.deepEqual((await evaluateRoutingChoices(envInput(2), async () => ({ answers: { environment: { choice: "candidate_1" } } }))).environment, { choice: "candidate_1", probabilities: {} });

  await assert.rejects(
    evaluateRoutingChoices({ state: { task: "c" }, questions: { browserMode: { type: "choice", instructions: "Pick", criteria: { existing: "E" } } } }, async () => ({ answers: { browserMode: { choice: "invented" } } })),
    (e) => e.code === "invalid_answer" && e.answerFailure?.questionKey === "browserMode" && e.answerFailure?.issue === "choice_not_offered",
  );
  for (const budgetMs of [0, -1, 10001, Number.NaN]) {
    await assert.rejects(evaluateRoutingChoices(envInput(1), async () => assert.fail("no call"), { budgetMs }), /Invalid routing budget/);
  }
  const big = envInput(1); big.questions.environment.criteria.candidate_0 = "x".repeat(65536);
  await assert.rejects(evaluateRoutingChoices(big, async () => assert.fail("no call")), /exceeds limit/);

  // Multi-question tags & score validation.
  const tagReq = {
    state: { message: "Review" },
    questions: {
      model: { type: "choice", instructions: "M", criteria: { m0: "A", m1: "B" } },
      effort: { type: "choice", instructions: "E", criteria: { high: "H", low: "L" } },
    },
  };
  const tagAns = { model: { choice: "m1", probabilities: { m0: 0.1, m1: 0.9 } }, effort: { choice: "high", probabilities: { high: 0.8, low: 0.2 } } };
  assert.deepEqual(await evaluateRoutingChoices(tagReq, async () => ({ answers: tagAns })), tagAns);
  await assert.rejects(evaluateRoutingChoices(tagReq, async () => ({ answers: { ...tagAns, machine: { choice: "x" } } })), { code: "invalid_answer" });
  await assert.rejects(evaluateRoutingChoices({ ...tagReq, questions: { ...tagReq.questions, model: { ...tagReq.questions.model, criteria: {} } } }, async () => assert.fail("no call")), /Invalid routing question/);

  const scoreReq = { state: { message: "Fix" }, questions: { fit: { type: "score", instructions: "Rate", criteria: ["no", "ok", "good", "asked"] } } };
  assert.deepEqual((await evaluateRoutingChoices(scoreReq, async () => ({ answers: { fit: { score: 2.2, probabilities: { 1: 0.1, 2: 0.6, 3: 0.3, extra: 1 } } } }))).fit, { score: 2.2, probabilities: { 1: 0.1, 2: 0.6, 3: 0.3 } });
  for (const score of [-1, 3.5, Number.NaN, "2"]) {
    await assert.rejects(evaluateRoutingChoices(scoreReq, async () => ({ answers: { fit: { score } } })), (e) => e.answerFailure?.issue === "score_invalid");
  }
});

test("prerequisite input batching, quota refresh probing, dispatch scheduling, HUB-ER reporting, and retired 410 routes", async (t) => {
  // Prerequisite UTF-8 batching preserves all 100 candidates and rejects oversized/malformed/>100.
  const preq = (n) => ({
    state: { task: "Fix", requirements: { model: "m", requiredCapabilities: [] } },
    questions: {
      environment: {
        type: "choice", instructions: "Select",
        criteria: { abstain: "None", ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`candidate_${i}`, JSON.stringify({ harness: "codex", fits: "普通编码环境".repeat(40), capabilities: [], scheduling: { quota: 90 } })])) },
      },
    },
  });
  const batches = routingPrerequisiteInputBatches(preq(100));
  assert.ok(batches.length > 1);
  const handles = [];
  for (const b of batches) {
    assert.ok(Buffer.byteLength(JSON.stringify(b), "utf8") <= MAX_INPUT_BYTES);
    handles.push(...Object.keys(b.state.candidates));
    for (const c of Object.values(b.state.candidates)) assert.equal("scheduling" in c, false);
  }
  assert.equal(handles.length, 100);
  const tooBig = preq(1); tooBig.questions.environment.criteria.candidate_0 = JSON.stringify({ fits: "x".repeat(MAX_INPUT_BYTES) });
  assert.throws(() => routingPrerequisiteInputBatches(tooBig), /exceeds input limit/);
  const badHandle = preq(1); badHandle.questions.environment.criteria["private-owner"] = "{}";
  assert.throws(() => routingPrerequisiteInputBatches(badHandle), /Invalid prerequisite candidate/);
  assert.throws(() => routingPrerequisiteInputBatches(preq(101)), /candidate count/);

  // Quota refresh probes: held fresh read, capability guard, multi-account 32-target owner-scoped batching.
  const machines = (caps = ["machine_quota_probe_v2"]) => ({
    getDaemon: async ({ ownerUserId }) => ({ daemon: { id: `d-${ownerUserId}`, email: `${ownerUserId}@t`, status: "online", capabilities: caps } }),
  });
  const cmds = [];
  const heldSince = "2026-11-15T12:00:00.000Z";
  await refreshAgentRoutingQuota(
    {
      env: {}, directory: {}, channelId: "c", actorUserId: "u",
      runtime: { launchChannelSpace: async () => ({ spaceId: "space" }) },
      registrationTargets: async () => ["grok", "claude"].map((h) => ({ ownerUserId: "owner", machineId: "m", hostId: "h", harness: h, connectionEpoch: 5, quotaPoolId: `p-${h}`, configurationDigest: "a".repeat(64), targetId: `registration:${h}`, ...(h === "claude" ? { heldSince } : {}) })),
    },
    { machines: machines(), issue: async (c) => { cmds.push(c); return {}; } },
  );
  assert.deepEqual(cmds.map((c) => [c.payload.probe.targets.map((x) => x.targetId), c.payload.probe.fresh === true, c.payload.readAfter]).sort(), [
    [["registration:claude"], true, heldSince],
    [["registration:grok"], false, undefined],
  ]);
  assert.deepEqual(
    await refreshAgentRoutingQuota({ env: {}, directory: {}, channelId: "c", actorUserId: "u", runtime: { launchChannelSpace: async () => ({ spaceId: "space" }) }, registrationTargets: async () => [{ ownerUserId: "o", machineId: "m", hostId: "h", harness: "codex", connectionEpoch: 1, quotaPoolId: "p", configurationDigest: "a".repeat(64), targetId: "registration:codex" }] }, { machines: machines([]), issue: async () => assert.fail("no cap") }),
    { issued: 0 },
  );

  const manyTargets = Array.from({ length: 90 }, (_, i) => ({ targetId: `registration:${i}`, ownerUserId: i < 45 ? "owner-a" : "owner-b", harness: "codex", machineId: "m", hostId: "h", quotaPoolId: `p-${i}`, configurationDigest: i.toString(16).padStart(64, "0"), connectionEpoch: 3 }));
  const batched = [];
  assert.deepEqual(
    await refreshAgentRoutingQuota({ env: {}, directory: {}, channelId: "c", actorUserId: "u", runtime: { launchChannelSpace: async () => ({ spaceId: "space" }) }, registrationTargets: async () => manyTargets }, { machines: machines(), issue: async (i) => { assert.ok(i.payload.probe.targets.length <= 32); batched.push(i); return {}; } }),
    { issued: 4 },
  );
  assert.equal(batched.reduce((s, c) => s + c.payload.probe.targets.length, 0), 90);

  // Composite dispatch schedules background quota refresh; HUB-ER warns on transient outage, reports unexpected errors.
  for (const [mode, count, expected] of [["composite", 1, true], ["legacy", 0, false], ["composite", 0, false]]) {
    const tasks = []; let refreshed = 0;
    await dispatchRegistrationLaunchesAfterMessage({ env: {}, channelId: "c", messageId: "m", body: "@grok", actorUserId: "u", scheduleBackground: (fn) => tasks.push(fn) }, { refreshQuota: async () => { refreshed += 1; return { issued: 0 }; }, launch: async () => ({ mode, selectionCount: count, prepared: [] }) });
    await Promise.all(tasks);
    assert.equal(refreshed > 0, expected);
  }
  const envelopes = captureErrorReports(t);
  for (const err of [new Error("Query read timeout"), new ControlError("space_placement_unavailable", 503, "moving", true)]) {
    const tasks = [];
    const logged = await capturingConsole(async () => { scheduleAgentRoutingQuotaRefresh(async () => { throw err; }, (fn) => tasks.push(fn)); await Promise.all(tasks); });
    assert.deepEqual([logged.error.length, logged.warn.length], [0, 1]);
  }
  const tasks = [];
  scheduleAgentRoutingQuotaRefresh(async () => { throw new TypeError("bug"); }, (fn) => tasks.push(fn));
  await Promise.all(tasks);
  assert.equal(exceptionEvents(envelopes).length, 1);

  // Retired plan/dispatch endpoints reject with 410.
  const app = new Hono();
  let auths = 0;
  registerAgentRoutingRoutes(app, async () => { auths += 1; return { id: "u" }; });
  for (const action of ["plan", "dispatch"]) {
    const r = await app.request(`/api/channels/c/agent-routing/${action}`, { method: "POST", body: "{}", headers: { "content-type": "application/json" } }, {});
    assert.deepEqual([r.status, (await r.json()).code], [410, "routing_endpoint_retired"]);
  }
  assert.equal(auths, 2);
});
