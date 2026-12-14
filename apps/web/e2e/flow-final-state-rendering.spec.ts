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

async function setupBundledChannel(
  page: Page,
  opts: {
    readonly items: readonly ReturnType<typeof message>[];
    readonly totalCount: number;
    readonly hasMore: boolean;
    readonly includeMemoryDoc?: boolean;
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
        ...(opts.includeMemoryDoc ? { [pageId]: { pageId, title: record.title, headRevision: 1, sections: { [section]: "Section" } } } : {}),
        [chipPageId]: { pageId: chipPageId, title: "Linked Spec", headRevision: 3 },
      },
      ...(opts.includeMemoryDoc ? { pageDocuments: { [pageId]: record } } : {}),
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
  await fixtureJson(page, "memory-index", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages`, {
    pages: [{ ...record, body: undefined, accessMode: "open", position: "V" }],
  });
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

    test("bundled /channels/open deferred at batch entry reveals Memory slice and chip summary on Frame 0 with <=1px drift and zero full-body fetch for plain chip", async ({ page }) => {
      await observe(page);
      await setupBundledChannel(page, {
        items: messages,
        totalCount: messages.length,
        hasMore: false,
        includeMemoryDoc: true,
        agentMessageIds: ["writing"],
        deferOpenBundle: true,
      });
      await fixtureJson(page, "memory-index", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages`, {
        pages: [{ ...record, body: undefined, accessMode: "open", position: "V" }],
      });
      await fixtureRule(page, {
        id: "chip-full-read",
        pattern: `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${chipPageId}**`,
        responder: { kind: "static", json: { page: { ...record, pageId: chipPageId, title: "Linked Spec", headRevision: 3 } } },
      });

      await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
      await expect.poll(async () => (await fixtureRequests(page, "open-bundle")).length).toBeGreaterThan(0);
      await waitForStableFrames(page);
      // Before releasing the batched open response, zero partial prose frames may paint.
      expect(await page.evaluate(() => (window as unknown as Recorder).flowSamples.length)).toBe(0);
      await releaseFixture(page, "open-bundle");

      await conversationOpened(page);
      const block = page.locator('[id="message:sample"]');
      await expect(block).toContainText("First memory paragraph.");
      await expect(block).toContainText("Linked Spec");
      await waitForStableFrames(page);

      // Plain chip rendered from lightweight summary without fetching full page body.
      expect((await fixtureRequests(page, "chip-full-read")).length).toBe(0);

      await expectStableMemoryScreen(page);
    });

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
        await fixtureJson(page, "memory-index", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages`, {
          pages: [{ ...record, body: undefined, accessMode: "open", position: "V" }],
        });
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
      const select = async (id: string) => {
        if (device === "mobile") await page.getByRole("button", { name: "Back to channels" }).tap();
        const row = device === "mobile" ? "data-mobile-channel-row-id" : "data-channel-row-id";
        await page.locator(`[${row}="${id}"]`).click();
      };
      await select(other.id);
      const quiet = page.locator('[id="message:quiet"]');
      await expect(quiet).toBeVisible();
      await releaseFixture(page, "unavailable");
      await waitForStableFrames(page);
      await expect(quiet).toBeVisible();
      const first = page.locator('[id="message:sample"]');
      await expect(first).toHaveCount(0);
      await select(E2E_CHANNEL.id);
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
          await fixtureJson(page, "memory-index", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages`, {
            pages: [{ ...record, body: undefined, accessMode: "open", position: "V" }],
          });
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
          { ...E2E_CHANNEL, messageCount: 15, lastMessageSequence: 15, updatedAt: E2E_NOW },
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
      const selectChannel = async (id: string) => {
        if (device === "mobile") await page.getByRole("button", { name: "Back to channels" }).tap();
        const row = device === "mobile" ? "data-mobile-channel-row-id" : "data-channel-row-id";
        await page.locator(`[${row}="${id}"]`).click();
      };
      await selectChannel(other.id);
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

      await selectChannel(E2E_CHANNEL.id);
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
