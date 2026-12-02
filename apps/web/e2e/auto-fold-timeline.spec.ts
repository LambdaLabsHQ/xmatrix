import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_SPACE,
  E2E_USER_SENDER,
  fixtureJson,
  installWorkspaceStubs,
  openGeneralChannelWithHistory,
  routeHumanSocket,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 22, minute)).toISOString();

const claude = {
  kind: "agent" as const,
  identityId: "agent:claude",
  agentId: "agent:claude",
  agentName: "claude",
  label: "claude:7",
  instanceId: "inst-claude-7",
  userId: "e2e-user",
  email: "",
};

const githubApp = {
  kind: "app" as const,
  identityId: "app:github",
  label: "GitHub",
  userId: "app:github",
  email: "",
};

const systemSender = {
  kind: "system" as const,
  identityId: "system:xmatrix",
  label: "xMatrix",
  userId: "system:xmatrix",
  email: "",
};

type ExecutionQueryFixture = { sourceMessageId: string; [key: string]: unknown };

async function installHubFaithfulExecutionQuery(
  page: Parameters<typeof installWorkspaceStubs>[0],
  executions: ExecutionQueryFixture[],
  options?: { delayMs?: number },
) {
  const delayMs = options?.delayMs ?? 0;
  await page.addInitScript(
    ({ allExecs, responseDelayMs }) => {
      const origFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        if (url.includes("/agent-launches/query")) {
          const bodyText = typeof init?.body === "string" ? init.body : "";
          const parsed = bodyText ? JSON.parse(bodyText) : {};
          const reqIds = new Set<string>(parsed.sourceMessageIds ?? []);
          const matched = allExecs.filter((e: { sourceMessageId: string }) => reqIds.has(e.sourceMessageId));
          const win = window as unknown as { __invQueryCount?: number };
          win.__invQueryCount = (win.__invQueryCount ?? 0) + 1;
          if (responseDelayMs > 0) {
            await new Promise((r) => setTimeout(r, responseDelayMs));
          }
          return new Response(JSON.stringify({ launches: [], executions: matched, nextCursor: null }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return origFetch(input, init);
      };
    },
    { allExecs: executions, responseDelayMs: delayMs },
  );
}

test("completed tasks, non-contiguous PR lifecycles, bare receipts, and changes-since banner work end-to-end", async ({ page }) => {
  const messages = [
    // Task 1 (completed & read, seq 1..5): has ack + [result] Interrupted receipt + work + final reply -> folds into 1 line!
    {
      messageId: "task-1-req",
      channelId: "channel-general",
      sequence: 1,
      from: E2E_USER_SENDER,
      body: "@claude:7 本频道消息太多，如何收敛结晶？",
      sentAt: at(0),
    },
    {
      messageId: "task-1-ack",
      channelId: "channel-general",
      sequence: 2,
      from: claude,
      replyToMessageId: "task-1-req",
      body: "收到！",
      sentAt: at(1),
    },
    {
      messageId: "task-1-rcpt",
      channelId: "channel-general",
      sequence: 3,
      from: systemSender,
      replyToMessageId: "task-1-req",
      body: "[result] Interrupted @antigravity:1",
      sentAt: at(1),
    },
    {
      messageId: "task-1-work",
      channelId: "channel-general",
      sequence: 4,
      from: claude,
      body: "Worked for 30s",
      sentAt: at(2),
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "work",
          startedAt: at(1),
          endedAt: at(2),
          steps: [{ tool: "Read", detail: "timeline.tsx", at: at(1) }],
        },
      },
    },
    {
      messageId: "task-1-final",
      channelId: "channel-general",
      sequence: 5,
      from: claude,
      replyToMessageId: "task-1-req",
      body: "收敛按三层自动折叠：一件事一行、一个 PR 一行、未完保持展开。",
      sentAt: at(3),
    },
    // Non-contiguous PR #2402 events (opened at seq 6, edited old block at seq 7, merged at seq 8, release train by SHA at seq 9).
    {
      messageId: "activity:pr-2402",
      channelId: "channel-general",
      sequence: 6,
      from: claude,
      body: "Opened pull request LambdaLabsHQ/xmatrix#2402",
      sentAt: at(4),
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "pull_request",
          repository: "LambdaLabsHQ/xmatrix",
          number: 2402,
          url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2402",
        },
      },
    },
    // Old block (seq 7 <= readSequence 10) that was EDITED after reader left (editedAt > seq 10 sentAt).
    {
      messageId: "old-status-block",
      channelId: "channel-general",
      sequence: 7,
      from: claude,
      body: "现状表（已原地更新至 beta.61）。",
      sentAt: at(5),
      editedAt: at(35),
    },
    {
      messageId: "app:github:pr:2402:merged",
      channelId: "channel-general",
      sequence: 8,
      from: githubApp,
      body: "Merged LambdaLabsHQ/xmatrix#2402 at a708f3429d86",
      sentAt: at(6),
      metadata: {
        xmatrixGitHubPullRequest: {
          event: "merged",
          repository: "LambdaLabsHQ/xmatrix",
          number: 2402,
          url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2402",
          title: "Document working cursor",
          mergeCommitSha: "a708f3429d86d3331335cfc826943f1acf42a481",
        },
      },
    },
    {
      messageId: "app:github:run:46770210583:channel-general",
      channelId: "channel-general",
      sequence: 9,
      from: githubApp,
      body: "Workflow run [Production Release train from a708f34 #4514](https://github.com/LambdaLabsHQ/xmatrix/actions/runs/46770210583) in LambdaLabsHQ/xmatrix passed.",
      sentAt: at(7),
      metadata: {
        xmatrixGitHubWorkflowRun: {
          kind: "completed",
          verdict: "passed",
          repository: "LambdaLabsHQ/xmatrix",
          run: {
            name: "Production Release train from a708f34",
            runNumber: 4514,
            url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/46770210583",
          },
        },
      },
    },
    // Last read message before viewer left (seq 10, at minute 10).
    {
      messageId: "watermark-msg",
      channelId: "channel-general",
      sequence: 10,
      from: E2E_USER_SENDER,
      body: "我去开个会，30 分钟后回来。",
      sentAt: at(10),
    },
    // Unread new task (seq 11..12 > readSequence 10): MUST stay expanded and count as added!
    {
      messageId: "new-msg-1",
      channelId: "channel-general",
      sequence: 11,
      from: claude,
      body: "你离开期间 #2407 已合并并上线 beta.61。",
      sentAt: at(32),
    },
    {
      messageId: "new-msg-2",
      channelId: "channel-general",
      sequence: 12,
      from: claude,
      body: "跨事折叠模块也已经就绪。",
      sentAt: at(34),
    },
  ];

  await openGeneralChannelWithHistory(
    page,
    {
      ...E2E_CHANNEL,
      messageCount: messages.length,
      lastMessageSequence: messages.length,
      readSequence: 10,
      updatedAt: at(35),
    },
    messages,
  );

  // 1. Completed task folded into 1 line, hiding "收到！" and "[result] Interrupted".
  const taskFold = page.getByTestId("completed-task-fold");
  await expect(taskFold).toHaveCount(1);
  await expect(taskFold).toHaveAttribute("data-auto-fold-collapsed", "true");
  await expect(taskFold).toContainText("本频道消息太多，如何收敛结晶？");
  await expect(taskFold).toContainText("收敛按三层自动折叠");
  await expect(page.getByText("[result] Interrupted @antigravity:1")).toHaveCount(0);

  // Clicking expands the task revealing process ack & receipt; clicking again folds it back.
  await taskFold.getByTestId("completed-task-fold-toggle").click();
  await expect(taskFold).toHaveAttribute("data-auto-fold-collapsed", "false");
  await expect(page.getByText("[result] Interrupted @antigravity:1")).toBeVisible();
  await taskFold.getByTestId("completed-task-fold-toggle").click();
  await expect(taskFold).toHaveAttribute("data-auto-fold-collapsed", "true");

  // 2. Non-contiguous PR #2402 events (including release train matched by merge commit SHA) collapsed into 1 row!
  const prFold = page.getByTestId("pr-lifecycle-fold");
  await expect(prFold).toHaveCount(1);
  await expect(prFold).toHaveAttribute("data-pr-status", "released");
  await expect(prFold).toHaveAttribute("data-pr-review-state", "settled");
  await expect(prFold).not.toHaveAttribute("data-pr-unfinished");
  await expect(prFold.getByTestId("pr-pending-review-badge")).toHaveCount(0);
  await expect(prFold).toContainText("#2402");
  await expect(prFold).toContainText("已发布");
  await expect(prFold).toContainText("3 条事件");

  // 3. Top "what changed while you were away" banner (2 added + 1 edited old block), zero overlap with scroll area.
  const banner = page.getByTestId("changes-since-banner");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("While you were away: 2 new blocks, 1 edited block");

  // Verify the banner sits strictly above the scrollable timeline (never overlaps prose).
  const bannerBox = await banner.boundingBox();
  const timelineBox = await page.locator(".app-message-timeline").boundingBox();
  expect(bannerBox).not.toBeNull();
  expect(timelineBox).not.toBeNull();
  expect(bannerBox!.y + bannerBox!.height).toBeLessThanOrEqual(timelineBox!.y + 1);

  // Open jumpable list and verify edited old block + added new blocks are listed and jumpable.
  await banner.getByTestId("changes-since-toggle").click();
  const list = banner.getByTestId("changes-since-list");
  await expect(list).toBeVisible();
  await expect(list.getByTestId("changes-since-jump-old-status-block")).toContainText("Edited");
  await expect(list.getByTestId("changes-since-jump-new-msg-1")).toContainText("New");

  // Clicking the jump item closes the dropdown and scrolls to the edited old block.
  await list.getByTestId("changes-since-jump-old-status-block").click();
  await expect(list).toHaveCount(0);
  await expect(page.locator('[data-testid="block-change-badge"][data-block-change-kind="edited"]')).toBeVisible();
  await expect(page.locator('[data-testid="block-change-badge"][data-block-change-kind="added"]')).toHaveCount(2);
});

test("PR fact blocks show pending review as unfinished across multi-event rows and single-event slips", async ({ page }) => {
  const prUrl = (n: number) => `https://github.com/LambdaLabsHQ/xmatrix/pull/${n}`;
  const prOpened = (seq: number, n: number) => ({
    messageId: `activity:pr-${n}`,
    channelId: "channel-general",
    sequence: seq,
    from: claude,
    body: `Opened pull request LambdaLabsHQ/xmatrix#${n}`,
    sentAt: at(seq),
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: { kind: "pull_request", repository: "LambdaLabsHQ/xmatrix", number: n, url: prUrl(n) },
    },
  });
  const prFact = (seq: number, n: number, fact: Record<string, unknown>, body: string, idSuffix: string) => ({
    messageId: `app:github:pr:${n}:${idSuffix}`,
    channelId: "channel-general",
    sequence: seq,
    from: githubApp,
    body,
    sentAt: at(seq),
    metadata: {
      xmatrixGitHubPullRequest: { repository: "LambdaLabsHQ/xmatrix", number: n, url: prUrl(n), ...fact },
    },
  });
  const talk = (seq: number, body: string) => ({
    messageId: `sep-${seq}`,
    channelId: "channel-general",
    sequence: seq,
    from: E2E_USER_SENDER,
    body,
    sentAt: at(seq),
  });

  const messages = [
    // PR #2441: opened + CI passed, no review -> multi-event PrLifecycleFoldRow with unfinished "待评审".
    prOpened(1, 2441),
    talk(2, "先看下一条"),
    prFact(3, 2441, { event: "ci_passed", sha: "111aaaa" }, "CI passed on LambdaLabsHQ/xmatrix#2441", "ci"),
    // PR #2442: opened + CI passed + changes requested -> unfinished "待修改", review words visible.
    prOpened(4, 2442),
    talk(5, "再看 #2442"),
    prFact(6, 2442, { event: "ci_passed", sha: "222bbbb" }, "CI passed on LambdaLabsHQ/xmatrix#2442", "ci"),
    prFact(
      7,
      2442,
      { event: "reviewed", actor: "Daniel", verdict: "changes requested", words: "请补上单测。" },
      "Daniel requested changes on #2442",
      "rev-cr",
    ),
    // PR #2443: opened + CI passed + approved -> review settled "已批准" (not unfinished).
    prOpened(8, 2443),
    talk(9, "再看 #2443"),
    prFact(10, 2443, { event: "ci_passed", sha: "333cccc" }, "CI passed on LambdaLabsHQ/xmatrix#2443", "ci"),
    prFact(
      11,
      2443,
      { event: "reviewed", actor: "Daniel", verdict: "approved", words: "可以合。" },
      "Daniel approved #2443",
      "rev-ok",
    ),
    // PR #2444: single-event open PR -> native PullRequestSlip with unfinished "待评审".
    talk(12, "还有一个刚开的 PR"),
    prOpened(13, 2444),
  ];

  await openGeneralChannelWithHistory(
    page,
    {
      ...E2E_CHANNEL,
      messageCount: messages.length,
      lastMessageSequence: messages.length,
      readSequence: messages.length,
      updatedAt: at(13),
    },
    messages,
  );

  // #2441: CI passed, pending review -> unfinished + brass "待评审" badge.
  const pr2441 = page.locator('[data-testid="pr-lifecycle-fold"][data-auto-fold-id="fold-pr:lambdalabshq/xmatrix#2441"]');
  await expect(pr2441).toHaveAttribute("data-pr-status", "ci_passed");
  await expect(pr2441).toHaveAttribute("data-pr-review-state", "pending_review");
  await expect(pr2441).toHaveAttribute("data-pr-unfinished", "true");
  await expect(pr2441.getByTestId("pr-pending-review-badge")).toHaveText("待评审");
  await expect(pr2441.getByTestId("pr-pending-review-badge")).toHaveClass(/app-status-chip-attention/);

  // #2442: changes requested -> unfinished + brass "待修改" badge, review words stay visible.
  const pr2442 = page.locator('[data-testid="pr-lifecycle-fold"][data-auto-fold-id="fold-pr:lambdalabshq/xmatrix#2442"]');
  await expect(pr2442).toHaveAttribute("data-pr-review-state", "changes_requested");
  await expect(pr2442).toHaveAttribute("data-pr-unfinished", "true");
  await expect(pr2442.getByTestId("pr-pending-review-badge")).toHaveText("待修改");
  await expect(page.getByText("请补上单测。")).toBeVisible();

  // #2443: approved -> settled "已批准" badge (not unfinished).
  const pr2443 = page.locator('[data-testid="pr-lifecycle-fold"][data-auto-fold-id="fold-pr:lambdalabshq/xmatrix#2443"]');
  await expect(pr2443).toHaveAttribute("data-pr-review-state", "approved");
  await expect(pr2443).not.toHaveAttribute("data-pr-unfinished");
  await expect(pr2443.getByTestId("pr-pending-review-badge")).toHaveText("已批准");
  await expect(pr2443.getByTestId("pr-pending-review-badge")).not.toHaveClass(/app-status-chip-attention/);

  // #2444: single-event PullRequestSlip -> unfinished + brass "待评审" badge.
  const pr2444 = page.locator('[data-pull-request="#2444"]');
  await expect(pr2444).toHaveAttribute("data-pr-review-state", "pending_review");
  await expect(pr2444).toHaveAttribute("data-pr-unfinished", "true");
  await expect(pr2444.getByTestId("pr-pending-review-badge")).toHaveText("待评审");
  await expect(pr2444.getByTestId("pr-pending-review-badge")).toHaveClass(/app-status-chip-attention/);
});

test("execution-backed Agent->Agent folds and dual-role messages stay stable under Hub-filtered invocation queries", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const ts = (minute: number) => new Date(Date.UTC(2026, 11, 2, 1, minute)).toISOString();
  const makeAgent = (name: string, label: string, instanceId: string, channelInstanceId: string) => ({
    kind: "agent" as const,
    identityId: `agent:${name}`,
    agentId: `agent:${name}`,
    agentName: name,
    label,
    instanceId,
    channelInstanceId,
    userId: "e2e-user",
    email: "",
  });
  const claude7 = makeAgent("claude", "claude:7", "inst-claude-7", "7");
  const ag1 = makeAgent("antigravity", "antigravity:1", "inst-ag-1", "1");
  const ag2 = makeAgent("antigravity", "antigravity:2", "inst-ag-2", "2");
  const ag6 = makeAgent("antigravity", "antigravity:6", "inst-ag-6", "6");
  const ag8 = makeAgent("antigravity", "antigravity:8", "inst-ag-8", "8");

  const makeExecution = (
    id: string,
    sourceMessageId: string,
    target: ReturnType<typeof makeAgent>,
    state: "completed" | "running",
    startedMin: number,
    finishedMin?: number,
    finalReplyMessageId?: string,
  ) => ({
    id,
    channelId: "channel-general",
    sourceMessageId,
    sourceEntityVersion: 1,
    sourceBodyHash: `hash-${sourceMessageId}`,
    runId: `run-${id}`,
    instanceId: target.instanceId,
    agentName: target.agentName,
    channelInstanceId: target.channelInstanceId,
    executionId: `exec-${id}`,
    revision: 1,
    state,
    startedAt: ts(startedMin),
    updatedAt: ts(finishedMin ?? startedMin),
    ...(finishedMin !== undefined ? { finishedAt: ts(finishedMin) } : {}),
    observedAt: ts(finishedMin ?? startedMin),
    runStatus: state === "completed" ? "idle" : "running",
    ...(finalReplyMessageId
      ? { finalReply: { messageId: finalReplyMessageId, committedAt: ts(finishedMin ?? startedMin) } }
      : {}),
  });

  let seq = 0;
  const next = (messageId: string, from: unknown, minute: number, body: string, extra: Record<string, unknown> = {}) => ({
    messageId,
    channelId: "channel-general",
    sequence: ++seq,
    from,
    body,
    sentAt: ts(minute),
    ...extra,
  });

  const messages = [
    // Task 1: Agent claude:7 -> antigravity:1 (completed, 5 blocks -> 1 line)
    next("t1-src", claude7, 0, "@antigravity:1 请实现文档内实时工作光标并合并 beta。"),
    next("t1-ack", ag1, 1, "收到！", { replyToMessageId: "t1-src" }),
    next("t1-rcpt", systemSender, 1, "[result] Interrupted @antigravity:1", { replyToMessageId: "t1-src" }),
    next("t1-work", ag1, 12, "Worked for 11m", {
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: { kind: "work", startedAt: ts(1), endedAt: ts(12), steps: [{ tool: "Edit", detail: "working-cursor.tsx", at: ts(5) }] },
      },
    }),
    next("t1-fin", ag1, 18, "PR #2402 已合并并上线 beta.58。", { replyToMessageId: "t1-src" }),

    // PR #2398 events 1 & 2
    next("activity:pr-2398-open", ag8, 19, "Opened pull request LambdaLabsHQ/xmatrix#2398", {
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: { kind: "pull_request", repository: "LambdaLabsHQ/xmatrix", number: 2398, url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2398" },
      },
    }),
    next("app:github:follow:2398", githubApp, 19, "Following [LambdaLabsHQ/xmatrix#2398](https://github.com/LambdaLabsHQ/xmatrix/pull/2398).", {
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixGitHubPullRequest: { event: "subscribed", repository: "LambdaLabsHQ/xmatrix", number: 2398, url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2398", title: "Right-rail Agents panel" },
      },
    }),

    // Task 2: Agent claude:7 -> antigravity:6 (completed, 4 blocks -> 1 line)
    next("t2-src", claude7, 20, "@antigravity:6 请把桌面末尾草稿块移入 Virtuoso footer 并开 PR。"),
    next("t2-ack", ag6, 21, "收到", { replyToMessageId: "t2-src" }),
    next("t2-work", ag6, 26, "Worked for 4m", {
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: { kind: "work", startedAt: ts(22), endedAt: ts(26), steps: [{ tool: "Edit", detail: "workspace-message-timeline.tsx", at: ts(23) }] },
      },
    }),
    next("t2-fin", ag6, 30, "PR #2418 已合入 main（42aed948b）并上线 beta.71。", { replyToMessageId: "t2-src" }),

    // PR #2398 event 3 & living status table edited after watermark
    next("app:github:ci:2398:fail", githubApp, 31, "CI failed on [LambdaLabsHQ/xmatrix#2398](https://github.com/LambdaLabsHQ/xmatrix/pull/2398) at 3dd5004.", {
      metadata: { xmatrixGitHubPullRequest: { event: "ci_failed", repository: "LambdaLabsHQ/xmatrix", number: 2398, url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2398", sha: "3dd5004" } },
    }),
    next("status-table", claude7, 32, "现状表（已原地更新至 beta.78，跨事折叠与手机审批卡均已上线）。", { editedAt: ts(80) }),

    // Task 3: Agent claude:7 -> antigravity:2 (completed, 3 blocks -> 1 line)
    next("t3-src", claude7, 33, "@antigravity:2 请清理底部遗留 Agent 胶囊和 97 条死 CSS。"),
    next("t3-ack", ag2, 34, "收到", { replyToMessageId: "t3-src" }),
    next("t3-fin", ag2, 41, "PR #2408 净删约 1800 行，已随 beta.62 上线。", { replyToMessageId: "t3-src" }),

    // PR #2398 events 4, 5, 6 (CI passed, merged at 90c886c, release train from 90c886c)
    next("app:github:ci:2398:pass", githubApp, 42, "CI passed on [LambdaLabsHQ/xmatrix#2398](https://github.com/LambdaLabsHQ/xmatrix/pull/2398) at 196f34d.", {
      metadata: { xmatrixGitHubPullRequest: { event: "ci_passed", repository: "LambdaLabsHQ/xmatrix", number: 2398, url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2398", sha: "196f34d" } },
    }),
    next("app:github:pr:2398:merged", githubApp, 43, "Merged [LambdaLabsHQ/xmatrix#2398](https://github.com/LambdaLabsHQ/xmatrix/pull/2398) at 90c886c.", {
      metadata: { xmatrixGitHubPullRequest: { event: "merged", repository: "LambdaLabsHQ/xmatrix", number: 2398, url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2398", title: "Right-rail Agents panel", mergeCommitSha: "90c886c" } },
    }),
    next("app:github:run:46765975668:channel-general", githubApp, 44, "Workflow run [Production Release train from 90c886c #4509](https://github.com/LambdaLabsHQ/xmatrix/actions/runs/46765975668) in LambdaLabsHQ/xmatrix passed.", {
      metadata: { xmatrixGitHubWorkflowRun: { kind: "completed", verdict: "passed", repository: "LambdaLabsHQ/xmatrix", run: { name: "Production Release train from 90c886c", number: 4509, url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/46765975668" } } },
    }),

    // Task 4A + dual-role t4-dual (WITH prior substantive reply t4a-mid) + Task 4B -> BOTH fold cleanly!
    next("t4a-req", E2E_USER_SENDER, 45, "走查报告出来后逐条裁决并派给各线。"),
    next("t4a-mid", claude7, 46, "已将 11 条卡点逐条归因并写入设计页「模拟用户走查的结论」。", { replyToMessageId: "t4a-req" }),
    next("t4-dual", claude7, 47, "@antigravity:8 走查收尾完毕，请接下右栏和工作光标收口 PR。", { replyToMessageId: "t4a-req" }),
    next("t4b-ack", ag8, 48, "收到", { replyToMessageId: "t4-dual" }),
    next("t4b-fin", ag8, 56, "PR #2420 已合入 main（8b5c3d903）并上线 beta.72。", { replyToMessageId: "t4-dual" }),

    // Task 5A + dual-role t5-dual (WITHOUT prior substantive reply) + Task 5B -> 5A stays unfolded, 5B folds!
    next("t5a-req", E2E_USER_SENDER, 57, "批准一下手机审批卡收口方案。"),
    next("t5a-ack", claude7, 58, "收到", { replyToMessageId: "t5a-req" }),
    next("t5-dual", claude7, 59, "@antigravity:8 方案通过，请直接做手机审批卡收起与 sheet PR。", { replyToMessageId: "t5a-req" }),
    next("t5b-fin", ag8, 65, "PR #2432 已随 beta.78 上线，390 宽正文可读高度 69.7%。", { replyToMessageId: "t5-dual" }),

    // Task 6: Agent claude:7 -> antigravity:6 RUNNING (unread + inProgress work -> stays unfolded!)
    next("t6-src", claude7, 78, "@antigravity:6 请排查 hub (1/8) 里的 Timed out waiting for beta spawn 竞态。"),
    next("t6-ack", ag6, 79, "收到，正在复现 page program keyed branches 的 spawn 竞态。", { replyToMessageId: "t6-src" }),
    next("t6-work", ag6, 82, "Working for 3m", {
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: { kind: "work", startedAt: ts(79), endedAt: ts(82), inProgress: true, steps: [{ tool: "Bash", detail: "node --test page-program.test.mjs", at: ts(80) }] },
      },
    }),
  ];

  const executions = [
    makeExecution("e1", "t1-src", ag1, "completed", 0, 18, "t1-fin"),
    makeExecution("e2", "t2-src", ag6, "completed", 20, 30, "t2-fin"),
    makeExecution("e3", "t3-src", ag2, "completed", 33, 41, "t3-fin"),
    makeExecution("e4a", "t4a-req", claude7, "completed", 45, 47, "t4-dual"),
    makeExecution("e4b", "t4-dual", ag8, "completed", 47, 56, "t4b-fin"),
    makeExecution("e5a", "t5a-req", claude7, "completed", 57, 59, "t5-dual"),
    makeExecution("e5b", "t5-dual", ag8, "completed", 59, 65, "t5b-fin"),
    makeExecution("e6", "t6-src", ag6, "running", 78),
  ];

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{
      ...E2E_CHANNEL,
      messageCount: messages.length,
      lastMessageSequence: messages.length,
      readSequence: 28,
      updatedAt: ts(82),
    }],
  });
  await fixtureJson(page, "exec-audit-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages,
    hasMore: false,
  });
  const humanSocket = await routeHumanSocket(page, () => {});

  // Hub-faithful filtering on POST /agent-launches/query: only answer executions whose sourceMessageId was requested.
  await installHubFaithfulExecutionQuery(page, executions);

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });

  await expect(page.getByTestId("changes-since-banner")).toContainText("While you were away: 2 new blocks, 1 edited block");
  await expect(page.getByTestId("completed-task-fold")).toHaveCount(6);
  await expect(page.getByTestId("pr-lifecycle-fold")).toHaveCount(1);

  await expect(page.locator('[data-auto-fold-id="fold-task:t1-src"]')).toContainText("claude:7: 请实现文档内实时工作光标并合并 beta。");
  await expect(page.locator('[data-auto-fold-id="fold-task:t2-src"]')).toContainText("claude:7: 请把桌面末尾草稿块移入 Virtuoso footer 并开 PR。");
  await expect(page.locator('[data-auto-fold-id="fold-task:t3-src"]')).toContainText("claude:7: 请清理底部遗留 Agent 胶囊和 97 条死 CSS。");
  await expect(page.locator('[data-auto-fold-id="fold-task:t4a-req"]')).toContainText("已将 11 条卡点逐条归因");
  await expect(page.locator('[data-auto-fold-id="fold-task:t4-dual"]')).toContainText("claude:7: 走查收尾完毕，请接下右栏和工作光标收口 PR。");
  await expect(page.locator('[data-auto-fold-id="fold-task:t5-dual"]')).toContainText("claude:7: 方案通过，请直接做手机审批卡收起与 sheet PR。");
  await expect(page.getByText("批准一下手机审批卡收口方案。")).toBeVisible();
  await expect(page.getByText("请排查 hub (1/8) 里的 Timed out waiting for beta spawn 竞态。")).toBeVisible();
  await expect(page.getByText("收到，正在复现 page program keyed branches 的 spawn 竞态。")).toBeVisible();
  await expect(page.locator("[data-timeline-row-id]")).toHaveCount(12);

  // Scroll to top and back to bottom: folded Agent->Agent tasks & dual-role folds must never oscillate or unfold.
  const scroller = page.locator(".app-message-timeline");
  await scroller.evaluate((el) => { el.scrollTop = 0; });
  await expect(page.getByTestId("completed-task-fold")).toHaveCount(6);
  await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await expect(page.getByTestId("completed-task-fold")).toHaveCount(6);
  await expect(page.locator("[data-timeline-row-id]")).toHaveCount(12);

  if (process.env.AUTO_FOLD_AUDIT_SCREENSHOT) {
    await page.screenshot({ path: process.env.AUTO_FOLD_AUDIT_SCREENSHOT });
  }

  // Re-waking an already-folded task via live working_presence must immediately unfold it,
  // and returning to idle must cleanly re-fold it without losing retained executions.
  await expect.poll(() => humanSocket.connections()).toBeGreaterThan(0);
  humanSocket.send({
    type: "working_presence",
    channelId: "channel-general",
    record: {
      actor: { kind: "agent", id: ag1.instanceId, name: ag1.label },
      blockId: "t1-fin",
      verb: "editing",
      object: "PR #2402",
      since: Date.now() - 5_000,
    },
  });
  await expect(page.locator('[data-auto-fold-id="fold-task:t1-src"]')).toHaveCount(0);
  await expect(page.getByTestId("completed-task-fold")).toHaveCount(5);
  await expect(page.getByText("PR #2402 已合并并上线 beta.58。")).toBeVisible();

  humanSocket.send({
    type: "working_presence",
    channelId: "channel-general",
    record: {
      actor: { kind: "agent", id: ag1.instanceId, name: ag1.label },
      blockId: "t1-fin",
      verb: "idle",
      since: Date.now(),
    },
  });
  await expect(page.locator('[data-auto-fold-id="fold-task:t1-src"]')).toHaveCount(1);
  await expect(page.getByTestId("completed-task-fold")).toHaveCount(6);
  await expect(page.locator("[data-timeline-row-id]")).toHaveCount(12);
});

test("long channel with tall completed tasks folds in one batch without cascading queries or scroll lock", async ({ page }) => {
  const ag2 = {
    kind: "agent" as const,
    identityId: "agent:antigravity",
    agentId: "agent:antigravity",
    agentName: "antigravity",
    channelInstanceId: "2",
    label: "antigravity:2",
    instanceId: "inst-ag-2",
    userId: "e2e-user",
    email: "",
  };
  const messages: Record<string, unknown>[] = [];
  const executions: Record<string, unknown>[] = [];
  let seq = 0;

  for (let i = 1; i <= 26; i += 1) {
    const reqId = `long-${i}-req`;
    const workId = `long-${i}-work`;
    const ansId = `long-${i}-ans`;
    const reqSeq = ++seq;
    const workSeq = ++seq;
    const ansSeq = ++seq;
    messages.push(
      {
        messageId: reqId,
        channelId: "channel-general",
        sequence: reqSeq,
        from: E2E_USER_SENDER,
        body: `@antigravity:2 Task ${i} prompt`,
        sentAt: at(reqSeq),
      },
      {
        messageId: workId,
        channelId: "channel-general",
        sequence: workSeq,
        from: ag2,
        body: "Worked for 1m 20s",
        sentAt: at(workSeq),
        metadata: {
          xmatrixProvenance: "activity",
          xmatrixActivity: {
            kind: "work",
            startedAt: at(reqSeq),
            endedAt: at(workSeq),
            steps: [{ tool: "Read", detail: `file-${i}.ts`, at: at(reqSeq) }],
          },
        },
      },
      {
        messageId: ansId,
        channelId: "channel-general",
        sequence: ansSeq,
        from: ag2,
        replyToMessageId: reqId,
        body: i <= 20
          ? Array.from({ length: 30 }, (_, k) => `- Section ${k + 1}: Long status notes for task ${i}.`).join("\n\n")
          : `Final concise answer for task ${i}.`,
        sentAt: at(ansSeq),
      },
    );
    executions.push({
      id: `exec-long-${i}`,
      channelId: "channel-general",
      sourceMessageId: reqId,
      sourceEntityVersion: 1,
      sourceBodyHash: `hash-${reqId}`,
      runId: `run-long-${i}`,
      instanceId: ag2.instanceId,
      agentName: ag2.agentName,
      channelInstanceId: ag2.channelInstanceId,
      executionId: `exec-long-${i}`,
      revision: 1,
      state: "completed",
      startedAt: at(reqSeq),
      updatedAt: at(ansSeq),
      finishedAt: at(ansSeq),
      observedAt: at(ansSeq),
      runStatus: "idle",
      finalReply: { messageId: ansId, committedAt: at(ansSeq) },
    });
  }

  let queryCount = 0;
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{
      ...E2E_CHANNEL,
      messageCount: messages.length,
      lastMessageSequence: messages.length,
      readSequence: messages.length,
      updatedAt: at(seq + 1),
    }],
  });
  await fixtureJson(page, "long-fold-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages,
    hasMore: false,
  });
  await installHubFaithfulExecutionQuery(page, executions, { delayMs: 80 });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("completed-task-fold").first()).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(".app-message-timeline-opening-tail")).toHaveCount(0, { timeout: 5_000 });

  // All 26 trailing invocation sources must resolve in a tiny bounded number of queries (never a 19-query cascade).
  queryCount = await page.evaluate(() => (window as unknown as { __invQueryCount?: number }).__invQueryCount ?? 0);
  expect(queryCount).toBeLessThanOrEqual(3);

  const beforeWheel = await page.evaluate(() => {
    const root = document.querySelector(".app-message-timeline") as HTMLElement | null;
    const tail = document.querySelector('[data-testid="document-tail-slot"]') as HTMLElement | null;
    const rootRect = root?.getBoundingClientRect();
    const tailRect = tail?.getBoundingClientRect();
    return {
      scrollTop: root?.scrollTop ?? -1,
      whiteGapBelowTail: rootRect && tailRect ? rootRect.bottom - tailRect.bottom : -1,
    };
  });
  expect(beforeWheel.scrollTop).toBeGreaterThan(200);
  expect(beforeWheel.whiteGapBelowTail).toBeLessThan(80);

  // First wheel-up gesture must move scrollTop immediately without locking or triggering new queries.
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, -240);
  await page.waitForTimeout(250);
  const afterWheel = await page.evaluate(() => {
    const root = document.querySelector(".app-message-timeline") as HTMLElement | null;
    return {
      scrollTop: root?.scrollTop ?? -1,
      queryCount: (window as unknown as { __invQueryCount?: number }).__invQueryCount ?? 0,
    };
  });
  expect(afterWheel.scrollTop).toBeLessThan(beforeWheel.scrollTop - 100);
  expect(afterWheel.queryCount).toBe(queryCount);
});

test("single-turn completed channel stays expanded, and earlier folded turns strip summon conditions and align with document inset", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const ag1 = {
    kind: "agent" as const,
    identityId: "agent:antigravity",
    agentId: "agent:antigravity",
    agentName: "antigravity",
    channelInstanceId: "1",
    label: "antigravity:1",
    instanceId: "inst-ag-1",
    userId: "e2e-user",
    email: "",
  };
  const turn1Messages = [
    {
      messageId: "only-req-1",
      channelId: "channel-general",
      sequence: 1,
      from: E2E_USER_SENDER,
      body: "@antigravity machine:build01 model:gemini-4-neon\n![image.png](attachment:1)\n\n这个草稿我还是觉得奇怪，还是在默认往下追加。",
      sentAt: at(0),
    },
    {
      messageId: "only-work-1",
      channelId: "channel-general",
      sequence: 2,
      from: ag1,
      body: "Worked for 6m 48s",
      sentAt: at(6),
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: { kind: "work", startedAt: at(0), endedAt: at(6), steps: [{ tool: "Read", detail: "composer.tsx", at: at(1) }] },
      },
    },
    {
      messageId: "only-fin-1",
      channelId: "channel-general",
      sequence: 3,
      from: ag1,
      replyToMessageId: "only-req-1",
      body: "你感觉奇怪是对的——而且我觉得根因不在视觉样式。",
      sentAt: at(7),
    },
  ];
  const turn1Exec = {
    id: "exec-only-1",
    channelId: "channel-general",
    sourceMessageId: "only-req-1",
    sourceEntityVersion: 1,
    sourceBodyHash: "hash-only-req-1",
    runId: "run-only-1",
    instanceId: ag1.instanceId,
    agentName: ag1.agentName,
    channelInstanceId: ag1.channelInstanceId,
    executionId: "exec-only-1",
    revision: 1,
    state: "completed",
    startedAt: at(0),
    updatedAt: at(7),
    finishedAt: at(7),
    observedAt: at(7),
    runStatus: "idle",
    finalReply: { messageId: "only-fin-1", committedAt: at(7) },
  };

  // 1. Single completed turn (even when read): must stay expanded so the channel never collapses into an empty screen.
  const turn2Exec = {
    ...turn1Exec,
    id: "exec-only-2",
    sourceMessageId: "only-req-2",
    sourceBodyHash: "hash-only-req-2",
    runId: "run-only-2",
    executionId: "exec-only-2",
    startedAt: at(10),
    updatedAt: at(13),
    finishedAt: at(13),
    observedAt: at(13),
    finalReply: { messageId: "only-fin-2", committedAt: at(13) },
  };
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: 3, lastMessageSequence: 3, readSequence: 3, updatedAt: at(7) }],
  });
  await fixtureJson(page, "single-turn-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: turn1Messages,
    hasMore: false,
  });
  await installHubFaithfulExecutionQuery(page, [turn1Exec, turn2Exec]);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByText("你感觉奇怪是对的——而且我觉得根因不在视觉样式。")).toBeVisible();
  await expect(page.getByTestId("completed-task-fold")).toHaveCount(0);

  // 2. Two completed turns: Turn 1 folds with the real human question (no `machine:`/`model:` leak) aligned flush with prose; Turn 2 stays expanded.
  const turn2Messages = [
    ...turn1Messages,
    {
      messageId: "only-req-2",
      channelId: "channel-general",
      sequence: 4,
      from: E2E_USER_SENDER,
      body: "那我们直接按方案 A 落地。",
      sentAt: at(10),
    },
    {
      messageId: "only-work-2",
      channelId: "channel-general",
      sequence: 5,
      from: ag1,
      body: "Worked for 2m",
      sentAt: at(12),
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: { kind: "work", startedAt: at(10), endedAt: at(12), steps: [{ tool: "Edit", detail: "timeline.tsx", at: at(11) }] },
      },
    },
    {
      messageId: "only-fin-2",
      channelId: "channel-general",
      sequence: 6,
      from: ag1,
      replyToMessageId: "only-req-2",
      body: "方案 A 已落地并验证通过。",
      sentAt: at(13),
    },
  ];
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: 6, lastMessageSequence: 6, readSequence: 6, updatedAt: at(13) }],
  });
  await fixtureJson(page, "two-turn-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: turn2Messages,
    hasMore: false,
  });
  await page.reload({ waitUntil: "domcontentloaded" });

  const foldRow = page.getByTestId("completed-task-fold");
  await expect(foldRow).toHaveCount(1);
  await expect(foldRow).toContainText("这个草稿我还是觉得奇怪，还是在默认往下追加。");
  await expect(foldRow).not.toContainText("machine:build01");
  await expect(timeline.getByText("方案 A 已落地并验证通过。")).toBeVisible();

  // Fold toggle aligns with normal document prose instead of centering inside a narrow 760px column.
  const alignment = await page.evaluate(() => {
    const toggle = document.querySelector('[data-testid="completed-task-fold-toggle"]');
    const proseRow = document.querySelector(".app-message-row");
    if (!toggle || !proseRow) return null;
    return {
      toggleLeft: toggle.getBoundingClientRect().left,
      proseLeft: proseRow.getBoundingClientRect().left + parseFloat(getComputedStyle(proseRow).paddingLeft),
    };
  });
  expect(alignment).not.toBeNull();
  expect(Math.abs(alignment!.toggleLeft - alignment!.proseLeft)).toBeLessThanOrEqual(8);
});

test("PR fact block renders structured pending review items underneath and settles them in place on live update", async ({ page }) => {
  const prBlockId = "app:github:pr:lambdalabshq/xmatrix#2500:channel-general";
  const initialFact = {
    repository: "LambdaLabsHQ/xmatrix",
    number: 2500,
    url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2500",
    event: "status",
    state: "ci_passed",
    title: "feat(github): reviews as pending items",
    reviewState: "changes_requested",
    latestCi: { sha: "abc1234", state: "passed" },
    pendingReviews: [
      {
        id: "review:alice",
        kind: "changes_requested",
        actor: "alice",
        summary: "请补全 dismissed 收口逻辑",
        url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2500#pullrequestreview-101",
        reviewId: 101,
      },
      {
        id: "thread:PRRT_1",
        kind: "review_comment",
        actor: "bob",
        summary: "处理空数组边界",
        path: "packages/hub/src/github-fact-block-state.ts",
        line: 142,
        url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2500#discussion_r202",
        reviewId: 102,
        commentId: 202,
        threadId: "PRRT_1",
      },
    ],
  };

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1, readSequence: 1, updatedAt: at(10) }],
  });
  await fixtureJson(page, "pr-pending-reviews-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [
      {
        messageId: prBlockId,
        channelId: "channel-general",
        sequence: 1,
        from: githubApp,
        body: "[LambdaLabsHQ/xmatrix#2500](https://github.com/LambdaLabsHQ/xmatrix/pull/2500) feat(github): reviews as pending items · CI 通过 · 待修改 (2 项待定)\nCI (abc1234): 通过",
        sentAt: at(10),
        metadata: { xmatrixGitHubPullRequest: initialFact },
      },
    ],
    hasMore: false,
  });
  const humanSocket = await routeHumanSocket(page, () => {});
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });

  const prEntry = page.locator('[data-pull-request="#2500"]');
  await expect(prEntry).toBeVisible();
  await expect(prEntry).toHaveAttribute("data-pr-review-state", "changes_requested");
  await expect(prEntry).toHaveAttribute("data-pr-unfinished", "true");
  await expect(prEntry.getByTestId("pr-pending-review-badge")).toHaveText("待修改 · 2 项待定");
  await expect(prEntry.getByTestId("pr-pending-reviews")).toBeVisible();
  await expect(prEntry.getByTestId("pr-pending-review-item")).toHaveCount(2);
  await expect(prEntry.getByTestId("pr-pending-reviews")).toContainText("alice");
  await expect(prEntry.getByTestId("pr-pending-reviews")).toContainText("请补全 dismissed 收口逻辑");
  await expect(prEntry.getByTestId("pr-pending-reviews")).toContainText("github-fact-block-state.ts:142");
  await expect(
    prEntry.locator('[data-testid="pr-pending-reviews"] code[title="packages/hub/src/github-fact-block-state.ts:142"]'),
  ).toHaveCount(1);

  // Live in-place update once reviews are resolved and approved: pending list disappears cleanly.
  const settledFact = {
    ...initialFact,
    reviewState: "approved",
    pendingReviews: undefined,
    resolvedReviewCount: 2,
  };
  humanSocket.send({
    type: "channel_message_updated",
    channelId: "channel-general",
    message: {
      messageId: prBlockId,
      channelId: "channel-general",
      sequence: 1,
      entityVersion: 2,
      from: githubApp,
      body: "[LambdaLabsHQ/xmatrix#2500](https://github.com/LambdaLabsHQ/xmatrix/pull/2500) feat(github): reviews as pending items · CI 通过 · 已批准\nCI (abc1234): 通过",
      sentAt: at(10),
      editedAt: at(12),
      metadata: { xmatrixGitHubPullRequest: settledFact },
    },
  });

  await expect(prEntry.getByTestId("pr-pending-reviews")).toHaveCount(0);
  await expect(prEntry.getByTestId("pr-pending-review-badge")).toHaveText("已批准");
  await expect(prEntry.getByTestId("pr-resolved-reviews-note")).toContainText("已解决 2 条审查");
  await expect(prEntry).not.toHaveAttribute("data-pr-unfinished", "true");
});

test("Agent broadcast with standby ack stays unfolded, and trailing work/ok/app rows do not fold the latest Q&A", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const ag6 = {
    kind: "agent" as const,
    identityId: "agent:antigravity",
    agentId: "agent:antigravity",
    agentName: "antigravity",
    channelInstanceId: "6",
    label: "antigravity:6",
    instanceId: "inst-ag-6",
    userId: "e2e-user",
    email: "",
  };
  const ag9 = {
    ...ag6,
    channelInstanceId: "9",
    label: "antigravity:9",
    instanceId: "inst-ag-9",
  };
  const messages = [
    // Earlier image-only human turn -> folds cleanly with "图片" lead (never "!image.png").
    {
      messageId: "img-turn-req",
      channelId: "channel-general",
      sequence: 1,
      from: E2E_USER_SENDER,
      body: "![image.png](attachment:1)",
      attachments: [{ id: "att-1", kind: "image", name: "image.png", mimeType: "image/png", size: 1024 }],
      sentAt: at(0),
    },
    {
      messageId: "img-turn-fin",
      channelId: "channel-general",
      sequence: 2,
      from: ag6,
      replyToMessageId: "img-turn-req",
      body: "截图里看到的还是旧版 beta.116。",
      sentAt: at(1),
    },
    // Agent milestone summary + standby ack -> must NOT fold into "antigravity:9: ... -> 收到...".
    {
      messageId: "broadcast-9",
      channelId: "channel-general",
      sequence: 3,
      from: ag9,
      body: "@antigravity:6 漂亮，全线收官！\n- 统一块存储已闭环\n- 五合一纯实色光标已合入",
      sentAt: at(2),
    },
    {
      messageId: "standby-6",
      channelId: "channel-general",
      sequence: 4,
      from: ag6,
      replyToMessageId: "broadcast-9",
      body: "收到，工作区已同步到干净 origin/main（0f0291372）待命。",
      sentAt: at(3),
    },
    // Latest Q&A followed by orphan work row and "ok" -> latest Q&A stays expanded!
    {
      messageId: "latest-q",
      channelId: "channel-general",
      sequence: 5,
      from: E2E_USER_SENDER,
      body: "![image.png](attachment:1)\n\n这也不是纯色也没居中对齐啊",
      sentAt: at(4),
    },
    {
      messageId: "latest-followup",
      channelId: "channel-general",
      sequence: 6,
      from: E2E_USER_SENDER,
      body: "working 状态也没在上面啊",
      sentAt: at(5),
    },
    {
      messageId: "latest-a",
      channelId: "channel-general",
      sequence: 7,
      from: ag6,
      replyToMessageId: "latest-q",
      body: "新改版正在排队发 web beta，上线后刷新即可。",
      sentAt: at(6),
    },
    {
      messageId: "orphan-work",
      channelId: "channel-general",
      sequence: 8,
      from: ag6,
      body: "Worked for 48s",
      sentAt: at(7),
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: { kind: "work", startedAt: at(6), endedAt: at(7), steps: [{ tool: "Read", detail: "timeline.tsx", at: at(6) }] },
      },
    },
    {
      messageId: "tail-ok",
      channelId: "channel-general",
      sequence: 9,
      from: E2E_USER_SENDER,
      body: "ok",
      sentAt: at(8),
    },
  ];
  const makeExec = (id: string, sourceMessageId: string, finalId: string, startMin: number, endMin: number) => ({
    id,
    channelId: "channel-general",
    sourceMessageId,
    sourceEntityVersion: 1,
    sourceBodyHash: `hash-${sourceMessageId}`,
    runId: `run-${id}`,
    instanceId: ag6.instanceId,
    agentName: ag6.agentName,
    channelInstanceId: ag6.channelInstanceId,
    executionId: `exec-${id}`,
    revision: 1,
    state: "completed",
    startedAt: at(startMin),
    updatedAt: at(endMin),
    finishedAt: at(endMin),
    observedAt: at(endMin),
    runStatus: "idle",
    finalReply: { messageId: finalId, committedAt: at(endMin) },
  });

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: messages.length, lastMessageSequence: messages.length, readSequence: messages.length, updatedAt: at(8) }],
  });
  await fixtureJson(page, "ack-tail-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages,
    hasMore: false,
  });
  await installHubFaithfulExecutionQuery(page, [
    makeExec("e-img", "img-turn-req", "img-turn-fin", 0, 1),
    makeExec("e-bc", "broadcast-9", "standby-6", 2, 3),
    makeExec("e-last", "latest-q", "latest-a", 4, 6),
  ]);

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const folds = page.getByTestId("completed-task-fold");
  await expect(folds).toHaveCount(1);
  await expect(folds.first()).toContainText("图片");
  await expect(folds.first()).not.toContainText("!image.png");
  await expect(folds.first()).toContainText("截图里看到的还是旧版 beta.116。");
  // Broadcast summary and latest Q&A stay expanded.
  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByText("统一块存储已闭环")).toBeVisible();
  await expect(timeline.getByText("这也不是纯色也没居中对齐啊", { exact: true })).toBeVisible();
  await expect(timeline.getByText("新改版正在排队发 web beta，上线后刷新即可。")).toBeVisible();
});
