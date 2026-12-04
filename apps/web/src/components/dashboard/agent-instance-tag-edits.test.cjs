const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const fs = require("node:fs");
const path = require("node:path");
const {
  agentInstancePendingModelSummary,
  agentInstancePendingTagValue,
  agentInstanceTagEdits,
  agentInstanceTagPrefillCommand,
  buildCollaboratorAttributeUpdateDeclaration,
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

test("buildCollaboratorAttributeUpdateDeclaration updates only the target instance model or effort declaratively", () => {
  const channel = {
    id: "ch-1",
    presence: {
      channelId: "ch-1",
      humans: new Map(),
      instances: new Map([
        [
          "ch-1:6",
          {
            id: "ch-1:6",
            agentId: "agent:ag",
            agentName: "antigravity",
            channelInstanceId: "6",
            label: "antigravity:6",
            connectedAt: "2026-12-04T00:00:00Z",
            lastSeenAt: "2026-12-04T00:00:00Z",
            status: "idle",
            machineId: "machine:m1",
            model: "gemini-3-pro",
            effort: "high",
          },
        ],
        [
          "ch-1:8",
          {
            id: "ch-1:8",
            agentId: "agent:ag",
            agentName: "antigravity",
            channelInstanceId: "8",
            label: "antigravity:8",
            connectedAt: "2026-12-04T00:00:00Z",
            lastSeenAt: "2026-12-04T00:00:00Z",
            status: "busy",
            machineId: "machine:m1",
            model: "claude-opus-4-6",
            effort: "medium",
          },
        ],
      ]),
    },
  };
  const machines = [{ id: "machine:m1", name: "srv2006562" }];

  assert.equal(
    buildCollaboratorAttributeUpdateDeclaration({
      channel,
      instance: { id: "ch-1:6", channelInstanceId: "6" },
      chipId: "effort",
      value: "xhigh",
      machines,
    }),
    [
      "@antigravity:6  machine:srv2006562  model:gemini-3-pro  effort:xhigh",
      "@antigravity:8  machine:srv2006562  model:claude-opus-4-6  effort:medium",
    ].join("\n"),
  );

  assert.equal(
    buildCollaboratorAttributeUpdateDeclaration({
      channel,
      instance: { id: "ch-1:6", channelInstanceId: "6" },
      chipId: "model",
      value: "claude-opus-4-6",
      machines,
    }),
    [
      "@antigravity:6  machine:srv2006562  model:claude-opus-4-6  effort:high",
      "@antigravity:8  machine:srv2006562  model:claude-opus-4-6  effort:medium",
    ].join("\n"),
  );

  assert.equal(
    buildCollaboratorAttributeUpdateDeclaration({
      channel,
      instance: { id: "ch-1:99", channelInstanceId: "99" },
      chipId: "effort",
      value: "low",
      machines,
    }),
    null,
  );
});

test("Collaborators rail wires declarative PaperPopover tag selection without prefilling /model or /effort commands", () => {
  const chipsSrc = fs.readFileSync(path.join(__dirname, "agent-instance-tag-chips.tsx"), "utf8");
  const railSrc = fs.readFileSync(path.join(__dirname, "channel-details-agents.tsx"), "utf8");
  const dialogsSrc = fs.readFileSync(path.join(__dirname, "workspace-composer-dialogs.tsx"), "utf8");

  assert.match(chipsSrc, /<PaperPopover\b/u);
  assert.match(chipsSrc, /data-agent-tag-selector-popover/u);
  assert.match(dialogsSrc, /handleSelectCollaboratorTagOption/u);
  assert.match(dialogsSrc, /WEB_PROXY_ROUTES\.channel_collaborators_reconcile/u);
  assert.doesNotMatch(railSrc, /onPrefillCommand\(`\$\{mention\} \/model `\)/u);
});
