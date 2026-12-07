const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  applyInstanceLive, commitLiveReply, expireLiveReplies, instanceLiveLabel, isInstanceLiveFrame, keepLiveInstances,
  liveBlockEditForMessage, liveReplies, liveReplyText, nextLiveReplyExpiry, LIVE_REPLY_SETTLE_MS, LIVE_TEXT_MAX_CHARS,
  NO_INSTANCE_LIVE,
} = require("./instance-live-state.ts");
const { liveStreamBlockBodySource } = require("@xmatrix/core-mbt");

const { liveFrame: frame } = require("./instance-live-test-frame.cjs");

/** The state after these frames, each one millisecond after the last, starting at `at`. */
function after(frames, state = NO_INSTANCE_LIVE, at = 1_000) {
  return frames.reduce((held, next, index) => applyInstanceLive(held, frame(next), at + index), state);
}

test("a segment's text grows frame by frame", () => {
  const state = after([{ seq: 1, append: "Hel" }, { seq: 2, append: "lo" }, { seq: 3 }]);
  const entry = state.instances.get("instance-1");
  assert.equal(entry.text, "Hello");
  assert.equal(entry.seq, 3);
  assert.equal(entry.clipped, undefined);
});

test("a new segment replaces the text", () => {
  const state = after([{ seq: 1, append: "first" }, { seq: 2, segmentId: "segment-2", append: "second" }]);
  assert.equal(state.instances.get("instance-1").text, "second");
  assert.equal(state.instances.get("instance-1").segmentId, "segment-2");
});

test("a missed frame discards the held text and keeps what comes after", () => {
  const state = after([{ seq: 1, append: "lost " }, { seq: 3, append: "kept" }, { seq: 4, append: " on" }]);
  const entry = state.instances.get("instance-1");
  assert.equal(entry.text, "kept on");
  assert.equal(entry.clipped, true);
});

test("a count that starts again, as on a new connection, is a gap too", () => {
  const state = after([{ seq: 7, append: "old" }, { seq: 1, append: "new" }]);
  assert.equal(state.instances.get("instance-1").text, "new");
  // A repeated frame is never appended twice.
  assert.equal(after([{ seq: 1, append: "a" }, { seq: 1, append: "a" }]).instances.get("instance-1").text, "a");
});

test("a segment begun after a gap is marked as possibly missing its start; one begun in order is not", () => {
  assert.equal(after([{ seq: 1 }, { seq: 5, segmentId: "segment-2", append: "x" }]).instances.get("instance-1").clipped, true);
  assert.equal(after([{ seq: 1 }, { seq: 2, segmentId: "segment-2", append: "x" }]).instances.get("instance-1").clipped, undefined);
});

test("each Instance holds its own segment and its own count", () => {
  const state = after([
    { seq: 1, append: "one" },
    { instanceId: "instance-2", seq: 40, segmentId: "other", state: "thinking" },
    { seq: 2, append: " more" },
  ]);
  assert.equal(state.instances.get("instance-1").text, "one more");
  assert.equal(state.instances.get("instance-2").state, "thinking");
});

test("idle with no reply clears the Instance", () => {
  const state = after([{ seq: 1, append: "local text" }, { seq: 2, state: "idle" }]);
  assert.equal(state.instances.size, 0);
  assert.deepEqual(liveReplies(state), []);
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

test("a marked reply has a row from its first frame, with the text so far", () => {
  const state = after([
    { seq: 1, replyMessageId: "reply-1", replyToMessageId: "asked-1", append: "On " },
    { seq: 2, replyMessageId: "reply-1", replyToMessageId: "asked-1", append: "it." },
  ], NO_INSTANCE_LIVE, 5_000);
  assert.deepEqual(liveReplies(state), [{
    replyMessageId: "reply-1", instanceId: "instance-1", channelId: "channel-1", replyToMessageId: "asked-1", since: 5_000,
  }]);
  assert.equal(liveReplyText(state, "reply-1"), "On it.");
  assert.equal(liveReplyText(state, "another"), undefined);
});

test("text that stays local to the Run has no row", () => {
  assert.deepEqual(liveReplies(after([{ seq: 1, append: "thinking aloud" }])), []);
});

test("a reply whose start was missed says so", () => {
  const state = after([{ seq: 1, replyMessageId: "reply-1", append: "lost" }, { seq: 3, replyMessageId: "reply-1", append: "the rest" }]);
  assert.equal(liveReplyText(state, "reply-1"), "…the rest");
});

test("an abandoned reply disappears", () => {
  const writing = after([{ seq: 1, replyMessageId: "reply-1", append: "half a" }]);
  const state = after([{ seq: 2, replyMessageId: "reply-1", replyAbandoned: true }], writing);
  assert.equal(state.instances.size, 0);
  assert.deepEqual(liveReplies(state), []);
  // Named or not, the reply its Instance is writing is the one given up.
  assert.deepEqual(liveReplies(after([{ seq: 2, replyAbandoned: true }], writing)), []);
});

test("a finished reply keeps its row until its message arrives", () => {
  const closed = after([
    { seq: 1, replyMessageId: "reply-1", append: "Done." },
    { seq: 2, replyMessageId: "reply-1", state: "idle" },
  ]);
  assert.equal(liveReplyText(closed, "reply-1"), "Done.");
  const committed = commitLiveReply(closed, "reply-1");
  assert.deepEqual(liveReplies(committed), []);
  assert.equal(committed.instances.size, 0);
  // Any other message arriving changes nothing.
  assert.equal(commitLiveReply(closed, "someone-elses"), closed);
});

test("an Instance that moves on leaves its reply waiting for its message, with no gap in the row", () => {
  const state = after([
    { seq: 1, replyMessageId: "reply-1", replyToMessageId: "asked-1", append: "Answer." },
    { seq: 2, segmentId: "segment-2", append: "now some local text" },
  ], NO_INSTANCE_LIVE, 2_000);
  assert.equal(state.instances.get("instance-1").replyMessageId, undefined);
  assert.deepEqual(liveReplies(state).map((reply) => [reply.replyMessageId, reply.replyToMessageId, reply.since]),
    [["reply-1", "asked-1", 2_000]]);
  assert.equal(liveReplyText(state, "reply-1"), "Answer.");
  assert.deepEqual(liveReplies(commitLiveReply(state, "reply-1")), []);
  assert.equal(commitLiveReply(state, "reply-1").instances.get("instance-1").text, "now some local text");
});

test("idle without the reply's id still leaves the reply waiting for its message", () => {
  const state = after([{ seq: 1, replyMessageId: "reply-1", append: "Answer." }, { seq: 2, state: "idle" }]);
  assert.equal(state.instances.size, 0);
  assert.equal(liveReplyText(state, "reply-1"), "Answer.");
});

test("a reply refused after its Instance moved on disappears, and what the Instance writes now stays", () => {
  const state = after([
    { seq: 1, replyMessageId: "reply-1", append: "Refused answer." },
    { seq: 2, segmentId: "segment-2", replyMessageId: "reply-2", append: "Next" },
    { seq: 3, segmentId: "segment-2", replyMessageId: "reply-1", replyAbandoned: true },
    { seq: 4, segmentId: "segment-2", replyMessageId: "reply-2", append: " answer." },
  ]);
  assert.deepEqual(liveReplies(state).map((reply) => reply.replyMessageId), ["reply-2"]);
  assert.equal(liveReplyText(state, "reply-2"), "Next answer.");
});

test("a waiting reply nobody answers is given up after the settle time", () => {
  const state = after([{ seq: 1, replyMessageId: "reply-1", append: "Lost." }, { seq: 2, state: "idle" }], NO_INSTANCE_LIVE, 1_000);
  const until = nextLiveReplyExpiry(state);
  assert.equal(until, 1_001 + LIVE_REPLY_SETTLE_MS);
  assert.equal(expireLiveReplies(state, until - 1), state);
  assert.deepEqual(liveReplies(expireLiveReplies(state, until)), []);
  assert.equal(nextLiveReplyExpiry(NO_INSTANCE_LIVE), undefined);
});

test("two replies stand in the order they began", () => {
  const state = after([
    { instanceId: "instance-2", seq: 1, replyMessageId: "reply-b", append: "b" },
    { seq: 1, replyMessageId: "reply-a", append: "a" },
  ]);
  assert.deepEqual(liveReplies(state).map((reply) => reply.replyMessageId), ["reply-b", "reply-a"]);
});

test("an Instance that left takes what it was writing with it, but not a reply already on its way", () => {
  const state = after([
    { seq: 1, replyMessageId: "reply-1", append: "Final." },
    { seq: 2, state: "idle" },
    { instanceId: "instance-2", seq: 1, replyMessageId: "reply-2", append: "cut off" },
  ]);
  const kept = keepLiveInstances(state, new Set(["instance-1"]));
  assert.deepEqual(liveReplies(kept).map((reply) => reply.replyMessageId), ["reply-1"]);
  assert.equal(keepLiveInstances(kept, new Set(["instance-1", "instance-9"])), kept);
});

test("a segment is held only up to its limit", () => {
  const long = "x".repeat(4_000);
  let state = NO_INSTANCE_LIVE;
  for (let seq = 1; seq <= LIVE_TEXT_MAX_CHARS / 4_000 + 2; seq += 1) state = applyInstanceLive(state, frame({ seq, append: long }), seq);
  assert.equal(state.instances.get("instance-1").text.length, LIVE_TEXT_MAX_CHARS);
});

test("a frame that is not what the protocol says is refused", () => {
  assert.equal(isInstanceLiveFrame(frame({ append: "ok", toolName: "Bash", replyMessageId: "m", replyAbandoned: false })), true);
  for (const bad of [
    null, "instance_live", { type: "instance_live" },
    frame({ type: "instance_activity" }), frame({ instanceId: "" }), frame({ instanceId: 7 }), frame({ channelId: undefined }),
    frame({ seq: "1" }), frame({ seq: 1.5 }), frame({ segmentId: "" }), frame({ state: "sleeping" }), frame({ append: 5 }),
    frame({ append: "x".repeat(4_001) }), frame({ toolName: {} }), frame({ replyMessageId: 1 }), frame({ replyToMessageId: [] }),
    frame({ replyAbandoned: "yes" }),
  ]) assert.equal(isInstanceLiveFrame(bad), false, JSON.stringify(bad)?.slice(0, 80));
});

const { instanceLiveProgress } = require("./instance-live-state.ts");

test("an Instance thinking or using tools reports live progress telemetry and steps", () => {
  const working = after([{ seq: 1, state: "thinking" }, { seq: 2, state: "tool", toolName: "Bash", toolDetail: "pnpm test" }]);
  const progress = instanceLiveProgress(working.instances.get("instance-1"));
  assert.deepEqual(progress, { label: "Bash", detail: "pnpm test", actions: 1, since: 1_000,
    steps: [{ tool: "Bash", detail: "pnpm test", at: 1_001 }] });
  const replying = applyInstanceLive(working, frame({ seq: 3, replyMessageId: "reply-1", append: "Hi" }), 1_010);
  assert.equal(instanceLiveProgress(replying.instances.get("instance-1"))?.reply, "reply-1");
});

test("each tool begun counts once, however many frames it reports, and the count runs on through a reply", () => {
  const state = after([
    { seq: 1, state: "tool", toolName: "Read" }, { seq: 2, state: "tool", toolName: "Read" },
    { seq: 3, state: "thinking" }, { seq: 4, state: "tool", toolName: "Read" },
    { seq: 5, state: "tool", toolName: "Edit" },
    { seq: 6, replyMessageId: "reply-1", append: "done" },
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
  state = applyInstanceLive(commitLiveReply(state, "work-1"), frame({ seq: 7, state: "tool", toolName: "Edit", workMessageId: "work-2" }), 2_000);
  assert.deepEqual(state.instances.get("instance-1").steps, [{ tool: "Edit", at: 2_000 }]);
});

test("a tool summary is kept to one bounded line and only while a tool runs", () => {
  const long = "x".repeat(400);
  const state = after([{ seq: 1, state: "tool", toolName: "Grep", toolDetail: `  ${long}  ` }]);
  assert.equal(state.instances.get("instance-1").toolDetail.length, 160);
  const next = applyInstanceLive(state, frame({ seq: 2, state: "thinking", toolDetail: "ignored" }), 1_010);
  assert.equal(next.instances.get("instance-1").toolDetail, undefined);
});

test("a stretch's message ends the stretch, keeps a reply being written, and the next name starts afresh", () => {
  let state = after([
    { seq: 1, state: "tool", toolName: "Read", workMessageId: "work-1" },
    { seq: 2, state: "tool", toolName: "Edit", workMessageId: "work-1" },
  ]);
  assert.equal(instanceLiveProgress(state.instances.get("instance-1"))?.workMessageId, "work-1");
  state = applyInstanceLive(state, frame({ seq: 3, replyMessageId: "reply-1", append: "Hi", workMessageId: "work-1" }), 1_100);
  state = commitLiveReply(state, "work-1");
  const entry = state.instances.get("instance-1");
  assert.equal(entry.replyMessageId, "reply-1");
  assert.equal(entry.text, "Hi");
  assert.equal(entry.actions, 0);
  assert.equal(entry.workMessageId, undefined);
  // A late frame still naming the ended stretch does not begin it again.
  state = applyInstanceLive(state, frame({ seq: 4, replyMessageId: "reply-1", append: "!", workMessageId: "work-1" }), 1_200);
  assert.equal(state.instances.get("instance-1").workMessageId, undefined);
  state = commitLiveReply(state, "reply-1");
  state = applyInstanceLive(state, frame({ seq: 5, state: "tool", toolName: "Bash", workMessageId: "work-2" }), 2_000);
  assert.equal(instanceLiveProgress(state.instances.get("instance-1"))?.workMessageId, "work-2");
  assert.equal(state.instances.get("instance-1").actions, 1);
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

test("committing an interim reply while still active transitions back to thinking instead of dropping the work row", () => {
  const writing = after([
    { seq: 1, replyMessageId: "reply-ack", state: "writing", append: "On it." },
  ]);
  const committed = commitLiveReply(writing, "reply-ack");
  assert.deepEqual(liveReplies(committed), []);
  const active = committed.instances.get("instance-1");
  assert.ok(active, "active Instance stays tracked after an interim reply commits");
  assert.equal(active.state, "thinking");
  assert.equal(active.replyMessageId, undefined);
  assert.equal(active.text, "");
  assert.equal(instanceLiveProgress(active)?.label, "Thinking");
  // Once the turn actually ends, idle clears it cleanly.
  const ended = applyInstanceLive(committed, frame({ seq: 2, state: "idle" }), 2_000);
  assert.equal(ended.instances.size, 0);
});

test("in-place streamed edit settles across thinking/tool/idle frames until channel_message_updated arrives (no text disappearance)", () => {
  // Case 1: non-final `edit:self` closes and immediately emits `thinking` + `tool` before PATCH lands.
  const expectedEdit = {
    blockId: "block-1", instanceId: "instance-1", mode: "replace", text: "Phase 2: verified root cause.",
  };
  let state = after([
    { seq: 1, segmentId: "seg-edit-1", state: "writing", editMessageId: "block-1", editMode: "replace", append: "Phase 2: " },
    { seq: 2, segmentId: "seg-edit-1", state: "writing", editMessageId: "block-1", editMode: "replace", append: "verified root cause." },
  ], NO_INSTANCE_LIVE, 1_000);
  assert.deepEqual(liveBlockEditForMessage(state, "block-1"), expectedEdit);

  state = applyInstanceLive(state, frame({ seq: 3, segmentId: "seg-work-2", state: "thinking" }), 1_080);
  assert.deepEqual(liveBlockEditForMessage(state, "block-1"), expectedEdit);

  state = applyInstanceLive(state, frame({ seq: 4, segmentId: "seg-work-2", state: "tool", toolName: "Bash" }), 1_160);
  assert.deepEqual(liveBlockEditForMessage(state, "block-1"), expectedEdit);

  // Settled edit survives an Instance leaving presence while its PATCH is already in flight.
  const afterLeave = keepLiveInstances(state, new Set());
  assert.deepEqual(liveBlockEditForMessage(afterLeave, "block-1"), expectedEdit);

  // Authoritative `channel_message_updated` lands and hands off cleanly.
  const committed = commitLiveReply(state, "block-1", "update", 1_500);
  assert.equal(liveBlockEditForMessage(committed, "block-1"), undefined);

  // Case 2: final `edit:self final` emits `idle` before PATCH lands.
  let finalState = after([
    { seq: 10, segmentId: "seg-final", state: "writing", editMessageId: "block-2", editMode: "append", append: "All checks green." },
    { seq: 11, segmentId: "seg-idle", state: "idle" },
  ], NO_INSTANCE_LIVE, 2_000);
  assert.equal(finalState.instances.size, 0);
  assert.deepEqual(liveBlockEditForMessage(finalState, "block-2"), {
    blockId: "block-2", instanceId: "instance-1", mode: "append", text: "All checks green.",
  });
  const expiry = nextLiveReplyExpiry(finalState);
  assert.equal(expiry, 2_001 + LIVE_REPLY_SETTLE_MS);
  assert.equal(liveBlockEditForMessage(expireLiveReplies(finalState, expiry - 1), "block-2")?.text, "All checks green.");
  assert.equal(liveBlockEditForMessage(expireLiveReplies(finalState, expiry), "block-2"), undefined);
});

test("reverse race: late frames for an already-committed edit segment or reply are fenced without overwriting text or causing seq gaps", () => {
  // Active edit commits before a late tail frame of the SAME segment arrives (e.g. 100ms cross-cell batch).
  let state = after([
    { seq: 1, segmentId: "seg-edit", state: "writing", editMessageId: "block-1", editMode: "replace", append: "Full new " },
  ], NO_INSTANCE_LIVE, 1_000);
  state = commitLiveReply(state, "block-1", "update", 1_050);
  assert.equal(liveBlockEditForMessage(state, "block-1"), undefined);

  // Late tail frame of `seg-edit` arrives at seq 2: MUST be fenced (never overwrite committed body with just "tail.")
  // AND MUST advance held.seq to 2 so seq 3 on a brand new segment is NOT falsely marked clipped.
  state = applyInstanceLive(state, frame({
    seq: 2, segmentId: "seg-edit", state: "writing", editMessageId: "block-1", editMode: "replace", append: "tail.",
  }), 1_100);
  assert.equal(liveBlockEditForMessage(state, "block-1"), undefined);
  assert.equal(state.instances.get("instance-1").seq, 2);

  // A genuinely new edit segment (`seg-edit-2`) on the SAME block is NOT blocked and NOT clipped.
  state = applyInstanceLive(state, frame({
    seq: 3, segmentId: "seg-edit-2", state: "writing", editMessageId: "block-1", editMode: "replace", append: "Second edit.",
  }), 1_200);
  assert.deepEqual(liveBlockEditForMessage(state, "block-1"), {
    blockId: "block-1", instanceId: "instance-1", mode: "replace", text: "Second edit.",
  });
  assert.equal(state.instances.get("instance-1").clipped, undefined);

  // Committed new reply id also fences late reply frames.
  let replyState = commitLiveReply(NO_INSTANCE_LIVE, "reply-fast", "create", 2_000);
  replyState = applyInstanceLive(replyState, frame({
    seq: 1, segmentId: "seg-late-reply", state: "writing", replyMessageId: "reply-fast", append: "late suffix",
  }), 2_050);
  assert.deepEqual(liveReplies(replyState), []);
});

test("create vs update commit isolation protects rapid edit:self on a still-settling newly created block", () => {
  // Block 1 (`M1`) streams and closes; Block 2 immediately opens `edit:self` targeting `M1` before POST M1 lands.
  let state = after([
    { seq: 1, segmentId: "seg-create", state: "writing", replyMessageId: "M1", append: "v1 progress" },
    { seq: 2, segmentId: "seg-edit", state: "writing", editMessageId: "M1", editMode: "replace", append: "v2 full answer" },
  ], NO_INSTANCE_LIVE, 1_000);
  assert.equal(liveReplyText(state, "M1"), "v1 progress");
  assert.equal(liveBlockEditForMessage(state, "M1")?.text, "v2 full answer");
  assert.equal(liveStreamBlockBodySource(true, true, false, false), "live_block_edit");
  assert.equal(liveStreamBlockBodySource(false, true, false, false), "live_block_edit");

  // `channel_message_received(M1)` (`create`) lands first: clears settling reply M1, MUST keep active edit M1!
  state = commitLiveReply(state, "M1", "create", 1_200);
  assert.deepEqual(liveReplies(state), []);
  assert.deepEqual(liveBlockEditForMessage(state, "M1"), {
    blockId: "M1", instanceId: "instance-1", mode: "replace", text: "v2 full answer",
  });

  // `channel_message_updated(M1)` (`update`) lands next: clears edit M1 cleanly.
  state = commitLiveReply(state, "M1", "update", 1_600);
  assert.equal(liveBlockEditForMessage(state, "M1"), undefined);
});

test("chained rapid edits onto the same block settle and commit in FIFO order without wiping the newer active edit", () => {
  let state = after([
    { seq: 1, segmentId: "seg-e1", state: "writing", editMessageId: "B", editMode: "replace", append: "edit one" },
    { seq: 2, segmentId: "seg-e2", state: "writing", editMessageId: "B", editMode: "replace", append: "edit two" },
  ], NO_INSTANCE_LIVE, 1_000);
  // Active edit two takes visual precedence while edit one settles in FIFO queue.
  assert.equal(liveBlockEditForMessage(state, "B")?.text, "edit two");

  // First `channel_message_updated(B)` (for edit one) pops ONLY `seg-e1`, keeping active `seg-e2` untouched!
  state = commitLiveReply(state, "B", "update", 1_200);
  assert.equal(liveBlockEditForMessage(state, "B")?.text, "edit two");

  // Second `channel_message_updated(B)` (for edit two) clears active `seg-e2`.
  state = commitLiveReply(state, "B", "update", 1_500);
  assert.equal(liveBlockEditForMessage(state, "B"), undefined);
});

test("abandoned streamed edit retracts its settling preview without disturbing a newer active stream", () => {
  let state = after([
    { seq: 1, segmentId: "seg-bad-edit", state: "writing", editMessageId: "B", editMode: "replace", append: "refused text" },
    { seq: 2, segmentId: "seg-next-reply", state: "writing", replyMessageId: "R2", append: "recovery" },
    { seq: 3, segmentId: "seg-bad-edit", state: "writing", editMessageId: "B", replyAbandoned: true },
    { seq: 4, segmentId: "seg-next-reply", state: "writing", replyMessageId: "R2", append: " reply" },
  ], NO_INSTANCE_LIVE, 1_000);
  assert.equal(liveBlockEditForMessage(state, "B"), undefined);
  assert.equal(liveReplyText(state, "R2"), "recovery reply");
});

test("causal streamSegmentId fences late frames even when commit lands before the first WS frame", () => {
  // Reverse race: `channel_message_updated(B, streamSegmentId="seg-early")` lands BEFORE any WS frame.
  let state = commitLiveReply(NO_INSTANCE_LIVE, "B", "update", 1_000, "seg-early");
  // Late streaming frames for `seg-early` must be dropped by the proactive causal fence.
  state = applyInstanceLive(state, frame({
    seq: 1, segmentId: "seg-early", state: "writing", editMessageId: "B", editMode: "replace", append: "stale body",
  }), 1_050);
  assert.equal(liveBlockEditForMessage(state, "B"), undefined);

  // A subsequent newer segment `seg-next` on the same block streams normally.
  state = applyInstanceLive(state, frame({
    seq: 2, segmentId: "seg-next", state: "writing", editMessageId: "B", editMode: "replace", append: "fresh body",
  }), 1_100);
  assert.equal(liveBlockEditForMessage(state, "B")?.text, "fresh body");
});

test("causal streamSegmentId retires exact settling segment and never clears a newer active edit on mismatch", () => {
  let state = after([
    { seq: 1, segmentId: "seg-e1", state: "writing", editMessageId: "B", editMode: "replace", append: "edit one" },
    { seq: 2, segmentId: "seg-e2", state: "writing", editMessageId: "B", editMode: "replace", append: "edit two" },
    { seq: 3, segmentId: "seg-e3", state: "writing", editMessageId: "B", editMode: "replace", append: "edit three" },
  ], NO_INSTANCE_LIVE, 1_000);
  // Active edit is seg-e3; settling edits are [seg-e1, seg-e2].
  assert.equal(liveBlockEditForMessage(state, "B")?.text, "edit three");

  // Out-of-order commit for `seg-e2` retires ONLY `seg-e2` (leaving seg-e1 and active seg-e3 intact).
  state = commitLiveReply(state, "B", "update", 1_100, "seg-e2");
  assert.equal(liveBlockEditForMessage(state, "B")?.text, "edit three");
  assert.deepEqual(state.settlingEdits?.map((e) => e.segmentId), ["seg-e1"]);

  // Commit for an unseen older segment `seg-e0` MUST NOT clear active `seg-e3` or pop `seg-e1`.
  state = commitLiveReply(state, "B", "update", 1_150, "seg-e0");
  assert.equal(liveBlockEditForMessage(state, "B")?.text, "edit three");
  assert.deepEqual(state.settlingEdits?.map((e) => e.segmentId), ["seg-e1"]);

  // Commit for `seg-e1` retires `seg-e1`; active `seg-e3` remains intact.
  state = commitLiveReply(state, "B", "update", 1_200, "seg-e1");
  assert.equal(liveBlockEditForMessage(state, "B")?.text, "edit three");
  assert.deepEqual(state.settlingEdits ?? [], []);

  // Commit for `seg-e3` retires active `seg-e3`.
  state = commitLiveReply(state, "B", "update", 1_250, "seg-e3");
  assert.equal(liveBlockEditForMessage(state, "B"), undefined);
});
