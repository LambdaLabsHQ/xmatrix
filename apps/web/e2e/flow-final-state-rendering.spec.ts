import { sectionEdit, stubSectionEdit } from "./edited-memory-fixture";
import { test, expect, type Page } from "./fixtures";
import { fixtureRule, fixtureRequests, fixtureRequestBodies, releaseFixture } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_MOBILE_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  conversationOpened,
  fixtureJson,
  installWorkspaceStubs,
  routeHumanSocket,
} from "./workspace-fixtures";

const pageId = "22222222-2222-2222-2222-222222222222";
const chipPageId = "33333333-3333-3333-3333-333333333333";
const section = "section";

const record = {
  pageId,
  spaceId: E2E_SPACE.id,
  parentPageId: null,
  title: "Memory",
  revision: 1,
  headRevision: 1,
  body: [
    "# Memory",
    "## Section",
    "First memory paragraph.",
    "Second memory paragraph.",
    "Third memory paragraph.",
    "Fourth memory paragraph.",
  ].join("\n\n"),
  canEdit: true,
  updatedAt: E2E_NOW,
  createdAt: E2E_NOW,
};

const message = (id: string, n: number, body: string) => ({
  channelId: E2E_CHANNEL.id,
  messageId: id,
  sequence: n,
  entityVersion: 1,
  from: E2E_USER_SENDER,
  sentAt: new Date(Date.parse(E2E_NOW) + n * 1000).toISOString(),
  body,
});

const messages = [
  message("sample", 1, `Upper mark. \`page:${pageId}#${section}\` and \`page:${chipPageId}\`\n\nLower mark.`),
  {
    ...message("writing", 2, "Old draft."),
    from: {
      kind: "agent",
      identityId: "agent:codex",
      label: "codex",
      instanceId: "ins-codex",
      channelInstanceId: "1",
      instanceLabel: "codex:1",
      userId: "e2e-user",
      email: "",
    },
  },
  message("person", 3, "Old human text."),
];

const FOLD_AGENT_FROM = {
  kind: "agent" as const,
  identityId: "agent:antigravity",
  label: "antigravity",
  instanceId: "ins-8",
  channelInstanceId: "8",
  instanceLabel: "antigravity:8",
  userId: "e2e-user",
  email: "",
};

const foldHistoryMessage = (id: string, n: number, body: string) => ({
  ...message(id, n, body),
  from: FOLD_AGENT_FROM,
  position: String(n).padStart(6, "0"),
});

type FoldToggleSample = {
  missing?: boolean;
  top: number;
  proseTop: number | null;
  text: string;
  hasProse: boolean;
  spacer: number;
  capSpacer: number;
  scrollTop: number;
  scrollerWidth: number;
};

async function observeFoldToggle(page: Page, proseId: string) {
  await page.addInitScript((targetProseId: string) => {
    const samples = ((window as unknown as { foldToggleSamples: FoldToggleSample[] }).foldToggleSamples = []);
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      const toggle = document.querySelector<HTMLElement>('[data-testid="connector-calls-fold-toggle"]');
      const visible = Boolean(toggle && getComputedStyle(toggle).visibility !== "hidden" && toggle.getBoundingClientRect().height > 0);
      if (!visible) {
        if (samples.length > 0 && samples.length < 3000) {
          samples.push({ missing: true, top: Number.NaN, proseTop: null, text: "", hasProse: false, spacer: 0, capSpacer: 0, scrollTop: 0, scrollerWidth: 0 });
        }
        return;
      }
      const proseEl = document.getElementById(`message:${targetProseId}`);
      const scroller = toggle!.closest<HTMLElement>(".app-message-timeline");
      if (samples.length < 3000) {
        samples.push({
          top: toggle!.getBoundingClientRect().top,
          proseTop: proseEl?.querySelector<HTMLElement>('[data-message-row-content="true"]')?.getBoundingClientRect().top ?? null,
          text: toggle!.textContent ?? "",
          hasProse: Boolean(proseEl),
          spacer: document.querySelector('[data-testid="timeline-underfilled-top-spacer"]')?.getBoundingClientRect().height ?? 0,
          capSpacer: document.querySelector('[data-testid="timeline-cap-tail-spacer"]')?.getBoundingClientRect().height ?? 0,
          scrollTop: scroller?.scrollTop ?? 0,
          scrollerWidth: scroller?.getBoundingClientRect().width ?? 0,
        });
      }
    };
    const tick = () => {
      channel.port2.postMessage(null);
      if (samples.length < 3000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, proseId);
}

const foldHistoryPage = (messages: readonly Record<string, unknown>[], hasMore: boolean) => ({
  json: { history: { messages, hasMore, contentAuthority: { protocolVersion: 1, contentRevision: 1 } } },
});

async function setupFoldOpenSequence(
  page: Page,
  id: string,
  messageCount: number,
  responses: ReadonlyArray<{ status?: number; json: unknown }>,
  delayMs = 80,
) {
  // Independent histories reuse the same channel ID and revision. Start
  // each cold opening without the previous scenario's persisted window.
  if (page.url() !== "about:blank") {
    const origin = new URL(page.url()).origin;
    await page.goto("about:blank");
    const storage = await page.context().newCDPSession(page);
    await storage.send("Storage.clearDataForOrigin", { origin, storageTypes: "indexeddb,local_storage" });
    await storage.detach();
  }
  await routeHumanSocket(page);
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount, lastMessageSequence: messageCount, updatedAt: E2E_NOW, contentAuthority: { protocolVersion: 1, contentRevision: 1 } }],
  });
  await fixtureRule(page, {
    id,
    method: "POST",
    pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "sequence", delayMs, responses },
  });
}

async function openFoldAndReadFrames(
  page: Page,
  opts: { visibleProseId: string; callsLabel: string },
): Promise<FoldToggleSample[]> {
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await conversationOpened(page);
  await expect(page.locator(`[id="message:${opts.visibleProseId}"]`)).toBeVisible();
  await expect(page.getByText(opts.callsLabel)).toBeVisible();
  await waitForStableFrames(page);
  return page.evaluate(() => (window as unknown as { foldToggleSamples: FoldToggleSample[] }).foldToggleSamples);
}

type Mark = { x: number; y: number };
type Sample = { row: number; upper: Mark; lower: Mark; gap: number; visible: boolean; titled: boolean; loaded: boolean };
type Recorder = Window & { flowSamples: (Sample | null)[] };

async function expectStableMemoryScreen(page: Page) {
  const frames = await page.evaluate(() => (window as unknown as Recorder).flowSamples);
  expect(frames.length).toBeGreaterThan(2);
  const missing = frames.filter((f) => !f || !f.visible).length;
  expect(missing).toBe(0);
  const initial = frames[0]!;
  expect(frames.every((f) => f!.loaded && f!.titled)).toBe(true);
  expect(Math.max(...frames.map((f) => Math.abs(f!.gap - initial.gap)))).toBeLessThanOrEqual(1);
  for (const point of ["upper", "lower"] as const) {
    for (const axis of ["x", "y"] as const) {
      const maxError = Math.max(...frames.map((f) => Math.abs(f![point][axis] - initial[point][axis])));
      expect(maxError, `${point}.${axis}`).toBeLessThanOrEqual(1);
    }
  }
}

async function observe(page: Page) {
  await page.addInitScript(() => {
    const frames = ((window as unknown as Recorder).flowSamples = [] as (Sample | null)[]);
    function capture(): Sample | null {
      const root = document.getElementById("message:sample");
      const bounds = root?.closest(".app-message-timeline")?.getBoundingClientRect();
      if (!root || !bounds || getComputedStyle(root).visibility === "hidden") return null;
      const mark = (text: string) => {
        const tree = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = tree.nextNode(); n; n = tree.nextNode()) {
          const at = (n.textContent ?? "").indexOf(text);
          if (at < 0) continue;
          const range = document.createRange();
          range.setStart(n, at);
          range.setEnd(n, at + 1);
          const r = range.getBoundingClientRect();
          // The phone pane slides in horizontally. Measure text inside
          // its scrollport while still checking absolute vertical drift.
          if (r.height > 0) return { x: r.left - bounds.left, y: r.top };
        }
        return null;
      };
      const upper = mark("Upper mark.");
      const lower = mark("Lower mark.");
      if (!upper || !lower) return null;
      return {
        row: root.getBoundingClientRect().top,
        upper,
        lower,
        gap: lower.y - upper.y,
        visible: upper.y >= bounds.top && lower.y < bounds.bottom,
        titled: root.textContent?.includes("Linked Spec") ?? false,
        loaded: root.textContent?.includes("First memory paragraph.") ?? false,
      };
    }
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      const frame = capture();
      if (frames.length < 3000 && (frames.length || frame?.visible)) frames.push(frame);
    };
    const tick = () => {
      channel.port2.postMessage(null);
      if (frames.length < 3000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function waitForStableFrames(page: Page, frameCount = 5) {
  await page.evaluate(async (n) => {
    await document.fonts.ready;
    let remaining = n;
    while (remaining > 0) {
      remaining -= 1;
      await new Promise(requestAnimationFrame);
    }
  }, frameCount);
}

async function selectChannelRow(page: Page, device: "desktop" | "mobile", id: string) {
  if (device === "mobile") await page.getByRole("button", { name: "Back to channels" }).tap();
  const row = device === "mobile" ? "data-mobile-channel-row-id" : "data-channel-row-id";
  await page.locator(`[${row}="${id}"]`).click();
}

async function stubMemoryIndex(page: Page) {
  await fixtureJson(page, "memory-index", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages`, {
    pages: [{ ...record, body: undefined, accessMode: "open", position: "V" }],
  });
}

async function setupBundledChannel(
  page: Page,
  opts: {
    readonly items: readonly ReturnType<typeof message>[];
    readonly totalCount: number;
    readonly hasMore: boolean;
    readonly includeMemoryDoc?: boolean;
    readonly deferMemoryBody?: boolean;
    readonly agentMessageIds?: readonly string[];
    readonly deferOpenBundle?: boolean;
  },
) {
  const socket = await routeHumanSocket(page);
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [
      { ...E2E_CHANNEL, messageCount: opts.totalCount, lastMessageSequence: opts.totalCount, updatedAt: E2E_NOW },
    ],
  });
  if (opts.includeMemoryDoc) await stubSectionEdit(page, sectionEdit(pageId, section, record.title));
  const openPayload = {
    history: { messages: opts.items, hasMore: opts.hasMore, contentAuthority: { protocolVersion: 1, contentRevision: 1 } },
    openBundle: {
      channelId: E2E_CHANNEL.id,
      spaceId: E2E_SPACE.id,
      evaluationTraces: [],
      memoryCursorTrail: opts.includeMemoryDoc ? [sectionEdit(pageId, section, record.title)] : [],
      linkedPages: [],
      pageSummaries: {
        ...(opts.includeMemoryDoc ? { [pageId]: { pageId, title: record.title, headRevision: opts.deferMemoryBody ? 2 : 1, sections: { [section]: "Section" } } } : {}),
        [chipPageId]: { pageId: chipPageId, title: "Linked Spec", headRevision: 3 },
      },
      ...(opts.includeMemoryDoc && !opts.deferMemoryBody ? { pageDocuments: { [pageId]: record } } : {}),
      agentLaunches: { sourceMessageIds: opts.items.map((m) => m.messageId), page: { launches: [], hasMore: false } },
      pageEdits: { spaceId: E2E_SPACE.id, messageIds: [...(opts.agentMessageIds ?? [])], edits: [] },
    },
  };
  await fixtureRule(page, {
    id: "open-bundle",
    method: "POST",
    pattern: "**/api/xmatrix/channels/open",
    responder: opts.deferOpenBundle ? { kind: "deferred", json: openPayload } : { kind: "static", json: openPayload },
  });
  return socket;
}

async function openBundledMemoryFlow(
  page: Page,
  items: readonly ReturnType<typeof message>[],
  agentMessageIds?: readonly string[],
) {
  const socket = await setupBundledChannel(page, {
    items,
    totalCount: items.length,
    hasMore: false,
    includeMemoryDoc: true,
    agentMessageIds,
  });
  await stubMemoryIndex(page);
  await fixtureJson(page, "save-memory", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${pageId}`, {
    revision: 2,
    headRevision: 2,
  }, { method: "PUT" });
  const sampleItem = items.find((m) => m.messageId === "sample") ?? items[0]!;
  await fixtureJson(page, "save-flow", "**/api/xmatrix/channels/channel-general/messages/sample", {
    message: { ...sampleItem, entityVersion: 2 },
  }, { method: "PATCH" });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await conversationOpened(page);
  const block = page.locator('[id="message:sample"]');
  await expect(block.getByTestId("memory-live-window").first()).toContainText("Third memory paragraph.");
  await waitForStableFrames(page);
  return { socket, block };
}

const VIEWPORT_TARGETS = [
  { device: "desktop", context: E2E_DESKTOP_CONTEXT },
  { device: "mobile", context: E2E_MOBILE_CONTEXT },
] as const;

for (const { device, context } of VIEWPORT_TARGETS) {
  test.describe(`final-state region rendering (${device})`, () => {
    test.use(context);

    test("opening waits for a discussion link and its visible header before revealing text", async ({ page }) => {
      await observe(page);
      await installWorkspaceStubs(page, {
        spaces: [E2E_SPACE],
        channels: [{ ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1, historyHeadSequence: 1 }],
      });
      await stubMemoryIndex(page);
      await fixtureJson(page, "discussion-history", "**/api/xmatrix/channels/channel-general/history**", {
        messages: [message("sample", 1, "Upper mark.\n\nLower mark.")], hasMore: false, historyHeadSequence: 1,
      });
      const quote = "First memory paragraph.";
      const link = {
        linkId: "discussion-1", conversationId: E2E_CHANNEL.id, pageId, blockId: "", source: "manual",
        anchor: { quote, prefix: "", suffix: "", blockId: "" }, createdAt: E2E_NOW, lastSeenAt: E2E_NOW,
      };
      const reads = [
        { id: "discussion-links", pattern: "**/page-links?conversationId=channel-general**", json: { links: [link] } },
        { id: "discussion-body", pattern: `**/spaces/${E2E_SPACE.id}/pages/${pageId}`, json: { page: record } },
      ];
      for (const { id, pattern, json } of reads) {
        await fixtureRule(page, { id, pattern, responder: { kind: "deferred", json } });
      }
      await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
      for (const { id } of reads) {
        await expect.poll(async () => (await fixtureRequests(page, id)).length).toBeGreaterThan(0);
        await waitForStableFrames(page);
        expect(await page.evaluate(() => (window as unknown as Recorder).flowSamples.length), id).toBe(0);
        await releaseFixture(page, id);
      }
      await conversationOpened(page);
      await expect(page.getByTestId("flow-linked-memory-ref")).toContainText(quote);
      await waitForStableFrames(page);
      const frames = await page.evaluate(() => (window as unknown as Recorder).flowSamples);
      expect(frames.length).toBeGreaterThan(2);
      expect(frames.every((f) => f?.visible && Math.abs(f.upper.y - frames[0]!.upper.y) <= 1)).toBe(true);
    });

    for (const scenario of ["no cached bodies", "older cached bodies and newer summaries", "an outdated first body response"]) {
      const stale = scenario !== "no cached bodies";
      const outdatedRead = scenario === "an outdated first body response";
      test(`bundled /channels/open with ${scenario} reveals Memory and chip title together with <=1px drift`, async ({ page }) => {
        await observe(page);
        const socket = await setupBundledChannel(page, {
          items: messages,
          totalCount: messages.length,
          hasMore: false,
          includeMemoryDoc: true,
          deferMemoryBody: stale,
          agentMessageIds: ["writing"],
          deferOpenBundle: true,
        });
        await stubMemoryIndex(page);
        await fixtureRule(page, {
          id: "chip-full-read",
          pattern: `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${chipPageId}**`,
          responder: { kind: "static", json: { page: { ...record, pageId: chipPageId, title: "Linked Spec", headRevision: 3 } } },
        });

        if (stale) {
          const fresh = { page: { ...record, revision: 2, headRevision: 2 } };
          await fixtureRule(page, {
            id: "current-memory-body",
            pattern: `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${pageId}`,
            responder: outdatedRead ? {
              kind: "sequence",
              delayMs: 120,
              responses: [{ json: { page: { ...record, body: "Late r1" } } }, { json: fresh }],
            } : { kind: "deferred", json: fresh },
          });
        }
        await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
        await expect.poll(async () => (await fixtureRequests(page, "open-bundle")).length).toBeGreaterThan(0);
        if (stale) {
          await expect.poll(() => socket.connections()).toBeGreaterThan(0);
          socket.send({
            type: "channel_open_bundle", channelId: "channel-other", spaceId: E2E_SPACE.id,
            pageDocuments: {
              [chipPageId]: { ...record, pageId: chipPageId, title: "Old Spec", headRevision: 2 },
              [pageId]: { ...record, body: record.body.replace("First memory paragraph.", "Obsolete paragraph.") },
            },
          });
        }
        await waitForStableFrames(page);
        // Before releasing the batched open response, zero partial prose frames may paint.
        expect(await page.evaluate(() => (window as unknown as Recorder).flowSamples.length)).toBe(0);
        await releaseFixture(page, "open-bundle");
        if (stale && !outdatedRead) {
          await expect.poll(async () => (await fixtureRequests(page, "current-memory-body")).length).toBeGreaterThan(0);
          await waitForStableFrames(page);
          expect(await page.evaluate(() => (window as unknown as Recorder).flowSamples.length)).toBe(0);
          await releaseFixture(page, "current-memory-body");
        }

        await conversationOpened(page);
        const block = page.locator('[id="message:sample"]');
        await expect(block).toContainText("First memory paragraph.");
        await expect(block).toContainText("Linked Spec");
        if (stale) await expect(block).not.toContainText("Obsolete paragraph.");
        await waitForStableFrames(page);

        // Plain chip rendered from lightweight summary without fetching full page body.
        expect((await fixtureRequests(page, "chip-full-read")).length).toBe(0);

        await expectStableMemoryScreen(page);
        if (stale) {
          expect((await fixtureRequests(page, "current-memory-body")).length).toBe(outdatedRead ? 2 : 1);
          // A later prefetch has metadata alone. It must not pull the
          // already-visible body off screen while its successor is absent.
          socket.send({
            type: "channel_open_bundle", channelId: "channel-other", spaceId: E2E_SPACE.id,
            pageSummaries: {
              [pageId]: { pageId, title: "Newer Memory", headRevision: 3 },
              [chipPageId]: { pageId: chipPageId, title: "Later title", headRevision: 4 },
            },
          });
          await waitForStableFrames(page, 12);
          await expectStableMemoryScreen(page);
        }
      });
    }

    for (const pending of ["warm page", "edit trail", "chip title"] as const) {
      test(`opening with a late ${pending} keeps visible Memory and surrounding prose together`, async ({ page }) => {
        await observe(page);
        const warm = pending === "warm page";
        await installWorkspaceStubs(page, {
          spaces: [E2E_SPACE],
          channels: [{ ...E2E_CHANNEL, messageCount: messages.length, historyHeadSequence: messages.length, updatedAt: E2E_NOW }],
        });
        await fixtureJson(page, "memory-history", "**/api/xmatrix/channels/channel-general/history**", {
          messages, hasMore: false, historyHeadSequence: messages.length,
        });
        await stubMemoryIndex(page);
        for (const [id, pattern, json] of [
          ["edit trail", "**/api/xmatrix/channels/channel-general/memory-cursor-trail**",
            { spaceId: E2E_SPACE.id, entries: [sectionEdit(pageId, section, record.title)] }],
          ["warm page", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${pageId}**`, { page: record }],
          ["chip title", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${chipPageId}**`,
            { page: { ...record, pageId: chipPageId, title: "Linked Spec" } }],
        ] as const) {
          await fixtureRule(page, { id, pattern, responder: { kind: pending === id ? "deferred" : "static", json } });
        }
        const path = "/app/personal-sspaceperso/channels";
        await page.goto(warm ? path : `${path}/general-cchannelgen`, { waitUntil: "domcontentloaded" });
        if (warm) {
          await expect.poll(async () => (await fixtureRequests(page, "memory-history")).length).toBeGreaterThan(0);
          await waitForStableFrames(page);
          const row = device === "mobile" ? "data-mobile-channel-row-id" : "data-channel-row-id";
          await page.locator(`[${row}="channel-general"]`).click();
        }
        await expect.poll(async () => (await fixtureRequests(page, pending)).length).toBeGreaterThan(0);
        await waitForStableFrames(page);
        const earlyFrames = await page.evaluate(() => (window as unknown as Recorder).flowSamples.length);
        await releaseFixture(page, pending);
        const block = page.locator('[id="message:sample"]');
        await expect(block).toContainText("First memory paragraph.");
        await conversationOpened(page);
        await waitForStableFrames(page);
        expect(earlyFrames).toBe(0);
        await expectStableMemoryScreen(page);
      });
    }

    test("an offscreen Memory read does not delay the newest screen", async ({ page }) => {
      const newest = message("newest", 2, "Visible tail. ".repeat(800));
      await installWorkspaceStubs(page, {
        spaces: [E2E_SPACE],
        channels: [{ ...E2E_CHANNEL, messageCount: 2, historyHeadSequence: 2, updatedAt: E2E_NOW }],
      });
      await stubSectionEdit(page, sectionEdit(pageId, section, record.title));
      await fixtureJson(page, "visible-tail", "**/api/xmatrix/channels/channel-general/history**", {
        messages: [message("older", 1, `page:${pageId}#${section}`), newest], hasMore: false, historyHeadSequence: 2,
      });
      await fixtureRule(page, {
        id: "offscreen",
        pattern: `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${pageId}**`,
        responder: { kind: "deferred", json: { page: record } },
      });
      await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
      await expect.poll(async () => (await fixtureRequests(page, "offscreen")).length).toBeGreaterThan(0);
      const row = page.locator('[id="message:newest"]');
      await expect(row).toBeInViewport();
      await expect(row).toBeVisible();
      await conversationOpened(page);
      await releaseFixture(page, "offscreen");
      await waitForStableFrames(page);
      await expect(row).toBeInViewport();
    });

    test("switching away from an unresolved section and returning after it fails to load preserves the right Flow", async ({ page }) => {
      const other = { ...E2E_CHANNEL, id: "channel-quiet", name: "quiet", messageCount: 1, updatedAt: E2E_NOW };
      await installWorkspaceStubs(page, {
        spaces: [E2E_SPACE],
        channels: [{ ...E2E_CHANNEL, messageCount: 1, updatedAt: E2E_NOW }, other],
      });
      const source = message("sample", 1, `Start of document. page:${pageId}#${section}`);
      await fixtureJson(page, "with-section", "**/api/xmatrix/channels/channel-general/history**", {
        messages: [source], hasMore: false,
      });
      await fixtureJson(page, "quiet", "**/api/xmatrix/channels/channel-quiet/history**", {
        messages: [{ ...message("quiet", 1, "Quiet conversation."), channelId: other.id }], hasMore: false,
      });
      await fixtureRule(page, {
        id: "unavailable",
        pattern: `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${pageId}**`,
        responder: { kind: "deferred", status: 404, json: { error: "Not found" } },
      });
      await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
      await expect.poll(async () => (await fixtureRequests(page, "unavailable")).length).toBeGreaterThan(0);
      await selectChannelRow(page, device, other.id);
      const quiet = page.locator('[id="message:quiet"]');
      await expect(quiet).toBeVisible();
      await releaseFixture(page, "unavailable");
      await waitForStableFrames(page);
      await expect(quiet).toBeVisible();
      const first = page.locator('[id="message:sample"]');
      await expect(first).toHaveCount(0);
      await selectChannelRow(page, device, E2E_CHANNEL.id);
      await expect(first).toBeVisible();
      await conversationOpened(page);
      await expect(first).toContainText("Start of document.");
      await expect(quiet).toHaveCount(0);
    });

    for (const writer of ["none", "AI", "human", "click", ...(device === "mobile" ? ["touch"] : [])] as const) {
      for (const mode of ["early", "late"] as const) {
        test(`fallback history hydration (${mode} Memory / ${writer}) reveals final layout once and locks click/touch caret`, async ({ page }) => {
          await observe(page);
          const socket = await routeHumanSocket(page);
          await installWorkspaceStubs(page, {
            spaces: [E2E_SPACE],
            channels: [
              { ...E2E_CHANNEL, messageCount: messages.length, lastMessageSequence: messages.length, updatedAt: E2E_NOW },
            ],
          });
          await stubSectionEdit(page, sectionEdit(pageId, section, record.title));
          await fixtureJson(page, "reading-history", "**/api/xmatrix/channels/channel-general/history**", {
            messages,
            hasMore: false,
          });
          await stubMemoryIndex(page);
          await fixtureRule(page, {
            id: "memory",
            pattern: `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${pageId}**`,
            responder: mode === "early" ? { kind: "static", json: { page: record } } : { kind: "deferred", json: { page: record } },
          });
          await fixtureRule(page, {
            id: "chip-page",
            pattern: `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${chipPageId}**`,
            responder: { kind: "static", json: { page: { ...record, pageId: chipPageId, title: "Linked Spec", headRevision: 3 } } },
          });
          await fixtureJson(page, "save-memory", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${pageId}`, {
            revision: 2,
            headRevision: 2,
          }, { method: "PUT" });
          await fixtureJson(page, "save-flow", "**/api/xmatrix/channels/channel-general/messages/sample", {
            message: { ...messages[0], entityVersion: 2 },
          }, { method: "PATCH" });

          await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
          await expect.poll(async () => (await fixtureRequests(page, "memory")).length).toBeGreaterThan(0);

          if (mode === "late") {
            // While layout-affecting Memory slice is still pending, do not paint half-baked prose!
            await waitForStableFrames(page);
            const preReleaseFrames = await page.evaluate(() => (window as unknown as Recorder).flowSamples.length);
            expect(preReleaseFrames).toBe(0);
            await releaseFixture(page, "memory");
          }

          const block = page.locator('[id="message:sample"]');
          await expect(block.getByTestId("memory-live-window").first()).toContainText("First memory paragraph.");
          await conversationOpened(page);
          await waitForStableFrames(page);
          await expect.poll(() => socket.connections()).toBeGreaterThan(0);

          if (writer === "AI") {
            socket.send({
              type: "channel_block_state",
              blockId: "writing",
              channelId: E2E_CHANNEL.id,
              entityVersion: 1,
              liveRev: 1,
              status: "streaming",
              body: "Live AI draft.",
            });
            await expect(page.locator('[id="message:writing"]')).toContainText("Live AI draft.");
            await waitForStableFrames(page);
          } else if (writer === "human") {
            socket.send({
              type: "channel_message_updated",
              channelId: E2E_CHANNEL.id,
              message: {
                ...messages[2],
                entityVersion: 2,
                body: "New human text.",
                editedAt: new Date(Date.parse(E2E_NOW) + 9000).toISOString(),
              },
            });
            await expect(page.locator('[id="message:person"]')).toContainText("New human text.");
            await waitForStableFrames(page);
          }

          if (writer === "click" || writer === "touch") {
            const point = await block.evaluate((root) => {
              const tree = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
              for (let node = tree.nextNode(); node; node = tree.nextNode()) {
                const offset = node.textContent?.indexOf("Lower mark.") ?? -1;
                if (offset === -1) continue;
                const range = document.createRange();
                range.setStart(node, offset + 6);
                range.setEnd(node, offset + 7);
                const box = range.getBoundingClientRect();
                return { x: box.x + box.width * 0.2, y: box.y + box.height * 0.5 };
              }
              throw new Error("Missing target word");
            });
            if (writer === "touch") {
              const touch = await page.context().newCDPSession(page);
              await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
              await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
              await touch.detach();
            } else {
              await page.mouse.move(point.x, point.y);
              await page.mouse.down();
              await page.mouse.up();
            }
            await waitForStableFrames(page);
            const live = block.locator('[data-live-block-editor="edit"]');
            await expect(live.first()).toBeVisible();
            await page.keyboard.insertText("X");
            await waitForStableFrames(page);
            const caret = await page.evaluate(() => {
              const node = window.getSelection()?.anchorNode;
              const el = node instanceof Element ? node : node?.parentElement;
              return {
                paragraph: el?.closest("p")?.textContent,
                insideMemory: Boolean(el?.closest('[data-testid="memory-live-window"]')),
                editor: Boolean(el?.closest('[data-live-block-editor="edit"]')),
              };
            });
            await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
            await waitForStableFrames(page);
            const pageWrites = await fixtureRequestBodies(page, "save-memory");
            expect(pageWrites, "Editing Flow text must never submit a Memory write").toEqual([]);
            expect(caret).toEqual({ paragraph: "Lower Xmark.", insideMemory: false, editor: true });
            return;
          }

          const frames = await page.evaluate(() => (window as unknown as Recorder).flowSamples);
          const missing = frames.filter((f) => !f || !f.visible).length;
          expect(missing).toBe(0);
          expect(frames.length).toBeGreaterThan(2);
          const initial = frames[0]!;
          expect(frames.every((f) => f!.loaded)).toBe(true);
          expect(Math.max(...frames.map((f) => Math.abs(f!.gap - initial.gap)))).toBeLessThanOrEqual(1);
          for (const point of ["upper", "lower"] as const) {
            for (const axis of ["x", "y"] as const) {
              const maxError = Math.max(...frames.map((f) => Math.abs(f![point][axis] - initial[point][axis])));
              expect(maxError, `${point}.${axis}`).toBeLessThanOrEqual(1);
            }
          }
        });
      }
    }

    test("underfilled hasMore tail waits for both older history and a delayed chip title before revealing the completed Flow", async ({ page }) => {
      const socket = await routeHumanSocket(page);
      await installWorkspaceStubs(page, {
        spaces: [E2E_SPACE],
        channels: [
          { ...E2E_CHANNEL, messageCount: 15, lastMessageSequence: 15, updatedAt: E2E_NOW, contentAuthority: { protocolVersion: 1, contentRevision: 1 } },
        ],
      });
      const withPos = (id: string, n: number, body: string) => ({
        ...message(id, n, body),
        position: String(n).padStart(6, "0"),
      });
      const tailMessages = [
        withPos("sample", 14, `Upper mark. \`page:${chipPageId}\`\n\nLower mark.`),
        { ...withPos("tail-end", 15, "Short reply."), from: messages[1]!.from },
      ];
      const olderMessages = [
        {
          ...withPos("older-1", 11, "First post with an image."),
          attachments: [{
            id: "photo", kind: "image", name: "photo.svg", mimeType: "image/svg+xml", size: 128,
            dataUrl: `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="teal"/></svg>').toString("base64")}`,
          }],
        },
        withPos("older-2", 12, "Earlier context line two."),
        withPos("older-3", 13, "Earlier context line three."),
      ];
      await fixtureJson(page, "memory-index", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages`, {
        pages: [{ ...record, pageId: chipPageId, title: "Linked Spec", headRevision: 3, body: undefined, accessMode: "open", position: "V" }],
      });
      await fixtureRule(page, {
        id: "chip-page",
        pattern: `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${chipPageId}**`,
        responder: { kind: "deferred", json: {
          page: { ...record, pageId: chipPageId, title: "Linked Spec", headRevision: 3 },
        } },
      });
      await fixtureJson(page, "initial-tail", "**/api/xmatrix/channels/channel-general/history**", {
        messages: tailMessages,
        hasMore: true,
        contentAuthority: { protocolVersion: 1, contentRevision: 1 },
      });
      await fixtureRule(page, {
        id: "older-shard",
        pattern: /\/api\/xmatrix\/channels\/channel-general\/history\?.*beforePosition=/u,
        responder: {
          kind: "deferred",
          json: { messages: olderMessages, hasMore: false, contentAuthority: { protocolVersion: 1, contentRevision: 1 } },
        },
      });

      await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
      // While the older history shard is still in flight and the tail is shorter
      // than a viewport, the Flow must immediately request older history and hold
      // behind the skeleton rather than painting a half-blank viewport.
      await expect.poll(async () => (await fixtureRequests(page, "older-shard")).length).toBeGreaterThan(0);
      await waitForStableFrames(page);

      const block = page.locator('[id="message:sample"]');
      await expect(page.getByTestId("timeline-underfilled-top-spacer")).toHaveCount(0);
      await expect(block).toBeHidden();

      // Resizing while waiting must still never paint a partial half-screen or blank top spacer.
      const timeline = page.locator(".app-message-timeline");
      await page.setViewportSize({ ...context.viewport, height: context.viewport.height - 120 });
      await waitForStableFrames(page);
      await expect(page.getByTestId("timeline-underfilled-top-spacer")).toHaveCount(0);
      await expect(block).toBeHidden();

      // Completing history cannot unmask rows while the visible title can still reflow them.
      await releaseFixture(page, "older-shard");
      const first = page.locator('[id="message:older-1"]');
      await expect(first).toBeAttached();
      await waitForStableFrames(page, 6);
      await expect(first).toBeHidden();
      await expect(block).toBeHidden();
      await releaseFixture(page, "chip-page");
      await expect(first.locator("img").first()).toBeVisible();
      await expect(block).toContainText("Linked Spec");
      await expect(block).toBeVisible();
      await conversationOpened(page);
      await waitForStableFrames(page);
      await expect(page.getByTestId("timeline-underfilled-top-spacer")).toHaveCount(0);
      // Both layouts use a 24px document inset. Measure the actual row so a
      // stale virtual offset also fails.
      const firstOffset = () => first.evaluate((row) =>
        row.getBoundingClientRect().top - row.closest(".app-message-timeline")!.getBoundingClientRect().top);
      expect(await firstOffset()).toBeCloseTo(24, 0);

      await expect.poll(() => socket.connections()).toBeGreaterThan(0);
      socket.send({
        type: "channel_block_state", channelId: E2E_CHANNEL.id, blockId: "tail-end",
        entityVersion: 1, liveRev: 1, status: "streaming", body: "A longer reply. ".repeat(400),
      });
      await expect(page.locator('[id="message:tail-end"]')).toContainText("A longer reply.");
      await waitForStableFrames(page);
      expect(await timeline.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
      await timeline.evaluate((el) => { el.scrollTop = 0; });
      await waitForStableFrames(page);
      expect(await firstOffset()).toBeCloseTo(24, 0);
    });

    const buildOverCapMultiAuthorPages = () => {
      const otherAgentFrom = { ...FOLD_AGENT_FROM, identityId: "agent:codex", label: "codex", instanceId: "ins-2", channelInstanceId: "2", instanceLabel: "codex:2" };
      const first100Calls = [
        ...Array.from({ length: 99 }, (_, idx) =>
          foldHistoryMessage(`call-${idx + 6}`, 15 + idx, `@cloudflare:query_database:acct-123/demo-db SELECT ${idx + 6}`)),
        { ...foldHistoryMessage("call-b-1", 114, "@sentry:list_issues:acme/service"), from: otherAgentFrom },
      ];
      const olderProseAnd5Calls = [
        ...Array.from({ length: 9 }, (_, idx) => foldHistoryMessage(
          `prose-${idx + 1}`, idx + 1,
          `### Health Report #${idx + 1}\n\nVerified service health, error rates, and database latencies across regions.`,
        )),
        ...Array.from({ length: 5 }, (_, idx) =>
          foldHistoryMessage(`call-${idx + 1}`, 10 + idx, `@cloudflare:query_database:acct-123/demo-db SELECT ${idx + 1}`)),
      ];
      return { first100Calls, olderProseAnd5Calls };
    };

    test("fold-only opening past >100 consecutive calls (single and multi-author) holds skeleton until prose arrives on Frame 0", async ({ page }) => {
      await observeFoldToggle(page, "prose-9");
      const { first100Calls, olderProseAnd5Calls } = buildOverCapMultiAuthorPages();
      await setupFoldOpenSequence(page, "over-cap-fold-open", 114, [
        foldHistoryPage(first100Calls, true),
        foldHistoryPage(olderProseAnd5Calls, false),
      ], 120);

      const samples = await openFoldAndReadFrames(page, { visibleProseId: "prose-9", callsLabel: "104 calls" });
      const bodies = await fixtureRequestBodies(page, "over-cap-fold-open");
      expect(bodies.length).toBeGreaterThanOrEqual(2);
      expect((bodies[1] as { beforePosition?: string } | undefined)?.beforePosition).toBe("000015");
      expect(samples.length).toBeGreaterThan(2);
      // Frame 0 MUST already carry prose + full 104-call count together (never `99 calls` + standalone call B above a blank void).
      expect(samples[0]?.hasProse).toBe(true);
      expect(samples[0]?.text).toContain("104 calls");
      expect(samples[0]?.spacer).toBe(0);
      expect(samples.every((s) => !s.missing)).toBe(true);
      expect(Math.max(...samples.map((s) => Math.abs(s.scrollerWidth - samples[0]!.scrollerWidth)))).toBeLessThanOrEqual(1);
      expect(Math.max(...samples.map((s) => Math.abs(s.top - samples[0]!.top)))).toBeLessThanOrEqual(1);
    });

    if (device === "desktop") {
      test("desktop right details rail delayed mount after Frame 0 keeps scroller width and fold anchor stationary", async ({ page }) => {
        await page.addInitScript(() => {
          const nativeMatchMedia = window.matchMedia.bind(window);
          const delayedListeners = new Set<(event: MediaQueryListEvent) => void>();
          let released = false;
          (window as unknown as { __releaseDesktopDetailsRailMatch?: () => void }).__releaseDesktopDetailsRailMatch = () => {
            if (released) return;
            released = true;
            const event = { matches: true, media: "(min-width: 1280px)" } as MediaQueryListEvent;
            for (const fn of delayedListeners) fn(event);
          };
          window.matchMedia = (query: string) => {
            const real = nativeMatchMedia(query);
            if (query !== "(min-width: 1280px)") return real;
            return {
              media: real.media,
              get matches() { return released ? real.matches : false; },
              onchange: null,
              addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
                if (typeof listener === "function") delayedListeners.add(listener as (event: MediaQueryListEvent) => void);
              },
              removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
                if (typeof listener === "function") delayedListeners.delete(listener as (event: MediaQueryListEvent) => void);
              },
              addListener: () => {},
              removeListener: () => {},
              dispatchEvent: () => true,
            } as unknown as MediaQueryList;
          };
        });
        await observeFoldToggle(page, "prose-9");
        const { first100Calls, olderProseAnd5Calls } = buildOverCapMultiAuthorPages();
        await setupFoldOpenSequence(page, "delayed-rail-open", 114, [
          foldHistoryPage(first100Calls, true),
          foldHistoryPage(olderProseAnd5Calls, false),
        ], 60);

        await openFoldAndReadFrames(page, { visibleProseId: "prose-9", callsLabel: "104 calls" });
        await expect(page.getByTestId("desktop-details-rail-placeholder")).toBeVisible();
        await page.evaluate(() => (window as unknown as { __releaseDesktopDetailsRailMatch?: () => void }).__releaseDesktopDetailsRailMatch?.());
        await expect(page.getByTestId("desktop-details-rail-placeholder")).toHaveCount(0);
        await expect(page.locator('[data-details-drawer="docked"]')).toBeVisible();
        await waitForStableFrames(page);

        const samples = await page.evaluate(() => (window as unknown as { foldToggleSamples: FoldToggleSample[] }).foldToggleSamples);
        expect(samples.length).toBeGreaterThan(2);
        expect(samples.every((s) => !s.missing)).toBe(true);
        expect(Math.max(...samples.map((s) => Math.abs(s.scrollerWidth - samples[0]!.scrollerWidth)))).toBeLessThanOrEqual(1);
        expect(Math.max(...samples.map((s) => Math.abs(s.top - samples[0]!.top)))).toBeLessThanOrEqual(1);
      });
    }

    test("fold-expanded initial open renders prose and trailing connector fold together on Frame 0 with zero top spacer", async ({ page }) => {
      await observeFoldToggle(page, "prose-9");
      const expandedMessages = [
        ...Array.from({ length: 9 }, (_, idx) => foldHistoryMessage(
          `prose-${idx + 1}`,
          idx + 1,
          [
            `### Health Check #${idx + 1}`,
            `Verified service latency, error budget, and database query plans across all regions with zero regressions.`,
            `All automated smoke checks passed cleanly after the latest rollout.`,
          ].join("\n\n"),
        )),
        ...Array.from({ length: 37 }, (_, idx) => foldHistoryMessage(
          `call-${idx + 1}`, 10 + idx, `@cloudflare:query_database:acct-123/demo-db SELECT ${idx + 1}`,
        )),
      ];
      await setupFoldOpenSequence(page, "connector-fold-expanded-open", 46, [
        foldHistoryPage(expandedMessages, true),
      ], 80);

      const firstFrames = await openFoldAndReadFrames(page, { visibleProseId: "prose-9", callsLabel: "37 calls" });
      expect(firstFrames.length).toBeGreaterThan(0);
      expect(firstFrames[0]?.hasProse).toBe(true);
      expect(firstFrames[0]?.text).toContain("37 calls");
      expect(firstFrames[0]?.spacer).toBe(0);
      expect(Math.max(...firstFrames.map((s) => Math.abs(s.top - firstFrames[0]!.top)))).toBeLessThanOrEqual(1);
      const openBodies = await fixtureRequestBodies(page, "connector-fold-expanded-open");
      expect(openBodies.filter((body) => !(body as { beforePosition?: string } | null)?.beforePosition).length).toBe(1);
    });

    test("under-filled short prose before trailing connector fold absorbs same-author continuation flip with <=1px per-frame drift", async ({ page }) => {
      await observeFoldToggle(page, "prose-25");
      const initialPage = [
        ...Array.from({ length: 9 }, (_, idx) => foldHistoryMessage(`prose-${idx + 25}`, idx + 25, `Short prose ${idx + 25}.`)),
        ...Array.from({ length: 37 }, (_, idx) => foldHistoryMessage(
          `call-${idx + 1}`, 34 + idx, `@cloudflare:query_database:acct-123/demo-db SELECT ${idx + 1}`,
        )),
      ];
      const olderPage1 = Array.from({ length: 4 }, (_, idx) => foldHistoryMessage(`prose-${idx + 21}`, idx + 21, `Short prose ${idx + 21}.`));
      const olderPage2 = Array.from({ length: 20 }, (_, idx) => foldHistoryMessage(
        `prose-${idx + 1}`, idx + 1, `### Earlier section ${idx + 1}\n\nAdditional context paragraph ${idx + 1} filling above the viewport.`,
      ));
      await setupFoldOpenSequence(page, "short-prose-open", 70, [
        foldHistoryPage(initialPage, true),
        foldHistoryPage(olderPage1, true),
        foldHistoryPage(olderPage2, false),
      ], 120);

      const frames = await openFoldAndReadFrames(page, { visibleProseId: "prose-24", callsLabel: "37 calls" });
      expect(frames.length).toBeGreaterThan(2);
      const initialTop = frames[0]!.top;
      const initialProseTop = frames[0]!.proseTop!;
      expect(frames.every((f) => !f.missing)).toBe(true);
      expect(Math.max(...frames.map((f) => Math.abs(f.top - initialTop))), `first=${JSON.stringify(frames.slice(0, 4))} last=${JSON.stringify(frames.at(-1))}`).toBeLessThanOrEqual(1);
      expect(Math.max(...frames.filter((f) => f.proseTop !== null).map((f) => Math.abs(f.proseTop! - initialProseTop)))).toBeLessThanOrEqual(1);
    });

    function assertWholeBlockFoldFrames(frames: readonly FoldToggleSample[], label: string) {
      expect(frames.length).toBeGreaterThan(2);
      expect(frames[0]!.hasProse, `${label} first=${JSON.stringify(frames.slice(0, 4))} last=${JSON.stringify(frames.at(-1))}`).toBe(true);
      expect(frames[0]!.spacer).toBe(0);
      expect(frames[0]!.capSpacer).toBe(0);
      expect(frames.every((f) => !f.missing)).toBe(true);
      expect(Math.max(...frames.map((f) => Math.abs(f.top - frames[0]!.top)))).toBeLessThanOrEqual(1);
      expect(Math.max(...frames.filter((f) => f.proseTop !== null).map((f) => Math.abs(f.proseTop! - frames[0]!.proseTop!)))).toBeLessThanOrEqual(1);
    }

    function buildShortFoldScenarioPages(firstPageProse: number, callCount: number, channelId = E2E_CHANNEL.id) {
      const totalProse = 13;
      const remainingProse = totalProse - firstPageProse;
      const firstPage = [
        ...Array.from({ length: firstPageProse }, (_, idx) => ({
          ...foldHistoryMessage(`prose-${remainingProse + idx + 1}`, remainingProse + idx + 1, `Short prose ${remainingProse + idx + 1}.`),
          channelId,
        })),
        ...Array.from({ length: callCount }, (_, idx) => ({
          ...foldHistoryMessage(`call-${idx + 1}`, totalProse + idx + 1, `@cloudflare:query_database:acct-123/demo-db SELECT ${idx + 1}`),
          channelId,
        })),
      ];
      const remainingPage = Array.from({ length: remainingProse }, (_, idx) => ({
        ...foldHistoryMessage(`prose-${idx + 1}`, idx + 1, `Short prose ${idx + 1}.`),
        channelId,
      }));
      return { totalCount: totalProse + callCount, firstPage, remainingPage };
    }

    test("short folded channels across the 100-row Hub scan cap (87, 88, 91, 99, and 100 calls) reveal whole-block at channel start with 0px shift", async ({ page }) => {
      await observeFoldToggle(page, "prose-1");
      for (const scenario of [
        { id: "short-cap-87", firstPageProse: 13, callCount: 87 },
        { id: "short-cap-88", firstPageProse: 12, callCount: 88 },
        { id: "short-cap-91", firstPageProse: 9, callCount: 91 },
        { id: "short-cap-99", firstPageProse: 1, callCount: 99 },
        { id: "short-cap-100", firstPageProse: 0, callCount: 100 },
      ]) {
        const { totalCount, firstPage, remainingPage } = buildShortFoldScenarioPages(scenario.firstPageProse, scenario.callCount);
        const pages = remainingPage.length > 0
          ? [foldHistoryPage(firstPage, true), foldHistoryPage(remainingPage, false)]
          : [foldHistoryPage(firstPage, false)];
        await setupFoldOpenSequence(page, scenario.id, totalCount, pages, 120);
        const frames = await openFoldAndReadFrames(page, { visibleProseId: "prose-1", callsLabel: `${scenario.callCount} calls` });
        assertWholeBlockFoldFrames(frames, scenario.id);
      }
    });

    test("prewarmed switch into short folded channels (88, 91, 99, and 100 calls) holds until older prose completes with <=1px drift", async ({ page }) => {
      await observeFoldToggle(page, "prose-1");
      for (const scenario of [
        { id: "warm-cap-88", firstPageProse: 12, callCount: 88, deferTail: false as false | "handover" | "post-open", olderDelayMs: 350, tailContentRevision: 1, olderContentRevision: 1 as number | undefined },
        { id: "warm-cap-91", firstPageProse: 9, callCount: 91, deferTail: false as false | "handover" | "post-open", olderDelayMs: 350, tailContentRevision: 1, olderContentRevision: 1 as number | undefined },
        { id: "warm-cap-99", firstPageProse: 1, callCount: 99, deferTail: false as false | "handover" | "post-open", olderDelayMs: 350, tailContentRevision: 1, olderContentRevision: 1 as number | undefined },
        { id: "warm-cap-99-mid-tail", firstPageProse: 1, callCount: 99, deferTail: "handover" as false | "handover" | "post-open", olderDelayMs: 100, tailContentRevision: 1, olderContentRevision: 1 as number | undefined },
        { id: "warm-cap-99-late-tail", firstPageProse: 1, callCount: 99, deferTail: "post-open" as false | "handover" | "post-open", olderDelayMs: 100, tailContentRevision: 1, olderContentRevision: 1 as number | undefined },
        { id: "warm-cap-99-older-no-rev", firstPageProse: 1, callCount: 99, deferTail: "post-open" as false | "handover" | "post-open", olderDelayMs: 100, tailContentRevision: 1, olderContentRevision: undefined as number | undefined },
        { id: "warm-cap-99-rev-bump-450", firstPageProse: 1, callCount: 99, deferTail: "handover" as false | "handover" | "post-open", olderDelayMs: 100, tailContentRevision: 2, olderContentRevision: 1 as number | undefined },
        { id: "warm-cap-99-rev-bump-900", firstPageProse: 1, callCount: 99, deferTail: "post-open" as false | "handover" | "post-open", olderDelayMs: 100, tailContentRevision: 2, olderContentRevision: 1 as number | undefined },
        { id: "warm-cap-100", firstPageProse: 0, callCount: 100, deferTail: false as false | "handover" | "post-open", olderDelayMs: 350, tailContentRevision: 1, olderContentRevision: 1 as number | undefined },
      ]) {
        const channelId = `channel-${scenario.id}`;
        const channelName = `health-${scenario.callCount}`;
        const { totalCount, firstPage, remainingPage } = buildShortFoldScenarioPages(
          scenario.firstPageProse,
          scenario.callCount,
          channelId,
        );
        const healthChannel = {
          ...E2E_CHANNEL,
          id: channelId,
          name: channelName,
          messageCount: totalCount,
          lastMessageSequence: totalCount,
          historyHeadSequence: totalCount,
          updatedAt: E2E_NOW,
          contentAuthority: { protocolVersion: 1, contentRevision: 1 },
        };
        await installWorkspaceStubs(page, {
          spaces: [E2E_SPACE],
          channels: [
            { ...E2E_CHANNEL, id: "channel-general", name: "general", messageCount: 1, lastMessageSequence: 1, historyHeadSequence: 1, updatedAt: E2E_NOW },
            healthChannel,
            { ...E2E_CHANNEL, id: "channel-extra", name: "extra", messageCount: 1, lastMessageSequence: 1, historyHeadSequence: 1, updatedAt: E2E_NOW },
          ],
        });
        await fixtureJson(page, `${scenario.id}-general`, "**/api/xmatrix/channels/channel-general/history**", {
          messages: [foldHistoryMessage("seed-1", 1, "Initial channel prose.")],
          hasMore: false,
          historyHeadSequence: 1,
        });
        await fixtureJson(page, `${scenario.id}-tails`, "**/api/xmatrix/channels/tails", {
          tails: [
            {
              channelId,
              messages: firstPage,
              hasMore: true,
              historyHeadSequence: totalCount,
              contentAuthority: { protocolVersion: 1, contentRevision: 1 },
            },
            {
              channelId: "channel-extra",
              messages: [{ ...foldHistoryMessage("extra-1", 1, "Extra channel prose."), channelId: "channel-extra" }],
              hasMore: false,
              historyHeadSequence: 1,
              contentAuthority: { protocolVersion: 1, contentRevision: 1 },
            },
          ],
        }, { method: "POST" });
        const tailMessages = scenario.tailContentRevision > 1
          ? firstPage.map((msg) => (
              msg.messageId === "prose-13"
                ? { ...msg, body: "Short prose 13 updated.", entityVersion: 2, editedAt: new Date(Date.parse(E2E_NOW) + 5_000).toISOString() }
                : msg
            ))
          : firstPage;
        const tailJson = {
          messages: tailMessages,
          hasMore: true,
          historyHeadSequence: totalCount,
          contentAuthority: { protocolVersion: 1, contentRevision: scenario.tailContentRevision },
        };
        await fixtureRule(page, {
          id: `${scenario.id}-health-tail`,
          pattern: `**/api/xmatrix/channels/${channelId}/history**`,
          responder: scenario.deferTail
            ? { kind: "deferred", json: tailJson }
            : { kind: "static", delayMs: 40, json: tailJson },
        });
        await fixtureRule(page, {
          id: `${scenario.id}-health-older`,
          pattern: new RegExp(`/api/xmatrix/channels/${channelId}/history\\?.*(?:beforePosition|beforeSequence)=`, "u"),
          responder: {
            kind: "sequence",
            delayMs: scenario.olderDelayMs,
            responses: [scenario.olderContentRevision, scenario.tailContentRevision].map(revision => ({
              json: {
                messages: revision === 2
                  ? remainingPage.map(row => row.messageId === "prose-3"
                    ? { ...row, body: "Short prose 3 updated.", entityVersion: 2 } : row)
                  : remainingPage,
                hasMore: false,
                historyHeadSequence: totalCount,
                ...(revision !== undefined ? { contentAuthority: { protocolVersion: 1, contentRevision: revision } } : {}),
              },
            })),
          },
        });
        await fixtureRule(page, {
          id: `${scenario.id}-health-start-check`,
          pattern: new RegExp(`/api/xmatrix/channels/${channelId}/history\\?.*beforeMessageId=prose-1(?:&|$)`, "u"),
          responder: {
            kind: "static",
            delayMs: scenario.olderDelayMs,
            json: {
              messages: [],
              hasMore: false,
              historyHeadSequence: totalCount,
              contentAuthority: { protocolVersion: 1, contentRevision: scenario.tailContentRevision },
            },
          },
        });
        if (device === "desktop") {
          await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
          await expect(page.locator('[id="message:seed-1"]')).toBeVisible();
          await conversationOpened(page);
          await expect.poll(async () => (await fixtureRequests(page, `${scenario.id}-tails`)).length).toBeGreaterThan(0);
          await page.evaluate(() => { (window as unknown as { foldToggleSamples: FoldToggleSample[] }).foldToggleSamples.length = 0; });
          await page.locator(`[data-channel-row-id="${channelId}"]`).click();
        } else {
          await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
          const listPane = page.locator(".app-mobile-channel-list-pane");
          await expect(listPane).toBeVisible();
          await expect.poll(async () => (await fixtureRequests(page, `${scenario.id}-tails`)).length).toBeGreaterThan(0);
          await page.evaluate(() => { (window as unknown as { foldToggleSamples: FoldToggleSample[] }).foldToggleSamples.length = 0; });
          await listPane.getByText(channelName, { exact: true }).first().tap();
        }
        await expect(page.locator('[id="message:prose-1"]')).toBeVisible();
        await expect(page.getByText(`${scenario.callCount} calls`)).toBeVisible();
        if (scenario.deferTail === "handover") {
          await releaseFixture(page, `${scenario.id}-health-tail`);
        }
        await conversationOpened(page);
        if (scenario.deferTail === "post-open") {
          await releaseFixture(page, `${scenario.id}-health-tail`);
        }
        if (scenario.deferTail) {
          const countStartChecks = async () => (await fixtureRequests(page, `${scenario.id}-health-start-check`)).length;
          if (scenario.tailContentRevision > 1) {
            await expect(page.getByText("Short prose 13 updated.")).toBeVisible();
            await expect(page.getByText("Short prose 3 updated.")).toBeVisible();
            const reads = await fixtureRequests(page, `${scenario.id}-health-older`);
            expect(reads.filter(url => new URL(url).searchParams.get("beforeMessageId") === "prose-13").length).toBeGreaterThanOrEqual(2);
            expect(await countStartChecks()).toBe(0);
          } else if (scenario.olderContentRevision === undefined) {
            await expect.poll(countStartChecks).toBeGreaterThanOrEqual(1);
          } else {
            await expect.poll(async () => (await fixtureRequests(page, `${scenario.id}-health-tail`)).length).toBeGreaterThan(0);
            await waitForStableFrames(page);
            expect(await countStartChecks()).toBe(0);
          }
        }
        await waitForStableFrames(page);
        const frames = await page.evaluate(
          () => (window as unknown as { foldToggleSamples: FoldToggleSample[] }).foldToggleSamples,
        );
        assertWholeBlockFoldFrames(frames, scenario.id);
      }
    });

    test("fold-only opening releases skeleton cleanly on fetch failure or cap exhaustion instead of hanging", async ({ page }) => {
      const makeCallBatch = (start: number, count: number) => Array.from({ length: count }, (_, idx) =>
        foldHistoryMessage(`call-${start + idx}`, start + idx, `@cloudflare:query_database:acct-123/demo-db SELECT ${start + idx}`));
      // Case A: older fetch fails -> immediately reveals the 100 calls already loaded.
      await setupFoldOpenSequence(page, "fold-only-fail-open", 150, [
        foldHistoryPage(makeCallBatch(51, 100), true),
        { status: 500, json: { error: "transient_error" } },
      ], 40);
      await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
      await conversationOpened(page);
      await expect(page.getByText("100 calls")).toBeVisible();

      // Case B & C: past cap exhaustion (8 fold-only pages before prose + 5 merged calls),
      // cover BOTH 13 long prose rows (overflowing viewport, capSpacer drops to 0) AND
      // 13 single-line short prose rows (still under viewport, capSpacer shrinks accurately).
      // Every frame from before the gesture through after prose lands must stay <= 1px drift.
      const longCapProse = Array.from({ length: 13 }, (_, idx) =>
        foldHistoryMessage(
          `cap-prose-${idx + 1}`,
          idx + 1,
          `### Report ${idx + 1}\n\nParagraph A for report ${idx + 1} verifying overflow anchor conservation.\n\nParagraph B for report ${idx + 1} ensuring total prose exceeds viewport height.`,
        ));
      for (const variant of [
        {
          id: "fold-only-cap-long",
          targetId: "cap-prose-13",
          prose: longCapProse,
          continuousScrollUp: false,
        },
        {
          id: "fold-only-cap-long-continuous-scroll",
          targetId: "cap-prose-13",
          prose: longCapProse,
          continuousScrollUp: true,
        },
        {
          id: "fold-only-cap-short",
          targetId: "cap-prose-13",
          prose: Array.from({ length: 13 }, (_, idx) =>
            foldHistoryMessage(`cap-prose-${idx + 1}`, idx + 1, `Short cap prose ${idx + 1}.`)),
          continuousScrollUp: false,
        },
        {
          id: "fold-only-cap-one",
          targetId: "cap-prose-1",
          prose: [foldHistoryMessage("cap-prose-1", 1, "Single short cap prose.")],
          continuousScrollUp: false,
        },
        {
          id: "fold-only-cap-preview",
          targetId: "cap-prose-1",
          prose: [foldHistoryMessage("cap-prose-1", 1, "Gesture during preview.")],
          continuousScrollUp: false,
        },
      ]) {
        await observeFoldToggle(page, variant.targetId);
        const duringPreview = variant.id === "fold-only-cap-preview";
        if (duringPreview) {
          // Dispatch at the first visible frame, while the preview still owns
          // the rows. No second gesture may be needed to load the staged page.
          await page.addInitScript((desktop) => {
            const gesture = () => {
              const fold = document.querySelector<HTMLElement>('[data-testid="connector-calls-fold-toggle"]');
              if (!fold || !fold.textContent?.includes("330 calls") || !fold.checkVisibility({ checkVisibilityCSS: true })) {
                requestAnimationFrame(gesture);
                return;
              }
              const root = fold.closest(".app-message-timeline");
              if (!root?.querySelector(".app-message-timeline-opening-tail")) return;
              root.dispatchEvent(desktop
                ? new WheelEvent("wheel", { deltaY: -1, bubbles: true })
                : new Event("touchstart", { bubbles: true }));
            };
            requestAnimationFrame(gesture);
          }, device === "desktop");
        }
        // Supply a contiguous snapshot. The catalog and the newest row must
        // agree or admission correctly discards the first response as stale.
        const calls = makeCallBatch(variant.prose.length + 1, 335);
        await setupFoldOpenSequence(page, variant.id, calls.at(-1)!.sequence, [
          foldHistoryPage(calls.slice(-50), true),
          ...Array.from({ length: 7 }, (_, index) => {
            const end = calls.length - 50 - index * 40;
            return foldHistoryPage(calls.slice(end - 40, end), true);
          }),
          foldHistoryPage([...variant.prose, ...calls.slice(0, 5)], false),
        ], 30);
        await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
        const scroller = page.locator(".app-message-timeline");
        if (!duringPreview) {
          await conversationOpened(page);
          await expect(page.locator('[data-testid="connector-calls-fold-toggle"]')).toBeVisible();
          await waitForStableFrames(page);
          await expect(page.getByText("330 calls")).toBeVisible();
          expect(await page.locator(`[id="message:${variant.targetId}"]`).count()).toBe(0);
          if (device === "desktop") {
            await scroller.dispatchEvent("wheel", { deltaY: -1, bubbles: true });
          } else {
            const box = (await scroller.boundingBox())!;
            await page.touchscreen.tap(box.x + box.width * 0.5, box.y + 120);
          }
        }
        const assertCapTopCleared = async () => {
          await scroller.evaluate((el) => { el.scrollTop = 0; });
          await waitForStableFrames(page);
          const firstOffset = await page.locator('[id="message:cap-prose-1"]').evaluate((row) =>
            row.getBoundingClientRect().top - row.closest(".app-message-timeline")!.getBoundingClientRect().top);
          expect(firstOffset).toBeLessThanOrEqual(80);
        };
        const waitCapSpacerZero = () => expect.poll(
          () => page.evaluate(() => document.querySelector('[data-testid="timeline-cap-tail-spacer"]')?.getBoundingClientRect().height ?? 0),
        ).toBe(0);
        if (variant.continuousScrollUp) {
          // Immediately send 12 continuous upward scroll steps while the cap-tail
          // prepend is landing so the bottom fold row scrolls below the viewport
          // before the spacer finishes shrinking; spacer must still drain to 0.
          const box = (await scroller.boundingBox())!;
          await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
          for (let step = 0; step < 12; step += 1) {
            if (device === "desktop") {
              await page.mouse.wheel(0, -360);
            } else {
              await scroller.evaluate((el) => { el.scrollTop = Math.max(0, el.scrollTop - 360); });
            }
            await page.waitForTimeout(25);
          }
          await waitCapSpacerZero();
          await assertCapTopCleared();
          continue;
        }
        await expect(page.locator(`[id="message:${variant.targetId}"]`)).toBeAttached();
        await expect(page.getByText("335 calls")).toBeVisible();
        if (variant.id === "fold-only-cap-long") {
          await waitCapSpacerZero();
        } else {
          await expect.poll(
            () => page.evaluate(() => document.querySelector<HTMLElement>(".app-message-timeline")?.scrollTop ?? 999),
          ).toBeLessThanOrEqual(1);
        }
        await waitForStableFrames(page);
        const capFrames = await page.evaluate(
          () => (window as unknown as { foldToggleSamples: FoldToggleSample[] }).foldToggleSamples,
        );
        expect(capFrames.length).toBeGreaterThan(2);
        expect(capFrames[0]!.text).toContain("330 calls");
        expect(capFrames[0]!.hasProse).toBe(false);
        expect(capFrames.every((f) => !f.missing)).toBe(true);
        expect(capFrames.every((f) => f.spacer === 0)).toBe(true);
        expect(capFrames[0]!.capSpacer).toBeGreaterThan(0);
        expect(
          capFrames.every((f) => f.top >= 0 && f.top < context.viewport.height),
          `${variant.id} out-of-view=${JSON.stringify(capFrames.filter((f) => f.top < 0 || f.top >= context.viewport.height).slice(0, 6))}`,
        ).toBe(true);
        const beforeGestureTop = capFrames[0]!.top;
        const fullGestureMaxDrift = Math.max(...capFrames.map((f) => Math.abs(f.top - beforeGestureTop)));
        const offending = capFrames
          .map((f, idx) => ({ idx, ...f }))
          .filter((f) => Math.abs(f.top - beforeGestureTop) > 1)
          .slice(0, 8);
        expect(fullGestureMaxDrift, `${variant.id} first=${JSON.stringify(capFrames[0])} last=${JSON.stringify(capFrames.at(-1))} offending=${JSON.stringify(offending)}`).toBeLessThanOrEqual(1);
        if (variant.id === "fold-only-cap-long") {
          expect(capFrames.at(-1)!.capSpacer).toBe(0);
          await assertCapTopCleared();
        } else {
          expect(capFrames.at(-1)!.capSpacer).toBeLessThan(capFrames[0]!.capSpacer);
          expect(capFrames.at(-1)!.scrollTop).toBeLessThanOrEqual(1);
        }
      }
    });

    test("editing a middle call inside a folded stretch into prose splits into two distinct fold groups without dropping either side", async ({ page }) => {
      const socket = await routeHumanSocket(page);
      const calls = Array.from({ length: 8 }, (_, idx) =>
        foldHistoryMessage(`split-call-${idx + 1}`, idx + 1, `@cloudflare:query_database:acct-123/demo-db SELECT ${idx + 1}`));
      await installWorkspaceStubs(page, {
        spaces: [E2E_SPACE],
        channels: [{ ...E2E_CHANNEL, messageCount: 8, lastMessageSequence: 8, updatedAt: E2E_NOW, contentAuthority: { protocolVersion: 1, contentRevision: 1 } }],
      });
      await fixtureRule(page, {
        id: "fold-split-open",
        method: "POST",
        pattern: "**/api/xmatrix/channels/open",
        responder: { kind: "sequence", delayMs: 20, responses: [foldHistoryPage(calls, false)] },
      });
      await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
      await conversationOpened(page);
      await expect(page.getByText("8 calls")).toBeVisible();
      await expect.poll(() => socket.connections()).toBeGreaterThan(0);

      socket.send({
        type: "channel_message_updated",
        channelId: E2E_CHANNEL.id,
        message: {
          ...calls[2]!,
          entityVersion: 2,
          body: "Edited middle summary prose.",
          editedAt: new Date(Date.parse(E2E_NOW) + 20_000).toISOString(),
        },
      });
      await expect(page.getByText("Edited middle summary prose.")).toBeVisible();
      await expect(page.getByText("2 calls")).toBeVisible();
      await expect(page.getByText("5 calls")).toBeVisible();
    });

    test("prewarmed pageSummaries and cross-version returns never leak stale prose or mask new Memory edit cards", async ({ page }) => {
      const socket = await routeHumanSocket(page);
      const freshId = "channel-prewarm-fresh";
      const versionedId = "channel-versioned";
      const baseTime = Date.parse(E2E_NOW);
      const makeCh = (id: string, name: string, rev: number) => ({
        ...E2E_CHANNEL,
        id,
        name,
        messageCount: 1,
        lastMessageSequence: 1,
        historyHeadSequence: 1,
        updatedAt: E2E_NOW,
        contentAuthority: { protocolVersion: 1, contentRevision: rev },
      });
      const freshMsg = { ...foldHistoryMessage("fresh-1", 1, `Prewarmed ref \`page:${chipPageId}\``), channelId: freshId };
      const msgV1 = { ...foldHistoryMessage("msg-v", 1, "Initial v1 body."), channelId: versionedId, entityVersion: 1 };
      const editedMessage = (version: number) => ({
        ...msgV1,
        body: `Updated v${version} body.`,
        entityVersion: version,
        editedAt: new Date(baseTime + (version - 1) * 10_000).toISOString(),
      });
      const msgV2 = editedMessage(2);
      const msgV3 = editedMessage(3);
      const msgV4 = editedMessage(4);

      await installWorkspaceStubs(page, {
        spaces: [E2E_SPACE],
        channels: [makeCh(E2E_CHANNEL.id, "general", 1), makeCh(freshId, "fresh", 1), makeCh(versionedId, "versioned", 1)],
      });
      await fixtureJson(page, "ver-general", `**/api/xmatrix/channels/${E2E_CHANNEL.id}/history**`, {
        messages: [foldHistoryMessage("gen-1", 1, "General seed.")],
        hasMore: false,
        historyHeadSequence: 1,
        contentAuthority: { protocolVersion: 1, contentRevision: 1 },
      });
      await fixtureJson(page, "ver-tails", "**/api/xmatrix/channels/tails", {
        tails: [
          {
            channelId: freshId,
            messages: [freshMsg],
            emptyMemoryContext: true,
            hasMore: false,
            historyHeadSequence: 1,
            contentAuthority: { protocolVersion: 1, contentRevision: 1 },
            pageEdits: { spaceId: E2E_SPACE.id, messageIds: ["fresh-1"], edits: [] },
          },
          {
            channelId: versionedId,
            messages: [msgV1],
            hasMore: false,
            historyHeadSequence: 1,
            contentAuthority: { protocolVersion: 1, contentRevision: 1 },
            pageEdits: { spaceId: E2E_SPACE.id, messageIds: ["msg-v"], edits: [] },
          },
        ],
        pageSummaries: {
          [chipPageId]: { pageId: chipPageId, title: "Linked Spec", headRevision: 1 },
        },
      }, { method: "POST" });
      await fixtureJson(page, "ver-fresh-trail", `**/channels/${freshId}/memory-cursor-trail**`, { entries: [] });
      await fixtureJson(page, "ver-fresh-links", `**/page-links?conversationId=${freshId}**`, { links: [] });
      await fixtureJson(page, "ver-fresh-edits", `**/api/xmatrix/channels/${freshId}/page-edits/query`, {
        edits: [],
        contentAuthority: { protocolVersion: 1, contentRevision: 1 },
      }, { method: "POST" });
      await fixtureJson(page, "ver-chip-page", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${chipPageId}**`, {
        page: { ...record, pageId: chipPageId, title: "Linked Spec", body: "# Linked Spec" },
      });
      await fixtureJson(page, "ver-fresh-history", `**/api/xmatrix/channels/${freshId}/history**`, {
        messages: [freshMsg],
        hasMore: false,
        historyHeadSequence: 1,
        contentAuthority: { protocolVersion: 1, contentRevision: 1 },
      });
      const editV2 = {
        messageId: "msg-v",
        pageId,
        title: record.title,
        revisions: [{ revision: 2, basedOnRevision: 1, sections: ["Section"] }],
      };
      const serveVersion = async (message: typeof msgV1, delayMs: number) => {
        await fixtureJson(page, "ver-open-b", `**/api/xmatrix/channels/${versionedId}/history**`, {
          messages: [message],
          hasMore: false,
          historyHeadSequence: 1,
          contentAuthority: { protocolVersion: 1, contentRevision: message.entityVersion },
        }, { delayMs });
        // r2 catches up on a second read. r3 needs frame recovery after
        // both reads lag. r4 supplies no version until an explicit retry.
        const revision = message.entityVersion;
        const misses = revision === 1 ? 0 : revision === 2 ? 1 : 2;
        const stale = revision === 4 ? { edits: [] } : {
          edits: [], contentAuthority: { protocolVersion: 1, contentRevision: revision - 1 },
        };
        await fixtureRule(page, {
          id: `ver-edits-${revision}`,
          pattern: `**/api/xmatrix/channels/${versionedId}/page-edits/query`,
          method: "POST",
          responder: {
            kind: "sequence",
            delayMs: 40,
            responses: [
              ...Array.from({ length: misses }, () => ({ json: stale })),
              { json: {
                edits: revision > 1 ? [editV2] : [],
                contentAuthority: { protocolVersion: 1, contentRevision: revision },
              } },
            ],
          },
        });
      };
      await serveVersion(msgV1, 30);
      await fixtureJson(page, "ver-page-rev1", new RegExp(`/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${pageId}\\?.*revision=1`, "u"), {
        page: { ...record, revision: 1, headRevision: 2 },
      });
      await fixtureJson(page, "ver-page-rev2", new RegExp(`/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${pageId}\\?.*revision=2`, "u"), {
        page: { ...record, revision: 2, headRevision: 2, body: record.body.replace("First memory paragraph.", "First memory paragraph updated.") },
      });
      await fixtureJson(page, "ver-page-head", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${pageId}`, {
        page: { ...record, revision: 2, headRevision: 2, body: record.body.replace("First memory paragraph.", "First memory paragraph updated.") },
      });

      await page.addInitScript(() => {
        const log: Array<{ text: string; hasEditCard: boolean }> = [];
        (window as unknown as { verFrameLog: typeof log }).verFrameLog = log;
        const tick = () => {
          const row = document.getElementById("message:msg-v");
          if (row && getComputedStyle(row).visibility !== "hidden" && row.getBoundingClientRect().height > 0) {
            log.push({
              text: row.textContent ?? "",
              hasEditCard: Boolean(row.querySelector(".app-page-edits")),
            });
          }
          if (log.length < 3000) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

      const selectChannel = async (id: string, name: string) => {
        if (device === "mobile") {
          const back = page.getByRole("button", { name: "Back to channels" });
          if (await back.isVisible()) await back.tap();
          await page.locator(".app-mobile-channel-list-pane").getByText(name, { exact: true }).first().tap();
        } else {
          await page.locator(`[data-channel-row-id="${id}"]`).click();
        }
      };

      await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
      await expect(page.locator('[id="message:gen-1"]')).toBeVisible();
      await conversationOpened(page);
      await expect.poll(async () => (await fixtureRequests(page, "ver-tails")).length).toBeGreaterThan(0);
      await expect.poll(() => socket.connections()).toBeGreaterThan(0);

      // 1. Fresh prewarmed channel with pageSummaries + empty pageEdits opens with 0 extra requests.
      await selectChannel(freshId, "fresh");
      await expect(page.locator('[id="message:fresh-1"]')).toContainText("Linked Spec");
      await conversationOpened(page);
      await waitForStableFrames(page);
      for (const id of ["ver-fresh-edits", "ver-fresh-links", "ver-fresh-trail"]) {
        expect(await fixtureRequests(page, id), id).toHaveLength(0);
      }
      expect((await fixtureRequests(page, "ver-chip-page")).length).toBe(0);

      // 2. Visit versioned channel at rev=1 (caches empty edits), then switch away to general.
      await selectChannel(versionedId, "versioned");
      await expect(page.locator('[id="message:msg-v"]')).toContainText("Initial v1 body.");
      await conversationOpened(page);
      // The first return includes a catalog rollback. Later visits must not
      // inherit a previous visit's measurement or automatic recovery budget.
      for (const { current, prior, revisions } of [
        { current: msgV2, prior: msgV1, revisions: [2, 1] },
        { current: msgV3, prior: msgV2, revisions: [3] },
        { current: msgV4, prior: msgV3, revisions: [4] },
      ]) {
        await selectChannel(E2E_CHANNEL.id, "general");
        await expect(page.locator('[id="message:gen-1"]')).toBeVisible();
        await serveVersion(current, 40);
        for (const rev of revisions) {
          socket.send({ type: "channel_updated", channel: makeCh(versionedId, "versioned", rev) });
        }
        await waitForStableFrames(page, 2);
        await page.evaluate(() => { (window as unknown as { verFrameLog: unknown[] }).verFrameLog.length = 0; });

        await selectChannel(versionedId, "versioned");
        const editRequestId = `ver-edits-${current.entityVersion}`;
        if (current.entityVersion === 4) {
          const retry = page.getByRole("alert").getByRole("button", { name: "Retry" });
          await expect(retry).toBeVisible();
          await waitForStableFrames(page);
          expect(await fixtureRequests(page, editRequestId)).toHaveLength(2);
          expect(await page.evaluate(() => (window as unknown as { verFrameLog: unknown[] }).verFrameLog)).toHaveLength(0);
          await retry.click();
        }
        const row = page.locator('[id="message:msg-v"]');
        await expect(row).toContainText(current.body);
        await expect(row.locator(".app-page-edits")).toBeVisible();
        await expect(row.getByTestId("page-edit-card")).toContainText("updated");
        await conversationOpened(page);
        await waitForStableFrames(page);
        const frames = await page.evaluate(
          () => (window as unknown as { verFrameLog: Array<{ text: string; hasEditCard: boolean }> }).verFrameLog,
        );
        expect(frames.length).toBeGreaterThan(0);
        expect(frames.some((f) => f.text.includes(prior.body))).toBe(false);
        expect(frames.every((f) => f.text.includes(current.body) && f.hasEditCard)).toBe(true);
        expect(await fixtureRequests(page, editRequestId)).toHaveLength(current.entityVersion === 2 ? 2 : 3);
      }
      // The Flow advanced twice, but all three visits displayed the same
      // immutable pair of Memory revisions.
      for (const id of ["ver-page-rev1", "ver-page-rev2"]) {
        expect(await fixtureRequests(page, id), id).toHaveLength(1);
      }
    });

    if (device === "mobile") {
      test("mid-press touch shift moving Memory under finger cancels edit instead of hijacking Memory document", async ({ page }) => {
        const { block } = await openBundledMemoryFlow(page, messages, ["writing"]);

        // Locate "Lower mark." (Flow prose) and "Third memory paragraph." (embedded Memory window).
        const points = await block.evaluate((root) => {
          const findTextCenter = (needle: string) => {
            const tree = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            for (let node = tree.nextNode(); node; node = tree.nextNode()) {
              const at = node.textContent?.indexOf(needle) ?? -1;
              if (at < 0) continue;
              const range = document.createRange();
              range.setStart(node, at);
              range.setEnd(node, at + 1);
              const box = range.getBoundingClientRect();
              if (box.height > 0) return { x: box.x + box.width * 0.5, y: box.y + box.height * 0.5 };
            }
            return null;
          };
          return {
            flow: findTextCenter("Lower mark."),
            memory: findTextCenter("Third memory paragraph."),
          };
        });
        expect(points.flow).not.toBeNull();
        expect(points.memory).not.toBeNull();

        // Dispatch pointerdown on Flow prose, then click on Memory (simulating layout sliding Memory under the finger).
        await block.evaluate((root) => {
          const lowerP = Array.from(root.querySelectorAll("p")).find((p) => p.textContent?.includes("Lower mark."));
          const memP = Array.from(root.querySelectorAll('[data-testid="memory-live-window"] p')).find((p) =>
            p.textContent?.includes("Third memory paragraph."),
          );
          if (!lowerP || !memP) throw new Error("Missing target paragraphs");
          const lowerRect = lowerP.getBoundingClientRect();
          lowerP.dispatchEvent(new PointerEvent("pointerdown", {
            bubbles: true,
            button: 0,
            isPrimary: true,
            clientX: lowerRect.left + 10,
            clientY: lowerRect.top + 8,
          }));
          // Even if the release click hits the Memory paragraph at the exact same viewport coords:
          memP.dispatchEvent(new MouseEvent("click", {
            bubbles: true,
            clientX: lowerRect.left + 10,
            clientY: lowerRect.top + 8,
          }));
        });
        await waitForStableFrames(page);
        await page.keyboard.insertText("X");
        await waitForStableFrames(page);
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await waitForStableFrames(page);

        const memEditors = await block.locator('[data-testid="memory-live-window"] [data-live-block-editor="edit"][data-live-block-focused="true"]').count();
        expect(memEditors).toBe(0);
        const pageWrites = await fixtureRequestBodies(page, "save-memory");
        expect(pageWrites, "Cross-document hijack into Memory must be blocked").toEqual([]);
      });

      test("real collaborative update arriving between touchStart and touchEnd never hijacks Memory", async ({ page }) => {
        const collaborativeMessages = [
          message("above-block", 1, "Short header."),
          message("sample", 2, `Upper mark. \`page:${pageId}#${section}\`\n\nLower mark.`),
          message("person", 3, "Tail note."),
        ];
        const { socket, block } = await openBundledMemoryFlow(page, collaborativeMessages);
        await expect.poll(() => socket.connections()).toBeGreaterThan(0);

        const point = await block.evaluate((root) => {
          const tree = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          for (let node = tree.nextNode(); node; node = tree.nextNode()) {
            const offset = node.textContent?.indexOf("Lower mark.") ?? -1;
            if (offset === -1) continue;
            const range = document.createRange();
            range.setStart(node, offset + 6);
            range.setEnd(node, offset + 7);
            const box = range.getBoundingClientRect();
            return { x: box.x + box.width * 0.2, y: box.y + box.height * 0.5 };
          }
          throw new Error("Missing Lower mark.");
        });

        const touch = await page.context().newCDPSession(page);
        await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
        // Real collaborative update expands the message above while finger is down, shifting layout downward!
        socket.send({
          type: "channel_message_updated",
          channelId: E2E_CHANNEL.id,
          message: {
            ...collaborativeMessages[0],
            entityVersion: 2,
            body: [
              "Expanded paragraph one from a live collaborator.",
              "Expanded paragraph two pushing the lower block down.",
              "Expanded paragraph three so the Memory card slides under the finger.",
            ].join("\n\n"),
            editedAt: new Date(Date.parse(E2E_NOW) + 12_000).toISOString(),
          },
        });
        await expect(page.locator('[id="message:above-block"]')).toContainText("Expanded paragraph three");
        await waitForStableFrames(page, 2);
        await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await touch.detach();
        await waitForStableFrames(page);

        await page.keyboard.insertText("X");
        await waitForStableFrames(page);
        const state = await page.evaluate(() => {
          const node = window.getSelection()?.anchorNode;
          const el = node instanceof Element ? node : node?.parentElement;
          return {
            paragraph: el?.closest("p")?.textContent ?? null,
            insideMemory: Boolean(el?.closest('[data-testid="memory-live-window"]')),
            editorOpen: Boolean(document.querySelector('[data-live-block-editor="edit"][data-live-block-focused="true"]')),
          };
        });
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await waitForStableFrames(page);

        // Must never focus or save into Memory; either edits exact Flow target or cancels cleanly.
        const memEditorCount = await block.locator('[data-testid="memory-live-window"] [data-live-block-editor="edit"][data-live-block-focused="true"]').count();
        expect(memEditorCount).toBe(0);
        await expect(block.getByTestId("memory-live-window").first()).not.toContainText("ThirdX");
        if (state.editorOpen) {
          expect(state.insideMemory).toBe(false);
          expect(state.paragraph).toBe("Lower Xmark.");
        }
        const pageWrites = await fixtureRequestBodies(page, "save-memory");
        expect(pageWrites, "Live collaborative shift during touch must never write to Memory").toEqual([]);
      });
    }

    test("reopening a cached channel whose catalog head moved never flashes stale tail rows before swapping to new content", async ({ page }) => {
      const other = { ...E2E_CHANNEL, id: "channel-quiet", name: "quiet", messageCount: 1, historyHeadSequence: 1, updatedAt: E2E_NOW };
      const initialTail = Array.from({ length: 4 }, (_, i) => message(`stale-${i + 1}`, i + 1, `Stale cached block ${i + 1}.`));
      const freshTail = [
        ...initialTail,
        message("fresh-5", 5, "Brand new authoritative block 5."),
        message("fresh-6", 6, "Brand new authoritative block 6."),
      ];
      const socket = await routeHumanSocket(page);
      await installWorkspaceStubs(page, {
        spaces: [E2E_SPACE],
        channels: [
          { ...E2E_CHANNEL, messageCount: 4, historyHeadSequence: 4, updatedAt: E2E_NOW, contentAuthority: { protocolVersion: 1, contentRevision: 1 } },
          other,
        ],
      });
      await fixtureJson(page, "initial-general", "**/api/xmatrix/channels/channel-general/history**", {
        messages: initialTail, hasMore: false, historyHeadSequence: 4, contentAuthority: { protocolVersion: 1, contentRevision: 1 },
      });
      await fixtureJson(page, "quiet-history", "**/api/xmatrix/channels/channel-quiet/history**", {
        messages: [{ ...message("quiet-1", 1, "Quiet room."), channelId: other.id }], hasMore: false, historyHeadSequence: 1,
      });

      await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
      await expect(page.locator('[id="message:stale-4"]')).toBeVisible();
      await conversationOpened(page);

      // Leave channel-general for channel-quiet.
      await selectChannelRow(page, device, other.id);
      await expect(page.locator('[id="message:quiet-1"]')).toBeVisible();

      // Advance channel-general's catalog head to 6 while away, and hold the catch-up fetch.
      await fixtureRule(page, {
        id: "fresh-general-catchup",
        pattern: "**/api/xmatrix/channels/channel-general/history**",
        responder: {
          kind: "deferred",
          json: {
            messages: freshTail,
            hasMore: false,
            historyHeadSequence: 6,
            contentAuthority: { protocolVersion: 1, contentRevision: 1 },
          },
        },
      });
      socket.send({
        type: "channel_updated",
        channel: {
          ...E2E_CHANNEL,
          messageCount: 6,
          historyHeadSequence: 6,
          updatedAt: new Date(Date.parse(E2E_NOW) + 30_000).toISOString(),
          contentAuthority: { protocolVersion: 1, contentRevision: 1 },
          lastMessage: {
            messageId: "fresh-6",
            sequence: 6,
            from: E2E_USER_SENDER,
            bodyPreview: "Brand new authoritative block 6.",
            sentAt: new Date(Date.parse(E2E_NOW) + 30_000).toISOString(),
          },
        },
      });
      await waitForStableFrames(page, 2);

      // Record every painted frame after clicking back into channel-general.
      await page.evaluate(() => {
        const w = window as unknown as { __staleHeadFrames?: Array<{ staleVisible: boolean; freshVisible: boolean }> };
        w.__staleHeadFrames = [];
        const tick = () => {
          const isVisible = (id: string) => {
            const el = document.getElementById(id);
            if (!el) return false;
            const style = getComputedStyle(el);
            if (style.visibility === "hidden" || style.display === "none") return false;
            const rect = el.getBoundingClientRect();
            return rect.height > 0 && rect.width > 0;
          };
          const staleVisible = isVisible("message:stale-4");
          const freshVisible = isVisible("message:fresh-6");
          if (staleVisible || freshVisible) {
            w.__staleHeadFrames!.push({ staleVisible, freshVisible });
          }
          if (w.__staleHeadFrames!.length < 300) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

      await selectChannelRow(page, device, E2E_CHANNEL.id);
      await expect.poll(async () => (await fixtureRequests(page, "fresh-general-catchup")).length).toBeGreaterThan(0);
      await waitForStableFrames(page, 3);

      // While catch-up is deferred, ZERO frames may expose the stale tail without the new head.
      const beforeRelease = await page.evaluate(
        () => ((window as unknown as { __staleHeadFrames?: Array<{ staleVisible: boolean; freshVisible: boolean }> }).__staleHeadFrames ?? []).slice(),
      );
      expect(beforeRelease.filter((f) => f.staleVisible && !f.freshVisible)).toEqual([]);

      await releaseFixture(page, "fresh-general-catchup");
      await expect(page.locator('[id="message:fresh-6"]')).toBeVisible();
      await conversationOpened(page);
      await waitForStableFrames(page, 3);

      const allFrames = await page.evaluate(
        () => (window as unknown as { __staleHeadFrames?: Array<{ staleVisible: boolean; freshVisible: boolean }> }).__staleHeadFrames ?? [],
      );
      expect(allFrames.length).toBeGreaterThan(0);
      expect(allFrames.filter((f) => f.staleVisible && !f.freshVisible)).toEqual([]);
    });
  });
}
