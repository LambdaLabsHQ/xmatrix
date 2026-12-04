const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const path = require("node:path");
require("./typescript-require.cjs").installTypeScriptRequire({ alias: { "@/": path.resolve(__dirname, "../..") } });
const {
  collaboratorCaretForLine,
  collaboratorDraftPreview,
} = require("./channel-collaborator-declaration.tsx");
const {
  applyCollaboratorCompletion,
  resolveCollaboratorCompletion,
} = require("./collaborator-declaration-completion.ts");

test("collaboratorDraftPreview surfaces atomic diff summaries and fails closed on syntax/slot errors", () => {
  const current = [
    { agent: "antigravity", ordinal: 5, instanceId: "ch:5", machine: "Mac", model: "opus" },
    { agent: "codex", ordinal: 6, instanceId: "ch:6", machine: "srv", model: "gpt-5.4" },
  ];

  const unchanged = collaboratorDraftPreview(
    current,
    "@antigravity:5  machine:Mac  model:opus\n@codex:6  machine:srv  model:gpt-5.4",
  );
  assert.equal(unchanged.dirty, false);
  assert.deepEqual(unchanged.actions, []);
  assert.deepEqual(unchanged.errors, []);

  const edited = collaboratorDraftPreview(
    current,
    '@antigravity:5  machine:Mac  model:sonnet  goal:"修 IME"\n@claude  machine:srv',
  );
  assert.equal(edited.dirty, true);
  assert.deepEqual(edited.errors, []);
  assert.deepEqual(edited.summaries, [
    "× @codex:6",
    '↻ @antigravity:5 model→sonnet, goal→"修 IME"',
    "+ @claude machine:srv",
  ]);

  const invalid = collaboratorDraftPreview(current, "@antigravity:99 model:opus");
  assert.equal(invalid.dirty, true);
  assert.deepEqual(invalid.actions, []);
  assert.equal(invalid.errors.length, 1);
  assert.match(invalid.errors[0].message, /Unknown instance slot @antigravity:99/u);
});

test("resolveCollaboratorCompletion suggests harnesses, machines, models, efforts, and unused fields", () => {
  const context = {
    registrations: [
      {
        key: { spaceId: "sp", ownerUserId: "u1", machineId: "m1", harness: "antigravity" },
        displayName: "antigravity",
        ownerName: "Daniel",
        machineName: "Mac Studio",
        version: 1,
        state: "enabled",
        models: ["claude-opus-4-6", "claude-sonnet-4-6"],
        routingReady: true,
        canManageOwnerGrant: true,
        canConfigureSpace: true,
        canRemoveFromSpace: true,
      },
      {
        key: { spaceId: "sp", ownerUserId: "u1", machineId: "m2", harness: "codex" },
        displayName: "codex",
        ownerName: "Daniel",
        machineName: "linux-box",
        version: 1,
        state: "enabled",
        models: ["gpt-5.4"],
        routingReady: true,
        canManageOwnerGrant: true,
        canConfigureSpace: true,
        canRemoveFromSpace: true,
      },
    ],
    liveInstances: [
      {
        id: "ch:5",
        agentName: "antigravity",
        channelInstanceId: "5",
        models: [
          {
            model: "opus-live",
            displayName: "Opus Live",
            supportedReasoningEfforts: [
              { reasoningEffort: "low" },
              { reasoningEffort: "high" },
            ],
          },
        ],
      },
    ],
  };

  // @ harness completion
  const atResult = resolveCollaboratorCompletion("@an", 3, context);
  assert.equal(atResult?.kind, "agent");
  assert.deepEqual(atResult?.candidates.map((c) => c.label), ["@antigravity"]);
  assert.deepEqual(applyCollaboratorCompletion("@an", atResult, atResult.candidates[0]), {
    value: "@antigravity ",
    cursor: "@antigravity ".length,
  });

  // machine: filters by harness on the same line and quotes names containing whitespace
  const machineDraft = "@antigravity machine:";
  const machineResult = resolveCollaboratorCompletion(machineDraft, machineDraft.length, context);
  assert.equal(machineResult?.kind, "machine");
  assert.deepEqual(machineResult?.candidates.map((c) => c.insertText), ['machine:"Mac Studio" ']);

  // model: prefers live instance catalog when :ordinal matches, otherwise registration catalog
  const liveModelDraft = "@antigravity:5 model:";
  const liveModelResult = resolveCollaboratorCompletion(liveModelDraft, liveModelDraft.length, context);
  assert.equal(liveModelResult?.kind, "model");
  assert.deepEqual(liveModelResult?.candidates.map((c) => c.label), ["opus-live"]);

  const newModelDraft = "@codex model:gpt";
  const newModelResult = resolveCollaboratorCompletion(newModelDraft, newModelDraft.length, context);
  assert.equal(newModelResult?.kind, "model");
  assert.deepEqual(newModelResult?.candidates.map((c) => c.label), ["gpt-5.4"]);

  // effort: reads live instance effort catalog
  const effortDraft = "@antigravity:5 effort:";
  const effortResult = resolveCollaboratorCompletion(effortDraft, effortDraft.length, context);
  assert.equal(effortResult?.kind, "effort");
  assert.deepEqual(effortResult?.candidates.map((c) => c.label), ["low", "high"]);

  // Unused field completion excludes already-set fields and places caret inside goal:""
  const fieldDraft = "@antigravity machine:Mac-Studio g";
  const fieldResult = resolveCollaboratorCompletion(fieldDraft, fieldDraft.length, context);
  assert.equal(fieldResult?.kind, "field");
  assert.deepEqual(fieldResult?.candidates.map((c) => c.label), ['goal:""']);
  const appliedGoal = applyCollaboratorCompletion(fieldDraft, fieldResult, fieldResult.candidates[0]);
  assert.equal(appliedGoal.value, '@antigravity machine:Mac-Studio goal:""');
  assert.equal(appliedGoal.cursor, appliedGoal.value.length - 1);

  // Trailing whitespace, comment lines, and inside quotes never hijack Enter
  assert.equal(resolveCollaboratorCompletion("@antigravity:5 ", "@antigravity:5 ".length, context), null);
  assert.equal(resolveCollaboratorCompletion("# @ant", 6, context), null);
  assert.equal(resolveCollaboratorCompletion('@antigravity:5 goal:"m', '@antigravity:5 goal:"m'.length, context), null);

  // Editing in the middle of an existing line replaces the full active token and excludes trailing used fields.
  const midLine = "@antigravity machine:Ma model:claude-opus-4-6";
  const midCursor = "@antigravity machine:Ma".length;
  const midMachine = resolveCollaboratorCompletion(midLine, midCursor, context);
  assert.equal(midMachine?.kind, "machine");
  assert.deepEqual(applyCollaboratorCompletion(midLine, midMachine, midMachine.candidates[0]), {
    value: '@antigravity machine:"Mac Studio" model:claude-opus-4-6',
    cursor: '@antigravity machine:"Mac Studio"'.length,
  });

  const midField = "@antigravity m model:claude-opus-4-6";
  const midFieldResult = resolveCollaboratorCompletion(midField, "@antigravity m".length, context);
  assert.equal(midFieldResult?.kind, "field");
  assert.deepEqual(midFieldResult?.candidates.map((c) => c.label), ["machine:"]);
});

test("collaboratorCaretForLine places the caret on the clicked line for in-place editing", () => {
  const doc = "@antigravity:1  machine:srv\n@codex:2  model:gpt-5.4\n@claude:3";
  assert.equal(collaboratorCaretForLine(doc, 0), "@antigravity:1  machine:srv".length);
  assert.equal(collaboratorCaretForLine(doc, 1), "@antigravity:1  machine:srv\n@codex:2  model:gpt-5.4".length);
  assert.equal(collaboratorCaretForLine(doc, 2), doc.length);
  assert.equal(collaboratorCaretForLine(doc), doc.length);
});

test("collaborator declaration and global styles keep paper ink without sunken input wells or glass cards", () => {
  const componentSrc = fs.readFileSync(path.join(__dirname, "channel-collaborator-declaration.tsx"), "utf8");
  const globalsCss = fs.readFileSync(path.resolve(__dirname, "../../app/globals.css"), "utf8");
  const siteCss = fs.readFileSync(path.resolve(__dirname, "../../app/themes/site.css"), "utf8");

  assert.match(componentSrc, /<PaperPopover\b/u);
  assert.match(componentSrc, /<Face\b/u);
  assert.doesNotMatch(componentSrc, /\bbg-popover\b/u);
  assert.doesNotMatch(componentSrc, /\brounded-lg border\b/u);
  assert.doesNotMatch(componentSrc, /Blur or ⌘↵ to apply/u);
  assert.doesNotMatch(componentSrc, /size-1\.5 shrink-0 rounded-full/u);

  assert.doesNotMatch(globalsCss, /light input wells:/u);
  assert.doesNotMatch(globalsCss, /inset 0 1px 2px oklch\(0 0 0 \/ 0\.1\)/u);
  assert.doesNotMatch(globalsCss, /inset 0 1px 0 oklch\(1 0 0 \/ 0\.1\),/u);
  assert.doesNotMatch(globalsCss, /html\[data-app-theme="wood"\] \.xmatrix-app :is\(input:not\(\[type="file"\]\), textarea\)/u);
  assert.doesNotMatch(siteCss, /inset 0 1px 2px oklch\(0\.4 0\.04 58 \/ 0\.08\)/u);
});
