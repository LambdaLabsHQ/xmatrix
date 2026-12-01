const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  buildCommandRerunDraft,
  isReplCommandBlock,
  parseGoalCommandStatement,
  parseReplCommandStatements,
  requiresExplicitEval,
} = require("./repl-command-blocks.ts");

test("parseReplCommandStatements recognizes /model, /effort, /goal, handoff, reborn, and stop statements", () => {
  assert.deepEqual(parseReplCommandStatements("@claude:7 /model claude-fable-5-2"), [{
    kind: "model",
    target: "claude:7",
    value: "claude-fable-5-2",
    text: "@claude:7 /model claude-fable-5-2",
  }]);

  assert.deepEqual(parseReplCommandStatements("@antigravity:6 /effort high"), [{
    kind: "effort",
    target: "antigravity:6",
    value: "high",
    text: "@antigravity:6 /effort high",
  }]);

  assert.deepEqual(parseReplCommandStatements("@antigravity:6 /goal Ship no-input REPL to beta"), [{
    kind: "goal",
    target: "antigravity:6",
    goalAction: "set",
    value: "Ship no-input REPL to beta",
    text: "@antigravity:6 /goal Ship no-input REPL to beta",
  }]);

  assert.deepEqual(parseGoalCommandStatement("@antigravity:6 /goal clear"), {
    kind: "goal",
    target: "antigravity:6",
    goalAction: "clear",
    text: "@antigravity:6 /goal clear",
  });

  assert.equal(isReplCommandBlock("@claude:7:reborn"), true);
  assert.equal(isReplCommandBlock("@claude:7:stop"), true);
  assert.equal(isReplCommandBlock("@antigravity:6:handoff:@codex"), true);
  assert.equal(isReplCommandBlock("Ordinary conversational sentence mentioning @claude:7"), false);
});

test("requiresExplicitEval keeps single-line prose on Enter-to-Eval and switches multi-line, code, and command blocks to explicit Eval", () => {
  assert.equal(requiresExplicitEval("把这一节再精简一下"), false);
  assert.equal(requiresExplicitEval("第一行\n第二行"), true);
  assert.equal(requiresExplicitEval("```norn\nafter(2026-12-02T00:00Z)->wait\n```"), true);
  assert.equal(requiresExplicitEval("@claude:7 /model claude-fable-5-2"), true);
  assert.equal(requiresExplicitEval("@claude:7:reborn"), true);
});

test("buildCommandRerunDraft forks a command block into an after:<id> draft so re-running never overwrites the original receipt", () => {
  assert.deepEqual(
    buildCommandRerunDraft({ messageId: "m-cmd-1", body: "@claude:7 /effort high" }),
    {
      placement: { kind: "after", anchorMessageId: "m-cmd-1" },
      initialText: "@claude:7 /effort high",
    },
  );
  assert.equal(buildCommandRerunDraft({ messageId: "m-prose", body: "Just a paragraph" }), null);
});
