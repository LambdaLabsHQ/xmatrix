const assert = require("node:assert/strict");
const { test } = require("node:test");
const path = require("node:path");
const { installTypeScriptRequire } = require("./typescript-require.cjs");

installTypeScriptRequire({
  alias: {
    "@/": path.resolve(__dirname, "../.."),
  },
});

const { collaboratorDraftPreview } = require("./channel-collaborator-declaration.tsx");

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
