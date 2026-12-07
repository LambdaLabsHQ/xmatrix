import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AGENT_HUB_CAPABILITY_BLOCK_STREAM_V1,
  BLOCK_STREAM_DELTA_MAX_CHARS,
  HUMAN_CLIENT_BLOCK_STREAM_V1,
  parseAgentBlockStreamAbort,
  parseAgentBlockStreamClose,
  parseAgentBlockStreamDelta,
  parseAgentBlockStreamOpen,
  parseHumanChannelBlockStateMessage,
} from "../dist/index.js";

test("block_stream_v1 capability constants match across Agent and Human handshakes", () => {
  assert.equal(AGENT_HUB_CAPABILITY_BLOCK_STREAM_V1, "block_stream_v1");
  assert.equal(HUMAN_CLIENT_BLOCK_STREAM_V1, "block_stream_v1");
});

test("parseHumanChannelBlockStateMessage validates full, delta, and abandoned frames strictly", () => {
  const full = parseHumanChannelBlockStateMessage({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "blk-1",
    entityVersion: 0,
    liveRev: 1,
    status: "streaming",
    body: "Hello",
    placement: { underMessageId: "parent-1" },
    since: 1700000000000,
    from: { kind: "agent", identityId: "ag-1", label: "antigravity" },
  });
  assert.ok(full);
  assert.equal(full.entityVersion, 0);
  assert.equal(full.liveRev, 1);
  assert.equal(full.body, "Hello");
  assert.deepEqual(full.placement, { underMessageId: "parent-1" });

  const delta = parseHumanChannelBlockStateMessage({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "blk-1",
    entityVersion: 2,
    liveRev: 3,
    status: "streaming",
    baseLiveRev: 2,
    append: " world",
  });
  assert.ok(delta);
  assert.equal(delta.baseLiveRev, 2);
  assert.equal(delta.append, " world");

  const abandoned = parseHumanChannelBlockStateMessage({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "blk-1",
    entityVersion: 0,
    liveRev: 4,
    status: "abandoned",
  });
  assert.ok(abandoned);
  assert.equal(abandoned.status, "abandoned");

  // Rejects delta without baseLiveRev, conflicting placement, negative versions, oversized delta
  assert.equal(
    parseHumanChannelBlockStateMessage({
      type: "channel_block_state",
      channelId: "ch-1",
      blockId: "blk-1",
      entityVersion: 0,
      liveRev: 2,
      status: "streaming",
      append: "missing base",
    }),
    undefined,
  );
  assert.equal(
    parseHumanChannelBlockStateMessage({
      type: "channel_block_state",
      channelId: "ch-1",
      blockId: "blk-1",
      entityVersion: 0,
      liveRev: 1,
      status: "streaming",
      body: "conflict",
      placement: { afterMessageId: "a", underMessageId: "b" },
    }),
    undefined,
  );
  assert.equal(
    parseHumanChannelBlockStateMessage({
      type: "channel_block_state",
      channelId: "ch-1",
      blockId: "blk-1",
      entityVersion: -1,
      liveRev: 1,
      status: "streaming",
      body: "bad",
    }),
    undefined,
  );
});

test("parseAgentBlockStream* validates open, delta, close, and abort envelopes", () => {
  const open = parseAgentBlockStreamOpen({
    type: "block_stream_open",
    requestId: "req-1",
    channelId: "ch-1",
    blockId: "blk-1",
    mode: "create",
    placement: { afterMessageId: "m-1" },
    initialText: "Start",
  });
  assert.ok(open);
  assert.equal(open.mode, "create");
  assert.equal(open.initialText, "Start");

  const delta = parseAgentBlockStreamDelta({
    type: "block_stream_delta",
    channelId: "ch-1",
    blockId: "blk-1",
    seq: 1,
    append: " more",
  });
  assert.ok(delta);
  assert.equal(delta.seq, 1);

  assert.equal(
    parseAgentBlockStreamDelta({
      type: "block_stream_delta",
      channelId: "ch-1",
      blockId: "blk-1",
      seq: 0,
      append: "invalid seq",
    }),
    undefined,
  );
  assert.equal(
    parseAgentBlockStreamDelta({
      type: "block_stream_delta",
      channelId: "ch-1",
      blockId: "blk-1",
      seq: 1,
      append: "x".repeat(BLOCK_STREAM_DELTA_MAX_CHARS + 1),
    }),
    undefined,
  );

  const close = parseAgentBlockStreamClose({
    type: "block_stream_close",
    requestId: "req-2",
    channelId: "ch-1",
    blockId: "blk-1",
    finalBody: "Start more",
    notifyAgents: true,
    launch: false,
  });
  assert.ok(close);
  assert.equal(close.requestId, "req-2");
  assert.equal(close.notifyAgents, true);

  const abort = parseAgentBlockStreamAbort({
    type: "block_stream_abort",
    channelId: "ch-1",
    blockId: "blk-1",
    reason: "steer_interrupted",
  });
  assert.ok(abort);
  assert.equal(abort.reason, "steer_interrupted");
});
