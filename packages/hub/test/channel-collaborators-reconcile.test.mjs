import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { Hono } from "hono";
import {
  CHANNEL_CONTROL_CONTRACT,
  CHANNEL_CREATE_KEY_HEADER,
  HUB_ROUTES,
  channelCreateId,
  sha256Hex,
} from "@xmatrix/protocol";
const protocol = {
  CHANNEL_CONTROL_CONTRACT,
  CHANNEL_CREATE_KEY_HEADER,
  HUB_ROUTES,
  channelCreateId,
  sha256Hex,
};
import {
  reconcileBirthplaceBlockDeleted,
  reconcileBirthplaceSummonEditDelta,
  reconcileChannelCollaboratorAction,
  reconcileChannelCollaborators,
  reconcileInlineCollaboratorBlockDelta,
  resolveHandoffHarness,
} from "../src/channel-collaborators-reconcile.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

const loadChannelAgentRoutes = await compileCommonJsSourceModule(new URL("../src/index-routes-channel-agent.ts", import.meta.url));
const loadAgentLaunchRoutes = await compileCommonJsSourceModule(new URL("../src/index-routes-agent-launch.ts", import.meta.url));
const AGENT_RUN = { runId: "run-alpha", instanceId: "instance-alpha", agentId: "agent-alpha", agentName: "codex", channelId: "channel-own", ownerUserId: "owner-1", spaceId: "space-own", executionKey: "exec-alpha", permissions: [] };

function createFakePort({ canWrite = true, facts = [], birthplaceByMessage = {}, switchControl, stopAll } = {}) {
  const calls = [];
  const continuations = [];
  let readCalls = 0;
  const port = {
    async readCurrentFacts() { readCalls += 1; return { canWrite, facts }; },
    async spawn(spec, index) { calls.push({ op: "spawn", spec, index }); return { kind: "spawn", target: `@${spec.agent}`, status: "queued", instanceId: `ch:${10 + index}` }; },
    async switchControl(input) {
      calls.push({ op: "switchControl", ...input });
      return switchControl ? switchControl(input) : { kind: "reconfigure", target: input.target, status: "applied", detail: `${input.kind} -> ${input.value}` };
    },
    async setGoal(input) { calls.push({ op: "setGoal", ...input }); return { kind: "reconfigure", target: input.target, status: "applied", detail: input.goal ?? "cleared" }; },
    async handoff(input) { calls.push({ op: "handoff", ...input }); return { kind: "handoff", target: input.target, status: "queued" }; },
    async stop(input) { calls.push({ op: "stop", ...input }); return { kind: "stop", target: input.target, status: "applied", instanceId: input.instanceId }; },
    async interrupt(input) { calls.push({ op: "interrupt", ...input }); return { kind: "interrupt", target: input.target, status: "applied", instanceId: input.instanceId }; },
    async reborn(input) { calls.push({ op: "reborn", ...input }); return { kind: "reborn", target: input.target, status: "queued", instanceId: input.instanceId }; },
    async syncBirthplace(input) { calls.push({ op: "syncBirthplace", ...input }); return { sourceMessageId: "msg-birthplace", updated: true }; },
    async listBirthplaceInstances(id) { return birthplaceByMessage[id] ?? []; },
    async continueSelfReconfigure(input) { continuations.push(input); },
    ...(stopAll ? { stopAll: async () => { calls.push({ op: "stopAll" }); return stopAll(); } } : {}),
  };
  return { port, calls, continuations, getReadCalls: () => readCalls };
}

test("reconcileChannelCollaborators: self scope, atomic diff (stop/handoff/reconfigure/spawn), idempotency, and fail-closed validation", async () => {
  const selfFacts = [
    { agent: "codex", ordinal: 1, instanceId: "peer", model: "other" },
    { agent: "codex", ordinal: 2, instanceId: "own", machine: "Mac", repo: "org/repo", model: "base", effort: "medium", goal: "finish" },
  ];
  const s = createFakePort({ facts: selfFacts });
  assert.equal((await reconcileChannelCollaborators({ declaration: "self effort:medium", port: s.port, selfInstanceId: "own" })).body.ok, true);
  assert.deepEqual(s.calls, []);
  assert.equal((await reconcileChannelCollaborators({ declaration: "self effort:high", port: s.port, selfInstanceId: "own" })).body.ok, true);
  assert.deepEqual(s.calls, [
    { op: "switchControl", target: "codex:2", kind: "effort", value: "high" },
    { op: "syncBirthplace", instanceId: "own", ordinal: 2, target: "codex:2", mode: { kind: "update", effort: "high" } },
  ]);
  s.calls.length = 0;
  await reconcileChannelCollaborators({ declaration: "self model:other effort:high", port: s.port, selfInstanceId: "own" });
  assert.deepEqual(s.calls.map((c) => c.op), ["switchControl", "switchControl", "syncBirthplace"]);

  for (const [selfInstanceId, canWrite] of [[undefined, true], ["gone", true], ["own", false]]) {
    const f = createFakePort({ facts: [{ agent: "codex", ordinal: 1, instanceId: "own" }], canWrite });
    assert.equal((await reconcileChannelCollaborators({ declaration: "self effort:high", port: f.port, selfInstanceId })).status, 403);
    assert.deepEqual(f.calls, []);
  }
  const badPort = createFakePort({ facts: [{ agent: "codex", ordinal: 1, instanceId: "own" }] });
  for (const decl of ["self", "self effort:", "self effort:low effort:high", "self effort:high machine:Mac", "self goal:other", "self fast:true", "self model:t repo:o/r", "self model:t\n@codex:1", "@codex:1\nself effort:high", "self pwd:/tmp", "self @codex:1"]) {
    assert.equal((await reconcileChannelCollaborators({ declaration: decl, port: badPort.port, selfInstanceId: "own" })).status, 400, decl);
  }
  assert.deepEqual(badPort.calls, []);

  // Full atomic diff.
  const full = createFakePort({
    facts: [
      { agent: "antigravity", ordinal: 5, instanceId: "ch:5", machine: "Mac", model: "opus", goal: "old" },
      { agent: "antigravity", ordinal: 6, instanceId: "ch:6", machine: "srv-a", model: "opus" },
      { agent: "codex", ordinal: 7, instanceId: "ch:7", machine: "srv-a", model: "gpt-5.4" },
    ],
  });
  const res = await reconcileChannelCollaborators({
    declaration: '@antigravity:5  machine:Mac  model:sonnet  effort:high\n@antigravity:6  machine:srv-b  model:opus\n@claude  machine:srv-a  goal:"build tests"',
    port: full.port,
  });
  assert.equal(res.status, 200);
  assert.deepEqual(full.calls.map((c) => c.op), ["stop", "syncBirthplace", "handoff", "syncBirthplace", "switchControl", "switchControl", "setGoal", "syncBirthplace", "spawn"]);
  assert.deepEqual([full.calls[0].target, full.calls[2].to.machine, full.calls[4].value, full.calls[5].value, full.calls[6].goal, full.calls[8].spec.goal], ["codex:7", "srv-b", "sonnet", "high", null, "build tests"]);

  // Fail closed & idempotent no-op.
  const errPort = createFakePort({ facts: [{ agent: "antigravity", ordinal: 1, instanceId: "ch:1", machine: "srv-a", model: "opus" }] });
  assert.equal((await reconcileChannelCollaborators({ declaration: "@antigravity:1 bogus:123", port: errPort.port })).status, 400);
  assert.equal((await reconcileChannelCollaborators({ declaration: "@antigravity:42 model:opus", port: errPort.port })).status, 400);
  assert.deepEqual((await reconcileChannelCollaborators({ declaration: "@antigravity:1 machine:srv-a model:opus", port: errPort.port })).body.applied, []);
  assert.equal(errPort.calls.length, 0);
  assert.equal((await reconcileChannelCollaborators({ declaration: "@antigravity", port: createFakePort({ canWrite: false }).port })).body.code, "channel_write_forbidden");
});

test("inline collaborator fence, birthplace edit/delete deltas, imperative actions, and self-reconfigure continuation", async () => {
  const inline = createFakePort({
    facts: [
      { agent: "antigravity", ordinal: 5, instanceId: "ch:5", machine: "Mac", model: "opus" },
      { agent: "codex", ordinal: 9, instanceId: "ch:9", machine: "srv", model: "gpt-5.4" },
    ],
  });
  await reconcileInlineCollaboratorBlockDelta({ previousBody: "Hi", body: "Hi @antigravity:5", port: inline.port });
  await reconcileInlineCollaboratorBlockDelta({ previousBody: "", body: "```collaborators\n@claude machine:srv\n```", port: inline.port, isHumanAuthor: false });
  assert.equal(inline.getReadCalls(), 0);
  await reconcileInlineCollaboratorBlockDelta({ previousBody: "```collaborators\n@antigravity:5 machine:Mac model:opus\n```", body: "```collaborators\n@claude machine:srv\n```", port: inline.port });
  assert.deepEqual(inline.calls.map((c) => [c.op, c.target ?? c.spec?.agent]), [["stop", "antigravity:5"], ["spawn", "claude"]]);

  const bp = createFakePort({
    facts: [
      { agent: "antigravity", ordinal: 6, instanceId: "ch:6", machine: "srv-a", model: "gemini-3-pro", effort: "high" },
      { agent: "codex", ordinal: 3, instanceId: "ch:3", machine: "Mac", model: "gpt-5.4" },
    ],
    birthplaceByMessage: {
      "msg-b": [
        { instanceId: "ch:6", sourceMessageId: "msg-b", selectionIndex: 0, agentName: "antigravity", ordinal: 6 },
        { instanceId: "ch:3", sourceMessageId: "msg-b", selectionIndex: 1, agentName: "codex", ordinal: 3 },
        { instanceId: "ch:99", sourceMessageId: "msg-b", selectionIndex: 2, agentName: "claude", ordinal: 99 },
      ],
    },
  });
  await reconcileBirthplaceSummonEditDelta({ sourceMessageId: "msg-b", previousBody: "plain", body: "plain2", port: bp.port });
  await reconcileBirthplaceSummonEditDelta({ sourceMessageId: "msg-other", previousBody: "@antigravity effort:high", body: "@antigravity effort:xhigh", port: bp.port });
  await reconcileBirthplaceBlockDeleted({ sourceMessageId: "msg-b", port: bp.port, isHumanAuthor: false });
  await reconcileBirthplaceBlockDeleted({ sourceMessageId: "msg-other", port: bp.port });
  assert.equal(bp.getReadCalls(), 0);

  await reconcileBirthplaceSummonEditDelta({ sourceMessageId: "msg-b", previousBody: "@antigravity effort:high hi", body: "@antigravity effort:xhigh hi", port: bp.port });
  await reconcileBirthplaceSummonEditDelta({ sourceMessageId: "msg-b", previousBody: "@antigravity:6 machine:srv-a\n@codex:3 model:gpt-5.4", body: "@codex:3 model:o3", port: bp.port });
  await reconcileBirthplaceBlockDeleted({ sourceMessageId: "msg-b", port: bp.port });
  assert.deepEqual(bp.calls.map((c) => [c.op, c.target, c.value ?? null]), [
    ["switchControl", "antigravity:6", "xhigh"],
    ["stop", "antigravity:6", null],
    ["switchControl", "codex:3", "o3"],
    ["stop", "antigravity:6", null],
    ["stop", "codex:3", null],
  ]);

  // Declarative actions & stop_all & resolveHandoffHarness.
  const act = createFakePort({ facts: [{ agent: "claude", ordinal: 1, instanceId: "ch:1", machine: "Mac", model: "opus", effort: "high", goal: "ship" }] });
  for (const action of [
    { kind: "stop", target: "@claude:1" },
    { kind: "interrupt", target: "claude:1" },
    { kind: "reborn", target: "claude:1" },
    { kind: "handoff", target: "claude:1", instanceId: "ch:1", to: { agent: "codex", machine: "srv-b", model: "gpt-5.4" } },
    { kind: "reconfigure", target: "claude:1", model: "sonnet", effort: null, goal: null },
  ]) assert.equal((await reconcileChannelCollaboratorAction({ action, port: act.port })).status, 200);
  assert.deepEqual(act.calls.map((c) => c.op), ["stop", "syncBirthplace", "interrupt", "reborn", "handoff", "syncBirthplace", "switchControl", "setGoal", "syncBirthplace"]);
  assert.equal((await reconcileChannelCollaboratorAction({ action: { kind: "stop", target: "claude" }, port: act.port })).status, 400);
  assert.equal((await reconcileChannelCollaboratorAction({ action: { kind: "stop", target: "claude:1" }, port: createFakePort({ canWrite: false }).port })).status, 403);

  const bulk = createFakePort({
    facts: [{ agent: "claude", ordinal: 1, instanceId: "ch:1" }, { agent: "codex", ordinal: 2, instanceId: "ch:2" }],
    stopAll: async () => [{ kind: "stop", target: "claude:1", status: "applied", instanceId: "ch:1" }, { kind: "stop", target: "codex:2", status: "applied", instanceId: "ch:2" }],
  });
  await reconcileChannelCollaboratorAction({ action: { kind: "stop_all", reason: "Clean" }, port: bulk.port });
  assert.deepEqual(bulk.calls.map((c) => c.op), ["stopAll", "syncBirthplace", "syncBirthplace"]);

  const defH = createFakePort({ facts: [{ agent: "claude", ordinal: 2, instanceId: "ch:2" }] });
  await reconcileChannelCollaboratorAction({ action: { kind: "handoff", target: "claude:2", instanceId: "ch:2", to: { agent: "" } }, port: defH.port });
  assert.deepEqual([defH.calls[0].to.agent, defH.calls[0].to.ordinal], ["auto", 2]);
  assert.deepEqual(["auto", "Auto", "antigravity", "agy", "claude_code", "codex"].map(resolveHandoffHarness), [undefined, undefined, "antigravity", "antigravity", "claude", "codex"]);

  // Self-reconfigure continuation triggers only on changed full-success model/effort switches.
  let seq = 0;
  const okRe = createFakePort({
    facts: [{ agent: "antigravity", ordinal: 6, instanceId: "ch:6", machine: "Mac", model: "sonnet", effort: "low" }],
    switchControl: async (i) => ({ kind: "reconfigure", target: i.target, status: "queued", instanceId: "ch:6", detail: `${i.kind}->${i.value}`, switchRequestId: `req-${++seq}`, changed: true }),
  });
  const reRes = await reconcileChannelCollaborators({ declaration: "@antigravity:6 machine:Mac model:opus effort:high", port: okRe.port });
  assert.deepEqual(okRe.continuations, [{ instanceId: "ch:6", target: "antigravity:6", requestIds: ["req-1", "req-2"], summary: "model=opus, effort=high" }]);
  assert.ok(reRes.body.applied.every((e) => !("switchRequestId" in e) && !("changed" in e)));

  const partial = createFakePort({
    facts: [{ agent: "antigravity", ordinal: 6, instanceId: "ch:6", machine: "Mac", model: "sonnet", effort: "low" }],
    switchControl: async (i) => i.kind === "effort" ? { kind: "reconfigure", target: i.target, status: "error", detail: "bad" } : { kind: "reconfigure", target: i.target, status: "queued", instanceId: "ch:6", switchRequestId: "r", changed: true },
  });
  assert.equal((await reconcileChannelCollaborators({ declaration: "@antigravity:6 machine:Mac model:opus effort:xhigh", port: partial.port })).body.ok, false);
  assert.equal(partial.continuations.length, 0);

  const noopSwitch = createFakePort({
    facts: [{ agent: "antigravity", ordinal: 6, instanceId: "ch:6", machine: "Mac", model: "sonnet", effort: "low" }],
    switchControl: async (i) => ({ kind: "reconfigure", target: i.target, status: "applied", instanceId: "ch:6", switchRequestId: "r", changed: false }),
  });
  await reconcileChannelCollaborators({ declaration: "@antigravity:6 machine:Mac model:sonnet effort:high", port: noopSwitch.port });
  assert.equal(noopSwitch.continuations.length, 0);

  // Source-level invariants (Phase 2 #110-4/#115-4 + stale presence + frameOnly).
  const srcDir = resolve(import.meta.dirname, "../src");
  const reconcileSrc = readFileSync(resolve(srcDir, "channel-collaborators-reconcile.ts"), "utf8");
  assert.equal(readFileSync(resolve(srcDir, "channel-messages.ts"), "utf8").includes("backfillBirthplaceLaunchConditionsFromPrepared"), false);
  assert.equal(readFileSync(resolve(srcDir, "product-message-post-commit.ts"), "utf8").includes("backfillBirthplaceLaunchConditionsFromPrepared"), false);
  assert.equal(readFileSync(resolve(srcDir, "runtime-transport/postgres-agent-instance-port.ts"), "utf8").includes("bindBirthplaceInstanceOnConnect"), false);
  assert.equal(reconcileSrc.includes("async syncBirthplace("), false);
  assert.match(reconcileSrc, /intervention\.stopResting\(channelId,\s*\{[\s\S]*instanceId[\s\S]*\}\)/u);
  assert.match(reconcileSrc, /publishChannelPresenceChanged\([\s\S]*reconcileInstanceId/u);
  assert.match(reconcileSrc, /if \(instanceId !== callerInstanceId \|\| requestIds\.length === 0\) return;/u);
  assert.match(reconcileSrc, /frameOnly:\s*true/u);
  assert.match(reconcileSrc, /const sourceRepository = metaStr\("remoteRepo"\) \?\? metaStr\("checkoutRepo"\);/u);
  assert.match(reconcileSrc, /usageLimitHandoff:\s*true,\s*recoverySourceMessageId:\s*usageLimitFailureMessageId/u);
});

test("reconcile & agent-launch HTTP routes enforce Agent Run delegation, Human-only imperative actions, and trusted selfInstanceId", async () => {
  const noop = () => {};
  const deny = new Set(["channel-other-space"]);
  const delegationChecks = [];
  const agentRunDelegationDenied = async (_env, run, channelIds) => {
    delegationChecks.push({ runId: run.runId, channelIds });
    return channelIds.some((id) => deny.has(id)) ? Response.json({ error: "denied", code: "forbidden" }, { status: 403 }) : null;
  };
  const sharedStub = {
    requireAuth: async (req) => req.headers.get("authorization") === "Bearer human"
      ? { id: "owner-1", email: "o@e.test", name: "Owner" }
      : { id: "owner-1", email: "o@e.test", name: "Owner", agentRun: AGENT_RUN },
    requireHumanAuth: (u) => u,
    requireMachineDaemonAuth: async () => { throw new Error("unused"); },
    actorUserId: (u) => u.agentRun?.ownerUserId || u.id,
    getRelayRuntime: () => ({}),
    productCommandId: () => "cmd-1",
    privateResponse: (r) => r,
    hasMeaningfulProductField: () => false,
    jsonErrors: (_c, fn) => fn(),
    requestErrorResponse: (c, e) => c.json({ error: String(e) }, 500),
  };

  const reconcileCalls = [], actionCalls = [], portCreations = [];
  const chApp = new Hono();
  loadChannelAgentRoutes((spec) => ({
    "@xmatrix/protocol": protocol,
    "@xmatrix/core-mbt": { spaceAgentRunChannelCreateAllowed: () => true, spaceAgentRunChannelMoveAllowed: () => true },
    "@xmatrix/db": { ControlError: Error, PostgresAgentChannelAccessRepository: class {} },
    "./index-shared": sharedStub,
    "./agent-run-channel-delegation": { agentRunCreatedByMetadata: () => ({}), agentRunDelegationDenied },
    "./runtime-transport/domain-socket-route": { PUBLIC_DOMAIN_SOCKET_PATHS: [], routeDomainSocket: noop },
    "./channel-collaborators-reconcile": {
      createChannelCollaboratorReconcilePort: (i) => { portCreations.push(i); return i; },
      reconcileChannelCollaborators: async (i) => { reconcileCalls.push(i); return { status: 200, body: { ok: true, applied: [] } }; },
      reconcileChannelCollaboratorAction: async (i) => { actionCalls.push(i); return { status: 200, body: { ok: true, applied: [] } }; },
    },
  }[spec] ?? new Proxy({}, { get: () => noop }))).registerIndexRoutesChannelAgent(chApp);

  const postReconcile = (ch, body, tok = "agent") => chApp.request(`/api/channels/${ch}/collaborators/reconcile`, { method: "POST", headers: { authorization: `Bearer ${tok}`, "content-type": "application/json" }, body: JSON.stringify(body) }, {});
  assert.equal((await postReconcile("channel-other-space", { declaration: "" })).status, 403);
  assert.equal((await postReconcile("channel-other-space", { action: { kind: "stop_all" } })).status, 403);
  assert.equal((await postReconcile("channel-own", { declaration: "@codex:1" })).status, 200);
  const imp = await postReconcile("channel-own", { action: { kind: "stop_all" } });
  assert.deepEqual([imp.status, (await imp.json()).code], [403, protocol.CHANNEL_CONTROL_CONTRACT.singleMessageWriteBoundary.rejectionCode]);
  assert.equal((await postReconcile("channel-other-space", { declaration: "@codex:1" }, "human")).status, 200);
  assert.equal((await postReconcile("channel-other-space", { action: { kind: "stop_all" } }, "human")).status, 200);

  reconcileCalls.length = 0;
  for (const [ch, tok] of [["channel-own", "agent"], ["channel-own", "human"], ["channel-elsewhere", "agent"]]) {
    await postReconcile(ch, { declaration: "self effort:high", selfInstanceId: "forged" }, tok);
  }
  assert.deepEqual(reconcileCalls.map((c) => c.selfInstanceId), [AGENT_RUN.instanceId, undefined, undefined]);

  const queryCalls = [], retryCalls = [], dispatchCalls = [];
  const launchApp = new Hono();
  loadAgentLaunchRoutes((spec) => ({
    hono: { Hono },
    "./index-shared": sharedStub,
    "./agent-run-channel-delegation": { agentRunDelegationDenied },
    "./runtime": { runtimePlacement: () => ({}), runtimeRepository: () => ({ queryAgentLaunches: async (i) => { queryCalls.push(i); return { launches: [] }; }, retryAgentLaunch: async (i) => { retryCalls.push(i); return { ok: true }; } }) },
    "./runtime-repository": { runtimePlacement: () => ({}), runtimeRepository: () => ({ queryAgentLaunches: async (i) => { queryCalls.push(i); return { launches: [] }; }, retryAgentLaunch: async (i) => { retryCalls.push(i); return { ok: true }; } }) },
    "./postgres-message-authority": { postgresCachedMessageRoute: async (_e, ch) => ({ placement: { spaceId: "sp-1", channelId: ch }, fromCache: false }), evictCachedMessageRoute: noop },
    "./postgres-agent-launch-publish": { dispatchPreparedAgentLaunches: async (i) => { dispatchCalls.push(i); } },
  }[spec] ?? new Proxy({}, { get: () => noop }))).registerAgentLaunchRoutes(launchApp);

  const postLaunch = (url, body, tok) => launchApp.request(url, { method: "POST", headers: { authorization: `Bearer ${tok}`, "content-type": "application/json" }, body: JSON.stringify(body) }, {});
  assert.equal((await postLaunch("/api/channels/channel-other-space/agent-launches/query", { sourceMessageIds: ["m1"] }, "agent")).status, 403);
  assert.equal((await postLaunch("/api/agent-launches/l-1/retry", { channelId: "channel-other-space" }, "agent")).status, 403);
  assert.equal((await postLaunch("/api/channels/channel-other-space/agent-launches/query", { sourceMessageIds: ["m1"] }, "human")).status, 200);
  assert.equal((await postLaunch("/api/agent-launches/l-1/retry", { channelId: "channel-other-space" }, "human")).status, 200);
  assert.deepEqual([queryCalls.length, retryCalls.length, dispatchCalls.length, portCreations.length, actionCalls.length], [1, 1, 1, 7, 1]);
  assert.ok(delegationChecks.length >= 6);
});
