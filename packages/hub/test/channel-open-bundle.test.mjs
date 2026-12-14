import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";

import { extractBundleWindowTargets } from "../src/channel-open-bundle.ts";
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

test("extractBundleWindowTargets skips pure connector invocations from agent page-edit and launch queries", () => {
  const targets = extractBundleWindowTargets(
    [
      {
        messageId: "msg-call-1",
        from: { kind: "agent", identityId: "agent:a1", label: "antigravity" },
        body: "@cloudflare:query_database:acct/db SELECT 1",
      },
      {
        messageId: "msg-prose-1",
        from: { kind: "agent", identityId: "agent:a1", label: "antigravity" },
        body: "See page:11111111-1111-1111-1111-111111111111 and page:22222222-2222-2222-2222-222222222222#sec",
      },
      {
        messageId: "msg-private-1",
        from: { kind: "app", identityId: "app:cloudflare", label: "Cloudflare" },
        body: "masked",
        metadata: { xmatrixPrivateConnectorResultOwner: "u1" },
      },
    ],
    "u1",
  );
  assert.deepEqual(targets.launchSourceMessageIds, ["msg-prose-1", "msg-private-1"]);
  assert.deepEqual(targets.agentMessageIds, ["msg-prose-1"]);
  assert.deepEqual(targets.ownedPrivateResultMessageIds, ["msg-private-1"]);
  assert.deepEqual(targets.inlineEmbedPageIds, ["22222222-2222-2222-2222-222222222222"]);
  assert.deepEqual(targets.inlineChipOnlyPageIds, ["11111111-1111-1111-1111-111111111111"]);
});

test("extractBundleWindowTargets prioritizes newest tail messages and inline Memory refs when window exceeds caps", () => {
  const messages = [];
  for (let i = 0; i < 120; i += 1) {
    const suffix = String(i).padStart(12, "0");
    messages.push({
      messageId: `msg-agent-${i}`,
      from: { kind: "agent", identityId: "agent:a1", label: "assistant" },
      body: `Update page:11111111-1111-1111-1111-${suffix}#sec and page:22222222-2222-2222-2222-${suffix}`,
    });
  }
  for (let i = 0; i < 110; i += 1) {
    messages.push({
      messageId: `msg-priv-${i}`,
      from: { kind: "app", identityId: "app:cloud", label: "Cloud" },
      body: "masked",
      metadata: { xmatrixPrivateConnectorResultOwner: "u1" },
    });
  }

  const targets = extractBundleWindowTargets(messages, "u1");
  assert.equal(targets.agentMessageIds.length, 100);
  assert.equal(targets.agentMessageIds[0], "msg-agent-20");
  assert.equal(targets.agentMessageIds.at(-1), "msg-agent-119");

  assert.equal(targets.ownedPrivateResultMessageIds.length, 100);
  assert.equal(targets.ownedPrivateResultMessageIds[0], "msg-priv-10");
  assert.equal(targets.ownedPrivateResultMessageIds.at(-1), "msg-priv-109");

  assert.equal(targets.launchSourceMessageIds.length, 100);
  assert.equal(targets.launchSourceMessageIds[0], "msg-priv-10");
  assert.equal(targets.launchSourceMessageIds.at(-1), "msg-priv-109");

  // Newest tail inline Memory targets must come first so document/summary caps keep Frame-0 refs.
  assert.equal(targets.inlineEmbedPageIds[0], "11111111-1111-1111-1111-000000000119");
  assert.equal(targets.inlineChipOnlyPageIds[0], "22222222-2222-2222-2222-000000000119");
});
