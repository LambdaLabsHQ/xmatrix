const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  agentInstancePendingModelSummary,
  agentInstancePendingTagValue,
  agentInstanceTagEdits,
  agentInstanceTagPrefillCommand,
} = require("./agent-instance-tag-edits.ts");

const OPUS = {
  id: "opus",
  model: "claude-opus-5",
  displayName: "Opus 5",
  defaultReasoningEffort: "medium",
  supportedReasoningEfforts: [
    { reasoningEffort: "low" },
    { reasoningEffort: "high", description: "Think longer" },
  ],
};

function instance(overrides) {
  return {
    id: "instance-1",
    label: "claude",
    model: "claude-opus-5",
    effort: "medium",
    models: [OPUS],
    commands: [
      { token: "/model", label: "Switch model", mode: "typed", argumentSource: "agent-models" },
      { token: "/effort", label: "Effort", mode: "typed", argumentSource: "agent-efforts" },
      { token: "/compact", label: "Compact context", mode: "passthrough" },
    ],
    ...overrides,
  };
}

test("an editable tag is one the instance advertises a catalog command for", () => {
  const edits = agentInstanceTagEdits(instance());
  assert.deepEqual(edits.map((edit) => edit.chipId), ["model", "effort"]);
  assert.equal(edits[0].token, "/model");
  assert.equal(edits[0].current, "claude-opus-5");
  assert.deepEqual(edits[0].options, [
    { value: "claude-opus-5", label: "Opus 5" },
  ]);
  // The effort catalog is the current model's, and its default is offered too.
  assert.deepEqual(edits[1].options.map((option) => option.value), ["low", "high", "medium"]);
});

test("a tag with no catalog reports but does not offer an editor", () => {
  // A passthrough command takes no argument; a typed one whose catalog the
  // runtime never reported has nothing to choose from. Neither is editable.
  assert.deepEqual(agentInstanceTagEdits(instance({ models: [] })), []);
  assert.deepEqual(
    agentInstanceTagEdits(instance({ commands: [{ token: "/compact", label: "Compact", mode: "passthrough" }] })),
    [],
  );
  assert.deepEqual(agentInstanceTagEdits(instance({ commands: [] })), []);
});

test("clicking an editable tag produces the visible command prefix for composer completion", () => {
  const edits = agentInstanceTagEdits(instance({ model: "claude-sonnet-5" }));
  assert.equal(agentInstanceTagPrefillCommand("@claude:2", edits[0]), "@claude:2 /model ");
  assert.equal(agentInstanceTagPrefillCommand("claude:2", edits[1]), "@claude:2 /effort ");
  assert.equal(agentInstanceTagPrefillCommand("", edits[0]), undefined);
});

test("queued pendingModel and pendingEffort project as current → next until settled", () => {
  const sonnet = { id: "claude-sonnet-5", model: "claude-sonnet-5", displayName: "Sonnet 5" };
  const opus = { ...OPUS, id: "claude-opus-5" };
  const queued = instance({
    model: "claude-sonnet-5",
    pendingModel: "claude-opus-5",
    effort: "medium",
    pendingEffort: "high",
    models: [sonnet, opus],
  });
  assert.deepEqual(agentInstancePendingTagValue(queued, "model"), {
    raw: "claude-opus-5",
    label: "Opus 5",
  });
  assert.deepEqual(agentInstancePendingTagValue(queued, "effort"), {
    raw: "high",
    label: "high",
  });
  assert.deepEqual(agentInstancePendingModelSummary(queued), {
    current: "Sonnet 5",
    pending: "Opus 5",
    label: "Sonnet 5 → Opus 5",
  });

  // Cleared or matching live value -> no pending transition shown.
  assert.equal(agentInstancePendingTagValue(instance({ pendingModel: "claude-opus-5" }), "model"), undefined);
  assert.equal(agentInstancePendingModelSummary(instance()), undefined);
});
