import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CHANNEL_ACTIVITY_PROVENANCE,
  GITHUB_PULL_REQUEST_FACT_METADATA_KEY,
  MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  QUESTIONNAIRE_ANSWER_KIND,
  classifyChannelRecordSurface,
  classifyFoldableHistoryRow,
  extractAgentInboxWakeSpec,
  isDocumentBlockRecord,
  isNonDocumentRuntimeRecord,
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
  body: "@cloudflare:query_database:acct-123/demo-db SELECT 1",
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
      repository: "acme/service",
      number: 402,
      url: "https://github.com/acme/service/pull/402",
    },
  },
});

const selectTail = (ordered) => selectFoldAwareHistoryWindow(ordered, {
  targetVisibleBlocks: 10,
  minRawRows: 10,
  maxRawRows: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
});

test("selectFoldAwareHistoryWindow keeps ordinary prose Channels at exact target size with zero bloat", () => {
  const result = selectTail(Array.from({ length: 30 }, (_, idx) => prose(`p-${idx + 1}`)));
  assert.deepEqual(
    [result.messages.length, result.visibleBlocks, result.hasMoreFromScan, result.messages[0].messageId, result.messages.at(-1).messageId],
    [10, 10, true, "p-21", "p-30"],
  );
});

test("selectFoldAwareHistoryWindow expands past dense connector calls and PR facts to fill the viewport in one scan", () => {
  // Mirrors a connector-heavy health channel:
  // older prose blocks followed by 17 connector calls, PR status facts, and 20 trailing connector calls.
  const ordered = [
    ...Array.from({ length: 12 }, (_, idx) => prose(`older-${idx + 1}`)),
    ...Array.from({ length: 17 }, (_, idx) => connectorCall(`c1-${idx + 1}`)),
    prFact("pr-1"),
    prFact("pr-2"),
    ...Array.from({ length: 20 }, (_, idx) => connectorCall(`c2-${idx + 1}`)),
  ];

  const result = selectTail(ordered);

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

test("classifyFoldableHistoryRow distinguishes zero-row receipts, work traces, readonly traces, and non-foldable blocks", () => {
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
  }), "work_trace");
  assert.equal(classifyFoldableHistoryRow({
    ...connectorCall("ro-1"),
    metadata: { xmatrixConnectorResultVisibility: "public" },
  }), "readonly_connector_trace");
  // Connector call with extra prose or thread replies stays a normal block.
  assert.equal(classifyFoldableHistoryRow({
    ...connectorCall("c-prose"),
    body: "@cloudflare:list_workers:123\nHere is why we checked it.",
  }), "block");
  assert.equal(classifyFoldableHistoryRow({
    ...connectorCall("c-thread"),
    thread: { replyCount: 2 },
  }), "block");
  // Non-document runtime wakes and Norn ask program carriers classify as "zero" so fold-aware pagination skips them.
  assert.equal(classifyFoldableHistoryRow({
    messageId: "norn-ask:1",
    body: "program",
    from: agentSender(),
  }), "zero");
  assert.equal(classifyFoldableHistoryRow({
    messageId: "settings-ready:card-1",
    body: "settings in",
    from: agentSender(),
    metadata: { xmatrixSystemNotice: true, xmatrixQuiet: true, xmatrixSettingsReady: { cardMessageId: "card-1" } },
  }), "zero");
  assert.equal(classifyFoldableHistoryRow({
    messageId: "collab-goal:1",
    body: "@codex:1 /goal ship",
    from: agentSender(),
    metadata: { xmatrixCollaboratorGoalSync: true, target: "codex:1", goal: "ship" },
  }), "zero");
  assert.equal(classifyFoldableHistoryRow({
    messageId: "norn-harness-answer:rq-1",
    body: "allow",
    from: { kind: "user", identityId: "user:u1" },
    metadata: {
      kind: QUESTIONNAIRE_ANSWER_KIND,
      questionnaireMessageId: "card-1",
      requestKey: "rq-1",
      answers: { q1: ["allow"] },
    },
  }), "zero");
});

test("selectFoldAwareHistoryWindow matches Web Pass-2 trace attachment for alternating same-author prose and read-only connector calls", () => {
  const readonlyCall = (id, instanceId = "ins-1") => ({
    ...connectorCall(id, instanceId),
    metadata: { xmatrixConnectorResultVisibility: "public" },
  });
  const alternating = [];
  for (let i = 1; i <= 12; i += 1) {
    alternating.push(prose(`prose-${i}`));
    alternating.push(readonlyCall(`ro-${i}`));
  }
  // Last 10 raw rows are only 5 prose + 5 attached read-only calls = 5 visible rows (not 10!).
  const shortScan = selectTail(alternating.slice(-10));
  assert.equal(shortScan.visibleBlocks, 5);
  // Full scan expands to 20 raw rows (10 prose blocks, each absorbing its adjacent read-only call).
  const expanded = selectTail(alternating);
  assert.equal(expanded.visibleBlocks, 10);
  assert.equal(expanded.messages.length, 20);
  assert.equal(expanded.messages[0].messageId, "prose-3");
  assert.equal(expanded.messages.at(-1).messageId, "ro-12");
  assert.equal(expanded.hasMoreFromScan, true);
  // Read-only calls from a different author cannot attach and remain 1 standalone folded row.
  const crossAuthor = [
    ...Array.from({ length: 9 }, (_, idx) => prose(`p-${idx + 1}`)),
    readonlyCall("other-1", "ins-other"),
    readonlyCall("other-2", "ins-other"),
  ];
  assert.equal(selectTail(crossAuthor).visibleBlocks, 10);
});

test("selectFoldAwareHistoryWindow enforces maxRawRows cap when a channel ends with >100 consecutive connector calls", () => {
  const capped = selectTail(Array.from({ length: 120 }, (_, idx) => connectorCall(`call-${idx + 1}`)));
  assert.deepEqual(
    [capped.messages.length, capped.visibleBlocks, capped.hasMoreFromScan, capped.messages[0].messageId],
    [MAX_FOLD_EXPANDED_HISTORY_LIMIT, 1, true, "call-21"],
  );
});

test("selectFoldAwareHistoryWindow absorbs a small head prefix when Phase 2 already reached channel start", () => {
  const shortFold = [
    ...Array.from({ length: 13 }, (_, idx) => prose(`p-${idx + 1}`)),
    ...Array.from({ length: 37 }, (_, idx) => connectorCall(`c-${idx + 1}`)),
  ];
  const absorbed = selectFoldAwareHistoryWindow(shortFold, {
    targetVisibleBlocks: 10,
    minRawRows: 10,
    maxRawRows: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
    absorbSmallHeadToStart: true,
  });
  assert.deepEqual(
    [absorbed.messages.length, absorbed.visibleBlocks, absorbed.hasMoreFromScan, absorbed.messages[0].messageId],
    [50, 14, false, "p-1"],
  );

  // Longer folded channel (>2*targetVisibleBlocks) keeps exact targetVisibleBlocks slice.
  const longFold = [
    ...Array.from({ length: 25 }, (_, idx) => prose(`lp-${idx + 1}`)),
    ...Array.from({ length: 37 }, (_, idx) => connectorCall(`lc-${idx + 1}`)),
  ];
  const bounded = selectFoldAwareHistoryWindow(longFold, {
    targetVisibleBlocks: 10,
    minRawRows: 10,
    maxRawRows: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
    absorbSmallHeadToStart: true,
  });
  assert.deepEqual(
    [bounded.messages.length, bounded.visibleBlocks, bounded.hasMoreFromScan, bounded.messages[0].messageId],
    [46, 10, true, "lp-17"],
  );
});

test("classifyChannelRecordSurface and isDocumentBlockRecord partition Document Blocks, execution traces, inbox wakes, and settled transitions", () => {
  const docBlock = prose("b-1");
  assert.equal(classifyChannelRecordSurface(docBlock), "document_block");
  assert.equal(isDocumentBlockRecord(docBlock), true);
  assert.equal(isNonDocumentRuntimeRecord(docBlock), false);

  const workTrace = {
    messageId: "act-1",
    body: "✓ Run tests",
    metadata: {
      xmatrixProvenance: CHANNEL_ACTIVITY_PROVENANCE,
      xmatrixActivity: {
        kind: "work",
        startedAt: "2026-12-18T20:00:00.000Z",
        endedAt: "2026-12-18T20:00:02.000Z",
        inProgress: true,
        steps: [],
      },
    },
  };
  assert.equal(classifyChannelRecordSurface(workTrace), "execution_activity");
  assert.equal(isDocumentBlockRecord(workTrace), true);

  const inboxWake = {
    messageId: "collab-1",
    body: "@codex:1 /goal ship",
    metadata: { xmatrixQuiet: true, xmatrixCollaboratorGoalSync: true, target: "codex:1" },
  };
  assert.equal(classifyChannelRecordSurface(inboxWake), "agent_inbox_wake");
  assert.equal(isDocumentBlockRecord(inboxWake), false);
  assert.equal(classifyFoldableHistoryRow(inboxWake), "zero");

  const questionnaireAnswer = {
    messageId: "norn-harness-answer:rq-1",
    body: "allow",
    metadata: {
      kind: QUESTIONNAIRE_ANSWER_KIND,
      questionnaireMessageId: "card-1",
      xmatrixQuestionnaireInstanceId: "ins-7",
      requestKey: "rq-1",
      answers: { q1: ["allow"] },
    },
  };
  assert.equal(classifyChannelRecordSurface(questionnaireAnswer), "agent_inbox_wake");
  assert.equal(isDocumentBlockRecord(questionnaireAnswer), false);
  assert.equal(classifyFoldableHistoryRow(questionnaireAnswer), "zero");
  assert.deepEqual(extractAgentInboxWakeSpec({
    metadata: questionnaireAnswer.metadata,
  }), { wakeKind: "questionnaire-answer", targetInstanceId: "ins-7", sourceBlockId: "card-1" });

  const retiredWithdrawn = {
    messageId: "questionnaire-withdrawn:q-1",
    body: "withdrew this question",
    metadata: { xmatrixSystemNotice: true, xmatrixQuestionnaireState: { messageId: "q-1", state: "cancelled" } },
  };
  assert.equal(classifyChannelRecordSurface(retiredWithdrawn), "settled_transition");
  assert.equal(isDocumentBlockRecord(retiredWithdrawn), false);
  assert.equal(classifyFoldableHistoryRow(retiredWithdrawn), "zero");
});
