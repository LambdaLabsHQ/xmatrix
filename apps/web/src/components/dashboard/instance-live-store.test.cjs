const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { createInstanceLiveStore } = require("./instance-live-store.ts");
const { liveFrame: frame } = require("./instance-live-test-frame.cjs");

/** A store on a hand-driven animation frame and clock, focused on channel-1 with instance-1 live. */
function harness() {
  let scheduled = null;
  let schedules = 0;
  let clock = 1_000;
  const store = createInstanceLiveStore({
    schedule: (flush) => { schedules += 1; scheduled = flush; return () => { scheduled = null; }; },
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
    advance: (ms) => { clock += ms; },
  };
}

test("frames that arrive between two animation frames are one commit", () => {
  const h = harness();
  for (let seq = 1; seq <= 12; seq += 1) h.store.receive(frame({ seq, state: "writing" }));
  assert.equal(h.schedules(), 1);
  assert.equal(h.commits(), 0, "nothing is drawn before the animation frame");
  assert.equal(h.store.label("instance-1"), undefined);
  h.paint();
  assert.equal(h.commits(), 1);
  assert.equal(h.store.label("instance-1"), "Writing");
});

test("progress keeps its object identity while the step does not change", () => {
  const h = harness();
  h.store.receive(frame({ seq: 1, state: "tool", toolName: "Read", toolDetail: "a.ts", workMessageId: "work-1", anchorMessageId: "blk-1" }));
  h.paint();
  const first = h.store.progress("instance-1");
  assert.equal(first?.label, "Read");
  assert.equal(first?.anchorMessageId, "blk-1");
  h.store.receive(frame({ seq: 2, state: "tool", toolName: "Read", toolDetail: "a.ts", workMessageId: "work-1", anchorMessageId: "blk-1" }));
  h.paint();
  assert.equal(h.store.progress("instance-1"), first);
});

test("a frame for another Channel, or from an Instance not live here, is dropped", () => {
  const h = harness();
  h.store.receive(frame({ channelId: "channel-2", state: "thinking" }));
  h.store.receive(frame({ instanceId: "instance-unknown", state: "thinking" }));
  h.store.receive({ type: "instance_live", instanceId: "instance-1" });
  h.store.receive("not a frame");
  h.paint();
  assert.equal(h.store.label("instance-1"), undefined);
  assert.equal(h.commits(), 0);
});

test("with no Channel focused nothing is held or scheduled", () => {
  const h = harness();
  h.store.focus(null);
  h.store.receive(frame({ state: "thinking" }));
  assert.equal(h.pendingFrame(), false);
});

test("a frame still waiting when the focus moves is not applied to the next Channel", () => {
  const h = harness();
  h.store.receive(frame({ state: "thinking" }));
  h.store.focus("channel-2");
  h.store.instances("channel-2", new Set(["instance-1"]));
  h.paint();
  assert.equal(h.store.label("instance-1"), undefined);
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
    h.store.receive(frame({ state: "tool", toolName: "Bash" }));
    h.paint();
    assert.equal(h.store.label("instance-1"), "Bash");
    end(h.store);
    assert.equal(h.store.label("instance-1"), undefined);
    assert.equal(h.store.progress("instance-1"), undefined);
    assert.equal(h.commits(), 2);
  }
});

test("committedWork flushes pending frames and resets only the matching work stretch", () => {
  const h = harness();
  h.store.receive(frame({ seq: 1, state: "tool", toolName: "Read", workMessageId: "work-1" }));
  h.store.committedWork("unrelated-message");
  assert.equal(h.store.progress("instance-1")?.workMessageId, "work-1");
  assert.equal(h.store.progress("instance-1")?.actions, 1);

  h.store.committedWork("work-1");
  assert.equal(h.store.progress("instance-1")?.workMessageId, undefined);
  assert.equal(h.store.progress("instance-1")?.actions, 0);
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
