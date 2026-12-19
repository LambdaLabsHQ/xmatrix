import { test, expect } from "./fixtures";
import { E2E_CHANNEL, E2E_NOW, E2E_SPACE, E2E_USER_SENDER, fixtureJson, fixtureRequestBodies, fixtureRequests, fixtureRule, releaseFixture, routeHumanSocket, installWorkspaceStubs } from "./workspace-fixtures";

const PAGE = { pageId: "p-plan", parentPageId: null, title: "Bali plan", position: "V", accessMode: "open",
  headRevision: 4, agentSuggestOnly: false, canEdit: true, updatedAt: E2E_NOW };
const BEFORE = "# Bali plan\n\n## Itinerary\n\nLeave on 3 November.\n\n## Budget\n\nTo be decided.\n";
const AFTER = "# Bali plan\n\n## Itinerary\n\nLeave on 3 November from Shanghai on GA 859.\n\n## Budget\n\n" +
  "## Stay\n\nTwo weeks in Ubud, then Canggu.\n";
const AGENT = { kind: "agent", identityId: "agent:channel-general:1", agentId: "channel-general:1", userId: "e2e-user",
  email: "", label: "claude", agentName: "claude", instanceId: "channel-general:1", channelInstanceId: "1",
  instanceLabel: "claude" };

function makeTrailEntry(
  eventId: string,
  target: { readonly pageId: string; readonly title: string },
  opts: {
    readonly blockId?: string;
    readonly verb?: "reading" | "editing";
    readonly actorKind?: "agent" | "user";
    readonly actorId?: string;
    readonly actorName?: string;
    readonly scope?: string;
    readonly baseRevision?: number | null;
    readonly createdAt: string;
  },
) {
  return {
    eventId,
    conversationId: E2E_CHANNEL.id,
    pageId: target.pageId,
    pageTitle: target.title,
    headRevision: 4,
    blockId: opts.blockId ?? "",
    actorKind: opts.actorKind ?? "agent",
    actorId: opts.actorId ?? "channel-general:1",
    actorName: opts.actorName ?? "claude",
    verb: opts.verb ?? "reading",
    scope: opts.scope ?? "section",
    revision: 4,
    baseRevision: opts.baseRevision ?? null,
    charOffset: null,
    charEnd: null,
    focusText: null,
    createdAt: opts.createdAt,
  };
}

test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

async function setupPageEditCardFixtures(
  page: Parameters<Parameters<typeof test>[2]>[0]["page"],
  opts: { readonly deferAwareness?: boolean; readonly deferEdits?: boolean; readonly includeUserAsk?: boolean } = {},
) {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, messageCount: 2, historyHeadSequence: 2 }] });
  const messages = [
    ...(opts.includeUserAsk ? [{ messageId: "asked", channelId: E2E_CHANNEL.id, sequence: 1,
      body: "Draft the plan from my mail", sentAt: E2E_NOW, from: E2E_USER_SENDER }] : []),
    { messageId: "reply", channelId: E2E_CHANNEL.id, sequence: 2, body: "Wrote the outline into the page.",
      sentAt: E2E_NOW, from: AGENT },
  ];
  await fixtureJson(page, "edit-history", "**/api/xmatrix/channels/channel-general/history**", { messages, hasMore: false });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [PAGE] });
  await fixtureJson(page, "conversation-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?conversationId=/u,
    { links: [{ linkId: "l-plan", conversationId: E2E_CHANNEL.id, pageId: PAGE.pageId, blockId: "itinerary",
      source: "edit", createdAt: E2E_NOW, lastSeenAt: E2E_NOW }] });
  await fixtureJson(page, "current-page", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-plan$/u,
    { page: { ...PAGE, body: `${AFTER}\n## Notes\n\nReady.\n`,
      revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } } },
    { method: "GET" });
  await fixtureRule(page, { id: "awareness", pattern: /\/pages\/p-plan\/awareness(?:\?.*)?$/u,
    responder: { kind: opts.deferAwareness ? "deferred" : "static", json: {
      pageId: PAGE.pageId, headRevision: 4, blocks: [{ blockId: "itinerary", updated: {
        revision: 3, authors: [{ kind: "agent", id: "a1", label: "claude" }],
        conversationIds: [E2E_CHANNEL.id], createdAt: E2E_NOW } }] } } });
  await fixtureRule(page, { id: "page-edits", pattern: "**/api/xmatrix/channels/channel-general/page-edits/query",
    method: "POST", responder: { kind: opts.deferEdits ? "deferred" : "static", json: { edits: [
    { messageId: "reply", pageId: "p-plan", title: "Bali plan",
      revisions: [{ revision: 2, basedOnRevision: 1 }, { revision: 3, basedOnRevision: 2 }] },
  ] } } });
  for (const [revision, body] of [[1, BEFORE], [2, BEFORE], [3, AFTER]] as const) {
    await fixtureJson(page, `revision-${revision}`, new RegExp(`/api/xmatrix/spaces/[^/]+/pages/p-plan\\?revision=${revision}$`, "u"),
      { page: { ...PAGE, body, revisionInfo: { revision, basedOnRevision: revision - 1, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } } });
  }
}

// Exercise all possible paragraph endings: continued text, a final-line slot,
// and a final-line slot after an earlier split. Both cards share one paragraph.
for (const quotes of [["departure"], ["arrival"], ["departure", "arrival"]]) {
  test(`comments on ${quotes.join(" and ")} precede page edit and GitHub cards in Read and Edit`, async ({ page }) => {
    const url = "https://github.com/LambdaLabsHQ/xmatrix/pull/2500";
    const body = `[Plan](${url}) confirms the departure. ${"Allow time to change planes. ".repeat(6)}Check the arrival.\n\nNext paragraph.`;
    const common = { channelId: E2E_CHANNEL.id, sentAt: E2E_NOW };
    const comment = (quote: string, index: number) => {
      const start = body.indexOf(quote);
      return { ...common, sequence: 3 + index, messageId: quote, from: E2E_USER_SENDER, parentMessageId: "reply",
        body: `\`\`\`comment\ntarget: reply\nquote: ${quote}\nrange: ${start}:${start + quote.length}\n\`\`\`\nWhich airport?` };
    };
    await setupPageEditCardFixtures(page);
    await fixtureJson(page, "comment-history", "**/api/xmatrix/channels/channel-general/history**", {
      messages: [
        { ...common, sequence: 1, messageId: "reply", body, from: AGENT },
        { ...common, sequence: 2, messageId: "app:github:pr:2500:merged", body: "Merged travel plan",
          from: { kind: "app", identityId: "app:github", label: "GitHub", userId: "app:github", email: "" },
          metadata: { xmatrixGitHubPullRequest: { repository: "LambdaLabsHQ/xmatrix", number: 2500, url,
            event: "merged", title: "Travel plan" } } },
        ...quotes.map(comment),
      ], hasMore: false,
    });
    await fixtureJson(page, "comment-edits", "**/api/xmatrix/channels/channel-general/page-edits/query", {
      edits: [{ messageId: "reply", pageId: PAGE.pageId, title: PAGE.title, revisions: [{ revision: 3, basedOnRevision: 2 }],
        cursorAnchor: { blockId: "reply", charOffset: 0, paragraphExcerpt: "confirms the departure" } }],
    }, { method: "POST" });
    await page.goto("/app/personal-sspaceperso/channels/channel-general");
    const row = page.locator('[id="message:reply"]');
    const embeds = row.getByTestId("flow-paragraph-inline-embeds");
    const next = row.locator("p", { hasText: "Next paragraph." });
    const checkOrder = async () => {
      await expect(embeds.getByTestId("page-edit-card")).toBeVisible();
      await expect(embeds.getByTestId("flow-inline-github-slip")).toBeVisible();
      for (const id of quotes) {
        const anchor = row.locator(`[data-comment-id="${id}"]`);
        const card = row.locator(`[data-comment-card-id="${id}"]`);
        await expect(card).toHaveAttribute("data-comment-anchor-aligned", "true");
        const highlight = (await anchor.boundingBox())!;
        const thread = (await card.boundingBox())!;
        const gap = thread.y - (highlight.y + highlight.height);
        expect(gap, id).toBeGreaterThanOrEqual(-1);
        expect(gap, id).toBeLessThanOrEqual(16);
        expect(thread.y + thread.height).toBeLessThanOrEqual((await embeds.boundingBox())!.y);
      }
      const group = (await embeds.boundingBox())!;
      expect(group.y + group.height).toBeLessThanOrEqual((await next.boundingBox())!.y);
    };
    await checkOrder();
    await next.click();
    await expect(row.locator('[data-live-block-editor="edit"]')).toBeVisible();
    await checkOrder();
  });
}

test("a late edit index reveals an Agent reply together with its card", async ({ page }) => {
  await setupPageEditCardFixtures(page, { deferEdits: true });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  await expect.poll(async () => (await fixtureRequests(page, "page-edits")).length).toBeGreaterThan(0);
  const reply = page.locator('[id="message:reply"]');
  await expect(reply).toBeAttached();
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(reply).toBeHidden();
  await releaseFixture(page, "page-edits");
  await expect(reply).toBeVisible();
  await expect(reply.getByTestId("page-edit-card")).toContainText("GA 859");
});

test("page edit cards render section diffs cleanly without top bookmark cards, with a way back", async ({ page }) => {
  await setupPageEditCardFixtures(page, {
    includeUserAsk: true,
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  const card = page.getByTestId("page-edit-card");
  await expect(page.getByTestId("conversation-page-cards")).toHaveCount(0);
  await expect(card).toContainText("+2");
  await expect(card).toContainText("Bali plan");
  // Folded: the sections changed, lines added and taken out, and two changes on a line each, what the page says
  // now before what was only taken out.
  const head = card.locator(".app-page-edit-head");
  await expect(head).toHaveAttribute("aria-expanded", "false");
  await expect(head).toContainText("Itinerary · Budget · Stay");
  await expect(head).toContainText("+2");
  await expect(head).toContainText("−2");
  await expect(card.locator(".app-page-edit-line")).toHaveCount(2);
  await expect(card.locator("ins").first()).toHaveText("from Shanghai on GA 859");
  await expect(card.locator(".app-page-edit-line[data-kind=added]")).toContainText("Two weeks in Ubud, then Canggu.");
  await expect(card.locator("del")).toHaveCount(0);
  await expect(card.locator(".app-page-edit-more")).toHaveText("1 more");
  // Unfolded: every change by section, in page order.
  await head.click();
  await expect(head).toHaveAttribute("aria-expanded", "true");
  await expect(card.locator(".app-page-edit-line")).toHaveCount(3);
  await expect(card.locator(".app-page-edit-line[data-kind=removed] del")).toHaveText("To be decided.");
  // A person's message changed nothing, so only the Agent's reply carries a card.
  await expect(card).toHaveCount(1);
  await expect(page.locator(".app-message-row", { hasText: "Wrote the outline" }).getByTestId("page-edit-card")).toBeVisible();

  // Open shows the page as it is now, with nothing marked in it, and the way back to the message.
  await card.getByRole("button", { name: "Open page" }).click();
  const back = page.getByTestId("page-back-to-message");
  await expect(back).toBeVisible();
  const opened = page.getByTestId("page-preview");
  await expect(opened).toContainText("Leave on 3 November from Shanghai on GA 859.");
  await expect(opened.locator("ins, del, [data-change]")).toHaveCount(0);
  await back.click();
  await expect(page).toHaveURL(/channel-general/u);
  await expect(page.locator(".app-message-row", { hasText: "Wrote the outline" })).toBeVisible();
});

test("expanded Memory diffs keep rich additions and isolate edits inside long paragraphs", async ({ page }) => {
  await setupPageEditCardFixtures(page);
  const context = "之前确认的行程和住宿安排保持不变。".repeat(220);
  const before = "# Bali plan\n\n## Itinerary\n\n" + context + "出发地为北京。";
  const after = before.replace("北京", "上海") +
    "\n\n- **出行提醒** 请保留 `<flight_id>` 并查看[时刻表](https://example.org/schedule)。";
  for (const [revision, body] of [[1, before], [3, after]] as const) {
    await fixtureJson(page, `rich-${revision}`, new RegExp(`/pages/p-plan\\?revision=${revision}$`, "u"),
      { page: { ...PAGE, body, revisionInfo: { revision, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } } });
  }
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const card = page.getByTestId("page-edit-card");
  await card.locator(".app-page-edit-head").click();
  const changes = card.locator(".app-page-edit-section");
  const added = changes.locator('[data-kind="added"]');
  await expect(added.locator("li strong")).toHaveText("出行提醒");
  await expect(added).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(added).toHaveCSS("color", await changes.evaluate((el) => getComputedStyle(el).color));
  await expect(changes.locator("li code")).toHaveText("<flight_id>");
  await expect(changes.getByRole("link", { name: "时刻表" })).toHaveAttribute("href", "https://example.org/schedule");
  await expect(changes.locator("del")).toHaveText("北京");
  await expect(changes.locator("ins")).toHaveText("上海");
  await expect(changes).not.toContainText(context);
  await changes.getByTestId("memory-diff-elided-toggle").first().click();
  await expect(changes).toContainText(context);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test("opening an old edit while the current Page is loading never presents the old revision as live", async ({ page }) => {
  await setupPageEditCardFixtures(page);
  await fixtureRule(page, {
    id: "held-current", pattern: /\/pages\/p-plan$/u, method: "GET",
    responder: { kind: "deferred", json: { page: {
      ...PAGE, body: "# Bali plan\n\n## Itinerary\n\nConfirmed for December.",
      revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW },
    } } },
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const card = page.getByTestId("page-edit-card");
  await expect(card).toContainText("GA 859");
  await expect(card.getByRole("button", { name: "Show live" })).toBeVisible();
  await expect(card.getByTestId("memory-live-window")).toHaveCount(0);
  await card.getByRole("button", { name: "Open page" }).click();
  await expect(page.getByTestId("page-back-to-message")).toBeVisible();
  const preview = page.getByTestId("page-preview");
  await expect(preview.filter({ hasText: "GA 859" })).toHaveCount(0);
  await releaseFixture(page, "held-current");
  await expect(preview).toContainText("Confirmed for December.");
});

test("PageEditCard opens focused multi-slice Memory windows inside Flow without inner scroll traps", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setupPageEditCardFixtures(page);
  await fixtureJson(page, "edit-page", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-plan$/u,
    { page: { ...PAGE, headRevision: 5, body: "# Bali plan\n\n## Itinerary\n\nLeave on 4 November on GA 859.\n\n## Budget\n\n## Stay\n\nTwo weeks in Ubud, then Canggu.\n\n## Notes\n\nReady.\n" } },
    { method: "PUT" });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  // No duplicate top bookmark bar or right-rail Memory card — edited Memory lives strictly inline inside the Flow.
  await expect(page.getByTestId("conversation-page-cards")).toHaveCount(0);
  await expect(page.getByTestId("channel-details-memory")).toHaveCount(0);
  await expect(page.getByTestId("flow-linked-memory")).toHaveCount(0);

  // Compact by default: shows 1-line header + 1-2 line diff preview without auto-expanding duplicate live slices.
  const card = page.getByTestId("page-edit-card");
  await expect(card.getByTestId("page-edit-memory-badge")).toHaveText("Memory updated");
  const slices = card.getByTestId("memory-live-window");
  await expect(slices).toHaveCount(0);
  await expect(card.getByTestId("page-edit-live-window-toggle")).toHaveText("Show live");
  // Folded chromeless card stays compact (< 120px vs ~300px double-chrome card).
  const foldedHeight = await card.evaluate((el) => el.getBoundingClientRect().height);
  expect(foldedHeight).toBeLessThan(120);

  // Multi-slice Live Transclusion: clicking "Show live" reveals focused slices for `Itinerary` and `Stay`
  // (skipping emptied `Budget` and untouched `Notes`, never dumping full page).
  await card.getByTestId("page-edit-live-window-toggle").click();
  await expect(slices).toHaveCount(2);

  const itinerarySlice = slices.nth(0);
  await expect(itinerarySlice.getByTestId("memory-live-window-badge")).toHaveText("Live");
  await expect(itinerarySlice.getByTestId("memory-live-window-breadcrumb")).toContainText("LiveBali plan› Itinerary");
  await expect(itinerarySlice.getByTestId("memory-live-window-body")).toContainText("Leave on 3 November from Shanghai on GA 859.");
  await expect(itinerarySlice.getByTestId("memory-live-window-body")).not.toContainText("Ready.");

  const staySlice = slices.nth(1);
  await expect(staySlice.getByTestId("memory-live-window-breadcrumb")).toContainText("LiveBali plan› Stay");
  await expect(staySlice.getByTestId("memory-live-window-body")).toContainText("Two weeks in Ubud, then Canggu.");
  await expect(staySlice.getByTestId("memory-live-window-body")).not.toContainText("Ready.");

  // Normal vertical scrolling stays in the Flow (no nested vertical scrollbar inside slices),
  // and the Memory slice renders as a flat paper slip with zero card shadow, blur, or outer border.
  const overflowY = await itinerarySlice.getByTestId("memory-live-window-body").evaluate((el) => getComputedStyle(el).overflowY);
  expect(overflowY).toBe("visible");
  const nestedStyle = await itinerarySlice.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { boxShadow: cs.boxShadow, backdropFilter: cs.backdropFilter, borderLeftWidth: cs.borderLeftWidth };
  });
  expect(nestedStyle).toEqual({ boxShadow: "none", backdropFilter: "none", borderLeftWidth: "0px" });

  // No redundant footer bar when no blocks are omitted below (header breadcrumb already opens full page).
  await expect(itinerarySlice.getByTestId("memory-live-window-footer")).toHaveCount(0);

  // Direct WYSIWYG click-to-edit (identical to Channel blocks: no "Edit live" button, no raw <textarea>).
  await expect(itinerarySlice.getByTestId("memory-live-window-edit")).toHaveCount(0);
  await itinerarySlice.getByTestId("memory-live-window-body").click();
  const wysiwyg = itinerarySlice.getByTestId("memory-live-window-editor").locator('[data-live-block-editor="edit"]');
  await expect(wysiwyg).toBeVisible();
  await expect(itinerarySlice.locator("textarea")).toHaveCount(0);
  await wysiwyg.press("ControlOrMeta+a");
  await wysiwyg.pressSequentially("Leave on 4 November on GA 859.");
  await wysiwyg.press("ControlOrMeta+Enter");
  await expect(itinerarySlice.getByTestId("memory-live-window-saved")).toBeVisible();
  await expect.poll(async () => fixtureRequestBodies(page, "edit-page")).toEqual([
    expect.objectContaining({
      baseRevision: 4,
      sectionId: "itinerary",
      body: "## Itinerary\n\nLeave on 4 November on GA 859.\n",
      conversationIds: [E2E_CHANNEL.id],
    }),
  ]);

  // Toggle collapses live slices back to compact preview; clicking a preview line opens live WYSIWYG directly.
  await card.getByTestId("page-edit-live-window-toggle").click();
  await expect(slices).toHaveCount(0);
  await card.locator(".app-page-edit-line").first().click();
  await expect(slices).toHaveCount(2);
  await expect(slices.nth(0).getByTestId("memory-live-window-editor").locator('[data-live-block-editor="edit"]')).toBeFocused();
});

test("Flow keeps unedited page and section refs as inline chips while embedding updated section slices inline", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const refPageId = "22222222-2222-4222-8222-222222222222";
  const readOnlyPageId = "33333333-3333-4333-8333-333333333333";
  const refPage = { ...PAGE, pageId: refPageId };
  const readOnlyPage = { ...PAGE, pageId: readOnlyPageId, title: "Read Only Notes" };
  const fullBody = `${AFTER}\n- **Safety** Check \`<booking_id>\` before travel.\n\n## Notes\n\nSecret untouched notes.\n`;
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, messageCount: 3, historyHeadSequence: 3 }] });
  await fixtureJson(page, "ref-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [
      {
        messageId: "m-bare",
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: `Whole page pointer page:${refPageId} and unedited section page:${readOnlyPageId}#stay should stay chips only.`,
        sentAt: "2026-07-20T12:00:01.000Z",
        from: E2E_USER_SENDER,
      },
      {
        messageId: "m-early",
        channelId: E2E_CHANNEL.id,
        sequence: 2,
        body: `Check lodging in page:${refPageId}#stay and early ref page:${refPageId}#itinerary.`,
        sentAt: "2026-07-20T12:00:05.000Z",
        from: E2E_USER_SENDER,
      },
      {
        messageId: "m-latest",
        channelId: E2E_CHANNEL.id,
        sequence: 3,
        body: `Decision aligned with page:${refPageId}#itinerary for next week.`,
        sentAt: "2026-07-20T12:00:10.000Z",
        from: AGENT,
      },
    ],
    hasMore: false,
  });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [refPage, readOnlyPage] });
  await fixtureJson(page, "cursor-trail", "**/api/xmatrix/channels/channel-general/memory-cursor-trail**", {
    spaceId: E2E_SPACE.id,
    entries: [
      makeTrailEntry("ev-read-only", readOnlyPage, { blockId: "stay", verb: "reading", createdAt: "2026-07-20T12:00:02.000Z" }),
      makeTrailEntry("ev-edit-stay", refPage, { blockId: "stay", verb: "editing", baseRevision: 3, createdAt: "2026-07-20T12:00:04.000Z" }),
      makeTrailEntry("ev-edit-itinerary", refPage, { blockId: "itinerary", verb: "editing", baseRevision: 3, createdAt: "2026-07-20T12:00:09.000Z" }),
    ],
  });
  await fixtureJson(page, "current-page", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${refPageId}$`, "u"), {
    page: {
      ...refPage,
      body: fullBody,
      revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: [E2E_CHANNEL.id], createdAt: E2E_NOW },
    },
  }, { method: "GET" });
  await fixtureJson(page, "read-only-page", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${readOnlyPageId}$`, "u"), {
    page: {
      ...readOnlyPage,
      body: fullBody,
      revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: ["other-channel"], createdAt: E2E_NOW },
    },
  }, { method: "GET" });
  await fixtureJson(page, "prev-page", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${refPageId}\\?revision=3$`, "u"), {
    page: {
      ...refPage,
      headRevision: 3,
      body: BEFORE,
      revisionInfo: { revision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW },
    },
  }, { method: "GET" });
  await fixtureJson(page, "edit-page-inline", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${refPageId}$`, "u"), {
    // The save acknowledges r5. A following GET still answers r4, and must
    // not erase this edit or bring back a stale diff in the other window.
    revision: 5, headRevision: 5,
  }, { method: "PUT" });

  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  // Bare whole-page references AND unedited section references NEVER open inline Memory windows; they remain inline chips.
  const bareRow = page.locator(".app-message-row", { hasText: "Whole page pointer" });
  await expect(bareRow.getByTestId("memory-live-window")).toHaveCount(0);
  await expect(bareRow.getByTestId("page-reference-chip")).toHaveCount(2);

  // Updated sections of the same Memory page embed independently across messages (`#stay` on m-early, `#itinerary` on m-latest).
  const stayRow = page.locator(".app-message-row", { hasText: "Check lodging in" });
  const stayWindow = stayRow.getByTestId("memory-live-window");
  await expect(stayWindow).toHaveCount(1);
  await expect(stayWindow.getByTestId("memory-live-window-badge")).toHaveText("Memory updated");
  await expect(stayWindow.getByTestId("memory-live-window-breadcrumb")).toContainText("› Stay");
  const stayDiff = stayWindow.getByTestId("memory-live-window-diff");
  await expect(stayDiff.locator("li strong")).toHaveText("Safety");
  await expect(stayDiff.locator("li code")).toHaveText("<booking_id>");
  await expect(stayDiff).not.toContainText("Secret untouched notes.");
  await stayWindow.getByTestId("memory-live-window-diff-toggle").click();
  await expect(stayWindow.getByTestId("memory-live-window-body")).toContainText("Two weeks in Ubud, then Canggu.");

  const latestRow = page.locator(".app-message-row", { hasText: "Decision aligned with" });
  const liveWindow = latestRow.getByTestId("memory-live-window");
  await expect(liveWindow).toHaveCount(1);
  await expect(liveWindow).toHaveAttribute("data-memory-embed", "true");
  await expect(liveWindow.getByTestId("memory-live-window-badge")).toHaveText("Memory updated");
  // Updated inline slice defaults to Diff ON; toggling Diff switches to the live editable body cleanly.
  const diffView = liveWindow.getByTestId("memory-live-window-diff");
  await expect(diffView).toBeVisible();
  await expect(diffView.locator("ins").first()).toHaveText("from Shanghai on GA 859");
  await expect(diffView.getByTestId("memory-live-window-expand")).toHaveCount(0);
  await liveWindow.getByTestId("memory-live-window-diff-toggle").click();
  await expect(liveWindow.getByTestId("memory-live-window-body")).toHaveAttribute("data-memory-compact", "true");
  await expect(liveWindow.getByTestId("memory-live-window-editor")).toHaveCount(0);
  await expect(liveWindow.getByTestId("memory-live-window-body")).toContainText("Leave on 3 November from Shanghai on GA 859.");
  await expect(liveWindow.getByTestId("memory-live-window-body")).not.toContainText("Secret untouched notes.");
  // Standalone Memory slip has zero card shadow, zero outer border, and zero backdrop blur.
  const paperStyle = await liveWindow.evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      boxShadow: cs.boxShadow,
      backdropFilter: cs.backdropFilter,
      borderTopWidth: cs.borderTopWidth,
      borderLeftWidth: cs.borderLeftWidth,
      borderBottomWidth: cs.borderBottomWidth,
    };
  });
  expect(paperStyle).toEqual({
    boxShadow: "none",
    backdropFilter: "none",
    borderTopWidth: "0px",
    borderLeftWidth: "0px",
    borderBottomWidth: "0px",
  });
  // Duplicated section heading is omitted in reading mode (header already names "› Itinerary").
  await expect(liveWindow.getByTestId("memory-live-window-body").locator("h2")).toHaveCount(0);

  // Single-clicking the embedded Memory slice enters WYSIWYG ProseMirror edit mode directly (no Edit live button / textarea).
  await expect(liveWindow.getByTestId("memory-live-window-edit")).toHaveCount(0);
  await liveWindow.getByTestId("memory-live-window-body").click();
  const wysiwyg = liveWindow.getByTestId("memory-live-window-editor").locator('[data-live-block-editor="edit"]');
  await expect(wysiwyg).toBeVisible();
  await expect(liveWindow.locator("textarea")).toHaveCount(0);
  await wysiwyg.press("ControlOrMeta+a");
  await wysiwyg.pressSequentially("Updated via direct WYSIWYG click in Flow.");
  await wysiwyg.press("ControlOrMeta+Enter");
  await expect(liveWindow.getByTestId("memory-live-window-saved")).toBeVisible();
  await expect.poll(async () => fixtureRequestBodies(page, "edit-page-inline")).toEqual([
    expect.objectContaining({
      baseRevision: 4,
      sectionId: "itinerary",
      body: "## Itinerary\n\nUpdated via direct WYSIWYG click in Flow.\n",
      conversationIds: [E2E_CHANNEL.id],
    }),
  ]);

  // Collapse button folds the Memory body without removing its header bar.
  await liveWindow.getByTestId("memory-live-window-collapse").click();
  await expect(liveWindow.getByTestId("memory-live-window-body")).toHaveCount(0);
  await expect(liveWindow.getByTestId("memory-live-window-badge")).toBeVisible();

  // Clicking the header breadcrumb opens the full Memory document (now showing all sections including Notes).
  await expect(stayWindow.getByTestId("memory-live-window-body")).toContainText("Two weeks in Ubud, then Canggu.");
  await stayWindow.getByTestId("memory-live-window-breadcrumb").click();
  await expect(page.getByTestId("page-preview")).toContainText("Secret untouched notes.");
  await expect(page.getByTestId("page-preview")).toContainText("Updated via direct WYSIWYG click in Flow.");
});

test("Long edited Memory section renders only the focused changed range and preserves untouched blocks on live save", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const longBefore = [
    "# Launch Plan",
    "",
    "## Checklist",
    "",
    ...Array.from({ length: 12 }, (_, idx) => `- Step ${idx + 1}: baseline detail ${idx + 1}.`),
    "",
    "### Post-launch",
    "",
    "Monitor latency for 48 hours.",
    "",
  ].join("\n");
  const longAfter = longBefore.replace("- Step 9: baseline detail 9.", "- Step 9: canary rolled to 50%.");

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, messageCount: 1, historyHeadSequence: 1 }] });
  await fixtureJson(page, "long-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{ messageId: "m-long", channelId: E2E_CHANNEL.id, sequence: 1, body: "Updated rollout checklist.", sentAt: E2E_NOW, from: AGENT }],
    hasMore: false,
  });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [{ ...PAGE, title: "Launch Plan" }] });
  await fixtureJson(page, "current-page", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-plan$/u, {
    page: { ...PAGE, title: "Launch Plan", body: longAfter, revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } },
  }, { method: "GET" });
  await fixtureJson(page, "page-edits", "**/api/xmatrix/channels/channel-general/page-edits/query", {
    edits: [{ messageId: "m-long", pageId: "p-plan", title: "Launch Plan", revisions: [{ revision: 4, basedOnRevision: 3 }] }],
  }, { method: "POST" });
  await fixtureJson(page, "rev-3", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-plan\?revision=3$/u, {
    page: { ...PAGE, title: "Launch Plan", body: longBefore, revisionInfo: { revision: 3, basedOnRevision: 2, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } },
  });
  await fixtureJson(page, "rev-4", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-plan\?revision=4$/u, {
    page: { ...PAGE, title: "Launch Plan", body: longAfter, revisionInfo: { revision: 4, basedOnRevision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } },
  });
  await fixtureJson(page, "save-focused", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-plan$/u, {
    page: { ...PAGE, title: "Launch Plan", headRevision: 5, body: longAfter.replace("canary rolled to 50%.", "canary rolled to 100%.") },
  }, { method: "PUT" });

  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  const card = page.getByTestId("page-edit-card");
  await card.getByTestId("page-edit-live-window-toggle").click();
  const slice = card.getByTestId("memory-live-window");
  await expect(slice).toHaveCount(1);
  await expect(slice).toHaveAttribute("data-slice-truncated", "true");
  await expect(slice.getByTestId("memory-live-window-omitted-before")).toContainText("7 earlier blocks");
  await expect(slice.getByTestId("memory-live-window-scope-cue")).toContainText("2 more blocks");
  const sliceBody = slice.getByTestId("memory-live-window-body");
  await expect(sliceBody).toContainText("Step 8: baseline detail 8.");
  await expect(sliceBody).toContainText("Step 9: canary rolled to 50%.");
  await expect(sliceBody).toContainText("Step 10: baseline detail 10.");
  // Untouched earlier/later bullets and child ### subsection are NOT dumped into the Flow slice.
  await expect(sliceBody).not.toContainText("Step 1: baseline detail 1.");
  await expect(sliceBody).not.toContainText("Step 12: baseline detail 12.");
  await expect(sliceBody).not.toContainText("Monitor latency for 48 hours.");

  // Editing the focused slice directly in WYSIWYG preserves untouched bullets AND child ### subsection losslessly.
  await sliceBody.click();
  const wysiwyg = slice.getByTestId("memory-live-window-editor").locator('[data-live-block-editor="edit"]');
  await expect(wysiwyg).toBeVisible();
  await expect(wysiwyg).not.toContainText("Step 1:");
  await wysiwyg.press("ControlOrMeta+a");
  await wysiwyg.pressSequentially("- Step 8: baseline detail 8.");
  await wysiwyg.press("Enter");
  await wysiwyg.pressSequentially("Step 9: canary rolled to 100%.");
  await wysiwyg.press("Enter");
  await wysiwyg.pressSequentially("Step 10: baseline detail 10.");
  await wysiwyg.press("ControlOrMeta+Enter");
  await expect(slice.getByTestId("memory-live-window-saved")).toBeVisible();

  await expect.poll(async () => fixtureRequestBodies(page, "save-focused")).toEqual([
    expect.objectContaining({
      baseRevision: 4,
      sectionId: "checklist",
      conversationIds: [E2E_CHANNEL.id],
      body: expect.stringMatching(/^## Checklist[\s\S]*- Step 1: baseline detail 1\.[\s\S]*Step 9: canary rolled to 100%\.[\s\S]*- Step 12: baseline detail 12\.[\s\S]*### Post-launch[\s\S]*Monitor latency for 48 hours\./u),
    }),
  ]);
});

test("Open page from PageEditCard lands instantaneously at the exact edited line far below the fold", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const fillerSections = Array.from({ length: 18 }, (_, i) =>
    `## Background ${i + 1}\n\nParagraph ${i + 1} with enough content to push the edited focus point far below the first viewport.\n`,
  ).join("\n");
  const checklistBefore = Array.from({ length: 30 }, (_, i) =>
    `- Step ${i + 1}: baseline rollout check ${i + 1}.`,
  ).join("\n");
  const focusLine = "Space 频道、Page 与待审队列实时同步已验证通过。";
  const checklistAfter = checklistBefore.replace(
    "- Step 26: baseline rollout check 26.",
    `- Step 26: ${focusLine}`,
  );
  const longBefore = `# Architecture Plan\n\n${fillerSections}\n## Rollout Checklist\n\n${checklistBefore}\n\n## Appendix\n\nEnd of document.\n`;
  const longAfter = `# Architecture Plan\n\n${fillerSections}\n## Rollout Checklist\n\n${checklistAfter}\n\n## Appendix\n\nEnd of document.\n`;

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, messageCount: 1, historyHeadSequence: 1 }] });
  await fixtureJson(page, "focus-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{ messageId: "m-focus", channelId: E2E_CHANNEL.id, sequence: 1, body: "Updated rollout item 26.", sentAt: E2E_NOW, from: AGENT }],
    hasMore: false,
  });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
    pages: [{ ...PAGE, title: "Architecture Plan" }],
  });
  await fixtureJson(page, "current-page", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-plan$/u, {
    page: { ...PAGE, title: "Architecture Plan", body: longAfter, revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } },
  }, { method: "GET" });
  await fixtureJson(page, "page-edits", "**/api/xmatrix/channels/channel-general/page-edits/query", {
    edits: [{ messageId: "m-focus", pageId: "p-plan", title: "Architecture Plan", revisions: [{ revision: 4, basedOnRevision: 3 }] }],
  }, { method: "POST" });
  await fixtureJson(page, "rev-3", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-plan\?revision=3$/u, {
    page: { ...PAGE, title: "Architecture Plan", body: longBefore, revisionInfo: { revision: 3, basedOnRevision: 2, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } },
  });
  await fixtureJson(page, "rev-4", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-plan\?revision=4$/u, {
    page: { ...PAGE, title: "Architecture Plan", body: longAfter, revisionInfo: { revision: 4, basedOnRevision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } },
  });

  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const card = page.getByTestId("page-edit-card");
  const openBtn = card.getByRole("button", { name: "Open page" });
  await expect(openBtn).toBeVisible();
  // Hover briefly to warm chunks & AST just like a real cursor moving to "Open page ↗".
  await openBtn.hover();
  await page.waitForTimeout(150);

  // Observe the DOM across the click to prove zero skeleton flash and measure click -> first painted focus frame.
  await page.evaluate((text) => {
    const tracker = {
      sawSkeleton: false,
      clickAt: 0,
      landedAt: 0,
      scrollTopAtLand: 0,
      inViewportAtLand: false,
      highlightedAtLand: false,
    };
    (window as unknown as Record<string, unknown>).__focusOpenTracker = tracker;
    window.addEventListener("click", () => {
      tracker.clickAt = performance.now();
    }, { capture: true, once: true });
    const observer = new MutationObserver(() => {
      if (document.querySelector("[aria-label='Loading page']")) {
        tracker.sawSkeleton = true;
      }
      if (tracker.landedAt) return;
      const article = document.querySelector(".app-page-article");
      const items = Array.from(document.querySelectorAll("[data-testid='page-preview'] li"));
      const target = items.find((el) => el.textContent?.includes(text)) ?? null;
      if (!article || !target) return;
      const aRect = article.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      tracker.landedAt = performance.now();
      tracker.scrollTopAtLand = article.scrollTop;
      tracker.inViewportAtLand = tRect.top >= aRect.top - 4 && tRect.bottom <= aRect.bottom + 4;
      tracker.highlightedAtLand = target.getAttribute("data-page-focus-target") === "true";
      observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }, focusLine);

  await openBtn.click();

  const opened = page.getByTestId("page-preview");
  await expect(opened).toBeVisible();
  const focusItem = opened.locator("li", { hasText: focusLine });
  await expect(focusItem).toBeVisible();

  const metrics = await page.evaluate((text) => {
    const tracker = (window as unknown as Record<string, unknown>).__focusOpenTracker as {
      sawSkeleton: boolean;
      clickAt: number;
      landedAt: number;
      scrollTopAtLand: number;
      inViewportAtLand: boolean;
      highlightedAtLand: boolean;
    };
    const article = document.querySelector(".app-page-article");
    const items = Array.from(document.querySelectorAll("[data-testid='page-preview'] li"));
    const target = items.find((el) => el.textContent?.includes(text)) ?? null;
    if (!article || !target) return null;
    const aRect = article.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    return {
      sawSkeleton: tracker.sawSkeleton,
      elapsedMs: tracker.landedAt && tracker.clickAt ? tracker.landedAt - tracker.clickAt : -1,
      scrollTop: article.scrollTop,
      inViewport: tRect.top >= aRect.top - 4 && tRect.bottom <= aRect.bottom + 4,
      highlighted: target.getAttribute("data-page-focus-target") === "true",
      scrollTopAtLand: tracker.scrollTopAtLand,
      inViewportAtLand: tracker.inViewportAtLand,
    };
  }, focusLine);

  expect(metrics).not.toBeNull();
  expect(metrics!.sawSkeleton).toBe(false);
  expect(metrics!.scrollTop).toBeGreaterThan(500);
  expect(metrics!.inViewport).toBe(true);
  expect(metrics!.highlighted).toBe(true);
  // Positioned synchronously before first paint (scrollTop already set when preview first mutates DOM).
  expect(metrics!.scrollTopAtLand).toBeGreaterThan(500);
  expect(metrics!.inViewportAtLand).toBe(true);
  expect(metrics!.elapsedMs).toBeGreaterThanOrEqual(0);
  expect(metrics!.elapsedMs).toBeLessThan(250);
});

for (const flag of [false, undefined]) {
  test(`Flow skips placement reads when its own Space flag is ${flag}`, async ({ page }) => {
    await installWorkspaceStubs(page, {
      spaces: [
        { ...E2E_SPACE, blockPlacementsEnabled: flag },
        { ...E2E_SPACE, id: "other-space", name: "Other", blockPlacementsEnabled: true },
      ],
      channels: [{ ...E2E_CHANNEL, messageCount: 1, historyHeadSequence: 1 }],
    });
    await fixtureJson(page, "placement-probe", /\/containers\/[^/]+\/blocks(?:\?.*)?$/u, { blocks: [] });
    await fixtureJson(page, "flow-history", "**/api/xmatrix/channels/channel-general/history**", {
      messages: [{ messageId: "ready", channelId: E2E_CHANNEL.id, sequence: 1,
        body: "Flow loaded without placements", sentAt: E2E_NOW, from: E2E_USER_SENDER }],
      hasMore: false,
    });
    await page.goto("/app/personal-sspaceperso/channels/channel-general");
    await expect(page.locator(".app-message-row", { hasText: "Flow loaded without placements" })).toBeVisible();
    expect(await fixtureRequests(page, "placement-probe")).toEqual([]);
  });
}

test("Placed external Memory blocks render live in Flow, honor read-only permissions, and unplace safely", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [{ ...E2E_SPACE, blockPlacementsEnabled: true }], channels: [E2E_CHANNEL] });
  await fixtureJson(page, "container-blocks", /\/api\/xmatrix\/spaces\/[^/]+\/containers\/channel-general\/blocks$/u, {
    containerId: E2E_CHANNEL.id,
    blocks: [
      {
        blockId: "blk-editable",
        containerId: E2E_CHANNEL.id,
        containerKind: "channel",
        homeContainerId: "p-arch",
        homeContainerKind: "page",
        isExternalPlacement: true,
        entityVersion: 2,
        body: "## Rollout Plan\n\nCanary 10% traffic.",
        headingSlug: "rollout-plan",
        updatedAt: E2E_NOW,
        canEditContent: true,
        canMoveOrUnplace: true,
      },
      {
        blockId: "blk-readonly",
        containerId: E2E_CHANNEL.id,
        containerKind: "channel",
        homeContainerId: "p-sec",
        homeContainerKind: "page",
        isExternalPlacement: true,
        entityVersion: 1,
        body: "## Security Policy\n\nNo direct Agent edits.",
        headingSlug: "security-policy",
        updatedAt: E2E_NOW,
        canEditContent: false,
        canMoveOrUnplace: true,
      },
    ],
  }, { method: "GET" });
  await fixtureJson(page, "patch-placed", /\/api\/xmatrix\/spaces\/[^/]+\/containers\/channel-general\/blocks\/blk-editable$/u,
    { kind: "edit", blockId: "blk-editable", homeContainerId: "p-arch", entityVersion: 3, body: "## Rollout Plan\n\nCanary 50% traffic.", updatedAt: E2E_NOW },
    { method: "PATCH" });
  await fixtureJson(page, "unplace-placed", /\/api\/xmatrix\/spaces\/[^/]+\/containers\/channel-general\/blocks\/blk-editable$/u,
    { removed: true }, { method: "DELETE" });

  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const container = page.getByTestId("flow-placed-memory-windows");
  const windows = container.getByTestId("memory-live-window");
  await expect(windows).toHaveCount(2);

  // Read-only Memory window enforces home page permission and ignores click-to-edit.
  const readonlyWindow = windows.nth(1);
  await expect(readonlyWindow.getByTestId("memory-live-window-readonly")).toBeVisible();
  await expect(readonlyWindow.getByTestId("memory-live-window-edit")).toHaveCount(0);
  await readonlyWindow.getByTestId("memory-live-window-body").click();
  await expect(readonlyWindow.getByTestId("memory-live-window-editor")).toHaveCount(0);

  // Editable placed block enters WYSIWYG directly on click, writes through via PATCH once, and unplaces via DELETE.
  const editableWindow = windows.nth(0);
  await expect(editableWindow.getByTestId("memory-live-window-edit")).toHaveCount(0);
  await editableWindow.getByTestId("memory-live-window-body").click();
  const wysiwyg = editableWindow.getByTestId("memory-live-window-editor").locator('[data-live-block-editor="edit"]');
  await expect(wysiwyg).toBeVisible();
  await wysiwyg.press("ControlOrMeta+a");
  await wysiwyg.pressSequentially("## Rollout Plan");
  await wysiwyg.press("Enter");
  await wysiwyg.pressSequentially("Canary 50% traffic.");
  await wysiwyg.press("ControlOrMeta+Enter");
  await expect.poll(async () => (await fixtureRequestBodies(page, "patch-placed")).at(-1)).toEqual(
    expect.objectContaining({ body: "## Rollout Plan\n\nCanary 50% traffic." }),
  );

  await editableWindow.getByTestId("memory-live-window-unplace").click();
  await expect.poll(async () => fixtureRequests(page, "unplace-placed")).toHaveLength(1);
});

test("Flow-linked Memory shows updated pages and quoted discussion anchors while hiding read-only and unquoted manual links", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const updatedPage = { ...PAGE, pageId: "p-updated", title: "Realtime Flow" };
  const legacyUpdatedPage = { ...PAGE, pageId: "p-legacy-updated", title: "Legacy Link Page" };
  const readPage = { ...PAGE, pageId: "55555555-5555-4555-8555-555555555555", title: "Design Spec" };
  const unquotedManualPage = { ...PAGE, pageId: "p-whole-read", title: "Workspace Guide", summary: { text: "Current workspace guidelines.", revision: 4, at: E2E_NOW } };
  const quotedAnchorPage = { ...PAGE, pageId: "p-quoted-anchor", title: "Quoted Context", summary: { text: "Discussion origin.", revision: 4, at: E2E_NOW } };

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, messageCount: 1, historyHeadSequence: 1 }] });
  await fixtureJson(page, "activity-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{ messageId: "m-activity", channelId: E2E_CHANNEL.id, sequence: 1, body: `Shipped the fix, checked page:${readPage.pageId} and updated Memory.`, sentAt: E2E_NOW, from: AGENT }],
    hasMore: false,
  });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
    pages: [updatedPage, legacyUpdatedPage, readPage, unquotedManualPage, quotedAnchorPage],
  });
  await fixtureJson(page, "conversation-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?conversationId=/u, {
    links: [
      { linkId: "l-upd", conversationId: E2E_CHANNEL.id, pageId: updatedPage.pageId, blockId: "itinerary", source: "edit", createdAt: E2E_NOW, lastSeenAt: E2E_NOW },
      { linkId: "l-legacy", conversationId: E2E_CHANNEL.id, pageId: legacyUpdatedPage.pageId, blockId: "itinerary", source: "read", createdAt: E2E_NOW, lastSeenAt: E2E_NOW },
      { linkId: "l-read", conversationId: E2E_CHANNEL.id, pageId: readPage.pageId, blockId: "stay", source: "read", createdAt: E2E_NOW, lastSeenAt: E2E_NOW },
      { linkId: "l-whole", conversationId: E2E_CHANNEL.id, pageId: unquotedManualPage.pageId, blockId: "", source: "manual", createdAt: E2E_NOW, lastSeenAt: E2E_NOW },
      {
        linkId: "l-quote",
        conversationId: E2E_CHANNEL.id,
        pageId: quotedAnchorPage.pageId,
        blockId: "",
        source: "manual",
        anchor: { quote: "Leave on 3 November.", prefix: "", suffix: "", blockId: "" },
        createdAt: E2E_NOW,
        lastSeenAt: E2E_NOW,
      },
    ],
  });

  await fixtureJson(page, "p-updated-head", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-updated$/u, {
    page: { ...updatedPage, body: AFTER, revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: [E2E_CHANNEL.id], createdAt: E2E_NOW } },
  });
  await fixtureJson(page, "p-updated-prev", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-updated\?revision=3$/u, {
    page: { ...updatedPage, headRevision: 3, body: BEFORE, revisionInfo: { revision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } },
  });
  await fixtureJson(page, "p-legacy-head", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-legacy-updated$/u, {
    page: { ...legacyUpdatedPage, body: AFTER, revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: [E2E_CHANNEL.id], createdAt: E2E_NOW } },
  });
  await fixtureJson(page, "p-legacy-prev", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-legacy-updated\?revision=3$/u, {
    page: { ...legacyUpdatedPage, headRevision: 3, body: BEFORE, revisionInfo: { revision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } },
  });
  await fixtureJson(page, "p-read-head", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/55555555-5555-4555-8555-555555555555$/u, {
    page: { ...readPage, body: AFTER, revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: ["other-channel"], createdAt: E2E_NOW } },
  });
  await fixtureJson(page, "p-read-prev", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/55555555-5555-4555-8555-555555555555\?revision=3$/u, {
    page: { ...readPage, headRevision: 3, body: BEFORE, revisionInfo: { revision: 3, kind: "edit", authors: [], conversationIds: ["other-channel"], createdAt: E2E_NOW } },
  });
  await fixtureJson(page, "p-whole-head", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-whole-read$/u, {
    page: { ...unquotedManualPage, body: AFTER, revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: ["other-channel"], createdAt: E2E_NOW } },
  });
  await fixtureJson(page, "p-quote-head", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-quoted-anchor$/u, {
    page: { ...quotedAnchorPage, body: AFTER, revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: ["other-channel"], createdAt: E2E_NOW } },
  });

  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  // 1. Explicit edited link defaults to Diff ON with "Memory updated" badge and +1/-1 stats.
  const updatedWin = page.locator('[data-testid="memory-live-window"][data-page-id="p-updated"]');
  await expect(updatedWin).toBeVisible();
  await expect(updatedWin.getByTestId("memory-live-window-badge")).toHaveText("Memory updated");
  await expect(updatedWin.getByTestId("memory-live-window-diff-toggle")).toHaveAttribute("aria-pressed", "true");
  await expect(updatedWin.getByTestId("memory-live-window-diff")).toBeVisible();
  await expect(updatedWin).toContainText("r3 → r4");
  await expect(updatedWin.getByTestId("memory-live-window-diff").locator("ins").first()).toHaveText("from Shanghai on GA 859");
  await expect(updatedWin).toContainText("+1");
  await expect(updatedWin).toContainText("−1");
  await expect(updatedWin.getByTestId("memory-live-window-body")).toHaveCount(0);

  // 2. Pre-existing read link whose latest revision was authored in this Flow also promotes to "Memory updated" + default Diff.
  const legacyWin = page.locator('[data-testid="memory-live-window"][data-page-id="p-legacy-updated"]');
  await expect(legacyWin.getByTestId("memory-live-window-badge")).toHaveText("Memory updated");
  await expect(legacyWin.getByTestId("memory-live-window-diff")).toBeVisible();

  // 3. Read-only link from another Flow AND unquoted manual link stay completely out of the Flow stream.
  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.locator(`[data-testid="memory-live-window"][data-page-id="${readPage.pageId}"]`)).toHaveCount(0);
  await expect(timeline.locator('[data-testid="flow-linked-memory-ref"][data-page-id="p-whole-read"]')).toHaveCount(0);

  // 4. Passage-quoted discussion anchor remains visible in Flow with its quote.
  const quotedRef = timeline.locator('[data-testid="flow-linked-memory-ref"][data-page-id="p-quoted-anchor"]');
  await expect(quotedRef).toBeVisible();
  await expect(quotedRef.getByTestId("flow-linked-memory-badge")).toHaveText("Memory linked");
  await expect(quotedRef).toContainText("Leave on 3 November.");

  // 5. Clicking Diff on the updated card switches cleanly to the live editable body and back.
  await updatedWin.getByTestId("memory-live-window-diff-toggle").click();
  await expect(updatedWin.getByTestId("memory-live-window-diff-toggle")).toHaveAttribute("aria-pressed", "false");
  await expect(updatedWin.getByTestId("memory-live-window-body")).toContainText("Leave on 3 November from Shanghai on GA 859.");
  await updatedWin.getByTestId("memory-live-window-diff-toggle").click();
  await expect(updatedWin.getByTestId("memory-live-window-diff")).toBeVisible();

  await page.screenshot({ path: test.info().outputPath("memory-activity-desktop-1440.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(updatedWin.getByTestId("memory-live-window-diff")).toBeVisible();
  const mobileOverflow = await updatedWin.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(mobileOverflow).toBe(false);
  await page.screenshot({ path: test.info().outputPath("memory-activity-mobile-390.png") });
});

test("Flow hides all read cursor-trail receipts, Jev auto-links, and unedited section embeds while showing updated Memory cleanly", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const CODEX = {
    kind: "agent",
    identityId: "agent:channel-general:2",
    agentId: "channel-general:2",
    userId: "e2e-user",
    email: "",
    label: "codex",
    agentName: "codex",
    instanceId: "channel-general:2",
    channelInstanceId: "2",
    instanceLabel: "codex",
  };
  const mobilePage = { ...PAGE, pageId: "11111111-1111-4111-8111-111111111111", title: "移动端设计：文档化频道在手机上的形态" };
  const specPage = { ...PAGE, pageId: "22222222-2222-4222-8222-222222222222", title: "Architecture Spec" };
  const updatedPage = { ...PAGE, pageId: "33333333-3333-4333-8333-333333333333", title: "Rollout Log" };
  const autoPage = {
    ...PAGE,
    pageId: "44444444-4444-4444-8444-444444444444",
    title: "Auto Attached Context",
    summary: { text: "Attached automatically when the Flow started.", revision: 4, at: E2E_NOW },
  };

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: 2, historyHeadSequence: 2 }],
  });
  await fixtureJson(page, "reader-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [
      {
        messageId: "m-claude",
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: `Claude reviewed page:${mobilePage.pageId} and updated Rollout Log.`,
        sentAt: "2026-07-20T12:00:10.000Z",
        from: AGENT,
      },
      {
        messageId: "m-codex",
        channelId: E2E_CHANNEL.id,
        sequence: 2,
        body: `Codex checked page:${specPage.pageId}#stay.`,
        sentAt: "2026-07-20T12:00:12.000Z",
        from: CODEX,
      },
    ],
    hasMore: false,
  });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
    pages: [mobilePage, specPage, updatedPage, autoPage],
  });
  await fixtureJson(page, "conversation-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?conversationId=/u, {
    links: [
      {
        linkId: "l-auto",
        conversationId: E2E_CHANNEL.id,
        pageId: autoPage.pageId,
        blockId: "",
        source: "jev",
        createdAt: "2026-07-20T12:00:01.000Z",
        lastSeenAt: "2026-07-20T12:00:01.000Z",
      },
      {
        linkId: "l-read-legacy",
        conversationId: E2E_CHANNEL.id,
        pageId: mobilePage.pageId,
        blockId: "",
        source: "read",
        createdAt: "2026-07-20T12:00:02.000Z",
        lastSeenAt: "2026-07-20T12:00:02.000Z",
      },
    ],
  });
  await fixtureJson(page, "cursor-trail", "**/api/xmatrix/channels/channel-general/memory-cursor-trail**", {
    spaceId: E2E_SPACE.id,
    entries: [
      makeTrailEntry("ev-codex-read", specPage, { blockId: "stay", actorId: "channel-general:2", actorName: "codex", scope: "section", createdAt: "2026-07-20T12:00:04.000Z" }),
      makeTrailEntry("ev-claude-read", mobilePage, { actorId: "channel-general:1", actorName: "claude", scope: "full", createdAt: "2026-07-20T12:00:05.000Z" }),
      makeTrailEntry("ev-claude-edit", updatedPage, { blockId: "itinerary", verb: "editing", actorId: "channel-general:1", actorName: "claude", scope: "section", createdAt: "2026-07-20T12:00:08.000Z" }),
    ],
  });
  for (const doc of [mobilePage, specPage, updatedPage, autoPage]) {
    await fixtureJson(page, `doc-${doc.pageId}`, new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${doc.pageId}$`, "u"), {
      page: {
        ...doc,
        body: AFTER,
        revisionInfo: {
          revision: 4,
          kind: "edit",
          authors: [],
          conversationIds: doc.pageId === updatedPage.pageId ? [E2E_CHANNEL.id] : ["other"],
          createdAt: E2E_NOW,
        },
      },
    });
  }
  await fixtureJson(page, "doc-updated-prev", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${updatedPage.pageId}\\?revision=3$`, "u"), {
    page: { ...updatedPage, headRevision: 3, body: BEFORE, revisionInfo: { revision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } },
  });

  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  const timeline = page.locator(".app-message-timeline");

  // 1. Read-only pages, Jev auto-links, and unedited `#section` citations do NOT render cards/windows in Flow.
  await expect(timeline.locator(`[data-testid="flow-linked-memory-ref"][data-page-id="${mobilePage.pageId}"]`)).toHaveCount(0);
  await expect(timeline.locator(`[data-testid="memory-live-window"][data-page-id="${specPage.pageId}"]`)).toHaveCount(0);
  await expect(timeline.locator(`[data-testid="flow-linked-memory-ref"][data-page-id="${autoPage.pageId}"]`)).toHaveCount(0);
  await expect(timeline.getByTestId("flow-linked-memory-read-group")).toHaveCount(0);
  // Inline prose citations remain clickable chips.
  await expect(timeline.getByTestId("page-reference-chip")).toHaveCount(2);

  // 2. Updated Memory renders cleanly as an expanded "Memory updated" window on both desktop and mobile 390px.
  const updatedWin = timeline.locator(`[data-testid="memory-live-window"][data-page-id="${updatedPage.pageId}"]`);
  await expect(updatedWin).toHaveCount(1);
  await expect(updatedWin.getByTestId("memory-live-window-badge")).toHaveText("Memory updated");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(updatedWin).toBeVisible();
  const mobileOverflow = await updatedWin.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(mobileOverflow).toBe(false);
});

test("paginated Flow keeps older Memory trail edits off the tail window and keeps untouched section cards out of unrelated latest-page diffs", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const multiSectionBefore = [
    "# Service Health Playbook",
    "",
    "## Status",
    "Previous status summary.",
    "",
    "## Decisions",
    "Pending decisions.",
    "",
    "## Health",
    "All production health checks green.",
  ].join("\n");
  const multiSectionAfter = [
    "# Service Health Playbook",
    "",
    "## Status",
    "Shipped cost-aware route filtering for media requests.",
    "",
    "## Decisions",
    "Pending decisions.",
    "",
    "## Health",
    "All production health checks green.",
  ].join("\n");
  const productPage = {
    ...PAGE,
    pageId: "77777777-7777-4777-8777-777777777777",
    title: "Service Health Playbook",
    headRevision: 494,
  };
  const TAIL_AGENT = {
    ...AGENT,
    identityId: "agent:channel-general:12",
    agentId: "channel-general:12",
    instanceId: "channel-general:12",
    channelInstanceId: "12",
    instanceLabel: "antigravity:12",
    agentName: "antigravity",
    label: "antigravity:12",
  };

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: 25, historyHeadSequence: 25 }],
  });
  await fixtureJson(page, "paginated-tail-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [
      {
        messageId: "m-tail-1",
        channelId: E2E_CHANNEL.id,
        sequence: 24,
        body: "### Root cause and rollout\n\nVerifying price sync recovery.",
        sentAt: "2026-12-14T16:58:28.000Z",
        from: TAIL_AGENT,
      },
      {
        messageId: "m-tail-2",
        channelId: E2E_CHANNEL.id,
        sequence: 25,
        body: `### Closed loop\n\nUpdated page:${productPage.pageId}#health (r491).`,
        sentAt: "2026-12-14T17:05:06.000Z",
        editedAt: "2026-12-14T17:07:15.000Z",
        from: TAIL_AGENT,
      },
    ],
    hasMore: true,
  });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
    pages: [productPage],
  });
  await fixtureJson(page, "conversation-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?conversationId=/u, {
    links: [
      {
        linkId: "l-product-edit",
        conversationId: E2E_CHANNEL.id,
        pageId: productPage.pageId,
        blockId: "status",
        source: "edit",
        createdAt: "2026-12-14T16:07:57.000Z",
        lastSeenAt: "2026-12-14T16:08:26.000Z",
      },
    ],
  });
  await fixtureJson(page, "cursor-trail", "**/api/xmatrix/channels/channel-general/memory-cursor-trail**", {
    spaceId: E2E_SPACE.id,
    entries: [
      makeTrailEntry("ev-old-status", productPage, {
        blockId: "status",
        verb: "editing",
        actorId: "channel-general:8",
        actorName: "antigravity:8",
        scope: "section",
        createdAt: "2026-12-14T16:07:57.000Z",
      }),
      makeTrailEntry("ev-old-decision", productPage, {
        blockId: "decisions",
        verb: "editing",
        actorId: "channel-general:8",
        actorName: "antigravity:8",
        scope: "section",
        createdAt: "2026-12-14T16:08:26.000Z",
      }),
      makeTrailEntry("ev-tail-health", productPage, {
        blockId: "health",
        verb: "editing",
        actorId: "channel-general:12",
        actorName: "antigravity:12",
        scope: "section",
        createdAt: "2026-12-14T17:06:57.000Z",
      }),
    ],
  });
  await fixtureJson(page, "product-page-head", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${productPage.pageId}$`, "u"), {
    page: {
      ...productPage,
      body: multiSectionAfter,
      revisionInfo: {
        revision: 494,
        kind: "edit",
        authors: [],
        conversationIds: ["other-channel"],
        createdAt: "2026-12-14T17:16:02.000Z",
        result: { kind: "shipped", text: "Shipped cost-aware route filtering for media requests." },
      },
    },
  });
  await fixtureJson(page, "product-page-prev", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${productPage.pageId}\\?revision=493$`, "u"), {
    page: {
      ...productPage,
      headRevision: 493,
      body: multiSectionBefore,
      revisionInfo: { revision: 493, kind: "edit", authors: [], conversationIds: ["other-channel"], createdAt: "2026-12-14T17:13:57.000Z" },
    },
  });

  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  const timeline = page.locator(".app-message-timeline");
  await expect(timeline).toContainText("Closed loop");

  // 1. Historical edits from unloaded older turns (Status, Decisions) MUST NOT dump onto m-tail-1 or m-tail-2.
  const allMemoryWindows = timeline.locator(`[data-testid="memory-live-window"][data-page-id="${productPage.pageId}"]`);
  await expect(allMemoryWindows).toHaveCount(1);
  await expect(allMemoryWindows.first()).toContainText("Health");
  await expect(timeline.getByTestId("flow-linked-memory")).toHaveCount(0);

  // 2. Because r493 -> r494 only modified Status (not Health), the Health card stays on live section prose
  //    instead of auto-opening an unrelated "latest page changes" diff or unrelated revision banner.
  await expect(allMemoryWindows.first().getByTestId("memory-live-window-diff")).toHaveCount(0);
  await expect(allMemoryWindows.first().getByTestId("memory-live-window-body")).toContainText("All production health checks green.");
  await expect(allMemoryWindows.first()).not.toContainText("Shipped cost-aware route filtering for media requests.");

  // 3. Manual Diff click still lets the reader inspect r493 -> r494 on demand.
  await allMemoryWindows.first().getByTestId("memory-live-window-diff-toggle").click();
  await expect(allMemoryWindows.first().getByTestId("memory-live-window-diff")).toContainText("r493 → r494 · latest page changes");
});

test("Flow Memory Diff renders rich text (bold, inline code, angle brackets, bullets, folded rich rewrite, and tables)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const contractPage = { ...PAGE, pageId: "p-contract", title: "渠道契约", headRevision: 26 };
  const context = "改动出现在相应的段落旁，读者可以就地展开全文。".repeat(3);
  const contractBefore = [
    "# 渠道契约",
    "",
    "**频道是面向读者的实时求值文档，不是聊天日志**（#2464、#3089、#3199）：" + context,
    "",
    "- **必须显式指定目标**：`⟦doc <target> …⟧` 保持不变。",
    "- **Agent 划词评论与防膨胀折叠 UI（#3199）**：旧版说明文字仅涵盖人工点击结晶，未包含 Agent 主动发起结晶协议、状态回滚约束、Z3 守恒证明以及双侧命令入口细节说明。".repeat(3),
    "",
    "| Surface | Status |",
    "| --- | --- |",
    "| Flow | Ready |",
    "| Memory | Pending |",
    "",
  ].join("\n");
  const contractAfter = [
    "# 渠道契约",
    "",
    "**频道是面向读者的实时求值文档，不是聊天日志**（#2464、#3089、#3199、#3211）：" + context,
    "",
    "- **必须显式指定目标**：`⟦doc <target> …⟧` 保持不变。",
    "- **Agent 划词评论、主动发起结晶与防膨胀折叠 UI（#3199、#3211）**：讨论收敛后置 `status: resolving` 并派发结晶指令唤醒 `@auto` 或 `to:self`（由 Z3 证明 `comment_crystallize_transition` 守住）。Flow 侧支持 `⟦doc comment:<#seq|id|self> quote:\"…\" [launch] [final]⟧`、`comment crystallize:<#seq|id> [to:@who|self]`；线程默认仅显示**最后 2 条**，单条长评论默认按 **~4 行视觉高度**折叠。",
    "",
    "| Surface | Status |",
    "| --- | --- |",
    "| Flow | Ready |",
    "| Memory | **Shipped** |",
    "",
  ].join("\n");

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, messageCount: 1, historyHeadSequence: 1 }] });
  await fixtureJson(page, "rich-diff-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{ messageId: "m-rich", channelId: E2E_CHANNEL.id, sequence: 1, body: "已更新渠道契约。", sentAt: E2E_NOW, from: AGENT }],
    hasMore: false,
  });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [contractPage] });
  await fixtureJson(page, "conversation-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?conversationId=/u, {
    links: [{ linkId: "l-contract", conversationId: E2E_CHANNEL.id, pageId: contractPage.pageId, blockId: "渠道契约", source: "edit", createdAt: E2E_NOW, lastSeenAt: E2E_NOW }],
  });
  await fixtureJson(page, "contract-r26", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-contract$/u, {
    page: {
      ...contractPage,
      body: contractAfter,
      revisionInfo: {
        revision: 26,
        basedOnRevision: 25,
        kind: "edit",
        authors: [],
        conversationIds: [E2E_CHANNEL.id],
        createdAt: E2E_NOW,
        result: { kind: "shipped", text: "Flow 和 Memory 已支持 Agent 主动发起结晶。" },
      },
    },
  });
  await fixtureJson(page, "contract-r25", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-contract\?revision=25$/u, {
    page: { ...contractPage, headRevision: 25, body: contractBefore, revisionInfo: { revision: 25, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } },
  });

  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  const win = page.locator('[data-testid="memory-live-window"][data-page-id="p-contract"]');
  const diff = win.getByTestId("memory-live-window-diff");
  await expect(diff).toBeVisible();
  await expect(win).toContainText("r25 → r26");
  // Multi-entry diffs default to compact preview in Flow and expand on demand.
  const expandBtn = win.getByTestId("memory-live-window-expand");
  await expect(expandBtn).toHaveText("Show all 3 changes");
  await expect(diff.locator("table")).toHaveCount(0);
  // Both the inline change and the rewritten bullet must end on a whole line.
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const lines = await diff.locator(".app-memory-rich-diff").evaluateAll((blocks) =>
      blocks.map((block) => block.getBoundingClientRect().height / parseFloat(getComputedStyle(block).lineHeight)),
    );
    expect(lines).toHaveLength(2);
    for (const count of lines) expect(count).toBeCloseTo(2, 1);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await expandBtn.click();
  await expect(expandBtn).toHaveCount(0);

  // 1. In-place edited paragraph preserves <strong> and renders <ins> inline.
  await expect(diff.locator("strong").first()).toHaveText("频道是面向读者的实时求值文档，不是聊天日志");
  await expect(diff.locator("ins").first()).toHaveText("、#3211");

  // 2. Heavy rewrite renders as a real bullet list (<ul><li>) with bold, inline <code>, and intact angle-bracket placeholders.
  const rewrite = diff.getByTestId("memory-diff-rewrite");
  await expect(rewrite.locator("ul > li")).toHaveCount(1);
  await expect(rewrite.locator("strong", { hasText: "Agent 划词评论、主动发起结晶与防膨胀折叠 UI（#3199、#3211）" })).toBeVisible();
  await expect(rewrite.locator("strong", { hasText: "最后 2 条" })).toBeVisible();
  await expect(rewrite.locator("code", { hasText: "status: resolving" })).toBeVisible();
  await expect(rewrite.locator("code", { hasText: "⟦doc comment:<#seq|id|self>" })).toBeVisible();

  // 3. Expanding 替换原段 renders the previous version as rich text too (<ul><li> + <strong> + <del>).
  await rewrite.getByTestId("memory-diff-replaced-toggle").click();
  const replacedBody = rewrite.getByTestId("memory-diff-replaced-body");
  await expect(replacedBody).toBeVisible();
  await expect(replacedBody.locator("ul > li")).toHaveCount(1);
  await expect(replacedBody.locator("strong").first()).toContainText("Agent 划词评论与防膨胀折叠 UI");
  await expect(replacedBody.locator("del").first()).toBeVisible();

  // 4. Table diff keeps header + changed row only, preserving bold inside the updated cell.
  await expect(diff.locator("table tbody tr")).toHaveCount(2);
  await expect(diff.locator("table strong", { hasText: "Shipped" })).toBeVisible();
  await expect(diff.locator("table")).not.toContainText("Ready");

  await rewrite.getByTestId("memory-diff-replaced-toggle").click();
  await expect(replacedBody).not.toBeVisible();
  await win.screenshot({ path: test.info().outputPath("rich-memory-diff-desktop-1280.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await win.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(overflow).toBe(false);
  await win.screenshot({ path: test.info().outputPath("rich-memory-diff-mobile-390.png") });
});

test("clicking live prose in Flow Memory Diff opens focused WYSIWYG editing directly while keeping replaced-old preview and read-only cards safe", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const onboardingPage = { ...PAGE, pageId: "p-onboarding", title: "Onboarding", headRevision: 197 };
  const readonlyPage = { ...PAGE, pageId: "p-readonly-diff", title: "Frozen Spec", headRevision: 12, canEdit: false };
  const earlyBullets = Array.from({ length: 7 }, (_, i) => `- **早期流失点 ${i + 1}**：第 ${i + 1} 条背景观察保持不变。`);
  const lateBullets = Array.from({ length: 3 }, (_, i) => `- **后续观察 ${i + 1}**：第 ${i + 1} 条后续跟踪保持不变。`);
  const oldTarget = "- **CLI 授权后仍未连机**。旧版说明文字只记录了历史会话数，尚未补充 12 月 Windows 与 10 月 macOS 两组排查细节以及 CLI 5.1.14-beta.53 修复与排查命令。".repeat(2);
  const newTarget = "- **CLI 授权后仍未连机**。CLI 5.1.14-beta.53 已修复取消首次登记后旧任务又连机的问题，排查请运行 `xmatrix daemon profile-status`。";
  const onboardingBefore = ["# Onboarding", "", "## 已知流失点", "", ...earlyBullets, oldTarget, ...lateBullets, ""].join("\n");
  const onboardingAfter = ["# Onboarding", "", "## 已知流失点", "", ...earlyBullets, newTarget, ...lateBullets, ""].join("\n");

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, messageCount: 1, historyHeadSequence: 1 }] });
  await fixtureJson(page, "direct-diff-edit-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{ messageId: "m-onboard", channelId: E2E_CHANNEL.id, sequence: 1, body: "已更新 Onboarding 与 Frozen Spec。", sentAt: E2E_NOW, from: AGENT }],
    hasMore: false,
  });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [onboardingPage, readonlyPage] });
  await fixtureJson(page, "conversation-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?conversationId=/u, {
    links: [
      { linkId: "l-onboard", conversationId: E2E_CHANNEL.id, pageId: onboardingPage.pageId, blockId: "已知流失点", source: "edit", createdAt: E2E_NOW, lastSeenAt: E2E_NOW },
      { linkId: "l-readonly", conversationId: E2E_CHANNEL.id, pageId: readonlyPage.pageId, blockId: "itinerary", source: "edit", createdAt: E2E_NOW, lastSeenAt: E2E_NOW },
    ],
  });
  await fixtureJson(page, "onboarding-r197", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-onboarding$/u, {
    page: {
      ...onboardingPage,
      body: onboardingAfter,
      revisionInfo: { revision: 197, basedOnRevision: 196, kind: "edit", authors: [], conversationIds: [E2E_CHANNEL.id], createdAt: E2E_NOW },
    },
  }, { method: "GET" });
  await fixtureJson(page, "onboarding-r196", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-onboarding\?revision=196$/u, {
    page: {
      ...onboardingPage,
      headRevision: 196,
      body: onboardingBefore,
      revisionInfo: { revision: 196, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW },
    },
  }, { method: "GET" });
  await fixtureJson(page, "onboarding-save", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-onboarding$/u, {
    revision: 198,
    headRevision: 198,
  }, { method: "PUT" });
  await fixtureJson(page, "readonly-r12", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-readonly-diff$/u, {
    page: {
      ...readonlyPage,
      body: AFTER,
      revisionInfo: { revision: 12, basedOnRevision: 11, kind: "edit", authors: [], conversationIds: [E2E_CHANNEL.id], createdAt: E2E_NOW },
    },
  }, { method: "GET" });
  await fixtureJson(page, "readonly-r11", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-readonly-diff\?revision=11$/u, {
    page: {
      ...readonlyPage,
      headRevision: 11,
      body: BEFORE,
      revisionInfo: { revision: 11, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW },
    },
  }, { method: "GET" });

  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  // 1. Read-only Memory diff card stays read-only when clicked.
  const readonlyWin = page.locator('[data-testid="memory-live-window"][data-page-id="p-readonly-diff"]');
  await expect(readonlyWin.getByTestId("memory-live-window-readonly")).toBeVisible();
  await expect(readonlyWin.getByTestId("memory-live-window-diff")).toBeVisible();
  await readonlyWin.getByTestId("memory-live-window-diff").locator("ins").first().click();
  await expect(readonlyWin.getByTestId("memory-live-window-editor")).toHaveCount(0);
  await expect(readonlyWin.getByTestId("memory-live-window-diff")).toBeVisible();

  // 2. Editable Memory diff card (default Diff ON, heavy rewrite inside a long section):
  const win = page.locator('[data-testid="memory-live-window"][data-page-id="p-onboarding"]');
  const diff = win.getByTestId("memory-live-window-diff");
  await expect(diff).toBeVisible();
  await expect(win).toContainText("r196 → r197");

  // This single short change wraps past two lines on phones despite being under 140 characters.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(win.getByTestId("memory-live-window-expand")).toHaveText("Show more");
  await page.setViewportSize({ width: 1280, height: 900 });

  // Expanding and clicking the folded old text (替换原段) must NOT hijack into edit mode.
  const rewrite = diff.getByTestId("memory-diff-rewrite");
  await rewrite.getByTestId("memory-diff-replaced-toggle").click();
  const replacedBody = rewrite.getByTestId("memory-diff-replaced-body");
  await expect(replacedBody).toBeVisible();
  await replacedBody.click();
  await expect(win.getByTestId("memory-live-window-editor")).toHaveCount(0);

  // Clicking directly on the live updated bullet in Diff immediately enters focused WYSIWYG edit centered on that bullet.
  const liveDiffBlock = rewrite.locator('[data-memory-diff-editable="true"]');
  await expect(liveDiffBlock).toHaveCSS("cursor", "text");
  await liveDiffBlock.locator("strong").click();

  const wysiwyg = win.getByTestId("memory-live-window-editor").locator('[data-live-block-editor="edit"]');
  await expect(wysiwyg).toBeVisible();
  await expect(wysiwyg).toBeFocused();
  await expect(win.getByTestId("memory-live-window-diff")).toHaveCount(0);
  // Focused slice centers around bullet #8 rather than dumping bullet #1.
  await expect(win.getByTestId("memory-live-window-omitted-before")).toBeVisible();
  await expect(wysiwyg).toContainText("CLI 授权后仍未连机");
  await expect(wysiwyg).not.toContainText("早期流失点 1");

  // User can type immediately without a second click and save losslessly back to Memory.
  await page.keyboard.type("（人工补充）");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(win.getByTestId("memory-live-window-saved")).toBeVisible();

  await expect.poll(async () => fixtureRequestBodies(page, "onboarding-save")).toEqual([
    expect.objectContaining({
      baseRevision: 197,
      sectionId: "已知流失点",
      conversationIds: [E2E_CHANNEL.id],
      body: expect.stringMatching(/^## 已知流失点[\s\S]*早期流失点 1[\s\S]*（人工补充）[\s\S]*后续观察 3/u),
    }),
  ]);

  // After saving, stays in live editable mode instead of snapping back into read-only Diff.
  await expect(win.getByTestId("memory-live-window-body")).toBeVisible();
  await expect(win.getByTestId("memory-live-window-diff")).toHaveCount(0);
  await expect(win.getByTestId("memory-live-window-diff-toggle")).toHaveAttribute("aria-pressed", "false");
});

test("live Flow updates keep folded PageEditCard mounted without flashing FlowLinkedMemoryStrip", async ({ page }) => {
  const socket = await routeHumanSocket(page, () => {});
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{
      ...E2E_CHANNEL,
      messageCount: 2,
      lastMessageSequence: 2,
      historyHeadSequence: 2,
      contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    }],
  });
  const asked = {
    messageId: "asked",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    body: "Draft the plan from my mail",
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
  };
  const reply = {
    messageId: "reply",
    channelId: E2E_CHANNEL.id,
    sequence: 2,
    body: "Wrote the outline into the page.",
    sentAt: E2E_NOW,
    from: AGENT,
  };
  const pageEdit = {
    messageId: "reply",
    pageId: PAGE.pageId,
    title: PAGE.title,
    revisions: [{ revision: 2, basedOnRevision: 1 }, { revision: 3, basedOnRevision: 2 }],
  };
  await fixtureJson(page, "live-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [asked, reply],
    hasMore: false,
    historyHeadSequence: 2,
    contentAuthority: { protocolVersion: 1, contentRevision: 1 },
  });
  await fixtureJson(page, "live-page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [PAGE] });
  await fixtureJson(page, "live-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?conversationId=/u, {
    links: [{
      linkId: "l-plan",
      conversationId: E2E_CHANNEL.id,
      pageId: PAGE.pageId,
      blockId: "itinerary",
      source: "edit",
      createdAt: E2E_NOW,
      lastSeenAt: E2E_NOW,
    }],
  });
  await fixtureJson(page, "live-cursor-trail", /\/api\/xmatrix\/channels\/channel-general\/memory-cursor-trail(?:\?.*)?$/u, {
    spaceId: E2E_SPACE.id,
    entries: [
      makeTrailEntry("ev-itinerary", PAGE, { blockId: "itinerary", verb: "editing", createdAt: E2E_NOW }),
      makeTrailEntry("ev-stay", PAGE, { blockId: "stay", verb: "editing", createdAt: E2E_NOW }),
    ],
  });
  await fixtureJson(page, "live-current-page", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-plan$/u, {
    page: {
      ...PAGE,
      body: `${AFTER}\n## Notes\n\nReady.\n`,
      revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: [E2E_CHANNEL.id], createdAt: E2E_NOW },
    },
  }, { method: "GET" });
  await fixtureRule(page, {
    id: "live-page-edits-r1",
    pattern: "**/api/xmatrix/channels/channel-general/page-edits/query",
    method: "POST",
    responder: { kind: "static", json: { edits: [pageEdit], contentAuthority: { protocolVersion: 1, contentRevision: 1 } } },
  });
  for (const [revision, body] of [[1, BEFORE], [2, BEFORE], [3, AFTER]] as const) {
    await fixtureJson(page, `live-rev-${revision}`, new RegExp(`/api/xmatrix/spaces/[^/]+/pages/p-plan\\?revision=${revision}$`, "u"), {
      page: { ...PAGE, body, revisionInfo: { revision, basedOnRevision: revision - 1, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW } },
    });
  }

  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  const card = page.getByTestId("page-edit-card");
  await expect(card).toBeVisible();
  await expect(card.locator(".app-page-edit-line")).toHaveCount(2);
  await expect(card.locator(".app-page-edit-more")).toHaveText("1 more");
  await expect(page.getByTestId("flow-linked-memory")).toHaveCount(0);
  await expect(page.getByTestId("memory-live-window")).toHaveCount(0);

  // Hold the next page-edits reads while live channel updates advance contentRevision 1 -> 2 -> 3.
  await fixtureRule(page, {
    id: "live-page-edits-deferred",
    pattern: "**/api/xmatrix/channels/channel-general/page-edits/query",
    method: "POST",
    responder: { kind: "deferred", json: { edits: [pageEdit], contentAuthority: { protocolVersion: 1, contentRevision: 4 } } },
  });

  // Watch the DOM for any transient disappearance of page-edit-card or appearance of flow-linked-memory.
  await page.evaluate(() => {
    const state = { cardMissingCount: 0, linkedMemoryAppearedCount: 0 };
    (window as unknown as { __pageEditFlicker?: typeof state }).__pageEditFlicker = state;
    const observer = new MutationObserver(() => {
      if (!document.querySelector('[data-testid="page-edit-card"]')) state.cardMissingCount += 1;
      if (document.querySelector('[data-testid="flow-linked-memory"]')) state.linkedMemoryAppearedCount += 1;
    });
    observer.observe(document.body, { childList: true, subtree: true });
    (window as unknown as { __pageEditFlickerObserver?: MutationObserver }).__pageEditFlickerObserver = observer;
  });

  socket.send({
    type: "channel_message_updated",
    channelId: E2E_CHANNEL.id,
    contentAuthority: { protocolVersion: 1, contentRevision: 2 },
    message: { ...asked, body: "Draft the plan from my mail (v2)", editedAt: E2E_NOW },
  });
  await expect(page.locator('[id="message:asked"]')).toContainText("(v2)");
  await expect.poll(async () => (await fixtureRequests(page, "live-page-edits-deferred")).length).toBeGreaterThan(0);

  // Overlap a second rapid revision bump (2 -> 3) before the rev:2 read resolves.
  socket.send({
    type: "channel_message_updated",
    channelId: E2E_CHANNEL.id,
    contentAuthority: { protocolVersion: 1, contentRevision: 3 },
    message: { ...asked, body: "Draft the plan from my mail (v3)", editedAt: E2E_NOW },
  });
  await expect(page.locator('[id="message:asked"]')).toContainText("(v3)");

  // Even while page-edits/query is still pending across overlapping revisions, the compact card stays
  // continuously mounted and FlowLinkedMemoryStrip never flashes in below it.
  await expect(card).toBeVisible();
  await expect(page.getByTestId("flow-linked-memory")).toHaveCount(0);
  await expect(page.getByTestId("memory-live-window")).toHaveCount(0);

  // Release with a newer server revision (4 > 3): must remain continuously mounted with zero flicker.
  await releaseFixture(page, "live-page-edits-deferred");
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(card).toBeVisible();
  await expect(page.getByTestId("flow-linked-memory")).toHaveCount(0);
  await expect(page.getByTestId("memory-live-window")).toHaveCount(0);

  const flicker = await page.evaluate(() => {
    const win = window as unknown as {
      __pageEditFlicker?: { cardMissingCount: number; linkedMemoryAppearedCount: number };
      __pageEditFlickerObserver?: MutationObserver;
    };
    win.__pageEditFlickerObserver?.disconnect();
    return win.__pageEditFlicker;
  });
  expect(flicker).toEqual({ cardMissingCount: 0, linkedMemoryAppearedCount: 0 });
});
