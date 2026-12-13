import assert from "node:assert/strict";
import { test } from "node:test";
import {
  reconcileBirthplaceBlockDeleted,
  reconcileBirthplaceSummonEditDelta,
  reconcileChannelCollaboratorAction,
  reconcileChannelCollaborators,
  reconcileInlineCollaboratorBlockDelta,
  resolveHandoffHarness,
} from "../src/channel-collaborators-reconcile.ts";

function createFakePort({ canWrite = true, facts = [], birthplaceByMessage = {} } = {}) {
  const calls = [];
  const port = {
    async readCurrentFacts() {
      return { canWrite, facts };
    },
    async spawn(spec, index) {
      calls.push({ op: "spawn", spec, index });
      return { kind: "spawn", target: `@${spec.agent}`, status: "queued", instanceId: `ch:${10 + index}` };
    },
    async switchControl(input) {
      calls.push({ op: "switchControl", ...input });
      return { kind: "reconfigure", target: input.target, status: "applied", detail: `${input.kind} -> ${input.value}` };
    },
    async setGoal(input) {
      calls.push({ op: "setGoal", ...input });
      return { kind: "reconfigure", target: input.target, status: "applied", detail: input.goal ?? "cleared" };
    },
    async handoff(input) {
      calls.push({ op: "handoff", ...input });
      return { kind: "handoff", target: input.target, status: "queued" };
    },
    async stop(input) {
      calls.push({ op: "stop", ...input });
      return { kind: "stop", target: input.target, status: "applied", instanceId: input.instanceId };
    },
    async interrupt(input) {
      calls.push({ op: "interrupt", ...input });
      return { kind: "interrupt", target: input.target, status: "applied", instanceId: input.instanceId };
    },
    async reborn(input) {
      calls.push({ op: "reborn", ...input });
      return { kind: "reborn", target: input.target, status: "queued", instanceId: input.instanceId };
    },
    async syncBirthplace(input) {
      calls.push({ op: "syncBirthplace", ...input });
      return { sourceMessageId: "msg-birthplace", updated: true };
    },
    async listBirthplaceInstances(sourceMessageId) {
      return birthplaceByMessage[sourceMessageId] ?? [];
    },
  };
  return { port, calls };
}

test("self changes only the caller's settings without clearing a goal or removing a peer", async () => {
  const facts = [
    { agent: "codex", ordinal: 1, instanceId: "peer", model: "other" },
    { agent: "codex", ordinal: 2, instanceId: "own", machine: "Mac", repo: "org/repo",
      model: "base", effort: "medium", goal: "finish the test" },
  ];
  const { port, calls } = createFakePort({ facts });
  const apply = declaration => reconcileChannelCollaborators({ declaration, port, selfInstanceId: "own" });
  assert.equal((await apply("self effort:medium")).body.ok, true);
  assert.deepEqual(calls, []);
  assert.equal((await apply("self effort:high")).body.ok, true);
  assert.deepEqual(calls, [
    { op: "switchControl", target: "codex:2", kind: "effort", value: "high" },
    { op: "syncBirthplace", instanceId: "own", ordinal: 2, target: "codex:2",
      mode: { kind: "update", effort: "high" } },
  ]);
  calls.length = 0;
  assert.equal((await apply("self model:other effort:high")).body.ok, true);
  assert.deepEqual(calls.map(item => item.op), ["switchControl", "switchControl", "syncBirthplace"]);
  assert.deepEqual(calls[2].mode, { kind: "update", model: "other", effort: "high" });
});

test("self requires the current writable instance and rejects mixed or malformed declarations", async () => {
  const facts = [{ agent: "codex", ordinal: 1, instanceId: "own" }];
  for (const [selfInstanceId, canWrite] of [[undefined, true], ["gone", true], ["own", false]]) {
    const { port, calls } = createFakePort({ facts, canWrite });
    const result = await reconcileChannelCollaborators({ declaration: "self effort:high", port, selfInstanceId });
    assert.equal(result.status, 403);
    assert.deepEqual(calls, []);
  }
  const { port, calls } = createFakePort({ facts });
  for (const declaration of ["self", "self effort:", "self effort:low effort:high", "self effort:high machine:Mac",
    "self goal:other", "self fast:true", "self model:test repo:org/repo", "self model:test\n@codex:1",
    "@codex:1\nself effort:high", "self pwd:/tmp", "self @codex:1"]) {
    const result = await reconcileChannelCollaborators({ declaration, port, selfInstanceId: "own" });
    assert.equal(result.status, 400, declaration);
    assert.deepEqual(calls, []);
  }
});

function createReadTrackedPort(options) {
  let readCalls = 0;
  const { port, calls } = createFakePort(options);
  return {
    calls,
    getReadCalls: () => readCalls,
    port: {
      ...port,
      async readCurrentFacts() {
        readCalls += 1;
        return port.readCurrentFacts();
      },
    },
  };
}

test("reconcileChannelCollaborators applies stop, handoff, reconfigure (model/effort/goal), and spawn atomically", async () => {
  const { port, calls } = createFakePort({
    facts: [
      { agent: "antigravity", ordinal: 5, instanceId: "ch:5", machine: "Mac", model: "opus", goal: "old goal" },
      { agent: "antigravity", ordinal: 6, instanceId: "ch:6", machine: "srv-a", model: "opus" },
      { agent: "codex", ordinal: 7, instanceId: "ch:7", machine: "srv-a", model: "gpt-5.4" },
    ],
  });

  const result = await reconcileChannelCollaborators({
    declaration: [
      "@antigravity:5  machine:Mac  model:sonnet  effort:high",
      "@antigravity:6  machine:srv-b  model:opus",
      '@claude  machine:srv-a  goal:"build tests"',
    ].join("\n"),
    port,
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.deepEqual(
    calls.map((c) => c.op),
    [
      "stop",
      "syncBirthplace",
      "handoff",
      "syncBirthplace",
      "switchControl",
      "switchControl",
      "setGoal",
      "syncBirthplace",
      "spawn",
    ],
  );
  assert.equal(calls[0].target, "codex:7");
  assert.deepEqual(calls[1].mode, { kind: "remove" });
  assert.equal(calls[2].target, "antigravity:6");
  assert.equal(calls[2].to.machine, "srv-b");
  assert.deepEqual(calls[3].mode, { kind: "update", clearOrdinal: true, agent: "antigravity", machine: "srv-b", model: "opus" });
  assert.equal(calls[4].kind, "model");
  assert.equal(calls[4].value, "sonnet");
  assert.equal(calls[5].kind, "effort");
  assert.equal(calls[5].value, "high");
  assert.equal(calls[6].goal, null);
  assert.deepEqual(calls[7].mode, { kind: "update", model: "sonnet", effort: "high", goal: null });
  assert.equal(calls[8].spec.agent, "claude");
  assert.equal(calls[8].spec.goal, "build tests");
});

test("reconcileChannelCollaborators fails closed on syntax errors, unknown ordinals, and read-only callers with zero side effects", async () => {
  const { port, calls } = createFakePort({
    facts: [{ agent: "antigravity", ordinal: 1, instanceId: "ch:1", model: "opus" }],
  });

  const syntaxErr = await reconcileChannelCollaborators({
    declaration: "@antigravity:1 bogus:123",
    port,
  });
  assert.equal(syntaxErr.status, 400);
  assert.equal(syntaxErr.body.ok, false);
  assert.equal(calls.length, 0);

  const unknownSlot = await reconcileChannelCollaborators({
    declaration: "@antigravity:42 model:opus",
    port,
  });
  assert.equal(unknownSlot.status, 400);
  assert.equal(unknownSlot.body.ok, false);
  assert.equal(calls.length, 0);

  const ro = createFakePort({ canWrite: false });
  const forbidden = await reconcileChannelCollaborators({
    declaration: "@antigravity",
    port: ro.port,
  });
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.body.code, "channel_write_forbidden");
  assert.equal(ro.calls.length, 0);
});

test("reconcileChannelCollaborators is an idempotent zero-side-effect no-op when declaration matches live runtime", async () => {
  const { port, calls } = createFakePort({
    facts: [{ agent: "antigravity", ordinal: 8, instanceId: "ch:8", machine: "srv-a", model: "gemini-3-pro" }],
  });

  const res = await reconcileChannelCollaborators({
    declaration: "@antigravity:8  machine:srv-a  model:gemini-3-pro",
    port,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.deepEqual(res.body.applied, []);
  assert.equal(calls.length, 0);
});

test("reconcileInlineCollaboratorBlockDelta short-circuits prose edits and scopes Option B fence edits cleanly", async () => {
  let readCalls = 0;
  const { port, calls } = createFakePort({
    facts: [
      { agent: "antigravity", ordinal: 5, instanceId: "ch:5", machine: "Mac", model: "opus" },
      { agent: "codex", ordinal: 9, instanceId: "ch:9", machine: "srv", model: "gpt-5.4" },
    ],
  });
  const trackedPort = {
    ...port,
    async readCurrentFacts() {
      readCalls += 1;
      return port.readCurrentFacts();
    },
  };

  // Ordinary prose edit -> zero DB reads, zero side effects.
  const prose = await reconcileInlineCollaboratorBlockDelta({
    previousBody: "Hello world",
    body: "Hello updated world @antigravity:5",
    port: trackedPort,
  });
  assert.equal(prose.ok, true);
  assert.equal(readCalls, 0);
  assert.equal(calls.length, 0);

  // Non-human author (Agent/app message) never reconciles inline collaborator fences.
  const agentMsg = await reconcileInlineCollaboratorBlockDelta({
    previousBody: "",
    body: "```collaborators\n@claude machine:srv\n```",
    port: trackedPort,
    isHumanAuthor: false,
  });
  assert.equal(agentMsg.ok, true);
  assert.equal(readCalls, 0);
  assert.equal(calls.length, 0);

  // Removing @antigravity:5 from an inline block stops :5 ONLY (keeps :9 alive) and spawns @claude.
  const delta = await reconcileInlineCollaboratorBlockDelta({
    previousBody: "```collaborators\n@antigravity:5 machine:Mac model:opus\n```",
    body: "```collaborators\n@claude machine:srv\n```",
    port: trackedPort,
  });
  assert.equal(delta.ok, true);
  assert.equal(readCalls, 1);
  assert.deepEqual(calls.map((c) => c.op), ["stop", "spawn"]);
  assert.equal(calls[0].target, "antigravity:5");
  assert.equal(calls[1].spec.agent, "claude");
});

test("reconcileBirthplaceSummonEditDelta reconciles Doc -> Runtime edits on birthplace blocks without re-writing", async () => {
  const { port: trackedPort, calls, getReadCalls } = createReadTrackedPort({
    facts: [
      { agent: "antigravity", ordinal: 6, instanceId: "ch:6", machine: "srv-a", model: "gemini-3-pro", effort: "high" },
    ],
    birthplaceByMessage: {
      "msg-birth-6": [
        { instanceId: "ch:6", sourceMessageId: "msg-birth-6", selectionIndex: 0, agentName: "antigravity", ordinal: 6 },
      ],
    },
  });

  // Non-summon block -> short-circuits with zero DB reads.
  const noSummon = await reconcileBirthplaceSummonEditDelta({
    sourceMessageId: "msg-birth-6",
    previousBody: "plain prose",
    body: "updated prose",
    port: trackedPort,
  });
  assert.equal(noSummon.ok, true);
  assert.equal(getReadCalls(), 0);
  assert.equal(calls.length, 0);

  // Non-birthplace message -> short-circuits after listBirthplaceInstances (zero readCurrentFacts).
  const notBirthplace = await reconcileBirthplaceSummonEditDelta({
    sourceMessageId: "msg-other",
    previousBody: "@antigravity effort:high",
    body: "@antigravity effort:xhigh",
    port: trackedPort,
  });
  assert.equal(notBirthplace.ok, true);
  assert.equal(getReadCalls(), 0);
  assert.equal(calls.length, 0);

  // Editing effort in place at birthplace -> reconciles live instance WITHOUT calling syncBirthplace.
  const res = await reconcileBirthplaceSummonEditDelta({
    sourceMessageId: "msg-birth-6",
    previousBody: "@antigravity effort:high 帮我看看",
    body: "@antigravity effort:xhigh 帮我看看",
    port: trackedPort,
  });
  assert.equal(res.ok, true);
  assert.equal(getReadCalls(), 1);
  assert.deepEqual(calls, [
    { op: "switchControl", target: "antigravity:6", kind: "effort", value: "xhigh" },
  ]);
});

test("Phase 2 (#110-4 + #115-4): Hub does NOT auto-rewrite user message bodies on launch backfill, Agent connect, or lifecycle API port", async () => {
  const { readFileSync } = await import("node:fs");
  const { resolve } = await import("node:path");
  const hubSrcDir = resolve(import.meta.dirname, "../src");
  const channelMessagesSrc = readFileSync(resolve(hubSrcDir, "channel-messages.ts"), "utf8");
  const postCommitSrc = readFileSync(resolve(hubSrcDir, "product-message-post-commit.ts"), "utf8");
  const instancePortSrc = readFileSync(resolve(hubSrcDir, "runtime-transport/postgres-agent-instance-port.ts"), "utf8");
  const reconcileSrc = readFileSync(resolve(hubSrcDir, "channel-collaborators-reconcile.ts"), "utf8");

  assert.equal(channelMessagesSrc.includes("backfillBirthplaceLaunchConditionsFromPrepared"), false);
  assert.equal(postCommitSrc.includes("backfillBirthplaceLaunchConditionsFromPrepared"), false);
  assert.equal(instancePortSrc.includes("bindBirthplaceInstanceOnConnect"), false);
  assert.equal(reconcileSrc.includes("async syncBirthplace("), false);
});

test("reconcileChannelCollaboratorAction executes stop, interrupt, reborn, handoff, and reconfigure declaratively", async () => {
  const { port, calls } = createFakePort({
    facts: [
      { agent: "claude", ordinal: 1, instanceId: "ch:1", machine: "Mac", model: "opus", effort: "high", goal: "ship" },
    ],
  });

  const stopped = await reconcileChannelCollaboratorAction({
    action: { kind: "stop", target: "@claude:1" },
    port,
  });
  assert.equal(stopped.status, 200);
  assert.equal(stopped.body.ok, true);

  const interrupted = await reconcileChannelCollaboratorAction({
    action: { kind: "interrupt", target: "claude:1" },
    port,
  });
  assert.equal(interrupted.status, 200);

  const reborn = await reconcileChannelCollaboratorAction({
    action: { kind: "reborn", target: "claude:1" },
    port,
  });
  assert.equal(reborn.status, 200);

  const handedOff = await reconcileChannelCollaboratorAction({
    action: { kind: "handoff", target: "claude:1", instanceId: "ch:1", to: { agent: "codex", machine: "srv-b", model: "gpt-5.4" } },
    port,
  });
  assert.equal(handedOff.status, 200);
  assert.equal(calls.find((c) => c.op === "handoff")?.instanceId, "ch:1");

  const reconfigured = await reconcileChannelCollaboratorAction({
    action: { kind: "reconfigure", target: "claude:1", model: "sonnet", effort: null, goal: null },
    port,
  });
  assert.equal(reconfigured.status, 200);

  assert.deepEqual(
    calls.map((c) => c.op),
    [
      "stop",
      "syncBirthplace",
      "interrupt",
      "reborn",
      "handoff",
      "syncBirthplace",
      "switchControl",
      "setGoal",
      "syncBirthplace",
    ],
  );
  assert.deepEqual(calls[1].mode, { kind: "remove" });
  // Reborn is an operational restart and never mutates document spec.
  assert.deepEqual(calls[5].mode, { kind: "update", clearOrdinal: true, agent: "codex", machine: "srv-b", model: "gpt-5.4" });
  assert.equal(calls[6].kind, "model");
  assert.equal(calls[6].value, "sonnet");
  assert.equal(calls[7].goal, null);
  assert.deepEqual(calls[8].mode, { kind: "update", model: "sonnet", effort: null, goal: null });

  const missingOrdinal = await reconcileChannelCollaboratorAction({
    action: { kind: "stop", target: "claude" },
    port,
  });
  assert.equal(missingOrdinal.status, 400);
  assert.equal(missingOrdinal.body.ok, false);

  const ro = createFakePort({ canWrite: false });
  const forbidden = await reconcileChannelCollaboratorAction({
    action: { kind: "stop", target: "claude:1" },
    port: ro.port,
  });
  assert.equal(forbidden.status, 403);

  const stopAllPort = createFakePort({
    facts: [
      { agent: "claude", ordinal: 1, instanceId: "ch:1" },
      { agent: "codex", ordinal: 2, instanceId: "ch:2" },
    ],
  });
  const stoppedAll = await reconcileChannelCollaboratorAction({
    action: { kind: "stop_all", reason: "Channel deleted" },
    port: stopAllPort.port,
  });
  assert.equal(stoppedAll.status, 200);
  assert.equal(stoppedAll.body.ok, true);
  assert.deepEqual(
    stopAllPort.calls.filter((c) => c.op === "stop").map((c) => c.target),
    ["claude:1", "codex:2"],
  );

  // Port with dedicated stopAll also syncs birthplaces cleanly for every stopped instance.
  const bulkCalls = [];
  const bulkStopAllPort = {
    ...stopAllPort.port,
    async stopAll() {
      bulkCalls.push({ op: "stopAll" });
      return [
        { kind: "stop", target: "claude:1", status: "applied", instanceId: "ch:1" },
        { kind: "stop", target: "codex:2", status: "applied", instanceId: "ch:2" },
      ];
    },
    async syncBirthplace(input) {
      bulkCalls.push({ op: "syncBirthplace", ...input });
      return { sourceMessageId: "msg-birthplace", updated: true };
    },
  };
  const bulkResult = await reconcileChannelCollaboratorAction({
    action: { kind: "stop_all", reason: "Clean stop all" },
    port: bulkStopAllPort,
  });
  assert.equal(bulkResult.status, 200);
  assert.equal(bulkResult.body.ok, true);
  assert.deepEqual(
    bulkCalls.map((c) => (c.op === "syncBirthplace" ? `${c.op}:${c.target}:${c.mode.kind}` : c.op)),
    ["stopAll", "syncBirthplace:claude:1:remove", "syncBirthplace:codex:2:remove"],
  );

  assert.equal(resolveHandoffHarness("auto"), undefined);
  assert.equal(resolveHandoffHarness("Auto"), undefined);
  assert.equal(resolveHandoffHarness("antigravity"), "antigravity");
  assert.equal(resolveHandoffHarness("agy"), "antigravity");
  assert.equal(resolveHandoffHarness("claude_code"), "claude");
  assert.equal(resolveHandoffHarness("codex"), "codex");

  const defaultToPort = createFakePort({
    facts: [{ agent: "claude", ordinal: 2, instanceId: "ch:2" }],
  });
  const defaultToHandoff = await reconcileChannelCollaboratorAction({
    action: { kind: "handoff", target: "claude:2", instanceId: "ch:2", to: { agent: "" } },
    port: defaultToPort.port,
  });
  assert.equal(defaultToHandoff.status, 200);
  assert.equal(defaultToPort.calls[0].op, "handoff");
  assert.equal(defaultToPort.calls[0].instanceId, "ch:2");
  assert.equal(defaultToPort.calls[0].to.agent, "auto");
  assert.equal(defaultToPort.calls[0].to.ordinal, 2);
});

test("reconcileBirthplaceBlockDeleted symmetrically stops live born instances without calling syncBirthplace", async () => {
  const { port: trackedPort, calls, getReadCalls } = createReadTrackedPort({
    facts: [
      { agent: "cursor", ordinal: 1, instanceId: "ch:1", machine: "srv-a", model: "default" },
      { agent: "codex", ordinal: 2, instanceId: "ch:2", machine: "srv-a", model: "gpt-5.4" },
    ],
    birthplaceByMessage: {
      "msg-birth-1": [
        { instanceId: "ch:1", sourceMessageId: "msg-birth-1", selectionIndex: 0, agentName: "cursor", ordinal: 1 },
        { instanceId: "ch:99", sourceMessageId: "msg-birth-1", selectionIndex: 1, agentName: "claude", ordinal: 99 },
      ],
    },
  });

  // Non-human origin -> no-op.
  const nonHuman = await reconcileBirthplaceBlockDeleted({
    sourceMessageId: "msg-birth-1",
    port: trackedPort,
    isHumanAuthor: false,
  });
  assert.equal(nonHuman.ok, true);
  assert.equal(getReadCalls(), 0);
  assert.equal(calls.length, 0);

  // Non-birthplace block -> short-circuits after listBirthplaceInstances with zero readCurrentFacts.
  const ordinary = await reconcileBirthplaceBlockDeleted({
    sourceMessageId: "msg-ordinary",
    port: trackedPort,
  });
  assert.equal(ordinary.ok, true);
  assert.equal(getReadCalls(), 0);
  assert.equal(calls.length, 0);

  // Deleting a birthplace block stops only its live born instances and NEVER calls syncBirthplace.
  const deleted = await reconcileBirthplaceBlockDeleted({
    sourceMessageId: "msg-birth-1",
    port: trackedPort,
  });
  assert.equal(deleted.ok, true);
  assert.equal(getReadCalls(), 1);
  assert.deepEqual(calls, [
    { op: "stop", target: "cursor:1", ordinal: 1, instanceId: "ch:1" },
  ]);
});

test("reconcileBirthplaceSummonEditDelta matches bound :N declarations cleanly without sibling drift", async () => {
  const { port, calls } = createReadTrackedPort({
    facts: [
      { agent: "antigravity", ordinal: 2, instanceId: "ch:2", machine: "srv", model: "gemini-3-pro" },
      { agent: "codex", ordinal: 3, instanceId: "ch:3", machine: "Mac", model: "gpt-5.4" },
    ],
    birthplaceByMessage: {
      "msg-bound": [
        { instanceId: "ch:2", sourceMessageId: "msg-bound", selectionIndex: 0, agentName: "antigravity", ordinal: 2 },
        { instanceId: "ch:3", sourceMessageId: "msg-bound", selectionIndex: 1, agentName: "codex", ordinal: 3 },
      ],
    },
  });

  // Deleting `@antigravity:2` stops ONLY `:2`, never touching `:3`.
  const deleted = await reconcileBirthplaceSummonEditDelta({
    sourceMessageId: "msg-bound",
    previousBody: "讨论正文\n\n@antigravity:2 machine:srv model:gemini-3-pro\n@codex:3 machine:Mac model:gpt-5.4",
    body: "讨论正文\n\n@codex:3 machine:Mac model:gpt-5.4",
    port,
  });
  assert.equal(deleted.ok, true);
  assert.deepEqual(calls, [
    { op: "stop", target: "antigravity:2", ordinal: 2, instanceId: "ch:2" },
  ]);

  calls.length = 0;
  // Editing `model:` on bound `@codex:3` reconfigures `:3` in place.
  const reconfigured = await reconcileBirthplaceSummonEditDelta({
    sourceMessageId: "msg-bound",
    previousBody: "讨论正文\n\n@codex:3 machine:Mac model:gpt-5.4",
    body: "讨论正文\n\n@codex:3 machine:Mac model:o3",
    port,
  });
  assert.equal(reconfigured.ok, true);
  assert.deepEqual(calls, [
    { op: "switchControl", target: "codex:3", kind: "model", value: "o3" },
  ]);
});

test("stop reconciles stale presence when target is already offline and forwards instanceId to stopResting", async () => {
  const { readFileSync } = await import("node:fs");
  const { resolve } = await import("node:path");
  const reconcileSrc = readFileSync(resolve(import.meta.dirname, "../src/channel-collaborators-reconcile.ts"), "utf8");

  // Resting stop passes exact instanceId alongside mention so renamed/drifted slots still stop.
  assert.match(reconcileSrc, /intervention\.stopResting\(channelId,\s*\{[\s\S]*instanceId[\s\S]*\}\)/u);
  // Already-offline skipped stops re-push authoritative terminal Instance records so stale UIs clear immediately.
  assert.match(reconcileSrc, /publishChannelPresenceChanged\([\s\S]*reconcileInstanceId/u);
  // Self-reconfigure continuation is strictly scoped to callerInstanceId and frame-only delivery.
  assert.match(reconcileSrc, /if \(instanceId !== callerInstanceId \|\| requestIds\.length === 0\) return;/u);
  assert.match(reconcileSrc, /frameOnly:\s*true/u);
  // Handoff forwards the source's true work site without letting `to.repo`/`to.pwd` shadow conflict detection.
  assert.match(reconcileSrc, /const sourceRepository = metaStr\("remoteRepo"\) \?\? metaStr\("checkoutRepo"\);/u);
});

function createSelfReconfigureHarness(switchControl) {
  const continuations = [];
  const { port } = createFakePort({
    facts: [
      { agent: "antigravity", ordinal: 6, instanceId: "ch:6", machine: "Mac", model: "sonnet", effort: "low" },
    ],
  });
  return {
    continuations,
    port: {
      ...port,
      ...(switchControl ? { switchControl } : {}),
      async continueSelfReconfigure(input) {
        continuations.push(input);
      },
    },
  };
}

test("self-reconfigure triggers continueSelfReconfigure once with both switchRequestIds and never leaks internal fields", async () => {
  let seq = 0;
  const { port, continuations } = createSelfReconfigureHarness(async (input) => {
    seq += 1;
    return {
      kind: "reconfigure",
      target: input.target,
      status: "queued",
      instanceId: "ch:6",
      detail: `${input.kind} -> ${input.value}`,
      switchRequestId: `req-${seq}`,
      changed: true,
    };
  });

  const res = await reconcileChannelCollaborators({
    declaration: "@antigravity:6  machine:Mac  model:opus  effort:high",
    port,
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(continuations.length, 1);
  assert.deepEqual(continuations[0], {
    instanceId: "ch:6",
    target: "antigravity:6",
    requestIds: ["req-1", "req-2"],
    summary: "model=opus, effort=high",
  });
  for (const entry of res.body.applied) {
    assert.equal("switchRequestId" in entry, false);
    assert.equal("changed" in entry, false);
  }
});

test("failed, no-op, or goal-only reconfigure never triggers continueSelfReconfigure", async () => {
  // Partial failure: model succeeds, effort fails -> must NOT auto-continue.
  const partialFailHarness = createSelfReconfigureHarness(async (input) => (
    input.kind === "effort"
      ? { kind: "reconfigure", target: input.target, status: "error", detail: "effort unsupported" }
      : {
          kind: "reconfigure",
          target: input.target,
          status: "queued",
          instanceId: "ch:6",
          detail: `model -> ${input.value}`,
          switchRequestId: "req-model",
          changed: true,
        }
  ));
  const partialFail = await reconcileChannelCollaborators({
    declaration: "@antigravity:6  machine:Mac  model:opus  effort:xhigh",
    port: partialFailHarness.port,
  });
  assert.equal(partialFail.body.ok, false);
  assert.equal(partialFailHarness.continuations.length, 0);

  // No-op switch (changed: false) -> must NOT auto-continue.
  const noOpHarness = createSelfReconfigureHarness(async (input) => ({
    kind: "reconfigure",
    target: input.target,
    status: "applied",
    instanceId: "ch:6",
    detail: `${input.kind} -> ${input.value}`,
    switchRequestId: "req-noop",
    changed: false,
  }));
  const noOp = await reconcileChannelCollaborators({
    declaration: "@antigravity:6  machine:Mac  model:sonnet  effort:high",
    port: noOpHarness.port,
  });
  assert.equal(noOp.body.ok, true);
  assert.equal(noOpHarness.continuations.length, 0);

  // Goal-only reconfigure -> must NOT auto-continue.
  const goalOnlyHarness = createSelfReconfigureHarness();
  const goalOnly = await reconcileChannelCollaborators({
    declaration: '@antigravity:6  machine:Mac  model:sonnet  effort:low  goal:"ship tests"',
    port: goalOnlyHarness.port,
  });
  assert.equal(goalOnly.body.ok, true);
  assert.equal(goalOnlyHarness.continuations.length, 0);
});
