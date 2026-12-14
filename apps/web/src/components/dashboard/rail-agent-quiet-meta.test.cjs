const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
require("./typescript-require.cjs").installTypeScriptRequire();
const { buildRailAgentQuietMeta } = require("./rail-agent-quiet-meta.ts");

function makeInstance(overrides = {}) {
  return {
    id: "instance-1",
    label: "antigravity:1",
    model: "claude-opus-5-5",
    models: [{ id: "claude-opus-5-5", model: "claude-opus-5-5", displayName: "Claude Opus 5.5" }],
    statusChips: [
      { id: "model", label: "Model", value: "Claude Opus 5.5" },
      { id: "effort", label: "Effort", value: "medium" },
      { id: "ctx", label: "ctx", percent: 31 },
      { id: "quota:5h", label: "5h", percent: 0 },
      { id: "quota:1w", label: "1w", percent: 0 },
    ],
    ...overrides,
  };
}

test("healthy agent exposes quiet icon-text model, machine, and concise repo with no exception tag", () => {
  const meta = buildRailAgentQuietMeta({
    instance: makeInstance(),
    machineLabel: "workstation-a",
    machineBusy: { percent: 34, glance: [{ key: "cpu", label: "CPU", percent: 34 }] },
    workspaceTag: { id: "repo", label: "Repository", value: "LambdaLabsHQ/xmatrix" },
  });

  assert.deepEqual(meta.items, [
    { kind: "model", text: "Claude Opus 5.5", title: "Model: Claude Opus 5.5" },
    { kind: "machine", text: "workstation-a", title: "Machine: workstation-a" },
    { kind: "repo", text: "xmatrix", title: "Repository: LambdaLabsHQ/xmatrix" },
  ]);
  assert.equal(meta.exceptionChip, null);
});

test("strained context usage (>= 70%) promotes ctx as the single exception tag", () => {
  const meta = buildRailAgentQuietMeta({
    instance: makeInstance({
      statusChips: [
        { id: "model", label: "Model", value: "GPT-5.4" },
        { id: "ctx", label: "ctx", percent: 86 },
        { id: "quota:5h", label: "5h", percent: 12 },
      ],
    }),
    machineLabel: "workstation-b",
    workspaceTag: { id: "repo", label: "Repository", value: "LambdaLabsHQ/xmatrix" },
  });

  assert.equal(meta.exceptionChip?.id, "ctx");
  assert.equal(meta.exceptionChip?.percent, 86);
  assert.deepEqual(meta.items.map((item) => item.kind), ["model", "machine", "repo"]);
});

test("strained quota window outranks context usage and picks the tightest window", () => {
  const meta = buildRailAgentQuietMeta({
    instance: makeInstance({
      statusChips: [
        { id: "model", label: "Model", value: "Claude Opus 5.5" },
        { id: "ctx", label: "ctx", percent: 84 },
        { id: "quota:5h", label: "5h", percent: 76 },
        { id: "quota:1w", label: "1w", percent: 94 },
      ],
    }),
    machineLabel: "workstation-a",
  });

  assert.equal(meta.exceptionChip?.id, "quota:1w");
  assert.equal(meta.exceptionChip?.percent, 94);
});

test("strained machine load promotes machine tag without duplicating quiet machine text", () => {
  const meta = buildRailAgentQuietMeta({
    instance: makeInstance(),
    machineLabel: "workstation-a",
    machineBusy: { percent: 88, glance: [{ key: "memory", label: "Mem", percent: 88 }] },
    machineTarget: { machineId: "machine-1", ownerUserId: "user-1" },
    workspaceTag: { id: "workspace", label: "Workspace", value: "code/scratchpad" },
  });

  assert.equal(meta.exceptionChip?.id, "machine");
  assert.equal(meta.exceptionChip?.value, "workstation-a");
  assert.equal(meta.exceptionChip?.busy?.percent, 88);
  assert.deepEqual(meta.items, [
    { kind: "model", text: "Claude Opus 5.5", title: "Model: Claude Opus 5.5" },
    { kind: "workspace", text: "code/scratchpad", title: "Workspace: code/scratchpad" },
  ]);
});

test("omits placeholder Unnamed machine and returns empty items when nothing is reported", () => {
  const meta = buildRailAgentQuietMeta({
    instance: { id: "instance-empty", label: "codex:1" },
    machineLabel: "Unnamed machine",
  });

  assert.deepEqual(meta.items, []);
  assert.equal(meta.exceptionChip, null);
});

test("Collaborators rail uses quiet metadata + in-place inline expansion without sub-page drill-down or PaperPopover cards", () => {
  const railSrc = fs.readFileSync(path.join(__dirname, "channel-details-agents.tsx"), "utf8");
  assert.match(railSrc, /data-rail-agent-quiet-meta/u);
  assert.match(railSrc, /data-rail-agent-expanded/u);
  assert.match(railSrc, /aria-expanded=\{expanded\}/u);
  assert.doesNotMatch(railSrc, /data-rail-agent-back/u, "Agent details expand in place inside Collaborators instead of replacing the rail with a back-navigated sub-page");
  assert.doesNotMatch(railSrc, /<PaperPopover\b/u, "Collaborators rail expands inline on flat warm paper instead of opening a bordered/shadowed PaperPopover card");
});
