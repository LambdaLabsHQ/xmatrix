const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  formatMobileProvenanceTime,
  formatMobileRunAction,
  summarizeMobileRuns,
} = require("./mobile-run-status.ts");

test("summarizeMobileRuns returns null when idle (0 active runs)", () => {
  const result = summarizeMobileRuns({
    records: [
      { actor: { kind: "user", id: "u1", name: "Daniel" }, verb: "reading", since: 1000 },
      { actor: { kind: "agent", id: "ch:1", name: "claude:1" }, verb: "idle", since: 1000 },
    ],
    agents: [
      { instanceId: "ch:1", name: "claude:1", status: "online" },
    ],
    currentUserId: "u1",
    now: 5000,
  });
  assert.equal(result, null);
});

test("summarizeMobileRuns summarizes active working cursors and ignores human cursors", () => {
  const result = summarizeMobileRuns({
    records: [
      { actor: { kind: "user", id: "u1", name: "Daniel" }, verb: "editing", blockId: "m1", since: 4000 },
      { actor: { kind: "agent", id: "ch:1", name: "claude:1" }, verb: "editing", blockId: "m1", object: "工作光标", since: 2000 },
      { actor: { kind: "agent", id: "ch:2", name: "antigravity:6" }, verb: "tool", blockId: "m2", object: "Bash · pnpm test", since: 3500 },
    ],
    agents: [
      { instanceId: "ch:1", name: "claude:1", status: "busy" },
      { instanceId: "ch:2", name: "antigravity:6", status: "busy" },
    ],
    currentUserId: "u1",
    now: 10_000,
  });
  assert.ok(result);
  assert.equal(result.totalActive, 2);
  assert.equal(result.waitingOnViewerCount, 0);
  assert.equal(result.attention, false);
  assert.equal(result.countPillText, "2 running");
  assert.equal(result.leadName, "antigravity:6");
  assert.equal(result.leadRecord.object, "Bash · pnpm test");
});

test("summarizeMobileRuns prioritizes waitingOn current viewer over active working runs", () => {
  const result = summarizeMobileRuns({
    records: [
      { actor: { kind: "agent", id: "ch:2", name: "antigravity:6" }, verb: "editing", blockId: "m2", since: 9000 },
      {
        actor: { kind: "agent", id: "ch:1", name: "claude:7" },
        verb: "waiting",
        blockId: "m1",
        object: "批准发布",
        waitingOn: { kind: "user", id: "u1" },
        since: 2000,
      },
    ],
    currentUserId: "u1",
    now: 10_000,
  });
  assert.ok(result);
  assert.equal(result.totalActive, 2);
  assert.equal(result.waitingOnViewerCount, 1);
  assert.equal(result.attention, true);
  assert.equal(result.countPillText, "1 waiting · +1");
  assert.equal(result.leadName, "claude:7");
});

test("summarizeMobileRuns does NOT mark attention when waiting on another user", () => {
  const result = summarizeMobileRuns({
    records: [
      {
        actor: { kind: "agent", id: "ch:1", name: "claude:7" },
        verb: "waiting",
        blockId: "m1",
        object: "评审",
        waitingOn: { kind: "user", id: "someone-else" },
        since: 2000,
      },
    ],
    currentUserId: "u1",
    now: 10_000,
  });
  assert.ok(result);
  assert.equal(result.attention, false);
  assert.equal(result.waitingOnViewerCount, 0);
  assert.equal(result.countPillText, "1 running");
});

test("summarizeMobileRuns falls back to channel busy instance when presence record has not arrived yet", () => {
  const result = summarizeMobileRuns({
    records: [],
    agents: [
      {
        instanceId: "ch:1",
        name: "claude:7",
        status: "busy",
        startedAtMs: Date.parse("2026-12-01T23:50:00Z"),
      },
    ],
    currentUserId: "u1",
    now: Date.parse("2026-12-01T23:50:18Z"),
  });
  assert.ok(result);
  assert.equal(result.totalActive, 1);
  assert.equal(result.countPillText, "1 running");
  assert.equal(result.leadName, "claude:7");
});

test("formatMobileProvenanceTime formats ISO timestamp with explicit UTC offset", () => {
  const out = formatMobileProvenanceTime("2026-12-01T23:18:00Z");
  assert.match(out, /UTC(?:[+-]\d+(?::\d{2})?)?$/);
  assert.match(out, /\d{2}:\d{2}/);
});

test("formatMobileRunAction formats concise English status phrases for all verbs", () => {
  const base = { actor: { kind: "agent", id: "ch:1", name: "claude:7" }, since: 1000 };
  assert.equal(formatMobileRunAction({ ...base, verb: "working" }), "Working");
  assert.equal(formatMobileRunAction({ ...base, verb: "editing", object: "Section 3" }), "Editing · Section 3");
  assert.equal(formatMobileRunAction({ ...base, verb: "thinking" }), "Thinking");
  assert.equal(
    formatMobileRunAction({ ...base, verb: "waiting", object: "Approve release", waitingOn: { kind: "user", id: "u1" } }, "u1"),
    "Waiting on you · Approve release",
  );
  assert.equal(
    formatMobileRunAction({ ...base, verb: "waiting", waitingOn: { kind: "ci" } }, "u1"),
    "Waiting on CI",
  );
  assert.equal(formatMobileRunAction({ ...base, verb: "idle" }), "Idle");
});

test("summarizeMobileRuns never leaks a raw channel:instance UUID as leadName", () => {
  const result = summarizeMobileRuns({
    records: [
      {
        actor: { kind: "agent", id: "d2efd7ec-f81b-21e8-0d96-169886005dad:8" },
        verb: "thinking",
        blockId: "m1",
        since: 2_000,
      },
    ],
    currentUserId: "u1",
    now: 5_000,
  });
  assert.ok(result);
  assert.equal(result.leadName, "Agent");
  assert.equal(result.leadName.includes("d2efd7ec"), false);
});
