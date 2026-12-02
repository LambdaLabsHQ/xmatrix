const assert = require("node:assert/strict");
const { test } = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const {
  applyAutoFoldToTimelineRows,
  collectPrReviewStates,
  extractLeadSentence,
  foldCompletedTimeline,
  isBareReceiptItem,
  prFactKey,
  prReviewBadgeCopy,
  summarizeChangesSince,
} = require("./timeline-auto-fold.ts");

const T = (mm, ss = 0) => `2026-12-01T23:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}.000Z`;

function makeItem(overrides) {
  const id = overrides.messageId ?? overrides.id ?? "msg-1";
  return {
    id: `message:${id}`, messageId: id, channelId: "ch-1", sequence: 1, author: "Daniel", body: "Hello",
    sentAt: T(0, 0), face: { label: "Daniel", kind: "user" }, senderKind: "user", senderId: "user-daniel",
    ...overrides,
  };
}

function makeAgentItem(overrides) {
  return makeItem({ senderKind: "agent", senderId: "agent-claude", senderInstanceId: "inst-1", author: "claude:7", ...overrides });
}

function makeWorkItem(overrides) {
  return makeAgentItem({
    body: "Worked for 30s",
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work", startedAt: T(0, 10), endedAt: T(0, 40),
        steps: [{ tool: "Read", detail: "timeline.tsx", at: T(0, 12) }],
      },
    },
    ...overrides,
  });
}

function makePrOpenedItem(number, overrides = {}) {
  return makeItem({
    messageId: `activity:pr-${number}`, senderKind: "agent", senderId: "agent-ag", author: "antigravity:1",
    body: `Opened pull request LambdaLabsHQ/xmatrix#${number}`,
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: { kind: "pull_request", repository: "LambdaLabsHQ/xmatrix", number, url: `https://github.com/LambdaLabsHQ/xmatrix/pull/${number}` },
    },
    ...overrides,
  });
}

function makePrFactItem(number, event, overrides = {}) {
  return makeItem({
    messageId: `app:github:pr:${number}:${event}`, senderKind: "app", senderId: "github", author: "GitHub",
    body: `PR #${number} ${event}`,
    metadata: {
      xmatrixGitHubPullRequest: { event, repository: "LambdaLabsHQ/xmatrix", number, url: `https://github.com/LambdaLabsHQ/xmatrix/pull/${number}`, title: `Feature #${number}` },
    },
    ...overrides,
  });
}

function makePrReviewItem(number, verdict, overrides = {}) {
  return makeItem({
    messageId: `app:github:pr:${number}:review:${verdict}`,
    senderKind: "app",
    senderId: "github",
    author: "GitHub",
    body: `Daniel ${verdict} #${number}`,
    metadata: {
      xmatrixGitHubPullRequest: {
        event: "reviewed",
        repository: "LambdaLabsHQ/xmatrix",
        number,
        url: `https://github.com/LambdaLabsHQ/xmatrix/pull/${number}`,
        actor: "Daniel",
        verdict,
        words: `Review note (${verdict})`,
      },
    },
    ...overrides,
  });
}

function makeReleaseRunItem(name, runId, runNumber, overrides = {}) {
  const url = `https://github.com/LambdaLabsHQ/xmatrix/actions/runs/${runId}`;
  const label = runNumber ? `${name} #${runNumber}` : name;
  return makeItem({
    messageId: `app:github:run:${runId}:ch-1`, senderKind: "app", senderId: "github", author: "GitHub",
    body: `Workflow run [${label}](${url}) in LambdaLabsHQ/xmatrix passed.`,
    metadata: {
      xmatrixGitHubWorkflowRun: { kind: "completed", verdict: "passed", repository: "LambdaLabsHQ/xmatrix", run: { name, ...(runNumber ? { runNumber } : {}), url } },
    },
    ...overrides,
  });
}

function foldSinglePr(items) {
  const entries = foldCompletedTimeline(items, { lastReadSequence: 10 });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, "pr_lifecycle");
  return entries[0];
}

test("Human and Agent prose messages NEVER fold away even across multi-turn completed exchanges", () => {
  const items = [
    makeItem({ messageId: "req-1", sequence: 1, body: "@claude:7 排查一下折叠逻辑。", sentAt: T(0, 0) }),
    makeWorkItem({ messageId: "work-1", sequence: 2, sentAt: T(0, 40) }),
    makeAgentItem({ messageId: "final-1", sequence: 3, replyToMessageId: "req-1", body: "结论：正文永不自动折叠。", sentAt: T(2, 15) }),
    makeItem({ messageId: "req-2", sequence: 4, body: "好的，顺便看下 PR 状态。", sentAt: T(3, 0) }),
    makeAgentItem({ messageId: "final-2", sequence: 5, replyToMessageId: "req-2", body: "PR 状态依然会归并成一行。", sentAt: T(4, 0) }),
  ];

  const entries = foldCompletedTimeline(items, { lastReadSequence: 20 });
  assert.equal(entries.length, items.length);
  assert.equal(entries.every((e) => e.kind === "item"), true);
  assert.deepEqual(entries.map((e) => e.item.messageId), items.map((i) => i.messageId));
});

test("Non-contiguous PR opened, CI, merged, and release events collapse into one current-status row while reviews stay visible", () => {
  const items = [
    makePrOpenedItem(2402, { sequence: 10, sentAt: "2026-12-01T22:00:00.000Z" }),
    makeItem({ messageId: "talk-1", sequence: 11, body: "正在跑 CI" }),
    makePrFactItem(2402, "ci_passed", { sequence: 12, sentAt: "2026-12-01T22:10:00.000Z" }),
    makePrFactItem(2402, "reviewed", { messageId: "review-2402", sequence: 13, body: "LGTM with one follow-up on waitingOn", sentAt: "2026-12-01T22:12:00.000Z" }),
    makePrFactItem(2402, "merged", { sequence: 14, sentAt: "2026-12-01T22:15:00.000Z" }),
    makeReleaseRunItem("Production Release xmatrix-v4.16.1-beta.58 #2402", 46771771194, undefined, { sequence: 15, sentAt: "2026-12-01T22:30:00.000Z" }),
  ];

  const entries = foldCompletedTimeline(items, { lastReadSequence: 20 });
  // 4 lifecycle events for #2402 update in place at #2402's original position (index 0); talk-1 and review-2402 stay visible after it.
  assert.equal(entries.length, 3);
  assert.equal(entries[0].kind, "pr_lifecycle");
  assert.equal(entries[0].id, "fold-pr:lambdalabshq/xmatrix#2402");
  assert.equal(entries[0].status, "released");
  assert.equal(entries[0].statusLabel, "已发布 v4.16.1-beta.58");
  assert.equal(entries[0].collapsed, true);
  assert.equal(entries[0].needsAttention, false);
  assert.equal(entries[0].items.length, 4);
  assert.deepEqual([entries[1].kind, entries[1].item.messageId, entries[2].kind, entries[2].item.messageId], ["item", "talk-1", "item", "review-2402"]);
});

test("PR with failed CI collapses duplicates into one row but stays marked needsAttention (expanded)", () => {
  const entry = foldSinglePr([makePrOpenedItem(2407, { sequence: 1 }), makePrFactItem(2407, "ci_failed", { sequence: 2 })]);
  assert.deepEqual([entry.status, entry.statusLabel, entry.needsAttention, entry.collapsed], ["ci_failed", "CI 失败", true, false]);
});

test("Release train workflow run without PR number folds onto its PR by merge commit SHA", () => {
  const entry = foldSinglePr([
    makePrOpenedItem(2402, { sequence: 1 }),
    makePrFactItem(2402, "merged", {
      sequence: 2, body: "Merged LambdaLabsHQ/xmatrix#2402 at a708f3429d86",
      metadata: {
        xmatrixGitHubPullRequest: {
          event: "merged", repository: "LambdaLabsHQ/xmatrix", number: 2402,
          url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2402", title: "Working cursor",
          mergeCommitSha: "a708f3429d86d3331335cfc826943f1acf42a481",
        },
      },
    }),
    makeReleaseRunItem("Production Release train from a708f34", 46770210583, 4514, { sequence: 3 }),
  ]);
  assert.deepEqual([entry.id, entry.status, entry.items.length], ["fold-pr:lambdalabshq/xmatrix#2402", "released", 3]);
});

test("helpers: extractLeadSentence and isBareReceiptItem handle markdown, mentions, and receipts", () => {
  assert.equal(extractLeadSentence("@claude:7 **看下这个** PR 吧。第二句不显示。", 40), "看下这个 PR 吧。");
  assert.equal(extractLeadSentence("[result] Interrupted @antigravity:1\n实际结论在这里。", 40), "实际结论在这里。");
  const receipt = makeItem({ messageId: "rcpt-1", sequence: 2, senderKind: "system", senderId: "xmatrix", author: "xMatrix", body: "[result] Interrupted @antigravity:1" });
  assert.equal(isBareReceiptItem(receipt), true);
  assert.equal(isBareReceiptItem(makeItem({ body: "普通消息" })), false);
});

test("summarizeChangesSince distinguishes newly added blocks and edited old blocks with a jumpable list", () => {
  const items = [
    makeItem({ messageId: "old-untouched", sequence: 10, body: "很早以前的结论。", sentAt: "2026-12-01T22:00:00.000Z" }),
    makeAgentItem({ messageId: "old-edited", sequence: 20, body: "现状表（已原地更新至 beta.58）。", sentAt: "2026-12-01T22:30:00.000Z", editedAt: T(45, 0) }),
    makeAgentItem({ messageId: "new-1", sequence: 51, author: "antigravity:1", body: "#2407 已合并并触发 hub beta 发布。", sentAt: T(58, 0) }),
    makeItem({ messageId: "new-2", sequence: 52, body: "好，继续。", sentAt: T(59, 0) }),
  ];

  const diff = summarizeChangesSince(items, { lastReadSequence: 50, lastReadAt: T(30, 0) });
  assert.deepEqual(
    [diff.addedCount, diff.editedCount, diff.totalCount, diff.summaryLine],
    [2, 1, 3, "While you were away: 2 new blocks, 1 edited block"],
  );
  assert.equal(diff.blockChangeKindById.get("old-untouched"), undefined);
  assert.equal(diff.blockChangeKindById.get("old-edited"), "edited");
  assert.equal(diff.blockChangeKindById.get("new-1"), "added");
  assert.equal(diff.blockChangeKindById.get("new-2"), "added");
  assert.deepEqual(diff.jumpList.map((e) => [e.kind, e.blockId]), [["edited", "old-edited"], ["added", "new-1"], ["added", "new-2"]]);

  const emptyDiff = summarizeChangesSince(items.slice(0, 1), { lastReadSequence: 50, lastReadAt: T(30, 0) });
  assert.equal(emptyDiff.totalCount, 0);
  assert.equal(emptyDiff.summaryLine, undefined);
});

test("Timeline adapter: applyAutoFoldToTimelineRows respects multi_event PR mode while keeping all prose rows visible", () => {
  const rows = applyAutoFoldToTimelineRows([
    makePrOpenedItem(3043, { sequence: 1 }),
    makePrOpenedItem(2402, { sequence: 2 }),
    makeItem({ messageId: "chat-1", sequence: 3, body: "先看下其他事" }),
    makePrFactItem(2402, "merged", { sequence: 4 }),
    makeItem({ messageId: "q-1", sequence: 5, body: "简短提问" }),
    makeAgentItem({ messageId: "a-1", sequence: 6, replyToMessageId: "q-1", body: "直接结论" }),
  ], {
    lastReadSequence: 20,
    prCollapseMode: "multi_event",
  });

  // Single PR stays native, multi-event PR #2402 updates in place at its original slot (index 1), all prose rows stay untouched.
  assert.equal(rows.length, 5);
  assert.equal(rows[0].autoFold, undefined);
  assert.equal(rows[0].messageId, "activity:pr-3043");
  assert.equal(rows[1].autoFold?.kind, "pr_lifecycle");
  assert.equal(rows[1].autoFold?.ref.number, 2402);
  assert.equal(rows[2].messageId, "chat-1");
  assert.equal(rows[3].messageId, "q-1");
  assert.equal(rows[4].messageId, "a-1");
});

test("PR fact block marks open / CI-passed PRs as pending review (unfinished) until approved or merged", () => {
  const key = prFactKey({ repository: "LambdaLabsHQ/xmatrix", number: 2440 });

  // 1. Opened + CI passed with NO review -> pending_review / pendingReview=true, badge "待评审" (attention).
  const pendingEntry = foldSinglePr([
    makePrOpenedItem(2440, { sequence: 1 }),
    makePrFactItem(2440, "ci_passed", { sequence: 2 }),
  ]);
  assert.equal(pendingEntry.status, "ci_passed");
  assert.equal(pendingEntry.reviewState, "pending_review");
  assert.equal(pendingEntry.pendingReview, true);
  assert.deepEqual(prReviewBadgeCopy(pendingEntry.reviewState), { label: "待评审", tone: "attention" });

  // 2. Changes requested -> changes_requested / pendingReview=true, badge "待修改" (attention); review words stay visible!
  const changesEntries = foldCompletedTimeline([
    makePrOpenedItem(2440, { sequence: 1 }),
    makePrFactItem(2440, "ci_passed", { sequence: 2 }),
    makePrReviewItem(2440, "changes requested", { sequence: 3 }),
  ], { lastReadSequence: 10 });
  assert.equal(changesEntries.length, 2);
  assert.equal(changesEntries[0].kind, "pr_lifecycle");
  assert.equal(changesEntries[0].reviewState, "changes_requested");
  assert.equal(changesEntries[0].pendingReview, true);
  assert.deepEqual(prReviewBadgeCopy(changesEntries[0].reviewState), { label: "待修改", tone: "attention" });
  assert.equal(changesEntries[1].kind, "item");
  assert.equal(changesEntries[1].item.messageId, "app:github:pr:2440:review:changes requested");

  // 3. Approved after changes requested -> approved / pendingReview=false, badge "已批准" (settled).
  const approvedItems = [
    makePrOpenedItem(2440, { sequence: 1 }),
    makePrFactItem(2440, "ci_passed", { sequence: 2 }),
    makePrReviewItem(2440, "changes requested", { sequence: 3 }),
    makePrReviewItem(2440, "reviewed", { sequence: 4, messageId: "rev-comment" }),
    makePrReviewItem(2440, "approved", { sequence: 5 }),
  ];
  assert.equal(collectPrReviewStates(approvedItems).get(key), "approved");
  const approvedEntries = foldCompletedTimeline(approvedItems, { lastReadSequence: 10 });
  const approvedPr = approvedEntries.find((e) => e.kind === "pr_lifecycle");
  assert.equal(approvedPr.reviewState, "approved");
  assert.equal(approvedPr.pendingReview, false);
  assert.deepEqual(prReviewBadgeCopy(approvedPr.reviewState), { label: "已批准", tone: "settled" });

  // 4. Merged or closed -> settled / pendingReview=false, no review badge.
  const mergedEntry = foldSinglePr([
    makePrOpenedItem(2440, { sequence: 1 }),
    makePrFactItem(2440, "ci_passed", { sequence: 2 }),
    makePrFactItem(2440, "merged", { sequence: 3 }),
  ]);
  assert.equal(mergedEntry.reviewState, "settled");
  assert.equal(mergedEntry.pendingReview, false);
  assert.equal(prReviewBadgeCopy(mergedEntry.reviewState), null);
});

test("collectPrReviewStates matches exact normalized GitHub verdicts (dismissed resets, commented preserves, non-exact phrases rejected)", () => {
  const key = prFactKey({ repository: "LambdaLabsHQ/xmatrix", number: 2445 });

  const dismissedSeq = [
    makePrReviewItem(2445, "APPROVED", { sequence: 1, messageId: "rev-1" }),
    makePrReviewItem(2445, "commented", { sequence: 2, messageId: "rev-2" }),
    makePrReviewItem(2445, "reviewed", { sequence: 3, messageId: "rev-3" }),
  ];
  assert.equal(collectPrReviewStates(dismissedSeq).get(key), "approved");

  const afterDismissed = [
    ...dismissedSeq,
    makePrReviewItem(2445, "dismissed", { sequence: 4, messageId: "rev-4" }),
  ];
  assert.equal(collectPrReviewStates(afterDismissed).get(key), "pending_review");

  const crCommented = [
    makePrReviewItem(2445, "CHANGES_REQUESTED", { sequence: 1, messageId: "rev-cr-1" }),
    makePrReviewItem(2445, "commented", { sequence: 2, messageId: "rev-cr-2" }),
  ];
  assert.equal(collectPrReviewStates(crCommented).get(key), "changes_requested");
  assert.equal(
    collectPrReviewStates([
      ...crCommented,
      makePrReviewItem(2445, "DISMISSED", { sequence: 3, messageId: "rev-cr-3" }),
    ]).get(key),
    "pending_review",
  );

  const misleading = [
    makePrReviewItem(2445, "not approved", { sequence: 1, messageId: "rev-neg-1" }),
    makePrReviewItem(2445, "dismissed approval", { sequence: 2, messageId: "rev-neg-2" }),
  ];
  assert.equal(collectPrReviewStates(misleading).get(key), undefined);
  const foldedMisleading = foldCompletedTimeline([
    makePrOpenedItem(2445, { sequence: 1 }),
    makePrFactItem(2445, "ci_passed", { sequence: 2 }),
    ...misleading.map((item, i) => ({ ...item, sequence: 3 + i })),
  ], { lastReadSequence: 10 });
  const prRow = foldedMisleading.find((e) => e.kind === "pr_lifecycle");
  assert.equal(prRow.reviewState, "pending_review");
  assert.equal(prRow.pendingReview, true);
});

test("in-place single PR status block and commit-grouped workflow run block expose reviewState and lifecycle cleanly", () => {
  const prBlock = makeItem({
    messageId: "app:github:pr:lambdalabshq/xmatrix#2499:c1",
    senderKind: "app",
    senderId: "github",
    author: "GitHub",
    sequence: 10,
    body: "[LambdaLabsHQ/xmatrix#2499](https://github.com/LambdaLabsHQ/xmatrix/pull/2499) Live PR · CI 通过 · 待评审\nCI (abc1234): 通过",
    metadata: {
      xmatrixGitHubPullRequest: {
        repository: "LambdaLabsHQ/xmatrix",
        number: 2499,
        url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2499",
        event: "status",
        state: "ci_passed",
        title: "Live PR",
        reviewState: "pending_review",
        latestCi: { sha: "abc1234", state: "passed" },
      },
    },
  });
  const groupBlock = makeItem({
    messageId: "app:github:commit:lambdalabshq/xmatrix@628cb53:c1",
    senderKind: "app",
    senderId: "github",
    author: "GitHub",
    sequence: 11,
    body: "Commit `628cb53`（LambdaLabsHQ/xmatrix）· 已通过",
    metadata: {
      xmatrixGitHubWorkflowRun: {
        kind: "group",
        repository: "LambdaLabsHQ/xmatrix",
        commitSha: "628cb53",
        state: "passed",
        runs: [
          {
            runId: 100,
            name: "Production Release Intent beta hub at 628cb53",
            url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/100",
            status: "passed",
            verdict: "passed",
          },
        ],
      },
    },
  });
  assert.equal(collectPrReviewStates([prBlock]).get("lambdalabshq/xmatrix#2499"), "pending_review");
  const folded = foldCompletedTimeline([prBlock, groupBlock], { lastReadSequence: 20, prCollapseMode: "multi_event" });
  assert.equal(folded.filter((e) => e.kind === "pr_lifecycle").length, 0);
  assert.equal(folded.length, 2);

  const mergedBlock = {
    ...prBlock,
    metadata: {
      xmatrixGitHubPullRequest: {
        ...prBlock.metadata.xmatrixGitHubPullRequest,
        state: "merged",
      },
    },
  };
  assert.equal(collectPrReviewStates([mergedBlock]).get("lambdalabshq/xmatrix#2499"), "settled");
});

test("extractLeadSentence skips summon launch conditions, mention-only lines, and markdown image embeds", () => {
  assert.equal(
    extractLeadSentence(
      "@antigravity machine:build01 model:gemini-4-neon\n![image.png](attachment:1)\n\n这个草稿我还是觉得奇怪，还是在默认往下追加。深度思考一个更合适文档的交互",
      56,
    ),
    "这个草稿我还是觉得奇怪，还是在默认往下追加。",
  );
  assert.equal(
    extractLeadSentence("@claude:7\n帮我查下为什么会自动折叠。", 56),
    "帮我查下为什么会自动折叠。",
  );
  assert.equal(extractLeadSentence("@antigravity", 56), "@antigravity");
  assert.equal(
    extractLeadSentence("See [PR #2496](https://github.com/LambdaLabsHQ/xmatrix/pull/2496) ![img](attachment:1) for details.", 56),
    "See PR #2496 for details.",
  );
  const startedAt = performance.now();
  assert.ok(extractLeadSentence("![".repeat(25_000), 56).length > 0);
  assert.ok(extractLeadSentence("![](".repeat(25_000), 56).length > 0);
  assert.ok(extractLeadSentence("[a](".repeat(25_000), 56).length > 0);
  const elapsedMs = performance.now() - startedAt;
  assert.ok(elapsedMs < 250, `expected linear-time lead extraction, took ${elapsedMs.toFixed(1)}ms`);
});

test("PR fact block with pendingReviews stays marked changes_requested and unfinished until cleared or merged", () => {
  const pending = [
    {
      id: "review:alice",
      kind: "changes_requested",
      actor: "alice",
      summary: "请补全 dismissed 收口逻辑",
    },
    {
      id: "thread:PRRT_1",
      kind: "review_comment",
      actor: "bob",
      summary: "处理空数组边界",
      path: "packages/hub/src/github-fact-block-state.ts",
      line: 142,
    },
  ];
  const prRow = makeItem({
    messageId: "app:github:pr:lambdalabshq/xmatrix#2500:c1",
    senderKind: "app",
    author: "GitHub",
    sequence: 10,
    sentAt: T(0, 0),
    body: "[LambdaLabsHQ/xmatrix#2500](https://github.com/LambdaLabsHQ/xmatrix/pull/2500) Reviews as pending · CI 通过 · 待修改 (2 项待定)",
    metadata: {
      xmatrixGitHubPullRequest: {
        repository: "LambdaLabsHQ/xmatrix",
        number: 2500,
        url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2500",
        event: "status",
        state: "ci_passed",
        title: "Reviews as pending",
        reviewState: "approved",
        pendingReviews: pending,
      },
    },
  });

  const reviewStates = collectPrReviewStates([prRow]);
  assert.equal(reviewStates.get("lambdalabshq/xmatrix#2500"), "changes_requested");
  assert.deepEqual(prReviewBadgeCopy("changes_requested", 2), { label: "待修改 · 2 项待定", tone: "attention" });

  const folded = foldCompletedTimeline([prRow], { lastReadSequence: 20 });
  const prEntry = folded.find((e) => e.kind === "pr_lifecycle");
  assert.ok(prEntry);
  assert.equal(prEntry.reviewState, "changes_requested");
  assert.equal(prEntry.pendingReview, true);
  assert.equal(prEntry.needsAttention, true);
  assert.equal(prEntry.pendingReviews.length, 2);

  const approvedRow = {
    ...prRow,
    metadata: {
      xmatrixGitHubPullRequest: {
        ...prRow.metadata.xmatrixGitHubPullRequest,
        reviewState: "approved",
        pendingReviews: undefined,
        resolvedReviewCount: 2,
      },
    },
  };
  const settledFolded = foldCompletedTimeline([approvedRow], { lastReadSequence: 20 });
  const settledPr = settledFolded.find((e) => e.kind === "pr_lifecycle");
  assert.equal(settledPr.reviewState, "approved");
  assert.equal(settledPr.pendingReview, false);
  assert.equal(settledPr.pendingReviews, undefined);
  assert.equal(settledPr.resolvedReviewCount, 2);
});
