import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";

import { registerDirectReadCors } from "../src/direct-read-cors.ts";
import { committedChannelWithLiveHumanPresence } from "../src/channel-response-human-presence.ts";
import { PostgresHumanPort } from "../src/runtime-transport/postgres-human-port.ts";

function makeFocusHarness({ openBundleAtomicTimeoutMs, readOpenBundle }) {
  const extraFrames = [];
  const sampleMessage = {
    channelId: "ch-1",
    messageId: "msg-1",
    body: "Hello",
    sentAt: "2026-12-07T00:00:00.000Z",
    from: { kind: "user", identityId: "user:u1", userId: "u1", label: "Ada" },
  };
  const port = new PostgresHumanPort({
    authenticate: async () => { throw new Error("unused"); },
    ...(openBundleAtomicTimeoutMs !== undefined ? { openBundleAtomicTimeoutMs } : {}),
    readHistory: async () => ({
      channelId: "ch-1",
      messages: [sampleMessage],
      hasMore: false,
      historyHeadSequence: 1,
      contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    }),
    readOpenBundle,
  });
  const focus = (requestId) => port.focusChannel(
    { user: { id: "u1", email: "ada@example.com", name: "Ada" }, connectedAt: "", lastSeenAt: "", focusedChannelId: null },
    { type: "user_focus_channel", requestId, channelId: "ch-1", historyLimit: 10, order: "position", includeOpenBundle: true },
    (frame) => extraFrames.push(frame),
  );
  return { focus, extraFrames };
}

test("PostgresHumanPort.focusChannel embeds openBundle atomically in channel_history when ready within budget", async () => {
  let seenHistoryMessages;
  const { focus, extraFrames } = makeFocusHarness({
    readOpenBundle: async ({ historyPromise }) => {
      seenHistoryMessages = await historyPromise;
      return {
        channelId: "ch-1",
        spaceId: "sp-1",
        evaluationTraces: [],
        pendingCrossSpaceReads: [],
        connectorActionRequests: [],
      };
    },
  });

  const historyFrame = await focus("req-1");

  assert.equal(historyFrame.type, "channel_history");
  assert.equal(historyFrame.channelId, "ch-1");
  assert.equal(seenHistoryMessages.length, 1);
  assert.equal(historyFrame.openBundle?.spaceId, "sp-1");
  assert.equal(extraFrames.length, 0);
});

test("PostgresHumanPort.focusChannel degrades gracefully to streaming channel_open_bundle when bundle exceeds atomic timeout", async () => {
  let resolveBundle;
  const bundlePromise = new Promise((resolve) => { resolveBundle = resolve; });
  const { focus, extraFrames } = makeFocusHarness({
    openBundleAtomicTimeoutMs: 15,
    readOpenBundle: async ({ historyPromise }) => {
      await historyPromise;
      return bundlePromise;
    },
  });

  const historyFrame = await focus("req-slow");

  assert.equal(historyFrame.type, "channel_history");
  assert.equal(historyFrame.openBundle, undefined);
  assert.equal(extraFrames.length, 0);

  resolveBundle({
    channelId: "ch-1",
    spaceId: "sp-1",
    evaluationTraces: [],
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(extraFrames.length, 1);
  assert.equal(extraFrames[0].type, "channel_open_bundle");
  assert.equal(extraFrames[0].requestId, "req-slow");
});

test("PostgresHumanPort.focusChannel fails closed and emits no channel_open_bundle when readHistory rejects", async () => {
  const extraFrames = [];
  let bundleSawNull = false;
  const port = new PostgresHumanPort({
    authenticate: async () => { throw new Error("unused"); },
    readHistory: async () => { throw new Error("Channel not found"); },
    readOpenBundle: async ({ historyPromise }) => {
      const msgs = await historyPromise;
      bundleSawNull = msgs === null;
      return msgs === null ? null : { channelId: "ch-denied", spaceId: "sp-1" };
    },
  });

  await assert.rejects(() => port.focusChannel(
    { user: { id: "u1", email: "ada@example.com", name: "Ada" }, connectedAt: "", lastSeenAt: "", focusedChannelId: null },
    { type: "user_focus_channel", requestId: "req-2", channelId: "ch-denied", historyLimit: 10, includeOpenBundle: true },
    (frame) => extraFrames.push(frame),
  ), /Channel not found/);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(bundleSawNull, true);
  assert.equal(extraFrames.length, 0);
});

test("PostgresHumanPort.focusChannel enables fold-aware position expansion and accepts up to 100 fold-expanded rows", async () => {
  const seenReads = [];
  const expandedMessages = Array.from({ length: 65 }, (_, idx) => ({
    channelId: "ch-health",
    messageId: `msg-${idx + 1}`,
    body: idx < 10 ? `Summary ${idx + 1}` : "@cloudflare:query_database:123 SELECT 1",
    sentAt: "2026-12-14T14:00:00.000Z",
    from: { kind: "agent", identityId: "agent:antigravity", instanceId: "ins-8", label: "antigravity" },
  }));
  const port = new PostgresHumanPort({
    authenticate: async () => { throw new Error("unused"); },
    readHistory: async (read) => {
      seenReads.push(read);
      return {
        channelId: "ch-health",
        messages: expandedMessages,
        hasMore: true,
        historyHeadSequence: 343,
        contentAuthority: { protocolVersion: 1, contentRevision: 9 },
      };
    },
  });

  const frame = await port.focusChannel(
    { user: { id: "u1", email: "ada@example.com", name: "Ada" }, connectedAt: "", lastSeenAt: "", focusedChannelId: null },
    { type: "user_focus_channel", requestId: "req-fold", channelId: "ch-health", historyLimit: 10, order: "position" },
  );

  assert.equal(seenReads.length, 1);
  assert.equal(seenReads[0].limit, 10);
  assert.equal(seenReads[0].order, "position");
  assert.equal(seenReads[0].expandFoldedTo, 100);
  assert.equal(frame.type, "channel_history");
  assert.equal(frame.messages.length, 65);
  assert.equal(frame.hasMore, true);
});

test("committedChannelWithLiveHumanPresence skips redundant getChannel re-read when there are no live human sessions", async () => {
  let getChannelCalls = 0;
  const committed = { id: "ch-new", spaceId: "sp-1", name: "New", mode: "open", version: 1 };
  const result = await committedChannelWithLiveHumanPresence({
    env: {},
    channelId: "ch-new",
    principal: { kind: "user", id: "u1" },
    committed,
    sessions: Promise.resolve([]),
    boundary: {
      getRelayRuntime: () => { throw new Error("unused"); },
      getChannel: async () => { getChannelCalls += 1; return { channel: committed }; },
    },
  });
  assert.equal(result, committed);
  assert.equal(getChannelCalls, 0);
});

test("registerDirectReadCors answers 204 preflights for static /api/channels/open and previously missing channel/page routes", async () => {
  const app = new Hono();
  registerDirectReadCors(app);
  app.post("/api/relay-v2/message-attachments/product-media", () => new Response("ok", {
    headers: { "x-xmatrix-attachment-size": "2" },
  }));
  const env = { APP_URL: "https://xmatrix.sh" };
  const cases = [
    ["POST", "/api/channels/open"],
    ["POST", "/api/channels/tails"],
    ["POST", "/api/channels"],
    ["POST", "/api/channels/ch-1/messages"],
    ["POST", "/api/channels/ch-1/read"],
    ["GET", "/api/channels/ch-1/evaluation-traces"],
    ["GET", "/api/channels/ch-1/messages/msg-1/revisions"],
    ["GET", "/api/spaces/sp-1/app-connections"],
    ["GET", "/api/spaces/sp-1/norn-requests/ref-1"],
    ["GET", "/api/spaces/sp-1/norn-programs/prog-1"],
    ["GET", "/api/spaces/sp-1/pages/page-1/comments"],
    ["GET", "/api/spaces/sp-1/pages/page-1/programs"],
    ["POST", "/api/relay-v2/message-attachments/product-media"],
    ["POST", "/api/relay-v2/message-attachments/product-media/stream-ticket"],
    ["GET", "/api/relay-v2/message-attachments/product-media/stream"],
    ["HEAD", "/api/relay-v2/message-attachments/product-media/stream"],
  ];
  for (const [method, path] of cases) {
    const response = await app.fetch(
      new Request(`https://xmatrix-hub.xmatrix.sh${path}`, {
        method: "OPTIONS",
        headers: {
          origin: "https://xmatrix.sh",
          "access-control-request-method": method,
        },
      }),
      env,
    );
    assert.equal(response.status, 204, `${method} ${path} must return 204 CORS preflight`);
    assert.equal(response.headers.get("access-control-allow-origin"), "https://xmatrix.sh");
    assert.match(response.headers.get("access-control-allow-headers") ?? "", /\brange\b/u);
  }
  const direct = await app.fetch(
    new Request("https://xmatrix-hub.xmatrix.sh/api/relay-v2/message-attachments/product-media", {
      method: "POST",
      headers: { origin: "https://xmatrix.sh" },
    }),
    env,
  );
  assert.match(direct.headers.get("access-control-expose-headers") ?? "", /x-xmatrix-attachment-size/u);
  assert.match(direct.headers.get("access-control-expose-headers") ?? "", /content-range/u);
});
