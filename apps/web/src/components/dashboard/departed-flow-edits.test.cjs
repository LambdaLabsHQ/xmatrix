const assert = require("node:assert/strict");
const test = require("node:test");
const { QueryClient } = require("@tanstack/react-query");
require("./typescript-require.cjs").installTypeScriptRequire();
const edits = require("./page-message-edits-hold.ts");
const { createHistoryBook } = require("./channel-history-book.ts");
const { watchDepartedFlowEdits } = require("./departed-flow-edits.ts");
const { boundIdleFlowLayout } = require("../../lib/query/flow-layout-retention.ts");

function setup(t) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 10_000 });
  const client = new QueryClient();
  const unbind = boundIdleFlowLayout(client.getQueryCache());
  t.after(() => { unbind(); client.clear(); });
  const book = createHistoryBook({ maxChannels: 3, maxMessages: 50, maxAgeMs: 86_400_000 });
  const write = (revision, ids = ["a"], channelId = "c") => book.set(channelId, ids.map((messageId, i) => ({
    channelId, messageId, sequence: i + 1, sentAt: new Date(i).toISOString(), body: "reply", from: { kind: "agent" },
  })), false, Date.now(), { contentRevision: revision });
  const key = (revision, ids = ["a"]) => edits.pageEditsQueryKey("u", "c", revision, ids);
  const watch = () => watchDepartedFlowEdits(book, client, "u", "c", () => "test");
  write(1);
  const requests = [];
  let answer = 2;
  t.mock.method(edits, "readMessagePageEdits", async (channelId, ids) => {
    requests.push({ channelId, ids });
    return { edits: [], contentAuthority: { protocolVersion: 1, contentRevision: answer } };
  });
  return { client, key, requests, watch, write, answerWith: (revision) => { answer = revision; } };
}

test("a departed Flow only warms previously verified reads, coalesces pushes, and stops on navigation", async (t) => {
  const { client, key, requests, watch, write, answerWith } = setup(t);
  assert.equal(watch(), undefined);
  client.setQueryData(key(1), { contentRevision: 0, edits: [] });
  assert.equal(watch(), undefined);
  client.setQueryData(key(1), { contentRevision: 1, edits: [] });
  const stop = watch();
  write(2, ["a"], "other");
  t.mock.timers.tick(10 * 60_000);
  assert.deepEqual(requests, []);
  write(2);
  write(2, ["a", "b"]);
  t.mock.timers.tick(3_000);
  await new Promise(setImmediate);
  assert.deepEqual(requests, [{ channelId: "c", ids: ["a", "b"] }]);
  assert.deepEqual(client.getQueryData(key(2, ["a", "b"])), { contentRevision: 2, edits: [] });
  write(3);
  t.mock.timers.tick(59_999);
  assert.equal(requests.length, 1);
  answerWith(4);
  t.mock.timers.tick(1);
  await new Promise(setImmediate);
  assert.equal(requests.length, 2);
  assert.equal(client.getQueryState(key(3)), undefined, "a mismatched answer must not satisfy the visit");
  write(4);
  stop();
  t.mock.timers.tick(60_000);
  assert.equal(requests.length, 2);
});

test("after the retention period a push spends no prefetch budget", (t) => {
  const { client, key, requests, watch, write } = setup(t);
  client.setQueryData(key(1), { contentRevision: 1, edits: [] });
  const stop = watch();
  t.mock.timers.tick(60 * 60_000);
  write(2);
  t.mock.timers.tick(60_000);
  stop();
  assert.deepEqual(requests, []);
});
