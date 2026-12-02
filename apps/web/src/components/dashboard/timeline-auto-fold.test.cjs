const assert = require("node:assert/strict");
const { test } = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const {
  applyAutoFoldToTimelineRows,
  collectPrReviewStates,
  extractLeadSentence,
  foldCompletedTimeline,
  formatAutoFoldDuration,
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

function makeExecution(overrides = {}) {
  return {
    id: "exec-row-1", channelId: "ch-1", sourceMessageId: "req-1", sourceEntityVersion: 1, sourceBodyHash: "hash",
    runId: "run-1", instanceId: "inst-1", agentName: "claude", channelInstanceId: "7", executionId: "exec-1",
    revision: 1, state: "completed", startedAt: T(0, 2), updatedAt: T(2, 15), finishedAt: T(2, 15), observedAt: T(2, 15),
    runStatus: "idle", finalReply: { messageId: "final-1", committedAt: T(2, 15) },
    ...overrides,
  };
}

function makeCompletedExec(sourceMessageId, finalId, finishedAt = T(1, 0), extra = {}) {
  return makeExecution({ sourceMessageId, finishedAt, updatedAt: finishedAt, finalReply: { messageId: finalId, committedAt: finishedAt }, ...extra });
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

test("Tier 1: completed task folds request + ack + work block + final reply into one line, hiding process items", () => {
  const items = [
    makeItem({ messageId: "req-1", sequence: 10, body: "@claude:7 本频道消息已经非常多，如何收敛结晶？还有细节待补充。", sentAt: T(0, 0) }),
    makeAgentItem({ messageId: "ack-1", sequence: 11, replyToMessageId: "req-1", body: "收到！", sentAt: T(0, 5) }),
    makeWorkItem({ messageId: "work-1", sequence: 12, sentAt: T(0, 40) }),
    makeAgentItem({ messageId: "final-1", sequence: 13, replyToMessageId: "req-1", body: "收敛分两步：做完自动折叠按三层收。\n\n详细说明见下文。", sentAt: T(2, 15) }),
  ];

  const entries = foldCompletedTimeline(items, { executions: [makeExecution()], lastReadSequence: 20 });
  assert.equal(entries.length, 1);
  const [entry] = entries;
  assert.equal(entry.kind, "completed_task");
  assert.equal(entry.id, "fold-task:req-1");
  assert.equal(entry.collapsed, true);
  assert.equal(entry.items.length, 4);
  assert.deepEqual(entry.processItems.map((i) => i.messageId), ["ack-1", "work-1"]);
  assert.equal(entry.summary.requestLead, "本频道消息已经非常多，如何收敛结晶？");
  assert.equal(entry.summary.conclusionLead, "收敛分两步：做完自动折叠按三层收。");
  assert.deepEqual(entry.summary.actors, ["claude:7"]);
  assert.equal(entry.summary.durationLabel, "2m 15s");
  assert.equal(entry.summary.line, "本频道消息已经非常多，如何收敛结晶？ → 收敛分两步：做完自动折叠按三层收。 · claude:7 · 2m 15s");

  // Expanding toggles collapsed=false while keeping the exact same group id and items.
  const expanded = foldCompletedTimeline(items, { executions: [makeExecution()], lastReadSequence: 20, expandedGroupIds: new Set(["fold-task:req-1"]) });
  assert.equal(expanded.length, 1);
  assert.equal(expanded[0].collapsed, false);
});

test("Tier 1 + crystallization: completed task whose conclusion updated a page points to that page section", () => {
  const items = [
    makeItem({ messageId: "req-2", sequence: 1, body: "让 fable 裁决" }),
    makeAgentItem({ messageId: "final-2", sequence: 2, replyToMessageId: "req-2", body: "裁决已下，11 条结论同时写进了设计页「裁决」一节。", sentAt: T(0, 45) }),
  ];
  const pageEditsByMessage = new Map([["final-2", [{ messageId: "final-2", pageId: "page-design-1", title: "从流到结晶", revisions: [{ revision: 25, basedOnRevision: 24 }] }]]]);

  const entries = foldCompletedTimeline(items, {
    executions: [makeCompletedExec("req-2", "final-2", T(0, 45), { startedAt: T(0, 0) })],
    pageEditsByMessage, lastReadSequence: 10,
  });

  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, "completed_task");
  assert.deepEqual(entries[0].summary.pageLink, { pageId: "page-design-1", title: "从流到结晶", section: "裁决" });
  assert.match(entries[0].summary.line, /（见「裁决」）/);
});

test("Tier 2: non-contiguous PR opened, CI, merged, and release events collapse into one current-status row while reviews stay visible", () => {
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

function foldSinglePr(items) {
  const entries = foldCompletedTimeline(items, { lastReadSequence: 10 });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, "pr_lifecycle");
  return entries[0];
}

test("Tier 2: PR with failed CI collapses duplicates into one row but stays marked needsAttention (expanded)", () => {
  const entry = foldSinglePr([makePrOpenedItem(2407, { sequence: 1 }), makePrFactItem(2407, "ci_failed", { sequence: 2 })]);
  assert.deepEqual([entry.status, entry.statusLabel, entry.needsAttention, entry.collapsed], ["ci_failed", "CI 失败", true, false]);
});

test("Tier 3: running, pending approval, open questionnaire, active cursor, open CI, and unread tasks NEVER fold", () => {
  const cursorItems = [
    makeItem({ messageId: "req-cur", sequence: 20, body: "更新设计页" }),
    makeAgentItem({ messageId: "final-cur", sequence: 21, replyToMessageId: "req-cur", body: "已更新完毕。" }),
  ];
  const noFoldCases = [
    // 1. Running execution stays expanded.
    { name: "running", items: [makeItem({ messageId: "req-run", sequence: 1, body: "修一下 CI" }),
      makeAgentItem({ messageId: "ack-run", sequence: 2, author: "antigravity:1", replyToMessageId: "req-run", body: "收到" })],
      opts: { executions: [makeExecution({ sourceMessageId: "req-run", state: "running", finalReply: undefined })], lastReadSequence: 100 } },
    // 2. Unsettled Norn approval card stays expanded.
    { name: "approval", items: [makeItem({ messageId: "req-app", sequence: 10, body: "发布 beta" }),
      makeAgentItem({ messageId: "card-app", sequence: 11, replyToMessageId: "req-app", body: "请确认是否发布",
        metadata: { nornRequest: { ref: "n1", verb: "confirm", holder: "@Daniel", holderUserId: "u1", text: "发布？" } } })],
      opts: { executions: [makeCompletedExec("req-app", "card-app")], lastReadSequence: 100 } },
    // 3. Active working cursor on any block of the task keeps it expanded.
    { name: "active cursor", items: cursorItems,
      opts: { executions: [makeCompletedExec("req-cur", "final-cur")],
        activeWorkingPresence: [{ actor: { kind: "agent", id: "inst-1", name: "claude:7" }, blockId: "final-cur", verb: "editing", since: 1000 }],
        lastReadSequence: 100 } },
    // 4. Unread task (`sequence > lastReadSequence`) stays expanded.
    { name: "unread", items: cursorItems, opts: { executions: [makeCompletedExec("req-cur", "final-cur")], lastReadSequence: 20 } },
  ];
  for (const { name, items, opts } of noFoldCases) {
    assert.equal(foldCompletedTimeline(items, opts).every((e) => e.kind === "item"), true, name);
  }

  // 5. Task referencing an open PR (CI not yet passed/merged) stays expanded.
  const openCiItems = [
    makeItem({ messageId: "req-ci", sequence: 30, body: "开 PR 修复光标" }),
    makePrOpenedItem(2499, { sequence: 31 }),
    makeAgentItem({ messageId: "final-ci", sequence: 32, author: "antigravity:1", replyToMessageId: "req-ci", body: "已开 PR LambdaLabsHQ/xmatrix#2499，等 CI 绿。" }),
  ];
  const openCiEntries = foldCompletedTimeline(openCiItems, { executions: [makeCompletedExec("req-ci", "final-ci")], lastReadSequence: 100 });
  assert.equal(openCiEntries.some((e) => e.kind === "completed_task"), false);
});

test("Simulation: 120-block multi-agent channel with 8 PRs and 20 completed tasks shrinks dramatically while keeping active work expanded", () => {
  const items = [];
  const executions = [];
  let seq = 1;

  // 20 completed tasks (each = 1 request + 1 ack + 1 work + 1 conclusion = 80 blocks).
  for (let t = 1; t <= 20; t += 1) {
    const reqId = `req-${t}`, finId = `fin-${t}`, slot = (t % 3) + 1, inst = `inst-${slot}`;
    const start = new Date(Date.UTC(2026, 11, 1, 20, t, 0)).toISOString();
    const end = new Date(Date.UTC(2026, 11, 1, 20, t + 1, 30)).toISOString();
    items.push(
      makeItem({ messageId: reqId, sequence: seq++, body: `任务 #${t}：实现功能模块 ${t}。`, sentAt: start }),
      makeAgentItem({ messageId: `ack-${t}`, sequence: seq++, senderInstanceId: inst, author: `ag:${slot}`, replyToMessageId: reqId, body: "收到", sentAt: start }),
      makeWorkItem({ messageId: `work-${t}`, sequence: seq++, senderInstanceId: inst, sentAt: start }),
      makeAgentItem({ messageId: finId, sequence: seq++, senderInstanceId: inst, author: `ag:${slot}`, replyToMessageId: reqId, body: `模块 ${t} 已完成并通过测试。`, sentAt: end }),
    );
    executions.push(makeCompletedExec(reqId, finId, end, { id: `ex-${t}`, instanceId: inst, agentName: "antigravity", channelInstanceId: String(slot), startedAt: start }));
  }

  // 8 PRs x 3 lifecycle events each (opened, ci_passed, merged) = 24 blocks.
  for (let p = 1; p <= 8; p += 1) {
    const prNum = 2400 + p;
    items.push(makePrOpenedItem(prNum, { sequence: seq++ }), makePrFactItem(prNum, "ci_passed", { sequence: seq++ }), makePrFactItem(prNum, "merged", { sequence: seq++ }));
  }

  // 1 active unfinished task (2 blocks) + 1 unread message (1 block) = 3 blocks.
  const readWatermark = seq + 1;
  items.push(
    makeItem({ messageId: "req-live", sequence: seq++, body: "正在做的第 21 件事" }),
    makeAgentItem({ messageId: "ack-live", sequence: seq++, senderInstanceId: "inst-live", author: "antigravity:8", replyToMessageId: "req-live", body: "收到，正在走查" }),
    makeItem({ messageId: "unread-msg", sequence: seq++, body: "刚发的未读消息" }),
  );
  executions.push(makeExecution({ id: "ex-live", sourceMessageId: "req-live", instanceId: "inst-live", state: "running", finalReply: undefined }));

  assert.equal(items.length, 107);
  const folded = foldCompletedTimeline(items, { executions, lastReadSequence: readWatermark });
  // 20 completed tasks (20 rows) + 8 PRs (8 rows) + 2 live task items + 1 unread item = 31 rows!
  assert.equal(folded.length, 31);
  assert.equal(folded.filter((e) => e.kind === "completed_task").length, 20);
  assert.equal(folded.filter((e) => e.kind === "pr_lifecycle").length, 8);
  assert.equal(folded.filter((e) => e.kind === "item").length, 3);
});

test("helpers: extractLeadSentence and formatAutoFoldDuration handle markdown, mentions, and boundaries", () => {
  assert.equal(extractLeadSentence("@claude:7 **看下这个** PR 吧。第二句不显示。", 40), "看下这个 PR 吧。");
  assert.equal(extractLeadSentence("[result] Interrupted @antigravity:1\n实际结论在这里。", 40), "实际结论在这里。");
  for (const [ms, expected] of [[12_400, "12s"], [210_000, "3m 30s"], [720_000, "12m"], [3_900_000, "1h 5m"]]) {
    assert.equal(formatAutoFoldDuration(ms), expected);
  }
});

test("P1-9: release train workflow run without PR number folds onto its PR by merge commit SHA", () => {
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

test("P2-11: bare [result] Interrupted receipt folds into its task's processItems instead of sitting exposed in prose", () => {
  const receipt = makeItem({ messageId: "rcpt-1", sequence: 2, senderKind: "system", senderId: "xmatrix", author: "xMatrix", replyToMessageId: "req-r1", body: "[result] Interrupted @antigravity:1", sentAt: T(0, 2) });
  assert.equal(isBareReceiptItem(receipt), true);

  const items = [
    makeItem({ messageId: "req-r1", sequence: 1, body: "先改一下顺序" }),
    receipt,
    makeAgentItem({ messageId: "fin-r1", sequence: 3, replyToMessageId: "req-r1", body: "顺序已调整完毕。", sentAt: T(0, 30) }),
  ];

  const entries = foldCompletedTimeline(items, { executions: [makeCompletedExec("req-r1", "fin-r1", T(0, 30), { startedAt: T(0, 0) })], lastReadSequence: 10 });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, "completed_task");
  assert.deepEqual(entries[0].processItems.map((i) => i.messageId), ["rcpt-1"]);
});

test("P0-3: summarizeChangesSince distinguishes newly added blocks and edited old blocks with a jumpable list", () => {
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

test("Timeline adapter: applyAutoFoldToTimelineRows respects multi_event PR mode, requireExecutionOrProcess, and #2418 documentProvenance", () => {
  // Single PR row stays untouched under multi_event mode; 2+ non-contiguous PR rows collapse.
  const provPrompt = makeItem({ messageId: "prov-q", sequence: 7, body: "修下光标" });
  const rows = applyAutoFoldToTimelineRows([
    makePrOpenedItem(3043, { sequence: 1 }),
    makePrOpenedItem(2402, { sequence: 2 }),
    makeItem({ messageId: "chat-1", sequence: 3, body: "先看下其他事" }),
    makePrFactItem(2402, "merged", { sequence: 4 }),
    makeItem({ messageId: "q-1", sequence: 5, body: "简短提问" }),
    makeAgentItem({ messageId: "a-1", sequence: 6, replyToMessageId: "q-1", body: "直接结论" }),
    makeAgentItem({ messageId: "prov-a", sequence: 8, author: "antigravity:1", documentProvenance: provPrompt, body: "工作光标已修好并验证。", sentAt: T(2, 0) }),
  ], {
    executions: [makeCompletedExec("prov-q", "prov-a", T(2, 0), { startedAt: T(0, 0) })],
    lastReadSequence: 20, prCollapseMode: "multi_event", requireExecutionOrProcess: true,
  });

  // singlePr stays native, multiPr updates in place at its original slot (index 1), simpleQ/simpleA stay untouched, provAnswer folds!
  assert.equal(rows.length, 6);
  assert.equal(rows[0].autoFold, undefined);
  assert.equal(rows[0].messageId, "activity:pr-3043");
  assert.equal(rows[1].autoFold?.kind, "pr_lifecycle");
  assert.equal(rows[1].autoFold?.ref.number, 2402);
  assert.equal(rows[2].messageId, "chat-1");
  assert.equal(rows[3].messageId, "q-1");
  assert.equal(rows[4].messageId, "a-1");
  assert.equal(rows[5].autoFold?.kind, "completed_task");
  assert.equal(rows[5].autoFold?.id, "fold-task:prov-q");
});

test("Agent-initiated execution-backed tasks fold with plain-text initiator prefix, while execution-less Agent chatter stays unfolded", () => {
  // 1. Agent claude:7 delegates to antigravity:1 with execution record -> folds with "claude:7: ..." and actor "antigravity:1".
  const delegatedItems = [
    makeAgentItem({ messageId: "dispatch-1", sequence: 1, senderInstanceId: "inst-claude-7", body: "@antigravity:1 请把跨事折叠模块接进时间线，开 PR 贴号。", sentAt: T(0, 0) }),
    makeAgentItem({ messageId: "dispatch-ack", sequence: 2, senderId: "agent-ag", senderInstanceId: "inst-ag-1", author: "antigravity:1", replyToMessageId: "dispatch-1", body: "收到", sentAt: T(0, 5) }),
    makeAgentItem({ messageId: "dispatch-final", sequence: 3, senderId: "agent-ag", senderInstanceId: "inst-ag-1", author: "antigravity:1", replyToMessageId: "dispatch-1", body: "PR #2427 已开，16/16 E2E 全绿。", sentAt: T(4, 0) }),
  ];
  const delegated = foldCompletedTimeline(delegatedItems, {
    executions: [makeCompletedExec("dispatch-1", "dispatch-final", T(4, 0), { instanceId: "inst-ag-1", agentName: "antigravity", channelInstanceId: "1", startedAt: T(0, 2) })],
    lastReadSequence: 20,
  });
  assert.equal(delegated.length, 1);
  assert.equal(delegated[0].kind, "completed_task");
  assert.equal(delegated[0].id, "fold-task:dispatch-1");
  assert.equal(delegated[0].summary.requestLead, "claude:7: 请把跨事折叠模块接进时间线，开 PR 贴号。");
  assert.deepEqual(delegated[0].summary.actors, ["antigravity:1"]);
  assert.equal(delegated[0].summary.line, "claude:7: 请把跨事折叠模块接进时间线，开 PR 贴号。 → PR #2427 已开，16/16 E2E 全绿。 · antigravity:1 · 4m");

  // 2. Without execution records, Agent-to-Agent replies NEVER fold (fallback stays human-only).
  const fallbackChatter = foldCompletedTimeline(delegatedItems, { lastReadSequence: 20 });
  assert.equal(fallbackChatter.length, 3);
  assert.equal(fallbackChatter.every((e) => e.kind === "item"), true);
});

test("Dual-role message (conclusion of Task A AND root of Task B) belongs to Task B; Task A uses prior substantive reply or stays unfolded", () => {
  // Case A: Task A has an earlier substantive reply (a-mid) before dual-role message (dual-msg).
  // Both Task A (request -> a-mid) and Task B (dual-msg -> b-final) fold cleanly without swallowing dual-msg!
  const withPrior = foldCompletedTimeline([
    makeItem({ messageId: "a-req", sequence: 1, body: "先做第一阶段的走查报告。" }),
    makeAgentItem({ messageId: "a-mid", sequence: 2, senderInstanceId: "inst-claude-7", replyToMessageId: "a-req", body: "第一阶段 11 条卡点已整理完毕。", sentAt: T(1, 0) }),
    makeAgentItem({ messageId: "dual-msg", sequence: 3, senderInstanceId: "inst-claude-7", replyToMessageId: "a-req", body: "@antigravity:8 走查收尾完毕，请接下右栏和工作光标收口 PR。", sentAt: T(2, 0) }),
    makeAgentItem({ messageId: "b-final", sequence: 4, senderInstanceId: "inst-ag-8", author: "antigravity:8", replyToMessageId: "dual-msg", body: "PR #2420 已开并通过全量测试。", sentAt: T(5, 0) }),
  ], {
    executions: [
      makeCompletedExec("a-req", "dual-msg", T(2, 0), { id: "ex-a", instanceId: "inst-claude-7", startedAt: T(0, 1) }),
      makeCompletedExec("dual-msg", "b-final", T(5, 0), { id: "ex-b", instanceId: "inst-ag-8", agentName: "antigravity", channelInstanceId: "8", startedAt: T(2, 1) }),
    ],
    lastReadSequence: 20,
  });
  assert.equal(withPrior.length, 2);
  assert.deepEqual([withPrior[0].kind, withPrior[0].id, withPrior[0].conclusion.messageId], ["completed_task", "fold-task:a-req", "a-mid"]);
  assert.deepEqual(withPrior[0].items.map((i) => i.messageId), ["a-req", "a-mid"]);
  assert.deepEqual([withPrior[1].kind, withPrior[1].id, withPrior[1].request.messageId, withPrior[1].conclusion.messageId], ["completed_task", "fold-task:dual-msg", "dual-msg", "b-final"]);

  // Case B: Task A has NO substantive reply before dual-msg (only an ack) -> Task A stays unfolded, Task B folds!
  const withoutPrior = foldCompletedTimeline([
    makeItem({ messageId: "c-req", sequence: 10, body: "确认一下方案。" }),
    makeAgentItem({ messageId: "c-ack", sequence: 11, senderInstanceId: "inst-claude-7", replyToMessageId: "c-req", body: "收到", sentAt: T(10, 5) }),
    makeAgentItem({ messageId: "dual-only", sequence: 12, senderInstanceId: "inst-claude-7", replyToMessageId: "c-req", body: "@antigravity:1 方案通过，请开始实现跨事折叠。", sentAt: T(11, 0) }),
    makeAgentItem({ messageId: "d-final", sequence: 13, senderInstanceId: "inst-ag-1", author: "antigravity:1", replyToMessageId: "dual-only", body: "已实现并开 PR #2427。", sentAt: T(14, 0) }),
  ], {
    executions: [
      makeCompletedExec("c-req", "dual-only", T(11, 0), { id: "ex-c", instanceId: "inst-claude-7", startedAt: T(10, 1) }),
      makeCompletedExec("dual-only", "d-final", T(14, 0), { id: "ex-d", instanceId: "inst-ag-1", agentName: "antigravity", channelInstanceId: "1", startedAt: T(11, 1) }),
    ],
    lastReadSequence: 20,
  });
  assert.equal(withoutPrior.length, 3);
  assert.deepEqual([withoutPrior[0].kind, withoutPrior[0].item.messageId, withoutPrior[1].kind, withoutPrior[1].item.messageId], ["item", "c-req", "item", "c-ack"]);
  assert.deepEqual([withoutPrior[2].kind, withoutPrior[2].id, withoutPrior[2].conclusion.messageId], ["completed_task", "fold-task:dual-only", "d-final"]);
});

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

test("Tier 3 keeps a task unfolded while its CI-passed PR is still pending review, and folds once approved", () => {
  const baseTask = [
    makeItem({ messageId: "req-rev", sequence: 1, body: "开 PR 显示待评审状态" }),
    makePrOpenedItem(2441, { sequence: 2 }),
    makePrFactItem(2441, "ci_passed", { sequence: 3 }),
    makeItem({
      messageId: "fin-rev",
      sequence: 4,
      senderKind: "agent",
      senderInstanceId: "inst-1",
      author: "antigravity:8",
      replyToMessageId: "req-rev",
      body: "已开 PR LambdaLabsHQ/xmatrix#2441，CI 已绿，等你审。",
    }),
  ];
  const ctx = {
    executions: [makeExecution({
      sourceMessageId: "req-rev",
      finalReply: { messageId: "fin-rev", committedAt: "2026-12-01T23:02:15.000Z" },
    })],
    lastReadSequence: 20,
    prCollapseMode: "multi_event",
  };

  // Still pending review -> task stays unfolded (never folded into completed_task).
  const whilePending = foldCompletedTimeline(baseTask, ctx);
  assert.equal(whilePending.some((e) => e.kind === "completed_task"), false);

  // Changes requested -> still unfolded.
  const whileChangesRequested = foldCompletedTimeline([
    ...baseTask,
    makePrReviewItem(2441, "changes requested", { sequence: 5 }),
  ], ctx);
  assert.equal(whileChangesRequested.some((e) => e.kind === "completed_task"), false);

  // Once approved -> task folds cleanly into completed_task!
  const afterApproved = foldCompletedTimeline([
    ...baseTask,
    makePrReviewItem(2441, "approved", { sequence: 5 }),
  ], ctx);
  assert.equal(afterApproved.some((e) => e.kind === "completed_task"), true);
});

test("collectPrReviewStates matches exact normalized GitHub verdicts (dismissed resets, commented preserves, non-exact phrases rejected)", () => {
  const key = prFactKey({ repository: "LambdaLabsHQ/xmatrix", number: 2445 });

  // 1. approved -> commented keeps approved; dismissed resets to pending_review!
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

  // 2. changes_requested -> commented preserves changes_requested; dismissed resets to pending_review!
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

  // 3. Negated or compound phrases must NEVER be misclassified as approved!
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

test("Abandoned open PR referenced by 5 completed tasks only holds the LATEST task unfolded; earlier 4 fold normally", () => {
  const items = [
    makePrOpenedItem(2450, { sequence: 1 }),
    makePrFactItem(2450, "ci_passed", { sequence: 2 }),
  ];
  const executions = [];
  let seq = 3;
  for (let i = 1; i <= 5; i += 1) {
    const reqId = `ab-req-${i}`;
    const ackId = `ab-ack-${i}`;
    const finId = `ab-fin-${i}`;
    const start = new Date(Date.UTC(2026, 11, 1, 21, i * 2, 0)).toISOString();
    const end = new Date(Date.UTC(2026, 11, 1, 21, i * 2 + 1, 0)).toISOString();
    items.push(
      makeItem({ messageId: reqId, sequence: seq++, body: `第 ${i} 次跟进 LambdaLabsHQ/xmatrix#2450。`, sentAt: start }),
      makeItem({ messageId: ackId, sequence: seq++, senderKind: "agent", senderInstanceId: "inst-1", author: "antigravity:8", replyToMessageId: reqId, body: "收到", sentAt: start }),
      makeItem({ messageId: finId, sequence: seq++, senderKind: "agent", senderInstanceId: "inst-1", author: "antigravity:8", replyToMessageId: reqId, body: `LambdaLabsHQ/xmatrix#2450 第 ${i} 轮检查完成。`, sentAt: end }),
    );
    executions.push(makeExecution({
      id: `ab-exec-${i}`,
      sourceMessageId: reqId,
      startedAt: start,
      finishedAt: end,
      updatedAt: end,
      finalReply: { messageId: finId, committedAt: end },
    }));
  }

  // Raw: 2 PR events + 5*3 task blocks = 17 blocks.
  assert.equal(items.length, 17);
  const folded = foldCompletedTimeline(items, { executions, lastReadSequence: 100 });
  const completedTasks = folded.filter((e) => e.kind === "completed_task");
  const prRows = folded.filter((e) => e.kind === "pr_lifecycle");
  const rawItems = folded.filter((e) => e.kind === "item");

  // Earlier 4 tasks fold; ONLY the 5th (latest) task stays unfolded (3 raw blocks); PR row carries pending_review!
  assert.equal(prRows.length, 1);
  assert.equal(prRows[0].reviewState, "pending_review");
  assert.equal(prRows[0].pendingReview, true);
  assert.deepEqual(completedTasks.map((e) => e.id), ["fold-task:ab-req-1", "fold-task:ab-req-2", "fold-task:ab-req-3", "fold-task:ab-req-4"]);
  assert.deepEqual(rawItems.map((e) => e.item.messageId), ["ab-req-5", "ab-ack-5", "ab-fin-5"]);
  assert.equal(folded.length, 8);

  // Once approved, the 5th task folds too (1 PR + 5 folded tasks + 1 review message = 7 rows).
  const afterApproved = foldCompletedTimeline([
    ...items,
    makePrReviewItem(2450, "approved", { sequence: seq++ }),
  ], { executions, lastReadSequence: 100 });
  assert.equal(afterApproved.filter((e) => e.kind === "completed_task").length, 5);
  assert.equal(afterApproved.length, 7);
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
  // Single-block PR stays a single raw item in multi_event mode (no redundant multi-row collapse).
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

test("keepRecentTailCount: 1 keeps the latest completed task expanded (even before a trailing system event) while folding earlier tasks", () => {
  const t1 = [
    makeItem({
      messageId: "tail-req-1",
      sequence: 1,
      body: "@antigravity machine:build01 model:gemini-4-neon\n![image.png](attachment:1)\n\n第一轮问题。",
      sentAt: T(0, 0),
    }),
    makeWorkItem({ messageId: "tail-work-1", sequence: 2, sentAt: T(1, 0) }),
    makeAgentItem({ messageId: "tail-fin-1", sequence: 3, replyToMessageId: "tail-req-1", body: "第一轮结论。", sentAt: T(2, 0) }),
  ];
  const exec1 = makeCompletedExec("tail-req-1", "tail-fin-1", T(2, 0), { id: "ex-tail-1", startedAt: T(0, 0) });

  // Single-turn channel stays expanded (including when a trailing system event like rename sits after it).
  const singleTurn = foldCompletedTimeline(t1, { executions: [exec1], lastReadSequence: 10, keepRecentTailCount: 1 });
  assert.equal(singleTurn.some((e) => e.kind === "completed_task"), false);

  const singleTurnWithEvent = foldCompletedTimeline(
    [...t1, makeItem({ messageId: "ev-rename", sequence: 4, isEvent: true, body: "Renamed channel", sentAt: T(2, 5) })],
    { executions: [exec1], lastReadSequence: 10, keepRecentTailCount: 1 },
  );
  assert.equal(singleTurnWithEvent.some((e) => e.kind === "completed_task"), false);

  // Once a second turn completes, Turn 1 folds cleanly with the real question while Turn 2 (the latest) stays expanded.
  const t2 = [
    makeItem({ messageId: "tail-req-2", sequence: 5, body: "第二轮追问。", sentAt: T(3, 0) }),
    makeWorkItem({ messageId: "tail-work-2", sequence: 6, sentAt: T(4, 0) }),
    makeAgentItem({ messageId: "tail-fin-2", sequence: 7, replyToMessageId: "tail-req-2", body: "第二轮结论。", sentAt: T(5, 0) }),
  ];
  const exec2 = makeCompletedExec("tail-req-2", "tail-fin-2", T(5, 0), { id: "ex-tail-2", startedAt: T(3, 0) });
  const twoTurns = foldCompletedTimeline([...t1, ...t2], {
    executions: [exec1, exec2],
    lastReadSequence: 10,
    keepRecentTailCount: 1,
  });
  const foldedTasks = twoTurns.filter((e) => e.kind === "completed_task");
  assert.equal(foldedTasks.length, 1);
  assert.equal(foldedTasks[0].id, "fold-task:tail-req-1");
  assert.equal(foldedTasks[0].summary.requestLead, "第一轮问题。");
  assert.equal(twoTurns.some((e) => e.kind === "item" && e.item.messageId === "tail-fin-2"), true);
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

  // Even if stale reviewState says approved, non-empty pendingReviews forces changes_requested.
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

  // Once pendingReviews clear and PR is approved, prEntry settles out of attention.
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

test("Agent broadcast followed only by standby/bare ack never folds into 'Agent: ... -> 收到...' while human requests still fold cleanly", () => {
  const agentSummary = makeAgentItem({
    messageId: "ag-summary",
    sequence: 10,
    senderInstanceId: "inst-ag-9",
    author: "antigravity:9",
    body: "@antigravity:6 @antigravity:1 漂亮，全线收官！\n- 统一块存储已闭环\n- P0 五合一纯实色光标已合入",
    sentAt: T(0, 0),
  });
  const standbyAck = makeAgentItem({
    messageId: "ag-standby",
    sequence: 11,
    senderInstanceId: "inst-ag-6",
    author: "antigravity:6",
    replyToMessageId: "ag-summary",
    body: "收到，工作区已同步到干净 origin/main（0f0291372）待命。",
    sentAt: T(0, 21),
  });
  const agentBroadcastFold = foldCompletedTimeline([agentSummary, standbyAck], {
    executions: [makeCompletedExec("ag-summary", "ag-standby", T(0, 21), { instanceId: "inst-ag-6", agentName: "antigravity", channelInstanceId: "6", startedAt: T(0, 1) })],
    lastReadSequence: 20,
  });
  assert.equal(agentBroadcastFold.some((e) => e.kind === "completed_task"), false);

  // Bare ack ("收到！") as the only finalReply never folds even for a human request.
  const bareAckFold = foldCompletedTimeline(
    [
      makeItem({ messageId: "req-bare", sequence: 20, body: "帮我看一下线上日志", sentAt: T(1, 0) }),
      makeAgentItem({ messageId: "fin-bare", sequence: 21, replyToMessageId: "req-bare", body: "收到！", sentAt: T(1, 5) }),
    ],
    { executions: [makeCompletedExec("req-bare", "fin-bare", T(1, 5), { startedAt: T(1, 1) })], lastReadSequence: 30 },
  );
  assert.equal(bareAckFold.some((e) => e.kind === "completed_task"), false);

  // Human request asking to sync main + Agent status reply DOES fold cleanly.
  const humanSyncFold = foldCompletedTimeline(
    [
      makeItem({ messageId: "req-sync", sequence: 30, body: "同步一下 main 待命", sentAt: T(2, 0) }),
      makeAgentItem({ messageId: "fin-sync", sequence: 31, replyToMessageId: "req-sync", body: "收到，工作区已同步到干净 origin/main（0f0291372）待命。", sentAt: T(2, 10) }),
    ],
    { executions: [makeCompletedExec("req-sync", "fin-sync", T(2, 10), { startedAt: T(2, 1) })], lastReadSequence: 40 },
  );
  assert.equal(humanSyncFold.length, 1);
  assert.equal(humanSyncFold[0].kind, "completed_task");
});

test("keepRecentTailCount skips trailing orphan work, app status slips, and bare 'ok' acks, and image-only requests fall back to '图片'", () => {
  const items = [
    makeItem({
      messageId: "img-only-req",
      sequence: 1,
      body: "![image.png](attachment:1)",
      attachments: [{ id: "att-1", kind: "image", name: "image.png", mimeType: "image/png", size: 1024 }],
      sentAt: T(0, 0),
    }),
    makeWorkItem({ messageId: "img-only-work", sequence: 2, sentAt: T(0, 15) }),
    makeAgentItem({ messageId: "img-only-fin", sequence: 3, replyToMessageId: "img-only-req", body: "截图里是旧版 beta.116。", sentAt: T(0, 30) }),
    makeItem({ messageId: "q-latest", sequence: 4, body: "![image.png](attachment:1)\n\n这也不是纯色也没居中对齐啊", sentAt: T(1, 0) }),
    makeWorkItem({ messageId: "w-latest", sequence: 5, sentAt: T(1, 20) }),
    makeItem({ messageId: "q-followup", sequence: 6, body: "working 状态也没在上面啊", sentAt: T(1, 30) }),
    makeAgentItem({ messageId: "a-latest", sequence: 7, replyToMessageId: "q-latest", body: "你现在看到的还是旧版 web（beta.116）。", sentAt: T(1, 33) }),
    makeWorkItem({ messageId: "w-orphan", sequence: 8, senderInstanceId: "inst-ag-1", author: "antigravity:1", sentAt: T(2, 15) }),
    makeItem({ messageId: "u-ok", sequence: 9, body: "ok", sentAt: T(2, 20) }),
    makeItem({
      messageId: "app:github:commit:1",
      sequence: 10,
      senderKind: "app",
      senderId: "github",
      author: "GitHub",
      body: "Commit f9a2690 · 运行中",
      sentAt: T(3, 0),
    }),
  ];
  const executions = [
    makeCompletedExec("img-only-req", "img-only-fin", T(0, 30), { id: "ex-img", startedAt: T(0, 1) }),
    makeCompletedExec("q-latest", "a-latest", T(1, 33), { id: "ex-latest", startedAt: T(1, 1) }),
  ];

  const folded = foldCompletedTimeline(items, { executions, lastReadSequence: 20, keepRecentTailCount: 1 });
  const foldedTasks = folded.filter((e) => e.kind === "completed_task");
  // Older image-only task folds with clean "图片" lead (never "!image.png").
  assert.equal(foldedTasks.length, 1);
  assert.equal(foldedTasks[0].id, "fold-task:img-only-req");
  assert.equal(foldedTasks[0].summary.requestLead, "图片");
  // Latest Q&A turn (q-latest -> a-latest) stays expanded despite trailing orphan work, "ok", and GitHub status row.
  assert.equal(folded.some((e) => e.kind === "item" && e.item.messageId === "q-latest"), true);
  assert.equal(folded.some((e) => e.kind === "item" && e.item.messageId === "a-latest"), true);
});
