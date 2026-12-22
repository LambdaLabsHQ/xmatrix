import assert from "node:assert/strict";
import test from "node:test";
import { PostgresAppRepository } from "@xmatrix/db";
import { MAX_INPUT_BYTES } from "@xmatrix/decision-model";
import {
  digestCanonicalCloneCborV1,
  parseLaunchParameterEvidence,
  utf8ByteLength,
} from "@xmatrix/protocol";
import {
  environmentHeadroom,
  environmentQuotaPace,
  fitRoutingStateToInputBudget,
  HARNESS_FIT_LEVELS,
  jointRanking,
  quotaRecoveryModel,
  rankAutomaticTextTaskCandidates,
  registrationLaunchChooser,
} from "../src/registration-launch-choice.ts";
import { launchChannelContext } from "../src/registration-launch-context.ts";
import { registrationRepositoryCatalog } from "../src/registration-repository-catalog.ts";
import { forAll } from "./support/property.mjs";

const wsList = (machineId) =>
  ["a", "b"].map((l) => ({
    reference: `workspace-${l}`,
    machineId,
    canonicalCwd: `/projects/${l}`,
    description: `Project ${l}`,
  }));

const cand = (id = "first", { harness = "codex", key, ...rest } = {}) => ({
  key: { spaceId: "space", ownerUserId: id, machineId: id, harness, ...key },
  description: id,
  models: ["small", "large"],
  workspaceReferences: ["workspace-a", "workspace-b"],
  workspaces: wsList(key?.machineId ?? id),
  ...rest,
});

const candidates = [cand("first"), cand("last")];
const twoHarnesses = [candidates[0], cand("last", { harness: "claude" })];
const twoPhaseCandidates = [candidates[0], cand("last", { models: ["large", "huge"] })];
const modelOptions = (call) =>
  Object.values(call.questions.modelEffort.criteria).map((v) => JSON.parse(v));

const obs = ({
  observedAt = "now",
  allocs = 0,
  quota = { remainingPercent: 100, assumed: true },
  resources,
} = {}) => ({
  evaluatedAt: observedAt,
  outstandingMachineAllocations: allocs,
  outstandingRegistrationAllocations: 0,
  quota,
  ...(resources ? { machineResources: { observedAt, ...resources } } : {}),
});

const cpuRes = (load, usage, memAvail, extra = {}) => ({
  cpuLogicalCount: 8,
  ...(load !== undefined ? { loadAverage: [load, 0, 0] } : {}),
  ...(usage !== undefined ? { cpuUsagePercent: usage } : {}),
  ...(memAvail !== undefined ? { memoryTotalBytes: 100, memoryAvailableBytes: memAvail } : {}),
  ...extra,
});

const quotaReading = ({
  observedAt = new Date(Date.now() - 60_000).toISOString(),
  account = [],
  scoped,
  assumed,
  billingHolds,
  remainingPercent,
} = {}) => ({
  quota: {
    remainingPercent: remainingPercent ?? (assumed ? 0 : 100),
    assumed: assumed === true,
    observedAt,
    usage: {
      quotaSource: "provider_api",
      quotaObservedAt: observedAt,
      quotaUsages: account,
      ...(scoped ? { scopedQuotaUsages: scoped } : {}),
      ...(billingHolds ? { billingHolds } : {}),
    },
  },
});

function answer(input, options = {}) {
  return {
    answers: Object.fromEntries(
      Object.entries(input.questions).map(([key, q]) => {
        if (q.type === "score") {
          const level = options[key] ?? 1;
          return [key, { score: level, probabilities: Object.fromEntries(q.criteria.map((_, i) => [String(i), i === level ? 1 : 0])) }];
        }
        const selected = options[key] ?? Object.keys(q.criteria).at(-1);
        return [key, { choice: selected, probabilities: Object.fromEntries(Object.keys(q.criteria).map((v) => [v, v === selected ? 1 : 0])) }];
      }),
    ),
  };
}

const chooseWith = (input, evalFn = async (q) => answer(q), readCtx) =>
  registrationLaunchChooser(evalFn, readCtx)(input);

const assertValidEvidence = (ev) => assert.deepEqual(parseLaunchParameterEvidence(ev), ev);

test("property: headroom bounds, breaker ordering, Pareto frontier, and tie-breaking invariants", async () => {
  const now = Date.parse("2026-12-01T12:00:00Z");
  const observedAt = new Date(now - 5_000).toISOString();
  const breakers = ["startupFailedAt", "unansweredAt", "priorAttemptFailedAt", "machineUnansweredAt"];

  await forAll(0x1a0c401c, 60, (rng) => {
    const cores = rng.pick([4, 8, 16]);
    const load = rng.int(0, cores * 2);
    const usage = rng.int(0, 100);
    const memAvail = rng.int(1, 100);
    const quotaRem = rng.int(1, 100);
    const assumed = rng.bool(0.3);
    const c = cand("m", {
      observations: obs({
        observedAt,
        quota: { remainingPercent: quotaRem, assumed },
        resources: { ...cpuRes(load, usage, memAvail), cpuLogicalCount: cores },
      }),
    });
    const expected = Math.min(1 - load / cores, 1 - usage / 100, memAvail / 100, ...(assumed ? [] : [quotaRem / 100]));
    assert.ok(Math.abs(environmentHeadroom(c, now) - expected) < 1e-9);

    const fleet = Array.from({ length: rng.int(2, 5) }, (_, i) =>
      cand(`m-${i}`, {
        harness: rng.pick(["codex", "claude"]),
        ...(rng.bool(0.25) ? { [rng.pick(breakers)]: observedAt } : {}),
        observations: obs({
          observedAt,
          allocs: rng.int(0, 4),
          quota: { remainingPercent: rng.int(10, 100), assumed: false },
          resources: cpuRes(rng.int(0, 8), rng.int(0, 95), rng.int(10, 100), {
            network: {
              observedAt,
              target: "cloudflare-speed",
              protocol: "https",
              attempts: 10,
              failures: rng.int(0, 3),
              latencyP95Ms: rng.int(10, 600),
              latencyMedianMs: rng.int(10, 400),
            },
          }),
        }),
      }),
    );
    const fits = new Map(fleet.map((item) => [item, rng.pick([0, 1 / 3, 2 / 3, 1])]));
    const ranked = jointRanking(fleet, (item) => fits.get(item), now);
    assert.equal(ranked.length, fleet.length);
    assert.equal(ranked[0].frontier, true);

    let seenTripped = false;
    for (const item of ranked) {
      if (breakers.some((k) => Boolean(item.candidate[k]))) seenTripped = true;
      else assert.equal(seenTripped, false, "untripped candidate must rank before any tripped candidate");
    }
  });
});

test("network placement favours HTTPS reliability/tail latency, API probes, freshness, and ignores ICMP", async () => {
  const now = Date.now();
  const observedAt = new Date(now - 1000).toISOString();
  const at = (base, latency, failures = 0, extra = {}) => ({
    ...base,
    observations: obs({
      observedAt,
      resources: {
        cpuUsagePercent: 10,
        network: { observedAt, target: "cloudflare-speed", protocol: "https", attempts: 10, failures, latencyP95Ms: latency, latencyMedianMs: latency, ...extra },
      },
    }),
  });
  const endpoint = (latency, failures = 0) => ({ observedAt, protocol: "https", attempts: 6, failures, latencyMedianMs: latency, latencyP95Ms: latency });
  const slow = at(candidates[0], 200);
  const fast = at(candidates[1], 20);
  assert.equal(jointRanking([slow, fast], () => 1 / 3, now)[0].candidate, fast);
  assert.equal(jointRanking([at(candidates[1], 20, 10), slow], () => 1 / 3, now)[0].candidate, slow);
  const directLoss = at(candidates[0], 20, 0, { packetLoss: { protocol: "icmp", target: "1.1.1.1", sent: 20, received: 1 } });
  assert.equal(jointRanking([directLoss, fast], () => 1 / 3, now)[0].candidate, directLoss);

  const staleRanking = jointRanking([at(candidates[0], 20, 0, { observedAt: new Date(now - 45 * 60_000).toISOString() }), fast], () => 1 / 3, now);
  assert.equal(staleRanking[0].candidate, fast);
  assert.equal(staleRanking[1].network?.stale, true);
  assert.ok(staleRanking[1].networkQuality < 1 && staleRanking[1].networkQuality >= 0.5);

  const expiredRanking = jointRanking([at(candidates[0], 1, 0, { observedAt: new Date(now - 3 * 3600_000).toISOString() }), fast], () => 1 / 3, now);
  assert.deepEqual([expiredRanking[0].candidate, expiredRanking[1].network, expiredRanking[1].networkQuality], [fast, undefined, 0.5]);

  const slowEdgeFastApi = at(candidates[0], 300, 0, { hub: endpoint(350), harnesses: { codex: endpoint(45) } });
  const fastEdgeSlowApi = at(candidates[1], 30, 0, { hub: endpoint(900), harnesses: { codex: endpoint(650) } });
  const apiRanked = jointRanking([fastEdgeSlowApi, slowEdgeFastApi], () => 1 / 3, now);
  assert.equal(apiRanked[0].candidate, slowEdgeFastApi);
  assert.ok(apiRanked[0].networkQuality === 1 && apiRanked[1].networkQuality < 0.1);

  const unreachable = at(candidates[0], 20, 0, { hub: endpoint(350), harnesses: { codex: endpoint(45, 6) } });
  const unreachableRanked = jointRanking([unreachable, fastEdgeSlowApi], () => 1 / 3, now);
  assert.deepEqual([unreachableRanked[0].candidate, unreachableRanked[1].networkQuality], [fastEdgeSlowApi, 0]);

  const cross = jointRanking(
    [
      at(cand("first", { harness: "deepseek" }), 50, 0, { hub: endpoint(350), harnesses: { deepseek: endpoint(320) } }),
      at(twoHarnesses[1], 50, 0, { hub: endpoint(350), harnesses: { claude: endpoint(40) } }),
    ],
    () => 1 / 3,
    now,
  );
  assert.deepEqual(cross.map((i) => i.networkQuality), [1, 1]);

  const chosen = await chooseWith({ message: "@codex inspect", tags: {}, candidates: [slow, fast] });
  assert.equal(chosen.key.machineId, fast.key.machineId);
  assert.equal(chosen.parameterEvidence.placement.ranking[0].network.latencyP95Ms, 20);
  assertValidEvidence(chosen.parameterEvidence);
});

test("Jev wave planning, harness fit isolation, multi-wave chunking, intent gating, and zero-choice shortcut", async () => {
  const calls = [];
  const rec = (opts) => async (input) => {
    calls.push(input);
    return answer(input, opts);
  };

  // Single harness with uniform models: one call, no fit, canonical digest.
  const single = await chooseWith({ message: "@codex inspect", tags: {}, candidates }, rec());
  assert.deepEqual([single.key.machineId, single.model, single.workspaceReference, Object.hasOwn(single, "oneshot")], ["first", "large", "workspace-b", false]);
  assert.deepEqual(calls.map((c) => Object.keys(c.questions)), [["workspace", "modelEffort"]]);
  assert.equal(single.parameterEvidence.inputDigest, await digestCanonicalCloneCborV1(calls));
  assert.equal(single.parameterEvidence.rubricVersion, "registration-parameters-v12");
  assert.equal(single.parameterEvidence.fit, undefined);
  assertValidEvidence(single.parameterEvidence);

  // Differing model catalogs require two phases.
  calls.length = 0;
  const twoPhase = await chooseWith({ message: "@codex inspect", tags: {}, candidates: twoPhaseCandidates }, rec());
  assert.deepEqual(calls.map((c) => Object.keys(c.questions)), [["workspace"], ["modelEffort"]]);
  assert.equal(twoPhase.model, "large");

  // Multi-harness fit runs in one wave, exposes descriptions, never leaks observations/quota/machineId.
  calls.length = 0;
  const multi = await chooseWith(
    {
      message: "review this design",
      tags: {},
      candidates: twoHarnesses.map((c) => ({ ...c, observations: obs({ allocs: 2, quota: { remainingPercent: 40, assumed: false } }) })),
    },
    rec({ fit_1: 3 }),
  );
  assert.equal(calls.length, 1);
  assert.deepEqual(Object.keys(calls[0].questions), ["workspace", "fit_0", "fit_1", "modelEffort_0", "modelEffort_1"]);
  const fitPayload = (k) => JSON.parse(calls[0].questions[k].instructions.slice(calls[0].questions[k].instructions.indexOf("{")));
  assert.deepEqual([fitPayload("fit_0"), fitPayload("fit_1")], [
    { harness: "codex", descriptions: ["first"], models: ["small", "large"] },
    { harness: "claude", descriptions: ["last"], models: ["small", "large"] },
  ]);
  assert.deepEqual(multi.parameterEvidence.placement.ranking.map((i) => i.described), [true, true]);
  assert.doesNotMatch(JSON.stringify(calls[0].questions), /observations|quota|Allocations|machineId/u);
  assert.deepEqual(multi.key, twoHarnesses[1].key);
  assert.equal(multi.parameterEvidence.fit.inputDigest, await digestCanonicalCloneCborV1([calls[0]]));
  assert.equal(multi.parameterEvidence.fit.scores.claude.score, 3);
  const undescribed = await chooseWith({ message: "review", tags: {}, candidates: twoHarnesses.map((c) => ({ ...c, description: "" })) });
  assert.deepEqual(undescribed.parameterEvidence.placement.ranking.map((i) => i.described), [false, false]);

  // >8 harnesses chunk in parallel calls.
  calls.length = 0;
  const many = Array.from({ length: 9 }, (_, i) => cand("first", { harness: `h${i}`, models: [] }));
  const chunked = await chooseWith({ message: "@auto", tags: { launch: "force" }, candidates: many }, rec({ fit_8: 3 }));
  assert.deepEqual(calls.map((c) => Object.keys(c.questions).length), [8, 2]);
  assert.equal(chunked.key.harness, "h8");

  // Author summon skips intent; askToStart declines on conversation and accepts on summon.
  calls.length = 0;
  const author = await chooseWith({ message: "@codex inspect", tags: {}, candidates, summon: { text: "@codex", start: 0, end: 6 } }, rec());
  assert.equal(Object.hasOwn(calls[0].state, "summon"), false);
  assert.deepEqual(author.parameterEvidence.intent, { source: "author" });
  calls.length = 0;
  await assert.rejects(
    chooseWith({ message: "thanks", tags: {}, candidates: twoHarnesses, askToStart: true }, rec({ intent: "conversation" })),
    (e) => e.code === "start_intent_declined" && e.status === 409,
  );
  assert.deepEqual(Object.keys(calls[0].questions.intent.criteria), ["summon", "conversation"]);
  assert.equal((await chooseWith({ message: "fix login", tags: {}, candidates, askToStart: true }, async (i) => answer(i, { intent: "summon" }))).parameterEvidence.intent.source, "jev");

  // Nothing left to choose skips both Jev and channel context DB read.
  let jevCalls = 0;
  let ctxReads = 0;
  const zero = await chooseWith(
    { message: "@codex co-write", sourceSequence: 42, tags: {}, candidates: [cand("first", { models: [] })], managedWorkspace: true, managedOnly: true },
    async (i) => { jevCalls += 1; return answer(i); },
    async () => { ctxReads += 1; return { channelId: "c-1" }; },
  );
  assert.deepEqual([jevCalls, ctxReads, zero.useRuntimeDefaultModel], [0, 0, true]);
  assert.deepEqual(zero.parameterEvidence.choices, [{ key: "workspace", selected: "workspace_0", probabilities: { workspace_0: 1 }, only: true }]);
  assertValidEvidence(zero.parameterEvidence);
});

test("joint placement: headroom, quota pace, startup speed, breakers, tie-breaking, and laptop form factor", async () => {
  const atEnv = (harness, machineId, load, usage, avail, quota) =>
    cand(machineId, { harness, models: [], observations: obs({ quota: { remainingPercent: quota, assumed: false }, resources: cpuRes(load, usage, avail) }) });
  const fleet = [atEnv("claude", "busy", 5.7, 71, 60, 18), atEnv("codex", "busy", 5.7, 71, 60, 90), atEnv("codex", "idle", 0.02, 3, 86, 89)];
  const chooseFleet = (fits) => chooseWith({ message: "@auto fix", tags: {}, candidates: fleet }, async (i) => answer(i, fits));
  const even = await chooseFleet({});
  assert.deepEqual([even.key.harness, even.key.machineId], ["codex", "idle"]);
  assert.deepEqual(even.parameterEvidence.placement.ranking.map((i) => [i.harness, i.machineId, i.frontier]), [
    ["codex", "idle", true],
    ["codex", "busy", true],
    ["claude", "busy", false],
  ]);
  assert.deepEqual([(await chooseFleet({ fit_0: 2 })).key.harness, (await chooseFleet({ fit_1: 0 })).key.harness], ["codex", "claude"]);

  // Headroom edge cases (overloaded negative, Windows without loadAverage, unknown undefined).
  const roomOf = (resources) => environmentHeadroom(cand("a", { observations: obs({ resources }) }));
  assert.equal(roomOf(cpuRes(16, 50, 90)), -1);
  assert.equal(roomOf({ cpuUsagePercent: 50 }), 0.5);
  assert.equal(roomOf(undefined), undefined);
  assert.equal(environmentHeadroom(candidates[0]), undefined);

  // Quota pace & headroom capping.
  const now = Date.parse("2026-10-08T22:00:00Z");
  const atH = (h) => new Date(now + h * 3_600_000).toISOString();
  const paced = (harness, w) =>
    cand("a", { harness, observations: obs({ quota: { remainingPercent: 100 - w.usedPercent, assumed: false, windows: [w] }, resources: cpuRes(2) }) });
  const soon = paced("claude", { label: "5h", usedPercent: 50, resetAt: atH(1) });
  const later = paced("codex", { label: "1w", usedPercent: 20, resetAt: atH(144) });
  assert.deepEqual(jointRanking([later, soon], () => 1 / 3, now).map((i) => [i.candidate.key.harness, Math.round(i.quotaPace * 100) / 100]), [
    ["claude", 2.5],
    ["codex", 0.93],
  ]);
  assert.equal(Math.round(environmentHeadroom(paced("codex", { label: "1w", usedPercent: 70, resetAt: atH(120) }), now) * 1000) / 1000, 0.42);
  assert.equal(jointRanking([soon, later], (c) => (c.key.harness === "codex" ? 2 / 3 : 1 / 3), now)[0].candidate.key.harness, "codex");

  // Tie-breakers: headroom > allocations > order; unmeasured loses to measured; slow-network next-weakest fit decides.
  const byLoad = (id, load, allocs = 0) => cand(id, { observations: obs({ allocs, resources: cpuRes(load) }) });
  assert.equal(jointRanking([cand("unmeasured"), byLoad("busy", 6), byLoad("idle", 1)], () => 1 / 3)[0].candidate.key.machineId, "idle");
  assert.equal(jointRanking([cand("unmeasured"), byLoad("busy", 6)], () => 1 / 3)[0].candidate.key.machineId, "busy");
  assert.equal(jointRanking([byLoad("queued", 1, 3), byLoad("idle", 1)], () => 1 / 3)[0].candidate.key.machineId, "idle");

  const obsAt = new Date(now - 1000).toISOString();
  const slowNet = (harness, id = "first", p95 = 700, med = 300) =>
    cand(id, {
      harness,
      observations: obs({
        observedAt: obsAt,
        resources: cpuRes(0, undefined, undefined, { network: { observedAt: obsAt, target: "cloudflare-speed", protocol: "https", attempts: 10, failures: 0, latencyP95Ms: p95, latencyMedianMs: med } }),
      }),
    });
  const fits = { cursor: 0.25, grok: 0.94, claude: 0.01 };
  const slowRanked = jointRanking([slowNet("cursor"), slowNet("grok"), slowNet("claude"), slowNet("claude", "fast", 35, 20)], (c) => fits[c.key.harness], now);
  assert.equal(slowRanked[0].candidate.key.harness, "grok");
  assert.deepEqual(slowRanked.slice(1).map((i) => [i.candidate.key.harness, i.candidate.key.machineId, i.frontier]), [
    ["claude", "fast", true],
    ["cursor", "first", false],
    ["claude", "first", false],
  ]);

  // Startup latency compares within same harness; breakers record timestamps; laptop formFactor is not a question.
  const startupEnv = (harness, id, startupLatencyMs) =>
    cand(id, { harness, machineName: id, ...(startupLatencyMs ? { startupLatencyMs } : {}), observations: obs({ resources: cpuRes(0) }) });
  const srv = startupEnv("antigravity", "server", 4_350);
  const ws = startupEnv("antigravity", "workstation", 8_400);
  assert.deepEqual(jointRanking([ws, srv], () => 1 / 3).map((i) => [i.candidate.key.machineId, Math.round(i.startupQuality * 100) / 100, i.frontier]), [
    ["server", 1, true],
    ["workstation", 0.52, false],
  ]);
  assert.deepEqual(jointRanking([startupEnv("opencode", "s", 40_000), startupEnv("claude", "s", 3_000)], () => 1 / 3).map((i) => i.startupQuality), [1, 1]);
  assert.equal(jointRanking([startupEnv("antigravity", "laptop"), ws], () => 1 / 3)[0].startupQuality, undefined);
  const chosenFast = await chooseWith({ message: "@auto", tags: {}, candidates: [ws, srv] });
  assert.deepEqual(chosenFast.parameterEvidence.placement.ranking.map((i) => [i.machineId, i.startupLatencyMs, i.startupQuality]), [
    ["server", 4_350, 1],
    ["workstation", 8_400, 0.518],
  ]);
  assertValidEvidence(chosenFast.parameterEvidence);

  for (const field of ["startupFailedAt", "unansweredAt", "priorAttemptFailedAt", "machineUnansweredAt"]) {
    const ts = "2026-11-20T10:23:00.000Z";
    const chosen = await chooseWith({ message: "@codex", tags: {}, candidates: [{ ...candidates[0], [field]: ts }, candidates[1]] });
    assert.deepEqual([chosen.key.machineId, chosen.parameterEvidence.placement.ranking[1][field]], ["last", ts]);
    assertValidEvidence(chosen.parameterEvidence);
  }

  const laptopCalls = [];
  const laptop = await chooseWith(
    {
      message: "@codex migrate",
      tags: {},
      candidates: [
        cand("first", { observations: obs({ resources: { cpuUsagePercent: 80 } }) }),
        cand("last", { observations: obs({ resources: { cpuUsagePercent: 5, formFactor: "laptop" } }) }),
      ],
    },
    async (i) => { laptopCalls.push(i); return answer(i); },
  );
  assert.deepEqual([laptop.key.machineId, Object.hasOwn(laptopCalls[0].questions, "placement")], ["last", false]);
});

test("tag constraints, workspaces, repos, autoAssign, dynamic parameters, and failure-phase error codes", async () => {
  // Explicit tags fix all choices -> skips Jev; with multiple harnesses channelContext reaches Jev.
  const ctx = { hierarchy: [{ topic: "Project b" }], messages: [{ body: "Use b" }] };
  const ctxCalls = [];
  const withCtx = await chooseWith(
    { message: "@codex pwd:/projects/a model:small", sourceSequence: 10, tags: { pwd: "/projects/a", model: "small" }, candidates: twoHarnesses },
    async (i) => { ctxCalls.push(i); return answer(i); },
    async (seq) => { assert.equal(seq, 10); return ctx; },
  );
  assert.equal(ctxCalls.length, 1);
  assert.deepEqual(ctxCalls[0].state.channelContext, ctx);
  assert.equal(withCtx.parameterEvidence.choices.find((c) => c.key === "modelEffort").only, true);

  // Pre-Jev refusal table.
  const tooOld = { program: "Cursor CLI", version: "2025.09.12-4852336", minimumVersion: "2026.01.01", machineName: "Laptop" };
  const named = candidates.map((c) => ({ ...c, machineName: c.key.machineId === "first" ? "build01" : "other-host" }));
  assert.equal((await chooseWith({ message: "@auto machine:build01", tags: { machine: "build01" }, candidates: named })).key.machineId, "first");

  for (const [req, code, status] of [
    [{ tags: { repo: "owner/missing" }, candidates }, "invalid_registration_repository", 409],
    [{ tags: { machine: "build01" }, candidates: named.map((c) => ({ ...c, machineName: "build01" })) }, "registration_machine_ambiguous"],
    [{ tags: { machine: "Laptop" }, candidates, blocked: [{ machineId: "l", machineName: "Laptop", reason: "daemon_offline" }] }, "registration_daemon_offline", 409],
    [{ tags: { machine: "Other" }, candidates, blocked: [{ machineId: "l", machineName: "Laptop", reason: "daemon_offline" }] }, "registration_machine_unavailable"],
    [{ tags: { machine: "Laptop" }, candidates, blocked: [{ machineId: "l", machineName: "Laptop", reason: "harness_outdated", tooOld }] }, "registration_harness_outdated", 409],
    [{ tags: { machine: "missing" }, candidates }, "registration_machine_unavailable"],
    [{ tags: { model: "missing" }, candidates }, "registration_model_unavailable"],
    [{ tags: { effort: "high" }, candidates }, "registration_effort_unavailable"],
    [{ tags: {}, candidates: [{ ...candidates[1], autoAssign: false }] }, "registration_machine_not_auto_assigned"],
  ]) {
    await assert.rejects(
      chooseWith({ message: "@auto", ...req }, async () => assert.fail("Jev must not be called")),
      (e) => e.code === code && (status === undefined || e.status === status),
    );
  }

  // autoAssign: false excluded from auto, reachable via machine: or pwd:.
  const kept = [candidates[0], { ...candidates[1], autoAssign: false }];
  assert.equal((await chooseWith({ message: "@codex", tags: {}, candidates: kept })).key.machineId, "first");
  assert.equal((await chooseWith({ message: "@codex machine:last", tags: { machine: "last" }, candidates: kept })).key.machineId, "last");
  assert.equal((await chooseWith({ message: "@codex pwd:/projects/a", tags: { pwd: "/projects/a" }, candidates: [kept[1]] })).key.machineId, "last");

  // Workspaces: managedWorkspace, managedOnly, repos precede directories, supportsRepoCheckout.
  const bare = candidates.map((c) => ({ ...c, workspaces: [] }));
  assert.equal((await chooseWith({ message: "Organize", tags: {}, candidates: bare, managedWorkspace: true })).parameterEvidence.selections.workspaceKind, "managed");
  await assert.rejects(chooseWith({ message: "Organize", tags: {}, candidates: bare }), /No registered workspace/u);
  await assert.rejects(chooseWith({ message: "Organize", tags: { pwd: "/projects/a" }, candidates: bare, managedWorkspace: true }));

  const repoWs = (name) => ({ reference: `repo:owner/${name}`, repo: `owner/${name}`, machineId: "first", description: name });
  const withRepos = cand("first", {
    workspaceReferences: ["workspace-a", "repo:owner/project", "repo:owner/docs"],
    workspaces: [candidates[0].workspaces[0], repoWs("project"), repoWs("docs")],
  });
  const repoCalls = [];
  const pickedRepo = await chooseWith({ message: "@codex", tags: {}, candidates: [withRepos], managedWorkspace: true }, async (i) => { repoCalls.push(i); return answer(i); });
  assert.deepEqual(Object.values(repoCalls[0].questions.workspace.criteria).map((v) => JSON.parse(v).repo), ["owner/project", "owner/docs"]);
  assert.equal(pickedRepo.parameterEvidence.selections.workspaceKind, "repo");
  assert.equal((await chooseWith({ message: "@codex pwd:/projects/a", tags: { pwd: "/projects/a" }, candidates: [withRepos] })).parameterEvidence.selections.workspaceKind, "local-path");
  assert.equal((await chooseWith({ message: "@codex co-write", tags: {}, candidates: [withRepos], managedWorkspace: true, managedOnly: true })).parameterEvidence.selections.workspaceKind, "managed");
  assert.equal((await chooseWith({ message: "@codex repo:owner/project", tags: { repo: "owner/project" }, candidates: [withRepos], managedOnly: true })).workspaceReference, "repo:owner/project");
  assert.equal((await chooseWith({ message: "@codex fix", tags: {}, candidates: [{ ...withRepos, supportsRepoCheckout: true }], managedWorkspace: true })).parameterEvidence.selections.workspaceKind, "managed");
  assert.equal((await chooseWith({ message: "@codex repo:owner/docs", tags: { repo: "owner/docs" }, candidates: [{ ...withRepos, supportsRepoCheckout: true }], managedWorkspace: false })).workspaceReference, "repo:owner/docs");

  // Dynamic parameters & cold-catalog native runtime deferral.
  const pTags = { parameters: JSON.stringify({ "future-speed": "turbo" }) };
  const pCat = [
    cand("first", { harness: "kimi", supportsRequestedParameters: true, parameters: [{ id: "future-speed", label: "Speed", options: ["turbo"] }], parameterModel: "large" }),
    cand("last", { parameters: [] }),
  ];
  const pChosen = await chooseWith({ message: "@auto param.future-speed:turbo", tags: pTags, candidates: pCat });
  assert.deepEqual([pChosen.key.harness, pChosen.model, pChosen.parameters], ["kimi", "large", { "future-speed": "turbo" }]);
  await assert.rejects(chooseWith({ message: "@auto", tags: pTags, candidates: [{ ...pCat[0], parameters: [] }] }), (e) => e.code === "registration_parameter_unavailable");
  await assert.rejects(chooseWith({ message: "@auto", tags: { ...pTags, model: "small" }, candidates: pCat }), (e) => e.code === "registration_model_unavailable");
  assert.equal((await chooseWith({ message: "@auto", tags: pTags, candidates: [{ ...pCat[0], models: ["alias"], modelAliases: { alias: "large" } }] })).model, "alias");
  const cold = cand("first", { supportsRequestedParameters: true });
  assert.deepEqual((await chooseWith({ message: "@auto fast:true", tags: { parameters: JSON.stringify({ fast: "true" }) }, candidates: [cold] })).parameters, { fast: "on" });
  for (const c of [{ ...cold, parameters: [] }, { ...cold, supportsRequestedParameters: false }]) {
    await assert.rejects(chooseWith({ message: "@auto", tags: { parameters: JSON.stringify({ fast: "true" }) }, candidates: [c] }), (e) => e.code === "registration_parameter_unavailable");
  }

  // Failure-phase codes never leak private provider/context/storage strings.
  await assert.rejects(chooseWith({ message: "@codex", tags: {}, candidates }, async (i) => answer(i, { modelEffort: "invented" })));
  for (const stage of ["context", "environment", "parameter"]) {
    let n = 0;
    await assert.rejects(
      chooseWith(
        { message: "@auto inspect", sourceSequence: 10, tags: {}, candidates: twoPhaseCandidates },
        async (i) => { if (stage === "environment" || ++n === 2) throw Object.assign(new Error("private payload"), { code: "jev_auth_failed" }); return answer(i); },
        async () => { if (stage === "context") throw new Error("private context"); return {}; },
      ),
      (e) => e.code === (stage === "context" ? "registration_context_unavailable" : `registration_${stage}_jev_auth_failed`) && !/private/.test(String(e)),
    );
  }
  for (const failAt of [1, 2, 3, 4]) {
    let records = 0;
    const evaluate = Object.assign(async (i) => answer(i), {
      recordDecision: async () => { if (++records === failAt) throw new Error("private storage"); },
    });
    await assert.rejects(
      chooseWith({ message: "@auto inspect", tags: {}, candidates: twoPhaseCandidates }, evaluate),
      (e) => e.code === "registration_evidence_unavailable" && !/private/.test(String(e)),
    );
  }
});

test("model catalogs, native models, aliases, Space catalogModels, effort routing, and fast first replies", async () => {
  const withEffort = candidates.map((c) => ({
    ...c,
    supportsRequestedEffort: true,
    modelCatalog: [{ model: "large", description: "Reasoning", efforts: [{ value: "low", description: "Quick" }, { value: "high", description: "Thorough" }] }],
  }));
  const ce = await chooseWith({ message: "@codex model:large effort:high", tags: { model: "large", effort: "high" }, candidates: withEffort });
  assert.deepEqual([ce.model, ce.effort, ce.parameterEvidence.selections.effort], ["large", "high", "high"]);
  const aliased = await chooseWith({
    message: "@codex effort:high",
    tags: { effort: "high" },
    candidates: [cand("first", { models: ["alias"], modelAliases: { alias: "provider/model" }, supportsRequestedEffort: true, modelCatalog: [{ model: "provider/model", description: "", efforts: [{ value: "high", description: "" }] }] })],
  });
  assert.deepEqual([aliased.model, aliased.effort], ["alias", "high"]);

  const defaultOnly = cand("first", { models: [], supportsRequestedEffort: true, modelCatalog: [{ model: "gpt-5.4", description: "", efforts: [{ value: "medium", description: "" }] }] });
  const skipped = await chooseWith({ message: "@codex", tags: {}, candidates: [defaultOnly] });
  assert.deepEqual([skipped.useRuntimeDefaultModel, skipped.model, skipped.effort], [true, "", undefined]);
  for (const tags of [{ model: "codex" }, { model: "gpt-5.4" }, { effort: "medium" }]) {
    await assert.rejects(chooseWith({ message: "@codex", tags, candidates: [defaultOnly] }), (e) =>
      e.code === (tags.effort ? "registration_effort_unavailable" : "registration_model_unavailable"),
    );
  }

  const nativeClaude = cand("first", {
    harness: "claude",
    models: [],
    supportsNativeModel: true,
    modelCatalog: [
      { model: "claude-opus-5-5", description: "", efforts: [], names: ["default"], isDefault: true },
      { model: "claude-sonnet-5-5", description: "Everyday", efforts: [], names: ["sonnet", "Sonnet"] },
      { model: "claude-haiku-5-5", description: "Fast", efforts: [], names: ["haiku"] },
    ],
  });
  const nc = [];
  const nd = await chooseWith({ message: "@claude", tags: {}, candidates: [nativeClaude] }, async (i) => { nc.push(i); return answer(i, { modelEffort: "model_0" }); });
  assert.deepEqual(modelOptions(nc[0]).map((o) => o.model), ["", "claude-sonnet-5-5", "claude-haiku-5-5"]);
  assert.deepEqual([nd.useRuntimeDefaultModel, nd.preferredModel], [true, undefined]);
  assert.equal((await chooseWith({ message: "@claude", tags: {}, candidates: [nativeClaude] }, async (i) => answer(i, { modelEffort: "model_1" }))).preferredModel, "claude-sonnet-5-5");
  assert.equal((await chooseWith({ message: "@claude", tags: { model: "Sonnet" }, candidates: [nativeClaude] })).preferredModel, "claude-sonnet-5-5");
  await assert.rejects(chooseWith({ message: "@claude", tags: { model: "gpt-6" }, candidates: [nativeClaude] }), (e) => e.code === "registration_model_unavailable");

  const supportedEffort = cand("first", {
    models: [],
    supportsRequestedEffort: true,
    supportsDefaultModelEffort: true,
    parameterModel: "reasoner",
    modelCatalog: [{ model: "reasoner", description: "", efforts: [{ value: "high", description: "" }] }],
  });
  assert.deepEqual([(await chooseWith({ message: "@codex effort:high", tags: { effort: "high" }, candidates: [supportedEffort] })).effort], ["high"]);
  for (const missing of [{ modelCatalog: [{ model: "reasoner", description: "", efforts: [] }] }, { modelCatalog: undefined }, { parameterModel: undefined }, { parameterModel: "other" }, { supportsDefaultModelEffort: false }]) {
    const unproven = { ...supportedEffort, key: { ...supportedEffort.key, harness: "cursor" }, ...missing };
    assert.deepEqual((await chooseWith({ message: "@auto effort:high", tags: { effort: "high" }, candidates: [unproven, supportedEffort] })).key, supportedEffort.key);
    await assert.rejects(chooseWith({ message: "@cursor effort:high", tags: { effort: "high" }, candidates: [unproven] }, async () => assert.fail("no Jev")), (e) => e.code === "registration_effort_unavailable");
  }

  const intersected = cand("first", {
    models: ["gpt-5.4", "gpt-5.5"],
    supportsRequestedEffort: true,
    modelCatalog: [
      { model: "gpt-5.4", description: "", efforts: [{ value: "medium", description: "" }] },
      { model: "gpt-6-private", description: "", efforts: [{ value: "high", description: "" }] },
    ],
  });
  assert.equal((await chooseWith({ message: "@codex", tags: {}, candidates: [intersected] })).model, "gpt-5.4");
  await assert.rejects(chooseWith({ message: "@codex", tags: { model: "gpt-6-private" }, candidates: [intersected] }), (e) => e.code === "registration_model_unavailable");
  assert.equal((await chooseWith({ message: "@codex", tags: {}, candidates: [{ ...intersected, modelCatalog: undefined }] })).model, "gpt-5.5");

  const spacePinned = cand("first", {
    harness: "antigravity",
    models: [],
    catalogModels: ["gemini-4-hydrogen-medium"],
    supportsNativeModel: true,
    modelCatalog: [
      { model: "gemini-4-argon-medium", description: "", efforts: [], names: ["Gemini 4 Argon (Medium)"], isDefault: true },
      { model: "gemini-4-hydrogen-medium", description: "", efforts: [], names: ["Gemini 4 Hydrogen (Medium)"] },
    ],
  });
  assert.equal((await chooseWith({ message: "@antigravity", tags: {}, candidates: [spacePinned] })).preferredModel, "gemini-4-hydrogen-medium");
  assert.equal((await chooseWith({ message: "@antigravity", tags: { model: "Gemini 4 Argon (Medium)" }, candidates: [spacePinned] })).preferredModel, "gemini-4-argon-medium");
  await assert.rejects(chooseWith({ message: "@antigravity", tags: {}, candidates: [{ ...spacePinned, supportsNativeModel: false }] }));

  // preferFastReply bypasses semantic routing and weighs observed first-reply speed + availability.
  const fastAsk = (cands) =>
    chooseWith(
      { candidates: cands, tags: {}, message: "why?", sourceSequence: 1, askToStart: true, automaticHarness: true, managedWorkspace: true, preferFastReply: true },
      () => assert.fail("unexpected evaluation"),
      () => assert.fail("unexpected context read"),
    );
  const [steady, fast] = twoHarnesses.map((c, idx) => ({
    ...c,
    supportsRepoCheckout: true,
    observations: obs({ resources: { cpuUsagePercent: 20 } }),
    modelAliases: { small: "native-small" },
    firstReplyLatencies: [{ model: "unauthorized", effort: "", ms: 10 }, { model: "large", effort: "", ms: 5000 }, { model: "native-small", effort: "", ms: idx ? 900 : 2000 }],
  }));
  assert.deepEqual(await fastAsk([steady, fast]), { key: fast.key, model: "small" });
  for (const unavail of [{ signedOut: true }, { autoAssign: false }, { startupFailedAt: new Date().toISOString() }, { observations: obs({ resources: { cpuUsagePercent: 99 } }) }]) {
    assert.deepEqual(await fastAsk([steady, { ...fast, ...unavail }]), { key: steady.key, model: "small" });
  }
  const nativeFast = {
    ...fast,
    models: [],
    supportsNativeModel: true,
    supportsDefaultModelEffort: true,
    modelCatalog: [{ model: "native-small", description: "fast", efforts: [{ value: "medium" }] }],
    firstReplyLatencies: [{ model: "native-small", effort: "unknown", ms: 2 }, { model: "native-small", effort: "medium", ms: 900 }],
  };
  assert.deepEqual(await fastAsk([nativeFast]), { key: nativeFast.key, model: "", preferredModel: "native-small", useRuntimeDefaultModel: true, effort: "medium" });
  assert.deepEqual(await fastAsk([{ ...nativeFast, firstReplyLatencies: [] }]), { key: nativeFast.key, model: "", useRuntimeDefaultModel: true });
});

test("quota exhaustion, scoped quotas, billing holds, recovery models, and scoped quota pace", async () => {
  const now = Date.now();
  const later = new Date(now + 3_600_000).toISOString();
  const back = new Date(now + 4 * 86_400_000).toISOString();
  const heldUntil = new Date(now + 365 * 86_400_000).toISOString();
  const week = (percent, scope) => ({ label: "1w", percent, resetAt: back, ...(scope ? { scope } : {}) });

  // Account exhaustion filters out 100% used environments; passed reset or assumed default stays eligible.
  const exhausted = quotaReading({ account: [{ percent: 100, resetAt: later }] });
  const remaining = quotaReading({ account: [{ percent: 90, resetAt: later }] });
  assert.deepEqual((await chooseWith({ message: "@claude", tags: {}, candidates: [{ ...candidates[0], observations: exhausted }, { ...candidates[1], observations: remaining }] })).key, candidates[1].key);
  const obsTimes = candidates.map((_, i) => new Date(now - (i + 1) * 60_000).toISOString());
  await assert.rejects(
    chooseWith({ message: "@claude", tags: {}, candidates: candidates.map((c, i) => ({ ...c, observations: quotaReading({ observedAt: obsTimes[i], account: [{ percent: 100, resetAt: later }] }) })) }),
    (e) => e.code === "registration_quota_exhausted" && e.quotaRefusedThrough === obsTimes.at(-1) && e.quotaTargets.length === 2,
  );
  for (const observations of [quotaReading({ account: [{ percent: 100, resetAt: new Date(now - 1000).toISOString() }] }), { quota: { remainingPercent: 0, assumed: true } }]) {
    assert.deepEqual((await chooseWith({ message: "@claude", tags: {}, candidates: [{ ...candidates[0], observations }] })).key, candidates[0].key);
  }

  // Scoped quota exhaustion and quotaRecoveryModel.
  const catalog = [
    { model: "claude-fable-5-2", description: "", efforts: [], names: ["default", "Fable 5.2"], isDefault: true, quotaScopes: ["Fable"] },
    { model: "claude-sonnet-5-5", description: "Everyday", efforts: [], names: ["sonnet"], quotaScopes: ["Sonnet"] },
    { model: "claude-haiku-5-5", description: "Fast", efforts: [], names: ["haiku"] },
  ];
  const fableOut = quotaReading({ account: [week(55)], scoped: [week(100, "Fable")] });
  const claude = cand("first", { harness: "claude", models: [], supportsNativeModel: true, observations: fableOut, modelCatalog: catalog });
  assert.equal((await chooseWith({ message: "@claude", tags: {}, candidates: [claude] }, async (i) => answer(i, { modelEffort: "model_0" }))).preferredModel, "claude-sonnet-5-5");
  await assert.rejects(
    chooseWith({ message: "@claude model:fable", tags: { model: "Fable 5.2" }, candidates: [claude] }),
    (e) => e.code === "registration_quota_exhausted" && e.quotaResetsAt === new Date(back).toISOString(),
  );
  const facts = (observations, extra = {}) => ({ models: [], supportsNativeModel: true, modelCatalog: catalog, observations, ...extra });
  const fable = { model: "claude-fable-5-2", quotaScopes: ["Fable"] };
  assert.equal(quotaRecoveryModel(facts(fableOut), now, fable), "claude-sonnet-5-5");
  assert.equal(quotaRecoveryModel(facts(quotaReading({ account: [week(55)], scoped: [week(100, "Sonnet")] })), now, { model: "claude-sonnet-5-5", quotaScopes: ["Sonnet"] }), "");
  assert.equal(quotaRecoveryModel(facts(quotaReading({ account: [week(55)] })), now, { model: "claude-opus-5-5", quotaScopes: ["fable", "SONNET"] }), "claude-haiku-5-5");
  assert.equal(quotaRecoveryModel(facts(quotaReading({ account: [week(100)] })), now, fable), undefined);
  assert.equal(quotaRecoveryModel(facts(fableOut, { supportsNativeModel: false }), now, fable), undefined);
  assert.equal(quotaRecoveryModel(facts(fableOut, { models: ["opus", "sonnet"], modelAliases: { opus: "claude-fable-5-2", sonnet: "claude-sonnet-5-5" } }), now, fable), "sonnet");

  // @auto excludes signedOut / uninstalled / account & scoped billing holds; explicit summons reach them.
  const signedOut = cand("first", { harness: "antigravity", signedOut: true });
  const uninstalled = cand("first", { harness: "claude", uninstalled: true });
  const billingRefused = cand("first", {
    harness: "cursor",
    models: [],
    catalogModels: ["gemini-4-neon"],
    supportsNativeModel: true,
    accountBillingRefusal: true,
    modelCatalog: [{ model: "gemini-4-neon", description: "", efforts: [], names: ["Gemini 4 Neon"], quotaScopes: ["API"] }],
    observations: quotaReading({ scoped: [{ label: "1mo", percent: 4, resetAt: back, scope: "Auto" }], billingHolds: { accountUntil: heldUntil } }),
  });
  assert.equal((await chooseWith({ message: "@auto", tags: {}, automaticHarness: true, candidates: [signedOut, uninstalled, billingRefused, candidates[1]] })).key.harness, "codex");
  await assert.rejects(chooseWith({ message: "@auto", tags: {}, automaticHarness: true, candidates: [signedOut, uninstalled] }), (e) => e.code === "registration_harness_unavailable");
  await assert.rejects(chooseWith({ message: "@auto", tags: {}, automaticHarness: true, candidates: [billingRefused] }), (e) => e.code === "registration_quota_exhausted");
  assert.equal((await chooseWith({ message: "@auto harness:antigravity", tags: { harness: "antigravity" }, automaticHarness: false, candidates: [signedOut] })).key.harness, "antigravity");
  assert.equal((await chooseWith({ message: "@cursor retry", tags: { harness: "cursor" }, automaticHarness: false, candidates: [billingRefused] })).preferredModel, "gemini-4-neon");

  // Scoped billing hold (#1837).
  const scopedCursor = cand("first", {
    harness: "cursor",
    models: [],
    supportsNativeModel: true,
    modelCatalog: [
      { model: "default", description: "Auto", efforts: [], names: ["Auto"], isDefault: true, quotaScopes: ["Auto"] },
      { model: "gemini-4-neon", description: "API", efforts: [], names: ["Gemini 4 Neon"], quotaScopes: ["API"] },
    ],
    observations: quotaReading({ assumed: true, remainingPercent: 100, scoped: [{ label: "1mo", percent: 4, resetAt: back, scope: "Auto" }], billingHolds: { scopes: [{ scope: "API", until: heldUntil }] } }),
  });
  assert.equal((await chooseWith({ message: "@auto", tags: {}, automaticHarness: true, candidates: [scopedCursor] })).preferredModel, undefined);
  const apiOnly = { ...scopedCursor, catalogModels: ["gemini-4-neon"] };
  await assert.rejects(chooseWith({ message: "@auto", tags: {}, automaticHarness: true, candidates: [apiOnly] }), (e) => e.code === "registration_quota_exhausted");
  assert.equal((await chooseWith({ message: "@cursor", tags: { harness: "cursor" }, automaticHarness: false, candidates: [apiOnly] })).preferredModel, "gemini-4-neon");

  // Scoped-only default via parameterModel fallback + rankAutomaticTextTaskCandidates + scoped quota pace.
  const workstation = cand("machine:workstation", {
    harness: "antigravity",
    machineName: "Workstation",
    models: [],
    supportsNativeModel: true,
    supportsRepoCheckout: true,
    parameterModel: "gemini-4-neon-high",
    modelCatalog: [
      { model: "gemini-4-neon-high", description: "", efforts: [], names: ["Gemini 4 Neon (High)"], quotaScopes: ["Gemini"] },
      { model: "claude-opus-5-5-high", description: "", efforts: [], names: ["Claude Opus 5.5 (High)"], quotaScopes: ["Claude & GPT"] },
    ],
    observations: { ...quotaReading({ assumed: true, remainingPercent: 100, scoped: [week(100, "Gemini")] }), machineResources: cpuRes(undefined, 8, 60, { observedAt: "now", cpuLogicalCount: 32 }) },
  });
  const server = cand("machine:linux-server", {
    harness: "antigravity",
    machineName: "linux-server",
    models: [],
    supportsNativeModel: true,
    supportsRepoCheckout: true,
    parameterModel: "gemini-4-neon",
    modelCatalog: [{ model: "gemini-4-neon", description: "", efforts: [], names: ["Gemini 4 Neon"], isDefault: true, quotaScopes: ["Gemini"] }],
    observations: quotaReading({ assumed: true, remainingPercent: 100, scoped: [{ label: "5h", percent: 14.3, resetAt: back, scope: "Gemini" }] }),
  });
  assert.equal((await chooseWith({ message: "@antigravity status", tags: { harness: "antigravity" }, automaticHarness: false, managedWorkspace: true, candidates: [workstation, server] })).key.machineId, "machine:linux-server");
  assert.equal((await chooseWith({ message: "@antigravity machine:Workstation", tags: { harness: "antigravity", machine: "Workstation" }, automaticHarness: false, managedWorkspace: true, candidates: [workstation, server] })).preferredModel, "claude-opus-5-5-high");
  assert.deepEqual(rankAutomaticTextTaskCandidates([workstation, server], now).map((i) => i.key.machineId), ["machine:linux-server"]);
  assert.equal(quotaRecoveryModel(workstation, now, { model: "", quotaScopes: [] }), "claude-opus-5-5-high");

  const paceNow = Date.parse("2026-12-11T00:44:00Z");
  const pacedAg = {
    ...server,
    description: "",
    catalogModels: ["gemini-4-neon"],
    observations: obs({
      observedAt: new Date(paceNow).toISOString(),
      resources: cpuRes(undefined, 30, 70),
      quota: {
        assumed: false,
        remainingPercent: 30.7,
        windows: [
          { label: "5h", usedPercent: 8.8, resetAt: new Date(paceNow + 3 * 3_600_000).toISOString(), scope: "Gemini" },
          { label: "1w", usedPercent: 69.3, resetAt: new Date(paceNow + 45 * 3_600_000).toISOString(), scope: "Gemini" },
        ],
      },
    }),
  };
  assert.equal(Math.round(environmentQuotaPace(pacedAg, paceNow) * 1000) / 1000, 1.146);
  assert.equal(Math.round(environmentHeadroom(pacedAg, paceNow) * 1000) / 1000, 0.7);
  assert.match(HARNESS_FIT_LEVELS[0], /unfamiliar/i);
});

test("property & boundary: routing input budget, launch channel context, and repository catalog bounds", async (t) => {
  const smallState = { message: "@auto fix layout" };
  const smallQ = { workspace: { type: "choice", instructions: "Pick", criteria: { workspace_0: "a", workspace_1: "b" } } };
  assert.equal(fitRoutingStateToInputBudget(smallState, smallQ), smallState);

  const header = "You are running Memory Dream.\n<memory-tree>\n";
  const footer = "\n</memory-tree>\nTRAILING_SIGNAL_END";
  const hugeMessage = header + '- page-id | 记忆树整理测试 🚀 "quoted\\line"\n'.repeat(2_600) + footer;
  const calls = [];
  const res = await chooseWith({ message: hugeMessage, tags: {}, automaticHarness: true, managedWorkspace: true, candidates: twoPhaseCandidates }, async (i) => { calls.push(i); return answer(i); });
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.ok(utf8ByteLength(JSON.stringify(call)) <= MAX_INPUT_BYTES);
    assert.equal(call.state.messageTruncated, true);
    assert.equal(call.state.message.isWellFormed(), true);
    assert.ok(call.state.message.startsWith(header) && call.state.message.endsWith(footer));
  }
  assert.equal(res.parameterEvidence.inputDigest, await digestCanonicalCloneCborV1(calls));

  await forAll(0x0b0d9e77, 20, (rng) => {
    const alphabet = ["a", "中", "🚀", '"', "\\", "\n", " "];
    const randStr = (len) => Array.from({ length: len }, () => rng.pick(alphabet)).join("");
    const questions = {
      workspace: {
        type: "choice",
        instructions: "Pick workspace",
        criteria: Object.fromEntries(Array.from({ length: rng.int(5, 25) }, (_, i) => [`workspace_${i}`, "x".repeat(rng.int(200, 1_100))])),
      },
    };
    const state = {
      message: "START " + randStr(rng.int(3_000, 12_000)) + " END",
      channelContext: { channelId: "ch-1", historyTruncated: false, messages: Array.from({ length: rng.int(3, 12) }, (_, i) => ({ sequence: i + 1, body: randStr(rng.int(300, 900)) })) },
    };
    const bounded = fitRoutingStateToInputBudget(state, questions, MAX_INPUT_BYTES);
    assert.ok(utf8ByteLength(JSON.stringify({ state: bounded, questions })) <= MAX_INPUT_BYTES);
    assert.equal(bounded.message.isWellFormed(), true);
  });

  // launchChannelContext filtering & 12000-byte UTF-8 bound.
  const ctxInput = {
    channelId: "channel",
    sourceMessageId: "source",
    sourceSequence: 9,
    catalog: { channels: [{ id: "channel", name: "Routing", topic: "Repo alpha", metadata: { secret: "private" } }], pathsByChannelId: { channel: ["channel"] } },
    history: {
      hasMore: true,
      messages: [
        { messageId: "earlier", channelId: "channel", sequence: 8, body: "Inspect alpha", from: { email: "private" } },
        { messageId: "later", channelId: "channel", sequence: 10, body: "Future" },
        { messageId: "other", channelId: "private", sequence: 7, body: "private" },
        { messageId: "recalled", channelId: "channel", sequence: 6, body: "private", recalledAt: "now" },
      ],
    },
  };
  const filtered = launchChannelContext(ctxInput);
  assert.deepEqual([filtered.messages.map((m) => m.messageId), filtered.hierarchy[0].topic, filtered.historyTruncated, JSON.stringify(filtered).includes("private")], [["earlier"], "Repo alpha", true, false]);
  assert.throws(() => launchChannelContext({ ...ctxInput, catalog: { channels: [], pathsByChannelId: {} } }), /unavailable/);
  const hugeCtx = structuredClone(ctxInput);
  hugeCtx.catalog.channels = Array.from({ length: 9 }, (_, i) => ({ id: i === 8 ? "channel" : `parent${i}`, name: "中文".repeat(1000), topic: "\u0000".repeat(3000), summary: "🌍".repeat(3000) }));
  hugeCtx.catalog.pathsByChannelId.channel = hugeCtx.catalog.channels.map((c) => c.id);
  hugeCtx.history.messages = Array.from({ length: 30 }, (_, i) => ({ channelId: "channel", messageId: `m${i}`, sequence: i + 1, body: "中文🌍".repeat(3000) }));
  const boundedCtx = launchChannelContext({ ...hugeCtx, sourceSequence: 31 });
  assert.ok(Buffer.byteLength(JSON.stringify(boundedCtx)) <= 12_000);
  assert.deepEqual([boundedCtx.fieldsTruncated, boundedCtx.hierarchyTruncated, boundedCtx.historyTruncated, boundedCtx.hierarchy.at(-1).channelId], [true, true, true, "channel"]);

  // registrationRepositoryCatalog caching, Unicode 256B description bound, >100 repos, disconnected Spaces.
  const connection = { id: "space:github", spaceId: "space", providerId: "github", providerName: "GitHub", status: "configured", version: 7 };
  let reads = 0;
  let fetches = 0;
  t.mock.method(PostgresAppRepository.prototype, "getConnection", async (i) => { reads += 1; assert.equal(i.connectionId, "space:github"); return { connection }; });
  const reader = registrationRepositoryCatalog({}, { cacheMode: "disabled" }, "space", async () => {
    fetches += 1;
    return [
      { value: "owner/repo-0", private: true, description: "模型路由😀".repeat(200) },
      { value: "owner/repo-1", private: true, description: '\\"\n'.repeat(200) },
      { value: "owner/repo-2", private: true, description: "   " },
      ...Array.from({ length: 147 }, (_, i) => ({ value: `owner/extra-${i}`, private: false })),
    ];
  });
  const catalog = await reader("human");
  assert.deepEqual(await reader("human"), catalog);
  assert.deepEqual([reads, fetches, catalog.repositories.length, catalog.descriptions["owner/repo-2"]], [1, 1, 150, undefined]);
  for (const key of ["owner/repo-0", "owner/repo-1"]) {
    assert.ok(Buffer.byteLength(JSON.stringify(catalog.descriptions[key])) <= 256);
    assert.doesNotMatch(catalog.descriptions[key], /[\uD800-\uDBFF]$/u);
  }
  for (const conn of [null, { ...connection, status: "disconnected" }]) {
    t.mock.method(PostgresAppRepository.prototype, "getConnection", async () => ({ connection: conn }));
    assert.equal(await registrationRepositoryCatalog({}, { cacheMode: "disabled" }, "space", async () => assert.fail("no GitHub lookup"))("human"), undefined);
  }
});
