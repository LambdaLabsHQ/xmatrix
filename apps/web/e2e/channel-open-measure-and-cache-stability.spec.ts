import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { paintedRowMoves, paintedTimelineFrames, recordPaintedTimelineFrames } from "./painted-timeline-frames";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  conversationOpened,
  fixtureJson,
  fixtureRule,
  installWorkspaceStubs,
  releaseFixture,
  routeHumanSocket,
} from "./workspace-fixtures";

type StabilityFrame = {
  at: number;
  open: boolean;
  opening: boolean;
  visibleRowCount: number;
  visibleTextLen: number;
  prosemirrorCount: number;
  topSpacerHeight: number;
  emptyVisible: boolean;
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
};

async function startFrameRecorder(page: Page, openSelector: string) {
  await page.evaluate((selector) => {
    const frames: StabilityFrame[] = [];
    (window as Window & { __stabilityFrames?: StabilityFrame[] }).__stabilityFrames = frames;
    const painted = new MessageChannel();
    painted.port1.onmessage = () => {
      const timeline = document.querySelector<HTMLElement>(".app-message-timeline");
      const view = timeline?.getBoundingClientRect();
      const spacer = timeline?.querySelector<HTMLElement>("[data-testid='timeline-underfilled-top-spacer']");
      const rows = Array.from(timeline?.querySelectorAll<HTMLElement>("[id^='message:']") ?? []);
      let visibleRowCount = 0;
      let visibleTextLen = 0;
      let prosemirrorCount = 0;
      for (const row of rows) {
        const box = row.getBoundingClientRect();
        if (!view || box.height <= 0 || box.bottom <= view.top || box.top >= view.bottom) continue;
        if (getComputedStyle(row).visibility === "hidden") continue;
        visibleRowCount += 1;
        visibleTextLen += (row.innerText || "").trim().length;
        prosemirrorCount += row.querySelectorAll(".ProseMirror").length;
      }
      frames.push({
        at: Math.round(performance.now()),
        open: Boolean(document.querySelector(selector)),
        opening: Boolean(timeline?.querySelector(".app-message-timeline-opening-tail")),
        visibleRowCount,
        visibleTextLen,
        prosemirrorCount,
        topSpacerHeight: spacer ? Math.round(spacer.getBoundingClientRect().height) : 0,
        emptyVisible: Boolean(timeline?.textContent?.includes("No messages yet.")),
        scrollTop: Math.round(timeline?.scrollTop ?? 0),
        scrollHeight: Math.round(timeline?.scrollHeight ?? 0),
        clientHeight: Math.round(timeline?.clientHeight ?? 0),
      });
    };
    const tick = () => {
      if ((window as Window & { __stabilityFrames?: StabilityFrame[] }).__stabilityFrames !== frames) return;
      painted.port2.postMessage(null);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, openSelector);
}

async function readFrames(page: Page): Promise<StabilityFrame[]> {
  await page.evaluate(() => new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))));
  return page.evaluate(() => (window as Window & { __stabilityFrames?: StabilityFrame[] }).__stabilityFrames ?? []);
}

async function clickChannel(page: Page, channelId: string) {
  const box = await page.locator(`[data-channel-row-id="${channelId}"]`).boundingBox();
  if (!box) throw new Error(`missing channel row ${channelId}`);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test.describe("channel open measurement and cache invalidation stability", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("opening tall and short hasMore channels measures LiveBlockEditor heights accurately without fake top spacers", async ({ page }) => {
    const tall10 = Array.from({ length: 10 }, (_, i) => ({
      messageId: `tall-${i + 21}`,
      channelId: "channel-general",
      sequence: i + 21,
      body: `## Section ${i + 21}\n\n${"Detailed discussion paragraph about architecture and timeline rendering. ".repeat(6)}`,
      sentAt: new Date(Date.parse(E2E_NOW) + i * 660_000).toISOString(),
      from: E2E_USER_SENDER,
    }));
    const older20 = Array.from({ length: 20 }, (_, i) => ({
      messageId: `tall-${i + 1}`,
      channelId: "channel-general",
      sequence: i + 1,
      body: `## Older ${i + 1}\n\n${"Earlier history paragraph. ".repeat(5)}`,
      sentAt: new Date(Date.parse(E2E_NOW) - (20 - i) * 660_000).toISOString(),
      from: E2E_USER_SENDER,
    }));
    const short10 = Array.from({ length: 10 }, (_, i) => ({
      messageId: `short-${i + 21}`,
      channelId: "channel-short",
      sequence: i + 21,
      body: `Short line ${i + 21}`,
      sentAt: new Date(Date.parse(E2E_NOW) + i * 10_000).toISOString(),
      from: E2E_USER_SENDER,
    }));
    const shortOlder = Array.from({ length: 20 }, (_, i) => ({
      messageId: `short-${i + 1}`,
      channelId: "channel-short",
      sequence: i + 1,
      body: `Older short line ${i + 1}`,
      sentAt: new Date(Date.parse(E2E_NOW) - (20 - i) * 10_000).toISOString(),
      from: E2E_USER_SENDER,
    }));

    await installWorkspaceStubs(page, {
      spaces: [E2E_SPACE],
      channels: [
        { ...E2E_CHANNEL, id: "channel-general", name: "general", updatedAt: E2E_NOW, messageCount: 30, lastMessageSequence: 30, historyHeadSequence: 30, contentAuthority: { protocolVersion: 1, contentRevision: 1 } },
        { ...E2E_CHANNEL, id: "channel-short", name: "short", updatedAt: E2E_NOW, messageCount: 30, lastMessageSequence: 30, historyHeadSequence: 30, contentAuthority: { protocolVersion: 1, contentRevision: 1 } },
        { ...E2E_CHANNEL, id: "channel-quiet", name: "quiet", updatedAt: E2E_NOW },
      ],
    });

    await fixtureJson(page, "tall-tail", "**/api/xmatrix/channels/channel-general/history**", {
      messages: tall10,
      hasMore: true,
      historyHeadSequence: 30,
      contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    });
    await fixtureJson(page, "tall-older", "**/api/xmatrix/channels/channel-general/history*before*", {
      messages: older20,
      hasMore: false,
    }, { delayMs: 120 });
    await fixtureJson(page, "short-tail", "**/api/xmatrix/channels/channel-short/history**", {
      messages: short10,
      hasMore: true,
      historyHeadSequence: 30,
      contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    });
    await fixtureJson(page, "short-older", "**/api/xmatrix/channels/channel-short/history*before*", {
      messages: shortOlder,
      hasMore: false,
    }, { delayMs: 120 });

    // Warm up LiveBlockEditor chunk first.
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
    await expect(page.locator('[id="message:tall-30"] .ProseMirror')).toBeVisible();
    await conversationOpened(page);

    // 1) Reopen tall10 (hasMore=true, editorChunkReady=true): must NEVER lock a fake top spacer.
    await clickChannel(page, "channel-quiet");
    await expect(page.locator('[data-channel-row-id="channel-quiet"].app-channel-row-active')).toBeVisible();

    await startFrameRecorder(page, '[data-channel-row-id="channel-general"].app-channel-row-active');
    await clickChannel(page, "channel-general");
    await expect(page.locator('[id="message:tall-30"] .ProseMirror')).toBeVisible();
    await conversationOpened(page);
    const tallFrames = (await readFrames(page)).filter((frame) => frame.open);
    expect(tallFrames.length).toBeGreaterThan(0);
    expect(tallFrames.filter((frame) => frame.visibleRowCount === 0 || frame.visibleTextLen === 0)).toEqual([]);
    expect(tallFrames.filter((frame) => frame.topSpacerHeight > 0)).toEqual([]);

    // 2) Switch to short10 (hasMore=true, editorChunkReady=true): initial underfilled spacer
    //    must fit the viewport cleanly without oversized overflow or frame-to-frame oscillation.
    await startFrameRecorder(page, '[data-channel-row-id="channel-short"].app-channel-row-active');
    await clickChannel(page, "channel-short");
    await expect(page.locator('[id="message:short-30"] .ProseMirror')).toBeVisible();
    await conversationOpened(page);
    // Wait for autoFill older messages to prepend and retire the spacer.
    await expect(page.locator('[id="message:short-20"]')).toBeVisible();
    const shortFrames = (await readFrames(page)).filter((frame) => frame.open);
    expect(shortFrames.length).toBeGreaterThan(0);
    // Once rows arrive, no frame should ever go empty or show "No messages yet.".
    const firstNonEmptyIdx = shortFrames.findIndex((frame) => frame.visibleRowCount > 0 && frame.visibleTextLen > 0);
    expect(firstNonEmptyIdx).toBeGreaterThanOrEqual(0);
    const afterReveal = shortFrames.slice(firstNonEmptyIdx);
    expect(afterReveal.filter((frame) => frame.visibleRowCount === 0 || frame.visibleTextLen === 0)).toEqual([]);
    expect(afterReveal.filter((frame) => frame.emptyVisible)).toEqual([]);
    // Opening frames with the underfilled spacer must stay constant (no overlay-coordinate
    // oscillation), and once the list hands over before autoFill prepends, the spacer must
    // fit the viewport exactly (no ~2x oversized spacer overflow from pre-EditorView measurement).
    const openingWithSpacer = afterReveal.filter((frame) => frame.opening && frame.topSpacerHeight > 0);
    expect(openingWithSpacer.length).toBeGreaterThan(0);
    const distinctOpeningSpacers = new Set(openingWithSpacer.map((frame) => frame.topSpacerHeight));
    expect(distinctOpeningSpacers.size).toBe(1);
    const handoverWithSpacer = afterReveal.filter((frame) => !frame.opening && frame.topSpacerHeight > 0);
    expect(handoverWithSpacer.length).toBeGreaterThan(0);
    for (const frame of handoverWithSpacer) {
      expect(frame.scrollHeight).toBeLessThanOrEqual(frame.clientHeight + 4);
      expect(frame.scrollTop).toBeLessThanOrEqual(2);
    }
  });

  test("open channel never flashes empty when disk-cache contentRevision advances or a message is hard-deleted", async ({ page }) => {
    const msgsV1 = Array.from({ length: 10 }, (_, i) => ({
      messageId: `rev-${i + 1}`,
      channelId: "channel-general",
      sequence: i + 1,
      body: `Original message ${i + 1} in channel`,
      sentAt: new Date(Date.parse(E2E_NOW) + i * 60_000).toISOString(),
      from: E2E_USER_SENDER,
    }));
    const msgsV2 = msgsV1.map((m, i) => (i === 9 ? { ...m, body: "Edited message 10 in channel" } : m));

    const socket = await routeHumanSocket(page);
    await installWorkspaceStubs(page, {
      spaces: [E2E_SPACE],
      channels: [
        { ...E2E_CHANNEL, id: "channel-general", name: "general", updatedAt: E2E_NOW, messageCount: 10, lastMessageSequence: 10, historyHeadSequence: 10, contentAuthority: { protocolVersion: 1, contentRevision: 1 } },
      ],
    });
    await fixtureJson(page, "hist-general", "**/api/xmatrix/channels/channel-general/history**", {
      messages: msgsV1,
      hasMore: false,
      historyHeadSequence: 10,
      contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    });

    // Visit 1: persist productTailCache at contentRevision=1.
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
    await expect(page.locator('[id="message:rev-10"]')).toBeVisible();
    await conversationOpened(page);
    await page.waitForTimeout(500);

    // Visit 2: hold the HTTP history read so disk hydration is active when contentRevision advances 1 -> 2.
    await fixtureRule(page, {
      id: "hist-general",
      pattern: "**/api/xmatrix/channels/channel-general/history**",
      responder: {
        kind: "deferred",
        json: {
          messages: msgsV2,
          hasMore: false,
          historyHeadSequence: 10,
          contentAuthority: { protocolVersion: 1, contentRevision: 2 },
        },
      },
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator('[id="message:rev-10"]')).toBeVisible();
    await conversationOpened(page);

    await startFrameRecorder(page, '[data-channel-row-id="channel-general"].app-channel-row-active');
    socket.send({
      type: "channel_updated",
      channel: {
        ...E2E_CHANNEL,
        id: "channel-general",
        name: "general",
        updatedAt: E2E_NOW,
        messageCount: 10,
        lastMessageSequence: 10,
        historyHeadSequence: 10,
        contentAuthority: { protocolVersion: 1, contentRevision: 2 },
      },
    });
    await page.waitForTimeout(150);
    await releaseFixture(page, "hist-general");
    await expect(page.locator(".app-message-timeline").getByText("Edited message 10 in channel")).toBeVisible();
    const revFrames = (await readFrames(page)).filter((frame) => frame.open);
    expect(revFrames.length).toBeGreaterThan(0);
    expect(revFrames.filter((frame) => frame.visibleRowCount === 0 || frame.visibleTextLen === 0)).toEqual([]);
    expect(revFrames.filter((frame) => frame.emptyVisible)).toEqual([]);

    // Hard-delete immediately (<1s staleTime window, same historyHeadSequence=10):
    // must bypass the 1s query cache, remove rev-10 cleanly, and produce 0 empty frames.
    await fixtureJson(page, "hist-general", "**/api/xmatrix/channels/channel-general/history**", {
      messages: msgsV2.slice(0, 9),
      hasMore: false,
      historyHeadSequence: 10,
      contentAuthority: { protocolVersion: 1, contentRevision: 3 },
    }, { delayMs: 250 });
    await startFrameRecorder(page, '[data-channel-row-id="channel-general"].app-channel-row-active');
    socket.send({
      type: "channel_message_updated",
      channelId: "channel-general",
      contentAuthority: { protocolVersion: 1, contentRevision: 3 },
      message: {
        ...msgsV2[9],
        deletedAt: new Date(Date.parse(E2E_NOW) + 999_000).toISOString(),
      },
    });
    await expect(page.locator('[id="message:rev-10"]')).toHaveCount(0);
    await expect(page.locator('[id="message:rev-9"]')).toBeVisible();
    await page.waitForTimeout(350);
    // Confirm rev-10 was never resurrected by the HTTP rebuild.
    await expect(page.locator('[id="message:rev-10"]')).toHaveCount(0);
    const immediateDelFrames = (await readFrames(page)).filter((frame) => frame.open);
    expect(immediateDelFrames.length).toBeGreaterThan(0);
    expect(immediateDelFrames.filter((frame) => frame.visibleRowCount === 0 || frame.visibleTextLen === 0)).toEqual([]);
    expect(immediateDelFrames.filter((frame) => frame.emptyVisible)).toEqual([]);

    // Hard-delete after >1.2s (past query staleTime) with a slow 400ms HTTP rebuild:
    // must remove rev-2 cleanly in place with 0 empty frames.
    await page.waitForTimeout(1_200);
    await fixtureJson(page, "hist-general", "**/api/xmatrix/channels/channel-general/history**", {
      messages: msgsV2.slice(0, 9).filter((m) => m.messageId !== "rev-2"),
      hasMore: false,
      historyHeadSequence: 10,
      contentAuthority: { protocolVersion: 1, contentRevision: 4 },
    }, { delayMs: 400 });
    await startFrameRecorder(page, '[data-channel-row-id="channel-general"].app-channel-row-active');
    socket.send({
      type: "channel_message_updated",
      channelId: "channel-general",
      contentAuthority: { protocolVersion: 1, contentRevision: 4 },
      message: {
        ...msgsV2[1],
        deletedAt: new Date(Date.parse(E2E_NOW) + 1_200_000).toISOString(),
      },
    });
    await expect(page.locator('[id="message:rev-2"]')).toHaveCount(0);
    await expect(page.locator('[id="message:rev-9"]')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.locator('[id="message:rev-2"]')).toHaveCount(0);
    const delayedDelFrames = (await readFrames(page)).filter((frame) => frame.open);
    expect(delayedDelFrames.length).toBeGreaterThan(0);
    expect(delayedDelFrames.filter((frame) => frame.visibleRowCount === 0 || frame.visibleTextLen === 0)).toEqual([]);
    expect(delayedDelFrames.filter((frame) => frame.emptyVisible)).toEqual([]);
  });

  test("combined: hasMore=true tail with near-end pending question and tall paragraphs has zero fake top spacer and zero handover drift", async ({ page }) => {
    const tail10 = Array.from({ length: 10 }, (_, i) => {
      const seq = 81 + i;
      const base = {
        messageId: `combo-${seq}`,
        channelId: "channel-general",
        sequence: seq,
        body: `## Section ${seq}\n\n${"Detailed discussion paragraph about architecture and timeline rendering. ".repeat(6)}`,
        sentAt: new Date(Date.parse(E2E_NOW) + i * 660_000).toISOString(),
        from: E2E_USER_SENDER,
      };
      if (seq === 89) {
        return {
          ...base,
          body: "Please confirm the release target.",
          metadata: { kind: "xmatrix.questionnaire.v1", questions: [{ label: "Confirm release target?" }] },
        };
      }
      return base;
    });

    await installWorkspaceStubs(page, {
      spaces: [E2E_SPACE],
      channels: [
        { ...E2E_CHANNEL, id: "channel-general", name: "general", updatedAt: E2E_NOW, messageCount: 90, lastMessageSequence: 90, historyHeadSequence: 90, contentAuthority: { protocolVersion: 1, contentRevision: 1 } },
        { ...E2E_CHANNEL, id: "channel-quiet", name: "quiet", updatedAt: E2E_NOW },
      ],
    });
    await fixtureJson(page, "combo-tail", "**/api/xmatrix/channels/channel-general/history**", {
      messages: tail10,
      hasMore: true,
      historyHeadSequence: 90,
      contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    });

    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Confirm release target?", exact: true })).toBeVisible();
    await conversationOpened(page);

    await clickChannel(page, "channel-quiet");
    await expect(page.locator('[data-channel-row-id="channel-quiet"].app-channel-row-active')).toBeVisible();

    await recordPaintedTimelineFrames(page, '[data-channel-row-id="channel-general"].app-channel-row-active');
    await startFrameRecorder(page, '[data-channel-row-id="channel-general"].app-channel-row-active');
    await clickChannel(page, "channel-general");
    await expect(page.getByRole("heading", { name: "Confirm release target?", exact: true })).toBeInViewport();
    await conversationOpened(page);

    const rowId = "message:combo-89";
    const painted = (await paintedTimelineFrames(page)).filter((frame) => frame.open);
    expect(painted.some((frame) => !frame.opening)).toBe(true);
    expect(painted.filter((frame) => frame.tops[rowId] === undefined)).toEqual([]);
    expect(paintedRowMoves(painted).filter((move) => move.row === rowId)).toEqual([]);

    const stability = (await readFrames(page)).filter((frame) => frame.open);
    expect(stability.filter((frame) => frame.topSpacerHeight > 0)).toEqual([]);
    expect(stability.filter((frame) => frame.visibleRowCount === 0 || frame.visibleTextLen === 0)).toEqual([]);
  });
});
