const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { CHANNEL_LIVE_WATCH_MS } = require("@xmatrix/protocol/connections/human");
const { createChannelLiveWatch } = require("./channel-live-watch.ts");
const { createChannelLive } = require("./channel-live.ts");

function socket() {
  const sent = [];
  return { readyState: 1, sent, send: (data) => sent.push(JSON.parse(data)) };
}

function timers() {
  const pending = [];
  let clock = 0;
  return {
    setTimer: (callback, ms) => {
      const timer = { callback, at: clock + ms };
      pending.push(timer);
      return () => { const index = pending.indexOf(timer); if (index >= 0) pending.splice(index, 1); };
    },
    advance: (ms) => {
      const end = clock + ms;
      for (;;) {
        const next = pending.filter((timer) => timer.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        pending.splice(pending.indexOf(next), 1);
        clock = next.at;
        next.callback();
      }
      clock = end;
    },
    count: () => pending.length,
  };
}

const live = (...ids) => new Set(ids);
const watchOf = (channelId) => ({ type: "user_watch_channel_live", channelId });

/** A watch on fake timers whose Channel has one live Instance and whose socket has focused it. */
function watching() {
  const clock = timers();
  const watch = createChannelLiveWatch({ setTimer: clock.setTimer });
  const ws = socket();
  watch.instances("channel-1", live("instance-1"));
  watch.focused(ws, "channel-1");
  return { clock, watch, ws };
}

test("the watch is asked for at focus and again before it runs out", () => {
  const { clock, ws } = watching();
  assert.deepEqual(ws.sent, [watchOf("channel-1")]);
  clock.advance(44_999);
  assert.equal(ws.sent.length, 1);
  clock.advance(1);
  assert.equal(ws.sent.length, 2);
  // Every renewal lands inside the watch the one before it was granted.
  clock.advance(CHANNEL_LIVE_WATCH_MS * 3);
  assert.equal(ws.sent.length, 6);
  assert.ok(ws.sent.every((message) => message.channelId === "channel-1" && message.requestId === undefined));
});

test("a Channel with no live Instance is never watched, and is watched once one becomes live", () => {
  const clock = timers();
  const watch = createChannelLiveWatch({ setTimer: clock.setTimer });
  const ws = socket();
  watch.instances("channel-1", live());
  watch.focused(ws, "channel-1");
  clock.advance(CHANNEL_LIVE_WATCH_MS * 2);
  assert.deepEqual(ws.sent, []);
  assert.equal(clock.count(), 0);
  watch.instances("channel-1", live("instance-1"));
  assert.deepEqual(ws.sent, [watchOf("channel-1")]);
});

test("another Instance becoming live under a standing watch is asked for now; the same Instances again are not", () => {
  const { clock, watch, ws } = watching();
  clock.advance(10_000);
  watch.instances("channel-1", live("instance-1"));
  assert.equal(ws.sent.length, 1);
  watch.instances("channel-1", live("instance-1", "instance-2"));
  assert.equal(ws.sent.length, 2);
  // The renewal is counted from the last request.
  clock.advance(44_999);
  assert.equal(ws.sent.length, 2);
  clock.advance(1);
  assert.equal(ws.sent.length, 3);
  // One leaving asks for nothing.
  watch.instances("channel-1", live("instance-2"));
  assert.equal(ws.sent.length, 3);
});

test("the last live Instance leaving stops the renewals", () => {
  const { clock, watch, ws } = watching();
  watch.instances("channel-1", live());
  clock.advance(CHANNEL_LIVE_WATCH_MS * 2);
  assert.equal(ws.sent.length, 1);
  assert.equal(clock.count(), 0);
});

test("live Instances of another Channel do not keep a watch of the focused one", () => {
  const clock = timers();
  const watch = createChannelLiveWatch({ setTimer: clock.setTimer });
  const ws = socket();
  watch.instances("channel-2", live("instance-9"));
  watch.focused(ws, "channel-1");
  assert.deepEqual(ws.sent, []);
});

test("a hidden page stops renewing and asks again when shown", () => {
  const { clock, watch, ws } = watching();
  watch.visible(false);
  clock.advance(CHANNEL_LIVE_WATCH_MS * 2);
  assert.equal(ws.sent.length, 1);
  assert.equal(clock.count(), 0);
  watch.visible(true);
  assert.equal(ws.sent.length, 2);
  // Being told it is visible again changes nothing.
  watch.visible(true);
  assert.equal(ws.sent.length, 2);
});

test("moving focus watches the new Channel and no longer the old; no focus watches nothing", () => {
  const { clock, watch, ws } = watching();
  // The new Channel's Instances are known before its focus is sent.
  watch.instances("channel-2", live("instance-7"));
  assert.equal(ws.sent.length, 1);
  clock.advance(CHANNEL_LIVE_WATCH_MS);
  assert.equal(ws.sent.length, 1, "the old Channel is not renewed once the page shows another");
  watch.focused(ws, "channel-2");
  assert.deepEqual(ws.sent[1], watchOf("channel-2"));
  watch.focused(ws, null);
  clock.advance(CHANNEL_LIVE_WATCH_MS * 2);
  assert.equal(ws.sent.length, 2);
});

test("a closed socket is never written to, and the next socket is asked after its own focus", () => {
  const { clock, watch, ws } = watching();
  watch.socketDown();
  clock.advance(CHANNEL_LIVE_WATCH_MS * 2);
  assert.equal(ws.sent.length, 1);
  const next = socket();
  // Presence may be heard before the new socket has focused anything.
  watch.instances("channel-1", live("instance-1", "instance-2"));
  assert.deepEqual(next.sent, []);
  watch.focused(next, "channel-1");
  assert.deepEqual(next.sent, [watchOf("channel-1")]);
  assert.equal(ws.sent.length, 1);
});

test("a socket that closed without notice ends the renewals at the next one", () => {
  const { clock, ws } = watching();
  ws.readyState = 3;
  clock.advance(CHANNEL_LIVE_WATCH_MS * 2);
  assert.equal(ws.sent.length, 1);
  assert.equal(clock.count(), 0);
});

test("a socket not open yet is not asked", () => {
  const clock = timers();
  const watch = createChannelLiveWatch({ setTimer: clock.setTimer });
  const ws = socket();
  ws.readyState = 0;
  watch.instances("channel-1", live("instance-1"));
  watch.focused(ws, "channel-1");
  assert.deepEqual(ws.sent, []);
});

test("the shell's live output follows focus and the socket as one: watch, live progress, and block streams together", () => {
  const clock = timers();
  const flushes = [];
  const channelLive = createChannelLive({
    setTimer: clock.setTimer,
    schedule: (run) => {
      flushes.push(run);
      return () => {
        const idx = flushes.indexOf(run);
        if (idx >= 0) flushes.splice(idx, 1);
      };
    },
    now: () => 0,
  });
  const ws = socket();
  channelLive.instances("channel-1", live("instance-1"));
  channelLive.focused(ws, "channel-1");
  assert.deepEqual(ws.sent, [watchOf("channel-1")]);
  channelLive.store.receive({
    type: "instance_live",
    instanceId: "instance-1",
    channelId: "channel-1",
    seq: 1,
    segmentId: "s",
    state: "tool",
    toolName: "Bash",
  });
  channelLive.blockStream.receive({
    type: "channel_block_state",
    channelId: "channel-1",
    blockId: "reply-1",
    entityVersion: 0,
    liveRev: 1,
    status: "streaming",
    body: "Hi",
  });
  while (flushes.length > 0) flushes.shift()();
  assert.equal(channelLive.store.label("instance-1"), "Bash");
  assert.equal(channelLive.blockStream.entry("reply-1")?.body, "Hi");
  channelLive.socketDown();
  assert.equal(channelLive.store.label("instance-1"), undefined);
  // A reply being written stays on screen across a socket drop.
  assert.equal(channelLive.blockStream.entry("reply-1")?.body, "Hi");
  clock.advance(CHANNEL_LIVE_WATCH_MS * 2);
  assert.equal(ws.sent.length, 1);
});

test("rewatch re-asks immediately when standing and resets the renewal timer, and is a no-op otherwise", () => {
  const { clock, watch, ws } = watching();
  clock.advance(10_000);
  assert.equal(ws.sent.length, 1);
  watch.rewatch();
  assert.equal(ws.sent.length, 2);
  assert.deepEqual(ws.sent[1], watchOf("channel-1"));
  clock.advance(44_999);
  assert.equal(ws.sent.length, 2);
  clock.advance(1);
  assert.equal(ws.sent.length, 3);
  watch.visible(false);
  watch.rewatch();
  assert.equal(ws.sent.length, 3, "hidden page does not rewatch");
});
