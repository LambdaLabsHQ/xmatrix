const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  buildHandoffSuccessorOptions,
  formatHandoffError,
  stripInstanceOrdinalSuffix,
} = require("./handoff-candidates.ts");

test("stripInstanceOrdinalSuffix removes leading @ and trailing :ordinal cleanly", () => {
  assert.equal(stripInstanceOrdinalSuffix("@codex:1"), "codex");
  assert.equal(stripInstanceOrdinalSuffix("codex:12"), "codex");
  assert.equal(stripInstanceOrdinalSuffix("＠antigravity:3"), "antigravity");
  assert.equal(stripInstanceOrdinalSuffix("Claude Code"), "Claude Code");
  assert.equal(stripInstanceOrdinalSuffix("  @claude  "), "claude");
});

test("buildHandoffSuccessorOptions lists Auto first and excludes only the exact source binding", () => {
  const registrations = [
    {
      key: { spaceId: "sp-1", ownerUserId: "u-1", machineId: "mac-a", harness: "codex" },
      displayName: "Codex",
      machineName: "MacBook",
      state: "enabled",
    },
    {
      key: { spaceId: "sp-1", ownerUserId: "u-1", machineId: "mac-a", harness: "claude" },
      displayName: "Claude",
      machineName: "MacBook",
      state: "enabled",
    },
    {
      key: { spaceId: "sp-1", ownerUserId: "u-1", machineId: "mac-b", harness: "agy" },
      displayName: "Antigravity",
      machineName: "Server",
      state: "enabled",
    },
    {
      key: { spaceId: "sp-1", ownerUserId: "u-1", machineId: "mac-b", harness: "gemini" },
      displayName: "Gemini",
      machineName: "Server",
      state: "disabled",
    },
  ];

  // Single-machine codex source excludes codex, keeps Auto, claude, agy, and omits disabled gemini.
  const singleMachine = buildHandoffSuccessorOptions(registrations, {
    harness: "codex",
    machineId: "mac-a",
    ownerUserId: "u-1",
  });
  assert.deepEqual(
    singleMachine.map((item) => item.agent),
    ["auto", "antigravity", "claude"],
  );
  assert.equal(singleMachine[0].label, "Auto");

  // Multi-machine codex keeps codex when another machine also hosts codex.
  const multiMachine = buildHandoffSuccessorOptions(
    [
      ...registrations,
      {
        key: { spaceId: "sp-1", ownerUserId: "u-1", machineId: "mac-b", harness: "codex" },
        displayName: "Codex",
        machineName: "Server",
        state: "enabled",
      },
    ],
    { harness: "codex", machineId: "mac-a", ownerUserId: "u-1" },
  );
  assert.deepEqual(
    multiMachine.map((item) => item.agent),
    ["auto", "antigravity", "claude", "codex"],
  );
  assert.equal(multiMachine.find((item) => item.agent === "codex")?.detail, "Server");
});

test("formatHandoffError translates typed refusal codes without leaking raw internal codes", () => {
  const quotaZh = formatHandoffError({
    code: "handoff_kept_quota_exhausted",
    sourceLabel: "codex:1",
    successorAgent: "claude",
    locale: "zh",
  });
  assert.doesNotMatch(quotaZh, /handoff_kept_quota_exhausted/u);
  assert.match(quotaZh, /@claude/u);
  assert.match(quotaZh, /@codex:1/u);

  const unavailableEn = formatHandoffError({
    detail: "handoff_kept_unavailable",
    sourceLabel: "@codex:1",
    successorAgent: "auto",
    locale: "en",
  });
  assert.doesNotMatch(unavailableEn, /handoff_kept_unavailable/u);
  assert.match(unavailableEn, /Auto/u);
  assert.match(unavailableEn, /@codex:1/u);

  const sameAgentEn = formatHandoffError({
    code: "handoff_same_agent",
    sourceLabel: "codex:1",
    successorAgent: "codex",
    locale: "en",
  });
  assert.doesNotMatch(sameAgentEn, /handoff_same_agent/u);
  assert.match(sameAgentEn, /@codex:1/u);
});
