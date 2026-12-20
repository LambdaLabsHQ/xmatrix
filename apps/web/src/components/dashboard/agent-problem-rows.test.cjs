"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  agentProblemRows,
  collectDismissibleProblemMessageIds,
  collectDismissibleQuotaRetryIds,
} = require("./agent-problem-rows.ts");

const sysMeta = {
  xmatrixProvenance: "system_fact",
  xmatrixSystemNotice: true,
};

function turnFailure(id, retryId) {
  return {
    id,
    messageId: id,
    channelId: "ch-1",
    author: "grok",
    senderKind: "agent",
    senderInstanceId: "inst-grok",
    senderModelId: "grok-4",
    provenance: "system_fact",
    body: "xMatrix could not complete this grok turn: Provider account usage limit reached",
    metadata: {
      ...sysMeta,
      xmatrixTurnFailure: true,
      xmatrixFailureEvidence: { category: "provider", usageLimit: {} },
    },
    ...(retryId ? { problemUpdate: { retryId } } : {}),
  };
}

function quotaOffer(id, sourceMessageId, retryId) {
  return {
    id,
    messageId: id,
    channelId: "ch-1",
    author: "xMatrix",
    senderKind: "system",
    provenance: "system_fact",
    body: "No Agent could take over this task.",
    metadata: {
      ...sysMeta,
      kind: "xmatrix.quota-retry-offer",
      xmatrixQuotaRetryId: retryId,
      sourceMessageId,
    },
  };
}

test("collectDismissibleProblemMessageIds and collectDismissibleQuotaRetryIds cover folded ×3 failures and paired quota offers", () => {
  const retry1 = "1".repeat(64);
  const retry2 = "2".repeat(64);
  const retry3 = "3".repeat(64);
  const rows = agentProblemRows([
    turnFailure("fail-1"),
    quotaOffer("offer-1", "fail-1", retry1),
    turnFailure("fail-2"),
    quotaOffer("offer-2", "fail-2", retry2),
    turnFailure("fail-3"),
    quotaOffer("offer-3", "fail-3", retry3),
  ]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].problem.count, 3);
  assert.deepEqual(
    collectDismissibleProblemMessageIds(rows[0]),
    ["fail-1", "offer-1", "fail-2", "offer-2", "fail-3", "offer-3"],
  );
  assert.deepEqual(
    collectDismissibleQuotaRetryIds(rows[0]),
    [retry3, retry1, retry2],
  );
});

test("collectDismissibleProblemMessageIds covers single notices and folded stalled-turn notices", () => {
  const single = turnFailure("fail-only", "a".repeat(64));
  assert.deepEqual(collectDismissibleProblemMessageIds(single), ["fail-only"]);
  assert.deepEqual(collectDismissibleQuotaRetryIds(single), ["a".repeat(64)]);

  const stalled = {
    id: "stalled-1",
    messageId: "stalled-1",
    channelId: "ch-1",
    author: "xMatrix",
    senderKind: "system",
    provenance: "system_fact",
    body: "stalled",
    metadata: { ...sysMeta, source: "turn_stalled" },
    foldedStalledNotices: [
      { id: "stalled-1", messageId: "stalled-1", body: "stalled 1" },
      { id: "stalled-2", messageId: "stalled-2", body: "stalled 2" },
    ],
  };
  assert.deepEqual(collectDismissibleProblemMessageIds(stalled), ["stalled-1", "stalled-2"]);
  assert.deepEqual(collectDismissibleQuotaRetryIds(stalled), []);
});
