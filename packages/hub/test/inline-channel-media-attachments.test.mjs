import assert from "node:assert/strict";
import { test } from "node:test";
import {
  extractInlineChannelMediaRefs,
  hydrateInlineChannelMediaAttachments,
  inlineChannelMediaAttachmentId,
} from "../src/inline-channel-media-attachments.ts";

const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const HASH_UNHELD = "c".repeat(64);

test("extractInlineChannelMediaRefs parses Markdown image alt text and deduplicates by contentHash", () => {
  const body = [
    `First ![screenshot.png](xmatrix:channel-media/${HASH_A}.png)`,
    `Duplicate ![ignored.png](xmatrix:channel-media/${HASH_A}.png)`,
    `Bare xmatrix:channel-media/${HASH_B}.webp`,
    "Invalid xmatrix:channel-media/not-a-hash.png",
  ].join("\n\n");

  assert.deepEqual(extractInlineChannelMediaRefs(body), [
    { file: `${HASH_A}.png`, contentHash: HASH_A, mimeType: "image/png", name: "screenshot.png" },
    { file: `${HASH_B}.webp`, contentHash: HASH_B, mimeType: "image/webp", name: `${HASH_B}.webp` },
  ]);
});

test("hydrateInlineChannelMediaAttachments performs zero DB reads when no inline channel-media refs are missing", async () => {
  let calls = 0;
  const reader = {
    async inlineChannelMediaSizes() {
      calls += 1;
      return new Map();
    },
  };

  const messages = [
    { messageId: "m1", channelId: "ch-1", body: "Plain prose message", attachments: [] },
    {
      messageId: "m2",
      channelId: "ch-1",
      body: `![already.png](xmatrix:channel-media/${HASH_A}.png)`,
      attachments: [{ id: "att-1", contentHash: HASH_A, name: "already.png", mimeType: "image/png", size: 123 }],
    },
    {
      messageId: "m3",
      channelId: "ch-1",
      body: `![recalled.png](xmatrix:channel-media/${HASH_B}.png)`,
      recalledAt: "2026-12-21T00:00:00.000Z",
      attachments: [],
    },
  ];

  await hydrateInlineChannelMediaAttachments(reader, {
    requestId: "req-1",
    spaceId: "sp-1",
    channelId: "ch-1",
    messages,
  });

  assert.equal(calls, 0);
  assert.equal(messages[0].attachments.length, 0);
  assert.equal(messages[1].attachments.length, 1);
  assert.equal(messages[2].attachments.length, 0);
});

test("hydrateInlineChannelMediaAttachments attaches only channel-held inline images with verified byte sizes", async () => {
  const seenHashes = [];
  const reader = {
    async inlineChannelMediaSizes(input) {
      seenHashes.push(...input.contentHashes);
      return new Map([[HASH_A, 27464]]);
    },
  };

  const msg = {
    messageId: "m13",
    channelId: "ch-1",
    body: `我刚就看到了折叠？\n\n![image.png](xmatrix:channel-media/${HASH_A}.png)\n![unheld.png](xmatrix:channel-media/${HASH_UNHELD}.png)`,
    attachments: [],
  };

  await hydrateInlineChannelMediaAttachments(reader, {
    requestId: "req-2",
    spaceId: "sp-1",
    channelId: "ch-1",
    messages: [msg],
  });

  assert.deepEqual(seenHashes.sort(), [HASH_A, HASH_UNHELD].sort());
  assert.deepEqual(msg.attachments, [
    {
      id: inlineChannelMediaAttachmentId(`${HASH_A}.png`),
      name: "image.png",
      mimeType: "image/png",
      size: 27464,
      contentHash: HASH_A,
      version: 1,
      channelId: "ch-1",
      messageId: "m13",
      kind: "image",
    },
  ]);
});
