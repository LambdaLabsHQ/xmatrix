import assert from "node:assert/strict";
import test from "node:test";

import { shieldJson, shieldText, unshieldText, unshieldValue } from "../src/mbt-json.ts";
import { postgresProductMessage } from "../src/postgres-message-authority.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";
import {
  prepareRelayV2MessageRecord,
  RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
} from "../src/relay-v2-message-record.ts";

test("shieldJson fast path matches normal payloads, valid surrogate pairs, and fallback", () => {
  const plain = { ok: true, count: 42, body: "Hello 世界 🚀 café", nested: ["a", null, false] };
  const enc = shieldJson(plain);
  assert.equal(enc.shielded, false);
  assert.equal(enc.json, JSON.stringify(plain));
  assert.deepEqual(unshieldValue(JSON.parse(enc.json), enc.shielded), plain);

  const undefEnc = shieldJson(undefined, "{}");
  assert.deepEqual(undefEnc, { json: "{}", shielded: false });

  // Private Use Area code points without lone surrogates stay unshielded on fast path
  const pua = { text: "keep\uE000pua" };
  const puaEnc = shieldJson(pua);
  assert.equal(puaEnc.shielded, false);
  assert.deepEqual(unshieldValue(JSON.parse(puaEnc.json), puaEnc.shielded), pua);
});

test("shieldJson shields lone high/low surrogates and preserves literal \\ud800 text", () => {
  const loneHigh = { body: "before\uD800after", arr: ["ok", "tail\uDC00"] };
  const enc = shieldJson(loneHigh);
  assert.equal(enc.shielded, true);
  assert.equal(enc.json.includes("\\ud800"), false);
  assert.equal(enc.json.includes("\\udc00"), false);
  assert.deepEqual(unshieldValue(JSON.parse(enc.json), enc.shielded), loneHigh);

  // Literal ASCII "\\ud800" triggers slow-path inspection but stays unshielded and exact
  const literal = { body: "\\ud800 and \\uDC00" };
  const litEnc = shieldJson(literal);
  assert.equal(litEnc.shielded, false);
  assert.deepEqual(unshieldValue(JSON.parse(litEnc.json), litEnc.shielded), literal);

  // Custom toJSON returning lone surrogate still gets shielded
  const withToJson = { toJSON: () => ({ v: "x\uD83Dy" }) };
  const tjEnc = shieldJson(withToJson);
  assert.equal(tjEnc.shielded, true);
  assert.deepEqual(unshieldValue(JSON.parse(tjEnc.json), tjEnc.shielded), { v: "x\uD83Dy" });

  // shieldText / unshieldText round-trip
  const t = shieldText("a\uD800b");
  assert.equal(t.shielded, true);
  assert.equal(unshieldText(t.text, t.shielded), "a\uD800b");
});

test("postgresProductMessage projects payload and nested threadSummary without re-serializing raw bundle", async () => {
  const prepared = await prepareRelayV2MessageRecord({
    messageId: "msg-parent",
    channelId: "ch-1",
    timelineSequence: 10,
    senderKind: "agent",
    senderId: "a1",
    messageKind: "xmatrix.message.text",
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: 1,
    sentAt: "2026-12-22T12:00:00.000Z",
    body: "Parent body",
    senderSnapshot: { identityId: "agent:a1", kind: "agent", label: "bot", name: "bot" },
  });
  const replyPrepared = await prepareRelayV2MessageRecord({
    messageId: "msg-reply",
    channelId: "ch-thread-1",
    timelineSequence: 1,
    senderKind: "user",
    senderId: "u1",
    messageKind: "xmatrix.message.text",
    payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
    entityVersion: 1,
    sentAt: "2026-12-22T12:05:00.000Z",
    body: "Reply body",
    senderSnapshot: { identityId: "user:u1", kind: "user", label: "Alice", name: "Alice" },
  });
  const projected = postgresProductMessage({
    messageId: "msg-parent",
    channelId: "ch-1",
    sequence: 10,
    senderKind: "agent",
    senderId: "a1",
    messageKind: "xmatrix.message.text",
    sentAt: "2026-12-22T12:00:00.000Z",
    updatedAt: "2026-12-22T12:00:00.000Z",
    reactions: [],
    annotations: [],
    attachments: [],
    payloadSchemaVersion: prepared.payloadSchemaVersion,
    fieldPresenceBase64: base64UrlEncodeBytes(prepared.fieldPresenceBytes),
    payloadBundleBase64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
    bodyHash: prepared.bodyHash,
    senderSnapshotDigest: prepared.senderSnapshotDigest,
    recordDigest: prepared.recordDigest,
    recordEncodedBytes: prepared.recordEncodedBytes,
    threadSummary: {
      channelId: "ch-thread-1",
      updatedAt: "2026-12-22T12:05:00.000Z",
      replyCount: 1,
      replies: [{
        messageId: "msg-reply",
        channelId: "ch-thread-1",
        sequence: 1,
        senderKind: "user",
        senderId: "u1",
        messageKind: "xmatrix.message.text",
        sentAt: "2026-12-22T12:05:00.000Z",
        updatedAt: "2026-12-22T12:05:00.000Z",
        reactions: [],
        annotations: [],
        attachments: [],
        payloadSchemaVersion: replyPrepared.payloadSchemaVersion,
        fieldPresenceBase64: base64UrlEncodeBytes(replyPrepared.fieldPresenceBytes),
        payloadBundleBase64: base64UrlEncodeBytes(replyPrepared.payloadBundleBytes),
        bodyHash: replyPrepared.bodyHash,
        senderSnapshotDigest: replyPrepared.senderSnapshotDigest,
        recordDigest: replyPrepared.recordDigest,
        recordEncodedBytes: replyPrepared.recordEncodedBytes,
      }],
    },
  });
  assert.equal(projected.body, "Parent body");
  assert.equal(projected.payloadBundleBase64, undefined);
  assert.equal(projected.fieldPresenceBase64, undefined);
  assert.equal(projected.thread?.replyCount, 1);
  assert.equal(projected.thread?.replies?.[0]?.body, "Reply body");
});
