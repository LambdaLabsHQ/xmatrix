const assert = require("node:assert/strict");
const test = require("node:test");
const { createChannelReferenceResolver } = require("./channel-reference-resolver.ts");

function flushMicrotasks() {
  return new Promise((resolve) => setImmediate(resolve));
}

test("batches multiple uncached channel ids in one tick and settles them once", async () => {
  const calls = [];
  let settledCount = 0;
  let releaseBatch;
  const resolver = createChannelReferenceResolver({
    resolveBatch: (spaceId, channelIds) => {
      calls.push({ spaceId, channelIds });
      return new Promise((resolve) => { releaseBatch = resolve; });
    },
    onSettled: () => { settledCount += 1; },
  });

  assert.equal(resolver.stateOf("space-1", "ch-a"), "resolving");
  resolver.request("space-1", "ch-a");
  resolver.request("space-1", "ch-b");
  resolver.request("space-1", "ch-a"); // duplicate in queue

  await flushMicrotasks();
  assert.deepEqual(calls, [{ spaceId: "space-1", channelIds: ["ch-a", "ch-b"] }]);
  assert.equal(resolver.stateOf("space-1", "ch-a"), "resolving");
  assert.equal(settledCount, 0);

  // Requesting again while in-flight is a no-op.
  resolver.request("space-1", "ch-a");
  await flushMicrotasks();
  assert.equal(calls.length, 1);

  releaseBatch();
  await flushMicrotasks();
  assert.equal(settledCount, 1);
  assert.equal(resolver.stateOf("space-1", "ch-a"), "unavailable");
  assert.equal(resolver.stateOf("space-1", "ch-b"), "unavailable");

  // Once settled, inaccessible channels are never re-requested.
  resolver.request("space-1", "ch-a");
  resolver.request("space-1", "ch-b");
  await flushMicrotasks();
  assert.equal(calls.length, 1);
});

test("scopes resolution state per space and chunks requests at batchLimit", async () => {
  const calls = [];
  const resolver = createChannelReferenceResolver({
    batchLimit: 2,
    resolveBatch: async (spaceId, channelIds) => { calls.push({ spaceId, channelIds }); },
    onSettled: () => {},
  });

  resolver.request("space-1", "ch-1");
  resolver.request("space-1", "ch-2");
  resolver.request("space-1", "ch-3");
  resolver.request("space-2", "ch-1");
  await flushMicrotasks();

  assert.deepEqual(calls, [
    { spaceId: "space-1", channelIds: ["ch-1", "ch-2"] },
    { spaceId: "space-1", channelIds: ["ch-3"] },
    { spaceId: "space-2", channelIds: ["ch-1"] },
  ]);
  assert.equal(resolver.stateOf("space-1", "ch-1"), "unavailable");
  assert.equal(resolver.stateOf("space-2", "ch-1"), "unavailable");
  assert.equal(resolver.stateOf("space-3", "ch-1"), "resolving");
});

test("transient network failures settle without spinning and retry after resetFailed()", async () => {
  let attempt = 0;
  let settledCount = 0;
  const resolver = createChannelReferenceResolver({
    resolveBatch: async () => {
      attempt += 1;
      if (attempt === 1) throw new Error("network down");
    },
    onSettled: () => { settledCount += 1; },
  });

  resolver.request("space-1", "ch-old");
  await flushMicrotasks();
  assert.equal(attempt, 1);
  assert.equal(settledCount, 1);
  assert.equal(resolver.stateOf("space-1", "ch-old"), "unavailable");

  // No retry loop until resetFailed().
  resolver.request("space-1", "ch-old");
  await flushMicrotasks();
  assert.equal(attempt, 1);

  resolver.resetFailed();
  assert.equal(settledCount, 2);
  assert.equal(resolver.stateOf("space-1", "ch-old"), "resolving");

  resolver.request("space-1", "ch-old");
  await flushMicrotasks();
  assert.equal(attempt, 2);
  assert.equal(resolver.stateOf("space-1", "ch-old"), "unavailable");
});

test("dispose cancels queued flushes and ignores empty inputs", async () => {
  const calls = [];
  let settledCount = 0;
  const resolver = createChannelReferenceResolver({
    resolveBatch: async (spaceId, channelIds) => { calls.push({ spaceId, channelIds }); },
    onSettled: () => { settledCount += 1; },
  });

  assert.equal(resolver.stateOf(null, "ch-1"), "unavailable");
  assert.equal(resolver.stateOf("space-1", ""), "unavailable");
  resolver.request(null, "ch-1");
  resolver.request("space-1", "ch-1");
  resolver.dispose();
  await flushMicrotasks();
  assert.equal(calls.length, 0);
  assert.equal(settledCount, 0);
});

test("inert catalog returning false does not settle ids and allows resolution once catalog is ready", async () => {
  let ready = false;
  const calls = [];
  let settledCount = 0;
  const resolver = createChannelReferenceResolver({
    resolveBatch: async (spaceId, channelIds) => {
      calls.push({ spaceId, channelIds, ready });
      return ready;
    },
    onSettled: () => { settledCount += 1; },
  });

  // Cold boot before the Space catalog is active.
  resolver.request("space-1", "ch-old");
  await flushMicrotasks();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].ready, false);
  assert.equal(settledCount, 0);
  assert.equal(resolver.stateOf("space-1", "ch-old"), "resolving");

  // Once the Space catalog activates, requesting again performs the real Hub lookup and settles.
  ready = true;
  resolver.request("space-1", "ch-old");
  await flushMicrotasks();
  assert.equal(calls.length, 2);
  assert.equal(calls[1].ready, true);
  assert.equal(settledCount, 1);
  assert.equal(resolver.stateOf("space-1", "ch-old"), "unavailable");
});
