import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPublicChannelDocument } from "../src/index-routes-channel-sharing.ts";
import { prepareRelayV2MessageRecord } from "../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";

async function encodedBlock(messageId, seq, body, senderName = "Daniel", senderKind = "user") {
  const prepared = await prepareRelayV2MessageRecord({
    channelId: "ch-1",
    messageId,
    timelineSequence: seq,
    payloadSchemaVersion: 1,
    entityVersion: 1,
    senderKind,
    senderId: senderKind === "agent" ? "a1" : "u1",
    messageKind: "xmatrix.message.text",
    sentAt: "2026-12-09T11:00:00.000Z",
    body,
    senderSnapshot: { name: senderName },
  });
  return base64UrlEncodeBytes(prepared.payloadBundleBytes);
}

test("buildPublicChannelDocument projects visible Flow prose and filters empty rows", async () => {
  const doc = buildPublicChannelDocument({
    spaceId: "space-1",
    channelId: "ch-1",
    spaceName: "Lambda Labs",
    title: "Release Spec",
    updatedAt: "2026-12-09T12:00:00.000Z",
    publishedAt: "2026-12-09T12:00:00.000Z",
    role: "public",
    blocks: [
      {
        messageId: "m1",
        position: "a0",
        sequence: 1,
        payloadBundleBase64: await encodedBlock("m1", 1, "# Release Spec\n\nFirst paragraph.", "Daniel", "user"),
        authorKind: "user",
        authorId: "u1",
        sentAt: "2026-12-09T11:00:00.000Z",
      },
      {
        messageId: "m2",
        position: "a1",
        sequence: 2,
        payloadBundleBase64: await encodedBlock("m2", 2, "   ", "Daniel", "user"),
        authorKind: "user",
        authorId: "u1",
        sentAt: "2026-12-09T11:01:00.000Z",
      },
      {
        messageId: "m3",
        position: "a2",
        sequence: 3,
        payloadBundleBase64: await encodedBlock("m3", 3, "Second section written by Agent.", "antigravity", "agent"),
        authorKind: "agent",
        authorId: "a1",
        sentAt: "2026-12-09T11:02:00.000Z",
      },
    ],
  });

  assert.equal(doc.spaceId, "space-1");
  assert.equal(doc.pageId, "ch-1");
  assert.equal(doc.spaceName, "Lambda Labs");
  assert.equal(doc.title, "Release Spec");
  assert.equal(doc.body, "# Release Spec\n\nFirst paragraph.\n\nSecond section written by Agent.");
  assert.deepEqual(doc.authors, [
    { kind: "user", label: "Daniel" },
    { kind: "agent", label: "antigravity" },
  ]);
});
