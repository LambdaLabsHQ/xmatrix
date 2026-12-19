const assert = require("node:assert/strict");
const test = require("node:test");
require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { createHumanFramePackets, isDeferredHumanFrame } = require("./human-frame-packets.ts");

function packets(t, packetMs) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const received = [];
  const buffer = createHumanFramePackets({ deliver: (frames) => received.push(frames), packetMs });
  t.after(() => buffer.dispose());
  return { buffer, received, push: (value) => buffer.push(JSON.stringify(value)) };
}

test("Human state waits at most one short window without dropping repeated cards", (t) => {
  const { received, push } = packets(t);
  for (const step of [1, 2, 3]) push({ type: "enhanced_presence", agent: { id: "same" }, step });
  t.mock.timers.tick(15);
  assert.equal(received.length, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(received[0].map((frame) => frame.value.step), [1, 2, 3]);
});

test("messages, digests and malformed frames are immediate ordered barriers", (t) => {
  const { buffer, received, push } = packets(t);
  push({ type: "presence", sequence: 1 });
  push({ type: "message", sequence: 2 });
  assert.deepEqual(received[0].map((frame) => frame.value.sequence), [1, 2]);
  push({ type: "channel_updated", sequence: 3 });
  push({ type: "presence_digest", sequence: 4 });
  assert.deepEqual(received[1].map((frame) => frame.value.sequence), [3, 4]);
  buffer.push("not JSON");
  assert.deepEqual(received[2], [{ kind: "raw", data: "not JSON" }]);
  push({ type: "agent_lifecycle", sequence: 5 });
  t.mock.timers.tick(16);
  assert.equal(received[3][0].value.sequence, 5, "bad input never poisons later state");
  assert.equal(isDeferredHumanFrame({ type: "observable_event" }), true);
  // An Instance's live output comes many times a second: it rides the same short window.
  assert.equal(isDeferredHumanFrame({ type: "instance_live" }), true);
  // Collaborative cursors and live block drafts flush immediately with zero 16ms deferral.
  assert.equal(isDeferredHumanFrame({ type: "working_presence" }), false);
  assert.equal(isDeferredHumanFrame({ type: "channel_live_block_draft" }), false);
  assert.equal(isDeferredHumanFrame({ type: "future_authority_change" }), false);
});

test("a busy socket has bounded packets and disposal drops an old session's tail", (t) => {
  const { buffer, received, push } = packets(t);
  for (let sequence = 0; sequence < 600; sequence += 1) push({ type: "presence", sequence });
  assert.ok(received.length >= 2, "a producer cannot grow an unlimited pending array");
  buffer.flush();
  assert.deepEqual(received.flat().map((frame) => frame.value.sequence), Array.from({ length: 600 }, (_, i) => i));
  push({ type: "presence", sequence: 600 });
  buffer.dispose();
  t.mock.timers.tick(1_000);
  assert.equal(received.flat().length, 600);
});

test("one large snapshot flushes rather than retaining more large snapshots", (t) => {
  const { received, push } = packets(t);
  push({ type: "channel_updated", body: "x".repeat(1_048_576) });
  assert.equal(received.length, 1);
  assert.equal(received[0].length, 1);
});

test("iOS thermal packet window coalesces deferred state to 100ms while keeping control frames immediate", (t) => {
  const { IOS_HUMAN_PACKET_MS, resolveHumanPacketMs } = require("./human-frame-packets.ts");
  assert.equal(IOS_HUMAN_PACKET_MS, 100);
  assert.equal(resolveHumanPacketMs(100), 100);
  const { buffer, received } = packets(t, IOS_HUMAN_PACKET_MS);
  buffer.push(JSON.stringify({ type: "presence", sequence: 1 }));
  buffer.push(JSON.stringify({ type: "instance_live", sequence: 2 }));
  t.mock.timers.tick(99);
  assert.equal(received.length, 0, "deferred frames stay coalesced for the 100ms iOS thermal window");
  t.mock.timers.tick(1);
  assert.equal(received.length, 1);
  assert.deepEqual(received[0].map((frame) => frame.value.sequence), [1, 2]);
  buffer.push(JSON.stringify({ type: "message", sequence: 3 }));
  assert.equal(received.length, 2, "chat messages still flush at 0ms");
});

test("channel_block_state flushes first visible text and terminal states at 0ms without wasting fast path on empty open", (t) => {
  const { IOS_HUMAN_PACKET_MS } = require("./human-frame-packets.ts");
  const { buffer, received } = packets(t, IOS_HUMAN_PACKET_MS);

  // Empty open shell does not flush early and does not consume the block's first-visible-text fast path.
  buffer.push(JSON.stringify({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "blk-1",
    entityVersion: 0,
    liveRev: 1,
    status: "streaming",
    body: "   ",
  }));
  assert.equal(received.length, 0);

  // First non-empty visible text flushes immediately at 0ms (carrying the empty shell ahead of it in FIFO order).
  buffer.push(JSON.stringify({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "blk-1",
    entityVersion: 0,
    liveRev: 2,
    status: "streaming",
    baseLiveRev: 1,
    append: "首行正文",
  }));
  assert.equal(received.length, 1);
  assert.deepEqual(received[0].map((f) => f.value.liveRev), [1, 2]);

  // Steady-state delta stays coalesced to the 100ms iOS thermal window.
  buffer.push(JSON.stringify({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "blk-1",
    entityVersion: 0,
    liveRev: 3,
    status: "streaming",
    baseLiveRev: 2,
    append: "续写",
  }));
  t.mock.timers.tick(99);
  assert.equal(received.length, 1);
  t.mock.timers.tick(1);
  assert.equal(received.length, 2);

  // Terminal persisted frame flushes at 0ms.
  buffer.push(JSON.stringify({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "blk-1",
    entityVersion: 1,
    liveRev: 0,
    status: "persisted",
    body: "首行正文续写",
  }));
  assert.equal(received.length, 3);
});

test("a visible open uses just one immediate packet, and the same block can stream again", (t) => {
  const { received, push } = packets(t);
  const base = { type: "channel_block_state", channelId: "ch", blockId: "blk", entityVersion: 1, status: "streaming" };
  push({ ...base, liveRev: 1, body: "first" });
  push({ ...base, liveRev: 2, baseLiveRev: 1, append: " next" });
  assert.equal(received.length, 1);
  push({ ...base, liveRev: 3, status: "abandoned" });
  assert.deepEqual(received[1].map(({ value }) => value.liveRev), [2, 3]);
  push({ ...base, liveRev: 4, body: "again" });
  assert.equal(received.length, 3);
});

test("Android phones batch deferred state at the same 100ms mobile window as iOS", (t) => {
  const { IOS_HUMAN_PACKET_MS, HUMAN_PACKET_MS, resolveHumanPacketMs } = require("./human-frame-packets.ts");
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  t.after(() => { if (original) Object.defineProperty(globalThis, "navigator", original); });
  const as = (userAgent) => Object.defineProperty(globalThis, "navigator", { value: { userAgent }, configurable: true });
  as("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36");
  assert.equal(resolveHumanPacketMs(), IOS_HUMAN_PACKET_MS);
  as("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36");
  assert.equal(resolveHumanPacketMs(), HUMAN_PACKET_MS, "desktop keeps its 16ms window");
});
