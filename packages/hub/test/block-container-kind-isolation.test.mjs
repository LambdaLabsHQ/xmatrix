import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { committedLiveRouting, publishChannelLiveDelivery } from "../src/channel-messages.ts";
import {
  agentChannelMessageDeliveryIntent,
  channelMessageDeliveryIntent,
  shouldResolveDefaultWorkTarget,
} from "../src/runtime-transport/channel-message-frame.ts";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import { AttachedSocket } from "./support/runtime-transport.mjs";

const hubSrcDir = fileURLToPath(new URL("../src/", import.meta.url));

function listTsFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...listTsFiles(full));
    } else if (entry.endsWith(".ts")) {
      files.push(full);
    }
  }
  return files.sort();
}

const stripComments = (text) =>
  text.replace(/\/\*[\s\S]*?\*\//gu, "").replace(/\/\/[^\n]*/gu, "");

test("every direct data.messages query in packages/hub/src explicitly filters container_kind", () => {
  const files = listTsFiles(hubSrcDir);
  const directReaders = [];
  const missingContainerKind = [];
  for (const full of files) {
    const code = stripComments(readFileSync(full, "utf8"));
    if (!/\bdata\.messages\b/u.test(code)) continue;
    const rel = path.relative(hubSrcDir, full);
    directReaders.push(rel);
    if (!/\bcontainer_kind\b/u.test(code)) {
      missingContainerKind.push(rel);
    }
  }
  assert.ok(directReaders.length > 0, "expected audited direct data.messages readers in packages/hub/src");
  assert.deepEqual(
    missingContainerKind,
    [],
    "every direct data.messages query in Hub must filter container_kind = 'channel' before Phase 3 writes page blocks",
  );
});

test("Hub live delivery, work-target selection, and delivery intent isolate container_kind='page' blocks", async () => {
  // 1. Default work target resolution refuses non-channel container kinds.
  assert.equal(
    shouldResolveDefaultWorkTarget({
      body: "Hello team",
      messageId: "blk-page-1",
      messageKind: "xmatrix.message.text",
      senderKind: "user",
      containerKind: "page",
    }),
    false,
  );

  // 2. Live/catch-up delivery intent treats page blocks strictly as non-work context.
  const pageBlockMessage = {
    messageId: "blk-page-1",
    channelId: "page-123",
    containerKind: "page",
    sequence: 1,
    body: "@all @claude:1 please run",
    from: { kind: "user", id: "u-1", label: "Ada" },
    sentAt: "2026-12-02T10:00:00.000Z",
  };
  assert.equal(channelMessageDeliveryIntent(pageBlockMessage), "context");
  assert.equal(
    agentChannelMessageDeliveryIntent(pageBlockMessage, {
      agentName: "claude",
      instanceId: "inst-1",
      channelInstanceId: "1",
    }),
    "context",
  );

  // 3. committedLiveRouting & publishChannelLiveDelivery are strict no-ops for page blocks.
  assert.equal(committedLiveRouting({ containerKind: "page" }), undefined);
  let scheduled = 0;
  await publishChannelLiveDelivery(
    {},
    () => {
      scheduled += 1;
    },
    "page-123",
    { messageId: "blk-page-1", containerKind: "page", body: "Page paragraph" },
  );
  assert.equal(scheduled, 0);
});

test("Human working_presence and live watch reject page ids that are not authorized Channels", async () => {
  const checkedPresenceChannels = [];
  const checkedWatchChannels = [];
  const at = new Date().toISOString();
  const ws = new AttachedSocket({
    version: 1,
    domain: "human",
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    session: {
      user: { id: "u-1", email: "ada@example.test", name: "Ada" },
      connectedAt: at,
      lastSeenAt: at,
      focusedChannelId: null,
      deviceClient: "web",
      clientVersion: "4.16.1",
      clientProtocolVersion: 2,
      instanceLive: true,
      workingPresence: true,
    },
  });
  const transport = new HumanRuntimeTransport(
    {
      async authenticate() {
        throw new Error("unexpected authenticate");
      },
      async focusChannel() {
        return undefined;
      },
      async disconnected() {},
    },
    {
      onChannelLiveWatch: async ({ channelId }) => {
        checkedWatchChannels.push(channelId);
        // A page id is not present in data.channels, so Channel authorization returns false.
        return false;
      },
      onHumanWorkingPresence: async ({ channelId }) => {
        checkedPresenceChannels.push(channelId);
        // A page id is not present in data.channels, so Channel authorization returns false.
        return false;
      },
    },
  );
  transport.accept(ws);
  assert.equal(transport.rehydrate(ws, ws.deserializeAttachment()), true);

  await transport.handleFrame(
    ws,
    JSON.stringify({
      type: "user_working_presence",
      requestId: "req-wp",
      channelId: "page-not-a-channel",
      presence: { verb: "editing", blockId: "blk-page-1" },
    }),
  );
  await transport.handleFrame(
    ws,
    JSON.stringify({
      type: "user_watch_channel_live",
      requestId: "req-watch",
      channelId: "page-not-a-channel",
    }),
  );
  const sent = ws.sent;
  assert.deepEqual(checkedPresenceChannels, ["page-not-a-channel"]);
  assert.deepEqual(checkedWatchChannels, ["page-not-a-channel"]);
  assert.equal(
    sent.some((frame) => frame.type === "working_presence"),
    false,
    "page id must never broadcast a Channel working_presence frame",
  );
  assert.equal(
    sent.some((frame) => frame.type === "error" && frame.requestId === "req-wp" && frame.message === "Channel not found"),
    true,
  );
  assert.equal(
    sent.some((frame) => frame.type === "error" && frame.requestId === "req-watch" && frame.message === "Channel not found"),
    true,
  );
});
