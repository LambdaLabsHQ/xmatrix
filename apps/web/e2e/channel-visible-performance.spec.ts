import { expect, test, type Page } from "./fixtures";
import { assertSwitchVisible, buildChannelRow, buildSwitchBundle, buildSwitchMessages, completedSwitchTiming, deferAllChannelReads, openWithPendingMemory, recordSwitchTiming, SAMPLE_TAIL_LIMIT, SWITCH_SLICE_TEXT } from "./memory-switch-fixtures";
import { paintedTimelineFrames, recordPaintedTimelineFrames } from "./painted-timeline-frames";
import {
  E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, E2E_USER_SENDER,
  channelHistoryFixture, conversationOpened, expectEmptyConversation, fixtureJson, fixtureRequestBodies, fixtureRequests, fixtureRule,
  installWorkspaceStubs, releaseFixture, routeHumanSocket,
} from "./workspace-fixtures";

test.use({ ...E2E_DESKTOP_CONTEXT, trace: "off" });

const OPEN_DELAY_MS = 500;
const cases = ["warm", "partial", "cold"] as const;
const targets = cases.flatMap(kind => [1, 2].map(i => ({ kind, id: `channel-${kind}-${i}` })));

function tail({ id }: { id: string }) {
  return {
    channelId: id, hasMore: false, historyHeadSequence: 1, emptyMemoryContext: true,
    contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    messages: [{ channelId: id, messageId: id, sequence: 1, from: E2E_USER_SENDER, sentAt: E2E_NOW, body: `Reading ${id}` }],
  };
}

async function switchTime(page: Page, id: string, messageId = id, text = `Reading ${id}`) {
  const row = `[data-channel-row-id="${id}"]`;
  const box = await page.locator(row).boundingBox();
  if (!box) throw new Error(`Missing sidebar row ${id}`);
  await recordPaintedTimelineFrames(page, row + ".app-channel-row-active");
  await page.evaluate(() => {
    window.addEventListener("pointerdown", () => performance.mark("switch-start"), { once: true, capture: true });
  });
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator(".app-message-timeline").getByText(text, { exact: true }).first()).toBeInViewport();
  const start = await page.evaluate(() => performance.getEntriesByName("switch-start").at(-1)!.startTime);
  const first = (await paintedTimelineFrames(page)).find(frame => frame.at >= start && frame.open && frame.tops[`message:${messageId}`] !== undefined);
  if (!first) throw new Error(`No painted message for ${id}`);
  return first.at - start;
}

// Keep the network delay fixed and outside the warm budgets. Every target is
// opened exactly once per workspace, so the cold sample cannot become a reopen.
test("sidebar click to visible message stays within the warm, partial and cold budgets", async ({ page }) => {
  test.setTimeout(150_000);
  const samples: Record<typeof cases[number], number[]> = { warm: [], partial: [], cold: [] };
  await routeHumanSocket(page);
  const channels = targets.map(({ id }, i) => ({
    ...E2E_CHANNEL, id, name: id, slug: id, messageCount: 1, historyHeadSequence: 1,
    lastMessageSequence: 1, contentAuthority: tail({ id }).contentAuthority,
    updatedAt: new Date(Date.parse(E2E_NOW) - (i + 1) * 60_000).toISOString(),
  }));
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, ...channels] });
  await fixtureRule(page, {
    id: "limited-batch", pattern: "**/api/xmatrix/channels/tails",
    responder: { kind: "sequence", responses: ["warm", "partial"].map(kind => ({
      json: { tails: targets.filter(target => target.kind === kind).map(tail) },
    })) },
  });
  for (const target of targets) {
    await fixtureRule(page, {
      id: target.id, pattern: "**/api/xmatrix/channels/open",
      responder: { kind: "static", forChannelId: target.id, delayMs: OPEN_DELAY_MS, json: { history: tail(target) } },
    });
  }
  const storage = await page.context().newCDPSession(page);
  for (let round = 0; round < 15; round++) {
    await page.mouse.move(900, 500);
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
    // Wait for both the initial `warm` batch and the paced `partial` omission-retry batch (`HISTORY_WARMUP_BATCH_GAP_MS`).
    await expect.poll(async () => (await fixtureRequests(page, "limited-batch")).length).toBeGreaterThanOrEqual(2);
    for (const { kind, id } of targets) {
      samples[kind].push(await switchTime(page, id));
    }
    const origin = new URL(page.url()).origin;
    // The fixture log survives navigation in sessionStorage. Its previous two
    // requests must not satisfy the next round's warmup check.
    await page.evaluate(() => sessionStorage.clear());
    await page.goto("about:blank");
    await storage.send("Storage.clearDataForOrigin", { origin, storageTypes: "indexeddb,local_storage" });
  }
  await storage.detach();
  for (const kind of cases) {
    const times = samples[kind].sort((a, b) => a - b);
    const p50 = times[Math.ceil(times.length * 0.5) - 1]!;
    const p95 = times[Math.ceil(times.length * 0.95) - 1]!;
    console.log("[channel-visible-ms]", JSON.stringify({ kind, count: times.length, p50, p95 }));
    if (kind === "cold") expect(p50).toBeGreaterThanOrEqual(OPEN_DELAY_MS);
    const network = kind === "cold" ? OPEN_DELAY_MS : 0;
    expect.soft(p50, kind).toBeLessThan(network + 120);
    expect.soft(p95, kind).toBeLessThan(network + 250);
  }
});

// Unlike a batch with emptyMemoryContext, the first visit learns the
// empty links and cursor trail from separate requests. A return must use
// those answers immediately, even when the next read cannot complete.
test("a return with independently loaded Memory paints a cache hit on the first active frame", async ({ page }) => {
  const general = {
    ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1, historyHeadSequence: 1,
    contentAuthority: { protocolVersion: 1, contentRevision: 1 },
  };
  const quiet = { ...E2E_CHANNEL, id: "channel-quiet", name: "quiet" };
  await routeHumanSocket(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [general, quiet] });
  await recordSwitchTiming(page);
  // Keep background tails pending throughout. The catch-all {} simulates
  // a legacy Hub without batch support, which starts independent sidebar
  // /open reads of 25 rows while general is off screen.
  await fixtureRule(page, {
    id: "pending-sidebar-tails", pattern: "**/api/xmatrix/channels/tails",
    responder: { kind: "deferred", json: { tails: [] } },
  });
  await fixtureJson(page, "initial-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: channelHistoryFixture(1, "return"), hasMore: false,
    historyHeadSequence: 1, contentAuthority: general.contentAuthority,
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const message = page.locator('[id="message:return-1"]');
  await expect(message).toBeInViewport();
  await conversationOpened(page);
  await page.locator('[data-channel-row-id="channel-quiet"]').click();
  await expectEmptyConversation(page);
  await deferAllChannelReads(page, general.id);
  const row = '[data-channel-row-id="channel-general"]';
  await recordPaintedTimelineFrames(page, row + ".app-channel-row-active");
  await page.locator(row).click();
  await expect(message).toBeInViewport();
  await conversationOpened(page);
  const active = (await paintedTimelineFrames(page)).filter(frame => frame.open);
  expect(active.length).toBeGreaterThan(0);
  expect(active.filter(frame => frame.tops["message:return-1"] === undefined)).toEqual([]);
  await expect.poll(() => fixtureRequestBodies(page, "sample-timing")).toEqual([
    expect.objectContaining({ cache: "hit", messagesMs: 0 }),
  ]);
  await assertNoReplacementOpen(page, general.id);
});

for (const [scenario, description] of [
  ["fast", "a current batch arriving after selection fills an unopened Flow while its foreground read is pending"],
  ["touch", "a batch arriving between touch down and activation records message arrival before the frame"],
  ["stall", "a stalled switch reports its wait before a visible frame, exactly once"],
  ["leave", "a first selection from the list retains wait evidence when abandoned without a frame"],
  ["background", "backgrounding a stalled switch drops its post-resume visible timing while keeping the pre-background wait"],
] as const) {
  test(description, async ({ page }) => {
    const stalled = scenario === "stall" || scenario === "leave" || scenario === "background";
    const target = { ...E2E_CHANNEL, id: "channel-racing", name: "racing", messageCount: 1,
      historyHeadSequence: 1, lastMessageSequence: 1, contentAuthority: tail({ id: "channel-racing" }).contentAuthority };
    await routeHumanSocket(page);
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, target] });
    await recordSwitchTiming(page);
    await fixtureRule(page, {
      id: "racing-batch", pattern: "**/api/xmatrix/channels/tails",
      responder: { kind: "deferred", json: { tails: [tail(target)] } },
    });
    const initial = scenario === "leave" ? "" : "/general-cchannelgen";
    await page.goto("/app/personal-sspaceperso/channels" + initial, { waitUntil: "domcontentloaded" });
    await expect.poll(() => fixtureRequests(page, "racing-batch")).not.toHaveLength(0);
    await fixtureRule(page, {
      id: "held-open", pattern: "**/api/xmatrix/channels/open",
      responder: { kind: "deferred", json: { history: tail(target) } },
    });
    const row = page.locator(`[data-channel-row-id="${target.id}"]`);
    if (scenario === "touch") {
      // Touch selects on click. Hold the foreground open while the tail
      // arrives after the press, before the shell changes selection.
      await row.dispatchEvent("pointerdown", { pointerType: "touch" });
      await page.waitForTimeout(30);
      await releaseFixture(page, "racing-batch");
      await row.evaluate(el => {
        if (!(el instanceof HTMLElement)) throw new Error("Expected an HTML sidebar row");
        return new Promise<void>(resolve => requestAnimationFrame(() => {
          el.dispatchEvent(new PointerEvent("pointerup", { pointerType: "touch", bubbles: true }));
          el.click();
          resolve();
        }));
      });
    } else {
      await row.click();
    }
    await expect.poll(() => fixtureRequests(page, "held-open")).not.toHaveLength(0);
    if (stalled) {
      await expect.poll(() => fixtureRequestBodies(page, "sample-timing"), { timeout: 3000 }).toHaveLength(1);
      const [pending] = await fixtureRequestBodies(page, "sample-timing");
      expect(pending!.waitingMs).toBeGreaterThanOrEqual(1000);
      expect(pending!.scale).toBe("small");
      expect(pending!.stage).toBe("messages");
      expect(pending).not.toHaveProperty("visibleMs");
      expect(pending).not.toHaveProperty("messagesMs");
      expect(pending).not.toHaveProperty("channelId");
    }
    if (scenario === "leave") {
      await page.locator('[data-channel-row-id="channel-general"]').click();
      await expect(page.locator('[data-channel-row-id="channel-general"]')).toHaveClass(/app-channel-row-active/);
      await releaseFixture(page, "racing-batch");
      await releaseFixture(page, "held-open");
      await expect(page.locator(`[id="message:${target.id}"]`)).toHaveCount(0);
      expect(await fixtureRequestBodies(page, "sample-timing")).toHaveLength(1);
      return;
    }
    if (scenario === "background") {
      await page.evaluate(() => {
        let hidden = true;
        Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event("visibilitychange"));
        hidden = false;
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await releaseFixture(page, "racing-batch");
      await releaseFixture(page, "held-open");
      const message = page.locator(`[id="message:${target.id}"]`);
      await expect(message).toBeVisible({ timeout: 3000 });
      await expect(message).toBeInViewport();
      await page.waitForTimeout(250);
      expect(await fixtureRequestBodies(page, "sample-timing")).toHaveLength(1);
      return;
    }
    await releaseFixture(page, "racing-batch");
    const message = page.locator(`[id="message:${target.id}"]`);
    await expect(message).toBeVisible({ timeout: 3000 });
    await expect(message).toBeInViewport();
    const { timing, wait } = await completedSwitchTiming(page);
    expect(Boolean(wait)).toBe(stalled);
    if (stalled) expect(timing.visibleMs).toBeGreaterThanOrEqual(1000);
    expect(timing.messagesMs).toBeGreaterThan(0);
    expect(timing.messagesMs).toBeLessThanOrEqual(timing.visibleMs);
    await releaseFixture(page, "held-open");
  });
}

async function pressCachedRow(page: Page, listed: typeof E2E_CHANNEL[], resolved: typeof E2E_CHANNEL[]) {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
  await expect.poll(() => page.evaluate((id) =>
    Boolean(localStorage.getItem(`xmatrix-startup-catalog-mirror:v1:e2e-user:${id}`)), E2E_SPACE.id)).toBe(true);
  await fixtureRule(page, { id: "slow-list", pattern: "**/api/xmatrix/channels/page**",
    responder: { kind: "channelCatalog", channels: listed, held: true } });
  await fixtureRule(page, { id: "check-row", pattern: "**/api/xmatrix/channels/resolve",
    responder: { kind: "channelCatalog", channels: resolved, held: true } });
  await fixtureJson(page, "checked-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: channelHistoryFixture(1, "checked"), hasMore: false, historyHeadSequence: 1,
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect.poll(() => fixtureRequests(page, "slow-list")).not.toHaveLength(0);
  await page.locator('[data-channel-row-id="channel-general"]').click();
  await expect.poll(() => fixtureRequests(page, "check-row"), { timeout: 3000 }).not.toHaveLength(0);
  const message = page.locator('[id="message:checked-1"]');
  await expect(message).toHaveCount(0);
  return message;
}

test("a tap on a cached row can open after authorized resolution while the catalog page is still pending", async ({ page }) => {
  const message = await pressCachedRow(page, [E2E_CHANNEL], [E2E_CHANNEL]);
  await releaseFixture(page, "check-row");
  await expect(message).toBeVisible();
  await expect(message).toBeInViewport();
  await releaseFixture(page, "slow-list");
  await expect(message).toBeInViewport();
  expect(await fixtureRequests(page, "check-row")).toHaveLength(1);
});

test("a catalog refresh does not repeat a cached row lookup that returned no match", async ({ page }) => {
  const other = { ...E2E_CHANNEL, id: "channel-other", name: "other", slug: "other" };
  const message = await pressCachedRow(page, [other], []);
  await releaseFixture(page, "check-row");
  await releaseFixture(page, "slow-list");
  await expect(page.locator('[data-channel-row-id="channel-other"]')).toBeVisible();
  await expect(message).toHaveCount(0);
  expect(await fixtureRequests(page, "check-row")).toHaveLength(1);
});

async function assertNoReplacementOpen(page: Page, id: string) {
  // Confirming a sequence watermark does not replace the initial window.
  const reads = await fixtureRequestBodies(page, "held-open");
  expect(reads.filter(body => body.channelId === id && body.afterSequence === undefined)).toHaveLength(0);
}

async function assertBundleRenderedWithoutFallbackReads(page: Page, id: string, text: string) {
  await assertSwitchVisible(page, id, text);
  await assertNoReplacementOpen(page, id);
  await assertNoStandaloneReads(page);
}

async function assertNoStandaloneReads(page: Page) {
  const reads = await Promise.all(["held-links", "held-trail", "held-edits", "held-pages"].map(key => fixtureRequests(page, key)));
  expect(reads.flat()).toEqual([]);
}

test("a click during Memory warmup paints the original bundle without a replacement read", async ({ page }) => {
  const { id, text } = await openWithPendingMemory(page);
  // Only the request already in flight at pointer-down may finish. A replacement
  // open or standalone dependency waterfall cannot make this test pass.
  await deferAllChannelReads(page, id);
  const row = page.locator(`[data-channel-row-id="${id}"]`);
  await row.hover();
  await releaseFixture(page, "open-bundle-b", "pointerup");
  const elapsed = await switchTime(page, id, `${id}-m2`, text);
  await expect(row).toHaveClass(/app-channel-row-active/);
  await assertBundleRenderedWithoutFallbackReads(page, id, text);
  console.log("[channel-visible-ms]", JSON.stringify({ kind: "pending-memory", elapsed }));
  expect(elapsed).toBeLessThan(250);
});

test("an opening bundle that advances contentRevision keeps its bundled edits without standalone re-reads", async ({ page }) => {
  await routeHumanSocket(page);
  const current = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const id = "channel-rev-advance-open";
  const text = "Revision-advanced opening bundle update.";
  const target = buildChannelRow(id, "rev-advance", 30_000, 2, 5);
  const rev5History = {
    channelId: id,
    hasMore: false,
    historyHeadSequence: 2,
    contentAuthority: { protocolVersion: 1, contentRevision: 5 },
    messages: buildSwitchMessages(id, "Earlier message text at rev 5."),
  };
  const rev6History = {
    channelId: id,
    hasMore: false,
    historyHeadSequence: 2,
    contentAuthority: { protocolVersion: 1, contentRevision: 6 },
    messages: buildSwitchMessages(id, text),
  };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [current, target] });
  await fixtureRule(page, {
    id: "rev-advance-tails", pattern: "**/api/xmatrix/channels/tails",
    responder: { kind: "static", json: { tails: [rev5History] } },
  });
  await fixtureRule(page, {
    id: "rev-advance-open-a", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: current.id,
      json: { history: { messages: [], hasMore: false, historyHeadSequence: 0, contentAuthority: current.contentAuthority } } },
  });
  await fixtureRule(page, {
    id: "rev-advance-open-b", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "deferred", forChannelId: id, json: { history: rev6History, openBundle: buildSwitchBundle(id) } },
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expectEmptyConversation(page);
  await expect.poll(async () => (await fixtureRequestBodies(page, "rev-advance-open-b")).map(body => body.channelId)).toEqual([id]);
  await deferAllChannelReads(page, id);
  const row = page.locator(`[data-channel-row-id="${id}"]`);
  await releaseFixture(page, "rev-advance-open-b", "pointerup");
  await row.click();
  await assertBundleRenderedWithoutFallbackReads(page, id, text);
});

test("hover cannot extend the lifetime of a stalled sidebar Memory read into the next press", async ({ page }) => {
  const { id, text, history } = await openWithPendingMemory(page);
  await recordSwitchTiming(page);
  const row = page.locator(`[data-channel-row-id="${id}"]`);
  await row.hover();
  // Hover joins the sidebar read while it is still fresh. Keep it blocked
  // beyond the 2.5 s adoption limit and serve only a new foreground open.
  await page.waitForTimeout(2_600);
  await deferAllChannelReads(page, id);
  await fixtureRule(page, {
    id: "fresh-foreground", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: id, json: { history, openBundle: buildSwitchBundle(id) } },
  });
  await row.click();
  await assertBundleRenderedWithoutFallbackReads(page, id, text);
  const reads = await fixtureRequestBodies(page, "fresh-foreground");
  expect(reads.filter(body => body.afterSequence === undefined)).toHaveLength(1);
  const { timing, wait } = await completedSwitchTiming(page);
  expect(timing).toMatchObject({ cache: "miss", messagesMs: 0 });
  expect(wait).toBeUndefined();
  await releaseFixture(page, "open-bundle-b");
});

test("a stalled Memory bundle does not hold back independent reads or lose its claim", async ({ page }) => {
  const { id, text } = await openWithPendingMemory(page);
  await recordSwitchTiming(page);
  await deferAllChannelReads(page, id);
  await page.locator(`[data-channel-row-id="${id}"]`).click();
  await expect.poll(() => fixtureRequests(page, "held-trail"), { timeout: 2000 }).not.toHaveLength(0);
  await expect(page.locator(`[id="message:${id}-m2"]`)).not.toBeVisible();
  await expect.poll(() => fixtureRequestBodies(page, "sample-timing"), { timeout: 3000 }).toEqual([
    expect.objectContaining({ stage: "context", messagesMs: 0, waitingMs: expect.any(Number) }),
  ]);
  await releaseFixture(page, "open-bundle-b");
  await assertSwitchVisible(page, id, text);
  await assertNoReplacementOpen(page, id);
  const { timing, wait } = await completedSwitchTiming(page);
  expect(wait?.stage).toBe("context");
  expect(timing.visibleMs).toBeGreaterThanOrEqual(1000);
  expect(timing.messagesMs).toBe(0);
});

async function clickAndVerifyWarmFrame(
  page: Page,
  id: string,
  text: string,
  verifyVisible: () => Promise<void> = () => assertSwitchVisible(page, id, text),
) {
  const row = `[data-channel-row-id="${id}"]`;
  await recordPaintedTimelineFrames(page, row + ".app-channel-row-active");
  await page.locator(row).click();
  await verifyVisible();
  await expect.poll(() => fixtureRequestBodies(page, "sample-timing")).toEqual([
    expect.objectContaining({ cache: "hit", messagesMs: 0 }),
  ]);
  const first = (await paintedTimelineFrames(page)).find(frame => frame.open);
  expect(first?.tops[`message:${id}-m2`]).toBeDefined();
  await assertNoReplacementOpen(page, id);
}

// A catalog count is not proof of another page. A complete history can
// have sequence gaps. A genuine partial window is covered separately below.
test("a short sampled history with a sequence gap paints on its first active frame", async ({ page }) => {
  const { id, text } = await openWithPendingMemory(page, {
    count: 11, lengths: [32, 16, 16, 80, 96, 16, 16, 48, 16, 80],
  });
  await releaseFixture(page, "open-bundle-b");
  await page.waitForTimeout(600);
  await deferAllChannelReads(page, id);
  await clickAndVerifyWarmFrame(page, id, text);
});

// Check the response independently of when the tested build schedules lookahead.
// An early cursor read in a reference build must not supply the pending tail.
test("the release probe keeps tail dependencies out of an empty older page", async ({ page }) => {
  const { id, history } = await openWithPendingMemory(page, {
    count: SAMPLE_TAIL_LIMIT + 1, lengths: Array(SAMPLE_TAIL_LIMIT).fill(32),
  });
  const older = await page.evaluate(async ({ channelId, beforeMessageId }) => {
    const response = await fetch("/api/xmatrix/channels/open", {
      method: "POST",
      body: JSON.stringify({ channelId, beforeMessageId, beforePosition: "V", includeOpenBundle: true }),
    });
    return response.json();
  }, { channelId: id, beforeMessageId: history.messages[0]!.messageId });
  expect(older.history.messages).toEqual([]);
  expect(older.openBundle).toEqual({ channelId: id, spaceId: E2E_SPACE.id });
});

// A truncated batch can cover the viewport before the full /open arrives.
// It is still a preload, but its current messages are already here at press.
test("a short preloaded window can paint and report message readiness while the full window is pending", async ({ page }) => {
  const id = "channel-short";
  const sample = tail({ id });
  const history = {
    ...sample, hasMore: true, historyHeadSequence: 100,
    messages: Array.from({ length: 20 }, (_, i) => ({
      ...sample.messages[0]!, sequence: 81 + i, messageId: id + i,
      body: "A readable update from the previous conversation. ".repeat(4) + i,
    })),
  };
  const target = { ...E2E_CHANNEL, id, name: "short", messageCount: 100, historyHeadSequence: 100,
    lastMessageSequence: 100, contentAuthority: history.contentAuthority };
  await routeHumanSocket(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, target] });
  await recordSwitchTiming(page);
  await fixtureJson(page, "short-batch", "**/api/xmatrix/channels/tails", { tails: [history] });
  await fixtureRule(page, {
    id: "full-window", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "deferred", json: { history } },
  });
  await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
  await expect.poll(async () => (await fixtureRequestBodies(page, "full-window")).map(body => body.channelId)).toContain(id);
  await page.locator(`[data-channel-row-id="${id}"]`).click();
  await expect(page.locator('[id="message:channel-short19"]')).toBeInViewport({ timeout: 3000 });
  await expect.poll(() => fixtureRequestBodies(page, "sample-timing"), { timeout: 2000 }).toEqual([
    expect.objectContaining({ cache: "preload", messagesMs: 0, visibleMs: expect.any(Number) }),
  ]);
});

test("an empty Memory index does not hide missing page labels from sidebar warmup", async ({ page }) => {
  const id = "channel-citation";
  const target = buildChannelRow(id, "citation", 30_000, 1, 1);
  const [citation] = buildSwitchMessages(id, "");
  const history = { ...tail(target), messages: [citation!] };
  const { pageSummaries, pageDocuments } = buildSwitchBundle(id);
  await routeHumanSocket(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, target] });
  await recordSwitchTiming(page);
  // The batch may hit its summary cap. This unedited section needs only
  // its label, even though there are no Page links, trail entries or edits.
  await fixtureJson(page, "citation-tail", "**/api/xmatrix/channels/tails", { tails: [history] });
  await fixtureRule(page, {
    id: "citation-bundle", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: id, json: {
      history, openBundle: { channelId: id, spaceId: E2E_SPACE.id, linkedPages: [], memoryCursorTrail: [], pageSummaries, pageDocuments },
    } },
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect.poll(() => fixtureRequests(page, "citation-tail")).not.toHaveLength(0);
  await expect.poll(() => fixtureRequests(page, "citation-bundle"), { timeout: 3000 }).toHaveLength(1);
  await deferAllChannelReads(page, id);
  const row = `[data-channel-row-id="${id}"]`;
  await recordPaintedTimelineFrames(page, row + ".app-channel-row-active");
  await page.locator(row).click();
  await expect(page.getByRole("button", { name: "Open page Switch Spec › Status" })).toBeInViewport();
  await expect.poll(() => fixtureRequestBodies(page, "sample-timing")).toEqual([
    expect.objectContaining({ cache: "hit", messagesMs: 0 }),
  ]);
  expect((await paintedTimelineFrames(page)).find(frame => frame.open)?.tops[`message:${id}-m1`]).toBeDefined();
  await assertNoReplacementOpen(page, id);
  expect(await fixtureRequests(page, "held-pages")).toHaveLength(0);
});

async function prepareOffscreenChannel(page: Page, options: { inlinePageRef?: boolean } = {}) {
  const id = "channel-below-fold";
  const text = "The linked change below the fold.";
  const target = buildChannelRow(id, "below-fold", 120_000, 2, 5);
  const channels = [
    buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1),
    ...Array.from({ length: 48 }, (_, i) => buildChannelRow("channel-before-" + i, "before-" + i, (i + 1) * 1000, 0, 1)),
    target,
  ];
  const messages = buildSwitchMessages(id, text).map((message, index) => (
    options.inlinePageRef === false && index === 0
      ? { ...message, body: "Follow up on the linked spec." }
      : message
  ));
  const history = {
    channelId: id, historyHeadSequence: 2, hasMore: false, contentAuthority: target.contentAuthority,
    messages,
  };
  await routeHumanSocket(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels });
  await recordSwitchTiming(page);
  await fixtureJson(page, "below-fold-tail", "**/api/xmatrix/channels/tails", { tails: [history] });
  await fixtureRule(page, {
    id: "below-fold-context", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: id, delayMs: 1500, json: { history, openBundle: buildSwitchBundle(id) } },
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const batches = async () => (await fixtureRequestBodies(page, "below-fold-tail")).flatMap(body => body.channelIds as string[]);
  await expect.poll(batches).toContain(id);
  const pane = page.locator(".app-sidebar .app-sidebar-pane-body");
  const row = page.locator(`[data-channel-row-id="${id}"]`);
  await expect(row).not.toBeInViewport();
  expect(await fixtureRequests(page, "below-fold-context")).toHaveLength(0);
  return { id, text, batches, pane, row, history };
}

test("a press joins the hover /open when the warmed bundle omitted the edit index", async ({ page }) => {
  const { id, text, history, pane, row } = await prepareOffscreenChannel(page);
  // The Hub may omit pageEdits when the edit query cannot verify the history
  // revision. All other dependencies are present, including both snapshots.
  const bundle = buildSwitchBundle(id);
  await stubChannelOpen(page, "missing-index", id, { history, openBundle: { ...bundle, pageEdits: undefined } });
  await pane.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(row).toBeInViewport();
  await expect.poll(() => fixtureRequests(page, "missing-index")).toHaveLength(1);

  await deferAllChannelReads(page, id, { allowOpen: true });
  await fixtureRule(page, {
    id: "repair-index", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "deferred", forChannelId: id, json: { history, openBundle: bundle } },
  });
  const initialReads = async () => (await fixtureRequestBodies(page, "repair-index"))
    .filter(body => body.afterSequence === undefined);
  expect(await initialReads()).toHaveLength(0);
  await row.hover();
  await expect.poll(initialReads).toHaveLength(1);
  await releaseFixture(page, "repair-index", "pointerup");
  await row.click();
  await assertSwitchVisible(page, id, text);
  const { timing } = await completedSwitchTiming(page);
  expect(timing).toMatchObject({ cache: "preload", messagesMs: 0 });
  expect(await initialReads()).toHaveLength(1);
  await assertNoStandaloneReads(page);
});

async function prepareCappedBundle(page: Page, missing: "edit base" | "manual link document", pending: boolean) {
  const { id, text, history, pane, row } = await prepareOffscreenChannel(page);
  const { pageRevisions, pageDocuments, ...bundle } = buildSwitchBundle(id);
  // Vary just the missing dependency. A manual link retains its source
  // after an edit. Its two immutable diff endpoints cannot supply the live document.
  const needsBase = missing === "edit base";
  const openBundle = needsBase ? { ...bundle, pageDocuments } : {
    ...bundle, pageRevisions, linkedPages: bundle.linkedPages.map(link => ({ ...link, source: "manual" })),
  };
  const doc = needsBase ? Object.values(pageRevisions).find(rev => rev.revision === 1)! : Object.values(pageDocuments)[0]!;
  await fixtureRule(page, {
    id: "capped-open", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: id, json: { history, openBundle } },
  });
  await fixtureRule(page, {
    id: "missing-document", pattern: `**/api/xmatrix/spaces/*/pages/${doc.pageId}${needsBase ? "?revision=1" : ""}`,
    responder: { kind: pending ? "deferred" : "static", json: { page: doc } },
  });
  await pane.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(row).toBeInViewport();
  await expect.poll(() => fixtureRequests(page, "capped-open")).toHaveLength(1);
  await expect.poll(() => fixtureRequests(page, "missing-document"), { timeout: 3000 }).toHaveLength(1);
  await deferAllChannelReads(page, id);
  return { id, text, row };
}

for (const missing of ["edit base", "manual link document"] as const) {
  test(`a capped opening bundle warms the missing ${missing} before the press`, async ({ page }) => {
    const { id, text } = await prepareCappedBundle(page, missing, false);
    await clickAndVerifyWarmFrame(page, id, text);
    expect(await fixtureRequests(page, "held-pages")).toHaveLength(0);
  });

  test(`a press joins a pending ${missing} as a preload without rereading the window`, async ({ page }) => {
    const { id, text, row } = await prepareCappedBundle(page, missing, true);
    await releaseFixture(page, "missing-document", "pointerup");
    await row.click();
    await assertSwitchVisible(page, id, text);
    const { timing } = await completedSwitchTiming(page);
    expect(timing).toMatchObject({ cache: "preload", messagesMs: 0 });
    await assertNoReplacementOpen(page, id);
    expect(await fixtureRequests(page, "held-pages")).toHaveLength(0);
  });
}

test("an inline edit-linked Memory window warms its missing head-1 diff baseline before the press", async ({ page }) => {
  const { id, text, history, pane, row } = await prepareOffscreenChannel(page, { inlinePageRef: false });
  const full = buildSwitchBundle(id);
  const { pageRevisions, ...rest } = full;
  const base = Object.values(pageRevisions).find(doc => doc.revision === 1)!;
  // Simulate an older edit-linked section outside the 40-message pageEdits tail where
  // openBundle returns headRevision=2 without pageRevisions: FlowLinkedMemoryStrip mounts
  // MemoryLiveBlockWindow which requires revision 1 for auto-diff before clearing layoutPending.
  const bundleWithoutDiffBaseline = {
    ...rest,
    pageEdits: { spaceId: E2E_SPACE.id, messageIds: [`${id}-m2`], edits: [] },
  };
  await fixtureRule(page, {
    id: "inline-diff-open", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: id, json: { history, openBundle: bundleWithoutDiffBaseline } },
  });
  await fixtureRule(page, {
    id: "inline-diff-base", pattern: `**/api/xmatrix/spaces/*/pages/${base.pageId}?revision=1`,
    responder: { kind: "static", json: { page: base } },
  });
  await pane.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(row).toBeInViewport();
  await expect.poll(() => fixtureRequests(page, "inline-diff-open")).toHaveLength(1);
  await expect.poll(() => fixtureRequests(page, "inline-diff-base"), { timeout: 3000 }).toHaveLength(1);
  await deferAllChannelReads(page, id);
  await clickAndVerifyWarmFrame(page, id, text, async () => {
    const message = page.locator(`[id="message:${id}-m2"]`).getByText(text);
    await expect(message).toBeVisible();
    await expect(message).toBeInViewport();
    await expect(page.locator("[data-testid='memory-live-window']").first()).toBeVisible();
    await expect(page.getByText(SWITCH_SLICE_TEXT).first()).toBeVisible();
  });
  expect(await fixtureRequests(page, "held-pages")).toHaveLength(0);
});

test("scrolling to a message-only tail prepares its Memory before a sidebar click", async ({ page }) => {
  const { id, text, batches, pane, row } = await prepareOffscreenChannel(page);
  await pane.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(row).toBeInViewport();
  await expect.poll(() => fixtureRequests(page, "below-fold-context")).toHaveLength(1);
  await deferAllChannelReads(page, id);
  // Keep the 1.5 s RTT outside the click. Returning to this row while the
  // read is in flight must not start another one.
  await pane.evaluate(el => { el.scrollTop = 0; });
  await expect(row).not.toBeInViewport();
  await pane.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(row).toBeInViewport();
  await page.waitForTimeout(1600);
  await clickAndVerifyWarmFrame(page, id, text);
  expect((await batches()).filter(channelId => channelId === id)).toHaveLength(1);
});

test("search prepares missing Memory while its Channel stays outside the sidebar viewport", async ({ page }) => {
  const { id, batches, row } = await prepareOffscreenChannel(page);
  await fixtureJson(page, "offscreen-hit", /\/api\/xmatrix\/messages\/search(?:\?.*)?$/u, {
    execution: "proven",
    results: [{
      kind: "message", entityId: id + "-m2", entityVersion: 1, matchTier: "verified_substring", field: "body",
      fieldPriority: 0, searchRankSeq: "1", snippet: "The linked change below the fold.", channelId: id,
      messageId: id + "-m2", timelineSequence: 2, senderLabel: "Agent", sentAt: E2E_NOW,
    }],
  });
  await page.locator("[data-search-anchor]").filter({ visible: true }).first().click();
  await expect(page.locator("[data-workspace-search-input]")).toBeFocused();
  await page.keyboard.type("linked");
  await expect(page.getByRole("dialog", { name: "Search workspace" }).getByText(/below the fold/u).first()).toBeVisible();
  await expect.poll(() => fixtureRequests(page, "below-fold-context")).toHaveLength(1);
  await expect(row).not.toBeInViewport();
  expect((await batches()).filter(channelId => channelId === id)).toHaveLength(1);
});

test("Live Overview paints with links held, skips full-doc/edit reads, and stays a hit when source blocks scroll out", async ({ page }) => {
  await routeHumanSocket(page);
  const id = "channel-live-overview-fast";
  const base = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const overview = {
    ...buildChannelRow(id, "live-overview", 30_000, 59, 5),
    metadata: { createdBy: "xmatrix-live-overview" },
  };
  const pageIds = Array.from({ length: 12 }, (_, i) => `66666666-6666-4666-8666-${String(i).padStart(12, "0")}`);
  const rows = Array.from({ length: 28 }, (_, i) => ({
    ...buildSwitchMessages(id, "Latest overview summary.")[i === 27 ? 1 : 0]!,
    sequence: 32 + i,
    channelId: id,
    messageId: `${id}-msg-${i}`,
    body: i === 27
      ? `Latest overview summary referencing \`page:${pageIds[0]}#status\`.`
      : `Overview digest note ${i}`,
    sentAt: E2E_NOW,
  }));
  const history = {
    channelId: id, hasMore: true, historyHeadSequence: 59, contentAuthority: overview.contentAuthority, messages: rows,
  };
  // Hub omits `pageEdits` and `linkedPages` on Live Overview and only sends lightweight `pageSummaries`.
  const openBundle = {
    channelId: id,
    spaceId: E2E_SPACE.id,
    memoryCursorTrail: [],
    pageSummaries: Object.fromEntries(pageIds.map((pid, idx) => [pid, {
      pageId: pid, title: `Overview Page ${idx}`, headRevision: 2, sections: { status: "Status" },
    }])),
  };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [base, overview] });
  await recordSwitchTiming(page);
  await fixtureRule(page, { id: "overview-tails", pattern: "**/api/xmatrix/channels/tails", responder: { kind: "static", json: { tails: [] } } });
  await fixtureRule(page, {
    id: "general-open", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: base.id, json: { history: { messages: [], hasMore: false, historyHeadSequence: 0, contentAuthority: base.contentAuthority } } },
  });
  await fixtureRule(page, {
    id: "overview-open", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: id, json: { history, openBundle } },
  });
  await fixtureRule(page, { id: "overview-links", pattern: `**/api/xmatrix/spaces/*/page-links*conversationId=${id}**`, responder: { kind: "deferred", json: { links: [] } } });
  await fixtureRule(page, { id: "overview-docs", pattern: "**/api/xmatrix/spaces/*/pages/66666666-**", responder: { kind: "deferred", json: {} } });
  await fixtureRule(page, { id: "overview-edits", pattern: `**/api/xmatrix/channels/${id}/page-edits/query`, responder: { kind: "deferred", json: { edits: [] } } });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expectEmptyConversation(page);
  const row = page.locator(`[data-channel-row-id="${id}"]`);
  await row.click();
  // First frame must paint while `page-links`, `page-edits`, and `pages/*` remain completely blocked.
  await expect(page.locator(`[id="message:${id}-msg-27"]`)).toBeInViewport({ timeout: 2000 });
  await expect(page.getByText("Overview Page 0 › Status")).toBeVisible();
  const initialOpens = (await fixtureRequestBodies(page, "overview-open"))
    .filter((body) => body.beforeMessageId === undefined && body.afterSequence === undefined);
  expect(initialOpens).toHaveLength(1);
  expect(await fixtureRequests(page, "overview-links")).toHaveLength(0);
  expect(await fixtureRequests(page, "overview-docs")).toHaveLength(0);
  expect(await fixtureRequests(page, "overview-edits")).toHaveLength(0);
  await expect.poll(() => fixtureRequestBodies(page, "sample-timing")).toEqual([
    expect.objectContaining({ cache: "miss", visibleMs: expect.any(Number) }),
  ]);

  // Returning to the Live Overview with all network reads held must paint immediately as a cache hit.
  await page.locator(`[data-channel-row-id="${base.id}"]`).click();
  await expectEmptyConversation(page);
  await deferAllChannelReads(page, id);
  const elapsed = await switchTime(page, id, `${id}-msg-27`, "Overview digest note 26");
  console.log("[channel-visible-ms]", JSON.stringify({ kind: "live-overview-hit", elapsed }));
  expect(elapsed).toBeLessThan(120);
  expect(await fixtureRequests(page, "overview-docs")).toHaveLength(0);
  expect(await fixtureRequests(page, "overview-edits")).toHaveLength(0);
  await expect.poll(() => fixtureRequestBodies(page, "sample-timing")).toEqual([
    expect.objectContaining({ cache: "miss" }),
    expect.objectContaining({ cache: "hit", messagesMs: 0 }),
  ]);
});

test("normal Flow skips full-page reads for read-only links while preserving manual-link edits authored in this Flow", async ({ page }) => {
  await routeHumanSocket(page);
  const id = "channel-manual-and-readonly-links";
  const base = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const target = buildChannelRow(id, "manual-edit-flow", 30_000, 2, 3);
  const manualPageId = "77777777-7777-4777-8777-000000000001";
  const readPageIds = Array.from({ length: 8 }, (_, i) => `88888888-8888-4888-8888-${String(i).padStart(12, "0")}`);
  const manualSliceText = "Manual link updated in this Flow.";
  const manualDoc = {
    pageId: manualPageId,
    spaceId: E2E_SPACE.id,
    parentPageId: null,
    title: "Manual Spec",
    position: "V",
    accessMode: "open" as const,
    revision: 2,
    headRevision: 2,
    agentSuggestOnly: false,
    governance: false,
    publishedAt: null,
    body: `# Manual Spec\n\n## Status\n\n${manualSliceText}\n`,
    canEdit: true,
    updatedAt: E2E_NOW,
    createdAt: E2E_NOW,
    revisionInfo: {
      revision: 2,
      kind: "edit" as const,
      basedOnRevision: 1,
      createdAt: E2E_NOW,
      authors: [{ kind: "agent" as const, id: "agent:antigravity", label: "antigravity" }],
      conversationIds: [id],
    },
  };
  const messages = [
    {
      channelId: id, messageId: `${id}-m1`, sequence: 1, entityVersion: 1,
      from: E2E_USER_SENDER, sentAt: E2E_NOW, body: "Please update the manually linked spec.",
    },
    {
      channelId: id, messageId: `${id}-m2`, sequence: 2, entityVersion: 1,
      from: { kind: "agent" as const, identityId: "agent:antigravity", label: "antigravity", instanceId: "ins-1", channelInstanceId: "1", instanceLabel: "antigravity:1", userId: "e2e-user", email: "" },
      sentAt: new Date(Date.parse(E2E_NOW) + 1_000).toISOString(),
      body: `Updated summary alongside \`page:${readPageIds[0]}#status\`.`,
    },
  ];
  const history = { channelId: id, hasMore: false, historyHeadSequence: 2, contentAuthority: target.contentAuthority, messages };
  const openBundle = {
    channelId: id,
    spaceId: E2E_SPACE.id,
    memoryCursorTrail: [],
    linkedPages: [
      { linkId: "link-manual", conversationId: id, pageId: manualPageId, blockId: "status", source: "manual", createdAt: E2E_NOW, lastSeenAt: E2E_NOW },
      ...readPageIds.map((pid, idx) => ({
        linkId: `link-read-${idx}`, conversationId: id, pageId: pid, blockId: "status", source: "read", createdAt: E2E_NOW, lastSeenAt: E2E_NOW,
      })),
    ],
    pageSummaries: {
      [manualPageId]: { pageId: manualPageId, title: "Manual Spec", headRevision: 2, sections: { status: "Status" } },
      ...Object.fromEntries(readPageIds.map((pid, idx) => [pid, {
        pageId: pid, title: `Read Page ${idx}`, headRevision: 2, sections: { status: "Status" },
      }])),
    },
    pageEdits: { spaceId: E2E_SPACE.id, messageIds: [`${id}-m2`], edits: [] },
  };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [base, target] });
  await fixtureRule(page, { id: "no-tails", pattern: "**/api/xmatrix/channels/tails", responder: { kind: "static", json: { tails: [] } } });
  await fixtureRule(page, {
    id: "base-open", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: base.id, json: { history: { messages: [], hasMore: false, historyHeadSequence: 0, contentAuthority: base.contentAuthority } } },
  });
  await fixtureRule(page, {
    id: "manual-flow-open", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: id, json: { history, openBundle } },
  });
  await fixtureJson(page, "manual-flow-links", `**/api/xmatrix/spaces/*/page-links*conversationId=${id}**`, {
    links: openBundle.linkedPages,
  });
  // `manual` page document resolves normally; all 8 `read` page documents are held deferred and must NEVER be requested.
  await fixtureJson(page, "manual-page-doc", `**/api/xmatrix/spaces/*/pages/${manualPageId}**`, { page: manualDoc });
  await fixtureRule(page, { id: "readonly-page-docs", pattern: "**/api/xmatrix/spaces/*/pages/88888888-**", responder: { kind: "deferred", json: {} } });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expectEmptyConversation(page);
  await page.locator(`[data-channel-row-id="${id}"]`).click();
  await expect(page.locator(`[id="message:${id}-m2"]`)).toBeInViewport({ timeout: 3000 });
  await expect(page.getByText(manualSliceText).first()).toBeVisible();
  await expect(page.getByText("Read Page 0 › Status")).toBeVisible();
  expect(await fixtureRequests(page, "manual-page-doc")).not.toHaveLength(0);
  expect(await fixtureRequests(page, "readonly-page-docs")).toHaveLength(0);
});

async function stubChannelOpen(page: Page, ruleId: string, channelId: string, json: Record<string, unknown>) {
  await fixtureRule(page, {
    id: ruleId,
    pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: channelId, json },
  });
}

async function stubEmptyBaseOpen(page: Page, id: string, base: ReturnType<typeof buildChannelRow>) {
  await stubChannelOpen(page, id, base.id, {
    history: { messages: [], hasMore: false, historyHeadSequence: 0, contentAuthority: base.contentAuthority },
  });
}

test("an uncached miss whose bare WS messages arrive before /open settles does not launch standalone Memory waterfalls", async ({ page }) => {
  const id = "channel-miss-ws-race";
  const text = "Uncached miss completed by original open bundle.";
  const base = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const target = buildChannelRow(id, "miss-ws-race", 30_000, 2, 5);
  const messages = buildSwitchMessages(id, text);
  const history = { channelId: id, hasMore: false, historyHeadSequence: 2, contentAuthority: target.contentAuthority, messages };
  const bundle = buildSwitchBundle(id);

  await routeHumanSocket(page, (frame, reply) => {
    if (frame.type === "ping") reply({ type: "pong", requestId: frame.requestId });
    if (frame.type === "user_focus_channel" && frame.channelId === id) {
      // Simulate WebSocket focus delivering bare messages while /open is still in flight.
      reply({
        type: "channel_history",
        requestId: frame.requestId,
        channelId: id,
        messages,
        hasMore: false,
        historyHeadSequence: 2,
        contentAuthority: target.contentAuthority,
      });
    }
  });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [base, target] });
  await recordSwitchTiming(page);
  await fixtureRule(page, { id: "miss-tails", pattern: "**/api/xmatrix/channels/tails", responder: { kind: "static", json: { tails: [] } } });
  await stubEmptyBaseOpen(page, "miss-base-open", base);
  await fixtureRule(page, {
    id: "miss-target-open", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "deferred", forChannelId: id, json: { history, openBundle: bundle } },
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expectEmptyConversation(page);
  expect(await fixtureRequests(page, "miss-target-open")).toHaveLength(0);
  await deferAllChannelReads(page, id, { allowOpen: true });
  await page.locator(`[data-channel-row-id="${id}"]`).click();
  await expect.poll(() => fixtureRequests(page, "miss-target-open"), { timeout: 3000 }).toHaveLength(1);
  // Wait long enough for bare WS messages to commit while staying well inside client_bundle_grace (1,200 ms).
  await page.waitForTimeout(250);
  await assertNoStandaloneReads(page);

  await releaseFixture(page, "miss-target-open");
  await assertSwitchVisible(page, id, text);
  await assertNoStandaloneReads(page);
  const targetOpens = await fixtureRequestBodies(page, "miss-target-open");
  expect(targetOpens.filter(body => body.channelId === id && body.afterSequence === undefined)).toHaveLength(1);
});

test("a mobile 20-row warmed tail with older history paints a cache hit without rereading /open", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgentData", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "platform", { value: "iPhone", configurable: true });
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      configurable: true,
    });
  });
  const id = "channel-mobile-20";
  const base = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const target = buildChannelRow(id, "mobile-warm", 30_000, 100, 4);
  const sample = tail({ id });
  const history = {
    ...sample,
    hasMore: true,
    historyHeadSequence: 100,
    emptyMemoryContext: true,
    contentAuthority: target.contentAuthority,
    messages: Array.from({ length: 20 }, (_, i) => ({
      ...sample.messages[0]!,
      sequence: 81 + i,
      messageId: `${id}-m${i}`,
      body: `Mobile warmed message number ${i} with enough text to fill the viewport comfortably.`,
    })),
  };
  await routeHumanSocket(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [base, target] });
  await recordSwitchTiming(page);
  await fixtureJson(page, "mobile-20-tails", "**/api/xmatrix/channels/tails", { tails: [history] });
  await stubEmptyBaseOpen(page, "mobile-base-open", base);

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect.poll(() => fixtureRequests(page, "mobile-20-tails"), { timeout: 3000 }).not.toHaveLength(0);
  // Hold all subsequent reads: mobile 20-row warmup with emptyMemoryContext must be a direct cache hit.
  await deferAllChannelReads(page, id);
  await page.locator(`[data-channel-row-id="${id}"]`).click();
  await expect(page.locator(`[id="message:${id}-m19"]`)).toBeInViewport({ timeout: 3000 });
  await expect.poll(() => fixtureRequestBodies(page, "sample-timing"), { timeout: 3000 }).toEqual([
    expect.objectContaining({ cache: "hit", messagesMs: 0 }),
  ]);
  await assertNoReplacementOpen(page, id);
});

test("pressing a sidebar row action button does not preload /open or arm switch timing", async ({ page }) => {
  const id = "channel-row-action-target";
  const base = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const target = buildChannelRow(id, "row-action-target", 30_000, 2, 1);
  await routeHumanSocket(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [base, target] });
  await recordSwitchTiming(page);
  await fixtureRule(page, { id: "row-action-tails", pattern: "**/api/xmatrix/channels/tails", responder: { kind: "static", json: { tails: [] } } });
  await stubEmptyBaseOpen(page, "row-action-base-open", base);
  await stubChannelOpen(page, "row-action-target-open", id, { history: tail({ id }) });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expectEmptyConversation(page);
  const actionButton = page.locator(`[data-channel-row-id="${id}"] [data-channel-row-action="true"]`).first();
  await actionButton.dispatchEvent("pointerdown", { pointerType: "mouse", button: 0, bubbles: true });
  await page.waitForTimeout(150);
  expect(await fixtureRequests(page, "row-action-target-open")).toEqual([]);
  expect(await fixtureRequestBodies(page, "sample-timing")).toEqual([]);
});

test("clicking a channel whose bundled edits were invalidated by a live agent push uses one /open bundle without standalone waterfalls", async ({ page }) => {
  const id = "channel-ws-invalidated-edits";
  const initialText = "Initial warm revision 5 summary.";
  const updatedText = "Live agent update at revision 6.";
  const base = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const target = buildChannelRow(id, "ws-invalidated-edits", 30_000, 2, 5);
  const rev5Messages = buildSwitchMessages(id, initialText);
  const rev6Messages = [
    rev5Messages[0]!,
    { ...rev5Messages[1]!, body: updatedText, editedAt: "2026-12-26T12:00:01.000Z" },
  ];
  const rev5History = {
    channelId: id, hasMore: false, historyHeadSequence: 2,
    contentAuthority: { protocolVersion: 1, contentRevision: 5 },
    messages: rev5Messages,
  };
  const rev6History = {
    channelId: id, hasMore: false, historyHeadSequence: 2,
    contentAuthority: { protocolVersion: 1, contentRevision: 6 },
    messages: rev6Messages,
  };
  const bundle = buildSwitchBundle(id);
  let pushLiveUpdate: (() => void) | undefined;

  await routeHumanSocket(page, (frame, reply) => {
    if (frame.type === "ping") reply({ type: "pong", requestId: frame.requestId });
    pushLiveUpdate = () => {
      reply({
        type: "channel_message_updated",
        channelId: id,
        contentAuthority: { protocolVersion: 1, contentRevision: 6 },
        message: rev6Messages[1],
      });
    };
  });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [base, target] });
  await recordSwitchTiming(page);
  await fixtureJson(page, "ws-inv-tails", "**/api/xmatrix/channels/tails", { tails: [rev5History] });
  await stubEmptyBaseOpen(page, "ws-inv-base-open", base);
  await stubChannelOpen(page, "ws-inv-open-rev5", id, { history: rev5History, openBundle: bundle });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expectEmptyConversation(page);
  // Wait for sidebar warmup to populate both messages and rev-5 Memory context.
  await expect.poll(() => fixtureRequests(page, "ws-inv-open-rev5"), { timeout: 3000 }).toHaveLength(1);
  await page.waitForTimeout(200);
  // Push a live agent edit over WS: messages stay up-to-date (messagesMs = 0) and
  // linkedPages/trail remain cached (hasOpeningMemory = true), while bundledPageEdits
  // are invalidated (hasVerifiedEdits = false).
  await stubChannelOpen(page, "ws-inv-open-rev6", id, { history: rev6History, openBundle: bundle });
  expect(pushLiveUpdate).toBeDefined();
  pushLiveUpdate?.();
  await page.waitForTimeout(150);

  // Hold all standalone Memory/edit endpoints; only a single /open bundle may serve the click.
  await deferAllChannelReads(page, id, { allowOpen: true });
  await page.locator(`[data-channel-row-id="${id}"]`).click();
  await assertSwitchVisible(page, id, updatedText);
  await assertNoStandaloneReads(page);
  const rev6Opens = await fixtureRequestBodies(page, "ws-inv-open-rev6");
  expect(rev6Opens.filter(body => body.channelId === id && body.afterSequence === undefined)).toHaveLength(1);
});

test("opening a multi-page channel defers older_region lookahead until first paint and preserves rev-R tail edits across newer older slices", async ({ page }) => {
  const id = "channel-older-region-isolation";
  const text = "Tail rev-5 prose with edit card intact.";
  const base = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const target = buildChannelRow(id, "older-region-isolation", 30_000, 60, 5);
  const switchPair = buildSwitchMessages(id, text);
  const tailMessages = [
    ...Array.from({ length: 26 }, (_, i) => ({
      channelId: id,
      messageId: `${id}-tail-${33 + i}`,
      sequence: 33 + i,
      entityVersion: 1,
      from: E2E_USER_SENDER,
      sentAt: E2E_NOW,
      body: `Tail context line ${33 + i} filling the opening desktop viewport cleanly.`,
    })),
    { ...switchPair[0]!, sequence: 59 },
    { ...switchPair[1]!, sequence: 60 },
  ];
  const oldestTailId = tailMessages[0]!.messageId;
  const rev5History = {
    channelId: id,
    hasMore: true,
    historyHeadSequence: 60,
    contentAuthority: { protocolVersion: 1, contentRevision: 5 },
    messages: tailMessages,
  };
  const rev5Bundle = buildSwitchBundle(id);
  const olderMessages = Array.from({ length: 12 }, (_, i) => ({
    channelId: id,
    messageId: `${id}-older-${21 + i}`,
    sequence: 21 + i,
    entityVersion: 1,
    from: E2E_USER_SENDER,
    sentAt: E2E_NOW,
    body: `Older history line ${21 + i}.`,
  }));
  // Simulate an active channel whose contentRevision advanced to 6 by the time
  // the background older_region lookahead runs, returning older-only pageEdits.
  const rev6OlderResponse = {
    history: {
      channelId: id,
      hasMore: false,
      historyHeadSequence: 60,
      contentAuthority: { protocolVersion: 1, contentRevision: 6 },
      messages: olderMessages,
    },
    openBundle: {
      channelId: id,
      spaceId: E2E_SPACE.id,
      pageEdits: {
        spaceId: E2E_SPACE.id,
        messageIds: olderMessages.map((m) => m.messageId),
        edits: [],
      },
      agentLaunches: {
        sourceMessageIds: olderMessages.map((m) => m.messageId),
        page: { launches: [], nextCursor: null },
      },
    },
  };

  await routeHumanSocket(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [base, target] });
  await recordSwitchTiming(page);
  // Deliver only messages in /tails (no Memory/openBundle), so clicking the channel
  // enters with messagesMs = 0 and loadingHistory = false while initial /open is pending.
  await fixtureJson(page, "older-iso-tails", "**/api/xmatrix/channels/tails", { tails: [rev5History] });
  await stubEmptyBaseOpen(page, "older-iso-base-open", base);
  await fixtureJson(page, "older-iso-outline", `**/api/xmatrix/channels/${id}/outline**`, { channelId: id, entries: [] });
  await fixtureRule(page, {
    id: "older-iso-initial-open",
    pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "deferred", forChannelId: id, json: { history: rev5History, openBundle: rev5Bundle } },
  });
  await fixtureRule(page, {
    id: "older-iso-older-open",
    pattern: "**/api/xmatrix/channels/open",
    responder: {
      kind: "static",
      forChannelId: id,
      forOpenCursor: { beforeMessageId: oldestTailId },
      json: rev6OlderResponse,
    },
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expectEmptyConversation(page);
  await expect.poll(() => fixtureRequests(page, "older-iso-tails"), { timeout: 3000 }).not.toHaveLength(0);
  await expect.poll(() => fixtureRequests(page, "older-iso-initial-open"), { timeout: 3000 }).toHaveLength(1);
  await deferAllChannelReads(page, id, { allowOpen: true });

  await page.locator(`[data-channel-row-id="${id}"]`).click();
  // While the opening initial /open is still in flight and Frame 0 has NOT painted,
  // background older_region lookahead must NOT fire.
  await page.waitForTimeout(250);
  expect(await fixtureRequests(page, "older-iso-older-open")).toHaveLength(0);
  expect(await fixtureRequests(page, "older-iso-outline")).toHaveLength(0);

  // Release the rev-5 initial /open; Frame 0 paints with edit card intact, and ONLY THEN
  // may background older_region lookahead run.
  await releaseFixture(page, "older-iso-initial-open");
  await assertSwitchVisible(page, id, text);
  await expect.poll(() => fixtureRequests(page, "older-iso-older-open"), { timeout: 3000 }).toHaveLength(1);
  await expect.poll(() => fixtureRequests(page, "older-iso-outline"), { timeout: 3000 }).toHaveLength(1);
  // Give React Query / useMessagePageEdits time to react if rev-6 older_region clobbered rev-5 edits.
  await page.waitForTimeout(200);
  await assertNoStandaloneReads(page);
  await expect(page.locator(".app-page-edits").first()).toBeVisible();

  // Switching away and returning with all reads held must remain an instant cache hit
  // with the rev-5 tail edit card still cached.
  await page.locator(`[data-channel-row-id="${base.id}"]`).click();
  await expectEmptyConversation(page);
  await deferAllChannelReads(page, id);
  await page.locator(`[data-channel-row-id="${id}"]`).click();
  await assertSwitchVisible(page, id, text);
  await assertNoStandaloneReads(page);
  await expect.poll(() => fixtureRequestBodies(page, "sample-timing")).toEqual([
    expect.objectContaining({ messagesMs: 0 }),
    expect.objectContaining({ cache: "hit", messagesMs: 0 }),
  ]);
});
