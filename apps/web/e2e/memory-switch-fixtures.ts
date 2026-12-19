import { expect, type Page } from "./fixtures";
import { fixtureRequestBodies, fixtureRule } from "./in-page-api-fixtures";
import {
  conversationOpened, E2E_CHANNEL, E2E_NOW, E2E_SPACE, E2E_USER_SENDER, installWorkspaceStubs, routeHumanSocket,
} from "./workspace-fixtures";

const SWITCH_PAGE_ID = "55555555-5555-5555-5555-555555555555";
const SWITCH_SECTION = "status";
export const SWITCH_SLICE_TEXT = "Zero-RTT multi-flow switch ready.";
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

export function buildChannelRow(id: string, name: string, offsetMs: number, messageCount: number, contentRevision: number) {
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

export function buildSwitchMessages(channelId: string, bodyText: string) {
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

export function buildSwitchBundle(channelId: string) {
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

export async function deferAllChannelReads(page: Page, channelId: string) {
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

export async function clickAndAssertInstantSwitch(page: Page, channelId: string, expectedBody: string) {
  await page.locator(`[data-channel-row-id="${channelId}"]`).click();
  await assertSwitchVisible(page, channelId, expectedBody);
}

export async function assertSwitchVisible(page: Page, channelId: string, expectedBody: string) {
  const message = page.locator(`[id="message:${channelId}-m2"]`).getByText(expectedBody);
  await expect(message).toBeVisible();
  await expect(message).toBeInViewport();
  await expect(page.getByText(SWITCH_SLICE_TEXT).first()).toBeVisible();
  await expect(page.locator(".app-page-edits").first()).toBeVisible();
  await conversationOpened(page);
}

export async function openWithPendingMemory(page: Page) {
  await routeHumanSocket(page);
  const current = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const target = buildChannelRow("channel-memory-top", "release-committee", 30_000, 18, 5);
  const text = "Prewarmed release committee update.";
  const id = target.id;
  const history = {
    channelId: id, hasMore: false, historyHeadSequence: target.historyHeadSequence,
    contentAuthority: target.contentAuthority,
    messages: [
      ...Array.from({ length: 16 }, (_, i) => ({
        channelId: id, messageId: `${id}-note-${i}`, from: E2E_USER_SENDER,
        body: `Review note ${i}`, sequence: i + 1, sentAt: E2E_NOW,
      })),
      ...buildSwitchMessages(id, text).map(message => ({ ...message, sequence: message.sequence + 16 })),
    ],
  };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [current, target] });
  // The batch carries all the messages but no Memory context or verified edit index.
  await fixtureRule(page, {
    id: "tails-half-warmed", pattern: "**/api/xmatrix/channels/tails",
    responder: { kind: "static", json: { tails: [history] } },
  });
  await fixtureRule(page, {
    id: "open-bundle-b", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "deferred", json: { history, openBundle: buildSwitchBundle(id) } },
  });
  await fixtureRule(page, {
    id: "open-empty-a", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: current.id,
      json: { history: { messages: [], hasMore: false, historyHeadSequence: 0, contentAuthority: current.contentAuthority } } },
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();
  await expect.poll(async () => (await fixtureRequestBodies(page, "open-bundle-b")).map(body => body.channelId)).toEqual([id]);
  return { id, text };
}
