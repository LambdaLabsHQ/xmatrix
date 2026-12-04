import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAgentChannelLiveDelivery, parseHumanChannelLiveDelivery } from "../src/runtime-transport/channel-live-delivery.ts";
import { agentTurnFailureAppendCommand } from "../src/runtime-transport/agent-turn-failure-notice.ts";

const notice = agentTurnFailureAppendCommand({
  runId: "run-1", instanceId: "bc32149d-b76d-5173-8384-272cfcc65081:1",
  executionKey: "execution-1", agentId: "codex", agentName: "codex", ownerUserId: "owner-1",
  channelId: "channel-1", senderSnapshot: {},
  detail: "Codex error: Selected model is at capacity. Please try a different model.",
});
const envelope = {
  channelId: "channel-1", messageId: notice.messageId, body: notice.body,
  sequence: 1, sentAt: "2026-10-12T14:01:54.828Z", from: { kind: "agent", label: "codex" },
  recipientUserIds: ["owner-1"], metadata: notice.payload.residual.appMetadata,
};

test("a committed turn failure notice reaches both live audiences (XMATRIX-HUB-7C)", () => {
  assert.ok(notice.messageId.length > 160, "reproduce the generated ID that Runtime rejected");
  for (const parse of [parseAgentChannelLiveDelivery, parseHumanChannelLiveDelivery]) {
    const delivery = parse(envelope);
    assert.ok(delivery, "the authority-accepted notice must be deliverable");
    assert.equal(delivery.messageId, notice.messageId);
    assert.equal(delivery.body, notice.body);
    // Delivery preserves the committed metadata, including additive evidence;
    // the notice builder owns its schema, not either audience's parser.
    assert.deepEqual(delivery.metadata, envelope.metadata);
  }
});

test("live message IDs preserve the authority's 300-byte bound", () => {
  for (const parse of [parseAgentChannelLiveDelivery, parseHumanChannelLiveDelivery]) {
    for (const messageId of ["x".repeat(300), "界".repeat(100)]) {
      assert.equal(parse({ ...envelope, messageId })?.messageId, messageId);
    }
    for (const messageId of ["x".repeat(301), "界".repeat(101), "", "   ", null]) {
      assert.equal(parse({ ...envelope, messageId }), undefined);
    }
    assert.equal(parse({ ...envelope, channelId: "x".repeat(161) }), undefined);
    assert.equal(parse({ ...envelope, sequence: 0 }), undefined);
    assert.equal(parse({ ...envelope, body: "x".repeat(64 * 1024 + 1) }), undefined);
  }
});

test("a live message keeps what an Agent's execution binds to, so the Hub can say the Agent took it", () => {
  const bodyHash = "a".repeat(64);
  const delivery = parseAgentChannelLiveDelivery({ ...envelope, entityVersion: 1, bodyHash });
  assert.equal(delivery.entityVersion, 1);
  assert.equal(delivery.bodyHash, bodyHash);
  assert.equal(parseAgentChannelLiveDelivery({ ...envelope, entityVersion: 1, bodyHash: "short" }).bodyHash, undefined);
});

test("live delivery preserves block position, structural parent, and write-time anchor for both audiences", () => {
  const positioned = {
    ...envelope,
    position: "00000000000000000011",
    parentMessageId: "m-parent",
    afterMessageId: "m-anchor",
  };
  for (const parse of [parseAgentChannelLiveDelivery, parseHumanChannelLiveDelivery]) {
    const delivery = parse(positioned);
    assert.equal(delivery.position, "00000000000000000011");
    assert.equal(delivery.parentMessageId, "m-parent");
    assert.equal(delivery.afterMessageId, "m-anchor");
  }
  assert.equal(parseAgentChannelLiveDelivery({ ...envelope, position: "bad key!" }).position, undefined);
});

test("live update delivery accepts movedAt and movedBy alone or alongside editedAt, never on tombstones", () => {
  const movedBy = { kind: "agent", label: "crystallizer", instanceId: "ch:2" };
  const moveUpdate = {
    ...envelope,
    deliveryKind: "update",
    entityVersion: 3,
    position: "00000000000000000011",
    parentMessageId: "m-parent",
    afterMessageId: "m-anchor",
    movedAt: "2026-12-02T00:10:00.000Z",
    movedBy,
  };
  for (const parse of [parseAgentChannelLiveDelivery, parseHumanChannelLiveDelivery]) {
    const parsed = parse(moveUpdate);
    assert.ok(parsed);
    assert.equal(parsed.deliveryKind, "update");
    assert.equal(parsed.movedAt, moveUpdate.movedAt);
    assert.deepEqual(parsed.movedBy, movedBy);
    assert.equal(parsed.afterMessageId, "m-anchor");
    assert.equal(parsed.parentMessageId, "m-parent");
    const editedThenMoved = parse({ ...moveUpdate, editedAt: "2026-12-02T00:05:00.000Z" });
    assert.equal(editedThenMoved?.movedAt, moveUpdate.movedAt);
    assert.equal(editedThenMoved?.editedAt, "2026-12-02T00:05:00.000Z");
    assert.equal(parse({ ...moveUpdate, body: "", recalledAt: "2026-12-02T00:11:00.000Z" }), undefined);
  }
});

test("live edit delivery preserves bounded previousBody for both humans and agents and strips it on tombstones", () => {
  const editUpdate = {
    ...envelope,
    deliveryKind: "update",
    entityVersion: 2,
    editedAt: "2026-12-04T10:01:39.531Z",
    editedBy: { kind: "user", userId: "owner-1", label: "Daniel" },
    body: "updated live spec",
    previousBody: "original live spec",
  };
  for (const parse of [parseAgentChannelLiveDelivery, parseHumanChannelLiveDelivery]) {
    assert.equal(parse(editUpdate)?.previousBody, "original live spec");
    assert.equal(parse({ ...editUpdate, previousBody: editUpdate.body })?.previousBody, undefined);
    assert.equal(parse({ ...editUpdate, previousBody: "x".repeat(16 * 1024 + 1) })?.previousBody, undefined);
    const recalled = parse({
      ...envelope,
      deliveryKind: "update",
      entityVersion: 3,
      body: "",
      metadata: undefined,
      recalledAt: "2026-12-04T10:02:00.000Z",
      previousBody: "must be redacted",
    });
    assert.ok(recalled);
    assert.equal(recalled.previousBody, undefined);
  }
});
