const assert = require("node:assert/strict");
const test = require("node:test");
const { QueryClient } = require("@tanstack/react-query");
const { installTypeScriptRequire } = require("../components/dashboard/typescript-require.cjs");

installTypeScriptRequire();

const {
  hasMissingPrivateConnectorResults,
  ownedPrivateConnectorResultIds,
  prefetchChannelPrivateConnectorResults,
  privateConnectorResultQueryKey,
  readPrivateConnectorResult,
} = require("./private-connector-result.ts");

function stubFetch(t, handler) {
  const prev = globalThis.fetch;
  const log = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    log.push({ url, method: init?.method ?? "GET", body: init?.body });
    return handler(url, init);
  };
  t.after(() => { globalThis.fetch = prev; });
  return log;
}

const appMessage = (messageId, owner, extra = {}) => ({
  messageId,
  channelId: "ch-mail",
  sequence: 1,
  sentAt: "2026-12-02T12:00:00Z",
  from: { kind: "app", identityId: "app:gmail", label: "Gmail", name: "Gmail" },
  body: "A new Gmail message is available.",
  metadata: owner ? { xmatrixPrivateConnectorResultOwner: owner } : undefined,
  ...extra,
});

test.before(() => {
  globalThis.window = { location: { origin: "http://127.0.0.1:3001" }, dispatchEvent: () => true };
});

test("ownedPrivateConnectorResultIds filters to non-recalled app messages owned by the reader", () => {
  const messages = [
    appMessage("m1", "u1"),
    appMessage("m2", "u2"),
    appMessage("m3", "u1", { recalledAt: "2026-12-02T12:01:00Z" }),
    { ...appMessage("m4", "u1"), from: { kind: "user", identityId: "user:u1", label: "U1", name: "U1" } },
    appMessage("m1", "u1"),
    appMessage("m5", "u1"),
  ];
  assert.deepEqual(ownedPrivateConnectorResultIds(messages, "u1"), ["m1", "m5"]);
  assert.deepEqual(ownedPrivateConnectorResultIds(messages, null), []);
});

test("prefetch batches 2+ owned results into one request, caches them, and deduplicates concurrent reads", async (t) => {
  const client = new QueryClient();
  t.after(() => client.clear());
  let releaseBatch;
  const batchGate = new Promise((resolve) => { releaseBatch = resolve; });
  const requests = stubFetch(t, async (url, init) => {
    if (url.endsWith("/connector-results/query")) {
      await batchGate;
      const body = JSON.parse(init.body);
      assert.deepEqual(body.messageIds, ["m1", "m2", "m3"]);
      return Response.json({ results: { m1: "Email 1", m2: "Email 2" } });
    }
    throw new Error(`Unexpected request: ${url}`);
  });

  const messages = [appMessage("m1", "u1"), appMessage("m2", "u1"), appMessage("m3", "u1"), appMessage("other", "u2")];
  assert.equal(hasMissingPrivateConnectorResults(client, "u1", "ch-mail", messages), true);

  const prefetching = prefetchChannelPrivateConnectorResults(client, {
    userId: "u1", token: "tok", channelId: "ch-mail", messages,
  });
  // A mounted card reading m1 while the batch is in flight joins the same request instead of firing a second one.
  const cardRead = readPrivateConnectorResult(client, {
    userId: "u1", token: "tok", channelId: "ch-mail", messageId: "m1",
  });
  releaseBatch();
  await prefetching;

  assert.equal(requests.length, 1);
  assert.deepEqual(await cardRead, { status: "ok", detail: "Email 1" });
  assert.deepEqual(client.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "m1")), { status: "ok", detail: "Email 1" });
  assert.deepEqual(client.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "m2")), { status: "ok", detail: "Email 2" });
  assert.deepEqual(client.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "m3")), { status: "unavailable" });
  assert.equal(hasMissingPrivateConnectorResults(client, "u1", "ch-mail", messages), false);

  // Re-opening the same channel hits memory only — zero network calls.
  await prefetchChannelPrivateConnectorResults(client, {
    userId: "u1", token: "tok", channelId: "ch-mail", messages,
  });
  assert.equal(requests.length, 1);
});

test("prefetch uses single GET for one message, falls back on 404/405 batch, and never caches transient 503", async (t) => {
  const client = new QueryClient();
  t.after(() => client.clear());
  const requests = stubFetch(t, async (url) => {
    if (url.endsWith("/messages/solo/connector-result")) return Response.json({ detail: "Solo email" });
    if (url.endsWith("/connector-results/query")) return new Response("not found", { status: 404 });
    if (url.endsWith("/messages/f1/connector-result")) return Response.json({ detail: "Fallback 1" });
    if (url.endsWith("/messages/f2/connector-result")) return new Response("gone", { status: 404 });
    if (url.endsWith("/messages/flaky/connector-result")) return new Response("down", { status: 503 });
    throw new Error(`Unexpected request: ${url}`);
  });

  await prefetchChannelPrivateConnectorResults(client, {
    userId: "u1", token: "tok", channelId: "ch-mail", messages: [appMessage("solo", "u1")],
  });
  assert.equal(requests.length, 1);
  assert.match(requests[0].url, /\/messages\/solo\/connector-result$/u);
  assert.deepEqual(client.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "solo")), { status: "ok", detail: "Solo email" });

  await prefetchChannelPrivateConnectorResults(client, {
    userId: "u1", token: "tok", channelId: "ch-mail", messages: [appMessage("f1", "u1"), appMessage("f2", "u1")],
  });
  assert.deepEqual(client.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "f1")), { status: "ok", detail: "Fallback 1" });
  assert.deepEqual(client.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "f2")), { status: "unavailable" });

  await prefetchChannelPrivateConnectorResults(client, {
    userId: "u1", token: "tok", channelId: "ch-mail", messages: [appMessage("flaky", "u1")],
  });
  assert.equal(client.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "flaky")), undefined);
});

test("bounded prefetch timeout unblocks first paint while letting the in-flight batch populate the cache", async (t) => {
  const client = new QueryClient();
  t.after(() => client.clear());
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  stubFetch(t, async () => {
    await gate;
    return Response.json({ results: { slow1: "Slow 1", slow2: "Slow 2" } });
  });

  const messages = [appMessage("slow1", "u1"), appMessage("slow2", "u1")];
  await prefetchChannelPrivateConnectorResults(client, {
    userId: "u1", token: "tok", channelId: "ch-mail", messages, timeoutMs: 25,
  });
  assert.equal(client.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "slow1")), undefined);
  release();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(client.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "slow1")), { status: "ok", detail: "Slow 1" });
  assert.deepEqual(client.getQueryData(privateConnectorResultQueryKey("u1", "ch-mail", "slow2")), { status: "ok", detail: "Slow 2" });
});
