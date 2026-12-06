import assert from "node:assert/strict";
import { test } from "node:test";

import { projectMessageOutlineCandidates } from "../src/postgres-message-authority.ts";
import { prepareRelayV2MessageRecord } from "../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";

async function bundledCandidate(overrides = {}) {
  const { body = "", metadata, messageId = "m-1", timelineSequence = 1, position = null, authorKind = "agent", messageKind = "message" } = overrides;
  const prepared = await prepareRelayV2MessageRecord({
    messageId,
    channelId: "ch-outline",
    timelineSequence,
    senderKind: authorKind,
    senderId: "actor-1",
    messageKind,
    payloadSchemaVersion: 1,
    entityVersion: 1,
    sentAt: "2026-12-06T00:00:00.000Z",
    body,
    senderSnapshot: { kind: authorKind, name: "antigravity" },
    ...(metadata ? { residual: { appMetadata: metadata } } : {}),
  });
  return {
    messageId,
    timelineSequence,
    position,
    authorKind,
    messageKind,
    payloadBundleBase64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
    legacyBody: null,
  };
}

test("projectMessageOutlineCandidates projects h1-h3 across decoded bundles and filters non-prose rows", async () => {
  const candidates = [
    await bundledCandidate({
      messageId: "m-100",
      timelineSequence: 100,
      position: "0000000000000000100",
      body: [
        "## **频道与页面的交互讨论**",
        "",
        "```bash",
        "# comment inside code fence ignored",
        "```",
        "",
        "### 随手开聊与出处",
        "#### h4 ignored",
        "### `文档目录`",
      ].join("\n"),
    }),
    await bundledCandidate({
      messageId: "m-system",
      timelineSequence: 101,
      authorKind: "system",
      body: "## System Row Ignored",
    }),
    await bundledCandidate({
      messageId: "m-activity",
      timelineSequence: 102,
      metadata: { channelActivity: { kind: "work", status: "running" } },
      body: "## Work Trace Ignored",
    }),
    await bundledCandidate({
      messageId: "m-fact",
      timelineSequence: 103,
      metadata: { provenance: "system_fact" },
      body: "## System Fact Ignored",
    }),
    await bundledCandidate({
      messageId: "m-comment",
      timelineSequence: 104,
      body: "```comment\ntarget: m-100\nquote: x\nstatus: open\n```\n## Inline Comment Ignored",
    }),
    {
      messageId: "m-legacy",
      timelineSequence: 105,
      position: null,
      authorKind: "user",
      messageKind: "message",
      payloadBundleBase64: null,
      legacyBody: "# Legacy Intro\n\n## Next Steps",
    },
  ];

  const entries = projectMessageOutlineCandidates(candidates);
  assert.deepEqual(entries, [
    {
      level: 2,
      title: "频道与页面的交互讨论",
      messageId: "m-100",
      sequence: 100,
      position: "0000000000000000100",
      headingIndexInMessage: 0,
    },
    {
      level: 3,
      title: "随手开聊与出处",
      messageId: "m-100",
      sequence: 100,
      position: "0000000000000000100",
      headingIndexInMessage: 1,
    },
    {
      level: 3,
      title: "文档目录",
      messageId: "m-100",
      sequence: 100,
      position: "0000000000000000100",
      headingIndexInMessage: 2,
    },
    {
      level: 1,
      title: "Legacy Intro",
      messageId: "m-legacy",
      sequence: 105,
      headingIndexInMessage: 0,
    },
    {
      level: 2,
      title: "Next Steps",
      messageId: "m-legacy",
      sequence: 105,
      headingIndexInMessage: 1,
    },
  ]);
});
