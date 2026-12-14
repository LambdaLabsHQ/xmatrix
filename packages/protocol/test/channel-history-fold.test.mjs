import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CHANNEL_ACTIVITY_PROVENANCE,
  GITHUB_PULL_REQUEST_FACT_METADATA_KEY,
  MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  classifyFoldableHistoryRow,
  selectFoldAwareHistoryWindow,
} from "../dist/index.js";

const agentSender = (instanceId = "ins-1") => ({
  kind: "agent",
  identityId: "agent:antigravity",
  instanceId,
});

const prose = (id) => ({
  messageId: id,
  body: `Analysis update ${id}.`,
  from: agentSender(),
});

const connectorCall = (id, instanceId = "ins-1") => ({
  messageId: id,
  body: "@cloudflare:query_database:62f1e0f5/agent-router SELECT 1",
  from: agentSender(instanceId),
});

const connectorReceipt = (id, replyToMessageId) => ({
  messageId: id,
  body: "App connector command status:\n- Cloudflare query_database: completed\n  Result: 1 row",
  from: { kind: "app", identityId: "app:cloudflare" },
  replyToMessageId,
  metadata: { xmatrixProvenance: "system_fact" },
});

const prFact = (id) => ({
  messageId: id,
  body: "PR #402 CI passed",
  from: { kind: "app", identityId: "app:github" },
  metadata: {
    [GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: {
      version: 1,
      event: "ci_passed",
      repository: "LambdaLabsHQ/agent-router",
      number: 402,
      url: "https://github.com/LambdaLabsHQ/agent-router/pull/402",
    },
  },
});

test("selectFoldAwareHistoryWindow keeps ordinary prose Channels at exact target size with zero bloat", () => {
  const ordered = Array.from({ length: 30 }, (_, idx) => prose(`p-${idx + 1}`));
  const result = selectFoldAwareHistoryWindow(ordered, {
    targetVisibleBlocks: 10,
    minRawRows: 10,
    maxRawRows: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  });

  assert.equal(result.messages.length, 10);
  assert.equal(result.visibleBlocks, 10);
  assert.equal(result.hasMoreFromScan, true);
  assert.equal(result.messages[0].messageId, "p-21");
  assert.equal(result.messages[9].messageId, "p-30");
});

test("selectFoldAwareHistoryWindow expands past dense connector calls and PR facts to fill the viewport in one scan", () => {
  // Mirrors # 线上健康 · health · Agent Router 与 xMatrix AI:
  // older prose blocks followed by 17 connector calls, PR status facts, and 20 trailing connector calls.
  const ordered = [
    ...Array.from({ length: 12 }, (_, idx) => prose(`older-${idx + 1}`)),
    ...Array.from({ length: 17 }, (_, idx) => connectorCall(`c1-${idx + 1}`)),
    prFact("pr-1"),
    prFact("pr-2"),
    ...Array.from({ length: 20 }, (_, idx) => connectorCall(`c2-${idx + 1}`)),
  ];

  const result = selectFoldAwareHistoryWindow(ordered, {
    targetVisibleBlocks: 10,
    minRawRows: 10,
    maxRawRows: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  });

  // Trailing 20 calls (1) + 2 PR facts (1) + 17 calls (1) + 7 older prose blocks (7) = 10 visible blocks.
  assert.equal(result.visibleBlocks, 10);
  assert.equal(result.messages.length, 20 + 2 + 17 + 7);
  assert.equal(result.messages[0].messageId, "older-6");
  assert.equal(result.messages.at(-1).messageId, "c2-20");
  assert.equal(result.hasMoreFromScan, true);
});

test("selectFoldAwareHistoryWindow absorbs contiguous connector-call stretches cleanly and separates distinct senders", () => {
  const ordered = [
    prose("before"),
    connectorCall("a-1", "ins-a"),
    connectorCall("a-2", "ins-a"),
    connectorCall("a-3", "ins-a"),
    connectorCall("b-1", "ins-b"),
    ...Array.from({ length: 8 }, (_, idx) => prose(`tail-${idx + 1}`)),
  ];

  // 8 prose + ins-b (1) + ins-a (1) = 10 visible blocks; must absorb all 3 ins-a calls instead of splitting mid-stretch.
  const result = selectFoldAwareHistoryWindow(ordered, {
    targetVisibleBlocks: 10,
    minRawRows: 10,
    maxRawRows: 100,
  });

  assert.equal(result.visibleBlocks, 10);
  assert.equal(result.messages[0].messageId, "a-1");
  assert.equal(result.hasMoreFromScan, true);
});

test("classifyFoldableHistoryRow treats standalone connector receipts and work activities as zero-row without breaking folds", () => {
  assert.equal(classifyFoldableHistoryRow(connectorReceipt("r-1", "c-1")), "zero");
  assert.equal(classifyFoldableHistoryRow({
    messageId: "w-1",
    body: "Working",
    from: agentSender(),
    metadata: {
      xmatrixProvenance: CHANNEL_ACTIVITY_PROVENANCE,
      xmatrixActivity: {
        kind: "work",
        startedAt: "2026-12-14T14:00:00.000Z",
        endedAt: "2026-12-14T14:00:02.000Z",
        inProgress: true,
        steps: [],
      },
    },
  }), "zero");
  // Connector call with extra prose or thread replies stays a normal block.
  assert.equal(classifyFoldableHistoryRow({
    ...connectorCall("c-prose"),
    body: "@cloudflare:list_workers:123\nHere is why we checked it.",
  }), "block");
  assert.equal(classifyFoldableHistoryRow({
    ...connectorCall("c-thread"),
    threadSummary: { replyCount: 2 },
  }), "block");
});

test("selectFoldAwareHistoryWindow enforces maxRawRows cap when a channel ends with >100 consecutive connector calls", () => {
  const ordered = Array.from({ length: 120 }, (_, idx) => connectorCall(`call-${idx + 1}`));
  const result = selectFoldAwareHistoryWindow(ordered, {
    targetVisibleBlocks: 10,
    minRawRows: 10,
    maxRawRows: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  });

  assert.equal(result.messages.length, MAX_FOLD_EXPANDED_HISTORY_LIMIT);
  assert.equal(result.visibleBlocks, 1);
  assert.equal(result.hasMoreFromScan, true);
  assert.equal(result.messages[0].messageId, "call-21");
});
