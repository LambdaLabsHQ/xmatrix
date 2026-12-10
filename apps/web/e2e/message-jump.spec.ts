import { expect, test, type Page } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  channelHistoryFixture,
  conversationOpened,
  installWorkspaceStubs,
  openGeneralChannelWithPagedHistory,
  routeChannelHistoryPages,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

/* The target message sits far outside the first history page on purpose:
   jumping to an older message via an internal message link must page history
   until the target row exists and land with the row visible and centred. */
const MESSAGE_COUNT = 56;
const HEAD_TARGET_SEQUENCE = 3;
/* Deep enough that paging puts it in the middle of the loaded window:
   a landing clamped to index 0, or that never moved, cannot fake this one. */
const MID_TARGET_SEQUENCE = 30;
const NEWEST_BODY_PREFIX = "The newest message links to an older one:";
const CHANNEL_PATH = "/app/personal-sspaceperso/channels/general-cchannelgen";
const ORIGIN = `http://localhost:${process.env.PLAYWRIGHT_PORT || 4611}`;

type HistoryMessage = {
  messageId: string;
  channelId: string;
  sequence: number;
  body: string;
  sentAt: string;
  from: typeof E2E_USER_SENDER;
};

function messageIdFor(sequence: number) {
  return `message-jump-${sequence}`;
}

function linkHrefFor(sequence: number) {
  return `${ORIGIN}${CHANNEL_PATH}#message:${messageIdFor(sequence)}`;
}

function historyFixture(options: { targetSequence: number }): HistoryMessage[] {
  const messages: HistoryMessage[] = channelHistoryFixture(MESSAGE_COUNT, "message-jump").map((message) => ({
    ...message,
    // Compact 5.0 document rows are shorter than legacy chat bubbles; give each
    // row enough vertical content so the 10-row first page fills the viewport
    // without auto-filling the older page before a jump is clicked.
    body: `${message.body}\n\n${"Additional document paragraph for realistic vertical height. ".repeat(3)}`,
  }));
  const newest = messages[messages.length - 1]!;
  newest.body = `${NEWEST_BODY_PREFIX} [see message ${options.targetSequence}](${linkHrefFor(options.targetSequence)})`;
  return messages;
}

async function installOlderHistoryHold(page: Page) {
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    let releaseHold: (() => void) | null = null;
    let releasedEarly = false;
    let seekSeen = false;
    let seekDone = false;
    let onResolved: (() => void) | null = null;
    const triggerRelease = () => {
      if (releaseHold) {
        const fn = releaseHold;
        releaseHold = null;
        fn();
      } else {
        releasedEarly = true;
      }
    };
    (window as unknown as Record<string, unknown>).__olderHistoryHold = {
      hasSeenSeek: () => seekSeen,
      isSeekDone: () => seekDone,
      release: triggerRelease,
      releaseAndNotify: () => new Promise<void>((resolve) => {
        onResolved = resolve;
        triggerRelease();
      }),
    };
    window.fetch = async (...args) => {
      const target = args[0];
      const url = typeof target === "string" ? target : String((target as Request).url);
      if (!url.includes("beforeSequence=") && !url.includes("beforePosition=")) {
        return originalFetch(...args);
      }
      seekSeen = true;
      window.fetch = originalFetch;
      if (!releasedEarly) {
        await new Promise<void>((resolve) => {
          releaseHold = resolve;
        });
      }
      try {
        const response = await originalFetch(...args);
        requestAnimationFrame(() => {
          onResolved?.();
        });
        return response;
      } finally {
        seekDone = true;
      }
    };
  });
}

async function openChannel(
  page: Page,
  history: HistoryMessage[],
  beforeGoto?: () => Promise<void>,
) {
  if (beforeGoto) {
    const channel = {
      ...E2E_CHANNEL,
      messageCount: history.length,
      lastMessageSequence: history.length,
      updatedAt: E2E_NOW,
    };
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
    await routeChannelHistoryPages(page, history);
    await beforeGoto();
    await page.goto(CHANNEL_PATH, { waitUntil: "domcontentloaded" });
  } else {
    await openGeneralChannelWithPagedHistory(page, history);
  }
  await expect(page.locator(".app-message-timeline").getByText(NEWEST_BODY_PREFIX)).toBeVisible();
}

function messageRow(page: Page, sequence: number) {
  return page.locator(`#message\\:${messageIdFor(sequence)}`);
}

function messageLink(page: Page, sequence: number) {
  return page.locator(`a[href="${linkHrefFor(sequence)}"]`);
}

async function expectLandedOn(page: Page, sequence: number) {
  const row = messageRow(page, sequence);
  await expect(row).toBeVisible();
  await expect(row).toHaveClass(/message-jump-highlight/);
  // Landed means "in the viewport", not merely "mounted somewhere".
  const inViewport = await row.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return rect.top < window.innerHeight && rect.bottom > 0;
  });
  expect(inViewport).toBe(true);
  // The tint closes with room below the message instead of touching its last
  // line or attachment card (user 2026-10-15).
  const roomBelow = await row.evaluate((element) => {
    const message = element.querySelector(".app-message-row");
    return message ? element.getBoundingClientRect().bottom - message.getBoundingClientRect().bottom : 0;
  });
  expect(roomBelow).toBeGreaterThanOrEqual(10);
}

/* Virtuoso's imperative index space is the data index. Passing an index from
   the wrong space is clamped into range rather than rejected, so a target near
   either end of the window cannot tell a correct landing from a clamped one.
   The mid target is deep inside the window and the landing is centred, so an
   off-by-firstItemIndex jump lands somewhere provably else. */
async function expectCentred(page: Page, sequence: number) {
  const placement = await messageRow(page, sequence).evaluate((element) => {
    const container = element.closest(".app-message-timeline");
    if (!(container instanceof HTMLElement)) throw new Error("timeline scroll container not found");
    const containerRect = container.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return {
      offsetFromCentre: Math.abs(
        (rect.top + rect.bottom) / 2 - (containerRect.top + containerRect.bottom) / 2
      ),
      containerHeight: containerRect.height,
    };
  });
  expect(placement.offsetFromCentre).toBeLessThan(placement.containerHeight * 0.3);
}

test("clicking an internal message link pages history and lands on the row", async ({ page }) => {
  const history = historyFixture({ targetSequence: HEAD_TARGET_SEQUENCE });
  await openChannel(page, history);

  // The target message is older than the first page, so it is not rendered yet.
  await expect(messageRow(page, HEAD_TARGET_SEQUENCE)).toHaveCount(0);

  await messageLink(page, HEAD_TARGET_SEQUENCE).click();
  await expectLandedOn(page, HEAD_TARGET_SEQUENCE);
});

test("a linked message in the middle of the loaded window is centred, not clamped", async ({ page }) => {
  const history = historyFixture({ targetSequence: MID_TARGET_SEQUENCE });
  await openChannel(page, history);
  await expect(messageRow(page, MID_TARGET_SEQUENCE)).toHaveCount(0);

  await messageLink(page, MID_TARGET_SEQUENCE).click();
  await expectLandedOn(page, MID_TARGET_SEQUENCE);
  await expectCentred(page, MID_TARGET_SEQUENCE);

  // A landing that never moved would have left the tail on screen.
  await expect(page.locator(".app-message-timeline").getByText(NEWEST_BODY_PREFIX)).not.toBeInViewport();
  // A landing clamped to index 0 would have put the oldest loaded row on screen.
  await expect(messageRow(page, 1)).not.toBeInViewport();
});

test("a message link clicked while the conversation is still opening is centred", async ({ page }) => {
  const history = historyFixture({ targetSequence: MID_TARGET_SEQUENCE });
  await page.addInitScript((href) => {
    const observer = new MutationObserver(() => {
      const link = document.querySelector<HTMLAnchorElement>(`a[href="${href}"]`);
      if (!link) return;
      observer.disconnect();
      link.click();
    });
    observer.observe(document, { childList: true, subtree: true });
  }, linkHrefFor(MID_TARGET_SEQUENCE));
  // Not openChannel: the jump may leave the newest message before it is seen.
  await openGeneralChannelWithPagedHistory(page, history);

  await expectLandedOn(page, MID_TARGET_SEQUENCE);
  await expectCentred(page, MID_TARGET_SEQUENCE);
  await expect(page.locator(".app-message-timeline").getByText(NEWEST_BODY_PREFIX)).not.toBeInViewport();
});

test("clicking the same message link again mid-landing still lands", async ({ page }) => {
  const history = historyFixture({ targetSequence: MID_TARGET_SEQUENCE });
  // Hold the first older-history page (whether triggered by background pre-warm
  // or the jump itself) until the first click arms the jump, then fire a second
  // click mid-landing as the response resolves. Installed after workspace stubs
  // so it wraps the in-page API fixture fetch layer.
  await openChannel(page, history, () => installOlderHistoryHold(page));

  const clicks = await page.evaluate(async (options) => {
    const anchor = () => document.querySelector<HTMLAnchorElement>(`a[href="${options.href}"]`);
    const clicked: string[] = [];
    const probe = (window as unknown as { __olderHistoryHold: { releaseAndNotify: () => Promise<void> } }).__olderHistoryHold;
    anchor()?.click();
    clicked.push("first");
    await probe.releaseAndNotify();
    const link = anchor();
    if (link) {
      link.click();
      clicked.push("settling");
    }
    return clicked;
  }, { href: linkHrefFor(MID_TARGET_SEQUENCE) });
  expect(clicks).toEqual(["first", "settling"]);

  await expectLandedOn(page, MID_TARGET_SEQUENCE);
});

test("a second click on the same message link jumps again", async ({ page }) => {
  const history = historyFixture({ targetSequence: HEAD_TARGET_SEQUENCE });
  await openChannel(page, history);

  await messageLink(page, HEAD_TARGET_SEQUENCE).click();
  await expectLandedOn(page, HEAD_TARGET_SEQUENCE);

  // The reader scrolls back down; a landed message is held until they do.
  const timeline = page.locator(".app-message-timeline");
  await timeline.hover();
  for (let step = 0; step < 40; step += 1) await page.mouse.wheel(0, 2_000);
  await expect(page.locator(".app-message-timeline").getByText(NEWEST_BODY_PREFIX)).toBeInViewport();

  // Every click arms its own jump. The URL hash left over from the first jump
  // must never be able to swallow the second one.
  await messageLink(page, HEAD_TARGET_SEQUENCE).click();
  await expectLandedOn(page, HEAD_TARGET_SEQUENCE);
});

/* Rows above a landed message keep changing height after the landing: a
   private result card loads its content, an image decodes. The list does not
   compensate for rows above the viewport while nobody scrolls, so the landed
   message used to slide off screen a second after it was highlighted
   (user recording 2026-11-04). It stays where it landed until something else
   scrolls the timeline. */
test("a landed message stays put while rows above it grow", async ({ page }) => {
  const history = historyFixture({ targetSequence: MID_TARGET_SEQUENCE });
  await openChannel(page, history);
  await messageLink(page, MID_TARGET_SEQUENCE).click();
  await expectLandedOn(page, MID_TARGET_SEQUENCE);

  const topOf = () => messageRow(page, MID_TARGET_SEQUENCE).evaluate((element) => element.getBoundingClientRect().top);
  const landedTop = await topOf();
  // Two rows above it each grow, one after the other, as late cards do.
  for (const sequence of [MID_TARGET_SEQUENCE - 1, MID_TARGET_SEQUENCE - 2]) {
    await messageRow(page, sequence).evaluate((element) => {
      const grown = document.createElement("div");
      grown.style.height = "320px";
      (element.lastElementChild ?? element).appendChild(grown);
    });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(Math.abs((await topOf()) - landedTop)).toBeLessThan(1);
  }

  // The reader's own scrolling takes the timeline back from the hold.
  const timeline = page.locator(".app-message-timeline");
  await timeline.hover();
  for (let step = 0; step < 40; step += 1) await page.mouse.wheel(0, 2_000);
  await expect(timeline.getByText(NEWEST_BODY_PREFIX)).toBeInViewport();
});

test("scrolling cancels an in-flight message jump so a late seek never pulls the reader back", async ({ page }) => {
  const history = historyFixture({ targetSequence: MID_TARGET_SEQUENCE });
  // Hold the older-history fetch (including background pre-warm / auto-fill that
  // the jump joins) until after the reader has scrolled, then let it resolve so
  // a stale jump would visibly yank the reader back into history. Installed after
  // workspace stubs so it wraps the in-page API fixture fetch layer.
  await openChannel(page, history, () => installOlderHistoryHold(page));
  await conversationOpened(page);

  await messageLink(page, MID_TARGET_SEQUENCE).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __olderHistoryHold: { hasSeenSeek: () => boolean } }).__olderHistoryHold.hasSeenSeek()))
    .toBe(true);

  // The reader scrolls while the seek is still in flight.
  const timeline = page.locator(".app-message-timeline");
  await timeline.hover();
  await page.mouse.wheel(0, -120);
  await page.mouse.wheel(0, 120);

  // Let the held seek response arrive; it must not pull the timeline back.
  await page.evaluate(() => (window as unknown as { __olderHistoryHold: { release: () => void } }).__olderHistoryHold.release());
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __olderHistoryHold: { isSeekDone: () => boolean } }).__olderHistoryHold.isSeekDone()))
    .toBe(true);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

  await expect(timeline.getByText(NEWEST_BODY_PREFIX)).toBeInViewport();
  await expect(messageRow(page, MID_TARGET_SEQUENCE)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe("");
});
