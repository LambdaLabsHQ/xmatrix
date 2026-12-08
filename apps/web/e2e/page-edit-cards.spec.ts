import { test, expect } from "./fixtures";
import { E2E_CHANNEL, E2E_NOW, E2E_SPACE, E2E_USER_SENDER, fixtureJson, fixtureRequestBodies, fixtureRequests, fixtureRule, releaseFixture, installWorkspaceStubs } from "./workspace-fixtures";

const PAGE = { pageId: "p-plan", parentPageId: null, title: "Bali plan", position: "V", accessMode: "open",
  headRevision: 4, agentSuggestOnly: false, canEdit: true, updatedAt: E2E_NOW };
const BEFORE = "# Bali plan\n\n## Itinerary\n\nLeave on 3 November.\n\n## Budget\n\nTo be decided.\n";
const AFTER = "# Bali plan\n\n## Itinerary\n\nLeave on 3 November from Shanghai on GA 859.\n\n## Budget\n\n" +
  "## Stay\n\nTwo weeks in Ubud, then Canggu.\n";
const AGENT = { kind: "agent", identityId: "agent:channel-general:1", agentId: "channel-general:1", userId: "e2e-user",
  email: "", label: "claude", agentName: "claude", instanceId: "channel-general:1", channelInstanceId: "1",
  instanceLabel: "claude" };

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

for (const first of ["bookmark", "edit card"] as const) test(`page edits and bookmarks share revisions (${first} loads first), with a way back`, async ({ page }) => {
  await setupPageEditCardFixtures(page, {
    deferAwareness: first === "edit card",
    deferEdits: first === "bookmark",
    includeUserAsk: true,
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  const card = page.getByTestId("page-edit-card");
  const bookmark = page.getByTestId("conversation-page-cards");
  if (first === "bookmark") {
    await expect(bookmark).toContainText("claude");
    await expect(bookmark).toContainText("Leave on 3 November from Shanghai on GA 859.");
    await releaseFixture(page, "page-edits");
  } else {
    await expect(card).toContainText("+2");
    await releaseFixture(page, "awareness");
  }
  await expect(bookmark).toContainText("claude");
  await expect(bookmark).toContainText("Leave on 3 November from Shanghai on GA 859.");
  await expect(card).toContainText("Bali plan");
  // Folded: the sections changed, lines added and taken out, and two changes on a line each, what the page says
  // now before what was only taken out.
  const head = card.locator(".app-page-edit-head");
  await expect(head).toHaveAttribute("aria-expanded", "false");
  await expect(head).toContainText("Itinerary · Budget · Stay");
  await expect(head).toContainText("+2");
  await expect(head).toContainText("−2");
  await expect(card.locator(".app-page-edit-line")).toHaveCount(2);
  await expect(card.locator("ins").first()).toHaveText(" from Shanghai on GA 859");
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

test("PageEditCard opens a live read/write Memory window inside Flow and Channel details lists linked Memory", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setupPageEditCardFixtures(page);
  await fixtureJson(page, "edit-page", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-plan$/u,
    { page: { ...PAGE, headRevision: 5, body: "# Bali plan\n\n## Itinerary\n\nLeave on 4 November on GA 859.\n" } },
    { method: "PUT" });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  // Linked Memory appears cleanly in Channel details drawer.
  const detailsMemory = page.getByTestId("channel-details-memory");
  await expect(detailsMemory).toBeVisible();
  await expect(detailsMemory).toContainText("Bali plan");
  await expect(detailsMemory).toContainText("Itinerary");

  // Live Transclusion Memory window is embedded directly inside the Flow message by default
  // with an unmistakable Memory badge and breadcrumb (no extra click required).
  const card = page.getByTestId("page-edit-card");
  const liveWindow = card.getByTestId("memory-live-window");
  await expect(liveWindow).toBeVisible();
  await expect(liveWindow.getByTestId("memory-live-window-badge")).toHaveText("Memory");
  await expect(liveWindow.getByTestId("memory-live-window-breadcrumb")).toContainText("MemoryBali plan› Itinerary");
  await expect(liveWindow.getByTestId("memory-live-window-body")).toContainText("Leave on 3 November from Shanghai on GA 859.");

  // Live edit writes straight back to Memory truth with baseRevision + sectionId.
  await liveWindow.getByTestId("memory-live-window-edit").click();
  const textarea = liveWindow.getByTestId("memory-live-window-editor").locator("textarea");
  await textarea.fill("Leave on 4 November on GA 859.");
  await liveWindow.getByTestId("memory-live-window-save").click();
  await expect(liveWindow.getByTestId("memory-live-window-saved")).toBeVisible();
  await expect.poll(async () => fixtureRequestBodies(page, "edit-page")).toEqual([
    expect.objectContaining({
      baseRevision: 4,
      sectionId: "itinerary",
      body: "## Itinerary\n\nLeave on 4 November on GA 859.\n",
      conversationIds: [E2E_CHANNEL.id],
    }),
  ]);

  // Toggle collapses and restores the embedded live Memory window cleanly.
  await card.getByTestId("page-edit-live-window-toggle").click();
  await expect(liveWindow).toHaveCount(0);
  await card.getByTestId("page-edit-live-window-toggle").click();
  await expect(liveWindow).toBeVisible();
});

test("Flow messages referencing page:<id>#<section> embed live Memory blocks inline with double-click editing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const refPageId = "22222222-2222-4222-8222-222222222222";
  const refPage = { ...PAGE, pageId: refPageId };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, messageCount: 2, historyHeadSequence: 2 }] });
  await fixtureJson(page, "ref-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [
      {
        messageId: "m-early",
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: `Earlier note referencing page:${refPageId}#itinerary before update.`,
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "m-latest",
        channelId: E2E_CHANNEL.id,
        sequence: 2,
        body: `Decision aligned with page:${refPageId}#itinerary for next week.`,
        sentAt: E2E_NOW,
        from: AGENT,
      },
    ],
    hasMore: false,
  });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [refPage] });
  await fixtureJson(page, "current-page", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${refPageId}$`, "u"), {
    page: {
      ...refPage,
      body: AFTER,
      revisionInfo: { revision: 4, kind: "edit", authors: [], conversationIds: [], createdAt: E2E_NOW },
    },
  }, { method: "GET" });
  await fixtureJson(page, "edit-page-inline", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${refPageId}$`, "u"), {
    page: { ...refPage, headRevision: 5, body: "# Bali plan\n\n## Itinerary\n\nUpdated via double-click in Flow.\n" },
  }, { method: "PUT" });

  await page.goto("/app/personal-sspaceperso/channels/channel-general");

  // Deduplicates repeated references so only the latest message embeds the live Memory block inline.
  const embeds = page.getByTestId("message-memory-embeds");
  await expect(embeds).toHaveCount(1);
  const latestRow = page.locator(".app-message-row", { hasText: "Decision aligned with" });
  const liveWindow = latestRow.getByTestId("memory-live-window");
  await expect(liveWindow).toBeVisible();
  await expect(liveWindow).toHaveAttribute("data-memory-embed", "true");
  await expect(liveWindow.getByTestId("memory-live-window-badge")).toHaveText("Memory");
  await expect(liveWindow.getByTestId("memory-live-window-body")).toContainText("Leave on 3 November from Shanghai on GA 859.");

  // Double-clicking the embedded Memory passage enters inline edit mode directly.
  await liveWindow.getByTestId("memory-live-window-body").dblclick();
  const textarea = liveWindow.getByTestId("memory-live-window-editor").locator("textarea");
  await textarea.fill("Updated via double-click in Flow.");
  await liveWindow.getByTestId("memory-live-window-save").click();
  await expect(liveWindow.getByTestId("memory-live-window-saved")).toBeVisible();
  await expect.poll(async () => fixtureRequestBodies(page, "edit-page-inline")).toEqual([
    expect.objectContaining({
      baseRevision: 4,
      sectionId: "itinerary",
      body: "## Itinerary\n\nUpdated via double-click in Flow.\n",
      conversationIds: [E2E_CHANNEL.id],
    }),
  ]);

  // Collapse button folds the Memory body without removing its header bar.
  await liveWindow.getByTestId("memory-live-window-collapse").click();
  await expect(liveWindow.getByTestId("memory-live-window-body")).toHaveCount(0);
  await expect(liveWindow.getByTestId("memory-live-window-badge")).toBeVisible();
});

test("Placed external Memory blocks render live in Flow, honor read-only permissions, and unplace safely", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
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

  // Read-only Memory window enforces home page permission.
  const readonlyWindow = windows.nth(1);
  await expect(readonlyWindow.getByTestId("memory-live-window-readonly")).toBeVisible();
  await expect(readonlyWindow.getByTestId("memory-live-window-edit")).toHaveCount(0);

  // Editable placed block writes through via PATCH and unplaces via DELETE without deleting Memory truth.
  const editableWindow = windows.nth(0);
  await editableWindow.getByTestId("memory-live-window-edit").click();
  await editableWindow.getByTestId("memory-live-window-editor").locator("textarea").fill("## Rollout Plan\n\nCanary 50% traffic.");
  await editableWindow.getByTestId("memory-live-window-save").click();
  await expect.poll(async () => fixtureRequestBodies(page, "patch-placed")).toEqual([
    expect.objectContaining({ body: "## Rollout Plan\n\nCanary 50% traffic.", expectedVersion: 2 }),
  ]);

  await editableWindow.getByTestId("memory-live-window-unplace").click();
  await expect.poll(async () => fixtureRequests(page, "unplace-placed")).toHaveLength(1);
});
