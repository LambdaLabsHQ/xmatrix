import assert from "node:assert/strict";
import test from "node:test";
import {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_MSG_AWARENESS,
  CHANNEL_BLOCK_YJS_MSG_FLUSH,
  CHANNEL_BLOCK_YJS_MSG_NOTICE,
  CHANNEL_BLOCK_YJS_MSG_SYNC,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  channelBlockYjsSocketPath,
  HUB_ROUTES,
  PAGE_DOCUMENT_FRAGMENT,
  parseChannelBlockYjsFlushPayload,
  WEB_PROXY_ROUTES,
} from "../dist/index.js";

test("channel block Yjs protocol aligns with PageSession fragment and exposes Hub + Web proxy routes", () => {
  assert.equal(CHANNEL_BLOCK_YJS_FRAGMENT, PAGE_DOCUMENT_FRAGMENT);
  assert.equal(CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX, "xmatrix-channel-block-yjs-v1.");
  assert.equal(CHANNEL_BLOCK_YJS_HEARTBEAT_PING, "ping");
  assert.deepEqual(
    [
      CHANNEL_BLOCK_YJS_MSG_SYNC,
      CHANNEL_BLOCK_YJS_MSG_AWARENESS,
      CHANNEL_BLOCK_YJS_MSG_NOTICE,
      CHANNEL_BLOCK_YJS_MSG_FLUSH,
    ],
    [0, 1, 2, 3],
  );
  assert.equal(
    HUB_ROUTES.channel_block_yjs("chan-1", "block/2"),
    "/api/channels/chan-1/blocks/block%2F2/yjs",
  );
  assert.equal(
    WEB_PROXY_ROUTES.channel_block_yjs("chan-1", "block/2"),
    "/api/xmatrix/channels/chan-1/blocks/block%2F2/yjs",
  );
  assert.equal(
    channelBlockYjsSocketPath("chan-1", "block/2"),
    "/ws/channels/chan-1/blocks/block%2F2/yjs",
  );
});

test("parseChannelBlockYjsFlushPayload validates notifyAgents and bounded reasons", () => {
  assert.deepEqual(parseChannelBlockYjsFlushPayload({}), { notifyAgents: false });
  assert.deepEqual(
    parseChannelBlockYjsFlushPayload({ notifyAgents: true, reason: "pause" }),
    { notifyAgents: true, reason: "pause" },
  );
  assert.deepEqual(
    parseChannelBlockYjsFlushPayload({ notifyAgents: false, reason: "blur" }),
    { notifyAgents: false, reason: "blur" },
  );
  const selections = { version: 1, spaceId: "sp-1", selections: [] };
  assert.deepEqual(
    parseChannelBlockYjsFlushPayload({ notifyAgents: true, reason: "blur", invocationSelections: selections }),
    { notifyAgents: true, reason: "blur", invocationSelections: selections },
  );
  assert.equal(parseChannelBlockYjsFlushPayload({ invocationSelections: null }), undefined);
  assert.equal(parseChannelBlockYjsFlushPayload({ invocationSelections: [] }), undefined);
  assert.equal(parseChannelBlockYjsFlushPayload({ invocationSelections: "bad" }), undefined);
  assert.equal(parseChannelBlockYjsFlushPayload(null), undefined);
  assert.equal(parseChannelBlockYjsFlushPayload([]), undefined);
  assert.equal(parseChannelBlockYjsFlushPayload({ notifyAgents: "yes" }), undefined);
  assert.equal(parseChannelBlockYjsFlushPayload({ reason: "arbitrary" }), undefined);
});
