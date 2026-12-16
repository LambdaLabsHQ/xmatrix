import { expect, test, type Page } from "./fixtures";
import { fixtureRequestBodies, fixtureRequests, fixtureRule, releaseFixture } from "./in-page-api-fixtures";
import {
  conversationOpened,
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  installWorkspaceStubs,
  routeHumanSocket,
} from "./workspace-fixtures";

const SWITCH_PAGE_ID = "55555555-5555-5555-5555-555555555555";
const SWITCH_SECTION = "status";
const SWITCH_SLICE_TEXT = "Zero-RTT multi-flow switch ready.";
const SWITCH_AGENT = {
  kind: "agent" as const,
  identityId: "agent:antigravity",
  label: "antigravity",
  instanceId: "ins-ag-switch",
  channelInstanceId: "1",
  instanceLabel: "antigravity:1",
  userId: "e2e-user",
  email: "",
};

function makeSwitchPageDoc(revision: number, bodyLine: string) {
  return {
    pageId: SWITCH_PAGE_ID,
    spaceId: E2E_SPACE.id,
    parentPageId: null,
    title: "Switch Spec",
    position: "V",
    accessMode: "open" as const,
    revision,
    headRevision: 2,
    agentSuggestOnly: false,
    governance: false,
    publishedAt: null,
    body: `# Switch Spec\n\n## Status\n\n${bodyLine}\n`,
    canEdit: true,
    updatedAt: E2E_NOW,
    createdAt: E2E_NOW,
    revisionInfo: {
      revision,
      kind: "edit" as const,
      basedOnRevision: revision > 1 ? revision - 1 : null,
      createdAt: E2E_NOW,
      authors: [{ kind: "agent" as const, id: "agent:antigravity", label: "antigravity" }],
      conversationId: E2E_CHANNEL.id,
    },
  };
}

const SWITCH_DOC_V1 = makeSwitchPageDoc(1, "Earlier revision baseline.");
const SWITCH_DOC_V2 = makeSwitchPageDoc(2, SWITCH_SLICE_TEXT);

function buildChannelRow(id: string, name: string, offsetMs: number, messageCount: number, contentRevision: number) {
  return {
    ...E2E_CHANNEL,
    id,
    name,
    slug: name,
    messageCount,
    historyHeadSequence: messageCount,
    lastMessageSequence: messageCount,
    updatedAt: new Date(Date.parse(E2E_NOW) - offsetMs).toISOString(),
    contentAuthority: { protocolVersion: 1, contentRevision },
  };
}

function buildSwitchMessages(channelId: string, bodyText: string) {
  return [
    {
      channelId,
      messageId: `${channelId}-m1`,
      sequence: 1,
      entityVersion: 1,
      from: E2E_USER_SENDER,
      sentAt: E2E_NOW,
      body: `Review \`page:${SWITCH_PAGE_ID}#${SWITCH_SECTION}\`.`,
    },
    {
      channelId,
      messageId: `${channelId}-m2`,
      sequence: 2,
      entityVersion: 1,
      from: SWITCH_AGENT,
      sentAt: new Date(Date.parse(E2E_NOW) + 1_000).toISOString(),
      body: bodyText,
    },
  ];
}

function buildSwitchBundle(channelId: string) {
  return {
    channelId,
    spaceId: E2E_SPACE.id,
    evaluationTraces: [],
    linkedPages: [
      {
        linkId: `link-${channelId}`,
        conversationId: channelId,
        pageId: SWITCH_PAGE_ID,
        blockId: SWITCH_SECTION,
        source: "edit",
        createdAt: E2E_NOW,
        lastSeenAt: E2E_NOW,
      },
    ],
    memoryCursorTrail: [],
    pageSummaries: {
      [SWITCH_PAGE_ID]: {
        pageId: SWITCH_PAGE_ID,
        title: SWITCH_DOC_V2.title,
        headRevision: 2,
        sections: { [SWITCH_SECTION]: "Status" },
      },
    },
    pageDocuments: { [SWITCH_PAGE_ID]: SWITCH_DOC_V2 },
    pageRevisions: { [`${SWITCH_PAGE_ID}:1`]: SWITCH_DOC_V1, [`${SWITCH_PAGE_ID}:2`]: SWITCH_DOC_V2 },
    pageEdits: {
      spaceId: E2E_SPACE.id,
      messageIds: [`${channelId}-m2`],
      edits: [
        {
          messageId: `${channelId}-m2`,
          pageId: SWITCH_PAGE_ID,
          title: SWITCH_DOC_V2.title,
          revisions: [{ revision: 2, basedOnRevision: 1 }],
        },
      ],
    },
    agentLaunches: {
      sourceMessageIds: [`${channelId}-m1`, `${channelId}-m2`],
      page: { launches: [], nextCursor: null },
    },
  };
}

async function deferAllChannelReads(page: Page, channelId: string) {
  const routes = [
    ["held-open", "**/api/xmatrix/channels/open"],
    ["held-edits", `**/api/xmatrix/channels/${channelId}/page-edits/query`],
    ["held-links", "**/api/xmatrix/spaces/*/page-links**"],
    ["held-trail", `**/api/xmatrix/channels/${channelId}/memory-cursor-trail**`],
    ["held-pages", `**/api/xmatrix/spaces/*/pages/${SWITCH_PAGE_ID}**`],
  ] as const;
  for (const [id, pattern] of routes) {
    await fixtureRule(page, { id, pattern, responder: { kind: "deferred", json: {} } });
  }
}

async function clickAndAssertInstantSwitch(page: Page, channelId: string, expectedBody: string) {
  await page.locator(`[data-channel-row-id="${channelId}"]`).click();
  await expect(page.locator(`[id="message:${channelId}-m2"]`).getByText(expectedBody)).toBeVisible();
  await expect(page.getByText(SWITCH_SLICE_TEXT).first()).toBeVisible();
  await expect(page.locator(".app-page-edits").first()).toBeVisible();
  await conversationOpened(page);
}

test.use(E2E_DESKTOP_CONTEXT);

test("multi-flow A -> B -> C -> A switch keeps A warm across live WS edits and paints with 0 network waits", async ({ page }) => {
  const socket = await routeHumanSocket(page);
  const chA = buildChannelRow(E2E_CHANNEL.id, "general", 0, 2, 5);
  const chB = buildChannelRow("channel-beta", "beta-room", 60_000, 0, 1);
  const chC = buildChannelRow("channel-gamma", "gamma-room", 120_000, 0, 1);
  const msgsA = buildSwitchMessages(chA.id, "Initial flow A patrol notes.");

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [chA, chB, chC] });
  await fixtureRule(page, {
    id: "open-a",
    pattern: "**/api/xmatrix/channels/open",
    method: "POST",
    responder: {
      kind: "static",
      json: {
        history: {
          messages: msgsA,
          hasMore: false,
          historyHeadSequence: 2,
          contentAuthority: { protocolVersion: 1, contentRevision: 5 },
        },
        openBundle: buildSwitchBundle(chA.id),
      },
    },
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.locator(`[id="message:${chA.id}-m2"]`)).toBeVisible();
  await expect(page.getByText(SWITCH_SLICE_TEXT).first()).toBeVisible();
  await conversationOpened(page);
  await expect.poll(() => socket.connections()).toBeGreaterThan(0);

  // Switch A -> B -> C (with single-flow watcher, leaving B would have dropped A).
  await fixtureRule(page, {
    id: "open-empty",
    pattern: "**/api/xmatrix/channels/open",
    method: "POST",
    responder: { kind: "static", json: { history: { messages: [], hasMore: false, historyHeadSequence: 0 } } },
  });
  await page.locator('[data-channel-row-id="channel-beta"]').click();
  await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();
  await page.locator('[data-channel-row-id="channel-gamma"]').click();
  await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();

  // Stay on C through two separate edits. The second arrives after the
  // first refresh and must not have to wait out a minute of throttling.
  const updatedBody = "Confirmed rev 7 notes synced while on gamma.";
  for (const revision of [6, 7]) {
    const contentAuthority = { protocolVersion: 1, contentRevision: revision };
    const id = `sync-a-rev${revision}-edits`;
    await fixtureRule(page, {
      id,
      pattern: `**/api/xmatrix/channels/${chA.id}/page-edits/query`,
      method: "POST",
      responder: { kind: "static", json: { contentAuthority, edits: buildSwitchBundle(chA.id).pageEdits.edits } },
    });
    socket.send({
      type: "channel_message_updated",
      channelId: chA.id,
      contentAuthority,
      message: {
        ...msgsA[1]!,
        entityVersion: revision - 4,
        body: revision === 7 ? updatedBody : "Intermediate rev 6 notes.",
        editedAt: new Date(Date.parse(E2E_NOW) + revision * 1_000).toISOString(),
      },
    });
    await expect.poll(async () => (await fixtureRequests(page, id)).length).toBe(1);
  }

  // Hold every read on A (simulating stalled US-VPN -> Singapore RTT) and click back to A.
  await deferAllChannelReads(page, chA.id);
  await clickAndAssertInstantSwitch(page, chA.id, updatedBody);
});

test("top sidebar Memory-rich Flow auto-completes openBundle after /api/channels/tails and switches with 0 click-time HTTP waits", async ({ page }) => {
  await routeHumanSocket(page);
  const chA = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const chB = buildChannelRow("channel-memory-top", "release-committee", 30_000, 2, 5);
  const msgsB = buildSwitchMessages(chB.id, "Prewarmed release committee update.");

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [chA, chB] });
  await fixtureRule(page, {
    id: "tails-half-warmed",
    pattern: "**/api/xmatrix/channels/tails",
    method: "POST",
    responder: {
      kind: "static",
      json: {
        // Memory-rich Flow: `/api/channels/tails` returns messages without `emptyMemoryContext` or `openBundle`.
        tails: [
          {
            channelId: chB.id,
            messages: msgsB,
            hasMore: false,
            historyHeadSequence: 2,
            contentAuthority: { protocolVersion: 1, contentRevision: 5 },
          },
        ],
      },
    },
  });
  await fixtureRule(page, {
    id: "open-empty-a",
    pattern: "**/api/xmatrix/channels/open",
    method: "POST",
    responder: {
      kind: "static",
      forChannelId: chA.id,
      json: { history: { messages: [], hasMore: false, historyHeadSequence: 0, contentAuthority: chA.contentAuthority } },
    },
  });
  await fixtureRule(page, {
    id: "open-bundle-b",
    pattern: "**/api/xmatrix/channels/open",
    method: "POST",
    responder: {
      kind: "static",
      forChannelId: chB.id,
      json: {
        history: {
          messages: msgsB,
          hasMore: false,
          historyHeadSequence: 2,
          contentAuthority: { protocolVersion: 1, contentRevision: 5 },
        },
        openBundle: buildSwitchBundle(chB.id),
      },
    },
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();

  // Wait for background openBundle completion of top-2 half-warmed channel B.
  await expect.poll(async () => (await fixtureRequests(page, "open-bundle-b")).length, { timeout: 10_000 }).toBeGreaterThanOrEqual(1);
  await page.waitForTimeout(150);

  // Defer every read on B and click B directly — must paint with 0 click-time waits!
  await deferAllChannelReads(page, chB.id);
  await clickAndAssertInstantSwitch(page, chB.id, "Prewarmed release committee update.");
  expect((await fixtureRequests(page, "held-edits")).length).toBe(0);
  expect((await fixtureRequests(page, "held-pages")).length).toBe(0);
  await releaseFixture(page, "held-open");
});

test("a truncated warmup still prepares the next Flow before click without repeatedly reading omissions", async ({ page }) => {
  const active = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const candidates = ["first", "second", "missing"].map((name, i) =>
    buildChannelRow(`channel-${name}`, name, (i + 1) * 30_000, 1, 5));
  const [first, second, missing] = candidates;
  const tail = (channel: typeof active) => ({
    channelId: channel.id, historyHeadSequence: 1, contentAuthority: channel.contentAuthority,
    hasMore: false, emptyMemoryContext: true,
    messages: [{ channelId: channel.id, messageId: channel.name, sequence: 1,
      from: E2E_USER_SENDER, body: `Already loaded ${channel.name}`, sentAt: E2E_NOW }],
  });
  await routeHumanSocket(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [active, ...candidates] });
  await fixtureRule(page, {
    id: "partial", pattern: "**/api/xmatrix/channels/tails",
    responder: { kind: "sequence", responses: [
      { json: { tails: [tail(first!)] } },
      { json: { tails: [tail(second!)] } },
    ] },
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();
  const batches = async () => (await fixtureRequestBodies(page, "partial")).map(body => body.channelIds);
  const expected = [candidates.map(channel => channel.id), [second!.id, missing!.id]];
  await expect.poll(batches).toEqual(expected);
  await deferAllChannelReads(page, second!.id);
  await page.locator(`[data-channel-row-id="${second!.id}"]`).click();
  await expect(page.locator('[id="message:second"]')).toBeVisible();
  await conversationOpened(page);
  expect(await batches()).toEqual(expected);
  await releaseFixture(page, "held-open");
});
