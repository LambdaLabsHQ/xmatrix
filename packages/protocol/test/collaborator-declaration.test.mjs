import assert from "node:assert/strict";
import { test } from "node:test";
import {
  collaboratorFactsFromPresence,
  describeCollaboratorAction,
  diffCollaboratorDeclarations,
  diffInlineCollaboratorBlocks,
  extractCollaboratorDeclarationBlocks,
  formatCollaboratorDeclaration,
  HUB_ROUTES,
  parseCollaboratorDeclaration,
  WEB_PROXY_ROUTES,
} from "../dist/index.js";

test("parseCollaboratorDeclaration and formatCollaboratorDeclaration round-trip quoted and CJK attributes", () => {
  const raw = [
    "# Channel collaborators",
    '@antigravity:5  machine:"Mac Studio"  model:opus  effort:high',
    '@antigravity:6  machine:srv-box  model:gemini-3-pro  goal:"修 IME flush"  repo:org/repo',
    "",
    "＠codex  pwd:\"/Users/dev/my project\"",
  ].join("\n");

  const parsed = parseCollaboratorDeclaration(raw);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.facts.length, 3);
  assert.deepEqual(parsed.facts[0], {
    agent: "antigravity",
    ordinal: 5,
    machine: "Mac Studio",
    model: "opus",
    effort: "high",
    sourceLine: 2,
  });
  assert.deepEqual(parsed.facts[1], {
    agent: "antigravity",
    ordinal: 6,
    machine: "srv-box",
    model: "gemini-3-pro",
    goal: "修 IME flush",
    repo: "org/repo",
    sourceLine: 3,
  });
  assert.deepEqual(parsed.facts[2], {
    agent: "codex",
    pwd: "/Users/dev/my project",
    sourceLine: 5,
  });

  const formatted = formatCollaboratorDeclaration(parsed.facts);
  const reparsed = parseCollaboratorDeclaration(formatted);
  assert.deepEqual(reparsed.errors, []);
  assert.deepEqual(
    reparsed.facts.map(({ sourceLine: _s, ...rest }) => rest),
    parsed.facts.map(({ sourceLine: _s, ...rest }) => rest),
  );
});

test("parseCollaboratorDeclaration fails closed on syntax errors, unknown fields, and duplicate ordinals", () => {
  const broken = parseCollaboratorDeclaration([
    "not-a-mention model:opus",
    "@antigravity:0 model:opus",
    "@antigravity:2 bogus:val",
    '@antigravity:3 goal:"unclosed',
    "@antigravity:4 model:opus",
    "@codex:4 model:gpt-5",
  ].join("\n"));

  assert.equal(broken.errors.length, 5);
  assert.match(broken.errors[0].message, /must start with @agent/u);
  assert.match(broken.errors[1].message, /Invalid instance ordinal/u);
  assert.match(broken.errors[2].message, /Unknown collaborator attribute/u);
  assert.match(broken.errors[3].message, /Unclosed quote/u);
  assert.match(broken.errors[4].message, /Duplicate instance slot :4/u);
});

test("diffCollaboratorDeclarations produces atomic spawn, reconfigure, handoff, stop, and rejects unknown ordinals", () => {
  const prev = [
    { agent: "antigravity", ordinal: 5, instanceId: "ch:5", machine: "Mac", model: "opus", goal: "修 bug" },
    { agent: "antigravity", ordinal: 6, instanceId: "ch:6", machine: "srv-box", model: "opus", effort: "medium" },
    { agent: "codex", ordinal: 7, instanceId: "ch:7", machine: "srv-box", model: "gpt-5.4" },
  ];

  // 1) Reconfigure model/effort & clear goal on :5, handoff :6 to another machine, stop :7, spawn new @claude.
  const next = parseCollaboratorDeclaration([
    "@antigravity:5  machine:Mac  model:sonnet  effort:high",
    "@antigravity:6  machine:LinuxBox  model:opus",
    '@claude  machine:srv-box  goal:"写测试"',
  ].join("\n")).facts;

  const diff = diffCollaboratorDeclarations(prev, next);
  assert.deepEqual(diff.errors, []);
  assert.deepEqual(diff.actions, [
    { kind: "stop", target: "codex:7", ordinal: 7, instanceId: "ch:7" },
    {
      kind: "handoff",
      target: "antigravity:6",
      ordinal: 6,
      instanceId: "ch:6",
      to: { agent: "antigravity", ordinal: 6, machine: "LinuxBox", model: "opus", sourceLine: 2 },
    },
    {
      kind: "reconfigure",
      target: "antigravity:5",
      ordinal: 5,
      instanceId: "ch:5",
      model: "sonnet",
      effort: "high",
      goal: null,
    },
    {
      kind: "spawn",
      spec: { agent: "claude", machine: "srv-box", goal: "写测试", sourceLine: 3 },
    },
  ]);

  assert.equal(describeCollaboratorAction(diff.actions[0]), "× @codex:7");
  assert.equal(describeCollaboratorAction(diff.actions[1]), "⇄ @antigravity:6 → machine:LinuxBox");
  assert.equal(describeCollaboratorAction(diff.actions[2]), "↻ @antigravity:5 model→sonnet, effort→high, clear goal");
  assert.equal(describeCollaboratorAction(diff.actions[3]), "+ @claude machine:srv-box");

  // 2) Unknown ordinal fails closed with zero actions.
  const unknown = diffCollaboratorDeclarations(prev, [
    { agent: "antigravity", ordinal: 99, model: "opus", sourceLine: 1 },
  ]);
  assert.deepEqual(unknown.actions, []);
  assert.equal(unknown.errors.length, 1);
  assert.match(unknown.errors[0].message, /Unknown instance slot @antigravity:99/u);
});

test("collaboratorFactsFromPresence projects resident instances with effective pending model/effort and route helpers", () => {
  const facts = collaboratorFactsFromPresence(
    {
      "agent:ag": {
        kind: "agent",
        label: "antigravity",
        lastSeenAt: "2026-12-03T00:00:00Z",
        instances: [
          {
            id: "ch:2",
            channelInstanceId: "2",
            label: "antigravity:2",
            connectedAt: "2026-12-03T00:00:00Z",
            lastSeenAt: "2026-12-03T00:00:00Z",
            status: "busy",
            machineId: "machine:m-1",
            model: "gemini-3-pro",
            pendingModel: "claude-opus-4-6",
            effort: "high",
            goal: { active: true, objective: "落地 Phase 1" },
          },
          {
            id: "ch:1",
            channelInstanceId: "1",
            label: "antigravity:1",
            connectedAt: "2026-12-03T00:00:00Z",
            lastSeenAt: "2026-12-03T00:00:00Z",
            status: "offline",
            rest: "sleeping",
            machineId: "machine:m-2",
            model: "gemini-3-flash",
          },
          {
            id: "ch:9",
            channelInstanceId: "9",
            label: "antigravity:9",
            connectedAt: "2026-12-03T00:00:00Z",
            lastSeenAt: "2026-12-03T00:00:00Z",
            status: "offline",
          },
        ],
      },
    },
    [{ id: "machine:m-1", name: "WorkBox" }, { id: "machine:m-2", name: "LapBox" }],
  );

  assert.equal(facts.length, 2, "excludes permanently offline non-resident instance :9");
  assert.equal(facts[0].ordinal, 1);
  assert.equal(facts[0].machine, "LapBox");
  assert.equal(facts[1].ordinal, 2);
  assert.equal(facts[1].machine, "WorkBox");
  assert.equal(facts[1].model, "claude-opus-4-6", "reflects queued pendingModel");
  assert.equal(facts[1].goal, "落地 Phase 1");
  assert.equal(facts[1].working, true);

  assert.equal(HUB_ROUTES.channel_collaborators_reconcile("ch/1"), "/api/channels/ch%2F1/collaborators/reconcile");
  assert.equal(
    WEB_PROXY_ROUTES.channel_collaborators_reconcile("ch/1"),
    "/api/xmatrix/channels/ch%2F1/collaborators/reconcile",
  );
});

test("extractCollaboratorDeclarationBlocks and diffInlineCollaboratorBlocks implement Option B scoped inline declarations", () => {
  const docV1 = [
    "Intro prose mentioning @antigravity:5 casually.",
    "",
    "```collaborators",
    "@antigravity:5  machine:Mac  model:opus",
    "@codex:6  machine:srv  model:gpt-5.4",
    "```",
    "",
    "```ts",
    "// regular code block is ignored",
    "@claude:9",
    "```",
  ].join("\n");

  const extracted = extractCollaboratorDeclarationBlocks(docV1);
  assert.equal(extracted.length, 1);
  assert.match(extracted[0], /@antigravity:5/u);

  const liveFacts = [
    { agent: "antigravity", ordinal: 5, instanceId: "ch:5", machine: "Mac", model: "opus" },
    { agent: "codex", ordinal: 6, instanceId: "ch:6", machine: "srv", model: "gpt-5.4" },
    // Instance :9 lives in another block of the channel — must NEVER be stopped by editing docV1!
    { agent: "claude", ordinal: 9, instanceId: "ch:9", machine: "srv", model: "sonnet" },
  ];

  // 1) Editing prose outside the collaborators fence is a guaranteed no-op.
  const proseEdited = docV1.replace("Intro prose", "Updated intro prose");
  assert.deepEqual(diffInlineCollaboratorBlocks(docV1, proseEdited, liveFacts), { actions: [], errors: [] });

  // 2) Editing inside the fence: reconfigure :5, delete :6 (-> stop :6 only, keep :9!), add @gemini (-> spawn).
  const docV2 = [
    "Updated intro prose.",
    "",
    "```norn 1 facts Collaborators",
    "@antigravity:5  machine:Mac  model:sonnet",
    "@gemini  machine:srv",
    "```",
  ].join("\n");
  const diff = diffInlineCollaboratorBlocks(docV1, docV2, liveFacts);
  assert.deepEqual(diff.errors, []);
  assert.deepEqual(diff.actions, [
    { kind: "stop", target: "codex:6", ordinal: 6, instanceId: "ch:6" },
    { kind: "reconfigure", target: "antigravity:5", ordinal: 5, instanceId: "ch:5", model: "sonnet" },
    { kind: "spawn", spec: { agent: "gemini", machine: "srv", sourceLine: 2 } },
  ]);

  // 3) Re-editing docV2 while @gemini is still pending spawn must not double-spawn @gemini.
  const docV3 = docV2.replace("Updated intro prose.", "Another prose edit.\n# note").replace("@gemini  machine:srv", "# pending\n@gemini  machine:srv");
  const noDoubleSpawn = diffInlineCollaboratorBlocks(docV2, docV3, [
    { agent: "antigravity", ordinal: 5, instanceId: "ch:5", machine: "Mac", model: "sonnet" },
    { agent: "claude", ordinal: 9, instanceId: "ch:9", machine: "srv", model: "sonnet" },
  ]);
  assert.deepEqual(noDoubleSpawn, { actions: [], errors: [] });
});
