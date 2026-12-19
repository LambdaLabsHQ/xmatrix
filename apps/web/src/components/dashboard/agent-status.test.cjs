"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { readDashboardSource } = require("./source-scan-fixture.cjs");
const { evaluateExtractedSource, extractFunctionSource } = require("./workspace-shell-source-fixture.cjs");

/* docs/design/agent-status.md: yellow is work in hand (solid while the Agent
   works, a still ring while it waits), green is free, and online and idle
   look the same because a reader cannot tell them apart. */

const pick = (file, names) =>
  names.map((name) => extractFunctionSource(readDashboardSource(file), name, { fileName: file })).join("\n");
require("./typescript-require.cjs").installTypeScriptRequire();
const { agentInstanceDisplayStatus, agentInstancePresenceLabel } = require("./workspace-shell-presence.ts");
const { identityStatusDotClass, identityRestStatus, agentWaitingPhrase, agentWaitingSubject, agentRuntimeIssuePhrase, agentRuntimeNoticePhrase } = evaluateExtractedSource([
  pick("identity-avatar.tsx", ["identityStatusDotClass", "identityRestStatus"]),
  pick("agent-work-intent.tsx", ["agentWaitingPhrase", "agentWaitingSubject", "elapsedLabel"]),
  pick("agent-runtime-notice.tsx", ["agentRuntimeIssuePhrase", "agentRuntimeNoticePhrase"]),
].join("\n"), {
  Layers: "Layers",
  SquareTerminal: "SquareTerminal",
});

test("the launch lifecycle takes precedence over an unconnected socket and stale activity", () => {
  const waking = { id: "c:1", status: "offline", rest: "waking", activity: "Last turn" };
  for (const [instance, expectedStatus, expectedLabel] of [
    [waking, "waking", "Starting"],
    [{ ...waking, offlineReason: "machine_offline" }, "machine offline", "Machine offline"],
    [{ ...waking, rest: "wake_failed" }, "wake_failed", "Wake failed"],
    [{ ...waking, rest: "interrupted" }, "interrupted", "Interrupted"],
    [{ ...waking, rest: "sleeping" }, "sleeping", "Sleeping"],
    [{ status: "offline" }, "offline", "offline"],
    [{ status: "online", rest: "waking" }, "online", "online"],
  ]) {
    assert.equal(agentInstanceDisplayStatus({ agentId: "c:1", events: [], instance, name: "claude" }), expectedStatus);
    assert.equal(agentInstancePresenceLabel(instance), expectedLabel);
  }
});

test("runtime symptoms use the same status and safe wording for every harness", () => {
  for (const name of ["codex", "claude", "gemini", "copilot", "opencode"]) {
    assert.equal(agentInstanceDisplayStatus({agentId:"a1",events:[],name,instance:{id:"i1",status:"busy",runtimeState:{status:"running",issue:{kind:"retrying",sinceMillis:1}}}}), "waiting");
  }
  assert.equal(agentRuntimeIssuePhrase({kind:"retrying",sinceMillis:1_000},121_000),"Connection retrying · 2m");
  assert.equal(agentRuntimeIssuePhrase({kind:"stalled",sinceMillis:1_000},301_000),"No runtime progress · 5m");
  assert.equal(agentRuntimeIssuePhrase({kind:"failed",sinceMillis:1_000},0),"Turn failed · <1m");
  assert.equal(agentRuntimeNoticePhrase({severity:"error",sinceMillis:1}),"Agent error notice");
  assert.equal(agentRuntimeNoticePhrase({severity:"unknown",sinceMillis:1}),"Agent notice");
});

test("work in hand is yellow: working is solid, waiting is a ring", () => {
  const working = identityStatusDotClass("busy");
  const waiting = identityStatusDotClass("waiting");
  assert.match(working, /\bbg-amber-500\b/);
  assert.doesNotMatch(working, /app-status-dot-ring/);
  assert.match(waiting, /\bbg-amber-500\b/);
  assert.match(waiting, /\bapp-status-dot-ring\b/);
});

test("online and idle are one free green, and no dot is blue any more", () => {
  assert.equal(identityStatusDotClass("online"), identityStatusDotClass("idle"));
  assert.match(identityStatusDotClass("idle"), /\bbg-emerald-500\b/);
  for (const status of ["busy", "waiting", "online", "idle", "waking", "machine offline", "offline"]) {
    assert.doesNotMatch(identityStatusDotClass(status), /sky-/, status);
  }
  assert.match(identityStatusDotClass("waking"), /\bapp-status-dot-ring\b/);
  assert.match(identityStatusDotClass("machine offline"), /\bbg-red-500\b/);
});

test("a live Instance whose runtime reports a wait displays as waiting", () => {
  const waiting = { kind: "tool", label: "CI", sinceMillis: 1 };
  const base = { id: "i1", connectedAt: "2026-10-04T00:00:00Z" };
  const display = (instance) => agentInstanceDisplayStatus({ agentId: "a1", events: [], instance, name: "claude" });
  assert.equal(display({ ...base, status: "busy", runtimeState: { status: "running", waiting } }), "waiting");
  // Between turns with background tasks still running: idle, but work in hand.
  assert.equal(display({ ...base, status: "idle", runtimeState: { status: "idle", waiting: { kind: "background", sinceMillis: 1 } } }), "waiting");
  assert.equal(display({ ...base, status: "busy", runtimeState: { status: "running" } }), "busy");
  // Resting and unreachable Instances keep their own status whatever was last reported.
  assert.equal(display({ ...base, status: "offline", rest: "sleeping", runtimeState: { status: "idle", waiting } }), "sleeping");
  assert.equal(display({ ...base, status: "offline", rest: "wake_failed", restReason: "reborn_spawn_failed" }), "wake_failed");
  assert.equal(display({ ...base, status: "offline", offlineReason: "machine_offline", runtimeState: { status: "running", waiting } }), "machine offline");
  // A message could not wake it while its machine is away: "the next message
  // wakes it" would be wrong until the machine reconnects.
  assert.equal(display({ ...base, status: "offline", rest: "interrupted", offlineReason: "machine_offline" }), "machine offline");
});

test("the waiting phrase says what and how long, never a guess", () => {
  const since = Date.UTC(2026, 9, 4, 10, 0, 0);
  assert.equal(agentWaitingPhrase({ kind: "tool", label: "gh pr checks 1 --watch", sinceMillis: since }, since + 4 * 60_000 + 30_000), "waiting: gh pr checks 1 --watch · 4m");
  assert.equal(agentWaitingPhrase({ kind: "tool", sinceMillis: since }, since + 20_000), "waiting: a tool call · <1m");
  assert.equal(agentWaitingPhrase({ kind: "background", sinceMillis: since }, since + 95 * 60_000), "waiting: tasks · 1h 35m");
  // A client clock behind the runtime's never shows a negative wait.
  assert.equal(agentWaitingPhrase({ kind: "tool", label: "curl x", sinceMillis: since }, since - 5_000), "waiting: curl x · <1m");
});

test("the island names what is waited on as the runtime says it, with its kind's icon", () => {
  const subject = (waiting) => agentWaitingSubject({ sinceMillis: 1, ...waiting });
  assert.deepEqual(subject({ kind: "tool", label: "Wait for CI on PR #3781" }), { word: "Wait for CI on PR #3781", icon: "SquareTerminal" });
  assert.deepEqual(subject({ kind: "tool" }), { word: "a tool call", icon: "SquareTerminal" });
  assert.deepEqual(subject({ kind: "background", label: "2 tasks" }), { word: "2 tasks", icon: "Layers" });
  // A runtime reports the count; the client words it.
  assert.deepEqual(subject({ kind: "background", count: 1 }), { word: "1 task", icon: "Layers" });
  assert.deepEqual(subject({ kind: "background", count: 3 }), { word: "3 tasks", icon: "Layers" });
});

test("a failed wake rests visibly and says what resumes it", () => {
  assert.equal(identityRestStatus("wake_failed"), "wake_failed");
  assert.match(readDashboardSource("identity-avatar.tsx"),
    /if \(status === "wake_failed"\) return "wake failed, Reborn resumes it";/u);
  assert.equal(identityRestStatus("offline"), undefined);
});

test("Collaborators rail never lets a resting idle workingCursor hide an active runtimeState.waiting", () => {
  assert.match(
    readDashboardSource("channel-details-agents.tsx"),
    /\{workingCursor && !\(waiting && workingCursor\.verb === "idle"\) \? \(\s*<WorkingCursorRow/u,
  );
});
