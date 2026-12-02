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

test("prose messages stay directly visible while non-contiguous PR lifecycles collapse and block change badges render", async ({ page }) => {
  const messages = [
    // Completed Q&A (seq 1..3): human prompt and Agent answer stay directly visible (never folded into a single summary line).
    {
      messageId: "task-1-req",
      channelId: "channel-general",
      sequence: 1,
      from: E2E_USER_SENDER,
      body: "@claude:7 本频道消息太多，怎么处理？",
      sentAt: at(0),
    },
    {
      messageId: "task-1-work",
      channelId: "channel-general",
      sequence: 2,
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
      sequence: 3,
      from: claude,
      replyToMessageId: "task-1-req",
      body: "正文永不自动折叠，只保留 PR、工作过程和连接器调用等机器噪声折叠。",
      sentAt: at(3),
    },
    // Non-contiguous PR #2402 events (opened at seq 4, edited old block at seq 5, merged at seq 6, release train by SHA at seq 7).
    {
      messageId: "activity:pr-2402",
      channelId: "channel-general",
      sequence: 4,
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
    // Old block (seq 5 <= readSequence 8) that was EDITED after reader left (editedAt > seq 8 sentAt).
    {
      messageId: "old-status-block",
      channelId: "channel-general",
      sequence: 5,
      from: claude,
      body: "现状表（已原地更新至 beta.61）。",
      sentAt: at(5),
      editedAt: at(35),
    },
    {
      messageId: "app:github:pr:2402:merged",
      channelId: "channel-general",
      sequence: 6,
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
      sequence: 7,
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
    // Last read message before viewer left (seq 8, at minute 10).
    {
      messageId: "watermark-msg",
      channelId: "channel-general",
      sequence: 8,
      from: E2E_USER_SENDER,
      body: "我去开个会，30 分钟后回来。",
      sentAt: at(10),
    },
    // Unread new messages (seq 9..10 > readSequence 8).
    {
      messageId: "new-msg-1",
      channelId: "channel-general",
      sequence: 9,
      from: claude,
      body: "你离开期间 #2407 已合并并上线 beta.61。",
      sentAt: at(32),
    },
    {
      messageId: "new-msg-2",
      channelId: "channel-general",
      sequence: 10,
      from: claude,
      body: "PR 事件归并模块也已经就绪。",
      sentAt: at(34),
    },
  ];

  await openGeneralChannelWithHistory(
    page,
    {
      ...E2E_CHANNEL,
      messageCount: messages.length,
      lastMessageSequence: messages.length,
      readSequence: 8,
      updatedAt: at(35),
    },
    messages,
  );

  // 1. Human request and Agent answer remain directly readable; no completed-task-fold or document-provenance-bar exists.
  await expect(page.getByTestId("completed-task-fold")).toHaveCount(0);
  await expect(page.getByTestId("document-provenance-bar")).toHaveCount(0);
  await expect(page.locator('[id="message:task-1-req"]')).toContainText("本频道消息太多，怎么处理？");
  await expect(page.locator('[id="message:task-1-final"]')).toContainText("正文永不自动折叠");

  // 2. Non-contiguous PR #2402 events (including release train matched by merge commit SHA) collapse into 1 row.
  const prFold = page.getByTestId("pr-lifecycle-fold");
  await expect(prFold).toHaveCount(1);
  await expect(prFold).toHaveAttribute("data-pr-status", "released");
  await expect(prFold).toHaveAttribute("data-pr-review-state", "settled");
  await expect(prFold).not.toHaveAttribute("data-pr-unfinished");
  await expect(prFold.getByTestId("pr-pending-review-badge")).toHaveCount(0);
  await expect(prFold).toContainText("#2402");
  await expect(prFold).toContainText("已发布");
  await expect(prFold).toContainText("3 条事件");

  // 3. Block-level Edited/New badges remain visible on changed blocks.
  await expect(page.getByTestId("changes-since-banner")).toHaveCount(0);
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
