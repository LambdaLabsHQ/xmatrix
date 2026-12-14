import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { channelHistory, openWorkingAgentsSpace, type workingAgentsSpace } from "./working-agents-fixtures";
import { E2E_CHANNEL, E2E_NOW, E2E_USER_SENDER } from "./workspace-fixtures";

function quietChannelSpace(messageCount: number): ReturnType<typeof workingAgentsSpace> {
  return {
    channelId: () => E2E_CHANNEL.id,
    agents: [],
    channels: [{
      ...E2E_CHANNEL,
      messageCount,
      historyHeadSequence: messageCount,
      lastMessageSequence: messageCount,
      updatedAt: E2E_NOW,
      memberPresence: {},
    }],
    report: () => [],
  };
}

const ROUTE_BLOCK_BEFORE = [
  "## 周末散步路线",
  "",
  "保留沿河的步道，傍晚去看落日。",
].join("\n");

const ROUTE_LINK_OPEN = `${ROUTE_BLOCK_BEFORE}[步行地图](`;
const ROUTE_LINK_PARTIAL_URL = "https://example.org/riverside/walk/sunset";
const ROUTE_LINK_CLOSED = `${ROUTE_LINK_OPEN}${ROUTE_LINK_PARTIAL_URL})`;

const NEXT_BLOCK_TEXT = "在桥下集合，沿着河往东走。";
const TAIL_BLOCK_TEXT = "下一站是旧书店。";

interface FrameDriftSummary {
  readonly frames: number;
  readonly maxUpperDelta: number;
  readonly maxLowerDelta: number;
  readonly maxScrollDelta: number;
  readonly baselineUpperTop: number;
  readonly baselineLowerTop: number;
  readonly baselineScrollTop: number;
}

async function startFrameDriftMonitor(page: Page, upperRowId: string, lowerRowId: string) {
  await page.evaluate(({ upperId, lowerId }) => {
    const findParaTop = (rowId: string, needle: string): number | null => {
      const row = document.querySelector(`[data-timeline-row-id="${CSS.escape(rowId)}"]`);
      if (!row) return null;
      for (const p of row.querySelectorAll("p")) {
        if ((p.textContent ?? "").includes(needle)) {
          return p.getBoundingClientRect().top;
        }
      }
      return null;
    };
    const timeline = document.querySelector<HTMLElement>(".app-message-timeline");
    const baselineUpperTop = findParaTop(upperId, "保留沿河的步道");
    const baselineLowerTop = findParaTop(lowerId, "在桥下集合");
    const baselineScrollTop = timeline ? timeline.scrollTop : 0;
    if (baselineUpperTop === null || baselineLowerTop === null) {
      throw new Error("Could not find baseline paragraphs for frame drift monitor");
    }
    const state = {
      running: true,
      rafId: 0,
      frames: 0,
      maxUpperDelta: 0,
      maxLowerDelta: 0,
      maxScrollDelta: 0,
      baselineUpperTop,
      baselineLowerTop,
      baselineScrollTop,
    };
    const sample = () => {
      if (!state.running) return;
      state.frames += 1;
      const upper = findParaTop(upperId, "保留沿河的步道");
      const lower = findParaTop(lowerId, "在桥下集合");
      if (upper !== null) {
        state.maxUpperDelta = Math.max(state.maxUpperDelta, Math.abs(upper - state.baselineUpperTop));
      }
      if (lower !== null) {
        state.maxLowerDelta = Math.max(state.maxLowerDelta, Math.abs(lower - state.baselineLowerTop));
      }
      if (timeline) {
        state.maxScrollDelta = Math.max(state.maxScrollDelta, Math.abs(timeline.scrollTop - state.baselineScrollTop));
      }
      state.rafId = requestAnimationFrame(sample);
    };
    state.rafId = requestAnimationFrame(sample);
    (window as unknown as { __linkDriftMonitor?: typeof state }).__linkDriftMonitor = state;
  }, { upperId: upperRowId, lowerId: lowerRowId });
}

async function stopFrameDriftMonitor(page: Page): Promise<FrameDriftSummary> {
  return page.evaluate(() => {
    const w = window as unknown as {
      __linkDriftMonitor?: {
        running: boolean;
        rafId: number;
        frames: number;
        maxUpperDelta: number;
        maxLowerDelta: number;
        maxScrollDelta: number;
        baselineUpperTop: number;
        baselineLowerTop: number;
        baselineScrollTop: number;
      };
    };
    const state = w.__linkDriftMonitor;
    if (!state) throw new Error("Frame drift monitor was not started");
    state.running = false;
    cancelAnimationFrame(state.rafId);
    delete w.__linkDriftMonitor;
    return {
      frames: state.frames,
      maxUpperDelta: state.maxUpperDelta,
      maxLowerDelta: state.maxLowerDelta,
      maxScrollDelta: state.maxScrollDelta,
      baselineUpperTop: state.baselineUpperTop,
      baselineLowerTop: state.baselineLowerTop,
      baselineScrollTop: state.baselineScrollTop,
    };
  });
}

async function waitFrames(page: Page, count = 4) {
  await page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let remaining = n;
        const step = () => {
          remaining -= 1;
          if (remaining <= 0) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    count,
  );
}

test("393px channel without collaborative cursors keeps 0px frame-by-frame drift while a streaming link closes", async ({ page }) => {
  const space = quietChannelSpace(3);
  const history = [
    {
      messageId: "msg-route-1",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      entityVersion: 1,
      body: ROUTE_BLOCK_BEFORE,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
    },
    {
      messageId: "msg-route-2",
      channelId: E2E_CHANNEL.id,
      sequence: 2,
      entityVersion: 1,
      body: NEXT_BLOCK_TEXT,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
    },
    {
      messageId: "msg-route-3",
      channelId: E2E_CHANNEL.id,
      sequence: 3,
      entityVersion: 1,
      body: TAIL_BLOCK_TEXT,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
    },
  ];
  const send = await openWorkingAgentsSpace(page, space, history, TAIL_BLOCK_TEXT);
  const routeRow = page.locator('[data-timeline-row-id="message:msg-route-1"]');
  const nextRow = page.locator('[data-timeline-row-id="message:msg-route-2"]');
  await expect(nextRow).toContainText(NEXT_BLOCK_TEXT);
  await expect(page.locator('[data-working-cursor-flag="true"]')).toHaveCount(0);
  await expect(page.locator('[data-working-cursor-caret="true"]')).toHaveCount(0);

  await waitFrames(page, 4);
  await startFrameDriftMonitor(page, "message:msg-route-1", "message:msg-route-2");

  // Frame 1: `[步行地图](` arrives — immediately renders pending title with 0px shift.
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "msg-route-1",
    entityVersion: 1,
    liveRev: 1,
    status: "streaming",
    body: ROUTE_LINK_OPEN,
  });
  const pending = routeRow.locator('[data-streaming-link="pending"]');
  await expect(pending).toHaveText("步行地图");
  await expect(routeRow.locator("a")).toHaveCount(0);
  await waitFrames(page, 4);

  // Frame 2: long URL streams in without `)` — must stay pending with 0px shift and no raw URL.
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "msg-route-1",
    entityVersion: 1,
    liveRev: 2,
    baseLiveRev: 1,
    status: "streaming",
    append: ROUTE_LINK_PARTIAL_URL,
  });
  await expect(pending).toHaveText("步行地图");
  await expect(routeRow).not.toContainText("example.org");
  await expect(routeRow.locator("a")).toHaveCount(0);
  await waitFrames(page, 4);

  // Frame 3: closing `)` arrives — becomes clickable `<a>` with 0px shift.
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "msg-route-1",
    entityVersion: 1,
    liveRev: 3,
    baseLiveRev: 2,
    status: "streaming",
    append: ")",
  });
  const link = routeRow.locator('a[href="https://example.org/riverside/walk/sunset"]');
  await expect(link).toHaveText("步行地图");
  await expect(pending).toHaveCount(0);
  await waitFrames(page, 4);

  // Frame 4: block persists — clickable link remains and paragraphs stay at 0px shift.
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "msg-route-1",
    entityVersion: 2,
    liveRev: 0,
    status: "persisted",
    body: ROUTE_LINK_CLOSED,
  });
  send({
    type: "channel_message_updated",
    channelId: E2E_CHANNEL.id,
    message: {
      messageId: "msg-route-1",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      entityVersion: 2,
      body: ROUTE_LINK_CLOSED,
      sentAt: E2E_NOW,
      editedAt: E2E_NOW,
      from: E2E_USER_SENDER,
    },
  });
  await expect(link).toHaveText("步行地图");
  await expect(page.locator('[data-working-cursor-flag="true"]')).toHaveCount(0);
  await waitFrames(page, 6);

  const drift = await stopFrameDriftMonitor(page);
  expect(drift.frames).toBeGreaterThan(5);
  expect(drift.maxUpperDelta, `upper paragraph drifted ${drift.maxUpperDelta}px`).toBeLessThanOrEqual(0.5);
  expect(drift.maxLowerDelta, `lower paragraph drifted ${drift.maxLowerDelta}px`).toBeLessThanOrEqual(0.5);
  expect(drift.maxScrollDelta, `scrollTop drifted ${drift.maxScrollDelta}px`).toBeLessThanOrEqual(1);
});

test("40-message sticky-bottom 393px channel without cursors has 0px scroll and prose jump across streaming link close", async ({ page }) => {
  const space = quietChannelSpace(40);
  const earlier = channelHistory(37, "hist", (i) => `前期讨论记录第 ${i} 条，确认路线细节。`);
  const history = [
    ...earlier,
    {
      messageId: "msg-route-38",
      channelId: E2E_CHANNEL.id,
      sequence: 38,
      entityVersion: 1,
      body: ROUTE_BLOCK_BEFORE,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
    },
    {
      messageId: "msg-route-39",
      channelId: E2E_CHANNEL.id,
      sequence: 39,
      entityVersion: 1,
      body: NEXT_BLOCK_TEXT,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
    },
    {
      messageId: "msg-route-40",
      channelId: E2E_CHANNEL.id,
      sequence: 40,
      entityVersion: 1,
      body: TAIL_BLOCK_TEXT,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
    },
  ];
  const send = await openWorkingAgentsSpace(page, space, history, TAIL_BLOCK_TEXT);
  const routeRow = page.locator('[data-timeline-row-id="message:msg-route-38"]');
  const nextRow = page.locator('[data-timeline-row-id="message:msg-route-39"]');
  await expect(nextRow).toContainText(NEXT_BLOCK_TEXT);
  await expect(page.locator('[data-working-cursor-flag="true"]')).toHaveCount(0);

  await waitFrames(page, 6);
  await startFrameDriftMonitor(page, "message:msg-route-38", "message:msg-route-39");

  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "msg-route-38",
    entityVersion: 1,
    liveRev: 1,
    status: "streaming",
    body: `${ROUTE_LINK_OPEN}${ROUTE_LINK_PARTIAL_URL}`,
  });
  await expect(routeRow.locator('[data-streaming-link="pending"]')).toHaveText("步行地图");
  await waitFrames(page, 4);

  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "msg-route-38",
    entityVersion: 1,
    liveRev: 2,
    baseLiveRev: 1,
    status: "streaming",
    append: ")",
  });
  await expect(routeRow.locator('a[href="https://example.org/riverside/walk/sunset"]')).toHaveText("步行地图");
  await waitFrames(page, 4);

  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "msg-route-38",
    entityVersion: 2,
    liveRev: 0,
    status: "persisted",
    body: ROUTE_LINK_CLOSED,
  });
  send({
    type: "channel_message_updated",
    channelId: E2E_CHANNEL.id,
    message: {
      messageId: "msg-route-38",
      channelId: E2E_CHANNEL.id,
      sequence: 38,
      entityVersion: 2,
      body: ROUTE_LINK_CLOSED,
      sentAt: E2E_NOW,
      editedAt: E2E_NOW,
      from: E2E_USER_SENDER,
    },
  });
  await waitFrames(page, 6);

  const drift = await stopFrameDriftMonitor(page);
  expect(drift.frames).toBeGreaterThan(5);
  expect(drift.maxUpperDelta, `sticky-bottom upper line drifted ${drift.maxUpperDelta}px`).toBeLessThanOrEqual(0.5);
  expect(drift.maxLowerDelta, `sticky-bottom lower line drifted ${drift.maxLowerDelta}px`).toBeLessThanOrEqual(0.5);
  expect(drift.maxScrollDelta, `sticky-bottom scrollTop drifted ${drift.maxScrollDelta}px`).toBeLessThanOrEqual(1);
});

test("unclosed streaming link restores raw verbatim Markdown once the block commits without a closing parenthesis", async ({ page }) => {
  const space = quietChannelSpace(1);
  const send = await openWorkingAgentsSpace(
    page,
    space,
    channelHistory(1, "seed", () => "开场白"),
    "开场白",
  );

  const unclosedBody = "保留沿河的步道，傍晚去看落日。[步行地图](https://example.org/riverside/walk/sunset";
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "msg-unclosed",
    entityVersion: 0,
    liveRev: 1,
    status: "streaming",
    body: unclosedBody,
    from: E2E_USER_SENDER,
  });

  const row = page.locator('[data-timeline-row-id="message:msg-unclosed"]');
  await expect(row.locator('[data-streaming-link="pending"]')).toHaveText("步行地图");
  await expect(row).not.toContainText("example.org");

  // Commit without ever closing `)`: raw Markdown text must be restored verbatim.
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "msg-unclosed",
    entityVersion: 1,
    liveRev: 0,
    status: "persisted",
    body: unclosedBody,
    from: E2E_USER_SENDER,
  });
  send({
    type: "channel_message_received",
    channelId: E2E_CHANNEL.id,
    message: {
      messageId: "msg-unclosed",
      channelId: E2E_CHANNEL.id,
      sequence: 2,
      entityVersion: 1,
      body: unclosedBody,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
    },
  });

  await expect(row.locator('[data-streaming-link="pending"]')).toHaveCount(0);
  await expect(row).toContainText("[步行地图](");
  await expect(row).toContainText("https://example.org/riverside/walk/sunset");
});
