const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { createChannelSidecarRefresh } = require("./channel-sidecar-refresh.ts");

function manualTimers() {
  const due = new Map();
  let next = 0;
  return {
    setTimeout: (run) => { next += 1; due.set(next, run); return next; },
    clearTimeout: (handle) => { due.delete(handle); },
    /** Ends every window open now; windows they reopen wait for the next call. */
    elapse() {
      const runs = [...due.values()];
      due.clear();
      for (const run of runs) run();
    },
    get open() { return due.size; },
  };
}

function createHarness(isWarming = () => false) {
  const timers = manualTimers();
  const reads = [];
  const refresh = createChannelSidecarRefresh((kind, channelId) => reads.push(`${kind}:${channelId}`), isWarming, 1000, timers);
  return { timers, reads, refresh };
}

test("an isolated push reads at once and leaves no window behind", () => {
  const { timers, reads, refresh } = createHarness();
  refresh.request("page-message-edits", "ch-1");
  assert.deepEqual(reads, ["page-message-edits:ch-1"]);
  timers.elapse();
  assert.deepEqual(reads, ["page-message-edits:ch-1"]);
  assert.equal(timers.open, 0);
  refresh.request("page-message-edits", "ch-1");
  assert.deepEqual(reads, ["page-message-edits:ch-1", "page-message-edits:ch-1"], "a quiet Flow reads at once again");
});

test("a burst reads once at its start and once after its last push", () => {
  const { timers, reads, refresh } = createHarness();
  for (let push = 0; push < 50; push += 1) refresh.request("conversation-memory-cursor-trail", "ch-1");
  assert.equal(reads.length, 1);
  timers.elapse();
  assert.equal(reads.length, 2, "the last update of the burst is read");
  timers.elapse();
  assert.equal(reads.length, 2);
  assert.equal(timers.open, 0);
});

test("a steady stream reads once per window, never more", () => {
  const { timers, reads, refresh } = createHarness();
  for (let window = 0; window < 10; window += 1) {
    for (let push = 0; push < 20; push += 1) refresh.request("page-message-edits", "ch-1");
    timers.elapse();
  }
  assert.equal(reads.length, 11);
});

test("reads and Flows keep separate windows", () => {
  const { reads, refresh } = createHarness();
  refresh.request("page-message-edits", "ch-1");
  refresh.request("conversation-memory-cursor-trail", "ch-1");
  refresh.request("page-message-edits", "ch-2");
  assert.deepEqual(reads, ["page-message-edits:ch-1", "conversation-memory-cursor-trail:ch-1", "page-message-edits:ch-2"]);
});

test("dispose cancels pending trailing reads", () => {
  const { timers, reads, refresh } = createHarness();
  refresh.request("page-message-edits", "ch-1");
  refresh.request("page-message-edits", "ch-1");
  refresh.dispose();
  assert.equal(timers.open, 0);
  timers.elapse();
  assert.equal(reads.length, 1);
});

test("leaving a Flow and receiving a new push cancels its pending foreground invalidation", () => {
  let selected = "ch-1";
  const { timers, reads, refresh } = createHarness((id) => id !== selected);
  const push = () => refresh.request("conversation-memory-cursor-trail", "ch-1");
  push();
  push();
  assert.equal(reads.length, 1);
  selected = "ch-2";
  push();
  push();
  assert.equal(reads.length, 3, "the inactive cache is stale immediately");
  assert.equal(timers.open, 0);
  selected = "ch-1";
  timers.elapse();
  assert.equal(reads.length, 3, "no old timer invalidates newly verified data on return");
});
