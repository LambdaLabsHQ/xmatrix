const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { createInstanceLiveStore } = require("./instance-live-store.ts");
const { LIVE_REPLY_SETTLE_MS } = require("./instance-live-state.ts");

const { liveFrame: frame } = require("./instance-live-test-frame.cjs");

/** A store on a hand-driven animation frame, clock and timer, focused on channel-1 with instance-1 live. */
function harness() {
  let scheduled = null;
  let schedules = 0;
  let clock = 1_000;
  const timers = [];
  const store = createInstanceLiveStore({
    schedule: (flush) => { schedules += 1; scheduled = flush; return () => { scheduled = null; }; },
    setTimer: (callback, ms) => {
      const timer = { callback, at: clock + ms };
      timers.push(timer);
      return () => { timers.splice(timers.indexOf(timer), 1); };
    },
    now: () => clock,
  });
  let commits = 0;
  store.subscribe(() => { commits += 1; });
  store.focus("channel-1");
  store.instances("channel-1", new Set(["instance-1"]));
  return {
    store,
    commits: () => commits,
    schedules: () => schedules,
    pendingFrame: () => scheduled !== null,
    paint: () => { const run = scheduled; scheduled = null; run?.(); },
    advance: (ms) => {
      clock += ms;
      for (const timer of timers.filter((entry) => entry.at <= clock)) { timers.splice(timers.indexOf(timer), 1); timer.callback(); }
    },
  };
}

test("frames that arrive between two animation frames are one commit", () => {
  const h = harness();
  for (let seq = 1; seq <= 12; seq += 1) h.store.receive(frame({ seq, replyMessageId: "reply-1", append: `${seq} ` }));
  assert.equal(h.schedules(), 1);
  assert.equal(h.commits(), 0, "nothing is drawn before the animation frame");
  assert.equal(h.store.replyText("reply-1"), undefined);
  h.paint();
  assert.equal(h.commits(), 1);
  assert.equal(h.store.replyText("reply-1"), "1 2 3 4 5 6 7 8 9 10 11 12 ");
  assert.equal(h.store.label("instance-1"), "Writing");
});

test("the list of replies keeps its identity while only their words change", () => {
  const h = harness();
  h.store.receive(frame({ seq: 1, replyMessageId: "reply-1", append: "a" }));
  h.paint();
  const replies = h.store.replies();
  assert.deepEqual(replies.map((reply) => reply.replyMessageId), ["reply-1"]);
  h.store.receive(frame({ seq: 2, replyMessageId: "reply-1", append: "b" }));
  h.paint();
  assert.equal(h.store.replies(), replies);
  assert.equal(h.store.replyText("reply-1"), "ab");
});

test("a frame for another Channel, or from an Instance not live here, is dropped", () => {
  const h = harness();
  h.store.receive(frame({ channelId: "channel-2", replyMessageId: "reply-x", append: "elsewhere" }));
  h.store.receive(frame({ instanceId: "instance-unknown", replyMessageId: "reply-y", append: "who" }));
  h.store.receive({ type: "instance_live", instanceId: "instance-1" });
  h.store.receive("not a frame");
  h.paint();
  assert.deepEqual(h.store.replies(), []);
  assert.equal(h.commits(), 0);
});

test("with no Channel focused nothing is held or scheduled", () => {
  const h = harness();
  h.store.focus(null);
  h.store.receive(frame({ replyMessageId: "reply-1", append: "a" }));
  assert.equal(h.pendingFrame(), false);
});

test("a frame still waiting when the focus moves is not applied to the next Channel", () => {
  const h = harness();
  h.store.receive(frame({ replyMessageId: "reply-1", append: "a" }));
  h.store.focus("channel-2");
  h.store.instances("channel-2", new Set(["instance-1"]));
  h.paint();
  assert.deepEqual(h.store.replies(), []);
});

test("losing focus, the socket closing, and the Instance leaving each clear what was held", () => {
  for (const end of [
    (store) => store.focus("channel-2"),
    (store) => store.focus(null),
    (store) => store.clear(),
    (store) => store.instances("channel-1", new Set()),
    // The live Instances named are another Channel's: they say nothing of this one.
    (store) => store.instances("channel-2", new Set(["instance-1"])),
  ]) {
    const h = harness();
    h.store.receive(frame({ replyMessageId: "reply-1", append: "half" }));
    h.paint();
    assert.equal(h.store.replies().length, 1);
    end(h.store);
    assert.deepEqual(h.store.replies(), []);
    assert.equal(h.store.label("instance-1"), undefined);
    assert.equal(h.commits(), 2);
  }
});

test("the committed message takes the reply's place at once", () => {
  const h = harness();
  h.store.receive(frame({ replyMessageId: "reply-1", append: "Done." }));
  h.paint();
  h.store.committed("unrelated-message");
  assert.equal(h.commits(), 1);
  h.store.committed("reply-1");
  assert.deepEqual(h.store.replies(), []);
  assert.equal(h.commits(), 2);
});

test("a reply whose message never comes is given up without another frame arriving", () => {
  const h = harness();
  h.store.receive(frame({ seq: 1, replyMessageId: "reply-1", append: "Lost." }));
  h.store.receive(frame({ seq: 2, state: "idle" }));
  h.paint();
  assert.equal(h.store.replyText("reply-1"), "Lost.");
  h.advance(LIVE_REPLY_SETTLE_MS - 1);
  assert.equal(h.store.replies().length, 1);
  h.advance(1);
  assert.deepEqual(h.store.replies(), []);
});

test("an unsubscribed view hears nothing more", () => {
  const h = harness();
  let heard = 0;
  const stop = h.store.subscribe(() => { heard += 1; });
  h.store.receive(frame({ seq: 1, state: "thinking" }));
  h.paint();
  stop();
  h.store.receive(frame({ seq: 2, state: "tool", toolName: "Read" }));
  h.paint();
  assert.equal(heard, 1);
  assert.equal(h.store.label("instance-1"), "Read");
});

test("unhydrated channel roster (rosterKnown=false) accepts early instance_live frames until roster lands", () => {
  let scheduled = null;
  const store = createInstanceLiveStore({
    schedule: (flush) => { scheduled = flush; return () => { scheduled = null; }; },
    now: () => 1_000,
  });
  store.focus("channel-1");
  store.instances("channel-1", new Set(), false);
  store.receive(frame({ seq: 1, state: "tool", toolName: "status", toolDetail: "CI running" }));
  scheduled?.();
  assert.equal(store.label("instance-1"), "status");
  // Once rosterKnown=true arrives without instance-1, it clears as usual.
  store.instances("channel-1", new Set(), true);
  assert.equal(store.label("instance-1"), undefined);
});

test("committed() flushes buffered pending frames and fences the committed segment against late overwrite", () => {
  const h = harness();
  h.store.receive(frame({ seq: 1, segmentId: "seg-e1", state: "writing", editMessageId: "block-1", editMode: "replace", append: "Hello " }));
  h.paint();
  assert.equal(h.store.blockEdit("block-1")?.text, "Hello ");

  // Tail frame arrives in `pending` (before rAF) and `channel_message_updated` lands synchronously.
  h.store.receive(frame({ seq: 2, segmentId: "seg-e1", state: "writing", editMessageId: "block-1", editMode: "replace", append: "world." }));
  h.store.committed("block-1", "update");
  assert.equal(h.store.blockEdit("block-1"), undefined);

  // Even if another late frame for `seg-e1` arrives later (cross-cell batch), it cannot overwrite the committed body.
  h.store.receive(frame({ seq: 3, segmentId: "seg-e1", state: "writing", editMessageId: "block-1", editMode: "replace", append: "!" }));
  h.paint();
  assert.equal(h.store.blockEdit("block-1"), undefined);
});

test("a settling in-place edit stays visible after idle and expires automatically at LIVE_REPLY_SETTLE_MS", () => {
  const h = harness();
  h.store.receive(frame({ seq: 1, segmentId: "seg-edit", state: "writing", editMessageId: "block-9", editMode: "replace", append: "Updated body" }));
  h.store.receive(frame({ seq: 2, segmentId: "seg-idle", state: "idle" }));
  h.paint();
  assert.equal(h.store.blockEdit("block-9")?.text, "Updated body");

  h.advance(LIVE_REPLY_SETTLE_MS - 1);
  assert.equal(h.store.blockEdit("block-9")?.text, "Updated body");
  h.advance(1);
  assert.equal(h.store.blockEdit("block-9"), undefined);
});

test("committed(id, 'update', streamSegmentId) fences late frames for that segment without wiping a newer active stream", () => {
  const h = harness();
  h.store.receive(frame({ seq: 1, segmentId: "seg-new", state: "writing", editMessageId: "block-7", editMode: "replace", append: "Newer stream" }));
  h.paint();
  assert.equal(h.store.blockEdit("block-7")?.text, "Newer stream");

  // Older commit `seg-old` arrives while `seg-new` is active: `seg-new` stays live and `seg-old` is fenced.
  h.store.committed("block-7", "update", "seg-old");
  assert.equal(h.store.blockEdit("block-7")?.text, "Newer stream");

  h.store.receive(frame({ seq: 2, segmentId: "seg-old", state: "writing", editMessageId: "block-7", editMode: "replace", append: "Stale replay" }));
  h.paint();
  assert.equal(h.store.blockEdit("block-7")?.text, "Newer stream");

  h.store.committed("block-7", "update", "seg-new");
  assert.equal(h.store.blockEdit("block-7"), undefined);
});
