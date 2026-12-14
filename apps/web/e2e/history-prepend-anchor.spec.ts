import { expect, test, type Page } from "./fixtures";
import { fixtureRule, releaseFixture } from "./in-page-api-fixtures";
import {
  CHANNEL_HISTORY_PAGES_RULE,
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  conversationOpened,
  installWorkspaceStubs,
  requestedHistoryCursors,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);
// A measured reading-position jump must block release on its first attempt,
// rather than becoming a successful stable gate after a retry.
test.describe.configure({ retries: 0 });

/* Rows of uneven height, three hours apart. The prepended page is measured
   rather than estimated, the old first row loses its day divider once its
   same-day predecessor arrives, and the last page retires the older-history
   loader above the list: every way the reader's message used to jump. */
const HISTORY = Array.from({ length: 56 }, (_, index) => ({
  messageId: `message-anchor-${index + 1}`,
  channelId: E2E_CHANNEL.id,
  sequence: index + 1,
  body: `Message ${index + 1}. ${"Channel history content that wraps. ".repeat(1 + ((index * 7) % 9))}`,
  sentAt: new Date(Date.parse(E2E_NOW) - (56 - index) * 3 * 60 * 60 * 1_000).toISOString(),
  from: E2E_USER_SENDER,
}));

/* `prepended`: the older page has reached the DOM - its rows, the
   virtualizer's prepend margin, or the scroll that absorbs it. */
type Frame = { elapsedMs: number; textTop: number | null; scrollTop: number; maxScrollTop: number; prepended: boolean };

/**
 * Scroll to `startScrollTop` (which pages in 47 and older), then scroll up by
 * `step` once per frame and sample, as each frame paints, where the text of the
 * first message visible at the start sits on screen.
 */
async function sampleReaderAcrossPrepend(
  page: Page,
  options: { startScrollTop: number; step: number; frames: number; cpuRate?: number },
): Promise<Frame[]> {
  const timeline = page.locator(".app-message-timeline");
  if (options.step === 0) {
    // A slow handover can auto-fill the older page before the very first
    // sample. Deliver it with the positioning wheel so the stationary case
    // always has a real before frame. Moving readers keep the warm page.
    const tailSize = 10;
    await openHeldOlderHistoryTail(page, {
      tailRuleId: "stationary-history-tail",
      tailSize,
      olderRuleId: CHANNEL_HISTORY_PAGES_RULE,
      olderMessages: HISTORY.slice(0, -tailSize),
    });
    await releaseFixture(page, CHANNEL_HISTORY_PAGES_RULE, "wheel");
  } else {
    // Keep a 10-row initial tail (which fills the desktop viewport) and a 20-row
    // older page so the 40x CPU-throttled scroll test starts right beside the
    // prepend boundary without jumping across 40 virtualized rows under throttle.
    const tailSize = 10;
    const channel = {
      ...E2E_CHANNEL,
      messageCount: HISTORY.length,
      lastMessageSequence: HISTORY.length,
      updatedAt: E2E_NOW,
    };
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
    await fixtureRule(page, {
      id: "moving-history-tail",
      pattern: `**/api/xmatrix/channels/${channel.id}/history**`,
      responder: { kind: "static", json: { hasMore: true, messages: HISTORY.slice(-tailSize) } },
    });
    await fixtureRule(page, {
      id: CHANNEL_HISTORY_PAGES_RULE,
      pattern: new RegExp(`/api/xmatrix/channels/${channel.id}/history\\?.*(?:beforePosition|beforeSequence)=`),
      responder: { kind: "static", json: { hasMore: false, messages: HISTORY.slice(HISTORY.length - tailSize - 20, -tailSize) } },
    });
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", {
      waitUntil: "domcontentloaded",
    });
    await expect(timeline.getByText("Message 56.", { exact: false })).toBeVisible();
    // Let the virtual list take over before throttling and scrolling. Its
    // initial bottom alignment (#1893) can otherwise undo the first scroll.
    await conversationOpened(page);
  }

  // A constrained renderer exposes delayed virtualizer measurements that
  // otherwise finish between our scroll and the next painted frame.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: options.cpuRate ?? 8 });

  let frames: Frame[];
  try {
    frames = await timeline.evaluate(async (root, { startScrollTop, step, frames: count }) => {
      const startedAt = performance.now();
      root.dispatchEvent(new WheelEvent("wheel", { deltaY: -1, bubbles: true }));
      root.scrollTo({ top: startScrollTop });
      const rootTop = root.getBoundingClientRect().top;
      const row = [...root.querySelectorAll<HTMLElement>("[id^='message:']")]
        .find((candidate) => candidate.getBoundingClientRect().top >= rootTop);
      const label = row?.textContent?.match(/Message \d+\./)?.[0];
      if (!row || !label) throw new Error("no visible message");
      const textTop = () => {
        const current = document.getElementById(row.id);
        if (!current) return null;
        const walker = document.createTreeWalker(current, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.textContent?.includes(label)) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          return range.getBoundingClientRect().top - root.getBoundingClientRect().top;
        }
        return null;
      };
      const sample = () => {
        const list = root.querySelector<HTMLElement>("[data-testid='virtuoso-item-list']");
        return {
          elapsedMs: performance.now() - startedAt,
          textTop: textTop(),
          scrollTop: root.scrollTop,
          maxScrollTop: root.scrollHeight - root.clientHeight,
          prepended: Boolean(document.getElementById("message:message-anchor-46")) ||
            (list !== null && list.style.marginTop !== "" && list.style.marginTop !== "0px") ||
            root.scrollTop > 5_000,
        };
      };
      // Read in the task after the frame, as painted-timeline-frames.ts does.
      // Installing an observer changes the layout delivery order we must test.
      const afterFrame = new MessageChannel();
      const painted = () => new Promise<ReturnType<typeof sample>>((resolve) => {
        afterFrame.port1.onmessage = () => resolve(sample());
        requestAnimationFrame(() => afterFrame.port2.postMessage(null));
      });
      const samples = [sample()];
      for (let frame = 0; frame < count; frame += 1) {
        if (step !== 0) {
          root.dispatchEvent(new WheelEvent("wheel", { deltaY: -step, bubbles: true }));
          root.scrollTop -= step;
        }
        samples.push(await painted());
      }
      afterFrame.port1.close();
      afterFrame.port2.close();
      return samples;
    }, options);
  } finally {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }).catch(() => {});
  }

  await test.info().attach("painted-history-frames", {
    body: JSON.stringify(frames), contentType: "application/json",
  });
  expect(await requestedHistoryCursors(page)).toContain(47);
  for (const frame of frames) expect(frame.textTop).not.toBeNull();
  return frames;
}

test("loading an older page keeps the message the reader is looking at in place", async ({ page }) => {
  const frames = await sampleReaderAcrossPrepend(page, { startScrollTop: 120, step: 0, frames: 90 });
  // The page lands while nobody scrolls: every painted frame from then on
  // shows the text exactly where it was just before - no flash, no jump.
  const prependedAt = frames.findIndex((frame) => frame.prepended);
  expect(prependedAt).toBeGreaterThan(0);
  const before = frames[prependedAt - 1]!.textTop!;
  for (const frame of frames.slice(prependedAt)) {
    expect(Math.abs(frame.textTop! - before)).toBeLessThanOrEqual(1);
  }
});

for (const { direction, step, startScrollTop, frames: frameCount } of [
  { direction: "up", step: 40, startScrollTop: 300, frames: 24 },
  // The ten-row tail has less room below the reader (compact document rows leave
  // ~240–279px below scrollTop=60). Stop before the near-bottom clamp/snap zone,
  // where reaching the end would otherwise look like a stuck or thrown anchor.
  { direction: "down", step: -30, startScrollTop: 60, frames: 6 },
]) {
  test(`a reader scrolling ${direction} through the prepend is never pulled back or thrown`, async ({ page }) => {
    const frames = await sampleReaderAcrossPrepend(page, { startScrollTop, step, frames: frameCount, cpuRate: 40 });
    const prependedAt = frames.findIndex((frame) => frame.prepended);
    expect(prependedAt).toBeGreaterThan(0);
    // From the last frame before the page to the end of the gesture.
    for (let index = prependedAt; index < frames.length; index += 1) {
      if (step < 0) expect(frames[index - 1]!.maxScrollTop - frames[index - 1]!.scrollTop)
        .toBeGreaterThanOrEqual(Math.abs(step));
      const moved = (frames[index]!.textTop! - frames[index - 1]!.textTop!) * Math.sign(step);
      // Text follows either direction by at most the requested step per frame.
      expect(moved, JSON.stringify(frames)).toBeGreaterThanOrEqual(-1);
      expect(moved, JSON.stringify(frames)).toBeLessThanOrEqual(Math.abs(step) + 1);
    }
    // And the anchor does not hold the reader still once the page has landed.
    const after = frames.slice(prependedAt + 2);
    const travelled = (after.at(-1)!.textTop! - after[0]!.textTop!) * Math.sign(step);
    expect(travelled, JSON.stringify(frames)).toBeGreaterThan((after.length - 1) * Math.abs(step) * 0.75);
  });
}

async function openHeldOlderHistoryTail(
  page: Page,
  options: { tailRuleId: string; tailSize?: number; olderRuleId: string; olderMessages: typeof HISTORY },
) {
  const tail = HISTORY.slice(-(options.tailSize ?? 16));
  const channel = {
    ...E2E_CHANNEL,
    messageCount: HISTORY.length,
    lastMessageSequence: HISTORY.length,
    updatedAt: E2E_NOW,
  };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureRule(page, {
    id: options.tailRuleId,
    pattern: `**/api/xmatrix/channels/${channel.id}/history**`,
    responder: { kind: "static", json: { hasMore: true, messages: tail } },
  });
  await fixtureRule(page, {
    id: options.olderRuleId,
    pattern: new RegExp(`/api/xmatrix/channels/${channel.id}/history\\?.*(?:beforePosition|beforeSequence)=`),
    responder: { kind: "deferred", json: { hasMore: false, messages: options.olderMessages } },
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", {
    waitUntil: "domcontentloaded",
  });
  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByText("Message 56.", { exact: false })).toBeVisible();
  await conversationOpened(page);
  return timeline;
}

test("scrolling down while older messages above have not loaded yet never jitters or snaps back", async ({ page }) => {
  // Serve the initial tail with hasMore=true, and hold older-history requests
  // pending so messages above remain unloaded while the reader scrolls down.
  const timeline = await openHeldOlderHistoryTail(page, {
    tailRuleId: "history-tail-with-unloaded-above",
    olderRuleId: "history-older-held",
    olderMessages: [],
  });

  // Scroll up to the top of the loaded tail so older history starts loading
  // and continuous reading mode is active.
  await timeline.evaluate((root) => {
    root.dispatchEvent(new WheelEvent("wheel", { deltaY: -120, bubbles: true }));
    root.scrollTop = 80;
  });
  await expect(page.getByTestId("older-history-loader")).toBeVisible();

  // Wait past the short wheel-input window (140ms) to exercise momentum /
  // scrollbar-drag scrolling while older messages above are still unloaded.
  await page.waitForTimeout(250);

  const trace = await timeline.evaluate(async (root) => {
    const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const samples: Array<{ before: number; after: number; max: number }> = [];
    for (let step = 0; step < 12; step += 1) {
      const max = root.scrollHeight - root.clientHeight;
      const before = root.scrollTop;
      if (max - before < 60) break;
      // Simulate scrollbar drag / momentum scroll (no per-frame wheel event)
      // plus a subtle above-viewport height nudge on alternating frames.
      if (step % 3 === 1) {
        const firstRow = root.querySelector<HTMLElement>("[id^='message:']");
        if (firstRow && firstRow.getBoundingClientRect().bottom <= root.getBoundingClientRect().top) {
          firstRow.style.paddingBottom = `${(step + 1) * 4}px`;
        }
      }
      root.scrollTop = Math.min(max, before + 75);
      await nextFrame();
      await nextFrame();
      samples.push({ before, after: root.scrollTop, max });
    }
    return samples;
  });

  await releaseFixture(page, "history-older-held");
  expect(trace.length).toBeGreaterThanOrEqual(4);
  for (const sample of trace) {
    // Every downward step must hold its downward progress without snapping back.
    expect(sample.after, JSON.stringify(trace)).toBeGreaterThanOrEqual(sample.before + 50);
  }
  await expect(timeline.getByText("Message 56.", { exact: false })).toBeVisible();
});

test("older history renders only an in-place skeleton while loading and keeps existing messages fixed before, during, and after load", async ({ page }) => {
  const timeline = await openHeldOlderHistoryTail(page, {
    tailRuleId: "history-tail-in-place-skeleton",
    olderRuleId: "history-older-in-place-skeleton-held",
    olderMessages: HISTORY.slice(0, -16),
  });

  // Before loading: no "Earlier messages" chrome or skeleton disrupts the page layout.
  await expect(page.getByTestId("older-history-loader")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Earlier messages" })).toHaveCount(0);
  await expect(timeline.getByText("Loading earlier messages")).toHaveCount(0);

  const measureFirstVisibleMessage = () => timeline.evaluate((root) => {
    const rootTop = root.getBoundingClientRect().top;
    const row = [...root.querySelectorAll<HTMLElement>("[id^='message:']")]
      .find((candidate) => candidate.getBoundingClientRect().top >= rootTop);
    if (!row) return null;
    return {
      id: row.id,
      top: row.getBoundingClientRect().top - rootTop,
      scrollTop: root.scrollTop,
    };
  });
  const measureRowTop = (rowId: string) => timeline.evaluate((root, id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    return el.getBoundingClientRect().top - root.getBoundingClientRect().top;
  }, rowId);

  // Position near top without triggering loading first? Scrolling triggers the held fetch;
  // capture the visible anchor immediately in the same turn before React mounts the skeleton.
  const beforeMount = await timeline.evaluate((root) => {
    root.scrollTop = 240;
    const rootTop = root.getBoundingClientRect().top;
    const row = [...root.querySelectorAll<HTMLElement>("[id^='message:']")]
      .find((candidate) => candidate.getBoundingClientRect().top >= rootTop);
    if (!row) throw new Error("no visible message before skeleton mount");
    const snap = { id: row.id, top: row.getBoundingClientRect().top - rootTop };
    root.dispatchEvent(new WheelEvent("wheel", { deltaY: -120, bubbles: true }));
    return snap;
  });

  // Loading state renders native in-place message skeleton rows (no button/spinner copy).
  const skeleton = page.getByTestId("older-history-loader");
  await expect(skeleton).toBeVisible();
  await expect(skeleton.locator(".app-message-skeleton-row").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Earlier messages" })).toHaveCount(0);
  await expect(skeleton.getByText("Loading earlier messages")).toHaveCount(0);

  // Existing content on screen stayed pinned when the skeleton mounted.
  const duringLoadTop = await measureRowTop(beforeMount.id);
  expect(duringLoadTop).not.toBeNull();
  expect(Math.abs(duringLoadTop! - beforeMount.top)).toBeLessThanOrEqual(1);

  // Scroll up to view the in-place skeleton right above the first loaded message (Message 41).
  await timeline.evaluate((root) => { root.scrollTop = 0; });
  await expect(timeline.getByText("Message 41.", { exact: false })).toBeVisible();
  const firstLoadedBefore = await measureFirstVisibleMessage();
  expect(firstLoadedBefore).not.toBeNull();
  expect(firstLoadedBefore!.top).toBeGreaterThan(40);

  // Release older messages: they replace the skeleton in place without shifting Message 41.
  await releaseFixture(page, "history-older-in-place-skeleton-held");
  await expect(skeleton).toHaveCount(0);
  await expect.poll(async () => timeline.evaluate(() => Boolean(document.getElementById("message:message-anchor-40")))).toBe(true);

  const firstLoadedAfter = await measureRowTop(firstLoadedBefore!.id);
  expect(firstLoadedAfter).not.toBeNull();
  expect(Math.abs(firstLoadedAfter! - firstLoadedBefore!.top)).toBeLessThanOrEqual(1);
});
