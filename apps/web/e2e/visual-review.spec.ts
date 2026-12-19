import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { defaultMessagePosition, messagePositionBetween } from "@xmatrix/protocol";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { E2E_CHANNEL, E2E_NOW, E2E_USER_SENDER } from "./workspace-fixtures";

/**
 * Dual-width (1280 desktop + 390 mobile) visual review suite for UI-touching PRs.
 * Walks through 8 canonical document-REPL & live-presence scenarios, capturing
 * crisp PNG screenshots plus a playable WebM walkthrough per viewport width,
 * and writes a machine-readable `manifest.json` consumed by the PR comment script.
 */
const OUTPUT_DIR = path.resolve(
  process.env.VISUAL_REVIEW_OUTPUT_DIR || path.join(process.cwd(), "test-results", "visual-review"),
);
const MANIFEST_PATH = path.join(OUTPUT_DIR, "manifest.json");

type ViewportSpec = {
  key: "1280" | "390";
  width: number;
  height: number;
  isMobile: boolean;
  hasTouch: boolean;
};

const DESKTOP_VIEWPORT: ViewportSpec = {
  key: "1280",
  width: 1280,
  height: 860,
  isMobile: false,
  hasTouch: false,
};

const MOBILE_VIEWPORT: ViewportSpec = {
  key: "390",
  width: 390,
  height: 844,
  isMobile: true,
  hasTouch: true,
};

type ScenarioRecord = {
  id: string;
  title: string;
  width: number;
  screenshot: string;
  status: "passed";
};

type ReviewManifest = {
  generatedAt: string;
  viewports: number[];
  videos: Record<string, string>;
  scenarios: ScenarioRecord[];
};

function updateManifest(width: number, videoName: string, records: ScenarioRecord[]) {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  let existing: ReviewManifest = {
    generatedAt: new Date().toISOString(),
    viewports: [],
    videos: {},
    scenarios: [],
  };
  if (existsSync(MANIFEST_PATH)) {
    try {
      existing = JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as ReviewManifest;
    } catch {
      // Rewrite cleanly if a prior local run left partial output.
    }
  }
  const viewports = Array.from(new Set([...existing.viewports, width])).sort((a, b) => b - a);
  const filtered = existing.scenarios.filter((entry) => entry.width !== width);
  const next: ReviewManifest = {
    generatedAt: new Date().toISOString(),
    viewports,
    videos: { ...existing.videos, [String(width)]: videoName },
    scenarios: [...filtered, ...records],
  };
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(next, null, 2)}\n`, "utf8");
}

function buildVisualReviewHistory() {
  const base = channelHistory(
    18,
    "vr",
    (row) => `Document section ${row}: collaborative block verifying warm-paper spacing, live agent presence, and stable scroll anchors.`,
  );
  const underPromptPos = messagePositionBetween(defaultMessagePosition(19), defaultMessagePosition(20)).position;
  const agentFrom = {
    kind: "agent" as const,
    identityId: "agent:vr-0",
    agentId: "agent:vr-0",
    agentName: "agent0",
    label: "agent0:1",
    instanceId: "instance-vr-0",
    channelInstanceId: "1",
    instanceLabel: "agent0:1",
    userId: "e2e-user",
    email: "agent0@xmatrix.test",
  };
  return [
    ...base,
    {
      messageId: "vr-prompt-19",
      channelId: E2E_CHANNEL.id,
      sequence: 19,
      position: defaultMessagePosition(19),
      body: "整理双宽视觉走查清单，保留文档流末尾纯纸面草稿。",
      sentAt: new Date(Date.parse(E2E_NOW) + 19_000).toISOString(),
      from: E2E_USER_SENDER,
      reactions: [],
      annotations: [],
      attachments: [],
    },
    {
      messageId: "vr-result-20",
      channelId: E2E_CHANNEL.id,
      sequence: 20,
      position: underPromptPos,
      parentMessageId: "vr-prompt-19",
      replyToMessageId: "vr-prompt-19",
      body: "### 双宽视觉走查就绪\n\n- **1280 + 390**：覆盖流式插入符、改旧块、工作行、草稿、`+` 菜单、块移动，以及待 `#2461` 启用的行内多 Agent 与无侧边状态断言。",
      sentAt: new Date(Date.parse(E2E_NOW) + 20_000).toISOString(),
      from: agentFrom,
      reactions: [],
      annotations: [],
      attachments: [],
    },
    {
      messageId: "vr-goal-21",
      channelId: E2E_CHANNEL.id,
      sequence: 21,
      position: defaultMessagePosition(21),
      body: "@agent0:1 /goal 完成双宽视觉走查与 beta 真实巡检",
      sentAt: new Date(Date.parse(E2E_NOW) + 21_000).toISOString(),
      from: E2E_USER_SENDER,
      reactions: [],
      annotations: [],
      attachments: [],
    },
    {
      messageId: "vr-movable-22",
      channelId: E2E_CHANNEL.id,
      sequence: 22,
      position: defaultMessagePosition(22),
      body: "Movable release note block: relocated cleanly beneath section 3 without losing reading position.",
      sentAt: new Date(Date.parse(E2E_NOW) + 22_000).toISOString(),
      from: agentFrom,
      reactions: [],
      annotations: [],
      attachments: [],
    },
  ];
}

async function runVisualWalkthrough(page: Page, viewport: ViewportSpec): Promise<ScenarioRecord[]> {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const records: ScenarioRecord[] = [];
  const capture = async (id: string, title: string) => {
    const filename = `${id}-${viewport.key}.png`;
    await page.waitForTimeout(180);
    await page.screenshot({ path: path.join(OUTPUT_DIR, filename), fullPage: false });
    records.push({ id, title, width: viewport.width, screenshot: filename, status: "passed" });
  };

  const space = workingAgentsSpace(2, "vr", { focusedInstances: 2 });
  const history = buildVisualReviewHistory();
  const [agent0] = space.agents;
  const inst0 = agent0!.instances[0]!;
  const send = await openWorkingAgentsSpace(page, space, history, "Movable release note block:");

  const emitPresence = (inst: { id: string; label: string }, fields: Record<string, unknown>) =>
    send({
      type: "working_presence",
      channelId: E2E_CHANNEL.id,
      record: { actor: { kind: "agent", id: inst.id, name: inst.label }, ...fields },
    });

  let liveSeq = 0;
  const emitLive = (fields: Record<string, unknown>) =>
    send({
      type: "instance_live",
      instanceId: inst0.id,
      channelId: E2E_CHANNEL.id,
      seq: ++liveSeq,
      segmentId: "vr-seg-1",
      state: "writing",
      ...fields,
    });

  const timeline = page.locator(".app-message-timeline");

  // 1. Streaming caret (`streaming-caret`)
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "vr-live-reply",
    entityVersion: 0,
    liveRev: 1,
    status: "streaming",
    body: "Streaming live update: verifying **in-place Markdown growth** and caret clarity",
    from: {
      kind: "agent",
      label: agent0!.name,
      userId: "e2e-user",
      email: agent0!.email,
      identityId: agent0!.id,
      instanceId: inst0.id,
      channelInstanceId: "1",
      instanceLabel: inst0.label,
    },
  });
  emitPresence(inst0, {
    blockId: "vr-live-reply",
    verb: "writing",
    object: "流式回复",
    since: Date.now() - 4_000,
  });
  const liveRow = page.locator('[data-timeline-row-id="message:vr-live-reply"]');
  await expect(liveRow).toContainText("in-place Markdown growth");
  const mobileLiveCaret = liveRow.locator(
    `[data-working-cursor-caret="true"][data-cursor-actor-key="agent:${inst0.id}"]`,
  );
  const mobileRailActor = page
    .getByTestId("mobile-cursor-rail")
    .locator(`[data-mobile-cursor-rail-actor="agent:${inst0.id}"]`);
  if (viewport.isMobile) {
    await expect(mobileLiveCaret).toBeVisible();
    // Both agents share this crowded line. The writer's name moves to the rail.
    const writerFlag = mobileLiveCaret.locator('[data-working-cursor-flag="true"]');
    await expect(writerFlag).toHaveAttribute("data-mobile-rail-fallback", "");
    await expect(writerFlag).toBeHidden();
    await expect(mobileRailActor).toBeVisible();
    await expect(mobileRailActor).toHaveAttribute("data-mobile-cursor-rail-direction", "in");
  } else {
    await expect(liveRow.getByRole("status", { name: "Writing" })).toBeVisible();
  }
  await capture("streaming-caret", "流式插入符");

  // Commit the streamed reply cleanly before moving to the work-row scenario.
  send({
    type: "channel_message_received",
    message: {
      messageId: "vr-live-reply",
      channelId: E2E_CHANNEL.id,
      sequence: 23,
      position: defaultMessagePosition(23),
      body: "Streaming live update: verifying **in-place Markdown growth** and caret clarity.",
      sentAt: new Date(Date.parse(E2E_NOW) + 23_000).toISOString(),
      reactions: [],
      annotations: [],
      attachments: [],
      from: {
        kind: "agent",
        label: agent0!.name,
        userId: "e2e-user",
        email: agent0!.email,
        identityId: agent0!.id,
        instanceId: inst0.id,
        channelInstanceId: "1",
        instanceLabel: inst0.label,
      },
    },
  });
  await expect(liveRow).toContainText("caret clarity.");
  await expect(liveRow.getByRole("status", { name: "Writing" })).toHaveCount(0);

  // 2. Live work folded into pure solid-color cursor + steps popover (`work-row`)
  emitLive({ segmentId: "vr-work", state: "tool", toolName: "Bash", toolDetail: "pnpm --filter @xmatrix/web test:e2e:visual-review" });
  emitLive({ segmentId: "vr-work", state: "tool", toolName: "Read", toolDetail: "apps/web/src/components/dashboard/workspace-message-timeline.tsx" });
  emitLive({ segmentId: "vr-work", state: "thinking" });
  if (viewport.isMobile) {
    await expect(timeline.locator('[data-working-cursor-caret="true"]').first()).toBeVisible();
    await expect(mobileRailActor).toBeVisible();
    await mobileRailActor.tap();
  } else {
    const liveCursorFlag = timeline.locator('[data-working-cursor-flag="true"]').first();
    await expect(liveCursorFlag).toBeVisible();
    await expect(liveCursorFlag).toContainText(/Thinking/u);
    await liveCursorFlag.click();
  }
  const cursorPopover = page.getByTestId("cursor-instance-popover");
  await expect(cursorPopover.locator(".app-work-fold-tool").first()).toBeVisible();
  await capture("work-row", "工作行");
  await page.keyboard.press("Escape");
  await expect(cursorPopover).toHaveCount(0);
  emitLive({ segmentId: "vr-work", state: "idle" });

  // 3. Draft / headless WYSIWYG (`draft-repl`) — verify zero bottom input box on both desktop & mobile, open tail block on demand.
  await expect(page.locator(".app-composer")).toHaveCount(0);
  await expect(page.locator('[id="message:vr-goal-21"]').getByTestId("goal-command-receipt")).toBeVisible();
  const tailSlot = timeline.locator("[data-testid='document-tail-slot']");
  await expect(tailSlot).toHaveCount(0);
  if (viewport.isMobile) {
    await timeline.locator("[data-testid='document-tail-trigger']").tap();
  } else {
    await timeline.locator("[data-testid='document-tail-trigger']").click();
  }
  await expect(tailSlot).toBeVisible();
  const tailEditor = tailSlot.locator('[data-live-block-editor="insert"]').first();
  await expect(tailEditor).toBeVisible();
  await tailEditor.click();
  await page.keyboard.type(viewport.isMobile ? "@agent0:1 移动端无输入框原地书写核验" : "@agent0:1 核对双宽排版");
  await capture("draft-repl", "草稿");

  // Clear and dismiss tail editor before jumping up to older blocks.
  // If the 450ms auto-commit timer already closed the tail slot during capture(),
  // avoid firing Mod+A against document.body (which would leave a page-wide
  // selection that suppresses subsequent block right-click context menus).
  if (await tailSlot.isVisible()) {
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Escape");
  }
  await expect(tailSlot).toHaveCount(0);
  await page.evaluate(() => window.getSelection()?.removeAllRanges());

  // 4. Agent editing old block (`agent-editing-old-block`)
  const oldBlockId = "vr-3";
  emitPresence(inst0, {
    blockId: oldBlockId,
    verb: "editing",
    object: "Section 3",
    since: Date.now() - 16_000,
  });
  if (viewport.isMobile) {
    const aboveRailAvatar = page
      .getByTestId("mobile-cursor-rail")
      .locator('[data-mobile-cursor-rail-direction="above"]')
      .first();
    await expect(aboveRailAvatar).toBeVisible();
    await aboveRailAvatar.tap();
  } else {
    const aboveCounter = page.getByTestId("working-cursor-edge-above");
    await expect(aboveCounter).toBeVisible();
    await aboveCounter.click();
  }
  const oldRow = page.locator(`[id="message:${oldBlockId}"]`);
  await expect(oldRow).toBeVisible();
  send({
    type: "channel_message_updated",
    channelId: E2E_CHANNEL.id,
    message: {
      ...history[2]!,
      body: "Document section 3 (updated in place): live Agent edit landed cleanly without duplicating blocks or losing scroll anchor.",
      editedAt: new Date(Date.parse(E2E_NOW) + 25_000).toISOString(),
    },
  });
  await expect(oldRow).toContainText("updated in place");
  await capture("agent-editing-old-block", "Agent 改旧块");

  // 5. Block move (`block-move`) — reposition block #22 between block #3 and block #4 (`after:vr-3`).
  const movedPosition = messagePositionBetween(defaultMessagePosition(3), defaultMessagePosition(4)).position;
  send({
    type: "channel_message_updated",
    channelId: E2E_CHANNEL.id,
    message: {
      ...history[history.length - 1]!,
      position: movedPosition,
      afterMessageId: "vr-3",
      movedAt: new Date(Date.parse(E2E_NOW) + 28_000).toISOString(),
    },
  });
  const movedRow = page.locator('[id="message:vr-movable-22"]');
  const row4 = page.locator('[id="message:vr-4"]');
  await expect(movedRow).toBeVisible();
  const [oldBox, movedBox, row4Box] = await Promise.all([
    oldRow.boundingBox(),
    movedRow.boundingBox(),
    row4.boundingBox(),
  ]);
  expect(oldBox && movedBox && row4Box).toBeTruthy();
  expect(movedBox!.y).toBeGreaterThan(oldBox!.y);
  expect(movedBox!.y).toBeLessThan(row4Box!.y);
  await capture("block-move", "块移动");

  // 6. `+` menu / Write-at-block borderless inline placement (`plus-menu`)
  if (!viewport.isMobile) {
    await oldRow.locator(".rich-message").click({ button: "right" });
    const contextMenu = page.getByTestId("block-context-menu");
    await expect(contextMenu).toBeVisible();
    await contextMenu.locator('[data-action="write-at-block"]').click();
    const inlineSlot = oldRow.locator(`[data-live-insert-slot="${oldBlockId}"]`);
    await expect(inlineSlot).toBeVisible();
    await expect(timeline.locator("[data-testid='document-tail-slot']")).toHaveCount(0);
    await inlineSlot.locator('[data-live-block-editor="insert"]').first().click();
    await page.keyboard.type("在 Section 3 下原地补充审查意见");
    await capture("plus-menu", "+ 菜单");
    await page.keyboard.press("Escape");
  } else {
    await oldRow.locator(".rich-message").tap();
    await expect(oldRow.getByRole("toolbar", { name: "Message actions" })).toHaveCount(0);
    await expect(oldRow.locator(`[data-live-insert-slot="${oldBlockId}"]`)).toHaveCount(0);
    await capture("plus-menu", "手机点按不出操作条");
  }

  // 7. PR fact block with structured pending reviews (`pr-pending-reviews`)
  const prBlockId = `app:github:pr:lambdalabshq/xmatrix#2500:${E2E_CHANNEL.id}`;
  send({
    type: "channel_message_received",
    channelId: E2E_CHANNEL.id,
    message: {
      messageId: prBlockId,
      channelId: E2E_CHANNEL.id,
      sequence: 24,
      position: defaultMessagePosition(24),
      body: "[LambdaLabsHQ/xmatrix#2500](https://github.com/LambdaLabsHQ/xmatrix/pull/2500) feat(github): reviews as pending items · CI 通过 · 待修改 (2 项待定)\nCI (abc1234): 通过",
      sentAt: new Date(Date.parse(E2E_NOW) + 30_000).toISOString(),
      from: { kind: "app", identityId: "app:github", label: "GitHub", userId: "app:github", email: "" },
      metadata: {
        xmatrixGitHubPullRequest: {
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
              summary: "批准时一并收口同作者行内审查意见，避免未勾 thread 事件卡死",
              url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2500#pullrequestreview-101",
              reviewId: 101,
            },
            {
              id: "thread:PRRT_1",
              kind: "review_comment",
              actor: "bob",
              summary: "390px 窄屏折行零溢出，保持纸面紧凑行无厚重边框",
              path: "apps/web/src/components/dashboard/conversation-activity-row.tsx",
              line: 274,
              url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2500#discussion_r202",
              reviewId: 102,
              commentId: 202,
              threadId: "PRRT_1",
            },
          ],
        },
      },
      reactions: [],
      annotations: [],
      attachments: [],
    },
  });
  await page.evaluate(() => {
    const scroller = document.querySelector(".app-message-timeline");
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  });
  const prRow = page.locator('[data-pull-request="#2500"]');
  await expect(prRow.getByTestId("pr-pending-reviews")).toBeVisible();
  await expect(prRow.getByTestId("pr-pending-review-item")).toHaveCount(2);
  await page.evaluate(() => {
    const scroller = document.querySelector(".app-message-timeline");
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  });
  await page.waitForTimeout(120);
  if (viewport.isMobile) {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
  await capture("pr-pending-reviews", "PR 审查待定");

  return records;
}

async function runViewportWithVideo(
  browser: import("@playwright/test").Browser,
  baseURL: string | undefined,
  viewport: ViewportSpec,
) {
  const videoTmpDir = path.join(OUTPUT_DIR, `.video-${viewport.key}`);
  rmSync(videoTmpDir, { recursive: true, force: true });
  mkdirSync(videoTmpDir, { recursive: true });
  const context = await browser.newContext({
    baseURL,
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 2,
    isMobile: viewport.isMobile,
    hasTouch: viewport.hasTouch,
    recordVideo: { dir: videoTmpDir, size: { width: viewport.width, height: viewport.height } },
  });
  await context.addInitScript(() => {
    Object.defineProperty(window, "Worker", { configurable: true, value: undefined });
  });
  const page = await context.newPage();
  let records: ScenarioRecord[] = [];
  let recordedVideoPath: string | null = null;
  try {
    records = await runVisualWalkthrough(page, viewport);
    recordedVideoPath = (await page.video()?.path()) ?? null;
  } finally {
    await context.close();
  }
  const videoName = `walkthrough-${viewport.key}.webm`;
  if (recordedVideoPath && existsSync(recordedVideoPath)) {
    copyFileSync(recordedVideoPath, path.join(OUTPUT_DIR, videoName));
  }
  rmSync(videoTmpDir, { recursive: true, force: true });
  updateManifest(viewport.width, videoName, records);
}

test.describe.serial("PR visual review dual-width walkthrough", () => {
  test("desktop 1280 captures core scenarios and video", async ({ browser }, testInfo) => {
    await runViewportWithVideo(browser, testInfo.project.use.baseURL, DESKTOP_VIEWPORT);
  });

  test("mobile 390 captures core scenarios and video", async ({ browser }, testInfo) => {
    await runViewportWithVideo(browser, testInfo.project.use.baseURL, MOBILE_VIEWPORT);
  });

  test("inline-caret-multi-agent: multiple Agents write inline with flagged carets at 1280 & 390", async ({ page }) => {
    const space = workingAgentsSpace(3, "ic", { focusedInstances: 3 });
    const history = buildVisualReviewHistory();
    const send = await openWorkingAgentsSpace(page, space, history, "Movable release note block:");
    for (const [idx, agent] of space.agents.entries()) {
      const inst = agent.instances[0]!;
      const replyMessageId = `inline-caret-reply-${idx}`;
      send({
        type: "working_presence",
        channelId: E2E_CHANNEL.id,
        record: {
          actor: { kind: "agent", id: inst.id, name: inst.label },
          blockId: replyMessageId,
          verb: "writing",
          since: Date.now(),
        },
      });
      send({
        type: "channel_block_state",
        channelId: E2E_CHANNEL.id,
        blockId: replyMessageId,
        entityVersion: 0,
        liveRev: 1,
        status: "streaming",
        body: `Concurrent inline stream from ${inst.label}`,
        from: {
          kind: "agent",
          label: agent.name,
          userId: "e2e-user",
          email: agent.email,
          identityId: agent.id,
          instanceId: inst.id,
          channelInstanceId: "1",
          instanceLabel: inst.label,
        },
      });
    }
    await expect(page.locator("[data-inline-caret-flag]")).toHaveCount(3);
  });

  test("no-side-status: no status capsules appear on the right margin or above blocks at 1280 & 390", async ({ page }) => {
    const space = workingAgentsSpace(2, "nss", { focusedInstances: 2 });
    const history = buildVisualReviewHistory();
    const inst = space.agents[0]!.instances[0]!;
    const send = await openWorkingAgentsSpace(page, space, history, "Movable release note block:");
    send({
      type: "working_presence",
      channelId: E2E_CHANNEL.id,
      record: {
        actor: { kind: "agent", id: inst.id, name: inst.label },
        blockId: "vr-3",
        verb: "editing",
        object: "Section 3",
        since: Date.now() - 5_000,
      },
    });
    await expect(page.locator("[data-working-cursor-label]")).toHaveCount(0);
    await expect(page.locator("[data-working-cursor-line]")).toHaveCount(0);
  });
});
