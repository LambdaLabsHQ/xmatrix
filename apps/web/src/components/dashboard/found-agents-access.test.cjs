"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { agentPresetById } = require("@xmatrix/protocol");
const {
  accessConfirmationKey,
  buildConfirmedAccessMap,
  compactFullAccessTokens,
  deriveInlineCandidateAccess,
  effectiveInlineMode,
  isCandidateSelected,
  isCandidateSignedOut,
  isResolvedEnvironmentState,
  lookupConfirmedAccess,
  orderFoundCandidates,
} = require("./found-agents-access.ts");

test("deriveInlineCandidateAccess falls back to real preset grant and modes before Hub answers", () => {
  const codex = agentPresetById("codex");
  const deepseek = agentPresetById("deepseek");

  const codexAccess = deriveInlineCandidateAccess(codex, undefined, true);
  assert.equal(codexAccess.resolved, false);
  assert.equal(codexAccess.loading, true);
  assert.equal(codexAccess.confirmedMode, null);
  assert.deepEqual(codexAccess.modes, ["full", "ask"]);
  assert.deepEqual(compactFullAccessTokens(codexAccess.fullAccess), [
    "sandbox=danger-full-access",
    "approvalPolicy=never",
  ]);

  const deepseekAccess = deriveInlineCandidateAccess(deepseek, {}, false);
  assert.equal(deepseekAccess.resolved, false);
  assert.deepEqual(deepseekAccess.modes, ["full"]);
  assert.equal(effectiveInlineMode(deepseekAccess, "ask"), "full");
});

test("deriveInlineCandidateAccess respects Hub confirmed mode and omits it from buildConfirmedAccessMap", () => {
  const codex = agentPresetById("codex");
  const claude = agentPresetById("claude");

  const confirmedState = {
    key: { ownerUserId: "u1", machineId: "m1", harness: "codex" },
    version: 2,
    environment: {
      schemaVersion: 1,
      enabled: true,
      models: [],
      description: "",
      availability: "unknown",
      capabilities: [],
      launch: { runtime: "codex", runtimeArgs: [], access: "ask" },
    },
    fullAccess: { mode: "full", args: [], env: {}, session: { sandbox: "danger-full-access" }, approvesRequests: true },
    accessModes: ["full", "ask"],
  };
  const unconfirmedState = {
    key: { ownerUserId: "u1", machineId: "m1", harness: "claude" },
    version: 0,
    environment: null,
    fullAccess: { mode: "full", args: ["--dangerously-skip-permissions"], env: {}, session: {}, approvesRequests: true },
    accessModes: ["full", "ask"],
  };

  assert.equal(isResolvedEnvironmentState(confirmedState), true);
  assert.equal(isResolvedEnvironmentState({}), false);

  const codexAccess = deriveInlineCandidateAccess(codex, confirmedState, false);
  const claudeAccess = deriveInlineCandidateAccess(claude, unconfirmedState, false);
  assert.equal(codexAccess.confirmedMode, "ask");
  assert.equal(effectiveInlineMode(codexAccess, "full"), "ask");
  assert.equal(claudeAccess.confirmedMode, null);
  assert.equal(effectiveInlineMode(claudeAccess, "ask"), "ask");

  const candidates = [
    { id: "c-codex", key: { machineId: "m1", harness: "codex" } },
    { id: "c-claude", key: { machineId: "m1", harness: "claude" } },
  ];
  const accessById = new Map([
    ["c-codex", codexAccess],
    ["c-claude", claudeAccess],
  ]);
  const chosen = new Map([["c-claude", "ask"]]);
  const confirmed = buildConfirmedAccessMap(candidates, accessById, chosen);

  assert.equal(lookupConfirmedAccess(confirmed, { machineId: "m1", harness: "codex" }), undefined);
  assert.equal(lookupConfirmedAccess(confirmed, { machineId: "m1", harness: "claude" }), "ask");
});

test("multi-machine candidates with the same harness keep distinct confirmed access modes", () => {
  const codex = agentPresetById("codex");
  const access = deriveInlineCandidateAccess(codex, { version: 0, environment: null }, false);
  const candidates = [
    { id: "mac-codex", key: { machineId: "mac", harness: "codex" } },
    { id: "linux-codex", key: { machineId: "linux", harness: "codex" } },
  ];
  const accessById = new Map([
    ["mac-codex", access],
    ["linux-codex", access],
  ]);
  const chosen = new Map([
    ["mac-codex", "ask"],
    ["linux-codex", "full"],
  ]);

  const confirmed = buildConfirmedAccessMap(candidates, accessById, chosen);
  assert.equal(confirmed.get(accessConfirmationKey({ machineId: "mac", harness: "codex" })), "ask");
  assert.equal(confirmed.get(accessConfirmationKey({ machineId: "linux", harness: "codex" })), "full");
  assert.equal(lookupConfirmedAccess(confirmed, { machineId: "mac", harness: "codex" }), "ask");
  assert.equal(lookupConfirmedAccess(confirmed, { machineId: "linux", harness: "codex" }), "full");
  // Backward compatibility with legacy harness-keyed maps
  assert.equal(lookupConfirmedAccess(new Map([["codex", "ask"]]), { machineId: "other", harness: "codex" }), "ask");
});

test("orderFoundCandidates places ready candidates ahead of signed-out ones and defaults signed-out unchecked", () => {
  const candidates = [
    { id: "claude", loginState: "signed_out", preset: { displayName: "Claude Code" }, machineName: "Mac" },
    { id: "codex", loginState: "signed_in", preset: { displayName: "Codex" }, machineName: "Mac" },
    { id: "cursor", loginState: "signed_out", preset: { displayName: "Cursor" }, machineName: "Mac" },
    { id: "deepseek", loginState: undefined, preset: { displayName: "DeepSeek Harness" }, machineName: "Mac" },
  ];

  const ordered = orderFoundCandidates(candidates);
  assert.deepEqual(ordered.map((c) => c.id), ["codex", "deepseek", "claude", "cursor"]);
  assert.equal(isCandidateSignedOut(ordered[0]), false);
  assert.equal(isCandidateSignedOut(ordered[1]), false);
  assert.equal(isCandidateSignedOut(ordered[2]), true);

  const emptyOverrides = new Map();
  assert.equal(isCandidateSelected(ordered[0], emptyOverrides), true);
  assert.equal(isCandidateSelected(ordered[1], emptyOverrides), true);
  assert.equal(isCandidateSelected(ordered[2], emptyOverrides), false);
  assert.equal(isCandidateSelected(ordered[3], emptyOverrides), false);

  const overrides = new Map([["claude", true], ["codex", false]]);
  assert.equal(isCandidateSelected(ordered[0], overrides), false);
  assert.equal(isCandidateSelected(ordered[2], overrides), true);
});
