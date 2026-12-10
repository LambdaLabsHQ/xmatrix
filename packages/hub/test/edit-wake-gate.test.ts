import assert from "node:assert/strict";
import test from "node:test";
import { classifyDeterministicEditWake, evaluateEditWakeGate } from "../src/edit-wake-gate";
import type { Env } from "../src/types";

const stubEnv = {} as Env;

test("classifyDeterministicEditWake suppresses whitespace-only and formatting-only edits while preserving numeric/semantic changes", () => {
  assert.deepEqual(
    classifyDeterministicEditWake("Hello   world", "Hello world\n"),
    { wake: false, reason: "whitespace_only" },
  );
  assert.deepEqual(
    classifyDeterministicEditWake("Keep **Plan A**.", "Keep *Plan A*!"),
    { wake: false, reason: "formatting_only" },
  );
  // Single-digit price change or negation must NOT be suppressed as formatting.
  assert.equal(classifyDeterministicEditWake("Pro plan is $20/mo", "Pro plan is $25/mo"), null);
  assert.equal(classifyDeterministicEditWake("我们采用方案 A", "我们不采用方案 A"), null);
  // Identical notify-only flush without a prior diff wakes cleanly.
  assert.deepEqual(
    classifyDeterministicEditWake("Same body", "Same body"),
    { wake: true, reason: "new_block_or_no_baseline" },
  );
  // Substantial additions bypass Jev and wake immediately.
  assert.deepEqual(
    classifyDeterministicEditWake("Short intro.", `Short intro.\n\n${"Detailed new requirement ".repeat(8)}`),
    { wake: true, reason: "substantial_change" },
  );
  // Multi-sentence CJK additions (~40+ ideographs) also bypass Jev deterministically
  // so complete Chinese questions/paragraphs never wait on or risk Jev suppression.
  assert.deepEqual(
    classifyDeterministicEditWake(
      "关键是让 Agent 预先决定每个连接器消息的位置。",
      "关键是让 Agent 预先决定每个连接器消息的位置。\n\n我觉得这就好像让AI自己去编排这些连接器，对吧？我们最初的这个连接器它是怎么过来的呢？\n\n我想知道有没有一些例子可以去看这个让我怎么验收呢？",
    ),
    { wake: true, reason: "substantial_change" },
  );
  // Short unfinished CJK dictation fragments stay below threshold so Jev can suppress them.
  assert.equal(
    classifyDeterministicEditWake("方案一：沿用 Flow 与 Memory", "方案一：沿用 Flow 与 Memory。我觉得这个因为他的"),
    null,
  );
});

test("evaluateEditWakeGate honors explicit mentions, suppresses Jev-classified typo/fragment edits, and fails open on errors", async () => {
  // Explicit @mention / summon always bypasses suppression even on minor formatting changes.
  const explicit = await evaluateEditWakeGate({
    env: stubEnv,
    previousBody: "Check this",
    editedBody: "Check this.",
    hasExplicitMentionOrSummon: true,
  });
  assert.deepEqual(explicit, { wake: true, reason: "explicit_or_summon" });

  // Jev suppresses an unfinished mid-dictation fragment.
  const suppressed = await evaluateEditWakeGate({
    env: stubEnv,
    previousBody: "方案一：沿用 Flow 与 Memory",
    editedBody: "方案一：沿用 Flow 与 Memory。我觉得这个因为他的",
    hasExplicitMentionOrSummon: false,
    evaluate: async () => ({ answers: { action: { choice: "suppress" } } }),
  });
  assert.deepEqual(suppressed, { wake: false, reason: "jev_suppressed" });

  // Jev wakes on a complete semantic critique.
  const woken = await evaluateEditWakeGate({
    env: stubEnv,
    previousBody: "方案一：沿用右栏演进脉络",
    editedBody: "方案一：沿用右栏演进脉络。这个右栏在手机上就不成立。",
    hasExplicitMentionOrSummon: false,
    evaluate: async () => ({ answers: { action: { choice: "wake" } } }),
  });
  assert.deepEqual(woken, { wake: true, reason: "jev_wake" });

  // Jev error / timeout fails open so real human edits are never dropped.
  const failedOpen = await evaluateEditWakeGate({
    env: stubEnv,
    previousBody: "Pro is $20",
    editedBody: "Pro is $25",
    hasExplicitMentionOrSummon: false,
    evaluate: async () => {
      throw new Error("jev_aborted");
    },
  });
  assert.deepEqual(failedOpen, { wake: true, reason: "jev_error_fail_open" });
});
