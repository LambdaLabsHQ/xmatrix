import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { paintedRowMoves, paintedTimelineFrames, recordPaintedTimelineFrames } from "./painted-timeline-frames";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  channelHistoryFixture,
  conversationOpened,
  fixtureChannelCatalog,
  fixtureJson,
  fixtureRequestBodies,
  fixtureRequests,
  fixtureRule,
  installWorkspaceStubs,
  releaseFixture,
  routeHumanSocket,
} from "./workspace-fixtures";

/* Opening a conversation used to show an empty timeline for a quarter of a
   second - on a phone, for the whole slide - and then fill it in one frame:
   the virtual list keeps its rows hidden until it has landed on the last one
   (user 2026-10-10: "点开和回去频道的过程不丝滑…整个过程避免闪烁"). The conversation now
   opens on its last screen of rows, drawn in the commit that opens it, and
   the list takes them over where they are.

   Every painted frame is read, so this holds whatever the host's speed: no
   frame of an open conversation is without its newest message, and no message
   moves when the list takes over. */

const HISTORY_LENGTH = 30;
const NEWEST_ROW_ID = `message:first-frame-${HISTORY_LENGTH}`;

const GENERAL_ROW_ACTIVE = '[data-channel-row-id="channel-general"].app-channel-row-active';

/* Talk as it is: a word, a paragraph, a list, a block of code, a report. */
const UNEVEN_BODIES = [
  "ok",
  "A longer paragraph of talk. ".repeat(12),
  "Intro line\n\n- one\n- two\n- three\n\nOutro line.",
  "```ts\nconst a = 1;\nconst b = 2;\nconsole.log(a + b);\n```",
  `## Report\n\n${Array.from({ length: 12 }, (_, line) => `- finding ${line} ${"detail ".repeat(line * 3)}`).join("\n")}`,
  "Long prose. ".repeat(160),
  "A short line of talk.",
];

function unevenHistory(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    messageId: `uneven-${index + 1}`,
    channelId: E2E_CHANNEL.id,
    sequence: index + 1,
    body: `#${index + 1} ${UNEVEN_BODIES[(index * 5) % UNEVEN_BODIES.length]}`,
    // Further apart than one sender's turn, so every message has its header.
    sentAt: new Date(Date.parse(E2E_NOW) + index * 660_000).toISOString(),
    from: E2E_USER_SENDER,
  }));
}

/** The catalog's two conversations, #general holding `messages` messages. */
function catalogWithGeneralAt(messages: number) {
  return [
    {
      ...E2E_CHANNEL, updatedAt: E2E_NOW, messageCount: messages, lastMessageSequence: messages,
      historyHeadSequence: messages, contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    },
    { ...E2E_CHANNEL, id: "channel-quiet", name: "quiet", updatedAt: E2E_NOW },
  ];
}

async function openWorkspace(page: Page, path: string, history: readonly unknown[] = channelHistoryFixture(HISTORY_LENGTH, "first-frame")) {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: catalogWithGeneralAt(history.length) });
  await fixtureJson(page, "first-frame-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: history,
    hasMore: false,
    historyHeadSequence: history.length,
    contentAuthority: { protocolVersion: 1, contentRevision: 1 },
  });
  await page.goto(path, { waitUntil: "domcontentloaded" });
}

async function expectNewestMessageInEveryOpenFrame(page: Page, newestRowId = NEWEST_ROW_ID) {
  await expect(page.locator(`[id="${newestRowId}"]`)).toBeVisible();
  await conversationOpened(page);
  const open = (await paintedTimelineFrames(page)).filter((frame) => frame.open);
  expect(open.length).toBeGreaterThan(0);
  expect(open.filter((frame) => frame.tops[newestRowId] === undefined)).toEqual([]);
  // The newest message, and every other one that is drawn, stays where it is.
  expect(paintedRowMoves(open)).toEqual([]);
  return open;
}

async function openUnevenGeneral(page: Page, count: number) {
  const newestRowId = `message:uneven-${count}`;
  await openWorkspace(page, "/app/personal-sspaceperso/channels/general-cchannelgen", unevenHistory(count));
  await expect(page.locator(`[id="${newestRowId}"]`)).toBeVisible();
  await conversationOpened(page);
  return newestRowId;
}

/** Leaves #general for the other conversation, as a reader between two visits does. */
async function openQuietConversation(page: Page) {
  await clickConversationRow(page, "channel-quiet");
  await expect(page.locator('[data-channel-row-id="channel-quiet"].app-channel-row-active')).toBeVisible();
}

/* Through the mouse: a row is selected on pointer down and redrawn, and a
   locator click would press the new node a second time. */
async function clickConversationRow(page: Page, channelId: string) {
  const box = await page.locator(`[data-channel-row-id="${channelId}"]`).boundingBox();
  if (!box) throw new Error(`${channelId} has no row`);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test("a conversation slides in over the list with its newest message already in place", async ({ page }) => {
  await openWorkspace(page, "/app/personal-sspaceperso/channels");
  const row = page.locator('[data-mobile-channel-row-id="channel-general"]');
  const back = page.getByRole("button", { name: "Back to channels" });

  // Once from the network, then from what the first visit kept.
  for (const visit of ["first", "again"]) {
    if (visit === "again") await recordPaintedTimelineFrames(page, ".app-mobile-channel-detail-bar");
    await row.tap();
    await expect(page.locator(`[id="${NEWEST_ROW_ID}"]`)).toBeVisible();
    if (visit === "first") {
      await conversationOpened(page);
      await back.tap();
      await expect(page.locator(".app-mobile-channel-list-pane")).toBeVisible();
    }
  }
  await expectNewestMessageInEveryOpenFrame(page);
});

const openingAgent = {
  kind: "agent", identityId: "agent:codex", label: "codex", userId: "e2e-user",
  instanceId: "ins-1", channelInstanceId: "1", instanceLabel: "codex:1", email: "",
};

async function reopenCompactedFlow(page: Page, mobile: boolean) {
  // The first Agent row falls out of the retained tail while the reader
  // visits #quiet. The last row must stay visible without a second read.
  const history = channelHistoryFixture(124, "compact").map((row, index, rows) =>
    index === 0 || index === rows.length - 1 ? {
      ...row,
      from: openingAgent,
    } : row);
  const newest = `message:${history.at(-1)!.messageId}`;
  await routeHumanSocket(page, () => {});
  await openWorkspace(page, "/app/personal-sspaceperso/channels/general-cchannelgen", history);
  await expect(page.locator(`[id="${newest}"]`)).toBeVisible();
  await conversationOpened(page);
  expect(await fixtureRequestBodies(page, "channel-page-edits-channel-general")).toEqual([
    { messageIds: [history[0]!.messageId, history.at(-1)!.messageId] },
  ]);
  await fixtureRule(page, {
    id: "reopen-edits", pattern: "**/api/xmatrix/channels/channel-general/page-edits/query",
    responder: { kind: "deferred", json: { edits: [], contentAuthority: { protocolVersion: 1, contentRevision: 1 } } },
  });
  if (mobile) {
    const back = page.getByRole("button", { name: "Back to channels" });
    await back.tap();
    await page.locator('[data-mobile-channel-row-id="channel-quiet"]').tap();
    await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();
    await back.tap();
    const general = page.locator('[data-mobile-channel-row-id="channel-general"]');
    await expect(general).toBeVisible();
    await expect(page.locator(".app-mobile-channel-detail-bar")).toHaveCount(0);
    await recordPaintedTimelineFrames(page, ".app-mobile-channel-detail-bar");
    await general.tap();
  } else {
    await openQuietConversation(page);
    await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();
    await recordPaintedTimelineFrames(page, GENERAL_ROW_ACTIVE);
    await clickConversationRow(page, "channel-general");
  }
  await expectNewestMessageInEveryOpenFrame(page, newest);
  expect(await fixtureRequestBodies(page, "reopen-edits")).toEqual([]);
  await releaseFixture(page, "reopen-edits");
}

test("reopening a compacted Flow from the mobile list reuses verified Agent edits", async ({ page }) => {
  await reopenCompactedFlow(page, true);
});

test.describe("desktop", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  async function recordReopeningGeneral(page: Page) {
    await conversationOpened(page);
    await openQuietConversation(page);
    await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();

    await recordPaintedTimelineFrames(page, GENERAL_ROW_ACTIVE);
    await clickConversationRow(page, "channel-general");
  }

  test("switching to a conversation shows its newest message in the frame that switches", async ({ page }) => {
    // The focus socket stays open but its history page is delayed; the HTTP
    // fallback answers the empty Channel while the prior rows are still held.
    await routeHumanSocket(page, () => {});
    await openWorkspace(page, "/app/personal-sspaceperso/channels/general-cchannelgen");
    await expect(page.locator(`[id="${NEWEST_ROW_ID}"]`)).toBeVisible();
    await recordReopeningGeneral(page);
    await expectNewestMessageInEveryOpenFrame(page);
  });

  test("reopening a compacted Flow in the sidebar reuses verified Agent edits", async ({ page }) => {
    await reopenCompactedFlow(page, false);
  });

  async function openWithEdits(page: Page, revisions: number[], edits: { status?: number; json: unknown }[]) {
    await routeHumanSocket(page, () => {});
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: catalogWithGeneralAt(1) });
    const [row] = channelHistoryFixture(1, "opening");
    await fixtureRule(page, {
      id: "opening-history", pattern: "**/api/xmatrix/channels/channel-general/history**",
      responder: { kind: "sequence", responses: revisions.map(contentRevision => ({ json: {
        messages: [{ ...row, from: openingAgent, body: `Opening revision ${contentRevision}` }],
        hasMore: false, historyHeadSequence: 1, contentAuthority: { protocolVersion: 1, contentRevision },
      } })) },
    });
    await fixtureRule(page, {
      id: "opening-edits", pattern: "**/api/xmatrix/channels/channel-general/page-edits/query",
      responder: { kind: "sequence", responses: edits },
    });
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  }

  const editsAt = (contentRevision: number) => ({ json: { edits: [], contentAuthority: { protocolVersion: 1, contentRevision } } });

  test("newer Memory edits force a fresh opening read even inside the history cache lifetime", async ({ page }) => {
    await openWithEdits(page, [1, 2], [editsAt(2)]);
    await expect(page.getByText("Opening revision 2", { exact: true })).toBeVisible();
    await conversationOpened(page);
    expect(await fixtureRequests(page, "opening-history")).toHaveLength(2);
  });

  test("opening recovers after a transient Memory read failure and a changing edit window", async ({ page }) => {
    await openWithEdits(page, [1], [
      { status: 503, json: { error: "Unavailable", retryable: true } },
      { status: 409, json: { code: "page_edit_window_changed", error: "Changed" } },
      editsAt(1),
    ]);
    await expect(page.getByText("Opening revision 1", { exact: true })).toBeVisible();
    await conversationOpened(page);
    expect(await fixtureRequests(page, "opening-edits")).toHaveLength(3);
  });

  test("opening does not retry a forbidden Memory read or reveal unverified rows", async ({ page }) => {
    await openWithEdits(page, [1], [{ status: 403, json: { error: "Forbidden" } }, editsAt(1)]);
    const retry = page.getByRole("alert").getByRole("button", { name: "Retry" });
    await expect(retry).toBeVisible();
    await expect(page.getByText("Opening revision 1", { exact: true })).not.toBeVisible();
    expect(await fixtureRequests(page, "opening-edits")).toHaveLength(1);
    await retry.click();
    await expect(page.getByText("Opening revision 1", { exact: true })).toBeVisible();
    await conversationOpened(page);
  });

  test("a pending question in the middle of a conversation stays in view from the first frame", async ({ page }) => {
    // The ordinary newest-message checks never exercise an opening away from
    // the tail. Use a question far enough up that a bottom landing hides it.
    const history = channelHistoryFixture(60, "question");
    const question = history[24]!;
    Object.assign(question, {
      metadata: { kind: "xmatrix.questionnaire.v1", questions: [{ label: "Which version?" }] },
    });
    await routeHumanSocket(page, () => {});
    await openWorkspace(page, "/app/personal-sspaceperso/channels/general-cchannelgen", history);
    await expect(page.getByTestId("open-redex-jump-pill")).toBeVisible();
    await recordReopeningGeneral(page);
    await expect(page.getByRole("heading", { name: "Which version?", exact: true })).toBeInViewport();
    await conversationOpened(page);
    const frames = (await paintedTimelineFrames(page)).filter((frame) => frame.open);
    const rowId = `message:${question.messageId}`;
    expect(frames.some((frame) => !frame.opening)).toBe(true);
    expect(frames.filter((frame) => frame.tops[rowId] === undefined)).toEqual([]);
    expect(paintedRowMoves(frames).filter((move) => move.row === rowId)).toEqual([]);
  });

  async function openFlowPreview(page: Page, target: "middle" | "tail" | "edit" | "distant" | "fallback") {
    const history = channelHistoryFixture(60, "preview-jump");
    const anchoredChange = {
      messageId: "preview-jump-anchored",
      channelId: E2E_CHANNEL.id,
      sequence: 61,
      // A parent alone does not change document order. Put the newest
      // sequence between the rows at positions 44 and 45.
      ...(target === "middle" ? { parentMessageId: "preview-jump-44", position: "00000000000000000445" } : {}),
      body: "Latest update shown in line 2",
      sentAt: new Date(Date.parse(E2E_NOW) + 61 * 60_000).toISOString(),
      from: E2E_USER_SENDER,
    };
    const distant = target === "distant" || target === "fallback";
    const editIndex = distant ? 4 : 40;
    const before = distant ? "A preceding paragraph.\n\n".repeat(70) : "";
    const edited = {
      ...history[editIndex]!,
      body: before + "Changed passage" + "\n\nA long unchanged paragraph.".repeat(80),
      editedAt: new Date(Date.parse(anchoredChange.sentAt) + 60_000).toISOString(),
      editStart: before.length,
    };
    const editing = target === "edit" || distant;
    // The catalog may still name the last append when a warm history has a newer edit.
    const preview = distant ? edited : anchoredChange;
    const channels = [
      {
        ...E2E_CHANNEL,
        updatedAt: anchoredChange.sentAt,
        messageCount: 61,
        lastMessageSequence: 61,
        historyHeadSequence: 61,
        contentAuthority: { protocolVersion: 1, contentRevision: 1 },
        lastMessage: {
          messageId: preview.messageId,
          sequence: preview.sequence,
          from: preview.from,
          bodyPreview: preview.body.split("\n")[0]!,
          sentAt: preview.sentAt,
          ...(preview === edited ? { editedAt: edited.editedAt } : {}),
        },
      },
      { ...E2E_CHANNEL, id: "channel-quiet", name: "quiet", updatedAt: E2E_NOW },
    ];
    // Count prewarms on a single live connection. A read before the
    // handshake must be repeated on connect to cover messages missed in between.
    let focused = false;
    await routeHumanSocket(page, (frame) => {
      if (frame.type === "user_focus_channel") focused = true;
    });
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels });
    await fixtureRule(page, {
      id: "preview-catalog", pattern: /\/api\/xmatrix\/channels\/(?:page|resolve)(?:\?.*)?$/,
      responder: { kind: "channelCatalog", channels, held: true },
    });
    const ordered = [...history];
    if (editing) ordered[editIndex] = edited;
    ordered.splice(target === "middle" ? 44 : history.length, 0, anchoredChange);
    const coverage = {
      historyHeadSequence: history.length + 1,
      contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    };
    await fixtureJson(page, "preview-jump-history", "**/api/xmatrix/channels/channel-general/history**", {
      ...coverage, messages: ordered, hasMore: false,
    });
    if (distant) {
      await fixtureJson(page, "preview-jump-seek", "**/api/xmatrix/channels/channel-general/history**beforeSequence=6**", {
        ...coverage, messages: target === "fallback" ? [] : ordered.slice(0, 5), hasMore: false,
      });
    }
    await fixtureJson(page, "preview-jump-older", "**/api/xmatrix/channels/channel-general/history**beforePosition=**", {
      ...coverage, messages: ordered.slice(0, -25), hasMore: false,
    });
    await fixtureJson(page, "preview-jump-delta", "**/api/xmatrix/channels/channel-general/history**afterSequence=61**", {
      ...coverage, messages: [], hasMore: false,
    });
    await fixtureJson(page, "preview-jump-tail", "**/api/xmatrix/channels/tails", {
      tails: [{
        ...coverage, channelId: E2E_CHANNEL.id, messages: ordered.slice(-25), hasMore: true,
        emptyMemoryContext: true,
      }],
    });
    await page.goto("/app/personal-sspaceperso/channels/quiet--channel-quiet", { waitUntil: "domcontentloaded" });
    await expect.poll(() => focused).toBe(true);
    await releaseFixture(page, "preview-catalog");
    await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();
    const generalRow = page.locator('[data-channel-row-id="channel-general"]');
    await expect(generalRow.locator(".app-channel-row-preview")).toContainText(preview.body.split("\n")[0]!);
    await expect.poll(() => fixtureRequestBodies(page, "preview-jump-tail")).toEqual([
      expect.objectContaining({ channelIds: [E2E_CHANNEL.id], limit: 25 }),
    ]);

    await recordPaintedTimelineFrames(page, GENERAL_ROW_ACTIVE);
    await clickConversationRow(page, "channel-general");
    const targetRowId = `message:${editing ? edited.messageId : anchoredChange.messageId}`;
    await expect(page.locator(`[id="${targetRowId}"]`)).toBeInViewport();
    await expect(page).not.toHaveURL(/#doc:/u);
    await conversationOpened(page);
    // Also sample after the automatic fill check, two frames after handover.
    await paintedTimelineFrames(page);
    const frames = (await paintedTimelineFrames(page)).filter((frame) => frame.open);
    expect(frames.some((frame) => !frame.opening)).toBe(true);
    // A distant edit may need one network read. No readable frame may show
    // the tail first or move the changed line when the virtual list takes over.
    const readable = distant ? frames.filter(frame => Object.keys(frame.tops).length > 0) : frames;
    expect(readable.filter((frame) => frame.tops[targetRowId] === undefined)).toEqual([]);
    expect(paintedRowMoves(frames).filter((move) => move.row === targetRowId)).toEqual([]);
    if (editing) {
      await expect(page.locator(`[id="${targetRowId}"]`).getByText("Changed passage", { exact: true })).toBeInViewport();
    }
    if (target === "middle") {
      expect(frames[0]!.tops[targetRowId]).toBeGreaterThan(frames[0]!.tops["message:preview-jump-44"]!);
      expect(frames[0]!.tops[targetRowId]).toBeLessThan(frames[0]!.tops["message:preview-jump-45"]!);
    }
  }

  test("clicking a Flow row opens directly on the mid-document change shown in its second line", async ({ page }) => {
    await openFlowPreview(page, "middle");
  });

  for (const kind of ["edit", "distant", "fallback"] as const) {
    test(`opening a Flow reveals the latest changed passage on the first frame (${kind})`, async ({ page }) => {
      await openFlowPreview(page, kind);
    });
  }

  test("a prewarmed tail just taller than the viewport stays still after handover", async ({ page }) => {
    await openFlowPreview(page, "tail");
  });

  for (const source of ["socket", "HTTP fallback"]) {
    test(`a revised focus page over ${source} removes a missed deletion without blanking the conversation`, async ({ page }) => {
      // The newest sequence stayed at five. Only the content revision tells
      // a returning reader that the second message was removed while away.
      const history = channelHistoryFixture(5, "revised");
      const initial = {
        messages: history, hasMore: false, historyHeadSequence: 5,
        contentAuthority: { protocolVersion: 1, contentRevision: 1 },
      };
      const revised = {
        ...initial,
        messages: history.filter((row) => row.sequence !== 2).map((row) =>
          row.sequence === 3 ? { ...row, body: "Edited while away", entityVersion: 2 } : row),
        contentAuthority: { protocolVersion: 1, contentRevision: 2 },
      };
      let returning = false;
      const socket = await routeHumanSocket(page, (frame, reply) => {
        if (frame.type !== "user_focus_channel" || frame.channelId !== E2E_CHANNEL.id) return;
        // A short nonterminal page makes the socket defer to HTTP.
        const result = !returning ? initial : source === "socket" ? revised : { ...revised, hasMore: true };
        reply({ type: "channel_history", channelId: frame.channelId, requestId: frame.requestId, ...result });
      });
      await openWorkspace(page, "/app/personal-sspaceperso/channels/general-cchannelgen", history);
      const deleted = page.locator('[id="message:revised-2"]');
      await expect(deleted).toBeVisible();
      await conversationOpened(page);
      await openQuietConversation(page);
      await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();
      returning = true;
      await fixtureJson(page, "revised-focus", "**/api/xmatrix/channels/channel-general/history**", revised);
      await recordPaintedTimelineFrames(page, GENERAL_ROW_ACTIVE);
      await clickConversationRow(page, "channel-general");
      await expect(page.locator('[id="message:revised-3"]')).toContainText("Edited while away");
      await conversationOpened(page);
      await expect(deleted).toHaveCount(0);
      const frames = (await paintedTimelineFrames(page)).filter((frame) => frame.open);
      expect(frames.length).toBeGreaterThan(0);
      expect(frames.every((frame) => frame.tops["message:revised-5"] !== undefined)).toBe(true);

      // A late reply to the first focus cannot restore the deleted row.
      // A following append at the current revision still extends the window.
      const focus = { type: "channel_history", channelId: E2E_CHANNEL.id };
      socket.send({ ...focus, ...initial });
      socket.send({
        ...focus, ...revised, unchanged: true, historyHeadSequence: 6,
        messages: channelHistoryFixture(6, "revised").slice(5),
      });
      await expect(page.locator('[id="message:revised-6"]')).toBeVisible();
      await expect(deleted).toHaveCount(0);
      await expect(page.locator('[id="message:revised-3"]')).toContainText("Edited while away");
    });
  }

  test("a delayed first animation frame keeps the last screen until the list attaches", async ({ page }) => {
    await page.clock.install();
    const newest = await openUnevenGeneral(page, 60);
    await fixtureJson(page, "delay-other", "**/api/xmatrix/channels/channel-quiet/history**", {
      messages: [{ ...unevenHistory(1)[0], channelId: "channel-quiet", messageId: "other" }],
      hasMore: false,
    });
    await openQuietConversation(page);
    await expect(page.locator('[id="message:other"]')).toBeVisible();
    await conversationOpened(page);
    await recordPaintedTimelineFrames(page, GENERAL_ROW_ACTIVE);

    // Pause the app's frame callbacks while wall-clock timers keep firing,
    // as when a busy or background tab has not mounted the virtual list yet.
    const resume = await page.evaluateHandle(() => {
      const request = window.requestAnimationFrame;
      const cancel = window.cancelAnimationFrame;
      const held = new Map<number, FrameRequestCallback>();
      let id = 0;
      window.requestAnimationFrame = (callback) => {
        held.set(--id, callback);
        return id;
      };
      window.cancelAnimationFrame = (key) => {
        if (!held.delete(key)) cancel.call(window, key);
      };
      return () => {
        window.requestAnimationFrame = request;
        window.cancelAnimationFrame = cancel;
        for (const callback of held.values()) requestAnimationFrame(callback);
      };
    });
    await clickConversationRow(page, "channel-general");
    const last = page.locator(`[id="${newest}"]`);
    await expect(last).toBeVisible();
    await expect(page.locator(".app-message-timeline [data-testid='virtuoso-item-list']")).toHaveCount(0);
    // Advance timers past the old one-second deadline without running a frame.
    await page.clock.fastForward(1_200);
    expect(await last.isVisible()).toBe(true);
    await resume.evaluate((release) => release());
    await expectNewestMessageInEveryOpenFrame(page, newest);
  });

  test("a populated conversation still opening after the scroll grace keeps its rows in place", async ({ page }) => {
    let clock = Date.now();
    await page.clock.setFixedTime(new Date(clock));
    const history = unevenHistory(60);
    await openWorkspace(page, "/app/personal-sspaceperso/channels/general-cchannelgen", history);
    await fixtureJson(page, "populated-other", "**/api/xmatrix/channels/channel-quiet/history**", {
      messages: unevenHistory(40).map((message) => ({ ...message,
        channelId: "channel-quiet", messageId: `other-${message.sequence}` })),
      hasMore: false,
    });
    await expect(page.locator('[id="message:uneven-60"]')).toBeVisible();
    await conversationOpened(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    for (let visit = 0; visit < 3; visit += 1) {
      await openQuietConversation(page);
      await expect(page.locator('[id="message:other-40"]')).toBeVisible();
      await conversationOpened(page);
      await recordPaintedTimelineFrames(page, GENERAL_ROW_ACTIVE);
      await clickConversationRow(page, "channel-general");
      // A slow opening can outlast the wall-clock bottom-stick grace. Let
      // that deadline pass while the virtualizer is still measuring behind
      // the opening rows, without delaying its frame clock or animations.
      await expect(page.locator(".app-message-timeline-opening-tail")).toHaveCount(1);
      clock += 60_000;
      await page.clock.setFixedTime(new Date(clock));
      await expectNewestMessageInEveryOpenFrame(page, "message:uneven-60");
    }
  });

  /* The list takes the opening rows over only once it has measured its own.
     It used to take them the moment it had landed, drew the rows above them
     for the first time in that commit, and moved everything by the error of
     their estimated heights until its total height caught up a frame later
     (user 2026-10-10: "切换频道的时候，消息列表在抖动"). Messages of one height hide
     that, because every estimate is right; these are of many. */
  test("switching back to a conversation of uneven messages moves none of them", async ({ page }) => {
    const newestRowId = await openUnevenGeneral(page, 60);

    // A reopened conversation draws only the screen it showed last time, so
    // the list has the most rows of its own to measure. On a slow processor
    // its catching up takes longer than a frame, and that frame is painted.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    for (let visit = 0; visit < 5; visit += 1) {
      await openQuietConversation(page);
      await recordPaintedTimelineFrames(page, GENERAL_ROW_ACTIVE);
      await clickConversationRow(page, "channel-general");
      const frames = await expectNewestMessageInEveryOpenFrame(page, newestRowId);
      // The list is done measuring when it takes over: from that frame on its
      // content is as tall, and scrolled as far, as it stays.
      const tookOver = frames.filter((frame) => !frame.opening);
      expect(tookOver.length).toBeGreaterThan(0);
      expect(new Set(tookOver.map((frame) => `${frame.scrollTop} of ${frame.scrollHeight}`)).size).toBe(1);
    }
  });

  /* A scroll event reports where the timeline is a frame after it moved. When
     messages arrive while a conversation opens, the content has grown by then,
     and the event used to read as the reader leaving the newest message: the
     timeline stopped following and stood hundreds of pixels short of it. */
  test("messages that arrive while a conversation opens end with the newest one in view", async ({ page }) => {
    const history = unevenHistory(60);
    await openWorkspace(page, "/app/personal-sspaceperso/channels/general-cchannelgen", history);
    await expect(page.locator(`[id="message:uneven-${history.length}"]`)).toBeVisible();
    await conversationOpened(page);

    for (const arrived of [62, 65]) {
      await openQuietConversation(page);
      // The list says #general has grown. Its kept messages are on screen at
      // once; the newer ones reach it a moment later, while the list is still
      // taking over.
      await fixtureChannelCatalog(page, `catalog-${arrived}`, catalogWithGeneralAt(arrived));
      await fixtureJson(page, `arrived-${arrived}`, "**/api/xmatrix/channels/channel-general/history**", {
        messages: unevenHistory(arrived),
        hasMore: false,
        historyHeadSequence: arrived,
        contentAuthority: { protocolVersion: 1, contentRevision: 1 },
      }, { delayMs: 200 });
      await page.evaluate((spaceId) => window.dispatchEvent(new CustomEvent(
        "xmatrix:channel-catalog-change", { detail: { spaceId, kind: "structure" } },
      )), E2E_SPACE.id);
      await clickConversationRow(page, "channel-general");
      await expect(page.locator(`[id="message:uneven-${arrived}"]`)).toBeVisible();
      await conversationOpened(page);
      await expect.poll(() => page.locator(".app-message-timeline").evaluate((timeline) =>
        Math.round(timeline.scrollHeight - timeline.clientHeight - timeline.scrollTop))).toBe(0);
    }
  });

  test("scrolling immediately after switching Flows yields handover without freezing or snapping back", async ({ page }) => {
    const newestRowId = await openUnevenGeneral(page, 60);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

    // Single immediate wheel gesture right after switching must release the
    // opening overlay and move the newest row downward instead of swallowing it.
    await openQuietConversation(page);
    const timelineBox = await page.locator(".app-message-timeline").boundingBox();
    if (!timelineBox) throw new Error("Missing .app-message-timeline");
    await clickConversationRow(page, "channel-general");
    await page.mouse.move(timelineBox.x + timelineBox.width / 2, timelineBox.y + timelineBox.height / 2);
    const initialTop = await page.locator(`[id="${newestRowId}"]`).evaluate((el) => el.getBoundingClientRect().top);
    await page.mouse.wheel(0, -400);
    await expect(page.locator(".app-message-timeline-opening-tail")).toHaveCount(0);
    await expect.poll(async () => page.locator(`[id="${newestRowId}"]`).evaluate((el) => Math.round(el.getBoundingClientRect().top)))
      .toBeGreaterThan(Math.round(initialTop + 200));

    // Continuous fast wheeling right after switching must keep scrolling upward
    // instead of retrying initialTopMostItemIndex and snapping scrollTop back to bottom.
    await openQuietConversation(page);
    await clickConversationRow(page, "channel-general");
    await page.mouse.move(timelineBox.x + timelineBox.width / 2, timelineBox.y + timelineBox.height / 2);
    for (let step = 0; step < 6; step += 1) {
      await page.mouse.wheel(0, -450);
      await page.waitForTimeout(30);
    }
    await expect(page.locator(".app-message-timeline-opening-tail")).toHaveCount(0);
    const scrollState = await page.locator(".app-message-timeline").evaluate((el) => ({
      distanceFromBottom: Math.round(el.scrollHeight - el.clientHeight - el.scrollTop),
      scrollTop: Math.round(el.scrollTop),
    }));
    expect(scrollState.distanceFromBottom).toBeGreaterThan(1_200);
  });
});
