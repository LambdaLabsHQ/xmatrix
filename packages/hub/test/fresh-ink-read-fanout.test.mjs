import assert from "node:assert/strict";
import test from "node:test";
import {
  channelAttentionUpdatedEvent,
  channelMemberReadEvent,
} from "../src/product-channel-read-fanout.ts";

test("channelAttentionUpdatedEvent carries freshInkReadState to viewer devices while channelMemberReadEvent omits it", () => {
  const freshInkReadState = {
    seenAt: "2026-12-10T18:10:00.000Z",
    readAt: "2026-12-10T18:11:00.000Z",
    seenBlocks: { "m-4": "2026-12-10T18:12:00.000Z" },
  };
  const viewerEvent = channelAttentionUpdatedEvent({
    actorUserId: "user-1",
    channelId: "ch-1",
    readSequence: 12,
    freshInkReadState,
  });
  assert.equal(viewerEvent.type, "channel_attention_updated");
  assert.deepEqual(viewerEvent.metadata?.freshInkReadState, freshInkReadState);
  assert.equal(viewerEvent.metadata?.readSequence, 12);

  const memberEvent = channelMemberReadEvent({
    actorUserId: "user-1",
    subjectId: "user:user-1",
    channelId: "ch-1",
    readSequence: 12,
  });
  assert.equal(memberEvent.type, "channel_member_read_updated");
  assert.equal(memberEvent.metadata?.freshInkReadState, undefined);
});
