const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  applyInstanceLive,
  clearLiveWork,
  formatInstanceLiveProgress,
  instanceLiveLabel,
  instanceLiveProgress,
  isInstanceLiveFrame,
  keepLiveInstances,
  NO_INSTANCE_LIVE,
  resolveLivePhaseSince,
} = require("./instance-live-state.ts");

const { liveFrame: frame } = require("./instance-live-test-frame.cjs");

/** The state after these frames, each one millisecond after the last, starting at `at`. */
function after(frames, state = NO_INSTANCE_LIVE, at = 1_000) {
  return frames.reduce((held, next, index) => applyInstanceLive(held, frame(next), at + index), state);
}

test("each Instance holds its own state and count", () => {
  const state = after([
    { seq: 1, state: "writing" },
    { instanceId: "instance-2", seq: 40, segmentId: "other", state: "thinking" },
    { seq: 2, state: "tool", toolName: "Read" },
  ]);
  assert.equal(state.instances.get("instance-1").state, "tool");
  assert.equal(state.instances.get("instance-1").seq, 2);
  assert.equal(state.instances.get("instance-2").state, "thinking");
});

test("idle clears the Instance", () => {
  const state = after([{ seq: 1, state: "thinking" }, { seq: 2, state: "idle" }]);
  assert.equal(state.instances.size, 0);
  // Idle for an Instance nothing is held for changes nothing.
  assert.equal(applyInstanceLive(NO_INSTANCE_LIVE, frame({ state: "idle" }), 1), NO_INSTANCE_LIVE);
});

test("a tool shows its name, and only while the tool runs", () => {
  const tool = after([{ seq: 1, state: "tool", toolName: "Bash" }]);
  assert.equal(instanceLiveLabel(tool.instances.get("instance-1")), "Bash");
  const writing = after([{ seq: 2, state: "writing", toolName: "Bash" }], tool);
  assert.equal(writing.instances.get("instance-1").toolName, undefined);
  assert.equal(instanceLiveLabel(writing.instances.get("instance-1")), "Writing");
  assert.equal(instanceLiveLabel(after([{ state: "thinking" }]).instances.get("instance-1")), "Thinking");
  assert.equal(instanceLiveLabel(after([{ state: "tool" }]).instances.get("instance-1")), "Using a tool");
  assert.equal(instanceLiveLabel(undefined), undefined);
});

test("formatInstanceLiveProgress hides internal status tool prefix when detail is present", () => {
  assert.equal(
    formatInstanceLiveProgress({ label: "status", detail: "Waiting for master CI + beta deploy" }),
    "Waiting for master CI + beta deploy",
  );
  assert.equal(
    formatInstanceLiveProgress({ label: "STATUS", detail: "  Checking deployment  " }),
    "Checking deployment",
  );
  assert.equal(formatInstanceLiveProgress({ label: "status" }), "status");
  assert.equal(formatInstanceLiveProgress({ label: "Bash", detail: "pnpm test" }), "Bash · pnpm test");
  assert.equal(formatInstanceLiveProgress({ label: "Thinking" }), "Thinking");
  assert.equal(formatInstanceLiveProgress(undefined), undefined);
});

test("an Instance that left is dropped while live ones stay", () => {
  const state = after([
    { seq: 1, state: "thinking" },
    { instanceId: "instance-2", seq: 1, state: "tool", toolName: "Bash" },
  ]);
  const kept = keepLiveInstances(state, new Set(["instance-1"]));
  assert.deepEqual([...kept.instances.keys()], ["instance-1"]);
  assert.equal(keepLiveInstances(kept, new Set(["instance-1", "instance-9"])), kept);
});

test("a frame that is not what the protocol says is refused", () => {
  assert.equal(isInstanceLiveFrame(frame({ append: "ok", toolName: "Bash" })), true);
  for (const bad of [
    null, "instance_live", { type: "instance_live" },
    frame({ type: "instance_activity" }), frame({ instanceId: "" }), frame({ instanceId: 7 }), frame({ channelId: undefined }),
    frame({ seq: "1" }), frame({ seq: 1.5 }), frame({ segmentId: "" }), frame({ state: "sleeping" }), frame({ append: 5 }),
    frame({ append: "x".repeat(4_001) }), frame({ toolName: {} }),
  ]) assert.equal(isInstanceLiveFrame(bad), false, JSON.stringify(bad)?.slice(0, 80));
});

test("an Instance thinking or using tools reports live progress telemetry and steps", () => {
  const working = after([{ seq: 1, state: "thinking" }, { seq: 2, state: "tool", toolName: "Bash", toolDetail: "pnpm test" }]);
  const progress = instanceLiveProgress(working.instances.get("instance-1"));
  assert.deepEqual(progress, {
    state: "tool",
    label: "Bash",
    detail: "pnpm test",
    actions: 1,
    phaseSince: 1_001,
    authoritativePhaseSince: false,
    since: 1_000,
    steps: [{ tool: "Bash", detail: "pnpm test", at: 1_001 }],
  });
});

test("each tool begun counts once, however many frames it reports, and the count runs on through writing", () => {
  const state = after([
    { seq: 1, state: "tool", toolName: "Read" }, { seq: 2, state: "tool", toolName: "Read" },
    { seq: 3, state: "thinking" }, { seq: 4, state: "tool", toolName: "Read" },
    { seq: 5, state: "tool", toolName: "Edit" },
    { seq: 6, state: "writing" },
  ]);
  assert.equal(state.instances.get("instance-1").actions, 3);
});

test("a stretch keeps its steps in order, learns a step's target a frame late, and starts afresh with the next stretch", () => {
  let state = after([
    { seq: 1, state: "tool", toolName: "Read", workMessageId: "work-1" },
    { seq: 2, state: "tool", toolName: "Read", toolDetail: "dock.tsx", workMessageId: "work-1" },
    { seq: 3, state: "thinking", workMessageId: "work-1" },
    { seq: 4, state: "tool", toolName: "Bash", toolDetail: "pnpm test", workMessageId: "work-1" },
  ]);
  const steps = state.instances.get("instance-1").steps;
  assert.deepEqual(steps.map(({ tool, detail }) => [tool, detail]), [["Read", "dock.tsx"], ["Bash", "pnpm test"]]);
  // A frame that changes nothing about the steps keeps the same list, so a row listing them does not redraw.
  state = applyInstanceLive(state, frame({ seq: 5, state: "tool", toolName: "Bash", toolDetail: "pnpm test", workMessageId: "work-1" }), 1_050);
  assert.equal(state.instances.get("instance-1").steps, steps);
  // Consecutive calls to the same tool with a new target keep the previous step instead of overwriting it.
  state = applyInstanceLive(state, frame({ seq: 6, state: "tool", toolName: "Bash", toolDetail: "pnpm typecheck", workMessageId: "work-1" }), 1_060);
  assert.deepEqual(
    state.instances.get("instance-1").steps.map(({ tool, detail }) => [tool, detail]),
    [["Read", "dock.tsx"], ["Bash", "pnpm test"], ["Bash", "pnpm typecheck"]],
  );
  assert.equal(state.instances.get("instance-1").actions, 3);
  state = applyInstanceLive(clearLiveWork(state, "work-1"), frame({ seq: 7, state: "tool", toolName: "Edit", workMessageId: "work-2" }), 2_000);
  assert.deepEqual(state.instances.get("instance-1").steps, [{ tool: "Edit", at: 2_000 }]);
});

test("a tool summary is kept to one bounded line and only while a tool runs", () => {
  const long = "x".repeat(400);
  const state = after([{ seq: 1, state: "tool", toolName: "Grep", toolDetail: `  ${long}  ` }]);
  assert.equal(state.instances.get("instance-1").toolDetail.length, 160);
  const next = applyInstanceLive(state, frame({ seq: 2, state: "thinking", toolDetail: "ignored" }), 1_010);
  assert.equal(next.instances.get("instance-1").toolDetail, undefined);
});

test("a stretch's finalized message ends the stretch and late frames naming it do not restart it", () => {
  let state = after([
    { seq: 1, state: "tool", toolName: "Read", workMessageId: "work-1" },
    { seq: 2, state: "tool", toolName: "Edit", workMessageId: "work-1" },
  ]);
  assert.equal(instanceLiveProgress(state.instances.get("instance-1"))?.workMessageId, "work-1");
  state = clearLiveWork(state, "work-1", 1_100);
  const entry = state.instances.get("instance-1");
  assert.equal(entry.actions, 0);
  assert.equal(entry.workMessageId, undefined);
  // A late frame still naming the ended stretch does not begin it again.
  state = applyInstanceLive(state, frame({ seq: 3, state: "writing", workMessageId: "work-1" }), 1_200);
  assert.equal(state.instances.get("instance-1").workMessageId, undefined);
  state = applyInstanceLive(state, frame({ seq: 4, state: "tool", toolName: "Bash", workMessageId: "work-2" }), 2_000);
  assert.equal(instanceLiveProgress(state.instances.get("instance-1"))?.workMessageId, "work-2");
  assert.equal(state.instances.get("instance-1").actions, 1);
  // An unrelated message id is a no-op.
  assert.equal(clearLiveWork(state, "other-message"), state);
});

test("a frame whose tool summary or stretch name is not text is refused", () => {
  assert.equal(isInstanceLiveFrame(frame({ state: "tool", toolDetail: 3 })), false);
  assert.equal(isInstanceLiveFrame(frame({ state: "tool", toolDiff: 42 })), false);
  assert.equal(isInstanceLiveFrame(frame({ workMessageId: {} })), false);
  assert.equal(isInstanceLiveFrame(frame({ anchorMessageId: 123 })), false);
  assert.equal(isInstanceLiveFrame(frame({ state: "tool", toolName: "Edit", toolDetail: "a.ts", toolDiff: "-a\n+b", workMessageId: "w", anchorMessageId: "m-1" })), true);
});

test("instanceLiveProgress preserves anchorMessageId across frames and clears it on a new stretch", () => {
  let state = after([
    { seq: 1, state: "thinking", workMessageId: "work-1", anchorMessageId: "block-7" },
    { seq: 2, state: "tool", toolName: "Read", toolDetail: "doc.md", workMessageId: "work-1" },
  ]);
  assert.equal(instanceLiveProgress(state.instances.get("instance-1"))?.anchorMessageId, "block-7");
  state = applyInstanceLive(state, frame({ seq: 3, state: "thinking", workMessageId: "work-2" }), 2_000);
  assert.equal(instanceLiveProgress(state.instances.get("instance-1"))?.anchorMessageId, undefined);
});

test("a tool step learns its file diff live and clears toolDiff outside tool state", () => {
  let state = after([
    { seq: 1, state: "tool", toolName: "Edit", workMessageId: "work-1" },
    { seq: 2, state: "tool", toolName: "Edit", toolDetail: "src/app.tsx", toolDiff: "@@ -1 +1 @@\n-old\n+new", workMessageId: "work-1" },
  ]);
  const active = state.instances.get("instance-1");
  assert.equal(active.toolDiff, "@@ -1 +1 @@\n-old\n+new");
  assert.deepEqual(active.steps, [{ tool: "Edit", detail: "src/app.tsx", diff: "@@ -1 +1 @@\n-old\n+new", at: 1_000 }]);
  state = applyInstanceLive(state, frame({ seq: 3, state: "thinking", toolDiff: "+ignored", workMessageId: "work-1" }), 1_020);
  assert.equal(state.instances.get("instance-1").toolDiff, undefined);
  assert.equal(state.instances.get("instance-1").steps[0].diff, "@@ -1 +1 @@\n-old\n+new");
});

test("phaseSince resets on every phase/tool transition, preserves same-tool enrichment, and prefers Hub authoritative phaseSince", () => {
  let state = applyInstanceLive(NO_INSTANCE_LIVE, frame({ seq: 1, state: "thinking", workMessageId: "work-1" }), 1_000);
  assert.equal(instanceLiveProgress(state.instances.get("instance-1"))?.phaseSince, 1_000);

  // Switching to a tool resets phaseSince while keeping workSince (since).
  state = applyInstanceLive(state, frame({ seq: 2, state: "tool", toolName: "Bash", workMessageId: "work-1" }), 5_000);
  assert.equal(instanceLiveProgress(state.instances.get("instance-1"))?.phaseSince, 5_000);
  assert.equal(instanceLiveProgress(state.instances.get("instance-1"))?.since, 1_000);

  // Enriching the same tool preserves phaseSince.
  state = applyInstanceLive(state, frame({ seq: 3, state: "tool", toolName: "Bash", toolDetail: "cargo test", workMessageId: "work-1" }), 5_200);
  assert.equal(instanceLiveProgress(state.instances.get("instance-1"))?.phaseSince, 5_000);

  // Returning to Thinking resets phaseSince to the new Thinking moment (never 4+ minutes earlier).
  state = applyInstanceLive(state, frame({ seq: 4, state: "thinking", workMessageId: "work-1" }), 270_000);
  assert.equal(instanceLiveProgress(state.instances.get("instance-1"))?.phaseSince, 270_000);
  assert.equal(instanceLiveProgress(state.instances.get("instance-1"))?.since, 1_000);

  // Hub-stamped authoritative phaseSince wins over local arrival time and over working_presence fallback.
  state = applyInstanceLive(state, frame({ seq: 5, state: "thinking", workMessageId: "work-1", phaseSince: 268_000 }), 271_000);
  const authProgress = instanceLiveProgress(state.instances.get("instance-1"));
  assert.equal(authProgress?.phaseSince, 268_000);
  assert.equal(authProgress?.authoritativePhaseSince, true);
  assert.equal(resolveLivePhaseSince(authProgress, { verb: "thinking", since: 1_000 }), 268_000);

  // Without Hub phaseSince, resolveLivePhaseSince uses matching working_presence.since and ignores mismatched verbs.
  const localThinking = { state: "thinking", phaseSince: 270_000, authoritativePhaseSince: false };
  assert.equal(resolveLivePhaseSince(localThinking, { verb: "thinking", since: 208_000 }), 208_000);
  assert.equal(resolveLivePhaseSince(localThinking, { verb: "tool", since: 1_000 }), 270_000);
  assert.equal(resolveLivePhaseSince(undefined, { verb: "thinking", since: 208_000 }), 208_000);
  assert.equal(resolveLivePhaseSince(undefined, { verb: "idle", since: 208_000 }), undefined);
});

test("clearLiveWork never fabricates a synthetic writing -> thinking transition on unrelated message commits", () => {
  const writing = after([{ seq: 1, state: "writing" }]);
  assert.equal(clearLiveWork(writing, "reply-ack", 1_500), writing);
});
