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

function makeItem(overrides) {
  const id = overrides.messageId ?? overrides.id ?? "msg-1";
  return {
    id: `message:${id}`,
    messageId: id,
    channelId: "ch-1",
    sequence: 1,
    author: "Daniel",
    body: "Hello",
    sentAt: "2026-12-01T23:00:00.000Z",
    face: { label: "Daniel", kind: "user" },
    senderKind: "user",
    senderId: "user-daniel",
    ...overrides,
  };
}

function makeExecution(overrides) {
  return {
    id: "exec-row-1",
    channelId: "ch-1",
    sourceMessageId: "req-1",
    sourceEntityVersion: 1,
    sourceBodyHash: "hash",
    runId: "run-1",
    instanceId: "inst-1",
    agentName: "claude",
    channelInstanceId: "7",
    executionId: "exec-1",
    revision: 1,
    state: "completed",
    startedAt: "2026-12-01T23:00:02.000Z",
    updatedAt: "2026-12-01T23:02:15.000Z",
    finishedAt: "2026-12-01T23:02:15.000Z",
    observedAt: "2026-12-01T23:02:15.000Z",
    runStatus: "idle",
    finalReply: { messageId: "final-1", committedAt: "2026-12-01T23:02:15.000Z" },
    ...overrides,
  };
}

function makeWorkItem(overrides) {
  return makeItem({
    senderKind: "agent",
    senderId: "agent-claude",
    senderInstanceId: "inst-1",
    author: "claude:7",
    body: "Worked for 30s",
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work",
        startedAt: "2026-12-01T23:00:10.000Z",
        endedAt: "2026-12-01T23:00:40.000Z",
        steps: [{ tool: "Read", detail: "timeline.tsx", at: "2026-12-01T23:00:12.000Z" }],
      },
    },
    ...overrides,
  });
}

function makePrOpenedItem(number, overrides = {}) {
  return makeItem({
    messageId: `activity:pr-${number}`,
    senderKind: "agent",
    senderId: "agent-ag",
    author: "antigravity:1",
    body: `Opened pull request LambdaLabsHQ/xmatrix#${number}`,
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "pull_request",
        repository: "LambdaLabsHQ/xmatrix",
        number,
        url: `https://github.com/LambdaLabsHQ/xmatrix/pull/${number}`,
      },
    },
    ...overrides,
  });
}

function makePrFactItem(number, event, overrides = {}) {
  return makeItem({
    messageId: `app:github:pr:${number}:${event}`,
    senderKind: "app",
    senderId: "github",
    author: "GitHub",
    body: `PR #${number} ${event}`,
    metadata: {
      xmatrixGitHubPullRequest: {
        event,
        repository: "LambdaLabsHQ/xmatrix",
        number,
        url: `https://github.com/LambdaLabsHQ/xmatrix/pull/${number}`,
        title: `Feature #${number}`,
      },
    },
    ...overrides,
  });
}

function makeReleaseRunItem(name, runId, runNumber, overrides = {}) {
  const url = `https://github.com/LambdaLabsHQ/xmatrix/actions/runs/${runId}`;
  const label = runNumber ? `${name} #${runNumber}` : name;
  return makeItem({
    messageId: `app:github:run:${runId}:ch-1`,
    senderKind: "app",
    senderId: "github",
    author: "GitHub",
    body: `Workflow run [${label}](${url}) in LambdaLabsHQ/xmatrix passed.`,
    metadata: {
      xmatrixGitHubWorkflowRun: {
        kind: "completed",
        verdict: "passed",
        repository: "LambdaLabsHQ/xmatrix",
        run: { name, ...(runNumber ? { runNumber } : {}), url },
      },
    },
    ...overrides,
  });
}

test("Tier 1: completed task folds request + ack + work block + final reply into one line, hiding process items", () => {
  const items = [
    makeItem({
      messageId: "req-1",
      sequence: 10,
      body: "@claude:7 本频道消息已经非常多，如何收敛结晶？还有细节待补充。",
      sentAt: "2026-12-01T23:00:00.000Z",
    }),
    makeItem({
      messageId: "ack-1",
      sequence: 11,
      senderKind: "agent",
      senderId: "agent-claude",
      senderInstanceId: "inst-1",
      author: "claude:7",
      replyToMessageId: "req-1",
      body: "收到！",
      sentAt: "2026-12-01T23:00:05.000Z",
    }),
    makeWorkItem({
      messageId: "work-1",
      sequence: 12,
      sentAt: "2026-12-01T23:00:40.000Z",
    }),
    makeItem({
      messageId: "final-1",
      sequence: 13,
      senderKind: "agent",
      senderId: "agent-claude",
      senderInstanceId: "inst-1",
      author: "claude:7",
      replyToMessageId: "req-1",
      body: "收敛分两步：做完自动折叠按三层收。\n\n详细说明见下文。",
      sentAt: "2026-12-01T23:02:15.000Z",
    }),
  ];

  const entries = foldCompletedTimeline(items, {
    executions: [makeExecution()],
    lastReadSequence: 20,
  });

  assert.equal(entries.length, 1);
  const entry = entries[0];
  assert.equal(entry.kind, "completed_task");
  assert.equal(entry.id, "fold-task:req-1");
  assert.equal(entry.collapsed, true);
  assert.equal(entry.items.length, 4);
  assert.deepEqual(entry.processItems.map((i) => i.messageId), ["ack-1", "work-1"]);
  assert.equal(entry.summary.requestLead, "本频道消息已经非常多，如何收敛结晶？");
  assert.equal(entry.summary.conclusionLead, "收敛分两步：做完自动折叠按三层收。");
  assert.deepEqual(entry.summary.actors, ["claude:7"]);
  assert.equal(entry.summary.durationLabel, "2m 15s");
  assert.equal(
    entry.summary.line,
    "本频道消息已经非常多，如何收敛结晶？ → 收敛分两步：做完自动折叠按三层收。 · claude:7 · 2m 15s",
  );

  // Expanding toggles collapsed=false while keeping the exact same group id and items.
  const expanded = foldCompletedTimeline(items, {
    executions: [makeExecution()],
    lastReadSequence: 20,
    expandedGroupIds: new Set(["fold-task:req-1"]),
  });
  assert.equal(expanded.length, 1);
  assert.equal(expanded[0].collapsed, false);
});

test("Tier 1 + crystallization: completed task whose conclusion updated a page points to that page section", () => {
  const items = [
    makeItem({ messageId: "req-2", sequence: 1, body: "让 fable 裁决" }),
    makeItem({
      messageId: "final-2",
      sequence: 2,
      senderKind: "agent",
      senderInstanceId: "inst-1",
      author: "claude:7",
      replyToMessageId: "req-2",
      body: "裁决已下，11 条结论同时写进了设计页「裁决」一节。",
      sentAt: "2026-12-01T23:00:45.000Z",
    }),
  ];
  const pageEditsByMessage = new Map([
    [
      "final-2",
      [{ messageId: "final-2", pageId: "page-design-1", title: "从流到结晶", revisions: [{ revision: 25, basedOnRevision: 24 }] }],
    ],
  ]);

  const entries = foldCompletedTimeline(items, {
    executions: [makeExecution({
      sourceMessageId: "req-2",
      startedAt: "2026-12-01T23:00:00.000Z",
      finishedAt: "2026-12-01T23:00:45.000Z",
      finalReply: { messageId: "final-2", committedAt: "2026-12-01T23:00:45.000Z" },
    })],
    pageEditsByMessage,
    lastReadSequence: 10,
  });

  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, "completed_task");
  assert.deepEqual(entries[0].summary.pageLink, {
    pageId: "page-design-1",
    title: "从流到结晶",
    section: "裁决",
  });
  assert.match(entries[0].summary.line, /（见「裁决」）/);
});

test("Tier 2: non-contiguous PR opened, CI, merged, and release events collapse into one current-status row while reviews stay visible", () => {
  const items = [
    makePrOpenedItem(2402, { sequence: 10, sentAt: "2026-12-01T22:00:00.000Z" }),
    makeItem({ messageId: "talk-1", sequence: 11, body: "正在跑 CI" }),
    makePrFactItem(2402, "ci_passed", { sequence: 12, sentAt: "2026-12-01T22:10:00.000Z" }),
    makePrFactItem(2402, "reviewed", {
      messageId: "review-2402",
      sequence: 13,
      body: "LGTM with one follow-up on waitingOn",
      sentAt: "2026-12-01T22:12:00.000Z",
    }),
    makePrFactItem(2402, "merged", { sequence: 14, sentAt: "2026-12-01T22:15:00.000Z" }),
    makeReleaseRunItem("Production Release xmatrix-v4.16.1-beta.58 #2402", 46771771194, undefined, {
      sequence: 15,
      sentAt: "2026-12-01T22:30:00.000Z",
    }),
  ];

  const entries = foldCompletedTimeline(items, { lastReadSequence: 20 });
  // 4 lifecycle events for #2402 become 1 row; talk-1 and review-2402 stay visible!
  assert.equal(entries.length, 3);
  assert.equal(entries[0].kind, "item");
  assert.equal(entries[0].item.messageId, "talk-1");
  assert.equal(entries[1].kind, "item");
  assert.equal(entries[1].item.messageId, "review-2402");
  assert.equal(entries[2].kind, "pr_lifecycle");
  assert.equal(entries[2].id, "fold-pr:lambdalabshq/xmatrix#2402");
  assert.equal(entries[2].status, "released");
  assert.equal(entries[2].statusLabel, "已发布 v4.16.1-beta.58");
  assert.equal(entries[2].collapsed, true);
  assert.equal(entries[2].needsAttention, false);
  assert.equal(entries[2].items.length, 4);
});

function foldSinglePr(items) {
  const entries = foldCompletedTimeline(items, { lastReadSequence: 10 });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, "pr_lifecycle");
  return entries[0];
}

test("Tier 2: PR with failed CI collapses duplicates into one row but stays marked needsAttention (expanded)", () => {
  const entry = foldSinglePr([
    makePrOpenedItem(2407, { sequence: 1 }),
    makePrFactItem(2407, "ci_failed", { sequence: 2 }),
  ]);
  assert.equal(entry.status, "ci_failed");
  assert.equal(entry.statusLabel, "CI 失败");
  assert.equal(entry.needsAttention, true);
  assert.equal(entry.collapsed, false);
});

test("Tier 3: running, pending approval, open questionnaire, active cursor, open CI, and unread tasks NEVER fold", () => {
  // 1. Running execution stays expanded.
  const runningItems = [
    makeItem({ messageId: "req-run", sequence: 1, body: "修一下 CI" }),
    makeItem({
      messageId: "ack-run",
      sequence: 2,
      senderKind: "agent",
      senderInstanceId: "inst-1",
      author: "antigravity:1",
      replyToMessageId: "req-run",
      body: "收到",
    }),
  ];
  const runningEntries = foldCompletedTimeline(runningItems, {
    executions: [makeExecution({ sourceMessageId: "req-run", state: "running", finalReply: undefined })],
    lastReadSequence: 100,
  });
  assert.equal(runningEntries.every((e) => e.kind === "item"), true);

  // 2. Unsettled Norn approval card stays expanded.
  const approvalItems = [
    makeItem({ messageId: "req-app", sequence: 10, body: "发布 beta" }),
    makeItem({
      messageId: "card-app",
      sequence: 11,
      senderKind: "agent",
      senderInstanceId: "inst-1",
      author: "claude:7",
      replyToMessageId: "req-app",
      body: "请确认是否发布",
      metadata: { nornRequest: { ref: "n1", verb: "confirm", holder: "@Daniel", holderUserId: "u1", text: "发布？" } },
    }),
  ];
  const approvalEntries = foldCompletedTimeline(approvalItems, {
    executions: [makeExecution({
      sourceMessageId: "req-app",
      finalReply: { messageId: "card-app", committedAt: "2026-12-01T23:01:00.000Z" },
    })],
    lastReadSequence: 100,
  });
  assert.equal(approvalEntries.every((e) => e.kind === "item"), true);

  // 3. Active working cursor on any block of the task keeps it expanded.
  const cursorItems = [
    makeItem({ messageId: "req-cur", sequence: 20, body: "更新设计页" }),
    makeItem({
      messageId: "final-cur",
      sequence: 21,
      senderKind: "agent",
      senderInstanceId: "inst-1",
      author: "claude:7",
      replyToMessageId: "req-cur",
      body: "已更新完毕。",
    }),
  ];
  const cursorEntries = foldCompletedTimeline(cursorItems, {
    executions: [makeExecution({
      sourceMessageId: "req-cur",
      finalReply: { messageId: "final-cur", committedAt: "2026-12-01T23:01:00.000Z" },
    })],
    activeWorkingPresence: [{
      actor: { kind: "agent", id: "inst-1", name: "claude:7" },
      blockId: "final-cur",
      verb: "editing",
      since: 1000,
    }],
    lastReadSequence: 100,
  });
  assert.equal(cursorEntries.every((e) => e.kind === "item"), true);

  // 4. Unread task (`sequence > lastReadSequence`) stays expanded.
  const unreadEntries = foldCompletedTimeline(cursorItems, {
    executions: [makeExecution({
      sourceMessageId: "req-cur",
      finalReply: { messageId: "final-cur", committedAt: "2026-12-01T23:01:00.000Z" },
    })],
    lastReadSequence: 20, // sequence 21 is unread!
  });
  assert.equal(unreadEntries.every((e) => e.kind === "item"), true);

  // 5. Task referencing an open PR (CI not yet passed/merged) stays expanded.
  const openCiItems = [
    makeItem({ messageId: "req-ci", sequence: 30, body: "开 PR 修复光标" }),
    makePrOpenedItem(2499, { sequence: 31 }),
    makeItem({
      messageId: "final-ci",
      sequence: 32,
      senderKind: "agent",
      senderInstanceId: "inst-1",
      author: "antigravity:1",
      replyToMessageId: "req-ci",
      body: "已开 PR LambdaLabsHQ/xmatrix#2499，等 CI 绿。",
    }),
  ];
  const openCiEntries = foldCompletedTimeline(openCiItems, {
    executions: [makeExecution({
      sourceMessageId: "req-ci",
      finalReply: { messageId: "final-ci", committedAt: "2026-12-01T23:01:00.000Z" },
    })],
    lastReadSequence: 100,
  });
  assert.equal(openCiEntries.some((e) => e.kind === "completed_task"), false);
});

test("Simulation: 120-block multi-agent channel with 8 PRs and 20 completed tasks shrinks dramatically while keeping active work expanded", () => {
  const items = [];
  const executions = [];
  let seq = 1;

  // 20 completed tasks (each = 1 request + 1 ack + 1 work + 1 conclusion = 80 blocks).
  for (let t = 1; t <= 20; t += 1) {
    const reqId = `req-${t}`;
    const ackId = `ack-${t}`;
    const workId = `work-${t}`;
    const finId = `fin-${t}`;
    const inst = `inst-${(t % 3) + 1}`;
    const start = new Date(Date.UTC(2026, 11, 1, 20, t, 0)).toISOString();
    const end = new Date(Date.UTC(2026, 11, 1, 20, t + 1, 30)).toISOString();
    items.push(
      makeItem({ messageId: reqId, sequence: seq++, body: `任务 #${t}：实现功能模块 ${t}。`, sentAt: start }),
      makeItem({ messageId: ackId, sequence: seq++, senderKind: "agent", senderInstanceId: inst, author: `ag:${(t % 3) + 1}`, replyToMessageId: reqId, body: "收到", sentAt: start }),
      makeWorkItem({ messageId: workId, sequence: seq++, senderInstanceId: inst, sentAt: start }),
      makeItem({ messageId: finId, sequence: seq++, senderKind: "agent", senderInstanceId: inst, author: `ag:${(t % 3) + 1}`, replyToMessageId: reqId, body: `模块 ${t} 已完成并通过测试。`, sentAt: end }),
    );
    executions.push(makeExecution({
      id: `ex-${t}`,
      sourceMessageId: reqId,
      instanceId: inst,
      agentName: "antigravity",
      channelInstanceId: String((t % 3) + 1),
      startedAt: start,
      finishedAt: end,
      updatedAt: end,
      finalReply: { messageId: finId, committedAt: end },
    }));
  }

  // 8 PRs x 3 lifecycle events each (opened, ci_passed, merged) = 24 blocks.
  for (let p = 1; p <= 8; p += 1) {
    const prNum = 2400 + p;
    items.push(
      makePrOpenedItem(prNum, { sequence: seq++ }),
      makePrFactItem(prNum, "ci_passed", { sequence: seq++ }),
      makePrFactItem(prNum, "merged", { sequence: seq++ }),
    );
  }

  // 1 active unfinished task (2 blocks) + 1 unread message (1 block) = 3 blocks.
  const readWatermark = seq + 1;
  items.push(
    makeItem({ messageId: "req-live", sequence: seq++, body: "正在做的第 21 件事" }),
    makeItem({ messageId: "ack-live", sequence: seq++, senderKind: "agent", senderInstanceId: "inst-live", author: "antigravity:8", replyToMessageId: "req-live", body: "收到，正在走查" }),
    makeItem({ messageId: "unread-msg", sequence: seq++, body: "刚发的未读消息" }),
  );
  executions.push(makeExecution({
    id: "ex-live",
    sourceMessageId: "req-live",
    instanceId: "inst-live",
    state: "running",
    finalReply: undefined,
  }));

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
  assert.equal(formatAutoFoldDuration(12_400), "12s");
  assert.equal(formatAutoFoldDuration(210_000), "3m 30s");
  assert.equal(formatAutoFoldDuration(720_000), "12m");
  assert.equal(formatAutoFoldDuration(3_900_000), "1h 5m");
});

test("P1-9: release train workflow run without PR number folds onto its PR by merge commit SHA", () => {
  const items = [
    makePrOpenedItem(2402, { sequence: 1 }),
    makePrFactItem(2402, "merged", {
      sequence: 2,
      body: "Merged LambdaLabsHQ/xmatrix#2402 at a708f3429d86",
      metadata: {
        xmatrixGitHubPullRequest: {
          event: "merged",
          repository: "LambdaLabsHQ/xmatrix",
          number: 2402,
          url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2402",
          title: "Working cursor",
          mergeCommitSha: "a708f3429d86d3331335cfc826943f1acf42a481",
        },
      },
    }),
    makeReleaseRunItem("Production Release train from a708f34", 46770210583, 4514, { sequence: 3 }),
  ];

  const entry = foldSinglePr(items);
  assert.equal(entry.id, "fold-pr:lambdalabshq/xmatrix#2402");
  assert.equal(entry.status, "released");
  assert.equal(entry.items.length, 3);
});

test("P2-11: bare [result] Interrupted receipt folds into its task's processItems instead of sitting exposed in prose", () => {
  const receipt = makeItem({
    messageId: "rcpt-1",
    sequence: 2,
    senderKind: "system",
    senderId: "xmatrix",
    author: "xMatrix",
    replyToMessageId: "req-r1",
    body: "[result] Interrupted @antigravity:1",
    sentAt: "2026-12-01T23:00:02.000Z",
  });
  assert.equal(isBareReceiptItem(receipt), true);

  const items = [
    makeItem({ messageId: "req-r1", sequence: 1, body: "先改一下顺序" }),
    receipt,
    makeItem({
      messageId: "fin-r1",
      sequence: 3,
      senderKind: "agent",
      senderInstanceId: "inst-1",
      author: "claude:7",
      replyToMessageId: "req-r1",
      body: "顺序已调整完毕。",
      sentAt: "2026-12-01T23:00:30.000Z",
    }),
  ];

  const entries = foldCompletedTimeline(items, {
    executions: [makeExecution({
      sourceMessageId: "req-r1",
      startedAt: "2026-12-01T23:00:00.000Z",
      finishedAt: "2026-12-01T23:00:30.000Z",
      finalReply: { messageId: "fin-r1", committedAt: "2026-12-01T23:00:30.000Z" },
    })],
    lastReadSequence: 10,
  });

  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, "completed_task");
  assert.deepEqual(entries[0].processItems.map((i) => i.messageId), ["rcpt-1"]);
});

test("P0-3: summarizeChangesSince distinguishes newly added blocks and edited old blocks with a jumpable list", () => {
  const items = [
    makeItem({
      messageId: "old-untouched",
      sequence: 10,
      body: "很早以前的结论。",
      sentAt: "2026-12-01T22:00:00.000Z",
    }),
    makeItem({
      messageId: "old-edited",
      sequence: 20,
      senderKind: "agent",
      author: "claude:7",
      body: "现状表（已原地更新至 beta.58）。",
      sentAt: "2026-12-01T22:30:00.000Z",
      editedAt: "2026-12-01T23:45:00.000Z",
    }),
    makeItem({
      messageId: "new-1",
      sequence: 51,
      senderKind: "agent",
      author: "antigravity:1",
      body: "#2407 已合并并触发 hub beta 发布。",
      sentAt: "2026-12-01T23:58:00.000Z",
    }),
    makeItem({
      messageId: "new-2",
      sequence: 52,
      senderKind: "user",
      author: "Daniel",
      body: "好，继续。",
      sentAt: "2026-12-01T23:59:00.000Z",
    }),
  ];

  const diff = summarizeChangesSince(items, {
    lastReadSequence: 50,
    lastReadAt: "2026-12-01T23:30:00.000Z",
  });

  assert.equal(diff.addedCount, 2);
  assert.equal(diff.editedCount, 1);
  assert.equal(diff.totalCount, 3);
  assert.equal(diff.summaryLine, "你离开后：新增 2 块，改动 1 块");
  assert.equal(diff.blockChangeKindById.get("old-untouched"), undefined);
  assert.equal(diff.blockChangeKindById.get("old-edited"), "edited");
  assert.equal(diff.blockChangeKindById.get("new-1"), "added");
  assert.equal(diff.blockChangeKindById.get("new-2"), "added");
  assert.deepEqual(diff.jumpList.map((entry) => [entry.kind, entry.blockId]), [
    ["edited", "old-edited"],
    ["added", "new-1"],
    ["added", "new-2"],
  ]);

  const emptyDiff = summarizeChangesSince(items.slice(0, 1), {
    lastReadSequence: 50,
    lastReadAt: "2026-12-01T23:30:00.000Z",
  });
  assert.equal(emptyDiff.totalCount, 0);
  assert.equal(emptyDiff.summaryLine, undefined);
});

test("Timeline adapter: applyAutoFoldToTimelineRows respects multi_event PR mode, requireExecutionOrProcess, and #2418 documentProvenance", () => {
  // Single PR row stays untouched under multi_event mode; 2+ non-contiguous PR rows collapse.
  const singlePr = makePrOpenedItem(3043, { sequence: 1 });
  const multiPrOpen = makePrOpenedItem(2402, { sequence: 2 });
  const chat = makeItem({ messageId: "chat-1", sequence: 3, body: "先看下其他事" });
  const multiPrMerged = makePrFactItem(2402, "merged", { sequence: 4 });
  const simpleQ = makeItem({ messageId: "q-1", sequence: 5, body: "简短提问" });
  const simpleA = makeItem({
    messageId: "a-1",
    sequence: 6,
    senderKind: "agent",
    senderInstanceId: "inst-1",
    author: "claude:7",
    replyToMessageId: "q-1",
    body: "直接结论",
  });
  const provPrompt = makeItem({ messageId: "prov-q", sequence: 7, body: "修下光标" });
  const provAnswer = makeItem({
    messageId: "prov-a",
    sequence: 8,
    senderKind: "agent",
    senderInstanceId: "inst-1",
    author: "antigravity:1",
    documentProvenance: provPrompt,
    body: "工作光标已修好并验证。",
    sentAt: "2026-12-01T23:02:00.000Z",
  });

  const rows = applyAutoFoldToTimelineRows(
    [singlePr, multiPrOpen, chat, multiPrMerged, simpleQ, simpleA, provAnswer],
    {
      executions: [makeExecution({
        sourceMessageId: "prov-q",
        startedAt: "2026-12-01T23:00:00.000Z",
        finishedAt: "2026-12-01T23:02:00.000Z",
        finalReply: { messageId: "prov-a", committedAt: "2026-12-01T23:02:00.000Z" },
      })],
      lastReadSequence: 20,
      prCollapseMode: "multi_event",
      requireExecutionOrProcess: true,
    },
  );

  // singlePr stays native, multiPr collapses into 1 row, simpleQ/simpleA stay untouched, provAnswer folds!
  assert.equal(rows.length, 6);
  assert.equal(rows[0].autoFold, undefined);
  assert.equal(rows[0].messageId, "activity:pr-3043");
  assert.equal(rows[1].messageId, "chat-1");
  assert.equal(rows[2].autoFold?.kind, "pr_lifecycle");
  assert.equal(rows[2].autoFold?.ref.number, 2402);
  assert.equal(rows[3].messageId, "q-1");
  assert.equal(rows[4].messageId, "a-1");
  assert.equal(rows[5].autoFold?.kind, "completed_task");
  assert.equal(rows[5].autoFold?.id, "fold-task:prov-q");
});

test("Agent-initiated execution-backed tasks fold with plain-text initiator prefix, while execution-less Agent chatter stays unfolded", () => {
  // 1. Agent claude:7 delegates to antigravity:1 with execution record -> folds with "claude:7: ..." and actor "antigravity:1".
  const delegatedItems = [
    makeItem({
      messageId: "dispatch-1",
      sequence: 1,
      senderKind: "agent",
      senderId: "agent-claude",
      senderInstanceId: "inst-claude-7",
      author: "claude:7",
      body: "@antigravity:1 请把跨事折叠模块接进时间线，开 PR 贴号。",
      sentAt: "2026-12-01T23:00:00.000Z",
    }),
    makeItem({
      messageId: "dispatch-ack",
      sequence: 2,
      senderKind: "agent",
      senderId: "agent-ag",
      senderInstanceId: "inst-ag-1",
      author: "antigravity:1",
      replyToMessageId: "dispatch-1",
      body: "收到",
      sentAt: "2026-12-01T23:00:05.000Z",
    }),
    makeItem({
      messageId: "dispatch-final",
      sequence: 3,
      senderKind: "agent",
      senderId: "agent-ag",
      senderInstanceId: "inst-ag-1",
      author: "antigravity:1",
      replyToMessageId: "dispatch-1",
      body: "PR #2427 已开，16/16 E2E 全绿。",
      sentAt: "2026-12-01T23:04:00.000Z",
    }),
  ];
  const delegated = foldCompletedTimeline(delegatedItems, {
    executions: [makeExecution({
      sourceMessageId: "dispatch-1",
      instanceId: "inst-ag-1",
      agentName: "antigravity",
      channelInstanceId: "1",
      startedAt: "2026-12-01T23:00:02.000Z",
      finishedAt: "2026-12-01T23:04:00.000Z",
      finalReply: { messageId: "dispatch-final", committedAt: "2026-12-01T23:04:00.000Z" },
    })],
    lastReadSequence: 20,
  });
  assert.equal(delegated.length, 1);
  assert.equal(delegated[0].kind, "completed_task");
  assert.equal(delegated[0].id, "fold-task:dispatch-1");
  assert.equal(delegated[0].summary.requestLead, "claude:7: 请把跨事折叠模块接进时间线，开 PR 贴号。");
  assert.deepEqual(delegated[0].summary.actors, ["antigravity:1"]);
  assert.equal(
    delegated[0].summary.line,
    "claude:7: 请把跨事折叠模块接进时间线，开 PR 贴号。 → PR #2427 已开，16/16 E2E 全绿。 · antigravity:1 · 4m",
  );

  // 2. Without execution records, Agent-to-Agent replies NEVER fold (fallback stays human-only).
  const fallbackChatter = foldCompletedTimeline(delegatedItems, { lastReadSequence: 20 });
  assert.equal(fallbackChatter.length, 3);
  assert.equal(fallbackChatter.every((e) => e.kind === "item"), true);
});

test("Dual-role message (conclusion of Task A AND root of Task B) belongs to Task B; Task A uses prior substantive reply or stays unfolded", () => {
  // Case A: Task A has an earlier substantive reply (a-mid) before dual-role message (dual-msg).
  // Both Task A (request -> a-mid) and Task B (dual-msg -> b-final) fold cleanly without swallowing dual-msg!
  const withPriorItems = [
    makeItem({ messageId: "a-req", sequence: 1, body: "先做第一阶段的走查报告。" }),
    makeItem({
      messageId: "a-mid",
      sequence: 2,
      senderKind: "agent",
      senderInstanceId: "inst-claude-7",
      author: "claude:7",
      replyToMessageId: "a-req",
      body: "第一阶段 11 条卡点已整理完毕。",
      sentAt: "2026-12-01T23:01:00.000Z",
    }),
    makeItem({
      messageId: "dual-msg",
      sequence: 3,
      senderKind: "agent",
      senderInstanceId: "inst-claude-7",
      author: "claude:7",
      replyToMessageId: "a-req",
      body: "@antigravity:8 走查收尾完毕，请接下右栏和工作光标收口 PR。",
      sentAt: "2026-12-01T23:02:00.000Z",
    }),
    makeItem({
      messageId: "b-final",
      sequence: 4,
      senderKind: "agent",
      senderInstanceId: "inst-ag-8",
      author: "antigravity:8",
      replyToMessageId: "dual-msg",
      body: "PR #2420 已开并通过全量测试。",
      sentAt: "2026-12-01T23:05:00.000Z",
    }),
  ];
  const withPrior = foldCompletedTimeline(withPriorItems, {
    executions: [
      makeExecution({
        id: "ex-a",
        sourceMessageId: "a-req",
        instanceId: "inst-claude-7",
        agentName: "claude",
        channelInstanceId: "7",
        startedAt: "2026-12-01T23:00:01.000Z",
        finishedAt: "2026-12-01T23:02:00.000Z",
        finalReply: { messageId: "dual-msg", committedAt: "2026-12-01T23:02:00.000Z" },
      }),
      makeExecution({
        id: "ex-b",
        sourceMessageId: "dual-msg",
        instanceId: "inst-ag-8",
        agentName: "antigravity",
        channelInstanceId: "8",
        startedAt: "2026-12-01T23:02:01.000Z",
        finishedAt: "2026-12-01T23:05:00.000Z",
        finalReply: { messageId: "b-final", committedAt: "2026-12-01T23:05:00.000Z" },
      }),
    ],
    lastReadSequence: 20,
  });
  assert.equal(withPrior.length, 2);
  assert.equal(withPrior[0].kind, "completed_task");
  assert.equal(withPrior[0].id, "fold-task:a-req");
  assert.equal(withPrior[0].conclusion.messageId, "a-mid");
  assert.deepEqual(withPrior[0].items.map((i) => i.messageId), ["a-req", "a-mid"]);
  assert.equal(withPrior[1].kind, "completed_task");
  assert.equal(withPrior[1].id, "fold-task:dual-msg");
  assert.equal(withPrior[1].request.messageId, "dual-msg");
  assert.equal(withPrior[1].conclusion.messageId, "b-final");

  // Case B: Task A has NO substantive reply before dual-msg (only an ack) -> Task A stays unfolded, Task B folds!
  const withoutPriorItems = [
    makeItem({ messageId: "c-req", sequence: 10, body: "确认一下方案。" }),
    makeItem({
      messageId: "c-ack",
      sequence: 11,
      senderKind: "agent",
      senderInstanceId: "inst-claude-7",
      author: "claude:7",
      replyToMessageId: "c-req",
      body: "收到",
      sentAt: "2026-12-01T23:10:05.000Z",
    }),
    makeItem({
      messageId: "dual-only",
      sequence: 12,
      senderKind: "agent",
      senderInstanceId: "inst-claude-7",
      author: "claude:7",
      replyToMessageId: "c-req",
      body: "@antigravity:1 方案通过，请开始实现跨事折叠。",
      sentAt: "2026-12-01T23:11:00.000Z",
    }),
    makeItem({
      messageId: "d-final",
      sequence: 13,
      senderKind: "agent",
      senderInstanceId: "inst-ag-1",
      author: "antigravity:1",
      replyToMessageId: "dual-only",
      body: "已实现并开 PR #2427。",
      sentAt: "2026-12-01T23:14:00.000Z",
    }),
  ];
  const withoutPrior = foldCompletedTimeline(withoutPriorItems, {
    executions: [
      makeExecution({
        id: "ex-c",
        sourceMessageId: "c-req",
        instanceId: "inst-claude-7",
        agentName: "claude",
        channelInstanceId: "7",
        startedAt: "2026-12-01T23:10:01.000Z",
        finishedAt: "2026-12-01T23:11:00.000Z",
        finalReply: { messageId: "dual-only", committedAt: "2026-12-01T23:11:00.000Z" },
      }),
      makeExecution({
        id: "ex-d",
        sourceMessageId: "dual-only",
        instanceId: "inst-ag-1",
        agentName: "antigravity",
        channelInstanceId: "1",
        startedAt: "2026-12-01T23:11:01.000Z",
        finishedAt: "2026-12-01T23:14:00.000Z",
        finalReply: { messageId: "d-final", committedAt: "2026-12-01T23:14:00.000Z" },
      }),
    ],
    lastReadSequence: 20,
  });
  assert.equal(withoutPrior.length, 3);
  assert.equal(withoutPrior[0].kind, "item");
  assert.equal(withoutPrior[0].item.messageId, "c-req");
  assert.equal(withoutPrior[1].kind, "item");
  assert.equal(withoutPrior[1].item.messageId, "c-ack");
  assert.equal(withoutPrior[2].kind, "completed_task");
  assert.equal(withoutPrior[2].id, "fold-task:dual-only");
  assert.equal(withoutPrior[2].conclusion.messageId, "d-final");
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
