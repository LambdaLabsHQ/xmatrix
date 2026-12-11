import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPublicChannelDocument } from "../src/index-routes-channel-sharing.ts";
import { prepareRelayV2MessageRecord } from "../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";

async function makeReaderBlock(messageId, position, sequence, body, senderName = "Daniel", senderKind = "user") {
  const prepared = await prepareRelayV2MessageRecord({
    channelId: "ch-1",
    messageId,
    timelineSequence: sequence,
    payloadSchemaVersion: 1,
    entityVersion: 1,
    senderKind,
    senderId: senderKind === "agent" ? "a1" : "u1",
    messageKind: "xmatrix.message.text",
    sentAt: "2026-12-09T11:00:00.000Z",
    body,
    senderSnapshot: { name: senderName },
  });
  return {
    messageId,
    position,
    sequence,
    payloadBundleBase64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
    authorKind: senderKind,
    authorId: senderKind === "agent" ? "a1" : "u1",
    sentAt: "2026-12-09T11:00:00.000Z",
  };
}

function projectTestDoc(title, blocks) {
  return buildPublicChannelDocument({
    spaceId: "space-1",
    channelId: "ch-1",
    spaceName: "Lambda Labs",
    title,
    updatedAt: "2026-12-09T12:00:00.000Z",
    publishedAt: "2026-12-09T12:00:00.000Z",
    role: "public",
    blocks,
  });
}

test("buildPublicChannelDocument projects visible Flow prose and filters empty rows", async () => {
  const doc = projectTestDoc("Release Spec", [
    await makeReaderBlock("m1", "a0", 1, "# Release Spec\n\nFirst paragraph.", "Daniel", "user"),
    await makeReaderBlock("m2", "a1", 2, "   ", "Daniel", "user"),
    await makeReaderBlock("m3", "a2", 3, "Second section written by Agent.", "antigravity", "agent"),
  ]);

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

test("buildPublicChannelDocument excludes superseded blocks while preserving normal collapsible details", async () => {
  const doc = projectTestDoc("Schedule", [
    await makeReaderBlock(
      "m1",
      "a0",
      1,
      "```superseded\nby: #2\nreason: Replaced by Q2 schedule\n```\nOld secret schedule ![old](https://example.com/old.png)",
      "Daniel",
      "user",
    ),
    await makeReaderBlock(
      "m2",
      "a1",
      2,
      "Current live schedule.\n\n<details><summary>Details</summary>Kept details.</details>",
      "antigravity",
      "agent",
    ),
  ]);

  assert.equal(
    doc.body,
    "Current live schedule.\n\n<details><summary>Details</summary>Kept details.</details>",
  );
  assert.doesNotMatch(doc.body, /Old secret schedule/u);
  assert.doesNotMatch(doc.body, /old\.png/u);
  assert.deepEqual(doc.authors, [{ kind: "agent", label: "antigravity" }]);
});
