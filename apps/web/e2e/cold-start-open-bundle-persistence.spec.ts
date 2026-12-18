import { test, expect, type Page } from "./fixtures";
import { fixtureRequests, fixtureRule, releaseFixture } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  conversationOpened,
  installWorkspaceStubs,
  routeHumanSocket,
} from "./workspace-fixtures";

const PAGE_ID = "44444444-4444-4444-4444-444444444444";
const SECTION_ID = "status";
const AGENT_SENDER = {
  kind: "agent" as const,
  identityId: "agent:codex",
  label: "codex",
  instanceId: "ins-codex",
  channelInstanceId: "1",
  instanceLabel: "codex:1",
  userId: "e2e-user",
  email: "",
};

const PAGE_DOC_V2 = {
  pageId: PAGE_ID,
  spaceId: E2E_SPACE.id,
  parentPageId: null,
  title: "Release Handbook",
  position: "V",
  accessMode: "open" as const,
  revision: 2,
  headRevision: 2,
  agentSuggestOnly: false,
  governance: false,
  publishedAt: null,
  body: "# Release Handbook\n\n## Status\n\nBeta 73 verified green.\n",
  canEdit: true,
  updatedAt: E2E_NOW,
  createdAt: E2E_NOW,
  revisionInfo: {
    revision: 2,
    kind: "edit" as const,
    basedOnRevision: 1,
    createdAt: E2E_NOW,
    authors: [{ kind: "agent" as const, id: "agent:codex", label: "codex" }],
    conversationId: E2E_CHANNEL.id,
  },
};

const PAGE_DOC_V1 = {
  ...PAGE_DOC_V2,
  revision: 1,
  body: "# Release Handbook\n\n## Status\n\nBeta 72 pending check.\n",
  revisionInfo: {
    ...PAGE_DOC_V2.revisionInfo,
    revision: 1,
    basedOnRevision: null,
  },
};

const REV5_MESSAGES = [
  {
    channelId: E2E_CHANNEL.id,
    messageId: "cold-m1",
    sequence: 1,
    entityVersion: 1,
    from: E2E_USER_SENDER,
    sentAt: E2E_NOW,
    body: `Check status in \`page:${PAGE_ID}#${SECTION_ID}\`.`,
  },
  {
    channelId: E2E_CHANNEL.id,
    messageId: "cold-m2",
    sequence: 2,
    entityVersion: 1,
    from: AGENT_SENDER,
    sentAt: new Date(Date.parse(E2E_NOW) + 1_000).toISOString(),
    body: "Updated the Release Handbook after patrol.",
  },
];

const REV5_BUNDLE = {
  channelId: E2E_CHANNEL.id,
  spaceId: E2E_SPACE.id,
  evaluationTraces: [],
  linkedPages: [
    {
      linkId: "link-1",
      conversationId: E2E_CHANNEL.id,
      pageId: PAGE_ID,
      blockId: SECTION_ID,
      source: "edit",
      createdAt: E2E_NOW,
      lastSeenAt: E2E_NOW,
    },
  ],
  memoryCursorTrail: [],
  pageSummaries: {
    [PAGE_ID]: {
      pageId: PAGE_ID,
      title: PAGE_DOC_V2.title,
      headRevision: 2,
      sections: { [SECTION_ID]: "Status" },
    },
  },
  pageDocuments: { [PAGE_ID]: PAGE_DOC_V2 },
  pageRevisions: { [`${PAGE_ID}:1`]: PAGE_DOC_V1, [`${PAGE_ID}:2`]: PAGE_DOC_V2 },
  pageEdits: {
    spaceId: E2E_SPACE.id,
    messageIds: ["cold-m2"],
    edits: [
      {
        messageId: "cold-m2",
        pageId: PAGE_ID,
        title: PAGE_DOC_V2.title,
        revisions: [{ revision: 2, basedOnRevision: 1 }],
      },
    ],
  },
  agentLaunches: { sourceMessageIds: ["cold-m1", "cold-m2"], page: { launches: [], nextCursor: null } },
};

async function expectFlowContentVisible(page: Page) {
  await expect(page.locator('[id="message:cold-m2"]')).toBeVisible();
  await expect(page.getByText("Beta 73 verified green.").first()).toBeVisible();
  await expect(page.getByText("Release Handbook").first()).toBeVisible();
  await conversationOpened(page);
}

async function seedPersistedFlowInIdb(page: Page, withNeighbor = false) {
  const socket = await routeHumanSocket(page);
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [
      {
        ...E2E_CHANNEL,
        messageCount: 2,
        historyHeadSequence: 2,
        updatedAt: E2E_NOW,
        contentAuthority: { protocolVersion: 1, contentRevision: 5 },
      },
      ...(withNeighbor ? [{ ...E2E_CHANNEL, id: "channel-quiet", name: "quiet" }] : []),
    ],
  });
  await fixtureRule(page, {
    id: "seed-rev5-open",
    pattern: "**/api/xmatrix/channels/open",
    method: "POST",
    responder: {
      kind: "static",
      json: {
        history: {
          messages: REV5_MESSAGES,
          hasMore: false,
          historyHeadSequence: 2,
          contentAuthority: { protocolVersion: 1, contentRevision: 5 },
        },
        openBundle: REV5_BUNDLE,
      },
    },
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expectFlowContentVisible(page);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await page.waitForTimeout(250);
  return socket;
}

test.use(E2E_DESKTOP_CONTEXT);

async function leaveVerifiedFlow(page: Page) {
  await page.clock.install();
  const socket = await seedPersistedFlowInIdb(page, true);
  await fixtureRule(page, {
    id: "quiet-open", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", json: { history: { messages: [], hasMore: false, historyHeadSequence: 0 } } },
  });
  await page.locator('[data-channel-row-id="channel-quiet"]').click();
  await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();
  await expect.poll(() => socket.connections()).toBeGreaterThan(0);
  return socket;
}

async function reopenWhileReadsPending(page: Page) {
  // Hold every route that could otherwise hide an eviction. Reads must
  // still revalidate in the background at their original stale times.
  const requests = [
    ["reopen", "**/api/xmatrix/channels/open"],
    ["edits", "**/api/xmatrix/channels/channel-general/page-edits/query"],
    ["links", "**/api/xmatrix/spaces/*/page-links**"],
    ["trail", "**/api/xmatrix/channels/channel-general/memory-cursor-trail**"],
    ["pages", `**/api/xmatrix/spaces/*/pages/${PAGE_ID}**`],
  ] as const;
  for (const [id, pattern] of requests) {
    await fixtureRule(page, { id, pattern, responder: { kind: "deferred", json: {} } });
  }
  await page.locator('[data-channel-row-id="channel-general"]').click();
  await expectFlowContentVisible(page);
  await expect(page.locator(".app-page-edits").first()).toBeVisible();
  for (const id of ["edits", "links", "trail"]) {
    await expect.poll(async () => (await fixtureRequests(page, id)).length).toBeGreaterThan(0);
  }
}

test("after half an hour away a verified Flow opens with its edit and Memory while refresh is pending", async ({ page }) => {
  await leaveVerifiedFlow(page);
  await page.clock.fastForward(30 * 60_000);
  await reopenWhileReadsPending(page);
});

test("a push while away verifies the new edit scope before returning, without waiting for another read", async ({ page }) => {
  const socket = await leaveVerifiedFlow(page);
  await page.clock.fastForward(10 * 60_000);
  const contentAuthority = { protocolVersion: 1, contentRevision: 6 };
  await fixtureRule(page, {
    id: "changed-edits", pattern: "**/api/xmatrix/channels/channel-general/page-edits/query",
    responder: { kind: "static", json: { contentAuthority, edits: REV5_BUNDLE.pageEdits.edits } },
  });
  const body = "Newly confirmed release notes";
  socket.send({
    type: "channel_message_updated", channelId: E2E_CHANNEL.id, contentAuthority,
    message: { ...REV5_MESSAGES[1]!, entityVersion: 2, body, editedAt: new Date(Date.parse(E2E_NOW) + 2_000).toISOString() },
  });
  await expect.poll(async () => (await fixtureRequests(page, "changed-edits")).length, { timeout: 8_000 }).toBe(1);
  await page.clock.fastForward(20 * 60_000);
  await reopenWhileReadsPending(page);
  await expect(page.getByText(body, { exact: true }).first()).toBeVisible();
});

test("cold-start reload hydrates persisted openBundle, Memory slice, and PageEditCard from IDB with 0 sidecar HTTP waits", async ({ page }) => {
  await seedPersistedFlowInIdb(page);

  await fixtureRule(page, {
    id: "reload-open-deferred",
    pattern: "**/api/xmatrix/channels/open",
    method: "POST",
    responder: {
      kind: "deferred",
      json: {
        history: {
          messages: [],
          hasMore: false,
          historyHeadSequence: 2,
          contentAuthority: { protocolVersion: 1, contentRevision: 5 },
        },
      },
    },
  });
  await fixtureRule(page, {
    id: "reload-edits-deferred",
    pattern: "**/api/xmatrix/channels/channel-general/page-message-edits**",
    responder: { kind: "deferred", json: { edits: [] } },
  });
  await fixtureRule(page, {
    id: "reload-pages-deferred",
    pattern: `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${PAGE_ID}**`,
    responder: { kind: "deferred", json: { page: PAGE_DOC_V2 } },
  });

  const t0 = Date.now();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expectFlowContentVisible(page);
  const coldHydrateMs = Date.now() - t0;

  expect(coldHydrateMs).toBeLessThan(5_000);
  expect((await fixtureRequests(page, "reload-edits-deferred")).length).toBe(0);
  expect((await fixtureRequests(page, "reload-pages-deferred")).length).toBe(0);

  // A reader who focuses the open button should still get a warm session.
  await page.getByTestId("page-edit-card").getByRole("button", { name: "Open page" }).focus();
  await expect.poll(async () => (await fixtureRequests(page, "reload-pages-deferred"))
    .some((url) => new URL(url).pathname.endsWith(`/pages/${PAGE_ID}/live`))).toBe(true);
});

test("cold-start reload withdraws stale provisional rev5 snapshot once rev6 catalog arrives and renders rev6 on open", async ({ page }) => {
  await seedPersistedFlowInIdb(page);

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [
      {
        ...E2E_CHANNEL,
        messageCount: 2,
        historyHeadSequence: 2,
        updatedAt: new Date(Date.parse(E2E_NOW) + 5_000).toISOString(),
        contentAuthority: { protocolVersion: 1, contentRevision: 6 },
      },
    ],
  });
  const rev6Messages = [
    REV5_MESSAGES[0]!,
    { ...REV5_MESSAGES[1]!, entityVersion: 2, body: "Authoritative revision 6 patrol summary." },
  ];
  await fixtureRule(page, {
    id: "rev6-open-deferred",
    pattern: "**/api/xmatrix/channels/open",
    method: "POST",
    responder: {
      kind: "deferred",
      json: {
        history: {
          messages: rev6Messages,
          hasMore: false,
          historyHeadSequence: 2,
          contentAuthority: { protocolVersion: 1, contentRevision: 6 },
        },
        openBundle: REV5_BUNDLE,
      },
    },
  });

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect.poll(async () => (await fixtureRequests(page, "rev6-open-deferred")).length).toBeGreaterThan(0);
  // Once the authoritative rev 6 catalog row has arrived, any provisional rev 5 snapshot is withdrawn and purged.
  await expect(page.locator('[id="message:cold-m2"]').getByText("Updated the Release Handbook after patrol.")).toHaveCount(0);

  await releaseFixture(page, "rev6-open-deferred");
  await expect(page.locator('[id="message:cold-m2"]').getByText("Authoritative revision 6 patrol summary.")).toBeVisible();
  await conversationOpened(page);
  await expect(page.locator('[id="message:cold-m2"]').getByText("Updated the Release Handbook after patrol.")).toHaveCount(0);
});

test("cold-start reload paints persisted Flow in read-only provisional mode before Hub catalog resolves, then purges on empty resolve", async ({ page }) => {
  await seedPersistedFlowInIdb(page);

  await fixtureRule(page, {
    id: "held-catalog-page",
    pattern: "**/api/xmatrix/channels/page**",
    responder: { kind: "channelCatalog", channels: [], held: true },
  });
  await fixtureRule(page, {
    id: "held-catalog-resolve",
    pattern: "**/api/xmatrix/channels/resolve",
    responder: { kind: "channelCatalog", channels: [], held: true },
  });
  await fixtureRule(page, {
    id: "held-open",
    pattern: "**/api/xmatrix/channels/open",
    method: "POST",
    responder: { kind: "deferred", json: { history: { messages: [], hasMore: false } } },
  });
  await fixtureRule(page, {
    id: "held-edits",
    pattern: "**/api/xmatrix/channels/channel-general/page-message-edits**",
    responder: { kind: "deferred", json: { edits: [] } },
  });

  await page.reload({ waitUntil: "domcontentloaded" });
  // Renders from IDB while both catalog page and resolve are still held, with 0 sidecar edit HTTP waits.
  await expectFlowContentVisible(page);
  expect((await fixtureRequests(page, "held-edits")).length).toBe(0);

  // Release resolve returning empty (revoked/deleted): provisional view must withdraw immediately.
  await releaseFixture(page, "held-catalog-resolve");
  await expect(page.locator('[id="message:cold-m2"]')).toHaveCount(0);
  await releaseFixture(page, "held-catalog-page");
});
