import { parseChannelSwitchObservation, type PageRevision } from "@xmatrix/protocol";
import { expect, type Page } from "./fixtures";
import { fixtureJson, fixtureRequestBodies, fixtureRule } from "./in-page-api-fixtures";
import {
  conversationOpened, expectEmptyConversation, E2E_CHANNEL, E2E_NOW, E2E_SPACE, E2E_USER_SENDER, installWorkspaceStubs, routeHumanSocket,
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

function makeSwitchPageDoc(channelId: string, revision: number, bodyLine: string) {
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
      conversationIds: [channelId],
    } satisfies PageRevision,
  };
}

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
  const base = makeSwitchPageDoc(E2E_CHANNEL.id, 1, "Earlier revision baseline.");
  const current = makeSwitchPageDoc(channelId, 2, SWITCH_SLICE_TEXT);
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
        title: current.title,
        headRevision: 2,
        sections: { [SWITCH_SECTION]: "Status" },
      },
    },
    pageDocuments: { [SWITCH_PAGE_ID]: current },
    pageRevisions: { [`${SWITCH_PAGE_ID}:1`]: base, [`${SWITCH_PAGE_ID}:2`]: current },
    pageEdits: {
      spaceId: E2E_SPACE.id,
      messageIds: [`${channelId}-m2`],
      edits: [
        {
          messageId: `${channelId}-m2`,
          pageId: SWITCH_PAGE_ID,
          title: current.title,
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

export async function deferAllChannelReads(page: Page, channelId: string, { allowOpen = false } = {}) {
  const routes = [
    ["held-open", "**/api/xmatrix/channels/open"],
    ["held-edits", `**/api/xmatrix/channels/${channelId}/page-edits/query`],
    ["held-links", "**/api/xmatrix/spaces/*/page-links**"],
    ["held-trail", `**/api/xmatrix/channels/${channelId}/memory-cursor-trail**`],
    ["held-pages", `**/api/xmatrix/spaces/*/pages/${SWITCH_PAGE_ID}**`],
  ] as const;
  for (const [id, pattern] of routes) {
    if (allowOpen && id === "held-open") continue;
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

export async function recordSwitchTiming(page: Page) {
  await fixtureJson(page, "allow-diagnostics", /\/me\/diagnostics(?:\?|$)/u, {
    accountRegime: "consent-required", requestRegime: "consent-required", choice: "opted-in",
  }, { method: "GET" });
  await fixtureJson(page, "sample-timing", "**/api/xmatrix/observable/channel-switch-timing", null, { method: "POST", status: 204 });
}

export async function completedSwitchTiming(page: Page) {
  // One visit can send a waiting checkpoint and a completion in either order.
  const read = () => fixtureRequestBodies(page, "sample-timing");
  await expect.poll(read).toContainEqual(expect.objectContaining({ visibleMs: expect.any(Number) }));
  const reports = (await read()).map(parseChannelSwitchObservation);
  expect(reports).not.toContain(undefined);
  const completed = reports.filter(report => report !== undefined && "visibleMs" in report);
  const waits = reports.filter(report => report !== undefined && "waitingMs" in report);
  expect(completed).toHaveLength(1);
  expect(waits.length).toBeLessThanOrEqual(1);
  return { timing: completed[0]!, wait: waits[0] };
}

// The operator reads up to 44 history entries per Channel. The catalog
// count supplies a sequence head, not an independent pagination cursor.
export const SAMPLE_TAIL_LIMIT = 44;
export type SwitchShape = { count: number; lengths: number[] };

export async function openWithPendingMemory(page: Page, shape?: SwitchShape, cold = false) {
  await routeHumanSocket(page);
  const current = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const head = shape?.count ?? 18;
  const rows = shape?.lengths.length ?? 18;
  const target = buildChannelRow("channel-memory-top", "release-committee", 30_000, head, 5);
  const text = "Prewarmed release committee update.";
  const id = target.id;
  const history = {
    channelId: id,
    // A short CLI result exhausted the sampled history even when sequence
    // numbers have gaps. Only model another page on a capped tail.
    hasMore: rows === SAMPLE_TAIL_LIMIT && rows < head,
    historyHeadSequence: target.historyHeadSequence,
    contentAuthority: target.contentAuthority,
    messages: [
      ...Array.from({ length: rows - 2 }, (_, i) => ({
        channelId: id, messageId: `${id}-note-${i}`, from: E2E_USER_SENDER,
        body: shape ? "Review note. ".repeat(158).slice(0, shape.lengths[i]) : `Review note ${i}`,
        sequence: head - rows + i + 1, sentAt: E2E_NOW,
      })),
      ...buildSwitchMessages(id, text).map(message => ({ ...message, sequence: message.sequence + head - 2 })),
    ],
  };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [current, target] });
  if (shape) await recordSwitchTiming(page);
  // A cold selection has no local tail. Otherwise only the messages are ready.
  await fixtureRule(page, {
    id: "tails-half-warmed", pattern: "**/api/xmatrix/channels/tails",
    responder: { kind: "static", json: { tails: cold ? [] : [history] } },
  });
  await fixtureRule(page, {
    id: "open-bundle-b", pattern: "**/api/xmatrix/channels/open",
    responder: cold
      ? { kind: "static", forChannelId: id, delayMs: 500, json: { history, openBundle: buildSwitchBundle(id) } }
      : { kind: "deferred", forChannelId: id, json: { history, openBundle: buildSwitchBundle(id) } },
  });
  if (shape) {
    // A position fetch extends the window and a sequence check confirms it.
    // Neither should replay the original tail as newly arrived messages.
    const empty = { ...history, messages: [], hasMore: false };
    await fixtureRule(page, {
      id: "open-delta", pattern: "**/api/xmatrix/channels/open",
      responder: { kind: "static", forChannelId: id, forOpenCursor: { afterSequence: head }, json: { history: empty } },
    });
    // A region-only response has no Channel-wide Memory. With no older
    // messages there are no edits, launches or page references to bundle.
    if (history.hasMore) await fixtureRule(page, {
      id: "open-older", pattern: "**/api/xmatrix/channels/open",
      responder: { kind: "static", forChannelId: id, forOpenCursor: { beforeMessageId: `${id}-note-0` },
        json: { history: empty, openBundle: { channelId: id, spaceId: E2E_SPACE.id } } },
    });
  }
  await fixtureRule(page, {
    id: "open-empty-a", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: current.id,
      json: { history: { messages: [], hasMore: false, historyHeadSequence: 0, contentAuthority: current.contentAuthority } } },
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expectEmptyConversation(page);
  if (cold) {
    await expect.poll(() => fixtureRequestBodies(page, "tails-half-warmed")).not.toHaveLength(0);
    expect(await fixtureRequestBodies(page, "open-bundle-b")).toHaveLength(0);
  } else {
    await expect.poll(async () => (await fixtureRequestBodies(page, "open-bundle-b")).map(body => body.channelId)).toEqual([id]);
  }
  return { id, text, history };
}
