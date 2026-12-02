import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_USER_SENDER,
  openGeneralChannelWithHistory,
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
  await expect(prFold).toContainText("#2402");
  await expect(prFold).toContainText("已发布");
  await expect(prFold).toContainText("3 条事件");

  // 3. Top "what changed while you were away" banner (2 added + 1 edited old block), zero overlap with scroll area.
  const banner = page.getByTestId("changes-since-banner");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("你离开后：新增 2 块，改动 1 块");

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
  await expect(list.getByTestId("changes-since-jump-old-status-block")).toContainText("改动");
  await expect(list.getByTestId("changes-since-jump-new-msg-1")).toContainText("新增");

  // Capture screenshot for review before jumping!
  await page.screenshot({
    path: "/home/daniel/.gemini/antigravity-cli/brain/e24848ea-1dfe-4e02-925e-fb6494e688ce/scratch/auto-fold-changes-since.png",
  });

  // Clicking the jump item closes the dropdown and scrolls to the edited old block.
  await list.getByTestId("changes-since-jump-old-status-block").click();
  await expect(list).toHaveCount(0);
  await expect(page.locator('[data-testid="block-change-badge"][data-block-change-kind="edited"]')).toBeVisible();
  await expect(page.locator('[data-testid="block-change-badge"][data-block-change-kind="added"]')).toHaveCount(2);
});
