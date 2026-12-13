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

test("an isolated push reads at once and leaves no window behind", () => {
  const timers = manualTimers();
  const reads = [];
  const refresh = createChannelSidecarRefresh((kind, channelId) => reads.push(`${kind}:${channelId}`), 1000, timers);
  refresh.request("page-message-edits", "ch-1");
  assert.deepEqual(reads, ["page-message-edits:ch-1"]);
  timers.elapse();
  assert.deepEqual(reads, ["page-message-edits:ch-1"]);
  assert.equal(timers.open, 0);
  refresh.request("page-message-edits", "ch-1");
  assert.deepEqual(reads, ["page-message-edits:ch-1", "page-message-edits:ch-1"], "a quiet Flow reads at once again");
});

test("a burst reads once at its start and once after its last push", () => {
  const timers = manualTimers();
  const reads = [];
  const refresh = createChannelSidecarRefresh((kind, channelId) => reads.push(`${kind}:${channelId}`), 1000, timers);
  for (let push = 0; push < 50; push += 1) refresh.request("conversation-memory-cursor-trail", "ch-1");
  assert.equal(reads.length, 1);
  timers.elapse();
  assert.equal(reads.length, 2, "the last update of the burst is read");
  timers.elapse();
  assert.equal(reads.length, 2);
  assert.equal(timers.open, 0);
});

test("a steady stream reads once per window, never more", () => {
  const timers = manualTimers();
  let reads = 0;
  const refresh = createChannelSidecarRefresh(() => { reads += 1; }, 1000, timers);
  for (let window = 0; window < 10; window += 1) {
    for (let push = 0; push < 20; push += 1) refresh.request("page-message-edits", "ch-1");
    timers.elapse();
  }
  assert.equal(reads, 11);
});

test("reads and Flows keep separate windows", () => {
  const timers = manualTimers();
  const reads = [];
  const refresh = createChannelSidecarRefresh((kind, channelId) => reads.push(`${kind}:${channelId}`), 1000, timers);
  refresh.request("page-message-edits", "ch-1");
  refresh.request("conversation-memory-cursor-trail", "ch-1");
  refresh.request("page-message-edits", "ch-2");
  assert.deepEqual(reads, ["page-message-edits:ch-1", "conversation-memory-cursor-trail:ch-1", "page-message-edits:ch-2"]);
});

test("dispose cancels pending trailing reads", () => {
  const timers = manualTimers();
  let reads = 0;
  const refresh = createChannelSidecarRefresh(() => { reads += 1; }, 1000, timers);
  refresh.request("page-message-edits", "ch-1");
  refresh.request("page-message-edits", "ch-1");
  refresh.dispose();
  assert.equal(timers.open, 0);
  timers.elapse();
  assert.equal(reads, 1);
});
