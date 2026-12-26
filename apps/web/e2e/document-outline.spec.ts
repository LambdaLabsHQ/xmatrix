import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as syncProtocol from "y-protocols/sync";
import type { Locator, Page } from "@playwright/test";
import * as Y from "yjs";

import { expect, test } from "./fixtures";
import { encodePageSync } from "../src/lib/pages/page-sync-codec";
import { sectionEdit, stubSectionEdit } from "./edited-memory-fixture";
import { pageDocument } from "./page-document-fixture";
import {
  E2E_CHANNEL,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  fixtureJson,
  fixtureRequests,
  installWorkspaceStubs,
  routeHumanSocket,
  conversationOpened,
} from "./workspace-fixtures";

const PAGE_ID_GUIDE = "22222222-2222-4222-8222-222222222201";

const TALL_FILLER = Array.from(
  { length: 8 },
  (_, index) => `Section context paragraph ${index + 1}: keep enough vertical height so TOC jumps visibly align headings to the top of the viewport.`,
).join("\n\n");

const GUIDE_BODY = [
  "# Release Guide",
  "",
  "## 1. Rollout Order",
  "",
  "Deploy Hub first when authority changes are included, then ship Web to beta.xmatrix.sh.",
  "",
  "> ### Heading quoted from another document",
  "",
  TALL_FILLER,
  "",
  "## 2. Canary Ratio",
  "",
  "Hold 5% traffic for 2 hours and watch 5xx rates before expanding to 20% and 100%.",
  "",
  TALL_FILLER,
  "",
  "## 3. Verification",
  "",
  "Confirm the live Worker revision matches the released commit and verify inline comments.",
  "",
  TALL_FILLER,
  "",
].join("\n");

test.use({
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
});

async function mountOutlinePageSocket(browser: Page, doc: Y.Doc) {
  await browser.routeWebSocket(/\/ws\/pages\//u, async (ws) => {
    const pushBinary = (payload: Uint8Array) => ws.send(Buffer.from(payload));
    pushBinary(encodePageSync((enc) => syncProtocol.writeSyncStep1(enc, doc)));
    const sessionFrame = encoding.createEncoder();
    encoding.writeVarUint(sessionFrame, 2);
    encoding.writeVarString(sessionFrame, JSON.stringify({ type: "session", headRevision: 2, canEdit: true }));
    pushBinary(encoding.toUint8Array(sessionFrame));
    ws.onMessage((incoming) => {
      if (typeof incoming === "string") return;
      const dec = decoding.createDecoder(new Uint8Array(incoming));
      if (decoding.readVarUint(dec) !== 0) return;
      const out = encoding.createEncoder();
      encoding.writeVarUint(out, 0);
      syncProtocol.readSyncMessage(dec, out, doc, ws);
      if (encoding.length(out) > 1) pushBinary(encoding.toUint8Array(out));
    });
  });
}

async function expectSummaryAboveContents(drawer: Locator, expectedHeadings: readonly string[]) {
  const outline = drawer.getByTestId("document-heading-outline");
  await expect(outline).toBeVisible({ timeout: 20_000 });
  await expect(outline.getByTestId("outline-heading-item")).toHaveText([...expectedHeadings]);

  const summaryBox = await drawer.getByRole("heading", { name: "Summary" }).boundingBox();
  const contentsBox = await drawer.getByRole("heading", { name: "Contents" }).boundingBox();
  expect(summaryBox).not.toBeNull();
  expect(contentsBox).not.toBeNull();
  expect(summaryBox!.y).toBeLessThan(contentsBox!.y);
}

async function expectHeadingAlignedNearViewportTop(container: Locator, heading: Locator) {
  const aligned = async () => {
    const [containerBox, headingBox] = await Promise.all([container.boundingBox(), heading.boundingBox()]);
    if (!containerBox || !headingBox) return false;
    const delta = headingBox.y - containerBox.y;
    return delta >= 0 && delta <= 48;
  };
  await expect
    .poll(async () => {
      if (!await aligned()) return false;
      // A row measurement can replay the original seek after the heading first aligns.
      await container.page().evaluate(() => new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }));
      return aligned();
    }, { timeout: 10_000 })
    .toBe(true);
}

test("Channel renders Contents directly under Summary inside the outer details drawer with an unobstructed prose column", async ({ page }) => {
  const channelWithHeadings = {
    ...E2E_CHANNEL,
    id: "channel-toc",
    name: "release-outline",
    title: "release-outline",
    summary: "Canary stays at 5% for 2 hours before expanding.",
    messageCount: 2,
    historyHeadSequence: 2,
  };
  const channelWithoutHeadings = {
    ...E2E_CHANNEL,
    id: "channel-plain",
    name: "plain-chat",
    title: "plain-chat",
    messageCount: 1,
    historyHeadSequence: 1,
  };

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [channelWithHeadings, channelWithoutHeadings],
  });

  await fixtureJson(page, "history-toc", "**/api/xmatrix/channels/channel-toc/history**", {
    messages: [
      {
        messageId: "m-1",
        channelId: "channel-toc",
        sequence: 1,
        body: [
          "## 1. Background",
          "",
          "```bash",
          "# shell comment must not appear in outline",
          "```",
          "",
          "Initial rollout preparation is green across CI and staging checks.",
          "",
          TALL_FILLER,
        ].join("\n"),
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "m-2",
        channelId: "channel-toc",
        sequence: 2,
        body: [
          "## 2. Rollout Plan",
          "",
          "Start with 5% traffic for 2 hours, then widen to 20% and full production.",
          "",
          TALL_FILLER,
          "",
          "### 2.1 Rollback Guard",
          "",
          "Revert immediately if 5xx exceeds 0.5% or P99 latency doubles.",
          "",
          TALL_FILLER,
        ].join("\n"),
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "m-3",
        channelId: "channel-toc",
        sequence: 3,
        body: [
          "Post-rollout verification notes without extra headings so earlier headings can align all the way to the top edge.",
          "",
          TALL_FILLER,
          "",
          TALL_FILLER,
        ].join("\n"),
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ],
    hasMore: false,
  });

  await fixtureJson(page, "history-plain", "**/api/xmatrix/channels/channel-plain/history**", {
    messages: [
      {
        messageId: "m-plain-1",
        channelId: "channel-plain",
        sequence: 1,
        body: "Just a quick status check without headings.",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ],
    hasMore: false,
  });

  await page.goto("/app/personal-sspaceperso/channels/channel-toc");
  const detailsDrawer = page.getByRole("complementary", { name: "Channel details" });
  await expect(detailsDrawer.getByText("Canary stays at 5% for 2 hours")).toBeVisible({ timeout: 20_000 });
  await expectSummaryAboveContents(detailsDrawer, ["1. Background", "2. Rollout Plan", "2.1 Rollback Guard"]);

  // Prose column remains completely free of floating outline cards
  await expect(page.locator(".app-message-timeline").getByTestId("document-heading-outline")).toHaveCount(0);

  // Clicking a heading aligns it to the top of the timeline without message-row highlighting
  const timeline = page.locator(".app-message-timeline");
  const outlineItems = detailsDrawer.getByTestId("outline-heading-item");
  await outlineItems.nth(1).click();
  await expectHeadingAlignedNearViewportTop(
    timeline,
    timeline.getByRole("heading", { name: "2. Rollout Plan" }),
  );
  await expect(outlineItems.nth(1)).toHaveAttribute("data-active", "true");
  await expect(timeline.locator(".message-jump-highlight")).toHaveCount(0);

  await outlineItems.nth(2).click();
  await expect(
    timeline.getByText("Revert immediately if 5xx exceeds 0.5%"),
  ).toBeVisible();
  await expectHeadingAlignedNearViewportTop(
    timeline,
    timeline.getByRole("heading", { name: "2.1 Rollback Guard" }),
  );
  await expect(outlineItems.nth(2)).toHaveAttribute("data-active", "true");
  await expect(timeline.locator(".message-jump-highlight")).toHaveCount(0);

  // Scrolling up and down keeps TOC highlight synchronized with the heading at the viewport top
  await timeline.evaluate((el) => {
    el.dispatchEvent(new WheelEvent("wheel", { deltaY: -120 }));
    el.scrollTop = 0;
  });
  await expect(outlineItems.nth(0)).toHaveAttribute("data-active", "true");

  await timeline.evaluate((el) => {
    const h = [...el.querySelectorAll<HTMLElement>("h1, h2, h3")].find((node) =>
      node.textContent?.includes("2. Rollout Plan"),
    );
    if (!h) return;
    el.dispatchEvent(new WheelEvent("wheel", { deltaY: 120 }));
    el.scrollTop += h.getBoundingClientRect().top - el.getBoundingClientRect().top - 16;
  });
  await expect(outlineItems.nth(1)).toHaveAttribute("data-active", "true");

  // Switching to a plain channel (< 2 headings) hides Contents
  await page.locator("[data-channel-row-id='channel-plain']").click();
  await expect(
    page.locator(".app-message-timeline").getByText("Just a quick status check without headings."),
  ).toBeVisible();
  await expect(detailsDrawer.getByTestId("document-heading-outline")).toHaveCount(0);
});

async function openChannelWithEmbeddedGuide(page: Page) {
  const socket = await routeHumanSocket(page);
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: 1, historyHeadSequence: 1 }],
  });
  const guide = {
    pageId: PAGE_ID_GUIDE, title: "Guide", spaceId: E2E_SPACE.id, headRevision: 2,
    body: "# Guide\n\n## Steps\n\nLatest plan\n\n> ### Nested detail\n\nCheck release",
    canEdit: true, updatedAt: E2E_NOW,
  };
  await fixtureJson(page, "guide-tree", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages`, {
    pages: [{ ...guide, body: undefined, accessMode: "open", position: "V", parentPageId: null }],
  });
  await stubSectionEdit(page, sectionEdit(PAGE_ID_GUIDE, "steps", guide.title));
  await fixtureJson(page, "guide-doc", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${PAGE_ID_GUIDE}`, { page: guide });
  await fixtureJson(page, "guide-history", `**/api/xmatrix/channels/${E2E_CHANNEL.id}/history**`, {
    messages: [{
      messageId: "host", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: E2E_USER_SENDER,
      body: [
        "## Before", `Read \`page:${PAGE_ID_GUIDE}#steps\``, TALL_FILLER,
        "## After", TALL_FILLER, TALL_FILLER,
      ].join("\n\n"),
    }],
    hasMore: false,
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByRole("heading", { name: "Before" })).toBeVisible();
  await conversationOpened(page);
  await timeline.evaluate((el) => {
    el.dispatchEvent(new WheelEvent("wheel", { deltaY: -800 }));
    el.scrollTop = 0;
  });
  const memory = page.getByTestId("memory-live-window");
  await expect(memory).toContainText("Latest plan");
  return { socket, memory, guide };
}

test("a mounted Memory heading does not displace the host's next Contents target", async ({ page }) => {
  const { memory } = await openChannelWithEmbeddedGuide(page);
  await expect(memory.getByTestId("memory-live-window-body")).toHaveAttribute("data-memory-compact", "true");
  await memory.getByTestId("memory-live-window-expand").click();
  await expect(memory.getByRole("heading", { name: "Nested detail" })).toBeVisible();
  const items = page.getByTestId("outline-heading-item");
  await expect(items).toHaveText(["Before", "After"]);
  await items.last().click();
  const timeline = page.locator(".app-message-timeline");
  await expectHeadingAlignedNearViewportTop(timeline, timeline.getByRole("heading", { name: "After" }));
});

test("a delayed bundle from another channel cannot rewind a mounted Memory", async ({ page }) => {
  const { socket, memory, guide } = await openChannelWithEmbeddedGuide(page);
  const send = (headRevision: number, body: string) => socket.send({
    type: "channel_open_bundle", channelId: "channel-other", spaceId: E2E_SPACE.id,
    pageDocuments: { [PAGE_ID_GUIDE]: { ...guide, headRevision, body: guide.body.replace("Latest plan", body) } },
  });
  send(3, "Current plan");
  await expect(memory).toContainText("Current plan");
  send(1, "Obsolete plan");
  // The next frame on this socket acts as a delivery barrier for the old bundle.
  socket.send({ type: "channel_message_received", message: {
    messageId: "later", channelId: E2E_CHANNEL.id, sequence: 2, sentAt: E2E_NOW,
    body: "Delivery complete", from: E2E_USER_SENDER, reactions: [], annotations: [], attachments: [],
  } });
  await expect(page.locator(".app-message-timeline").getByText("Delivery complete")).toBeVisible();
  await expect(memory).toContainText("Current plan");
});

async function setupGuidePageFixtures(page: Page) {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });

  const guideMeta = {
    pageId: PAGE_ID_GUIDE,
    parentPageId: null,
    title: "Release Guide",
    position: "V",
    accessMode: "open",
    headRevision: 2,
    agentSuggestOnly: false,
    canEdit: true,
    updatedAt: E2E_NOW,
  };

  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
    pages: [guideMeta],
  });
  await fixtureJson(page, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links(?:\?.*)?$/u, {
    links: [],
  });
  await fixtureJson(page, "page-live", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/live$/u, {
    protocol: "xmatrix-page-v2.ticket",
    socketPath: `/ws/pages/space-personal/${PAGE_ID_GUIDE}`,
    canEdit: true,
    headRevision: 2,
  });
  await fixtureJson(page, "page-read", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/read$/u, { revision: 2 });
  await fixtureJson(page, "page-awareness", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/awareness(?:\?.*)?$/u, {
    pageId: PAGE_ID_GUIDE,
    headRevision: 2,
    blocks: [],
  });
  await fixtureJson(page, "page-comments", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/comments(?:\?.*)?$/u, {
    comments: [],
  });
  await fixtureJson(page, "page-doc", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${PAGE_ID_GUIDE}$`, "u"), {
    page: {
      ...guideMeta,
      body: GUIDE_BODY,
      revisionInfo: { revision: 2, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW },
    },
  });

  await mountOutlinePageSocket(page, pageDocument(GUIDE_BODY));
}

test("Page renders Summary, Contents, and Collaborators in the outer right-hand drawer with an unobstructed prose column", async ({ page }) => {
  await setupGuidePageFixtures(page);

  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await page.getByTestId("page-tree").locator(".app-page-row-title", { hasText: "Release Guide" }).click();
  await expect(page.locator(".page-document").first()).toBeVisible({ timeout: 20_000 });

  const pageDetails = page.getByTestId("page-details-drawer");
  await expect(pageDetails).toBeVisible();
  await expect(pageDetails.getByText("Deploy Hub first when authority changes are included")).toBeVisible();
  await expect(pageDetails.getByText("E2E Tester")).toBeVisible();
  await expectSummaryAboveContents(pageDetails, ["Release Guide", "1. Rollout Order", "2. Canary Ratio", "3. Verification"]);

  // Prose column has no floating outline card
  await expect(page.locator(".page-document").first().getByTestId("document-heading-outline")).toHaveCount(0);

  const article = page.locator(".app-page-article").first();
  const pageOutlineItems = pageDetails.getByTestId("outline-heading-item");
  await expect(pageOutlineItems.nth(0)).toHaveAttribute("data-active", "true");

  await pageOutlineItems.nth(2).click();
  await expectHeadingAlignedNearViewportTop(
    article,
    article.getByRole("heading", { name: "2. Canary Ratio" }),
  );
  await expect(pageOutlineItems.nth(2)).toHaveAttribute("data-active", "true");

  // Scrolling the page back to top updates the TOC highlight automatically
  await article.evaluate((el) => {
    el.dispatchEvent(new WheelEvent("wheel", { deltaY: -120 }));
    el.scrollTop = 0;
  });
  await expect(pageOutlineItems.nth(0)).toHaveAttribute("data-active", "true");

  // Desktop PageHeader renders no Page details toggle button; the docked rail stays visible on xl+ and hides automatically when narrow.
  await expect(page.getByRole("button", { name: "Page details" })).toHaveCount(0);
  await expect(pageDetails).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(pageDetails).not.toBeVisible();
  await expect(page.getByRole("button", { name: "Page details" })).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(pageDetails).toBeVisible();
});

async function openPaginatedChannel(page: Page, duplicate = false) {
  const longChannel = {
    ...E2E_CHANNEL,
    id: "channel-long-toc",
    name: "long-discussion",
    title: "long-discussion",
    summary: "Discussing unified interaction model for Channels and Pages.",
    messageCount: 398,
    historyHeadSequence: 398,
  };

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [longChannel],
  });

  await fixtureJson(page, "outline-long", "**/api/xmatrix/channels/channel-long-toc/outline**", {
    channelId: "channel-long-toc",
    entries: [
      { level: 2, title: "频道与页面的交互讨论", messageId: "m-100", sequence: 100, headingIndexInMessage: 0 },
      { level: 3, title: "随手开聊与出处", messageId: "m-100", sequence: 100, headingIndexInMessage: 1 },
      { level: 3, title: "文档目录", messageId: "m-100", sequence: 100, headingIndexInMessage: 2 },
      ...(duplicate ? [{ level: 3, title: "随手开聊与出处", messageId: "m-381", sequence: 381, headingIndexInMessage: 0 }] : []),
    ],
  });

  const recentMessages = Array.from({ length: 18 }, (_, index) => ({
    messageId: `m-${381 + index}`,
    channelId: "channel-long-toc",
    sequence: 381 + index,
    body: duplicate && index === 0 ? "### 随手开聊与出处\n\nRecent copy" : `Recent follow-up reply #${381 + index} without any markdown headings.`,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
  }));

  const olderHeadingMessage = {
    messageId: "m-100",
    channelId: "channel-long-toc",
    sequence: 100,
    body: [
      "## 频道与页面的交互讨论",
      "",
      TALL_FILLER,
      "",
      "### 随手开聊与出处",
      "",
      "Every TOC click should land directly at the top of the viewport without message highlight.",
      "",
      TALL_FILLER,
      "",
      "### 文档目录",
      "",
      TALL_FILLER,
    ].join("\n"),
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
  };

  await fixtureJson(page, "history-long", "**/api/xmatrix/channels/channel-long-toc/history**", {
    messages: recentMessages,
    hasMore: true,
    historyHeadSequence: 398,
  });
  await fixtureJson(
    page,
    "history-long-seek",
    /\/api\/xmatrix\/channels\/channel-long-toc\/history\?.*beforeSequence=101\b/u,
    {
      messages: [olderHeadingMessage],
      hasMore: false,
      historyHeadSequence: 398,
    },
  );

  await page.goto("/app/personal-sspaceperso/channels/channel-long-toc");
}

test("a section link counts duplicate headings across the history boundary", async ({ page }) => {
  await openPaginatedChannel(page, true);
  await expect(page.getByTestId("outline-heading-item")).toHaveCount(4);
  await page.evaluate(() => { location.hash = "#section:随手开聊与出处"; });
  const timeline = page.locator(".app-message-timeline");
  const original = timeline.locator('[id="message:m-100"]').getByRole("heading", { name: "随手开聊与出处" });
  await expectHeadingAlignedNearViewportTop(timeline, original);
  expect(await fixtureRequests(page, "outline-long")).toHaveLength(1);
});

test("Long paginated Channel shows full-channel Contents under Summary even when latest window has no headings", async ({ page }) => {
  await openPaginatedChannel(page);
  const detailsDrawer = page.getByRole("complementary", { name: "Channel details" });
  await expectSummaryAboveContents(detailsDrawer, [
    "频道与页面的交互讨论",
    "随手开聊与出处",
    "文档目录",
  ]);
  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByTestId("document-heading-outline")).toHaveCount(0);
  // Viewing recent messages past m-100 highlights the last preceding section ("文档目录"), not the first entry
  await expect(detailsDrawer.getByTestId("outline-heading-item").nth(2)).toHaveAttribute("data-active", "true");

  const expectOffWindowHeadingAtTop = async () => {
    await expect(
      timeline.getByText("Every TOC click should land directly at the top of the viewport"),
    ).toBeVisible({ timeout: 20_000 });
    await expectHeadingAlignedNearViewportTop(
      timeline,
      timeline.getByRole("heading", { name: "随手开聊与出处" }),
    );
    await expect(detailsDrawer.getByTestId("outline-heading-item").nth(1)).toHaveAttribute("data-active", "true");
    await expect(timeline.locator(".message-jump-highlight")).toHaveCount(0);
  };

  // Clicking an off-window TOC heading seeks history, lands the exact heading at viewport top, and never highlights the message row
  await detailsDrawer.getByTestId("outline-heading-item").nth(1).click();
  await expectOffWindowHeadingAtTop();

  // Opening the channel directly via canonical `#section:<slug>` resolves off-window headings without exposing `#message:` or highlighting
  await page.goto(`/app/personal-sspaceperso/channels/channel-long-toc#section:${encodeURIComponent("随手开聊与出处")}`);
  await expectOffWindowHeadingAtTop();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe("");
});

test.describe("Mobile Page details overlay", () => {
  test.use({
    viewport: { width: 393, height: 852 },
    isMobile: true,
    hasTouch: true,
  });

  test("Phone opens Page details overlay sheet with Summary, Contents, and Collaborators, closing on heading jump", async ({ page }) => {
    await setupGuidePageFixtures(page);

    await page.goto("/app", { waitUntil: "domcontentloaded" });
    const dock = page.getByRole("navigation", { name: "Primary" });
    await dock.getByRole("button", { name: "Memory" }).tap();
    const list = page.getByTestId("page-list");
    await expect(list).toContainText("Release Guide", { timeout: 20_000 });
    await list.getByRole("button", { name: "Release Guide" }).click();
    await expect(page.locator(".page-document").first()).toBeVisible({ timeout: 20_000 });

    // Mobile PageHeader has no standalone PanelRight icon; Page details opens from the overflow `…` menu.
    await expect(page.getByRole("button", { name: "Page details" })).toHaveCount(0);
    const openMobilePageDetails = async () => {
      await page.getByTestId("page-more-menu").click();
      await page.getByRole("menuitem", { name: "Page details" }).click();
    };
    await openMobilePageDetails();

    const overlay = page.getByTestId("page-details-drawer");
    await expect(overlay).toBeVisible();
    await expect(overlay.locator("[data-details-drawer='overlay']")).toBeVisible();
    await expect(overlay.getByText("Deploy Hub first when authority changes are included")).toBeVisible();
    await expect(overlay.getByText("E2E Tester")).toBeVisible();
    await expectSummaryAboveContents(overlay, ["Release Guide", "1. Rollout Order", "2. Canary Ratio", "3. Verification"]);

    // Selecting a heading closes the sheet automatically so the reader lands back on the page
    await overlay.getByTestId("outline-heading-item").nth(2).click();
    await expect(overlay).toHaveCount(0);

    // Re-opening and tapping Back to page closes cleanly
    await openMobilePageDetails();
    await expect(overlay).toBeVisible();
    await overlay.getByRole("button", { name: "Back to page" }).click();
    await expect(overlay).toHaveCount(0);
  });
});
